// 聚合：界面退掉，十八件部件停在原来的屏幕位置，身后亮起一条星河；镜头掀上去，部件绕着刀轴散成两圈对转，再从柄头往刀尖一件件扣上去，扣一件亮一件、长出那一截真刀；
// 最后一件刀尖压在第 30 小节第一拍，整把刀闪开，星河收进刀里，成刀停在画面正中。谁在哪在 聚合动作.ts，光在 聚合光.ts，星河在 星河.tsx。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { easeInCubic, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { itemMesh } from '@engine/model/物品贴图.tsx';
import type { Png } from '@engine/model/贴图.ts';
import { LensBloom } from '@engine/post/镜头泛光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { burst, inkAt, latches, trails } from './聚合光.ts';
import { heroBlade, heroRunes, heroSheath, lean, partAt, startFov, viewAt, type Pose } from './聚合动作.ts';
import { collapseAt, detachAt, flashAt, latchAt } from './时刻.ts';
import { DeepSky, Galaxy, RuneRing } from './星河.tsx';
import { spectrumGlsl } from './彩虹.ts';
import { outlineSprite, partSprite } from './部件图.ts';
import { parts } from './部件表.ts';

const skins = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
/** 刚从二维接过来的头半秒，暗部要垫回去几成 */
const keepAt = (t: number) => 1 - smoothstep(0, 0.45, t - detachAt);
/** 中性映射会把最暗的那一截再往下压，先垫回去，部件的颜色才和二维界面里一样 */
const keepDarks = (skin: THREE.MeshBasicMaterial) => {
  const keep = (skin.userData.keep = { value: 1 });
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.keep = keep;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float keep;\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nfloat low=min(gl_FragColor.r,min(gl_FragColor.g,gl_FragColor.b));\ngl_FragColor.rgb+=keep*(low<.04?sqrt(low/6.25)-low:.04);');
  };
  skin.customProgramCacheKey = () => 'keepDarks';
};
/** 挤成一像素厚的物品片，不受光：亮度 1 时和二维界面里一个颜色。lit 是加色的（描边、扣上那一下的剪影） */
const Plate: React.FC<{ tex: Png; pose: Pose; scale?: number; flip?: boolean; color: Rgb; keep?: number; lit?: boolean }> = ({ tex, pose, scale = 1, flip, color, keep = 0, lit = false }) => {
  const made = itemMesh([{ tex }]);
  const skin = useMemo(() => {
    let base = skins.get(made.tex);
    if (!base) skins.set(made.tex, (base = new THREE.MeshBasicMaterial({ map: made.tex, alphaTest: 0.5, side: THREE.DoubleSide })));
    const own = base.clone();
    if (lit) { own.transparent = true; own.blending = THREE.AdditiveBlending; own.depthWrite = false; } else keepDarks(own);
    return own;
  }, [made.tex, lit]);
  skin.color.setRGB(color[0], color[1], color[2]);
  if (!lit) (skin.userData.keep as { value: number }).value = keep;
  const s = pose.size * scale;
  return <mesh geometry={made.g} material={skin} position={pose.at} quaternion={pose.turn} scale={[flip ? -s : s, s, s * 1.4]} />;
};
const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const Pieces: React.FC<{ t: number }> = ({ t }) => (
  <>
    {parts.map((p, i) => {
      const after = t - latchAt[i]!, pose = partAt(i, t), ink = inkAt(i, t);
      // 扣上那三四帧整件亮成自己颜色的剪影；扣上以后留在刀上，一直到整把刀闪开
      const struck = after >= 0 ? Math.exp(-after * 20) : 0, rim = pose.loose * (0.5 + 0.35 * pose.dive), shine = 1 + 0.12 * pose.loose;
      return (
        <React.Fragment key={i}>
          <Plate tex={partSprite(p.sheetRow, t)} pose={pose} flip={p.flip} color={[shine, shine, shine]} keep={keepAt(t)} />
          {rim > 0.02 && <Plate tex={outlineSprite(p.sheetRow)} pose={pose} scale={18 / 16} flip={p.flip} color={times(ink, rim)} lit />}
          {struck > 0.04 && <Plate tex={outlineSprite(p.sheetRow, true)} pose={pose} scale={18 / 16} flip={p.flip} color={times(ink, 2.4 * struck)} lit />}
        </React.Fragment>
      );
    })}
  </>
);

const haloVertex = /* glsl */ `varying vec2 at; void main(){ at=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const haloPixel = /* glsl */ `
varying vec2 at;
uniform float radius, width, power;
${spectrumGlsl}
void main(){
  float x=(length(at)-radius)/width+.5;
  if(x<-.2||x>1.2) discard;
  float edge=smoothstep(-.2,.12,x)*(1.-smoothstep(.86,1.2,x));
  gl_FragColor=vec4(spectrum(clamp(x,0.,1.))*edge*power,1.);
}`;
/** 彩虹：成刀那一下从刀心荡开的一圈，停在刀外面慢慢淡 */
const Rainbow: React.FC<{ age: number }> = ({ age }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { radius: { value: 0 }, width: { value: 1 }, power: { value: 1 } }, vertexShader: haloVertex, fragmentShader: haloPixel }));
    m.position.z = -0.9;
    m.renderOrder = -5;
    return m;
  }, []);
  if (age < 0) return null;
  const u = (mesh.material as THREE.ShaderMaterial).uniforms, open = easeOutCubic(age / 0.42);
  u.radius!.value = lerp(0.7, 2.1, open) + 0.12 * age;
  u.width!.value = lerp(0.7, 0.42, open);
  u.power!.value = 0.14 + 0.8 * Math.exp(-age * 5.5) * smoothstep(0, 0.05, age);
  return <primitive object={mesh} />;
};

const Rig: React.FC<{ t: number }> = ({ t }) => {
  const three = useThree(), camera = three.camera as THREE.PerspectiveCamera, view = viewAt(t);
  // 中性映射不改中间调，部件从二维换成三维颜色不跳
  three.gl.toneMapping = THREE.NeutralToneMapping;
  three.gl.localClippingEnabled = true;
  camera.near = 0.05;
  camera.far = 200;
  camera.aspect = 16 / 9;
  camera.fov = view.fov;
  camera.position.set(...view.eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return null;
};

const Weapon: React.FC<{ t: number }> = ({ t }) => {
  const age = t - flashAt;
  if (age < 0) return null;
  // 头两三帧整把刀是白的，随后露出成刀
  const white = 40 * Math.exp(-age * 60);
  return (
    <>
      <group matrix={heroBlade(t)} matrixAutoUpdate={false}><InfinityBlade runeTurn={heroRunes(t)} glow={1.1 + white} /></group>
      <group matrix={heroSheath} matrixAutoUpdate={false}><InfinityBlade blade={false} sheath runes={0} glow={0.6 + 0.4 * white} /></group>
    </>
  );
};

export const Gathering: React.FC<{ t: number }> = ({ t }) => {
  const age = t - detachAt, after = t - flashAt, camera = useMemo(() => new THREE.PerspectiveCamera(startFov, 16 / 9, 0.05, 200), []);
  const ripples = latchAt.slice(0, 9).filter((at) => t >= at && t - at < 1).map((at) => ({ at: (t - at) * 11, strength: 0.8 * Math.exp(-(t - at) * 3.2) }));
  const gather = easeInCubic((t - collapseAt) / (flashAt - collapseAt)), open = smoothstep(b(28, 3), b(29, 0.6), t), rings = after < 0 ? open * (1 - gather) : 0, dpr = canvasDpr(1);
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <ThreeCanvas width={1280} height={720} camera={camera} dpr={dpr} gl={{ antialias: false }}>
        <LensBloom strength={0.28 + (after >= 0 ? 0.25 * Math.exp(-after * 30) : 0)} exposure={1} />
        <Rig t={t} />
        <DeepSky reveal={smoothstep(0, 0.45, age) * (after >= 0 ? 1.25 : 1 - 0.6 * gather)} calm={after >= 0 ? 1 : 0.5} keep={keepAt(t)} />
        <group rotation={[0, 0, -lean]}>
          <group scale={0.68}><Galaxy spin={0.85 * age + 0.5 * age * age + 3 * gather * gather} gather={gather} reveal={smoothstep(0.02, 0.7, age)} ripples={ripples} height={720 * dpr * 0.68} /></group>
          <group rotation={[-Math.PI / 2, 0, 0]} scale={5.4 * (1 - 0.8 * gather)}><RuneRing turn={t * 0.5} open={open} power={0.38 * rings} /></group>
        </group>
        <hemisphereLight args={['#dff0ff', '#5a4a9a', 1.5]} />
        <directionalLight position={[2.5, 3, 5]} intensity={2.4} color="#eef6ff" />
        <directionalLight position={[-4, -1, 2]} intensity={1.2} color="#8f7dff" />
        <Weapon t={t} />
        {after < 0 && <Pieces t={t} />}
        <Rainbow age={after} />
        {after >= 0 && <group position={[0, 0, -0.7]} scale={2.02}><RuneRing turn={t * 0.35} open={easeOutCubic(after / 0.35)} power={0.24} /></group>}
        <GlowQuads items={[...trails(t), ...latches(t), ...burst(t)]} nearFade={[0.4, 1.2]} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
