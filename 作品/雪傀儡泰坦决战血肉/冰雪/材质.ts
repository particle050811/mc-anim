// 冰雪方块的材质：不透明，带原版冰、浮冰、蓝冰、雪的像素花纹；朝着主光的面推到近白，背光面是饱和的青蓝，凸棱提亮、凹缝压深，每一块都看得见边。
// 写在 MeshStandardMaterial 上，三渲二画布（演出/受光.ts）接着换受光、描边、影子；光照本身不在这里算，这里只按面的朝向给颜色和自发光。
// 贴图自带多级（每级每块各自缩，不混邻块），远处的花纹不闪；块边线宽照屏幕像素放宽，太远的淡掉。
import * as THREE from 'three';
import { hash2 } from '@engine/core/噪声.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { buildMips } from '@engine/voxel/真实方块图集.ts';
import { lightUniforms } from '../演出/受光.ts';

import blueIce from 'asset:贴图/雪原方块/blue_ice';
import ice from 'asset:贴图/雪原方块/ice';
import packedIce from 'asset:贴图/雪原方块/packed_ice';
import powderSnow from 'asset:贴图/雪原方块/powder_snow';
import snow from 'asset:贴图/雪原方块/snow';

const cell = 16;
const recolor = (image: Png, f: (r: number, g: number, b: number, x: number, y: number) => readonly [number, number, number]): Png => {
  const px = new Uint8Array(cell * cell * 4);
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    const o = (y * image.w + x) * 4;
    px.set([...f(image.px[o]!, image.px[o + 1]!, image.px[o + 2]!, x, y).map((c) => Math.round(Math.min(255, Math.max(0, c)))), 255], (y * cell + x) * 4);
  }
  return { w: cell, h: cell, px };
};

/** 贴图条：一排 16×16，各级多级纹理自己排好 */
export const tileStrip = (images: readonly Png[]) => {
  const mips = images.map((image) => buildMips(image.px.subarray(0, cell * cell * 4), false, cell));
  const levels = mips[0]!.map((_, level) => {
    const size = cell >> level, width = size * images.length;
    const data = new Uint8Array(width * size * 4);
    mips.forEach((mip, i) => {
      for (let y = 0; y < size; y++) data.set(mip[level]!.subarray(y * size * 4, (y + 1) * size * 4), (y * width + i * size) * 4);
    });
    return { data, width, height: size };
  });
  const t = new THREE.DataTexture(levels[0]!.data, levels[0]!.width, levels[0]!.height, THREE.RGBAFormat);
  t.mipmaps = levels as unknown as THREE.DataTexture['mipmaps'];
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

/** 顺序照 体素.ts 的 tiles（空不占位）：雪、细雪、霜（冰上结了一片片白）、冰、浮冰、蓝冰、深冰（雪阵的暗纹） */
const tileImages = () => {
  const [snowPx, packedPx, bluePx] = [png(snow), png(packedIce), png(blueIce)];
  const patch = (x: number, y: number) => hash2(x >> 2, y >> 1, 3) * 0.6 + hash2(x >> 1, y, 9) * 0.4;
  const frost = recolor(packedPx, (r, g, b, x, y) => {
    const o = (y * snowPx.w + x) * 4;
    return patch(x, y) > 0.42 ? [snowPx.px[o]!, snowPx.px[o + 1]!, snowPx.px[o + 2]!] : [r + 30, g + 26, b];
  });
  const deep = recolor(bluePx, (r) => {
    const k = (r - 107) / 62;
    return [16 + 46 * k, 40 + 88 * k, 132 + 108 * k];
  });
  return [snowPx, png(powderSnow), frost, recolor(png(ice), (r, g, b) => [r, g, b]), packedPx, bluePx, deep];
};

export type BlockShade = 'ice' | 'plain';

const vertexHead = /* glsl */ `
attribute vec4 aCell; attribute vec4 aEdge; attribute vec4 aLook; attribute vec4 iLook;
varying vec4 vCell; flat varying vec4 vEdge; flat varying vec4 vLook; flat varying float vWhiten; flat varying float vTall;`;
const vertexBody = (count: number) => /* glsl */ `#include <uv_vertex>
  vCell = aCell; vEdge = aEdge;
  vLook = vec4( floor( aLook.x * 255.0 + 0.5 ) + iLook.x, aLook.y + iLook.y, aLook.z, floor( aLook.w * 255.0 + 0.5 ) );
  vWhiten = iLook.z;
  // 竖着拉长的单块当一摞用：iLook.w 是几块高，从顶上往下数，块边和花纹照块重复
  vTall = abs( normal.z ) < 0.5 ? max( iLook.w, 0.01 ) : 1.0;
  {
    vec2 f = aCell.xy;
    if ( vLook.w == 1.0 ) f = vec2( 1.0 - f.x, f.y ); else if ( vLook.w == 2.0 ) f = vec2( f.y, f.x ); else if ( vLook.w == 3.0 ) f = 1.0 - f;
    vMapUv = vec2( ( vLook.x + f.x ) / ${count}.0, ( 1.0 - f.y ) * vTall );
  }`;
const fragmentHead = /* glsl */ `
varying vec4 vCell; flat varying vec4 vEdge; flat varying vec4 vLook; flat varying float vWhiten; flat varying float vTall;
uniform vec3 iceSunDir;`;
const sampleTile = (count: number) => /* glsl */ `
  diffuseColor *= textureGrad( map, clamp( vec2( vMapUv.x, fract( min( vMapUv.y, vTall - 0.0001 ) ) ), vec2( ( vLook.x + 0.03125 ) / ${count}.0, 0.03125 ), vec2( ( vLook.x + 0.96875 ) / ${count}.0, 0.96875 ) ), dFdx( vMapUv ), dFdy( vMapUv ) );`;
// 块边：宽 1 个贴图像素，远了放宽到 1.5 个输出像素，再远淡掉
const edgeGlsl = /* glsl */ `
  // 离顶上第几块、在块里多高
  float bdown = ( 1.0 - vCell.y ) * vTall, blast = min( floor( bdown ), ceil( vTall ) - 1.0 );
  vec2 bw = fwidth( vec2( vCell.x, bdown ) );
  float bpx = max( max( bw.x, bw.y ), 1e-4 );
  vec4 bside = vec4( vCell.x, 1.0 - vCell.x, blast + 1.0 - bdown, bdown - blast );
  float bwide = clamp( bpx * 1.5, 0.0625, 0.22 );
  vec4 bon = 1.0 - smoothstep( vec4( bwide - bpx * 0.6 ), vec4( bwide + bpx * 0.6 ), bside );
  vec4 bconvex = step( vec4( 0.75 ), vEdge ), bconcave = step( vec4( 0.25 ), vEdge ) - bconvex, bflush;
  bconvex.z *= step( vTall - 1.001, blast ); bconvex.w *= step( blast, 0.5 );
  bflush = 1.0 - bconvex - bconcave;
  vec4 br = bon * bconvex, bc = bon * bconcave, bs = bon * bflush;
  float ridge = max( max( br.x, br.y ), max( br.z, br.w ) ), crease = max( max( bc.x, bc.y ), max( bc.z, bc.w ) ), seam = max( max( bs.x, bs.y ), max( bs.z, bs.w ) );
  ridge *= 1.0 - smoothstep( 0.25, 0.6, bpx );
  seam *= 1.0 - smoothstep( 0.05, 0.16, bpx );
  vec3 bn = normalize( transpose( mat3( viewMatrix ) ) * normal );
  float bsun = dot( bn, iceSunDir ), blit = smoothstep( 0.02, 0.10, bsun );
  float bopen = smoothstep( 0.30, 0.95, vCell.w ), bao = vCell.z, bjit = vLook.z - 0.5;`;
const iceGlsl = /* glsl */ `
  {
    ${edgeGlsl}
    vec3 tex = diffuseColor.rgb;
    float isSnow = step( vLook.x, 1.5 ), isDeep = step( 5.5, vLook.x );
    // 冰：原版贴图偏紫，往青里拉一点
    vec3 body = tex * vec3( 0.74, 1.10, 1.02 );
    // 三档：朝天的受光面近白，受光的侧面淡蓝，背光面饱和的青蓝；全推到白就看不出体积了
    float crown = smoothstep( 0.25, 0.8, bn.y );
    vec3 bright = mix( body, vec3( 0.90, 0.985, 1.0 ), mix( 0.20 + 0.16 * bopen, 0.62 + 0.22 * bopen, crown ) );
    vec3 dark = body * vec3( 0.42, 0.78, 1.0 );
    vec3 iceColor = mix( dark, bright, blit * mix( 0.55, 1.0, bopen ) );
    iceColor = mix( iceColor, mix( vec3( 0.42, 0.74, 1.0 ), vec3( 0.97, 1.0, 1.0 ), blit ), ridge * 0.85 );
    vec3 snowColor = tex * mix( vec3( 0.66, 0.80, 0.98 ), vec3( 1.0 ), max( ridge * 0.7, crown ) );
    vec3 deepColor = mix( tex, vec3( 0.20, 0.52, 1.0 ), ridge * 0.7 );
    vec3 c = mix( mix( iceColor, snowColor, isSnow ), deepColor, isDeep );
    c *= mix( vec3( 0.40, 0.55, 0.80 ), vec3( 1.0 ), mix( bao, 1.0, 0.25 ) );
    c *= 1.0 + bjit * mix( 0.20, 0.07, isSnow );
    c *= 1.0 - crease * 0.38;
    c *= 1.0 - seam * mix( 0.24, 0.10, isSnow );
    diffuseColor.rgb = mix( c, vec3( 1.0 ), clamp( vWhiten, 0.0, 1.0 ) );
    // 透出来的光：背光面、冰芯、棱上，沿贴图花纹有深浅
    float grain = dot( tex, vec3( 0.30, 0.45, 0.25 ) );
    float inner = ( 1.0 - 0.75 * blit ) * ( 0.35 + 0.65 * grain ) * ( 1.0 - isSnow * 0.75 );
    // 透光量过 1 就是真在发光（雪阵、蓄满的冰锥），颜色往白里走
    vec3 through = mix( mix( vec3( 0.015, 0.13, 0.46 ), vec3( 0.10, 0.62, 1.05 ), clamp( vLook.y, 0.0, 1.0 ) ), vec3( 0.50, 0.92, 1.05 ), clamp( vLook.y - 1.0, 0.0, 1.0 ) );
    totalEmissiveRadiance += through * inner * ( 0.35 + vLook.y * 1.15 ) * ( 0.6 + 0.4 * bao );
    totalEmissiveRadiance += vec3( 0.12, 0.46, 0.80 ) * ridge * ( 1.0 - blit ) * ( 0.25 + vLook.y ) * ( 1.0 - isSnow * 0.6 );
    // 云和雪烟（iLook.z ≥ 2）：不吃灯，自己分三档明暗，旁边的红光、影子不会把它染花。iLook.y 抬亮侧面和底面，减 2 是多亮
    if ( vWhiten >= 2.0 ) {
      float lightness = bn.y > 0.5 ? 1.0 : mix( bn.y < - 0.5 ? 0.16 : 0.42 + 0.22 * step( 0.0, bsun ), 0.85, clamp( vLook.y, 0.0, 1.0 ) );
      diffuseColor.rgb = vec3( 0.0 );
      // 暗的往蓝里沉：只把白按比例压暗会发灰，像石头
      vec3 cold = mix( vec3( 0.30, 0.62, 1.35 ), vec3( 1.0 ), smoothstep( 0.15, 0.95, vWhiten - 2.0 ) );
      totalEmissiveRadiance = mix( vec3( 0.030, 0.085, 0.26 ), vec3( 0.66, 0.88, 1.20 ), lightness ) * cold * ( vWhiten - 2.0 ) * ( 0.94 + 0.12 * tex.r ) * ( 1.0 - 0.25 * seam ) * mix( 0.7, 1.0, bao );
    }
  }`;
const plainGlsl = /* glsl */ `
  {
    ${edgeGlsl}
    vec3 c = diffuseColor.rgb * mix( vec3( 0.45 ), vec3( 1.0 ), mix( bao, 1.0, 0.25 ) ) * ( 1.0 + bjit * 0.16 ) * ( 1.0 - crease * 0.35 ) * ( 1.0 - seam * 0.22 );
    diffuseColor.rgb = c * ( 1.0 + ridge * 0.35 );
    totalEmissiveRadiance += c * vLook.y;
  }`;

/** 方块材质。count 是贴图条里有几块；一块额外发多少光、换什么料由实例属性 iLook 给（散块.tsx） */
export const makeBlockMaterial = (map: THREE.Texture, count: number, shade: BlockShade = 'ice') => {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.iceSunDir = lightUniforms.hdSunDir;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${vertexHead}`).replace('#include <uv_vertex>', vertexBody(count));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${fragmentHead}`)
      .replace('#include <map_fragment>', sampleTile(count))
      .replace('#include <emissivemap_fragment>', shade === 'ice' ? iceGlsl : plainGlsl);
  };
  m.customProgramCacheKey = () => `冰雪方块-${shade}-${count}`;
  return m;
};

let strip: { map: THREE.Texture; count: number } | null = null;
const iceStrip = () => {
  if (!strip) {
    const images = tileImages();
    strip = { map: tileStrip(images), count: images.length };
  }
  return strip;
};
let shared: THREE.Material | null = null;
/** 全片共用的冰雪方块材质 */
export const iceMaterial = () => {
  const { map, count } = iceStrip();
  return (shared ??= makeBlockMaterial(map, count));
};
