// 残影 `Afterimage`：把角色前几个时刻的样子再画几遍，整体半透明、越老越淡，快冲刺、闪身用（取哪几个时刻、多透明见 残影状态.ts）。
// 整体透明（不是每个零件各自半透明，那样会透出身子后面的手、脚，像穿模）：每个残影先只写深度、再按深度相等画颜色——
//   零件换成同几何的「只写深度」网格（挂在原网格下面）和「半透明、不写深度、深度 ≤ 才画」的克隆材质，按残影排 renderOrder：前一个残影画完再画下一个。
//   这样一个残影只露最前面那层面，几个残影叠在一起按前后遮挡；场景里不透明的东西照样挡住残影。
// 克隆材质保留原来的贴图、顶点色、光照和 onBeforeCompile（实体材质.ts 的原版光照、受伤红），在镂空之后乘透明度（不然镂空门槛会把淡的残影整个丢掉），可叠一层色（tint）。
// 只认 three 自带的材质（MeshBasic、MeshStandard 这类）；自写着色器的零件（ShaderMaterial）在残影里不画。
// render(t)：在 t 秒那一刻画一个角色（和本体同一个坐标系，摆在同一层）；残影里的网格归这里管，别和本体共用网格对象。
import { useFrame } from '@react-three/fiber';
import React, { useRef } from 'react';
import * as THREE from 'three';
import { trialOff } from '../../engine/core/试看.ts';
import { afterimageSlots, type AfterimageOptions } from './残影状态.ts';

const RENDER_ORDER_BASE = 10;
const MAX_SLOTS = 10;

type GhostUniforms = { ghostAlpha: { value: number }; ghostTint: { value: THREE.Color }; ghostTintMix: { value: number } };

// 残影材质 → 原材质；原材质 → 各残影的颜色材质、深度材质
const originalOf = new WeakMap<THREE.Material, THREE.Material>();
const colorCache = new WeakMap<THREE.Material, Map<number, THREE.Material>>();
const depthCache = new WeakMap<THREE.Material, THREE.Material>();

const isBuiltin = (m: THREE.Material) => !(m as THREE.ShaderMaterial).isShaderMaterial;

const releaseWith = (orig: THREE.Material) => {
  if (colorCache.has(orig) || depthCache.has(orig)) return;
  orig.addEventListener('dispose', () => {
    colorCache.get(orig)?.forEach((m) => m.dispose());
    depthCache.get(orig)?.dispose();
    colorCache.delete(orig);
    depthCache.delete(orig);
  });
};

const colorMaterial = (orig: THREE.Material, slot: number): THREE.Material => {
  releaseWith(orig);
  let perSlot = colorCache.get(orig);
  if (!perSlot) colorCache.set(orig, (perSlot = new Map()));
  let mat = perSlot.get(slot);
  if (mat) return mat;
  mat = orig.clone();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = true;
  mat.depthFunc = THREE.LessEqualDepth;
  const uniforms: GhostUniforms = { ghostAlpha: { value: 1 }, ghostTint: { value: new THREE.Color() }, ghostTintMix: { value: 0 } };
  const baseCompile = orig.onBeforeCompile;
  const baseKey = orig.customProgramCacheKey();
  const target = mat;
  mat.onBeforeCompile = (shader, renderer) => {
    baseCompile.call(target, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float ghostAlpha;\nuniform vec3 ghostTint;\nuniform float ghostTintMix;')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n\tdiffuseColor.a *= ghostAlpha;')
      .replace('#include <opaque_fragment>', '\toutgoingLight = mix( outgoingLight, ghostTint, ghostTintMix );\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => `${baseKey}|afterimage`;
  mat.userData.ghostUniforms = uniforms;
  originalOf.set(mat, orig);
  perSlot.set(slot, mat);
  return mat;
};

// 只写深度：贴图 alpha 照原来的镂空（史蒂夫的帽子、外套层大半是空的，不镂空会把里面的头、身挡掉）；往后推一点，颜色那遍深度相等也稳过
const depthMaterial = (orig: THREE.Material): THREE.Material => {
  releaseWith(orig);
  let mat = depthCache.get(orig);
  if (mat) return mat;
  const src = orig as THREE.MeshBasicMaterial;
  mat = new THREE.MeshBasicMaterial({
    map: src.map ?? null,
    alphaMap: src.alphaMap ?? null,
    alphaTest: orig.alphaTest,
    side: orig.side,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  originalOf.set(mat, orig);
  depthCache.set(orig, mat);
  return mat;
};

const ghostify = (root: THREE.Object3D, slot: number, alpha: number, tint: THREE.Color, tintMix: number) => {
  const order = RENDER_ORDER_BASE + (MAX_SLOTS - 1 - Math.min(slot, MAX_SLOTS - 1)) * 2;
  root.traverse((obj) => {
    if (obj.userData.ghostDepthOf) return;
    const mesh = obj as THREE.Mesh;
    const drawable = obj as Partial<Record<'isPoints' | 'isLine' | 'isSprite', boolean>>;
    if (drawable.isPoints || drawable.isLine || drawable.isSprite || (mesh.isMesh && Array.isArray(mesh.material))) {
      obj.visible = false;
      return;
    }
    if (!mesh.isMesh) return;
    const current = mesh.material as THREE.Material;
    const orig = originalOf.get(current) ?? current;
    if (!isBuiltin(orig)) {
      mesh.visible = false;
      return;
    }
    const color = colorMaterial(orig, slot);
    const u = color.userData.ghostUniforms as GhostUniforms;
    u.ghostAlpha.value = alpha;
    u.ghostTint.value.copy(tint);
    u.ghostTintMix.value = tintMix;
    mesh.material = color;
    mesh.renderOrder = order + 1;
    mesh.castShadow = false;
    let depth = mesh.userData.ghostDepth as THREE.Mesh | undefined;
    const opaque = !orig.transparent && orig.depthWrite;
    if (opaque && !depth) {
      depth = (mesh as THREE.InstancedMesh).isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, depthMaterial(orig), (mesh as THREE.InstancedMesh).count) : new THREE.Mesh(mesh.geometry, depthMaterial(orig));
      depth.userData.ghostDepthOf = mesh;
      depth.frustumCulled = mesh.frustumCulled;
      mesh.userData.ghostDepth = depth;
      mesh.add(depth);
    }
    if (depth) {
      depth.visible = opaque;
      depth.geometry = mesh.geometry;
      depth.material = depthMaterial(orig);
      depth.renderOrder = order;
      depth.castShadow = false;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const [src, dst] = [mesh as THREE.InstancedMesh, depth as THREE.InstancedMesh];
        dst.instanceMatrix = src.instanceMatrix;
        dst.instanceColor = src.instanceColor;
        dst.count = src.count;
      }
    }
  });
};

const GhostPass: React.FC<{ slot: number; alpha: number; tint: THREE.Color; tintMix: number; children: React.ReactNode }> = ({ slot, alpha, tint, tintMix, children }) => {
  const group = useRef<THREE.Group>(null);
  // 在任何一遍画场景之前（负优先级不接管渲染）把这一帧新挂上、换了材质的零件改成残影
  useFrame(() => {
    if (group.current) ghostify(group.current, slot, alpha, tint, tintMix);
  }, -1);
  return <group ref={group}>{children}</group>;
};

export type AfterimageProps = AfterimageOptions & {
  render: (t: number) => React.ReactNode;
  /** 叠的颜色，默认淡青白 */
  tint?: string;
  /** 0～1，默认 0.35 */
  tintMix?: number;
};

export const Afterimage: React.FC<AfterimageProps> = ({ render, tint = '#cfe8ff', tintMix = 0.35, ...options }) => {
  if (trialOff('残影')) return null;
  const tintColor = new THREE.Color(tint);
  return (
    <>
      {afterimageSlots(options).map((s) => (
        <GhostPass key={s.slot} slot={s.slot} alpha={s.alpha} tint={tintColor} tintMix={tintMix}>
          {render(s.t)}
        </GhostPass>
      ))}
    </>
  );
};
