// 真实方块的贴图图集（体素世界视频级、关键帧级共用）：lib/真实方块表.ts 里每个贴图号一格，原版贴图原样（模型/场景/关键帧/方块表.png），带自己生成的多级纹理。
// 接口：`blockAtlas()`：{ 原, 实, 行, 格 }。原 = 原样贴图（镂空花草、树叶按透明度丢像素）；实 = 实心版（透明像素填成不透明像素平均色 × 0.6，远处实心树叶用，按导出网格画面校准）。
//   都是 THREE.DataTexture：每行 列 格，第 k 级每格 格 >> k 像素到 1 像素；格子之间不混色。`blockAtlasGlsl()`：着色器里的 atlasUv(贴图号, 格内坐标 0～1) → 图集 uv
// 格 = 竖条的宽：原版 16；作品选了 32x、64x 材质包时覆盖层给 32（pipeline/取材/材质包.ts 按 像素N 定，缺的原版贴图最近邻放大），要是 2 的幂。
// 多级纹理照 Voxy（voxy/src/main/java/me/cortex/voxy/client/core/model/MipGen.java、TextureUtils.mipColours）：镂空贴图先把透明像素颜色填成最近不透明像素的颜色（solidify，免得远处树叶花草被透明处的黑色拖暗），再在线性空间 2×2 平均往下缩（16 → 8 → 4 → 2 → 1，同 方块网格.tsx 封顶 4 级）。
import * as THREE from 'three';
import texUri from 'asset:贴图/场景/关键帧/方块表';
import { png } from '../model/贴图.ts';
import { base64Bytes } from '../core/base64.ts';
import { fetchCachedAtlas, fetchCachedBinarySync, saveCachedAtlas } from './区段网格缓存.ts';

const HOLE = 0.6;
const ATLAS_COLS = 16; // 图集每行 16 张
// WebGL 纹理边长上限：Mac 上 Chrome（ANGLE、Metal）和多数显卡是 16384。128x、256x 试验包（材质包.ts ANIM_PACKS_TRY）按 16 列排会超高，
// 列数翻倍到放得下为止；放得下的（16x、32x、64x）照旧 16 列，着色器源码和段指纹不变
const MAX_TEX = 16384;
const colsFor = (cell: number, texCount: number) => {
  let cols = ATLAS_COLS;
  while (Math.ceil(texCount / cols) * cell > MAX_TEX && cols * 2 * cell <= MAX_TEX) cols *= 2;
  if (Math.ceil(texCount / cols) * cell > MAX_TEX) throw new Error(`方块图集 ${texCount} 张、一格 ${cell} 像素，排不进 ${MAX_TEX}×${MAX_TEX} 的纹理`);
  return cols;
};

// sRGB ↔ 线性查表（与 Math.pow 逐位等价：256 项精确线性表 + 4096 桶区间精确反查表，落到舍入边界桶才回退 Math.pow）
const toLinLut = Float64Array.from({ length: 256 }, (_, c) => Math.pow(c / 255, 2.2));
const toSrgbExact = (c: number) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2));
const SRGB_BUCKETS = 4095;
const toSrgbLut = new Int16Array(SRGB_BUCKETS + 1);
for (let b = 0; b <= SRGB_BUCKETS; b++) {
  const lo = toSrgbExact(b / SRGB_BUCKETS);
  const hi = toSrgbExact(Math.min(1, (b + 1) / SRGB_BUCKETS));
  toSrgbLut[b] = lo === hi ? lo : -1;
}
const toSrgb = (c: number) => {
  if (c <= 0) return 0;
  if (c >= 1) return 255;
  const hit = toSrgbLut[(c * SRGB_BUCKETS) | 0]!;
  return hit >= 0 ? hit : toSrgbExact(c);
};

// 复用 BFS 暂存缓冲（仅在单线程同步 buildMips 里使用，免去 5876 次小数组分配）
let bfsFrom = new Int32Array(0);
let bfsQueue = new Int32Array(0);
const ensureBfsScratch = (n: number) => {
  if (bfsFrom.length < n) {
    bfsFrom = new Int32Array(n);
    bfsQueue = new Int32Array(n);
  }
};

// 检测单张贴图是否含半透明/透明像素（alpha < 128）；不含透明像素时原样版与实心版多级纹理逐字节完全相同
const tileHasAlpha = (px: Uint8Array, n: number): boolean => {
  for (let pixIdx = 0; pixIdx < n; pixIdx++) if (px[pixIdx * 4 + 3]! < 128) return true;
  return false;
};

// 一张 格×格 贴图的多级纹理：[格×格, …, 2×2, 1×1]（16 时 5 级），每级 RGBA
export const buildMips = (px: Uint8Array, solidFill: boolean, cell: number): Uint8Array[] => {
  const t = new Uint8Array(px);
  const n = cell * cell;
  const hasAlpha = tileHasAlpha(t, n);
  if (hasAlpha && solidFill) {
    let sumR = 0, sumG = 0, sumB = 0, opaqueCount = 0;
    for (let pixIdx = 0; pixIdx < n; pixIdx++) {
      const o = pixIdx * 4;
      if (t[o + 3]! >= 128) {
        sumR += t[o]!;
        sumG += t[o + 1]!;
        sumB += t[o + 2]!;
        opaqueCount++;
      }
    }
    const fillR = opaqueCount ? (sumR / opaqueCount) * HOLE : 0;
    const fillG = opaqueCount ? (sumG / opaqueCount) * HOLE : 0;
    const fillB = opaqueCount ? (sumB / opaqueCount) * HOLE : 0;
    for (let pixIdx = 0; pixIdx < n; pixIdx++) {
      const o = pixIdx * 4;
      if (t[o + 3]! < 128 && opaqueCount) {
        t[o] = fillR;
        t[o + 1] = fillG;
        t[o + 2] = fillB;
      }
      t[o + 3] = 255;
    }
  } else if (hasAlpha) {
    // solidify：透明像素的颜色填成最近的不透明像素的颜色（四邻接一圈圈往外扩，同 MipGen.solidify），透明度不变
    ensureBfsScratch(n);
    bfsFrom.fill(-1, 0, n);
    let head = 0, tail = 0;
    for (let pixIdx = 0; pixIdx < n; pixIdx++) {
      if (t[pixIdx * 4 + 3]! !== 0) {
        bfsFrom[pixIdx] = pixIdx;
        bfsQueue[tail++] = pixIdx;
      }
    }
    while (head < tail) {
      const pixIdx = bfsQueue[head++]!;
      const src = bfsFrom[pixIdx]!;
      const x = pixIdx % cell;
      const y = (pixIdx - x) / cell;
      if (x + 1 < cell) {
        const q2 = pixIdx + 1;
        if (bfsFrom[q2]! < 0) { bfsFrom[q2] = src; bfsQueue[tail++] = q2; }
      }
      if (x > 0) {
        const q2 = pixIdx - 1;
        if (bfsFrom[q2]! < 0) { bfsFrom[q2] = src; bfsQueue[tail++] = q2; }
      }
      if (y + 1 < cell) {
        const q2 = pixIdx + cell;
        if (bfsFrom[q2]! < 0) { bfsFrom[q2] = src; bfsQueue[tail++] = q2; }
      }
      if (y > 0) {
        const q2 = pixIdx - cell;
        if (bfsFrom[q2]! < 0) { bfsFrom[q2] = src; bfsQueue[tail++] = q2; }
      }
    }
    for (let pixIdx = 0; pixIdx < n; pixIdx++) {
      const o = pixIdx * 4;
      const src = bfsFrom[pixIdx]!;
      if (t[o + 3]! === 0 && src >= 0) {
        const so = src * 4;
        t[o] = t[so]!;
        t[o + 1] = t[so + 1]!;
        t[o + 2] = t[so + 2]!;
      }
    }
  }
  const out = [t];
  for (let size = cell >> 1; size >= 1; size >>= 1) {
    const prev = out[out.length - 1]!;
    const ps = size * 2;
    const rowStride = ps * 4;
    const level = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const row0 = y * 2 * rowStride;
      const row1 = row0 + rowStride;
      let dstIdx = y * size * 4;
      for (let x = 0; x < size; x++) {
        const xOff = x * 8;
        const i0 = row0 + xOff;
        const i1 = i0 + 4;
        const i2 = row1 + xOff;
        const i3 = i2 + 4;
        const sumR = toLinLut[prev[i0]!]! + toLinLut[prev[i1]!]! + toLinLut[prev[i2]!]! + toLinLut[prev[i3]!]!;
        const sumG = toLinLut[prev[i0 + 1]!]! + toLinLut[prev[i1 + 1]!]! + toLinLut[prev[i2 + 1]!]! + toLinLut[prev[i3 + 1]!]!;
        const sumB = toLinLut[prev[i0 + 2]!]! + toLinLut[prev[i1 + 2]!]! + toLinLut[prev[i2 + 2]!]! + toLinLut[prev[i3 + 2]!]!;
        const sumA = prev[i0 + 3]! + prev[i1 + 3]! + prev[i2 + 3]! + prev[i3 + 3]!;
        level[dstIdx] = toSrgb(sumR * 0.25);
        level[dstIdx + 1] = toSrgb(sumG * 0.25);
        level[dstIdx + 2] = toSrgb(sumB * 0.25);
        level[dstIdx + 3] = Math.round(sumA * 0.25);
        dstIdx += 4;
      }
    }
    out.push(level);
  }
  return out;
};

type MipLevel = { width: number; height: number; data: Uint8Array };
type AtlasBundle = { original: THREE.DataTexture; solid: THREE.DataTexture; rows: number; cols: number; cell: number };

const makeAtlasTexture = (levels: MipLevel[]) => {
  const t = new THREE.DataTexture(levels[0]!.data, levels[0]!.width, levels[0]!.height, THREE.RGBAFormat);
  t.mipmaps = levels as unknown as THREE.DataTexture['mipmaps'];
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

const hashTexUri = (uri: string): string => {
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  // 按全长和均匀抽样混合（data URI 长约 1 MB，全扫仅 ~2 ms，保证换任何一像素都换键）
  for (let i = 0; i < uri.length; i++) {
    const c = uri.charCodeAt(i) & 0xff;
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + 17), 0x85ebca6b);
  }
  return `atlas_${uri.length.toString(16)}_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

const ATLAS_MAGIC = 0x314c5441; // "ATL1"

const encodeAtlasBinary = (cols: number, rows: number, cell: number, orig: MipLevel[], solid: MipLevel[]): ArrayBuffer => {
  const levelCount = orig.length;
  let total = 20;
  for (let k = 0; k < levelCount; k++) total += orig[k]!.data.byteLength + solid[k]!.data.byteLength;
  const ab = new ArrayBuffer(total);
  const dv = new DataView(ab);
  const u8 = new Uint8Array(ab);
  dv.setUint32(0, ATLAS_MAGIC, true);
  dv.setUint32(4, cols, true);
  dv.setUint32(8, rows, true);
  dv.setUint32(12, cell, true);
  dv.setUint32(16, levelCount, true);
  let off = 20;
  for (let k = 0; k < levelCount; k++) {
    u8.set(orig[k]!.data, off); off += orig[k]!.data.byteLength;
  }
  for (let k = 0; k < levelCount; k++) {
    u8.set(solid[k]!.data, off); off += solid[k]!.data.byteLength;
  }
  return ab;
};

const decodeAtlasBinary = (ab: ArrayBuffer): AtlasBundle | null => {
  if (ab.byteLength < 20) return null;
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== ATLAS_MAGIC) return null;
  const cols = dv.getUint32(4, true);
  const rows = dv.getUint32(8, true);
  const cell = dv.getUint32(12, true);
  const levelCount = dv.getUint32(16, true);
  let expected = 20;
  for (let k = 0; k < levelCount; k++) {
    const cellPx = cell >> k;
    expected += cols * cellPx * rows * cellPx * 4 * 2;
  }
  if (ab.byteLength !== expected) return null;
  let off = 20;
  const orig: MipLevel[] = [];
  const solid: MipLevel[] = [];
  for (let k = 0; k < levelCount; k++) {
    const cellPx = cell >> k;
    const w = cols * cellPx, h = rows * cellPx, bytes = w * h * 4;
    orig.push({ width: w, height: h, data: new Uint8Array(ab, off, bytes) });
    off += bytes;
  }
  for (let k = 0; k < levelCount; k++) {
    const cellPx = cell >> k;
    const w = cols * cellPx, h = rows * cellPx, bytes = w * h * 4;
    solid.push({ width: w, height: h, data: new Uint8Array(ab, off, bytes) });
    off += bytes;
  }
  return { original: makeAtlasTexture(orig), solid: makeAtlasTexture(solid), rows, cols, cell };
};

// 图集：每张贴图占一格，多级纹理每级都按格排（第 k 级每格 格 >> k 像素），格子之间不混色
let atlas: AtlasBundle | null = null;
const atlasCacheKey = typeof texUri === 'string' && texUri.startsWith('data:') ? hashTexUri(texUri) : null;

// 浏览器加载模块时异步从本机区段网格缓存服务预拉已算好的图集 mip 二进制（命中则在 ThreeCanvas 挂好前零 CPU 解完）
if (typeof window !== 'undefined' && atlasCacheKey) {
  void fetchCachedAtlas(atlasCacheKey).then((ab) => {
    if (!atlas && ab) {
      const decoded = decodeAtlasBinary(ab);
      if (decoded) atlas = decoded;
    }
  });
}

// 仅从 PNG data URI 头 24 字节读取宽高（~0.01 ms），使 材质.ts 顶层生成 GLSL 时无需同步解压 800KB PNG 与算 5876 次 mipmap
const readAtlasDimensions = (): { w: number; h: number; cell: number; cols: number; rows: number } => {
  let w: number, h: number;
  const comma = typeof texUri === 'string' ? texUri.indexOf(',') : -1;
  if (comma >= 0) {
    // 只需要前 24 字节（32 个 base64 字符）即可拿到 PNG IHDR 的宽高
    const hdr = base64Bytes(texUri.slice(comma + 1, comma + 33));
    if (hdr.length >= 24 && hdr[0] === 0x89 && hdr[1] === 0x50 && hdr[2] === 0x4e && hdr[3] === 0x47) {
      const dv = new DataView(hdr.buffer, hdr.byteOffset, hdr.byteLength);
      w = dv.getUint32(16, false);
      h = dv.getUint32(20, false);
    } else {
      const src = png(texUri);
      w = src.w;
      h = src.h;
    }
  } else {
    const src = png(texUri);
    w = src.w;
    h = src.h;
  }
  const cell = w;
  if (cell < 16 || (cell & (cell - 1)) !== 0 || h % cell !== 0) {
    throw new Error(`方块图集竖条宽 ${w}、高 ${h}：格边长要是 16 起的 2 的幂、高是它的整数倍（材质包覆盖层见 pipeline/资产/材质包.ts）`);
  }
  const texCount = h / cell;
  const cols = colsFor(cell, texCount);
  const rows = Math.ceil(texCount / cols);
  return { w, h, cell, cols, rows };
};

export const blockAtlas = () => {
  if (atlas) return atlas;
  if (atlasCacheKey) {
    const cachedBuf = fetchCachedBinarySync(`/atlas?key=${encodeURIComponent(atlasCacheKey)}`);
    if (cachedBuf) {
      const decoded = decodeAtlasBinary(cachedBuf);
      if (decoded) return (atlas = decoded);
    }
  }
  const src = png(texUri);
  const cell = src.w;
  if (cell < 16 || (cell & (cell - 1)) !== 0 || src.h % cell !== 0) throw new Error(`方块图集竖条宽 ${src.w}、高 ${src.h}：格边长要是 16 起的 2 的幂、高是它的整数倍（材质包覆盖层见 pipeline/资产/材质包.ts）`);
  const texCount = src.h / cell;
  const cols = colsFor(cell, texCount);
  const rows = Math.ceil(texCount / cols);
  const levelCount = Math.log2(cell) + 1;
  const makeLevels = (): MipLevel[] =>
    Array.from({ length: levelCount }, (_, k) => {
      const cellPx = cell >> k;
      return { width: cols * cellPx, height: rows * cellPx, data: new Uint8Array(cols * cellPx * rows * cellPx * 4) };
    });
  const origLevels = makeLevels();
  const solidLevels = makeLevels();
  const tilePixels = cell * cell;
  const tileBytes = tilePixels * 4;
  const blitTile = (levels: MipLevel[], mips: Uint8Array[], cx: number, cy: number) => {
    for (let k = 0; k < levelCount; k++) {
      const cellPx = cell >> k;
      const level = levels[k]!;
      const mip = mips[k]!;
      const rowBytes = cellPx * 4;
      const stride = level.width * 4;
      let dst = (cy * cellPx * level.width + cx * cellPx) * 4;
      for (let y = 0; y < cellPx; y++) {
        level.data.set(mip.subarray(y * rowBytes, (y + 1) * rowBytes), dst);
        dst += stride;
      }
    }
  };
  for (let texIdx = 0; texIdx < texCount; texIdx++) {
    const tile = src.px.subarray(texIdx * tileBytes, (texIdx + 1) * tileBytes);
    const cx = texIdx % cols, cy = (texIdx - cx) / cols;
    const origMips = buildMips(tile, false, cell);
    blitTile(origLevels, origMips, cx, cy);
    // 约 75% 实心贴图不含透明像素，实心版与原样版逐字节一致，直接复用无需重算一遍 mip
    const solidMips = tileHasAlpha(tile, tilePixels) ? buildMips(tile, true, cell) : origMips;
    blitTile(solidLevels, solidMips, cx, cy);
  }
  atlas = { original: makeAtlasTexture(origLevels), solid: makeAtlasTexture(solidLevels), rows, cols, cell };
  if (atlasCacheKey) saveCachedAtlas(atlasCacheKey, encodeAtlasBinary(cols, rows, cell, origLevels, solidLevels));
  return atlas;
};

// 贴图号本该是整数，但 Windows 上 D3D11、Vulkan、GL、WARP 插值后都会带一点小数（11-02 实测，Mac 上是整数）。
// 每行第 0 列的贴图往下偏一点就拆到上一行末列（黄花叶 2384 取到白凳子 2383 的边列，成了白棕横纹），所以先取整再拆行列。
// 说明写在模板外：模板里的字会进着色器源码，也就进了段指纹。
export const blockAtlasGlsl = () => {
  const { rows, cols } = atlas ?? readAtlasDimensions();
  return `
vec2 atlasUv(float layer, vec2 f) {
  layer = floor(layer + 0.5);
  vec2 cell = vec2(mod(layer, ${cols}.0), floor(layer / ${cols}.0));
  return (cell + f) / vec2(${cols}.0, ${rows}.0);
}`;
};
