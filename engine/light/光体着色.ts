// 光体的着色（光体.ts 备数据、光体探针.ts 抄成探针图、光体组件.tsx 管）：受光的材质在算灯之前取一下探针，方块原色 × 光加进自发光。
// 默认关：关着时着色器源码、程序键都和没有光体时一字不差（主世界、暮色画面不变）；世界开了（`useLightVolumeOn`）才把补丁编进去，开关时让登记过的材质重编。
// 体素材质（engine/voxel/材质.ts）自己调 `patchLightVolume`，乘 vCol.a（发光面是 0，不然熔岩、火被自己的光照成粉白）；
// 别的受光材质（人物、模型、方块网格）由光体组件.tsx 每帧扫场景时套上（`wrapLightVolume`），不挑面。三渲二平涂（engine/三渲二/平涂.tsx）不走灯，读 lightVolLit 自己乘。
// 位置：片元的视空间位置经 lightVolView（光体所在组的世界矩阵⁻¹ × 镜头世界矩阵）换到光体坐标（场景坐标），沿法线挪半格取（取到面前那格空气的探针）。
// 探针图：一层的 W × H × D 格平铺成 W 宽、H·D 高，第 z 片在 [zH, zH + H) 行；竖直方向这里自己插值。rgb = 来光色 × 级（挡光格 0），alpha 是「这格是探针」，插值后先按 alpha 归一，挡光格不把墙面拉暗。
// 照到面上 = 来光色（亮度归一）× 原版亮度曲线(级) × 强，不看朝向（原版光照图也不看）。
// 三层（光体.ts 的 cascades，粗到细）：在细一层里、离它的水平边超过 lightVolK.z 米就全用细的，往边上渐变到粗一层，最粗一层渐变到 0。
import * as THREE from 'three';
import { useWriter, newWriteSlot } from '../core/写入者.ts';

export const LIGHT_LAYERS = 3;
// 下标 0 最细
export const lightVolumeUniforms = {
  lightVolS0: { value: null as THREE.Texture | null },
  lightVolS1: { value: null as THREE.Texture | null },
  lightVolS2: { value: null as THREE.Texture | null },
  lightVolView: { value: new THREE.Matrix4() },
  lightVolMin: { value: Array.from({ length: LIGHT_LAYERS }, () => new THREE.Vector3()) },
  lightVolSize: { value: Array.from({ length: LIGHT_LAYERS }, () => new THREE.Vector3(1, 1, 1)) },
  lightVolDims: { value: Array.from({ length: LIGHT_LAYERS }, () => new THREE.Vector3(1, 1, 1)) },
  // x 强（0 = 还没建好，不取），z 渐变米数
  lightVolK: { value: new THREE.Vector3() },
};

const HEAD = /* glsl */ `
#define LIGHT_VOLUME
uniform sampler2D lightVolS0;
uniform sampler2D lightVolS1;
uniform sampler2D lightVolS2;
uniform mat4 lightVolView;
uniform vec3 lightVolMin[${LIGHT_LAYERS}];
uniform vec3 lightVolSize[${LIGHT_LAYERS}];
uniform vec3 lightVolDims[${LIGHT_LAYERS}];
uniform vec3 lightVolK;
// 光照级 0～1 → 亮度（满级归一到 1）：原版光照图的曲线 x / (4 − 3x)
float lightVolCurve( float x ) {
  x = clamp( x, 0.0, 1.0 );
  return x / ( 4.0 - 3.0 * x );
}
// 点 p 在第 k 层里的贴图坐标；w 是离水平边的远近（0 在边上及外面，渐变米数以内往 1 走）
vec3 lightVolUvw( vec3 p, int k, out float w ) {
  vec3 uvw = ( p - lightVolMin[k] ) / lightVolSize[k];
  vec2 edge = min( uvw.xy, 1.0 - uvw.xy ) * lightVolSize[k].xy;
  w = smoothstep( 0.0, lightVolK.z, min( edge.x, edge.y ) );
  return uvw;
}
// 平铺的 3D 图取一点：xy 交给硬件双线性，z 取上下两片自己插
vec4 lightVolFetch( sampler2D t, vec3 uvw, vec3 dims ) {
  float zf = clamp( uvw.z * dims.z - 0.5, 0.0, dims.z - 1.0 );
  float z0 = floor( zf );
  float z1 = min( z0 + 1.0, dims.z - 1.0 );
  float x = clamp( uvw.x, 0.5 / dims.x, 1.0 - 0.5 / dims.x );
  float y = clamp( uvw.y * dims.y, 0.5, dims.y - 0.5 );
  float rows = dims.y * dims.z;
  return mix( texture( t, vec2( x, ( z0 * dims.y + y ) / rows ) ), texture( t, vec2( x, ( z1 * dims.y + y ) / rows ) ), zf - z0 );
}
// 一层的光，按探针归一
vec3 lightVolLayer( sampler2D ts, vec3 uvw, vec3 dims ) {
  vec4 a = lightVolFetch( ts, uvw, dims );
  float inv = a.a > 1e-3 ? 1.0 / a.a : 0.0;
  return a.rgb * inv;
}`;

// gate：GLSL 表达式，乘在光上（体素材质 vCol.a）
const body = (gate: string) => /* glsl */ `
vec3 lightVolLit = vec3( 0.0 );
if ( lightVolK.x > 0.0 ) {
  vec3 lvP = ( lightVolView * vec4( - vViewPosition, 1.0 ) ).xyz;
  vec3 lvN = normalize( mat3( lightVolView ) * normal );
  float w2, w1, w0;
  vec3 u2 = lightVolUvw( lvP + lvN * 2.0, 2, w2 );
  if ( w2 > 0.0 ) {
    vec3 lvS = lightVolLayer( lightVolS2, u2, lightVolDims[2] ) * w2;
    vec3 u1 = lightVolUvw( lvP + lvN * 1.0, 1, w1 );
    if ( w1 > 0.0 ) {
      lvS = mix( lvS, lightVolLayer( lightVolS1, u1, lightVolDims[1] ), w1 );
      vec3 u0 = lightVolUvw( lvP + lvN * 0.5, 0, w0 );
      if ( w0 > 0.0 ) lvS = mix( lvS, lightVolLayer( lightVolS0, u0, lightVolDims[0] ), w0 );
    }
    float sl = dot( lvS, vec3( 0.2126, 0.7152, 0.0722 ) );
    lightVolLit = lvS / max( sl, 1e-6 ) * lightVolCurve( sl ) * lightVolK.x * ( ${gate} );
    totalEmissiveRadiance += diffuseColor.rgb * lightVolLit;
  }
}
#include <lights_fragment_begin>`;

// 开着没有：编着色器时看（程序键跟着变，开关时重编登记过的材质）
let on = false;
export const lightVolumeOn = () => on;
/** 程序键后缀：关着是空串（键和没有光体时一样） */
export const lightVolumeKey = () => (on ? '|光体' : '');

const MARK = '#define LIGHT_VOLUME';
/** onBeforeCompile 里调（只在开着时）：挂共用 uniform、片元里加光。已经加过的不重加（平涂、防暗这类派生材质会先跑原材质的 onBeforeCompile） */
export const patchLightVolume = (sh: THREE.WebGLProgramParametersWithUniforms, gate = '1.0') => {
  if (sh.fragmentShader.includes(MARK)) return;
  Object.assign(sh.uniforms, lightVolumeUniforms);
  const before = sh.fragmentShader;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <lights_fragment_begin>', body(gate));
  if (sh.fragmentShader === before || !sh.fragmentShader.includes('lightVolView *')) throw new Error('光体：材质的着色器里没有 common、lights_fragment_begin，接不上');
};

// 登记过的材质（开关时要重编）：体素材质自己登记，别的由 wrapLightVolume 登记
const registered = new Set<THREE.Material>();
export const registerLightVolumeMaterial = (m: THREE.Material) => {
  registered.add(m);
};

const wrapped = new WeakSet<THREE.Material>();
/** 受光的 three 自带材质套上光体：onBeforeCompile 先跑原来的再加光，程序键加后缀；关着时和原来一模一样。返回这次是不是新套的 */
export const wrapLightVolume = (m: THREE.Material): boolean => {
  if (wrapped.has(m) || registered.has(m)) return false;
  const lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial || (m as THREE.MeshToonMaterial).isMeshToonMaterial;
  if (!lit || m.userData.noLightVolume) return false;
  wrapped.add(m);
  const before = m.onBeforeCompile;
  const keyOf = m.customProgramCacheKey;
  // three 默认的程序键是 onBeforeCompile 的源码：套了以后源码变了，要先按原来的取
  const baseKey = keyOf === THREE.Material.prototype.customProgramCacheKey ? () => before.toString() : () => keyOf.call(m);
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    if (on) patchLightVolume(sh);
  };
  m.customProgramCacheKey = () => baseKey() + lightVolumeKey();
  registered.add(m);
  if (on) m.needsUpdate = true;
  return true;
};

const setOn = (v: boolean) => {
  if (on === v) return;
  on = v;
  for (const m of registered) m.needsUpdate = true;
};
const slot = newWriteSlot();
const turnOff = () => {
  setOn(false);
  lightVolumeUniforms.lightVolK.value.x = 0;
};
/** 光体组件里调：这一帧开不开光体（卸下时关） */
export const useLightVolumeOn = (v: boolean) => {
  useWriter(slot, turnOff);
  setOn(v);
  if (!v) lightVolumeUniforms.lightVolK.value.x = 0;
};
