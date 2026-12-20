// 光体：发光方块照亮周围（用户 11-17 定「用光体更加真实」；11-19 定光体衰减照原版光照等级，做法「圆洪水」，出处见 预览/1119-1415-光源方案调研）。纯函数，光体工人（光体工人.ts）里跑，测试直接调。
// 做法：镜头四周按级读成几层 3D 格子（`cascades`，粗的在外、细的在里），每层从发光格往外做光照级洪水填充：26 邻按欧氏步长（1、√2、√3 格 × 格宽）每米减一级，
// 几路取最大，光斑近似圆；墙挡光、会绕过拐角，没有影子（原版光照本来也不投影）。显卡上只把这张级场抄进探针图（光体探针.ts），着色时过原版亮度曲线（光体着色.ts）。
import { blockNames, blockProps, defaultBlockTable, faceTable, voxelCount, voxelFromState } from '../voxel/真实方块表.ts';
import { paddedSectionCols, type SectionData } from '../voxel/区段包.ts';
import { sectionCells } from '../voxel/区段.ts';
import type { VoxelGrid } from '../voxel/生成.ts';

export type LightVolumeParams = {
  /** 照亮 = 方块原色 × 曲线(级) × 强 */
  strength: number;
  /** 每走几米暗一级（原版 1）；不给是 1 */
  metersPerLevel?: number;
};

/** 一层：一格 2^L 米；水平窗口以镜头为中心按 snapM 米取整，往两边各 halfM 米；竖直是整个高度范围。从粗到细排 */
export type Cascade = { L: number; snapM: number; halfM: number };
// 细的一层取整步长小于粗一层的格子差：窗口一定套在粗一层里面、离边至少 (粗.halfM − 粗.snapM/2) − (细.halfM + 细.snapM/2) 米
export const cascades: readonly Cascade[] = [
  { L: 2, snapM: 64, halfM: 512 },
  { L: 1, snapM: 32, halfM: 176 },
  { L: 0, snapM: 16, halfM: 56 },
];

/** 一层的窗口（场景坐标，米）：最小角 x0 y0 z0，格数 W H D */
export type LightWindow = { L: number; x0: number; y0: number; z0: number; W: number; H: number; D: number };
export const windowKey = (w: LightWindow) => `${w.L}:${w.x0},${w.y0},${w.z0}:${w.W}x${w.H}x${w.D}`;
export const cellOf = (w: LightWindow) => 2 ** w.L;

/** 镜头在 cam（场景坐标）时各层的窗口；heightRange 是场景 z 的范围 */
export const lightWindows = (cam: readonly number[], heightRange: readonly [number, number], layers: readonly Cascade[] = cascades): LightWindow[] =>
  layers.map((c) => {
    const cell = 2 ** c.L;
    const cx = Math.round(cam[0]! / c.snapM) * c.snapM, cy = Math.round(cam[1]! / c.snapM) * c.snapM;
    const z0 = Math.floor(heightRange[0] / cell) * cell;
    return { L: c.L, x0: cx - c.halfM, y0: cy - c.halfM, z0, W: (2 * c.halfM) / cell, H: (2 * c.halfM) / cell, D: Math.ceil((heightRange[1] - z0) / cell) };
  });

/** 窗口碰到的区段 */
export const windowSections = (w: LightWindow) => {
  const secM = sectionCells * cellOf(w);
  const out: { L: number; i: number; j: number }[] = [];
  for (let j = Math.floor(w.y0 / secM); j <= Math.floor((w.y0 + w.H * cellOf(w) - 1) / secM); j++)
    for (let i = Math.floor(w.x0 / secM); i <= Math.floor((w.x0 + w.W * cellOf(w) - 1) / secM); i++) out.push({ L: w.L, i, j });
  return out;
};

// 光色（线性）：熔岩、岩浆块偏橙红，火、灯偏橙黄，灵魂火偏青，萤石、蛙明灯、海晶灯偏暖白，菌光体偏橙
export const glowColor = (name: string): [number, number, number] => {
  if (name.includes('soul')) return [0.35, 0.8, 1];
  if (name.includes('lava') || name.includes('magma')) return [1, 0.42, 0.12];
  if (name.includes('glowstone') || name.includes('froglight') || name.includes('sea_lantern')) return [1, 0.82, 0.5];
  if (name.includes('shroomlight')) return [1, 0.6, 0.3];
  return [1, 0.62, 0.28];
};

// 每格一个码：0 空气（不挡光），1 挡光，2 起是发光（光色表的下标 + 2），整格不透明的发光方块（萤石、菌光体、岩浆块）再加 128。
// 光色表：体素地形用 `emitColors`（方块发光表 × 光色，engine/voxel/方块发光.ts），方块网格自带一份（光体网格.ts）
export const CODE_AIR = 0;
export const CODE_OPAQUE = 1;
export const EMIT_OPAQUE = 128;
export const isBlocking = (code: number) => code === CODE_OPAQUE || code >= EMIT_OPAQUE;
const emitIndex = new Map<string, number>();
export const emitColors: [number, number, number][] = [];
export const cellCode = new Uint8Array(faceTable.length);
for (let v = 1; v < voxelCount; v++) {
  const glow = blockProps.glow[v]! / 255;
  if (glow) {
    const c = glowColor(blockNames[v - 1] ?? '').map((x) => x * glow) as [number, number, number];
    const k = c.join(',');
    let idx = emitIndex.get(k);
    if (idx === undefined) emitIndex.set(k, (idx = emitColors.push(c) - 1));
    cellCode[v] = idx + 2 + (blockProps.opaque[v]! >= 15 && !blockProps.leaf[v] ? EMIT_OPAQUE : 0);
  } else if (blockProps.opaque[v]! >= 15 && !blockProps.leaf[v]) cellCode[v] = CODE_OPAQUE;
}
// 随机模型的候选（写死了候选的「状态#n」，真实方块表.ts 的 pinState）照它的方块
for (let v = voxelCount; v < faceTable.length; v++) cellCode[v] = cellCode[defaultBlockTable.variants.base[v]!]!;
if (emitColors.length > EMIT_OPAQUE - 2) throw new Error('光体：发光色超过 126 种，一格一个字节放不下');

/** 一个区段（体素块，带一圈相邻格）→ 核心 64 × 64 列的格码，竖直按 [z0, z0 + D·格) 排（下标 (z·64 + y)·64 + x）：体素块底下当挡光（区段只存地表附近，再往下是实心），顶上当空气 */
export const sectionCodes = (g: VoxelGrid, z0: number, D: number): Uint8Array => {
  const n = sectionCells;
  const out = new Uint8Array(n * n * D);
  const pal = Uint8Array.from(g.palette, (p) => cellCode[p.v] ?? 0);
  const k0 = Math.round((g.origin[2] - z0) / g.cell); // 体素块第 0 层在窗口里是第几层
  for (let z = 0; z < Math.min(D, k0); z++) out.fill(CODE_OPAQUE, z * n * n, (z + 1) * n * n);
  for (let gz = Math.max(0, -k0); gz < g.nz && gz + k0 < D; gz++) {
    const base = (gz + k0) * n * n;
    for (let y = 0; y < n; y++) {
      const row = (gz * g.ny + y + 1) * g.nx + 1;
      for (let x = 0; x < n; x++) out[base + y * n + x] = pal[g.vox[row + x]!]!;
    }
  }
  return out;
};

/** 无挖框、无整平时直接从游程编码的区段数据解出核心 64 × 64 列格码，省去中间 66×66 体素数组与群系色表，与 sectionCodes(sectionToVoxels(...)) 逐字节相同 */
export const sectionCodesFromData = (data: SectionData, stateToVoxel: Uint16Array, z0: number, D: number): Uint8Array => {
  const n = sectionCells;
  const nn = n * n;
  const cols = paddedSectionCols;
  const out = new Uint8Array(nn * D);
  const palCount = data.palette.length >> 1;
  const pal = new Uint8Array(palCount);
  for (let idx = 0; idx < palCount; idx++) pal[idx] = cellCode[stateToVoxel[data.palette[idx * 2]!]!] ?? 0;
  const cellM = 2 ** data.L;
  const k0 = Math.round((data.kBottom * cellM - z0) / cellM);
  const opaqueLayers = Math.min(D, k0);
  if (opaqueLayers > 0) out.fill(CODE_OPAQUE, 0, opaqueLayers * nn);
  const airCode = pal[0] ?? 0;
  if (airCode !== 0) {
    const startZ = Math.max(0, k0);
    const endZ = Math.min(D, data.nz + k0);
    if (startZ < endZ) out.fill(airCode, startZ * nn, endZ * nn);
  }
  const { runCounts, paletteIndex, runLengths, nz } = data;
  let run = 0;
  // 跳过第 0 行邻圈
  for (let x = 0; x < cols; x++) run += runCounts[x]!;
  for (let y = 0; y < n; y++) {
    const rowCol = (y + 1) * cols;
    // 跳过左邻圈
    run += runCounts[rowCol]!;
    const outRow = y * n;
    for (let x = 0; x < n; x++) {
      const count = runCounts[rowCol + x + 1]!;
      let z = nz;
      const runEnd = run + count;
      const colOff = outRow + x;
      for (; run < runEnd; run++) {
        const pIdx = paletteIndex[run]!;
        const zNext = z - runLengths[run]!;
        if (pIdx) {
          const code = pal[pIdx]!;
          if (code !== airCode) {
            const ka = zNext + k0 > 0 ? zNext + k0 : 0;
            const kb = z + k0 < D ? z + k0 : D;
            for (let k = ka; k < kb; k++) out[k * nn + colOff] = code;
          }
        }
        z = zNext;
      }
    }
    // 跳过右邻圈
    run += runCounts[rowCol + cols - 1]!;
  }
  return out;
};

/** 把各区段的格码拼成窗口的格码；拿不到的区段（包里没有）当空气 */
export const fillWindow = (w: LightWindow, codesOf: (i: number, j: number) => Uint8Array | null): Uint8Array => {
  const { W, H, D } = w;
  const n = sectionCells;
  const cell = cellOf(w);
  const out = new Uint8Array(W * H * D);
  const ox = w.x0 / cell, oy = w.y0 / cell; // 窗口最小角的全局格号
  for (const q of windowSections(w)) {
    const codes = codesOf(q.i, q.j);
    if (!codes) continue;
    const sx0 = q.i * n, sy0 = q.j * n;
    const xa = Math.max(ox, sx0), xb = Math.min(ox + W, sx0 + n);
    const ya = Math.max(oy, sy0), yb = Math.min(oy + H, sy0 + n);
    for (let z = 0; z < D; z++)
      for (let y = ya; y < yb; y++) {
        const src = (z * n + (y - sy0)) * n;
        out.set(codes.subarray(src + xa - sx0, src + xb - sx0), (z * H + (y - oy)) * W + (xa - ox));
      }
  }
  return out;
};

/** 地形外另摆的方块（模型画的，如仪式结构、四角的灵魂火）：pos 方块最小角（场景坐标），state 方块状态。照方块表进光体：发光的发光、挡光的挡光，别的不管 */
export type ExtraBlock = { pos: readonly [number, number, number]; state: string };
/** 换成格码的另摆方块（1 米一格的格号） */
export type ExtraCell = { x: number; y: number; z: number; code: number };
export const extraCells = (blocks: readonly ExtraBlock[]): ExtraCell[] =>
  blocks.flatMap((b) => {
    const code = cellCode[voxelFromState(b.state)] ?? CODE_AIR;
    return code === CODE_AIR ? [] : [{ x: Math.floor(b.pos[0] + 1e-6), y: Math.floor(b.pos[1] + 1e-6), z: Math.floor(b.pos[2] + 1e-6), code }];
  });

/**
 * 另摆的方块盖进一层窗口的格码（返回新的一份）。1 米一层照格盖；粗层一格装得下好几块，只盖发光的（落进的那一格原来不是发光格才盖），
 * 挡光的不盖：一块挡光的方块盖满 2、4 米一格会挡多了
 */
export const stampExtra = (w: LightWindow, codes: Uint8Array, cells: readonly ExtraCell[]): Uint8Array => {
  const out = codes.slice();
  const cell = cellOf(w);
  for (const c of cells) {
    const emits = c.code >= 2;
    if (w.L > 0 && !emits) continue;
    const x = Math.floor((c.x - w.x0) / cell), y = Math.floor((c.y - w.y0) / cell), z = Math.floor((c.z - w.z0) / cell);
    if (x < 0 || y < 0 || z < 0 || x >= w.W || y >= w.H || z >= w.D) continue;
    const i = (z * w.H + y) * w.W + x;
    if (w.L > 0 && out[i]! >= 2) continue;
    out[i] = c.code;
  }
  return out;
};

/** 一层的格码和它的光色表 */
export type LayerCodes = { w: LightWindow; codes: Uint8Array; colors: readonly (readonly number[])[] };

const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * 一层的光照级场：从发光格往外按欧氏步长减级，每格取最大（Dial 桶队列，级按 1/32 取整）。
 * 输出每格 RGBA：rgb = 来光色（亮度归一到 1）× 级 / 15，a = 1 是探针；挡光格全 0。整格不透明的发光方块（萤石）自己是挡光格、往邻格发光。
 * 斜着走要两侧的直邻格都不挡光，不从墙角缝里漏过去。
 */
export const levelField = (src: LayerCodes, metersPerLevel = 1): Float32Array => {
  const { w, codes, colors } = src;
  const { W, H, D } = w;
  const WH = W * H;
  const N = codes.length;
  const U = 32;
  const cell = cellOf(w);
  const val = new Int16Array(N);
  const from = new Uint8Array(N);
  const c1 = Math.max(1, Math.round((cell * U) / metersPerLevel));
  const c2 = Math.max(1, Math.round((cell * Math.SQRT2 * U) / metersPerLevel));
  const c3 = Math.max(1, Math.round((cell * Math.sqrt(3) * U) / metersPerLevel));
  const maxV = 15 * U;
  // 每桶用按需翻倍的 Int32Array 存格下标，顺序读写无装箱；排完一桶立刻释放
  const bucketBuf: (Int32Array | null)[] = new Array(maxV + 1).fill(null);
  const bucketLen = new Int32Array(maxV + 1);
  const pushBucket = (nv: number, idx: number) => {
    let buf = bucketBuf[nv];
    const len = bucketLen[nv]!;
    if (!buf) {
      buf = new Int32Array(256);
      bucketBuf[nv] = buf;
    } else if (len === buf.length) {
      const next = new Int32Array(len << 1);
      next.set(buf);
      bucketBuf[nv] = buf = next;
    }
    buf[len] = idx;
    bucketLen[nv] = len + 1;
  };
  for (let i = 0; i < N; i++) {
    const c = codes[i]!;
    if (c < 2) continue;
    const base = c & (EMIT_OPAQUE - 1);
    const col = colors[base - 2]!;
    const v = Math.round(maxV * Math.max(col[0]!, col[1]!, col[2]!));
    if (v <= val[i]!) continue;
    val[i] = v;
    from[i] = base;
    pushBucket(v, i);
  }
  const relaxDiag = (j: number, nv: number, srcFrom: number) => {
    if (nv <= val[j]!) return;
    const cj = codes[j]!;
    if (cj === CODE_OPAQUE || cj >= EMIT_OPAQUE) return;
    val[j] = nv;
    from[j] = srcFrom;
    pushBucket(nv, j);
  };
  if (c1 < c2 && c2 < c3) {
    // 6 个直邻、12 个棱邻、8 个角邻步长严格递增，分别落入三个不交桶，在各自桶内保持原 (dz, dy, dx) 顺序与原版逐位一致；
    // 先算 6 个直邻的越界+不挡光标志，省去重复查格码并整片跳过贴墙斜邻
    for (let v = maxV; v > c1; v--) {
      const buf = bucketBuf[v];
      if (!buf) continue;
      const len = bucketLen[v]!;
      const nv1 = v - c1;
      const nv2 = v - c2;
      const nv3 = v - c3;
      for (let n = 0; n < len; n++) {
        const i = buf[n]!;
        if (val[i] !== v) continue;
        const srcFrom = from[i]!;
        const z = (i / WH) | 0;
        const rem = i - z * WH;
        const y = (rem / W) | 0;
        const x = rem - y * W;
        const iZM = i - WH;
        const iYM = i - W;
        const iXM = i - 1;
        const iXP = i + 1;
        const iYP = i + W;
        const iZP = i + WH;
        const bZM = z > 0 && codes[iZM]! !== CODE_OPAQUE && codes[iZM]! < EMIT_OPAQUE;
        const bYM = y > 0 && codes[iYM]! !== CODE_OPAQUE && codes[iYM]! < EMIT_OPAQUE;
        const bXM = x > 0 && codes[iXM]! !== CODE_OPAQUE && codes[iXM]! < EMIT_OPAQUE;
        const bXP = x + 1 < W && codes[iXP]! !== CODE_OPAQUE && codes[iXP]! < EMIT_OPAQUE;
        const bYP = y + 1 < H && codes[iYP]! !== CODE_OPAQUE && codes[iYP]! < EMIT_OPAQUE;
        const bZP = z + 1 < D && codes[iZP]! !== CODE_OPAQUE && codes[iZP]! < EMIT_OPAQUE;
        if (bZM && nv1 > val[iZM]!) { val[iZM] = nv1; from[iZM] = srcFrom; pushBucket(nv1, iZM); }
        if (bYM && nv1 > val[iYM]!) { val[iYM] = nv1; from[iYM] = srcFrom; pushBucket(nv1, iYM); }
        if (bXM && nv1 > val[iXM]!) { val[iXM] = nv1; from[iXM] = srcFrom; pushBucket(nv1, iXM); }
        if (bXP && nv1 > val[iXP]!) { val[iXP] = nv1; from[iXP] = srcFrom; pushBucket(nv1, iXP); }
        if (bYP && nv1 > val[iYP]!) { val[iYP] = nv1; from[iYP] = srcFrom; pushBucket(nv1, iYP); }
        if (bZP && nv1 > val[iZP]!) { val[iZP] = nv1; from[iZP] = srcFrom; pushBucket(nv1, iZP); }
        if (nv2 > 0) {
          if (bZM) {
            if (bYM) relaxDiag(iZM - W, nv2, srcFrom);
            if (bXM) relaxDiag(iZM - 1, nv2, srcFrom);
            if (bXP) relaxDiag(iZM + 1, nv2, srcFrom);
            if (bYP) relaxDiag(iZM + W, nv2, srcFrom);
          }
          if (bYM) {
            if (bXM) relaxDiag(iYM - 1, nv2, srcFrom);
            if (bXP) relaxDiag(iYM + 1, nv2, srcFrom);
          }
          if (bYP) {
            if (bXM) relaxDiag(iYP - 1, nv2, srcFrom);
            if (bXP) relaxDiag(iYP + 1, nv2, srcFrom);
          }
          if (bZP) {
            if (bYM) relaxDiag(iZP - W, nv2, srcFrom);
            if (bXM) relaxDiag(iZP - 1, nv2, srcFrom);
            if (bXP) relaxDiag(iZP + 1, nv2, srcFrom);
            if (bYP) relaxDiag(iZP + W, nv2, srcFrom);
          }
          if (nv3 > 0) {
            if (bZM) {
              if (bYM) {
                if (bXM) relaxDiag(iZM - W - 1, nv3, srcFrom);
                if (bXP) relaxDiag(iZM - W + 1, nv3, srcFrom);
              }
              if (bYP) {
                if (bXM) relaxDiag(iZM + W - 1, nv3, srcFrom);
                if (bXP) relaxDiag(iZM + W + 1, nv3, srcFrom);
              }
            }
            if (bZP) {
              if (bYM) {
                if (bXM) relaxDiag(iZP - W - 1, nv3, srcFrom);
                if (bXP) relaxDiag(iZP - W + 1, nv3, srcFrom);
              }
              if (bYP) {
                if (bXM) relaxDiag(iZP + W - 1, nv3, srcFrom);
                if (bXP) relaxDiag(iZP + W + 1, nv3, srcFrom);
              }
            }
          }
        }
      }
      bucketBuf[v] = null;
    }
  } else {
    const steps: { dx: number; dy: number; dz: number; cost: number }[] = [];
    for (let dz = -1; dz <= 1; dz++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const m = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
          if (m === 0) continue;
          steps.push({ dx, dy, dz, cost: m === 1 ? c1 : m === 2 ? c2 : c3 });
        }
    for (let v = maxV; v > 0; v--) {
      const buf = bucketBuf[v];
      if (!buf) continue;
      const len = bucketLen[v]!;
      for (let n = 0; n < len; n++) {
        const i = buf[n]!;
        if (val[i] !== v) continue;
        const z = (i / WH) | 0;
        const rem = i - z * WH;
        const y = (rem / W) | 0;
        const x = rem - y * W;
        for (const s of steps) {
          const nv = v - s.cost;
          if (nv <= 0) continue;
          const xx = x + s.dx, yy = y + s.dy, zz = z + s.dz;
          if (xx < 0 || yy < 0 || zz < 0 || xx >= W || yy >= H || zz >= D) continue;
          const j = (zz * H + yy) * W + xx;
          if (isBlocking(codes[j]!) || nv <= val[j]!) continue;
          if (s.dx && (s.dy || s.dz) && isBlocking(codes[i + s.dx]!)) continue;
          if (s.dy && (s.dx || s.dz) && isBlocking(codes[i + s.dy * W]!)) continue;
          if (s.dz && (s.dx || s.dy) && isBlocking(codes[i + s.dz * WH]!)) continue;
          val[j] = nv;
          from[j] = from[i]!;
          pushBucket(nv, j);
        }
      }
      bucketBuf[v] = null;
    }
  }
  const colorCount = colors.length;
  const normR = new Float64Array(colorCount);
  const normG = new Float64Array(colorCount);
  const normB = new Float64Array(colorCount);
  for (let c = 0; c < colorCount; c++) {
    const col = colors[c]!;
    const l = lum(col[0]!, col[1]!, col[2]!) || 1;
    normR[c] = col[0]! / l;
    normG[c] = col[1]! / l;
    normB[c] = col[2]! / l;
  }
  const valScale = new Float64Array(maxV + 1);
  for (let v = 1; v <= maxV; v++) valScale[v] = v / maxV;
  const out = new Float32Array(N * 4);
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const code = codes[i]!;
    if (code === CODE_OPAQUE || code >= EMIT_OPAQUE) continue;
    out[o + 3] = 1;
    const v = val[i]!;
    if (!v) continue;
    const c = from[i]! - 2;
    const k = valScale[v]!;
    out[o] = normR[c]! * k;
    out[o + 1] = normG[c]! * k;
    out[o + 2] = normB[c]! * k;
  }
  return out;
};
