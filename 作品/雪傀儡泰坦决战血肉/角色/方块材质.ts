// 方块堆.ts 的材质：在 MeshStandardMaterial 上加三样，再交给手书画布换成手书受光。
//   格内细节：每格贴 16×16 的原版贴图，只取明暗起伏（平均是 1），颜色由顶点色给；自带多级纹理，远了自己抹平，不闪。
//   方块缝：离边十六分之一格画一道深线，凸棱画亮边；线宽按画面像素托底、抗锯齿，一格小于几个像素就淡掉。
//   发光：glowSlots 几路颜色（左眼、右眼、嘴、裂缝、余烬），亮度大于 1，泛光由画布做。
// map 是一张白图，只用来告诉画布「影子吸附到多大一格」（受光.ts 的 snapMapped）：snap = 一格分几份。
import * as THREE from 'three';
import { clamp, srgbToLinear } from '@engine/core/数学.ts';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { textureNames } from '@engine/voxel/真实方块表.ts';

/** 细节贴图：块号就是下标。contrast 把原贴图的起伏放大或压小 */
const tiles = [
  { name: 'snow', contrast: 0.7 },
  { name: 'powder_snow', contrast: 3.2 },
  { name: 'orange_concrete_powder', contrast: 0.45 },
  { name: 'spruce_log', contrast: 0.85 },
  { name: 'spruce_log_top', contrast: 0.9 },
  { name: 'coal_block', contrast: 0.7 },
] as const;
export const tileIndex = { snow: 0, packed: 1, rind: 2, bark: 3, ring: 4, coal: 5 } as const;

/** 发光的几路。左右是它自己的左右手边 */
export const glowSlots = { none: 0, left: 1, right: 2, mouth: 3, crack: 4, ember: 5 } as const;

const cell = 16;
let detailTexture: THREE.DataTexture | null = null;
const buildDetail = () => {
  const { original, cols, cell: atlasCell } = blockAtlas();
  if (atlasCell !== cell) throw new Error(`方块材质：图集一格 ${atlasCell} 像素，这里按 ${cell} 写的`);
  const image = original.image as unknown as { data: Uint8Array; width: number };
  const n = tiles.length;
  // 每块先化成「除以平均」的明暗比，存一半（1 → 127.5）
  let level = new Float32Array(cell * n * cell * 3);
  tiles.forEach(({ name, contrast }, t) => {
    const index = textureNames.indexOf(`minecraft:block/${name}`);
    if (index < 0) throw new Error(`方块材质：图集里没有 ${name}`);
    const x0 = (index % cols) * cell, y0 = Math.floor(index / cols) * cell;
    const px = new Float32Array(cell * cell * 3);
    const mean = [0, 0, 0];
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++)
        for (let c = 0; c < 3; c++) {
          const v = srgbToLinear(image.data[((y0 + y) * image.width + x0 + x) * 4 + c]! / 255);
          px[(y * cell + x) * 3 + c] = v;
          mean[c] = mean[c]! + v / (cell * cell);
        }
    // 面坐标 v 朝上、贴图从上往下存，这里翻过来
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++)
        for (let c = 0; c < 3; c++) level[((cell - 1 - y) * cell * n + t * cell + x) * 3 + c] = clamp(1 + (px[(y * cell + x) * 3 + c]! / Math.max(mean[c]!, 1e-4) - 1) * contrast, 0, 2);
  });
  const mipmaps: { data: Uint8Array; width: number; height: number }[] = [];
  for (let size = cell; size >= 1; size >>= 1) {
    const w = size * n;
    const data = new Uint8Array(w * size * 4);
    for (let i = 0; i < w * size; i++) {
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(level[i * 3 + c]! * 127.5);
      data[i * 4 + 3] = 255;
    }
    mipmaps.push({ data, width: w, height: size });
    if (size === 1) break;
    const half = size >> 1;
    const next = new Float32Array(half * n * half * 3);
    for (let y = 0; y < half; y++)
      for (let x = 0; x < half * n; x++)
        for (let c = 0; c < 3; c++) {
          const a = (y * 2 * w + x * 2) * 3 + c;
          next[(y * half * n + x) * 3 + c] = (level[a]! + level[a + 3]! + level[a + w * 3]! + level[a + w * 3 + 3]!) / 4;
        }
    level = next;
  }
  const t = new THREE.DataTexture(mipmaps[0]!.data, cell * n, cell, THREE.RGBAFormat);
  t.mipmaps = mipmaps as unknown as THREE.DataTexture['mipmaps'];
  t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

const whites = new Map<number, THREE.DataTexture>();
const whiteTexture = (size: number) => {
  let t = whites.get(size);
  if (!t) {
    t = new THREE.DataTexture(new Uint8Array(size * size * 4).fill(255), size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    whites.set(size, t);
  }
  return t;
};

export type BlockMaterialOptions = {
  /** 影子、光斑边缘的一小格 = 几分之一格方块（1 = 整格） */
  snap?: number;
  /** 格内细节 0～1 */
  detail?: number;
  /** 方块缝乘的颜色（sRGB）、深浅 0～1 */
  seamColor?: string;
  seam?: number;
  /** 凸棱的亮边 0～1 */
  rimLight?: number;
  /** 影子里自己透的暖色（按本色的几成）：南瓜、木头在蓝影子里才不发绿发黑 */
  lift?: number;
  /** 本色乘几倍：大于 1 时受光面推到过曝，橙先变黄再变白，同参考片 */
  gain?: number;
  /** 有色灯照上来时守住本色几成 0～1：南瓜被绿灯、蓝月光照着仍是橙的，只变亮变暗 */
  hold?: number;
  /** 灯光渐变段里逐像素的深浅斑驳（受光.ts 的 hdGrain）。大白身子不要，像蒙了一层沙 */
  grain?: boolean;
};
export type BlockMaterial = THREE.MeshStandardMaterial & { glow: THREE.Vector3[] };

const vertexHead = /* glsl */ `
attribute vec2 hbFace; attribute vec4 hbEdge; attribute vec4 hbSeam; attribute float hbTile; attribute vec2 hbGlow;
varying vec2 vHbFace; varying vec4 vHbEdge; varying vec4 vHbSeam; varying float vHbTile; varying vec2 vHbGlow;`;
const fragmentHead = /* glsl */ `
uniform sampler2D hbDetail; uniform vec4 hbSeamLook; uniform vec4 hbAmount; uniform vec3 hbGlowColor[ 6 ];
varying vec2 vHbFace; varying vec4 vHbEdge; varying vec4 vHbSeam; varying float vHbTile; varying vec2 vHbGlow;
float hbMax( vec4 v ) { return max( max( v.x, v.y ), max( v.z, v.w ) ); }`;
const surface = /* glsl */ `
  {
    vec2 dx = dFdx( vHbFace ), dy = dFdy( vHbFace );
    float px = 1.0 / max( max( length( dx ), length( dy ) ), 1e-5 );
    vec2 k = vec2( 1.0 / ${tiles.length.toFixed(1)}, 1.0 );
    vec3 ratio = textureGrad( hbDetail, ( vec2( floor( vHbTile + 0.5 ), 0.0 ) + clamp( vHbFace, 0.004, 0.996 ) ) * k, dx * k, dy * k ).rgb * 2.0;
    diffuseColor.rgb *= mix( vec3( 1.0 ), ratio, hbAmount.x );
    vec4 w = max( fwidth( vHbEdge ), vec4( 1e-5 ) );
    vec4 wide = max( vec4( 0.0625 ) / w, vec4( 0.6 ) );
    vec4 line = 1.0 - smoothstep( wide - 0.5, wide + 0.5, vHbEdge / w );
    float seen = smoothstep( 5.0, 11.0, px );
    diffuseColor.rgb *= mix( vec3( 1.0 ), hbSeamLook.rgb, hbMax( line * max( vHbSeam, vec4( 0.0 ) ) ) * hbSeamLook.a * seen );
    diffuseColor.rgb *= 1.0 + hbAmount.y * hbMax( line * max( - vHbSeam, vec4( 0.0 ) ) ) * seen;
  }`;

// 受光.ts 在这之后用 hdHash 取这颗像素的斑驳，这里换成常数 0.5（减半正好是 0）；它前面的函数定义不受影响
// 画布的彩色遍留着 opaque_fragment 到 dithering_fragment 这一段，辅助遍把它整段换掉：在里头立个记号，后面这段就只在彩色遍里跑
const holdHue = /* glsl */ `
  #ifdef HB_TONE
  {
    vec3 own = max( diffuseColor.rgb, vec3( 0.004 ) );
    vec3 lit = max( gl_FragColor.rgb - totalEmissiveRadiance, vec3( 0.0 ) );
    float even = dot( lit / own, vec3( 0.45, 0.4, 0.15 ) );
    gl_FragColor.rgb = totalEmissiveRadiance + mix( lit, own * even, hbAmount.w );
  }
  #endif`;
const noGrain = '#define hdHash( p ) 0.5';

export const createBlockMaterial = ({ snap = 1, detail = 1, seamColor = '#7fa6d8', seam = 0.6, rimLight = 0, lift = 0, gain = 1, hold = 0, grain = true }: BlockMaterialOptions = {}): BlockMaterial => {
  const glow = Array.from({ length: 6 }, () => new THREE.Vector3());
  const c = new THREE.Color(seamColor);
  const uniforms = {
    hbDetail: { value: (detailTexture ??= buildDetail()) },
    hbSeamLook: { value: new THREE.Vector4(c.r, c.g, c.b, seam) },
    hbAmount: { value: new THREE.Vector4(detail, rimLight, lift, hold) },
    hbGlowColor: { value: glow },
  };
  const material = new THREE.MeshStandardMaterial({ map: whiteTexture(cell * snap), vertexColors: true, roughness: 1 });
  material.color.setScalar(gain);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHbFace = hbFace; vHbEdge = hbEdge; vHbSeam = hbSeam; vHbTile = hbTile; vHbGlow = hbGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${surface}\n${grain ? '' : noGrain}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += hbGlowColor[ int( vHbGlow.x + 0.5 ) ] * vHbGlow.y + diffuseColor.rgb * hbAmount.z;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#define HB_TONE')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>${holdHue}`);
  };
  material.customProgramCacheKey = () => `雪傀儡方块堆|${grain ? 1 : 0}`;
  return Object.assign(material, { glow });
};

/** 一处发光：k 是亮度 0～1，color 是 sRGB 颜色 */
export type GlowSpot = { k: number; color: string };
/** 1 有多亮（线性倍数）。大于 1 的部分交给泛光 */
const fullGlow = 3.4;
const scratch = new THREE.Color();
export const setGlow = (material: BlockMaterial, slot: number, spot: GlowSpot | undefined) => {
  const v = material.glow[slot]!;
  if (!spot || spot.k <= 0) return void v.set(0, 0, 0);
  scratch.set(spot.color).multiplyScalar(spot.k * fullGlow);
  v.set(scratch.r, scratch.g, scratch.b);
};
