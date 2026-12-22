// 血肉的料：一条 16×16 的小图集（血肉重铸的方块贴图，加上骨头、眼珠、酸液、冰）和一份方块材质。獠牙冠、触手、血浪、肉墙都用它。
// 材质是 MeshStandardMaterial，三渲二画布照样换成像素化受光；多带三样东西：每块自己挑贴图、结霜（一个像素一个像素变成冰）、自己发亮。
// 每块用三个量：aTile 贴图号；aFx = 结霜 0～1、自发光倍数、随机数、一张贴图铺几米；面上的位置由盒子大小算（实例）或写在 aFace 里（烘好的）。
// 贴图带自己算的多级纹理：几百米外的肉山每拍都在晃，没有它会闪成一片沙。
import * as THREE from 'three';
import { clamp01, lerp, linearToSrgb, srgbToLinear } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';

import fibrousFlesh from 'asset:贴图/血肉方块/fibrous_flesh';
import flesh from 'asset:贴图/血肉方块/flesh';
import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';
import packedFlesh from 'asset:贴图/血肉方块/packed_flesh';
import porousPrimalFlesh from 'asset:贴图/血肉方块/porous_primal_flesh';
import primalFlesh from 'asset:贴图/血肉方块/primal_flesh';
import orificeFull from 'asset:贴图/血肉方块/primal_orifice_full';
import orificeLeaking from 'asset:贴图/血肉方块/primal_orifice_leaking';
import smoothPrimalFlesh from 'asset:贴图/血肉方块/smooth_primal_flesh';
import blueIce from 'asset:贴图/雪原方块/blue_ice';
import packedIce from 'asset:贴图/雪原方块/packed_ice';
import spruceLeaves from 'asset:贴图/雪原方块/spruce_leaves';
import spruceLog from 'asset:贴图/雪原方块/spruce_log';

const cell = 16;
export type Rgb = readonly [number, number, number];
type Paint = (x: number, y: number) => Rgb;

const fromPng = (uri: string): Paint => {
  const image = png(uri);
  return (x, y) => {
    const o = ((y % image.h) * image.w + (x % image.w)) * 4;
    return [image.px[o]!, image.px[o + 1]!, image.px[o + 2]!];
  };
};
const luma = (c: Rgb) => 0.3 * srgbToLinear(c[0] / 255) + 0.59 * srgbToLinear(c[1] / 255) + 0.11 * srgbToLinear(c[2] / 255);
/** 只留花纹的灰版：平均亮度正好是线性 0.5，颜色全由每块的染色给（染色乘 2 就是想要的平均色） */
const neutral = (source: Paint, gain = 1): Paint => {
  let sum = 0;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) sum += luma(source(x, y));
  const mean = sum / (cell * cell);
  return (x, y) => {
    const v = linearToSrgb(clamp01(0.5 * (1 + (luma(source(x, y)) / mean - 1) * gain))) * 255;
    return [v, v, v];
  };
};
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const grey = (v: number): Rgb => [v * 255, v * 255, v * 255];

/** 骨头：大块的釉面，左边一道亮、右边一道暗，零星几个小坑和横着的牙纹。灰版，染色从牙根的血红走到牙尖的骨白。竖线多了像木板 */
const bone: Paint = (x, y) => {
  if (hash2(x, y, 5) > 0.975) return grey(0.62);
  const ring = y % 8 === 7 && hash2(Math.floor(x / 4), y, 3) > 0.35 ? -0.07 : 0;
  const side = x < 3 ? 0.06 : x > 11 ? -0.1 : 0;
  return grey(0.84 + side + ring + 0.05 * (hash2(Math.floor(x / 2), Math.floor(y / 2), 7) - 0.5));
};
/** 眼珠：血浪、肉墙上的小眼睛。骨白带血丝的眼白，品红虹膜，竖瞳，一点高光 */
const eyeball: Paint = (x, y) => {
  const dx = x - 7.5, dy = y - 7.5;
  const r = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45;
  if (r > 7.1) return hash2(x, y, 1) > 0.5 ? [92, 22, 40] : [64, 12, 30];
  if ((x === 5 || x === 6) && y === 5) return [255, 255, 255];
  if (Math.abs(dx) < 1 && Math.abs(dy) < 3.4) return [14, 0, 12];
  if (r < 3.9) return r > 3.1 ? [96, 8, 84] : hash2(x, y, 2) > 0.4 ? [246, 52, 214] : [198, 22, 170];
  return r > 5 && hash2(x, y, 4) > 0.72 ? [206, 74, 88] : hash2(x, y, 6) > 0.5 ? [244, 222, 214] : [226, 190, 186];
};
/** 酸液：亮绿，几块浅黄的亮斑和深绿的边角，灰度拉得开，近看像一块块果冻 */
const acid: Paint = (x, y) => {
  const n = hash2(Math.floor(x / 3), Math.floor(y / 3), 11);
  if (n > 0.8) return [236, 255, 150];
  if (n > 0.52) return [184, 240, 60];
  if (n > 0.2) return [132, 214, 34];
  return [84, 158, 22];
};

/** 云杉叶：原图是灰的、有镂空，染成它的墨绿，镂空的地方填成暗处 */
const needles: Paint = (x, y) => {
  const image = png(spruceLeaves), o = ((y % image.h) * image.w + (x % image.w)) * 4, v = image.px[o + 3]! < 128 ? 0.22 : image.px[o]! / 255;
  return [118 * v, 186 * v, 118 * v];
};

/** 贴图号。名字带 Grey 的是灰版（染色要乘 2），别的是原样贴图（染色 1 = 模组里的颜色） */
const paints = {
  primal: fromPng(primalFlesh),
  smooth: fromPng(smoothPrimalFlesh),
  porous: fromPng(porousPrimalFlesh),
  malignant: fromPng(malignantFlesh),
  flesh: fromPng(flesh),
  fibrous: fromPng(fibrousFlesh),
  packed: fromPng(packedFlesh),
  orifice: fromPng(orificeLeaking),
  orificeFull: fromPng(orificeFull),
  grainGrey: neutral(fromPng(primalFlesh), 0.8),
  fibreGrey: neutral(fromPng(fibrousFlesh), 0.9),
  boneGrey: neutral(bone, 1),
  eyeball,
  acid,
  packedIce: fromPng(packedIce),
  blueIce: fromPng(blueIce),
  plainGrey: () => grey(linearToSrgb(0.5)),
  needles,
  trunk: fromPng(spruceLog),
} satisfies Record<string, Paint>;
export type TileName = keyof typeof paints;
const tileNames = Object.keys(paints) as TileName[];
export const tileIndex = Object.fromEntries(tileNames.map((name, i) => [name, i])) as Record<TileName, number>;
const tileCount = tileNames.length;

/** 一级一级往下缩，每张贴图只和自己平均，最粗一级是它的平均色 */
const buildAtlas = () => {
  const levels: { width: number; height: number; data: Uint8Array }[] = [];
  let prev = tileNames.map((name) => {
    const px = new Float32Array(cell * cell * 3);
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) paints[name](x, y).forEach((v, c) => (px[(y * cell + x) * 3 + c] = srgbToLinear(v / 255)));
    return px;
  });
  for (let size = cell; size >= 1; size >>= 1) {
    if (size < cell) {
      prev = prev.map((from) => {
        const to = new Float32Array(size * size * 3), wide = size * 2;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) {
          const at = (dx: number, dy: number) => from[((y * 2 + dy) * wide + x * 2 + dx) * 3 + c]!;
          to[(y * size + x) * 3 + c] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
        }
        return to;
      });
    }
    const data = new Uint8Array(tileCount * size * size * 4).fill(255);
    prev.forEach((px, i) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) data[(y * tileCount * size + i * size + x) * 4 + c] = Math.round(linearToSrgb(px[(y * size + x) * 3 + c]!) * 255);
    });
    levels.push({ width: tileCount * size, height: size, data });
  }
  const texture = new THREE.DataTexture(levels[0]!.data, levels[0]!.width, levels[0]!.height, THREE.RGBAFormat);
  texture.mipmaps = levels as unknown as THREE.DataTexture['mipmaps'];
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
};

const vertexHead = (baked: boolean) => /* glsl */ `
attribute float aTile; attribute vec4 aFx;
${baked
    ? `attribute vec4 aFace;
#ifdef USE_INSTANCING
attribute vec2 aEach; // 烘好的小件做成实例时，每件自己的结霜和随机数（小件云）
#endif`
    : ''}
varying float vTile; varying vec4 vFx; varying vec4 vFace;`;
const vertexBody = (baked: boolean) => /* glsl */ `
#include <uv_vertex>
  vTile = aTile; vFx = aFx;
${baked
    ? `  vFace = aFace;
#ifdef USE_INSTANCING
  vFx.x = max( vFx.x, aEach.x ); vFx.z = fract( vFx.z + aEach.y );
#endif`
    : `  {
    mat3 fm = mat3( instanceMatrix );
    vec3 fs = vec3( length( fm[ 0 ] ), length( fm[ 1 ] ), length( fm[ 2 ] ) ), fa = abs( normal );
    vec2 size = ( fa.x > 0.5 ? fs.yz : fa.y > 0.5 ? fs.xz : fs.xy ) / max( aFx.w, 1e-3 );
    vFace = vec4( uv * size, size );
  }`}
  // 每块错开取贴图，挨着的两块花纹不一样
  vec2 fleshShift = floor( fract( aFx.z * vec2( 7.13, 3.77 ) ) * 16.0 ) / 16.0;
  vMapUv = vec2( ( aTile + vFace.x + fleshShift.x ) / ${tileCount}.0, vFace.y + fleshShift.y );`;

const fragmentHead = /* glsl */ `
varying float vTile; varying vec4 vFx; varying vec4 vFace;
uniform float uRim;
float fleshFrost;
float fleshHash( vec2 p, float s ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 + s * 0.71 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`;
const fragmentMap = /* glsl */ `
  {
    vec2 tuv = vec2( vMapUv.x * ${tileCount}.0 - vTile, vMapUv.y ), gx = dFdx( tuv ), gy = dFdy( tuv );
    float px = max( length( gx ), length( gy ) ) * 16.0, far = smoothstep( 0.6, 1.8, px );
    vec2 f = clamp( fract( tuv ), 0.002, 0.998 ), size = vec2( ${tileCount}.0, 1.0 );
    float tile = floor( vTile + 0.5 );
    diffuseColor.rgb *= textureGrad( map, vec2( ( tile + f.x ) / size.x, f.y ), gx / size, gy / size ).rgb;
    // 方块的边压暗一个像素：挨着的两块颜色再近也分得开（用户嫌方块糊成一片）
    vec2 e = min( vFace.xy, vFace.zw - vFace.xy ) * 16.0;
    float rim = 1.0 - smoothstep( 1.0, 1.0 + max( px, 0.02 ), min( e.x, e.y ) );
    diffuseColor.rgb *= 1.0 - uRim * rim * mix( 1.0, 0.35, far );
    // 结霜：每个像素有自己的门槛，霜一粒粒长满；远处像素小于一个屏幕点，直接按盖住的比例混
    vec2 texel = floor( tuv * 16.0 );
    fleshFrost = vFx.x <= 0.0 ? 0.0 : mix( step( fleshHash( texel, vFx.z ), vFx.x * 1.04 - 0.02 ), vFx.x, far );
  }`;
const fragmentColor = /* glsl */ `
#include <color_fragment>
  if ( fleshFrost > 0.0 ) {
    vec2 tuv = vec2( vMapUv.x * ${tileCount}.0 - vTile, vMapUv.y ), size = vec2( ${tileCount}.0, 1.0 );
    float iceTile = fleshHash( floor( vec2( vFx.z * 97.0, 3.0 ) ), 0.3 ) > 0.72 ? ${tileIndex.blueIce}.0 : ${tileIndex.packedIce}.0;
    vec3 ice = textureGrad( map, vec2( ( iceTile + clamp( fract( tuv.x ), 0.002, 0.998 ) ) / size.x, clamp( fract( tuv.y ), 0.002, 0.998 ) ), dFdx( tuv ) / size, dFdy( tuv ) / size ).rgb;
    // 霜面偏白，冰的花纹还看得见；肉色不透出来，不然冰会发粉
    diffuseColor.rgb = mix( diffuseColor.rgb, mix( ice * 1.25, vec3( 0.86, 0.94, 1.0 ), 0.35 ), fleshFrost );
  }`;
const fragmentGlow = /* glsl */ `
#include <emissivemap_fragment>
  // 发亮的块三个朝向亮度不同，堆在一起还看得出一块块
  vec3 glowN = abs( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
  totalEmissiveRadiance += diffuseColor.rgb * vFx.y * ( glowN.y > 0.6 ? 1.2 : glowN.x > glowN.z ? 0.62 : 0.9 ) * ( 1.0 - fleshFrost );`;

const makeMaterial = (baked: boolean) => {
  const m = new THREE.MeshStandardMaterial({ map: buildAtlasOnce(), roughness: 1, vertexColors: baked });
  const rim = { value: 0.34 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rim;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead(baked)}`)
      .replace('#include <uv_vertex>', vertexBody(baked));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace('#include <map_fragment>', fragmentMap)
      .replace('#include <color_fragment>', fragmentColor)
      .replace('#include <emissivemap_fragment>', fragmentGlow);
  };
  m.customProgramCacheKey = () => `血肉-${baked ? '烘' : '块'}`;
  return m;
};
let atlas: THREE.DataTexture | null = null;
const buildAtlasOnce = () => (atlas ??= buildAtlas());
let block: THREE.MeshStandardMaterial | null = null, bakedShared: THREE.MeshStandardMaterial | null = null;
/** 一块块的方块（块云.tsx 的实例） */
export const blockMaterial = () => (block ??= makeMaterial(false));
/** 烘成一整块的盒子（盒子.ts 的 bakeBoxes：獠牙、骨刺、肋骨），也能再做成实例 */
export const bakedMaterial = () => (bakedShared ??= makeMaterial(true));

const tint = (hex: string, gain = 1): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [srgbToLinear(((n >> 16) & 255) / 255) * gain, srgbToLinear(((n >> 8) & 255) / 255) * gain, srgbToLinear((n & 255) / 255) * gain];
};
/** 灰版贴图要的染色：给想看到的平均色 */
export const greyTint = (hex: string, gain = 1) => tint(hex, 2 * gain);
/** 原样贴图的染色：1 = 模组原色 */
export const shadeTint = (r: number, g = r, b = r): Rgb => [r, g, b];
export { mixRgb };
