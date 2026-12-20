// 体素世界的材质：把 lib/体素/网格.ts 建出来的面组画出来。贴图是 lib/真实方块图集.ts 的原版贴图图集（多级纹理照 Voxy MipGen）。
// 材质、灯和导出网格（lib/方块网格.tsx）一样（用户 10-01：程序填充颜色必须和导出网格一致）：MeshStandardMaterial、粗糙度 0.95、贴图 × 染色 × 同一套灯，加自身颜色 × 自发光系数打底（见 lib/光照配比.ts）。
//
// 接口：
//   `voxelMaterial`(类)：实心 / 镂空 / 实心树叶 / 水 / 花草 / 半透明 六种材质（共用一份）
//   `faceGroupMesh`(面组, 类, 原点, 格)：一组面 → three 网格（一格 格 米）；`挑朝向`(网格, 看得见) 每帧只画朝着镜头的几组朝向。只有水、半透明两类还逐网格画（和别的半透明物体按远近排），
//   其余四类和阴影由 批绘制.ts 的代理物体一次画完（顶点着色器里的 `uSec` 是它给每个区段设的平移缩放，逐网格画时是 (0,0,0,1)）；`背光朝向`(光向) 是阴影要画的几组
// 顶点里带：位置（以格为单位 × 64 的整数）、uv（× 16，以格为单位）、贴图号（+ 4096 × 乘染色 + 8192 × 随机转）和叠加贴图号、染色 rgb（sRGB 字节）。
//
// 照 Voxy 做的（quads.frag）：
// - 合并出来的大面按格平铺：uv 以格为单位取 fract，多级纹理级别按没取 fract 的 uv 的导数算（textureGrad）。
// - 镂空：按第 0 级贴图的透明度丢像素，颜色用多级纹理的（远处叶子洞照样在，颜色不发暗）。
// - 面朝向亮度不烤（Voxy 烤，这里照 Photon 交给灯算，见 lib/体素/网格.ts）。粗级实心树叶用图集的实心版（见 lib/真实方块图集.ts）。
// 高光随贴图（用户 10-09）：很暗的方块（黑暗森林林冠，线性反照率 0.001～0.017）漫反射近乎 0，高光（F0 0.04）不乘贴图就是一片没花纹的平面；
// 所以高光乘贴图明暗（该点亮度 ÷ 整张贴图平均亮度），整片平均亮度不变。
// 台阶并色（用户 10-10，远山摩尔纹）：远处台阶顶面白、侧面棕，缩到一两个像素高时交替取样拍出同心弧纹，Voxy、DH 都不处理。
// 一格在画布上约 6 个像素以下开始、约 2 个混满（`fwidth(vW)`）：顶面侧面的颜色往「两面各一半」混、贴图往 1×1 平均色取；受光各按自己的朝向算。
// 原先侧面法线也整个掰成朝上，朝太阳时背光的侧面按直射算，远山发白（望远真值对比，预览 1115-0912-远景发白-根因和修法），用户 11-15 定不再掰。
// 屏幕 AO 按它减弱用户不要（「去 ao 不行 远处糊成一团」），只做 `farAo` 的按距离减弱；只把侧面混成顶面试过，积雪山变灰白，和近处对不上。
// 4K 下重新比过（用户 11-17）：只关「贴图往 1×1」草顶出褐绿迷宫纹，两样全关 6-2-5 冰刺雪山摩尔纹很重，用户看整段视频后定保留（试看分支存标签 `实验/台阶并色分级`）。
import * as THREE from 'three';
// 屏幕 AO 第 1 遍时置 1（lib/体素/屏幕AO.tsx），所有体素材质共用
export const aoPassUniform = { value: 0 };
// 远处的屏幕 AO 按离镜头距离（米）减弱：起 米以内全留，到 满 米减到只留 留，中间 smoothstep。远处台阶内角每级压一道暗线会叠成摩尔纹，但全去掉用户不要（「去 ao 不行 远处糊成一团」）。
// 留五成（三成时中景冰刺发平）；用户要「按距离来算 然后平滑过渡」。300、900 米：6-2-5 的 24 mm 镜头、2K 下一格 1 米在约 285 米处 6 个像素、约 850 米处 2 个像素，取整对上
export const farAo = { start: 300, full: 900, keep: 0.5 };
// 第 d 米处 AO 留几成（着色器里同一个式子）
export const farAoKeep = (distM: number) => {
  const t = Math.min(1, Math.max(0, (distM - farAo.start) / (farAo.full - farAo.start)));
  return 1 - (1 - farAo.keep) * t * t * (3 - 2 * t);
};
import type { V3 } from '../model/parts.tsx';
import { selfLight, blockGlow, terrainLightGain, terrainLightGainHead, terrainLightGainBody } from '../light/光照配比.ts';
import { orderInGroup } from '../core/稳定排序.ts';
import { blockAtlas, blockAtlasGlsl } from './真实方块图集.ts';
import { posScale, groupCount, skirtGroupStart, type FaceGroup } from './网格.ts';
import { uploadVertices, vertexAttribute, returnBuffer, type VertexArray } from './容器池.ts';
import { sectionDisplacement, sectionGame, displacementDecl, displaceVertex, quadIndices, plantClearMax } from './批绘制.ts';
import { defaultBlockTable } from './真实方块表.ts';
import { patchWaterShader } from './水面.ts';
import { patchLeafShader, tintedLeafExpr } from '../light/树叶透光.ts';
import { lightVolumeOn, lightVolumeKey, patchLightVolume, registerLightVolumeMaterial } from '../light/光体着色.ts';
import { debugShaderOn, patchDebugShader } from './调试.tsx';
import { gradeTrial } from './分级色调.ts';
import { patchTextureAnimation, registerTextureAnimationMaterial, textureAnimationKey, textureAnimationOn } from './贴图动画.ts';

const VERT_HEAD = `
${displacementDecl}
attribute vec4 tex;
attribute vec4 col;
varying vec2 vBUv; varying vec2 vTex; varying vec4 vCol; varying vec3 vTint; varying vec3 vW; varying float vTop;`;
// 只有真的编译体素材质才需要图集。导入模块时不取图、不解 PNG。
const fragmentHead = () => `
uniform sampler2D blockAtlas;
uniform float selfLight;
uniform float blockGlow;
${terrainLightGainHead}
varying vec2 vBUv; varying vec2 vTex; varying vec4 vCol; varying vec3 vTint; varying vec3 vW; varying float vTop;
float specMask;
float farK;
// 标了满亮的叠加层（暮色城堡符文砖的符文，游戏里 block_light 15）这一点盖了多少（fragMap 里设）：照叠画网格时画（用户 12-02 要符文和以前一致），
// 那时符文是单独一层镂空面、顶点色是饱和的黄，方块网格.tsx 的镂空层把它当树叶加了逆光暖色；这里同样受光、加同一段透光（下面 patchLeafShader），不按游戏的不受光照画
float glowK = 0.0;
uniform float aoPass;
${blockAtlasGlsl()}`;
// 镂空：按第 0 级的透明度丢像素（Voxy quads.frag）；随机转：草方块、泥土这类方块的顶面按这一格在世界里的位置转 0/90/180/270°
// 多级纹理级别按图集的格边长算（原版 16 → 0～4 级；材质包 32x 的高清图集 32 → 0～5 级），最粗一级是 1×1 的平均色。
// 模板里「第 4 级」的说明是 16 时的：模板里的字会进着色器源码，改了默认画面的着色器就和以前不是同一份
// 两面（只花草）：背面单面的丢掉（同原来剔背面），两面的按顶点里记的 S 把 u 翻回背面原来的贴图（网格.ts 的 两面）
// 随机模型（只实心）：顶点里标了的面按这一格的游戏坐标挑候选，换贴图、转 uv（exactVariantGlsl）
const fragMap = (cutout: boolean, twoSided: boolean, exact: boolean, useSpecMask: boolean, cell = blockAtlas().cell, top = Math.log2(cell)) => `
  {
    float fl = floor(vTex.x / 4096.0 + 0.001);
    float layer = vTex.x - fl * 4096.0;
    bool tinted = mod(fl, 2.0) > 0.5;
    vec2 uv = vBUv;${twoSided ? `
    if (!gl_FrontFacing) {
      if (vSide < 0.5) discard;
      if (vSide > 1.5) uv.x = (floor(vSide + 0.5) - 1.0) / 16.0 - uv.x;
    }` : ''}
    vec2 tc = uv * ${cell}.0;
    float lod = clamp(log2(max(max(length(dFdx(tc)), length(dFdy(tc))), 1e-6)), 0.0, ${top}.0);
    // 台阶并色的远处系数（见文件头）：一格在画布上约 6 个像素以下开始、约 2 个像素混满；贴图往 1×1 的平均色取
    farK = ${gradeTrial()['并色'] === false ? '0.0' : 'vTop < 65000.0 ? smoothstep(0.16, 0.5, length(fwidth(vW))) : 0.0'};
    lod = mix(lod, ${top}.0, farK);
    vec2 f = fract(uv);
    if (fl > 1.5) {
      vec2 cell = floor(vW.xz);
      float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      vec2 c = f - 0.5;
      c = h < 0.25 ? c : h < 0.5 ? vec2(-c.y, c.x) : h < 0.75 ? -c : vec2(c.y, -c.x);
      f = clamp(c + 0.5, 0.0, 0.9999);
    }${exact ? '\n    if (vVar > 0.5) exactVariant(layer, f);' : ''}
    vec2 auv = atlasUv(layer, f);
    ${cutout ? `vec4 t0 = textureLod(blockAtlas, auv, 0.0);
    if (t0.a < 0.5) discard;
    vec4 t = lod > 0.0 ? textureLod(blockAtlas, auv, lod) : t0;
    t.a = 1.0;` : 'vec4 t = textureLod(blockAtlas, auv, lod);'}
    ${useSpecMask ? `// 高光按贴图花纹压（见 高光随贴图）：这一点的亮度 ÷ 整张贴图的平均亮度（多级纹理最粗级 1×1 就是平均），平均下来还是 1
    if (lod >= ${top}.0 - 1e-4) {
      specMask = 1.0;
    } else {
      const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
      float la = dot(textureLod(blockAtlas, auv, ${top}.0).rgb, Y);
      specMask = la > 1e-4 ? clamp(dot(t.rgb, Y) / la, 0.0, 2.5) : 1.0;
    }` : ''}
    vec3 tint = vTint;
    if (tinted) t.rgb *= tint;
    if (vTex.y < 65000.0) {
      bool glow = vTex.y > 4095.5;
      vec2 ouv = atlasUv(glow ? vTex.y - 4096.0 : vTex.y, f);
      vec4 o = textureLod(blockAtlas, ouv, lod);
      float ok = mix(step(0.5, textureLod(blockAtlas, ouv, 0.0).a), o.a, farK);
      t.rgb = mix(t.rgb, o.rgb * tint, ok);
      if (glow) glowK = ok;
    }
    // 台阶并色（见文件头）：一格在画面上小了，顶面、侧面都往两面各一半的颜色混
    {
      float k = farK;
      if (k > 0.0) {
        float tf = floor(vTop / 4096.0 + 0.001);
        vec4 tt = textureLod(blockAtlas, atlasUv(vTop - tf * 4096.0, f), lod);
        if (tf > 0.5) tt.rgb *= tint;
        t.rgb = mix(t.rgb, tt.rgb, 0.5 * k);
      }
    }
    diffuseColor.rgb *= t.rgb;
    diffuseColor.a *= t.a;
  }`;

// 随机模型在着色器里挑（真实方块表.ts 的 shaderSet、网格.ts 文件头）：照 1.20.1 的 Mth.getSeed、LegacyRandomSource（方块随机.ts，那边有和游戏对过的单测），
// 64 位乘法拆成 32 × 32 → 64 位（每段 16 位）用 uint 算，48 位随机源状态存成 uvec2(高 16 位, 低 32 位)。
// 格子：顶点位置（区段里、格 × 64）照面的朝向往里退半格取整，加区段的游戏原点（uGame，批绘制逐区段设）就是游戏方块坐标
const exactVariantGlsl = `
uniform highp ivec3 uGame;
uniform highp sampler2D uVariants;
// 不用 flat varying：四顶点同值，去掉 flat 可避免 ANGLE Metal 为 LAST 激发顶点每帧重写索引缓冲
varying float vVar;
varying vec3 vLoc;
highp uvec2 vrMulFull(highp uint a, highp uint b) {
  highp uint a0 = a & 0xffffu, a1 = a >> 16u, b0 = b & 0xffffu, b1 = b >> 16u;
  highp uint p00 = a0 * b0, p01 = a0 * b1, p10 = a1 * b0, p11 = a1 * b1;
  highp uint mid = (p00 >> 16u) + (p01 & 0xffffu) + (p10 & 0xffffu);
  return uvec2(p11 + (p01 >> 16u) + (p10 >> 16u) + (mid >> 16u), (mid << 16u) | (p00 & 0xffffu));
}
highp uvec2 vrMul(highp uvec2 a, highp uvec2 b) { highp uvec2 p = vrMulFull(a.y, b.y); return uvec2(p.x + a.x * b.y + a.y * b.x, p.y); }
highp uvec2 vrAdd(highp uvec2 a, highp uvec2 b) { highp uint lo = a.y + b.y; return uvec2(a.x + b.x + (lo < a.y ? 1u : 0u), lo); }
highp uvec2 vrSext(highp uint v) { return uvec2((v & 0x80000000u) != 0u ? 0xffffffffu : 0u, v); }
highp uvec2 vrState;
void vrSeed(highp uvec2 s) { vrState = uvec2((s.x ^ 0x5u) & 0xffffu, s.y ^ 0xdeece66du); }
highp uint vrNext() {
  highp uvec2 p = vrAdd(vrMul(vrState, uvec2(0x5u, 0xdeece66du)), uvec2(0u, 0xbu));
  vrState = uvec2(p.x & 0xffffu, p.y);
  return (vrState.x << 16u) | (vrState.y >> 16u);
}
// (int) nextLong()：模式 0 是 随机源(种子) 的，模式 1（多部件）是 随机源(随机源(种子).nextLong()) 的
highp uint vrRoll(highp ivec3 g, float mode) {
  highp uvec2 l = vrSext(uint(g.x) * 3129871u) ^ vrMul(vrSext(uint(g.z)), uvec2(0u, 116129781u)) ^ vrSext(uint(g.y));
  l = vrAdd(vrMul(vrMul(l, l), uvec2(0u, 42317861u)), vrMul(l, uvec2(0u, 11u)));
  vrSeed(uvec2(l.x >> 16u, (l.x << 16u) | (l.y >> 16u)));
  if (mode > 0.5) {
    highp uint i = vrNext(), j = vrNext();
    highp uvec2 k = vrAdd(uvec2(i, 0u), vrSext(j));
    vrSeed(k);
  }
  vrNext();
  return vrNext();
}
void exactVariant(inout float layer, inout vec2 f) {
  int tag = int(floor(vVar + 0.5)) - 1;
  int row = tag >> 3, dir = tag & 7;
  vec3 n = dir == 0 ? vec3(1.0, 0.0, 0.0) : dir == 1 ? vec3(-1.0, 0.0, 0.0) : dir == 2 ? vec3(0.0, 1.0, 0.0) : dir == 3 ? vec3(0.0, -1.0, 0.0) : dir == 4 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -1.0);
  highp ivec3 c = ivec3(floor(vLoc / 64.0 - 0.5 * n));
  highp ivec3 g = uGame + ivec3(c.x, c.z, -c.y);
  vec4 head = texelFetch(uVariants, ivec2(0, row), 0);
  int count = int(head.y + 0.5);
  highp uint roll = vrRoll(g, head.x);
  int pick = 0;
  // Math.abs(Integer.MIN_VALUE) 还是负的，getWeightedItem 落在第一项
  // head.z = 总权重，head.w = 等权步长（>0 时 O(1) 整除直接算出 pick，省去最多 16 次循环 texelFetch）
  if (roll != 0x80000000u) {
    highp uint mag = (roll & 0x80000000u) != 0u ? ~roll + 1u : roll;
    highp uint idx = mag % uint(head.z + 0.5);
    if (head.w > 0.5) {
      pick = int(idx / uint(head.w + 0.5));
    } else {
      float index = float(idx);
      for (int m = 0; m < 16; m++) { // 一套最多 16 个候选（真实方块表.ts 的 shaderMaxCount）
        if (m >= count) break;
        if (index < texelFetch(uVariants, ivec2(1 + 2 * m, row), 0).x) { pick = m; break; }
      }
    }
  }
  vec4 a = texelFetch(uVariants, ivec2(1 + 2 * pick, row), 0), b = texelFetch(uVariants, ivec2(2 + 2 * pick, row), 0);
  float d = dir == 0 ? a.y : dir == 1 ? a.z : dir == 2 ? a.w : dir == 3 ? b.x : dir == 4 ? b.y : b.z;
  float turn = floor(d / 4096.0 + 0.001);
  layer = d - turn * 4096.0;
  int t = int(turn + 0.5);
  vec2 q = (t & 1) != 0 ? f.yx : f;
  if ((t & 2) != 0) q.x = 1.0 - q.x;
  if ((t & 4) != 0) q.y = 1.0 - q.y;
  f = clamp(q, 0.0, 0.9999);
}`;
let variantTexture: THREE.DataTexture | null = null;
const variantUniform = () => {
  if (!variantTexture) {
    const { data, width, height } = defaultBlockTable.variantShader;
    // 在上传给 GPU 的副本里把每行总权重写进 head.z、等权步长写进 head.w，不改原始表
    const packed = new Float32Array(data);
    for (let row = 0; row < height; row++) {
      const base = row * width * 4;
      const count = Math.round(packed[base + 1]!);
      if (count <= 0) continue;
      const total = packed[base + (2 * count - 1) * 4]!;
      packed[base + 2] = total;
      const firstW = packed[base + 4]!;
      let uniform = firstW > 0;
      for (let m = 1; m < count && uniform; m++) {
        if (packed[base + (1 + 2 * m) * 4]! !== (m + 1) * firstW) uniform = false;
      }
      packed[base + 3] = uniform ? firstW : 0;
    }
    variantTexture = new THREE.DataTexture(packed, width, height, THREE.RGBAFormat, THREE.FloatType);
    variantTexture.minFilter = variantTexture.magFilter = THREE.NearestFilter;
    variantTexture.needsUpdate = true;
  }
  return { value: variantTexture };
};

// 屏幕 AO 第 1 遍的 alpha（AO 减掉的比例，见 远处AO）；试看 分级色调 的 AO：'关' 全减掉、'满' 不按距离减（分级色调.ts）
const aoAlphaExpr = () => {
  const ao = gradeTrial().AO;
  if (ao === '关') return '1.0';
  if (ao === '满') return '0.0';
  return `smoothstep(${farAo.start.toFixed(1)}, ${farAo.full.toFixed(1)}, length(vViewPosition)) * ${(1 - farAo.keep).toFixed(3)}`;
};

// 清草（VoxelWorld 的 clearPlants，矩形由批绘制按代理物体的位置减好传进来）：顶点往面心挪 0.4 格（网格.ts 的 markTowardCenter）落在矩形里就丢。
// 插在位移之前（实心那段要位移前的位置），这里自己算位移后的位置。十字面四个顶点落同一格，整张一起清；合并过的沿轴大面（雪层、地毯）跨矩形边时按顶点插值从中间切开
const plantClearVertexHead = `uniform vec4 uPlantClear[${plantClearMax}]; uniform int uPlantClearN; varying float vClear;`;
const plantClearVertex = `  {
    float toward = floor(tex.w / 32.0);
    vec2 at = (transformed.xy + (vec2(mod(toward, 3.0), floor(toward / 3.0)) - 1.0) * 25.6) * uSec.w + uSec.xy;
    vClear = 0.0;
    for (int i = 0; i < ${plantClearMax}; i++) {
      if (i >= uPlantClearN) break;
      vec4 r = uPlantClear[i];
      if (at.x > r.x && at.y > r.y && at.x < r.z && at.y < r.w) vClear = 1.0;
    }
  }`;

export type MaterialClass = '实心' | '镂空' | '实心树叶' | '水' | '花草' | '半透明';
const mats = new Map<MaterialClass, THREE.Material>();
// 各类的绘制先后固定（engine/core/稳定排序.ts）：地标网格和导入的地形有深度一样的地方，谁盖谁不能随这一帧挑到的区段变。半透明加在最后，前五类的相对先后不变
const materialClasses = ['实心', '镂空', '实心树叶', '水', '花草', '半透明'];
const materialClassGroups = {};
export const voxelMaterial = (materialClass: MaterialClass) => {
  let cached = mats.get(materialClass);
  if (cached) return cached;
  const atlas = blockAtlas();
  const mat = new THREE.MeshStandardMaterial({
    roughness: materialClass === '水' ? 0.1 : 0.95,
    metalness: 0,
    flatShading: true,
    emissive: '#ffffff',
    // 半透明（冰、染色玻璃、力场，渲染层 2）照贴图透明度混，不写深度，和水一样排在屏幕 AO 之后画（屏幕AO.tsx 的 drawLater）
    transparent: materialClass === '水' || materialClass === '半透明',
    depthWrite: materialClass !== '水' && materialClass !== '半透明',
    // 花草两面画（网格.ts 文件头）：成对的正反面只出一张；平面着色的法线按屏幕导数算，背面不用翻
    side: materialClass === '花草' ? THREE.DoubleSide : THREE.FrontSide,
  });
  const tex = materialClass === '实心树叶' ? atlas.solid : atlas.original;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.blockAtlas = { value: tex };
    sh.uniforms.selfLight = selfLight;
    sh.uniforms.blockGlow = blockGlow;
    sh.uniforms.terrainLightGain = terrainLightGain;
    sh.uniforms.aoPass = aoPassUniform;
    sh.uniforms.uSec = sectionDisplacement;
    // vW：世界坐标里的格（随机转按格算）：缩放（一格 格 米）逐网格画时在 modelMatrix 里、批绘制时在 uSec.w 里，除回去
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  ${displaceVertex}\n  vBUv = uv / 16.0; vTex = tex.xy; vTop = tex.z; vCol = col; vTint = pow(col.rgb, vec3(2.2)); vW = (modelMatrix * vec4(transformed, 1.0)).xyz / max(length(modelMatrix[0].xyz) * uSec.w * 64.0, 1e-6);`);
    // 随机模型（见 exactVariantGlsl）：位置取平移缩放之前的（区段里的格 × 64）
    if (materialClass === '实心') {
      sh.uniforms.uGame = sectionGame;
      sh.uniforms.uVariants = variantUniform();
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vVar; varying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vVar = tex.w; vLoc = transformed;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${exactVariantGlsl}`);
    }
    if (materialClass === '花草') {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying float vSide;\n${plantClearVertexHead}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n  vSide = mod(tex.w, 32.0);\n${plantClearVertex}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSide; varying float vClear;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vClear > 0.5) discard;');
    }
    // 半透明、镂空里标了满亮的面（暮色力场、城堡门的符文层，模型 forge_data block_light 15，网格.ts 记在顶点「两面」那格）：不受光照，贴图 × 染色原样出，同导出网格的 unlit（方块网格.tsx 的 MeshBasicMaterial）
    const unlitFlag = materialClass === '半透明' || materialClass === '镂空';
    if (unlitFlag) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUnlit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUnlit = tex.w;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUnlit;');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead()}`)
      .replace('#include <lights_fragment_end>', terrainLightGainBody)
      .replace('#include <map_fragment>', fragMap(materialClass === '镂空' || materialClass === '花草', materialClass === '花草', materialClass === '实心', materialClass !== '水'))
      // 水的高光是倒影（粗糙度 0.1），不压
      .replace('#include <aomap_fragment>', materialClass === '水' ? '#include <aomap_fragment>' : '#include <aomap_fragment>\n  reflectedLight.directSpecular *= specMask;\n  reflectedLight.indirectSpecular *= specMask;')
      // 发光方块：顶点色第 4 个字节是 255 − 贴图发光（网格.ts），乘发光倍数（光照配比.ts 的 blockGlow，默认 0），和全片的自发光取大的
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * max(selfLight, (1.0 - vCol.a) * blockGlow);')
      // 屏幕 AO 第 1 遍（aoPass = 1）：alpha 输出 AO 减掉的比例（见 远处AO），AO 按 1 − alpha 压（lib/体素/屏幕AO.tsx）
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n  if (aoPass > 0.5) gl_FragColor.a = ${aoAlphaExpr()};`);
    if (unlitFlag) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'if (vUnlit > 0.5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
    // 水：波纹、菲涅尔、天光反射，和导出网格的水同一段（lib/水面.ts）；主世界的海另走光影海面（水面.ts 的 waterSea）
    if (materialClass === '水') patchWaterShader(sh, 'true', { sea: true });
    // 树叶逆光透出暖色，和导出网格的树叶同一段（lib/树叶透光.ts）；镂空里不染色的（玻璃之类）不算
    if (materialClass === '镂空' || materialClass === '实心树叶') patchLeafShader(sh, tintedLeafExpr('vCol'));
    // 实心里只有标了满亮的叠加层（城堡符文，见 glowK）照导出网格当树叶透光
    if (materialClass === '实心') patchLeafShader(sh, 'glowK > 0.5');
    // 光体（发光方块照亮周围，engine/light/光体着色.ts）：世界开了才编进去；发光的面（vCol.a 是 0）不加
    if (lightVolumeOn()) patchLightVolume(sh, 'vCol.a');
    // 会动的方块贴图（火这类，贴图动画.ts）：作品开了才编进去
    if (textureAnimationOn()) patchTextureAnimation(sh);
    // 地形调试（试看 区域、区域遮罩、级别遮罩、材质遮罩、按级着色、世界网格，调试.tsx）：没开时不改源码
    if (debugShaderOn()) patchDebugShader(sh, materialClass);
  };
  mat.customProgramCacheKey = () => `体素-${materialClass}${lightVolumeKey()}${textureAnimationKey()}`;
  registerLightVolumeMaterial(mat);
  registerTextureAnimationMaterial(mat);
  // 屏幕空间 AO（lib/体素/屏幕AO.tsx）：方块压暗（同 Voxy 只压 LOD 地形）；花草不挡也不压（游戏平滑光照里花草本来也不挡光）；水半透明，AO 之后再画
  if (materialClass === '花草') mat.userData.screenAo = '不挡';
  else if (materialClass === '半透明') {
    // 透明的本来就在 AO 之后画、不挡不压；不是水，不进水那一下写深度
  } else if (materialClass !== '水') {
    mat.userData.screenAo = '压暗';
    mat.userData.aoByAlpha = true;
  } else {
    mat.userData.waterLevel = true;
    // 编进了主世界海面（patchWaterShader 的 sea）：屏幕AO 按这个查这一帧画不画得到海（水面.ts 的 prepareSea）
    mat.userData.sea = true;
  }
  orderInGroup(mat, materialClassGroups, materialClasses.indexOf(materialClass), materialClasses.length);
  mats.set(materialClass, mat);
  return mat;
};

// 逐网格画的（水）共用一份四边形索引（0 1 2 0 2 3，每面 +4），按用到的最大面数长；共用同一个 BufferAttribute，显存里只有一份
let sharedQuadIndex: THREE.BufferAttribute | null = null;
const quadIndexFor = (quads: number) => {
  if (!sharedQuadIndex || sharedQuadIndex.count < quads * 6) {
    const quadCount = Math.max(quads, sharedQuadIndex ? (sharedQuadIndex.count / 6) * 2 : 1 << 16);
    sharedQuadIndex = new THREE.BufferAttribute(quadIndices(new Uint32Array(quadCount * 6)), 1);
  }
  return sharedQuadIndex;
};

// 一组面 → 网格（全部朝向都在里面，每帧用 挑朝向 只画朝着镜头的几组）。原点：体素块原点（世界坐标，米）；格：一格几米；盒子：范围（场景坐标）
export type VoxelMesh = THREE.Mesh & { userData: { segment: number[]; upload: () => void } };
// 第一次被哪个视锥碰到才传顶点：three 对碰到的物体紧接着 objects.update，那时属性要已经有容器
function uploadWhenHit(this: VoxelMesh, frustum: THREE.Frustum) {
  const hit = frustum.intersectsObject(this);
  if (hit) this.userData.upload();
  return hit;
}
export const faceGroupMesh = (ctx: WebGL2RenderingContext, group: FaceGroup, materialClass: MaterialClass, origin: number[], cellM: number, box: number[]): VoxelMesh | null => {
  if (!group.n) return null;
  const geo = new THREE.BufferGeometry<THREE.NormalOrGLBufferAttributes>();
  const pos = vertexAttribute(ctx, group.pos, 3);
  const uv = vertexAttribute(ctx, group.uv, 2);
  const tex = vertexAttribute(ctx, group.tex, 4);
  const col = vertexAttribute(ctx, group.col, 4, true);
  geo.setAttribute('position', pos);
  geo.setAttribute('uv', uv);
  geo.setAttribute('tex', tex);
  geo.setAttribute('col', col);
  geo.setIndex(quadIndexFor(group.n));
  geo.setDrawRange(0, group.n * 6);
  // 位置存的是 以格为单位 × 64 的整数：网格缩小 64 / 格 倍；包围球按盒子给（three 自己算会按整数坐标算）
  const k = posScale / cellM;
  const center = [(box[0] + box[3]) / 2 - origin[0], (box[1] + box[4]) / 2 - origin[1], (box[2] + box[5]) / 2 - origin[2]];
  const radius = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(center[0] * k, center[1] * k, center[2] * k), radius * k);
  const mesh = new THREE.Mesh(geo as unknown as THREE.BufferGeometry, [voxelMaterial(materialClass)]) as unknown as VoxelMesh;
  mesh.userData.segment = group.segment;
  // 传完不留数组的引用：CPU 这边那份归 世界.tsx 的 `kept` 管，被它挤掉就该放
  let toUpload: [THREE.GLBufferAttribute, VertexArray][] | null = [[pos, group.pos], [uv, group.uv], [tex, group.tex], [col, group.col]];
  mesh.userData.upload = () => {
    if (!toUpload) return;
    for (const [attr, array] of toUpload) uploadVertices(ctx, attr, array);
    toUpload = null;
  };
  mesh.intersectsFrustum = uploadWhenHit;
  mesh.position.set(origin[0], origin[1], origin[2]);
  mesh.scale.setScalar(1 / k);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
};

// 释放逐网格画的网格：顶点容器还回池。three 的 dispose 会删它看到的属性和索引，所以先摘掉：
// 共用索引还挂在别的网格上，删了下一帧又要重传 1.57 MB；它按用到的最大面数翻倍长，换下来的旧索引没人引用后由垃圾回收放掉，最多留一串翻倍的
export const releaseVoxelMeshes = (ctx: WebGL2RenderingContext, meshes: VoxelMesh[]) => {
  for (const mesh of meshes) {
    for (const attr of Object.values(mesh.geometry.attributes)) returnBuffer(ctx, (attr as unknown as THREE.GLBufferAttribute).buffer);
    const geo = mesh.geometry;
    geo.index = null;
    geo.attributes = {};
    geo.dispose();
  }
};

// 只画看得见的几组朝向（看得见[g]：第 g 组朝着镜头）：连续几组并成一段一次绘制。只给了前 8 组（`背光朝向`）时，裙边四组跟着各自朝向走
export const pickDirs = (mesh: VoxelMesh, visible: boolean[]) => {
  const groupStarts = mesh.userData.segment;
  const geo = mesh.geometry;
  geo.clearGroups();
  let start = -1;
  for (let k = 0; k <= groupCount; k++) {
    const on = k < groupCount && (k < visible.length ? visible[k] : visible[k - skirtGroupStart]);
    if (on && start < 0) start = groupStarts[k];
    if (!on && start >= 0) {
      if (groupStarts[k] > start) geo.addGroup(start * 6, (groupStarts[k] - start) * 6, 0);
      start = -1;
    }
  }
  mesh.visible = geo.groups.length > 0;
};

// ---------- 投影（暮色主光的地形软投影，见 lib/级联阴影.ts）----------
// 阴影只画背光的几组朝向（three 阴影遍对正面材质画背面，背光面就是光看过去的「背面」，阴影图存出来那面的深度，受光面不会被自己的影子盖住），
// 和画面挑的朝向不是一套，所以阴影单独一个代理物体、单独一份要画的段（批绘制.ts 的 `类批`，影 = true）：只有级联阴影的视锥才放行，主画面不画它。
// 花草、水不投影；镂空树叶按实心投影（阴影图用 three 自带深度材质，远处看的是整团树冠的影子）。
// 背光的朝向（+x -x +y -y +z -z 不沿轴 两面沿轴，裙边跟着各自的朝向，见 挑朝向）：法线和光向（指向光源）点积小于 0 的那几组，不沿轴的面两面都可能背光，都画（两面沿轴的只有花草，不投影）
export const backlitDirs = (lightDir: V3) => [lightDir[0] < 0, lightDir[0] > 0, lightDir[1] < 0, lightDir[1] > 0, lightDir[2] < 0, lightDir[2] > 0, true, true];
