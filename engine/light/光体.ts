// 光体：发光方块照亮周围（用户 11-17 定「用光体更加真实」；11-19 定光体衰减照原版光照等级，做法「圆洪水」，出处见 预览/1119-1415-光源方案调研）。纯函数，光体工人（光体工人.ts）里跑，测试直接调。
// 做法：镜头四周按级读成几层 3D 格子（`cascades`，粗的在外、细的在里），每层从发光格往外做光照级洪水填充：26 邻按欧氏步长（1、√2、√3 格 × 格宽）每米减一级，
// 几路取最大，光斑近似圆；墙挡光、会绕过拐角，没有影子（原版光照本来也不投影）。显卡上只把这张级场抄进探针图（光体探针.ts），着色时过原版亮度曲线（光体着色.ts）。
import { blockNames, blockProps, defaultBlockTable, faceTable, voxelCount, voxelFromState } from '../voxel/真实方块表.ts';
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
  const steps: { dx: number; dy: number; dz: number; cost: number }[] = [];
  for (let dz = -1; dz <= 1; dz++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const m = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
        if (m === 0) continue;
        steps.push({ dx, dy, dz, cost: Math.max(1, Math.round((cell * Math.sqrt(m) * U) / metersPerLevel)) });
      }
  const maxV = 15 * U;
  const buckets: number[][] = Array.from({ length: maxV + 1 }, () => []);
  for (let i = 0; i < N; i++) {
    const c = codes[i]!;
    if (c < 2) continue;
    const col = colors[(c & (EMIT_OPAQUE - 1)) - 2]!;
    const v = Math.round(15 * U * Math.max(col[0]!, col[1]!, col[2]!));
    if (v <= val[i]!) continue;
    val[i] = v;
    from[i] = c & (EMIT_OPAQUE - 1);
    buckets[v]!.push(i);
  }
  for (let v = maxV; v > 0; v--) {
    const list = buckets[v]!;
    for (let n = 0; n < list.length; n++) {
      const i = list[n]!;
      if (val[i] !== v) continue;
      const x = i % W, y = ((i - x) / W) % H, z = (i - x - y * W) / WH;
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
        buckets[nv]!.push(j);
      }
    }
    buckets[v] = [];
  }
  const out = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    if (isBlocking(codes[i]!)) continue;
    out[i * 4 + 3] = 1;
    const v = val[i]!;
    if (!v) continue;
    const col = colors[from[i]! - 2]!;
    const l = lum(col[0]!, col[1]!, col[2]!) || 1;
    const k = v / maxV;
    out[i * 4] = (col[0]! / l) * k;
    out[i * 4 + 1] = (col[1]! / l) * k;
    out[i * 4 + 2] = (col[2]! / l) * k;
  }
  return out;
};
