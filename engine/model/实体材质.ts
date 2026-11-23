// 实体材质：原版实体渲染的四样效果，按选项挑一个（同选项共用一份材质）。基岩实体.tsx、实体模型.tsx（原版光照的本体和发光层）、魔法酒狐.tsx（发光骨骼）用。
// - 受伤变红：原版 OverlayTexture，贴图颜色（sRGB 数值）往纯红拉 1 − 0xB2/255（见 贴图方盒.tsx 的 HURT_OVERLAY），这里 0～1 按比例给。
// - 光照 '场景'：MeshStandardMaterial 受场景灯光（和 基岩模型.tsx 自带的材质一样：roughness 0.9、镂空 0.5、双面）。
// - 光照 数：原版实体光照 minecraft_mix_light（两盏固定方向光，在 sRGB 数值上乘）× 亮度图亮度（1 = 满亮度 / 夜视），不受场景光。
// - 发光：满亮度、不受光、不过色调映射，画出来就是贴图原色（TLM 的 ysmGlow 骨骼、原版 eyes 层）。
// - 透明度 < 1：半透明、不写深度（原版 entity_translucent）。原版光照时照原版着色器先按贴图 alpha 镂空、再乘透明度（1.20.1 的 .fsh 原文）；
//   场景光、发光是 three 的 opacity，先乘再比镂空。
// - 叠层：同一份几何上再画一遍的层（原版 WardenEmissiveLayer 那种），总是半透明、不写深度；本体可能是另一套着色器，深度差最后一位会闪，polygonOffset 往镜头拉一点。
import * as THREE from 'three';

export type EntityLighting = '场景' | number;
export type EntityMaterialOptions = {
  /** 0～1，原版只有满（受伤后 10 刻、死后）和无两档 */
  hurt?: number;
  /** '场景'（默认）= 受场景灯光；数 = 原版实体光照，亮度 0～1 */
  lighting?: EntityLighting;
  /** 满亮度、不受光；给了就不看 光照 */
  glow?: boolean;
  /** 1（默认）= 镂空不透明；< 1 半透明 */
  opacity?: number;
  /** 叠在同一份几何上的层：半透明、不写深度、polygonOffset（见文件头） */
  overlay?: boolean;
  /** 贴图 alpha 低于它的像素镂空；默认场景光 0.5（同 基岩模型.tsx）、原版光照和发光 0.1（同原版着色器） */
  镂空?: number;
};

const hurtRatio = 1 - 0xb2 / 255;
const MC_LIGHT0 = new THREE.Vector3(0.2, 1, -0.7).normalize();
const MC_LIGHT1 = new THREE.Vector3(-0.2, 1, 0.7).normalize();

// 片元着色器里：受伤在 sRGB 数值上往纯红拉，原版光照也在 sRGB 数值上乘（线性空间里乘的话深色贴图偏暗）
const inject = (mat: THREE.Material, uniforms: Record<string, { value: unknown }>, vanillaLighting: boolean, programName: string) => {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    if (vanillaLighting) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMcNormal;')
        .replace('#include <begin_vertex>', 'vMcNormal = normalize( mat3( modelMatrix ) * normal );\n#include <begin_vertex>');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float mcHurt;\n${vanillaLighting ? 'varying vec3 vMcNormal;\nuniform vec3 mcLight0;\nuniform vec3 mcLight1;\nuniform float mcBright;\nuniform float mcAlpha;' : ''}`,
      )
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n  diffuseColor.rgb = sRGBTransferEOTF( vec4( mix( sRGBTransferOETF( vec4( diffuseColor.rgb, 1.0 ) ).rgb, vec3( 1.0, 0.0, 0.0 ), mcHurt ), 1.0 ) ).rgb;',
      );
    if (vanillaLighting) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        [
          'vec3 mcN = normalize( vMcNormal );',
          'float mcShade = min( 1.0, ( max( 0.0, dot( mcLight0, mcN ) ) + max( 0.0, dot( mcLight1, mcN ) ) ) * 0.6 + 0.4 ) * mcBright;',
          'outgoingLight = sRGBTransferEOTF( vec4( sRGBTransferOETF( vec4( outgoingLight, 1.0 ) ).rgb * mcShade, 1.0 ) ).rgb;',
          // 透明度在镂空之后乘（原版 .fsh：贴图 alpha < 0.1 丢掉，再乘顶点色）
          'diffuseColor.a *= mcAlpha;',
          '#include <opaque_fragment>',
        ].join('\n'),
      );
    }
  };
  // 着色器代码只分这几种，数值都走 uniform：程序共用
  mat.customProgramCacheKey = () => programName;
};

// 缓存按最近使用排（Map 的插入顺序，取到就挪到最后）。两种释放：
// - 超过上限从最久没用的丢（受伤渐变这类每帧一个新键的会攒很多）；
// - 持有实体贴图：组件挂上时持有、卸载时放手，一张贴图没人持有了就把它的材质全丢。
// 丢的同时 dispose（释放 GPU 上的着色器程序）；还挂在 mesh 上的被丢了也不出错，下次画时 three 会重新编译，组件下一帧取到的是新对象。
const materialCache = new Map<string, THREE.Material>();
let limit = 512;
const holdCount = new Map<string, number>();
const roundMilli = (x: number) => Math.round(x * 1000) / 1000;

const releaseKey = (cacheKey: string) => {
  materialCache.get(cacheKey)?.dispose();
  materialCache.delete(cacheKey);
};

/** 缓存上限（条），默认 512；改小时立刻丢多出来的 */
export const setEntityMaterialCacheLimit = (n: number) => {
  limit = Math.max(1, Math.floor(n));
  for (const cacheKey of materialCache.keys()) {
    if (materialCache.size <= limit) break;
    releaseKey(cacheKey);
  }
};
export const entityMaterialCacheCount = () => materialCache.size;

/** 丢掉一张贴图的全部材质（不管有没有人持有） */
export const releaseEntityMaterial = (texture: THREE.Texture) => {
  for (const cacheKey of [...materialCache.keys()]) if (cacheKey.startsWith(`${texture.uuid}|`)) releaseKey(cacheKey);
};

/** 持有一张贴图的材质（组件挂上时调），返回放手的函数（卸载时调）；最后一个放手时 释放实体材质 */
export const holdEntityTexture = (texture: THREE.Texture): (() => void) => {
  holdCount.set(texture.uuid, (holdCount.get(texture.uuid) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const n = (holdCount.get(texture.uuid) ?? 1) - 1;
    if (n > 0) holdCount.set(texture.uuid, n);
    else {
      holdCount.delete(texture.uuid);
      releaseEntityMaterial(texture);
    }
  };
};

/** 按选项取材质（同贴图、同选项返回同一个对象，可以放心每帧调） */
export const entityMaterial = (texture: THREE.Texture, options: EntityMaterialOptions = {}): THREE.Material => {
  const hurtLevel = roundMilli(Math.min(1, Math.max(0, options.hurt ?? 0)) * hurtRatio);
  const opacity = roundMilli(options.opacity ?? 1);
  const lighting: EntityLighting = options.glow ? 1 : (options.lighting ?? '场景');
  const sceneLight = lighting === '场景' && !options.glow;
  const cutout = options.镂空 ?? (sceneLight ? 0.5 : 0.1);
  const cacheKey = [texture.uuid, hurtLevel, opacity, options.glow ? '发光' : lighting === '场景' ? '场景' : roundMilli(lighting), cutout, options.overlay ? '叠层' : ''].join('|');
  let mat = materialCache.get(cacheKey);
  if (mat) {
    materialCache.delete(cacheKey);
    materialCache.set(cacheKey, mat);
    return mat;
  }
  const transparent = opacity < 1 || !!options.overlay;
  const sharedParams = {
    map: texture,
    alphaTest: cutout,
    side: THREE.DoubleSide,
    transparent: transparent,
    opacity: opacity,
    depthWrite: !transparent,
    ...(options.overlay ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } : {}),
  };
  const hurtUniform = { mcHurt: { value: hurtLevel } };
  if (sceneLight) {
    mat = new THREE.MeshStandardMaterial({ ...sharedParams, roughness: 0.9 });
    if (hurtLevel > 0) inject(mat, hurtUniform, false, '实体-场景光-受伤');
  } else if (options.glow) {
    mat = new THREE.MeshBasicMaterial({ ...sharedParams, toneMapped: false });
    if (hurtLevel > 0) inject(mat, hurtUniform, false, '实体-发光-受伤');
  } else {
    // 透明度走 uniform、在镂空之后乘（见文件头），material.opacity 留 1
    mat = new THREE.MeshBasicMaterial({ ...sharedParams, opacity: 1 });
    inject(mat, { ...hurtUniform, mcLight0: { value: MC_LIGHT0 }, mcLight1: { value: MC_LIGHT1 }, mcBright: { value: roundMilli(lighting as number) }, mcAlpha: { value: opacity } }, true, '实体-原版光照');
  }
  materialCache.set(cacheKey, mat);
  if (materialCache.size > limit) releaseKey(materialCache.keys().next().value!);
  return mat;
};

/** 原版实体光照的明暗系数（不含亮度图），给测试和要在 CPU 上算颜色的地方用：法线 n 已归一化 */
export const vanillaEntityShade = (n: readonly [number, number, number]): number => {
  const d = (l: THREE.Vector3) => Math.max(0, l.x * n[0] + l.y * n[1] + l.z * n[2]);
  return Math.min(1, (d(MC_LIGHT0) + d(MC_LIGHT1)) * 0.6 + 0.4);
};
