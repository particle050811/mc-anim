// 方块崩碎的计划（纯模块，不引 react、three）：撞穿墙、炸坑、音爆隧道时哪些格碎、几时碎、碎块怎么飞怎么落、洞壁补哪几面。画在 方块崩碎.tsx（`BlockBreaks`），古城4x 画布的 `breaks` 接它。
// 用户 12-01 重做古城打斗：「强者不绕方块，直接撞碎方块」「迫击炮要把方块擦掉、要有方块飞溅」。
// 场景只有网格（方块网格.tsx，游戏画出来的面），方块从方块格（engine/voxel/方块格.ts）查。碎格在网格里按方块藏（`hideBoxesAt` → BlockMesh 的 hideBlocks）；洞旁还在的格朝洞那面
// 游戏剔掉了，照真实方块表补上（`faces`，洞壁）。藏格一变网格就要在工人里重排面、重传显存，所以一个事件的格在它头一格碎时一起藏，还没轮到的格照原样画在原位
// （`faces` 里带时间窗的面），到它碎的那一刻换成碎块或粒子。
// 坐标：输入输出都是场景坐标（Z 朝上、北 = +Y，1 = 一格），原点 = 网格的 origin（古城4x 是游戏 (−720, −50, 240)）；方块格按游戏坐标查。
// 时间：秒，和给 `BlockBreaks` 的 sec 同一个钟。确定性：随机全用 mulberry32，按事件的 seed 和格子算；`planBreaks` 按 world、events 对象缓存。
// 碎块重力 32 格/秒²（玩家），撞墙反弹、落地弹一下摆正、停 linger 秒后缩没；破坏粒子照原版 TerrainParticle（方块破坏粒子.tsx 文件头），按 maxParticles 封顶减密度。
import type { V3 } from '../../engine/core/坐标.ts';
import { mulberry32 } from '../../engine/core/数学.ts';
import type { BlockGrid } from '../../engine/voxel/方块格.ts';
import { faceStride } from '../../engine/voxel/真实方块表.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import { particleInitVel } from './粒子物理.ts';

// ======================= 输入 =======================
/** 路径上的一点：场景坐标、这一刻（秒） */
export type PathPoint = { sec: number; p: V3 };
type EventCommon = {
  /** 随机种子（默认按事件序号） */
  seed?: number;
  /** 最多几块整块飞（默认 80）；碎的格比这多，多出来的只出破坏粒子 */
  maxDebris?: number;
  /** 小碎渣几块（默认 整块数 × 1.5，最多 240） */
  chips?: number;
  /** 碎块初速度（格/秒）：push 沿冲击方向推、spread 从冲击点往外散、lift 往上抬；默认见各形状 */
  push?: number;
  spread?: number;
  lift?: number;
  /** 边缘抖多少（格） */
  jitter?: number;
  /** 破坏粒子最多几颗（默认 2400）；超了每格少出，再超了只抽一部分格出 */
  maxParticles?: number;
  /** 烟尘多少（倍数，默认 1；0 = 不出） */
  smoke?: number;
  /** 碎块停住以后多久开始缩（秒，默认 2.5） */
  linger?: number;
};
/** 炸坑：中心、半径（格），边缘按种子抖（低频起伏 + 逐格小抖）；从中心往外 spreadSpeed 格/秒依次碎（默认 60，几乎同时） */
export type SphereBreak = EventCommon & { kind: 'sphere'; sec: number; center: V3; radius: number; spreadSpeed?: number };
/** 撞穿：一条带时刻的路径（人、监守者的身体中心），截面圆（radius）或椭圆（width 宽、height 高，全宽全高，默认直径 1.6）；碎的时刻 = 身体中心走到那一格的时刻 */
export type CapsuleBreak = EventCommon & { kind: 'capsule'; path: readonly PathPoint[]; radius?: number; width?: number; height?: number };
/** 音爆隧道：起点到终点、起点半径 r0 到终点半径 r1（越远越宽），波头 speed 格/秒往前推（默认 80），sec 是波头从起点出发的时刻 */
export type ConeBreak = EventCommon & { kind: 'cone'; sec: number; from: V3; to: V3; r0: number; r1: number; speed?: number };
export type BreakEvent = SphereBreak | CapsuleBreak | ConeBreak;

/** 场景：方块格、场景原点（游戏坐标）、群系（染色用）、重力（格/秒²） */
export type BreakWorld = { grid: BlockGrid; origin: readonly [number, number, number]; biome?: string; gravity?: number };

const defaults = {
  sphere: { push: 9, spread: 3, lift: 7, jitter: 0.6 },
  capsule: { push: 9, spread: 3.5, lift: 2.5, jitter: 0.5 },
  cone: { push: 16, spread: 4, lift: 2, jitter: 0.4 },
};
const playerGravity = 32; // 1.20.1 玩家：0.08 格/刻²
const stepSec = 1 / 120; // 碎块逐步算碰撞的步长
const maxFlightSec = 6;
const shrinkSec = 0.4;
const farTime = 1e9; // 「一直在」的时间窗终点（着色器里比大小，不用 Infinity）
// 破坏粒子的颜色（sRGB）：原版 TerrainParticle 是 0.6，乘在显示值上（游戏不过色调映射）。这里粒子受场景光（BreakParticleQuads 的 lit，法线朝上）、
// 再过 ACES 色调映射，0.6 换成线性乘在前面，暗处压得更狠：古城的深板岩砖、深板岩瓦量下来只剩方块顶面的三成，看着是黑块。
// 取 0.77（线性 0.56）时深板岩显示出来约是顶面的 0.6 倍，和原版的明暗比一样；亮方块会比原版亮一点（ACES 亮处压得轻）
const particleShade = 0.77;

// ======================= 输出 =======================
/** 碎掉的一格：游戏坐标、格心（场景坐标）、方块状态、碎的时刻、哪个事件、整块碎块序号（−1 = 只出粒子） */
export type BrokenCell = { game: V3; center: V3; state: string; sec: number; event: number; debris: number };
/** 一段运动：飞（抛物线 + 匀速翻滚）、落地弹一下摆正（hop）、停着 */
type Segment =
  | { kind: 'fly'; t0: number; p0: V3; v0: V3; g: number; q0: Quat; axis: V3; spin: number }
  | { kind: 'hop'; t0: number; dur: number; p0: V3; p1: V3; h: number; q0: Quat; q1: Quat }
  | { kind: 'rest'; t0: number; p: V3; q: Quat };
/** 一块会飞的碎块（整块或小碎渣）：size 是场景三个轴上的大小，tex 是 +x −x +y −y +z −z 六面的贴图号（真实方块表），
 *  tintMask 第 d 位 = 第 d 面乘染色，tint 染色（sRGB 0～1）；uvRect 是碎渣在贴图里取的那一块 [u0, v0, 边长]（整块 [0, 0, 1]） */
export type DebrisPiece = {
  cell: number;
  startSec: number;
  size: V3;
  tex: number[];
  tintMask: number;
  tint: [number, number, number];
  uvRect: [number, number, number];
  v0: V3;
  axis: V3;
  spin: number;
  restSec: number;
  goneSec: number;
  segs: Segment[];
};
/** 一颗破坏粒子：出生（秒）、位置、速度（格/刻，场景坐标）、寿命（刻）、半边长、贴图号和取的那一小块（0～3）、颜色（sRGB 0～1）、落到的地面高度 */
export type BreakParticleSpec = { sec: number; p0: V3; v0: V3; life: number; half: number; tex: number; uo: number; vo: number; color: [number, number, number]; floor: number };
/** 洞壁、还没碎到的格（照原样补在原位）的面：四个角一组，[from, until) 之间画 */
export type StaticFaces = {
  pos: Float32Array; // 场景坐标，每顶点 3
  nor: Float32Array;
  uv: Float32Array; // 贴图里 0～1，每顶点 2
  tex: Float32Array; // 每顶点 3：贴图号、叠加贴图号（−1 = 没有）、底层乘不乘染色
  tint: Float32Array; // 每顶点 3：染色（线性，sRGB 数值的 2.2 次方，同 方块网格展开.ts 的顶点色）
  ao: Float32Array; // 每顶点 1：环境光遮蔽（同上换算）
  win: Float32Array; // 每顶点 2：[from, until)
  index: Uint32Array;
  faceCount: number;
};
export type BreakPlan = {
  world: BreakWorld;
  events: readonly BreakEvent[];
  cells: BrokenCell[];
  /** 每个事件：它的格（cells 下标，按碎的时刻排）、头一格碎的时刻（网格在这一刻藏这些格）、整块碎块、小碎渣 */
  perEvent: { cells: number[]; hideSec: number; debris: number[]; chips: number[]; smoke: ParticleSpawn[] }[];
  debris: DebrisPiece[];
  particles: BreakParticleSpec[];
  faces: StaticFaces;
  /** 藏格的几组（按时刻排，后一组含前一组）：时刻、盒子（场景坐标，给 BlockMesh 的 hideBlocks） */
  hideGroups: { sec: number; boxes: number[][] }[];
  /** 方块格下标 → 碎的时刻（没碎的不在里面） */
  breakSecOf: Map<number, number>;
  stats: { cells: number; debris: number; chips: number; particles: number; faces: number; ms: number };
};

// ======================= 小工具 =======================
type Quat = [number, number, number, number]; // x, y, z, w
const qIdentity: Quat = [0, 0, 0, 1];
const qAxisAngle = (a: V3, ang: number): Quat => {
  const s = Math.sin(ang / 2);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(ang / 2)];
};
const qMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qSlerp = (a: Quat, b0: Quat, t: number): Quat => {
  let b = b0;
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (cos < 0) {
    b = [-b[0], -b[1], -b[2], -b[3]];
    cos = -cos;
  }
  if (cos > 0.9995) {
    const q: Quat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
  }
  const th = Math.acos(cos), s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb, a[3] * ka + b[3] * kb];
};
// 旋转矩阵（行主序 m[r * 3 + c]）
const qToMat = ([x, y, z, w]: Quat) => [
  1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
  2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
  2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
];
const matToQ = (m: number[]): Quat => {
  const tr = m[0]! + m[4]! + m[8]!;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    return [(m[7]! - m[5]!) / s, (m[2]! - m[6]!) / s, (m[3]! - m[1]!) / s, s / 4];
  }
  if (m[0]! > m[4]! && m[0]! > m[8]!) {
    const s = Math.sqrt(1 + m[0]! - m[4]! - m[8]!) * 2;
    return [s / 4, (m[1]! + m[3]!) / s, (m[2]! + m[6]!) / s, (m[7]! - m[5]!) / s];
  }
  if (m[4]! > m[8]!) {
    const s = Math.sqrt(1 + m[4]! - m[0]! - m[8]!) * 2;
    return [(m[1]! + m[3]!) / s, s / 4, (m[5]! + m[7]!) / s, (m[2]! - m[6]!) / s];
  }
  const s = Math.sqrt(1 + m[8]! - m[0]! - m[4]!) * 2;
  return [(m[2]! + m[6]!) / s, (m[5]! + m[7]!) / s, s / 4, (m[3]! - m[1]!) / s];
};
// 方块摆正的 24 个朝向（带符号的置换矩阵、行列式 +1）
const cubeRotations: number[][] = (() => {
  const out: number[][] = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms)
    for (let signs = 0; signs < 8; signs++) {
      const m = new Array(9).fill(0);
      for (let r = 0; r < 3; r++) m[r * 3 + p[r]!] = signs & (1 << r) ? -1 : 1;
      const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
      if (det > 0) out.push(m);
    }
  return out;
})();
/** 离 q 最近的摆正朝向 */
const snapQuat = (q: Quat): Quat => {
  const m = qToMat(q);
  let best = cubeRotations[0]!, bestScore = -Infinity;
  for (const r of cubeRotations) {
    let s = 0;
    for (let i = 0; i < 9; i++) s += r[i]! * m[i]!;
    if (s > bestScore) {
      bestScore = s;
      best = r;
    }
  }
  return matToQ(best);
};
/** 转过 q 的盒子（三个轴大小 size）在竖直方向的半高 */
const halfHeight = (q: Quat, size: V3) => {
  const m = qToMat(q);
  return (Math.abs(m[6]!) * size[0] + Math.abs(m[7]!) * size[1] + Math.abs(m[8]!) * size[2]) / 2;
};
const norm = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]);
  return n < 1e-9 ? [0, 0, 1] : [v[0] / n, v[1] / n, v[2] / n];
};
const randUnit = (rand: () => number): V3 => {
  const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};
// 逐格的小抖（−1～1）：按格坐标和种子散列，不吃随机串（换了别的格的先后不影响这一格）
const cellNoise = (gx: number, gy: number, gz: number, seed: number) => {
  let h = Math.imul(gx | 0, 0x27d4eb2d) ^ Math.imul(gy | 0, 0x165667b1) ^ Math.imul(gz | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (((h ^ (h >>> 15)) >>> 0) / 4294967296) * 2 - 1;
};

// 场景方向 0～5（+x −x +y −y +z −z）→ 游戏格偏移
const sceneDirGame: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0]];
const sceneDirVec: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// 游戏方向名（方块属性 east=true 之类）：场景方向 d 对应的游戏方向
const sceneDirName = ['east', 'west', 'north', 'south', 'up', 'down'];

// ======================= 计划 =======================
const planCache = new WeakMap<BreakWorld, WeakMap<readonly BreakEvent[], BreakPlan>>();

/** 按事件算整份计划（同一个 world、events 数组对象只算一次，各帧都拿这一份） */
export const planBreaks = (world: BreakWorld, events: readonly BreakEvent[]): BreakPlan => {
  let byEvents = planCache.get(world);
  if (!byEvents) planCache.set(world, (byEvents = new WeakMap()));
  let plan = byEvents.get(events);
  if (!plan) byEvents.set(events, (plan = buildPlan(world, events)));
  return plan;
};

type Hit = { index: number; gx: number; gy: number; gz: number; sec: number; push: V3; from: V3 };

const buildPlan = (world: BreakWorld, events: readonly BreakEvent[]): BreakPlan => {
  const t0ms = performance.now();
  const { grid, origin } = world;
  const [ox, oy, oz] = origin;
  const { table } = grid;
  const { blockProps, faceTable, blockTint } = table;
  const gravity = world.gravity ?? playerGravity;
  const biome = world.biome ?? 'minecraft:deep_dark';
  const [gx0, gy0, gz0] = grid.min;
  const [gw, gh, gl] = grid.size;
  const cellCenter = (gx: number, gy: number, gz: number): V3 => [gx - ox + 0.5, oz - gz - 0.5, gy - oy + 0.5];
  const breakable = (p: number) => p !== 0 && !grid.paletteLiquid[p];
  // 方块格最外一层不碎（邻居在格外，洞壁补不了）
  const inner = (gx: number, gy: number, gz: number) => gx > gx0 && gy > gy0 && gz > gz0 && gx < gx0 + gw - 1 && gy < gy0 + gh - 1 && gz < gz0 + gl - 1;

  // ---------- 1. 每个事件碰到的格 ----------
  const best = new Map<number, { hit: Hit; event: number }>();
  const consider = (hit: Hit, e: number) => {
    const old = best.get(hit.index);
    if (!old || hit.sec < old.hit.sec) best.set(hit.index, { hit, event: e });
  };
  const scanBox = (lo: V3, hi: V3, visit: (gx: number, gy: number, gz: number, c: V3) => void) => {
    const ax = Math.floor(lo[0] + ox), bx = Math.floor(hi[0] + ox);
    const ay = Math.floor(lo[2] + oy), by = Math.floor(hi[2] + oy);
    const az = Math.floor(oz - hi[1]), bz = Math.floor(oz - lo[1]);
    for (let gy = ay; gy <= by; gy++)
      for (let gz = az; gz <= bz; gz++)
        for (let gx = ax; gx <= bx; gx++) {
          if (!inner(gx, gy, gz) || !breakable(grid.paletteAt(gx, gy, gz))) continue;
          visit(gx, gy, gz, cellCenter(gx, gy, gz));
        }
  };
  events.forEach((ev, e) => {
    const seed = ev.seed ?? 9173 + e * 101;
    if (ev.kind === 'sphere') {
      const jit = ev.jitter ?? defaults.sphere.jitter;
      const spreadSpeed = ev.spreadSpeed ?? 60;
      // 低频起伏：几个随机方向上的余弦叠起来（方向的函数，−1～1）
      const rand = mulberry32(seed * 7 + 1);
      const lobes = Array.from({ length: 4 }, () => ({ d: randUnit(rand), k: 1.5 + rand() * 2, ph: rand() * Math.PI * 2 }));
      const r = ev.radius, c = ev.center, reach = r + jit + 1;
      scanBox([c[0] - reach, c[1] - reach, c[2] - reach], [c[0] + reach, c[1] + reach, c[2] + reach], (gx, gy, gz, q) => {
        const d: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        const dist = Math.hypot(d[0], d[1], d[2]);
        const dir = norm(d);
        let low = 0;
        for (const l of lobes) low += Math.cos(l.k * (dir[0] * l.d[0] + dir[1] * l.d[1] + dir[2] * l.d[2]) + l.ph) / lobes.length;
        if (dist > r + jit * (0.6 * low * 1.6 + 0.4 * cellNoise(gx, gy, gz, seed))) return;
        consider({ index: grid.indexOf(gx, gy, gz), gx, gy, gz, sec: ev.sec + dist / spreadSpeed, push: dir, from: c }, e);
      });
      return;
    }
    // capsule、cone：一串带时刻和截面的路径点
    const pts: { p: V3; sec: number; hw: number; hh: number }[] =
      ev.kind === 'capsule'
        ? ev.path.map((pt) => ({ p: pt.p, sec: pt.sec, hw: (ev.width ?? (ev.radius ?? 0.8) * 2) / 2, hh: (ev.height ?? (ev.radius ?? 0.8) * 2) / 2 }))
        : [
            { p: ev.from, sec: ev.sec, hw: ev.r0, hh: ev.r0 },
            { p: ev.to, sec: ev.sec + Math.hypot(ev.to[0] - ev.from[0], ev.to[1] - ev.from[1], ev.to[2] - ev.from[2]) / (ev.speed ?? 80), hw: ev.r1, hh: ev.r1 },
          ];
    if (!pts.length) return;
    const jit = ev.jitter ?? defaults[ev.kind].jitter;
    const segs = pts.length === 1 ? [[pts[0]!, pts[0]!]] : pts.slice(1).map((b, i) => [pts[i]!, b]);
    for (const [a, b] of segs) {
      const ab: V3 = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
      const len = Math.hypot(ab[0], ab[1], ab[2]);
      // 前进方向、侧向（水平）、上向（垂直于前进、偏上）
      const f: V3 = len > 1e-6 ? [ab[0] / len, ab[1] / len, ab[2] / len] : [1, 0, 0];
      let side: V3 = [f[1], -f[0], 0];
      if (Math.hypot(side[0], side[1]) < 1e-3) side = [1, 0, 0];
      side = norm(side);
      const up: V3 = [side[1] * f[2] - side[2] * f[1], side[2] * f[0] - side[0] * f[2], side[0] * f[1] - side[1] * f[0]];
      const reach = Math.max(a.hw, a.hh, b.hw, b.hh) + jit + 1;
      const lo: V3 = [Math.min(a.p[0], b.p[0]) - reach, Math.min(a.p[1], b.p[1]) - reach, Math.min(a.p[2], b.p[2]) - reach];
      const hi: V3 = [Math.max(a.p[0], b.p[0]) + reach, Math.max(a.p[1], b.p[1]) + reach, Math.max(a.p[2], b.p[2]) + reach];
      scanBox(lo, hi, (gx, gy, gz, q) => {
        const rel: V3 = [q[0] - a.p[0], q[1] - a.p[1], q[2] - a.p[2]];
        const t = len > 1e-6 ? Math.min(1, Math.max(0, (rel[0] * f[0] + rel[1] * f[1] + rel[2] * f[2]) / len)) : 0;
        const c: V3 = [a.p[0] + ab[0] * t, a.p[1] + ab[1] * t, a.p[2] + ab[2] * t];
        const d: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        const hw = a.hw + (b.hw - a.hw) * t, hh = a.hh + (b.hh - a.hh) * t;
        const ds = d[0] * side[0] + d[1] * side[1] + d[2] * side[2];
        const du = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
        const df = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
        // 椭圆截面：m < 1 在里面；边缘按格抖 jit 格（沿这一格的方向量：截面在这个方向上的半径 = |d| / m）
        const m = Math.sqrt((ds / hw) ** 2 + (du / hh) ** 2 + (df / hw) ** 2);
        const dist = Math.hypot(ds, du, df);
        if (m > 1e-9 && dist > dist / m + jit * cellNoise(gx, gy, gz, seed)) return;
        consider({ index: grid.indexOf(gx, gy, gz), gx, gy, gz, sec: a.sec + (b.sec - a.sec) * t, push: f, from: c }, e);
      });
    }
  });

  // ---------- 2. 连带碎：贴在碎掉的格上的薄片（幽匿脉络、地毯、蜡烛、花草） ----------
  const attachedRounds = 2;
  for (let round = 0; round < attachedRounds; round++) {
    const added: [number, Hit, number][] = [];
    for (const { hit, event } of best.values())
      for (let d = 0; d < 6; d++) {
        const [dx, dy, dz] = sceneDirGame[d]!;
        const nx = hit.gx + dx, ny = hit.gy + dy, nz = hit.gz + dz;
        const idx = grid.indexOf(nx, ny, nz);
        if (idx < 0 || best.has(idx) || !inner(nx, ny, nz)) continue;
        const p = grid.paletteAt(nx, ny, nz);
        if (!breakable(p) || grid.paletteSolid[p]) continue;
        const state = grid.palette[p]!;
        // 在碎掉那格正上方（压在它上面），或者多面附着的薄片朝它那面贴着（N 在碎格的 d 方向，N 朝碎格是 d 的反方向）
        const towardBroken = sceneDirName[d ^ 1]!;
        if (d === 4 || state.includes(`${towardBroken}=true`)) added.push([idx, { ...hit, index: idx, gx: nx, gy: ny, gz: nz }, event]);
      }
    if (!added.length) break;
    for (const [idx, hit, event] of added) if (!best.has(idx)) best.set(idx, { hit, event });
  }

  // ---------- 3. 整理：每格一条，按时刻排 ----------
  const entries = [...best.values()].sort((a, b) => a.hit.sec - b.hit.sec || a.hit.index - b.hit.index);
  const breakSecOf = new Map<number, number>();
  const cells: BrokenCell[] = [];
  const hits: Hit[] = [];
  const perEvent: BreakPlan['perEvent'] = events.map(() => ({ cells: [], hideSec: Infinity, debris: [], chips: [], smoke: [] }));
  for (const { hit, event } of entries) {
    const i = cells.length;
    breakSecOf.set(hit.index, hit.sec);
    cells.push({ game: [hit.gx, hit.gy, hit.gz], center: cellCenter(hit.gx, hit.gy, hit.gz), state: grid.palette[grid.cells[hit.index]!]!, sec: hit.sec, event, debris: -1 });
    hits.push(hit);
    const pe = perEvent[event]!;
    pe.cells.push(i);
    pe.hideSec = Math.min(pe.hideSec, hit.sec);
  }
  // 方块格下标 → 碎的时刻，逐步碰撞要查很多次，摊成数组
  const breakSecGrid = new Float32Array(grid.cells.length).fill(Infinity);
  for (const [idx, s] of breakSecOf) breakSecGrid[idx] = s;
  const brokenBy = (idx: number, t: number) => idx >= 0 && breakSecGrid[idx]! <= t;
  const solidAt = (gx: number, gy: number, gz: number, t: number) => {
    const idx = grid.indexOf(gx, gy, gz);
    if (idx < 0) return true; // 方块格外面当实心（碎块到边上弹回来）
    return grid.paletteSolid[grid.cells[idx]!] === 1 && !brokenBy(idx, t);
  };
  const sceneSolid = (s: V3, t: number) => solidAt(Math.floor(s[0] + ox), Math.floor(s[2] + oy), Math.floor(oz - s[1]), t);

  // ---------- 4. 方块的面、贴图（真实方块表） ----------
  const voxelOf = (idx: number) => grid.paletteVoxel[grid.cells[idx]!]!;
  const tintOf = (voxel: number, gx: number, gz: number): [number, number, number] => {
    const c = blockProps.tint[voxel] ? blockTint(voxel, biome, gx, gz) : 0xffffff;
    return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  };
  // 六面各取一张贴图（碎块是个方盒）：有朝这面的面用它，没有的用侧面、再没有用随便一张；粒子取侧面
  const cubeTex = new Map<number, { tex: number[]; tinted: number; particle: number; size: V3; offset: V3; chunky: boolean }>();
  const cubeInfo = (voxel: number) => {
    let info = cubeTex.get(voxel);
    if (info) return info;
    const faces = faceTable[voxel]!;
    const byDir: number[] = [-1, -1, -1, -1, -1, -1];
    let tinted = 0, any = -1, side = -1;
    const lo = [1, 1, 1], hi = [0, 0, 0];
    for (let f = 0; f < faces.length; f += faceStride) {
      const dir = faces[f]!, tex = faces[f + 2]!;
      if (any < 0) any = tex;
      if (dir < 4 && side < 0) side = tex;
      if (dir < 6 && byDir[dir]! < 0) {
        byDir[dir] = tex;
        if (faces[f + 4]) tinted |= 1 << dir;
      }
      for (let c = 0; c < 4; c++)
        for (let k = 0; k < 3; k++) {
          const v = faces[f + 6 + c * 3 + k]!;
          lo[k] = Math.min(lo[k]!, v);
          hi[k] = Math.max(hi[k]!, v);
        }
    }
    const fallback = side >= 0 ? side : any;
    const tex = byDir.map((t, d) => (t >= 0 ? t : d >= 4 ? (byDir[d ^ 1]! >= 0 ? byDir[d ^ 1]! : fallback) : fallback));
    const solid = blockProps.full[voxel] || blockProps.occlusion[voxel];
    const ext = [0, 1, 2].map((k) => Math.max(0, hi[k]! - lo[k]!));
    const chunky = !!solid || (blockProps.layer[voxel] === 0 && !blockProps.cross[voxel] && ext[0]! * ext[1]! * ext[2]! >= 0.2);
    const size: V3 = solid ? [1, 1, 1] : [Math.max(0.3, ext[0]!), Math.max(0.3, ext[1]!), Math.max(0.3, ext[2]!)];
    const offset: V3 = solid ? [0, 0, 0] : [(lo[0]! + hi[0]!) / 2 - 0.5, (lo[1]! + hi[1]!) / 2 - 0.5, (lo[2]! + hi[2]!) / 2 - 0.5];
    info = { tex, tinted, particle: side >= 0 ? side : byDir[4]! >= 0 ? byDir[4]! : any, size, offset, chunky: any >= 0 && chunky };
    cubeTex.set(voxel, info);
    return info;
  };

  // ---------- 5. 碎块、碎渣的运动 ----------
  const debris: DebrisPiece[] = [];
  const simulate = (piece: Omit<DebrisPiece, 'restSec' | 'goneSec' | 'segs'>, start: V3, linger: number) => {
    const segs: Segment[] = [];
    const r = 0.42 * Math.max(piece.size[0], piece.size[1], piece.size[2]);
    let p: V3 = [...start];
    let v: V3 = [...piece.v0];
    let t = piece.startSec;
    let q: Quat = qIdentity;
    let spin = piece.spin;
    let segStart = t;
    let segQ = q;
    const flyFrom = () => {
      segs.push({ kind: 'fly', t0: t, p0: [...p], v0: [...v], g: gravity, q0: q, axis: piece.axis, spin });
      segStart = t;
      segQ = q;
    };
    flyFrom();
    let restSec = Infinity;
    const endSec = piece.startSec + maxFlightSec;
    while (t < endSec) {
      const nt = t + stepSec;
      const np: V3 = [p[0] + v[0] * stepSec, p[1] + v[1] * stepSec, p[2] + v[2] * stepSec - 0.5 * gravity * stepSec * stepSec];
      const nv: V3 = [v[0], v[1], v[2] - gravity * stepSec];
      q = qMul(qAxisAngle(piece.axis, spin * (nt - segStart)), segQ);
      let bounced = false;
      // 撞墙：前进方向上碰到实心就反弹（只看格心那一层，不细算方盒的角）
      for (const k of [0, 1] as const) {
        if (Math.abs(nv[k]) < 1e-6) continue;
        const probe: V3 = [...np];
        probe[k] += Math.sign(nv[k]) * r;
        if (sceneSolid(probe, nt)) {
          nv[k] = -nv[k] * 0.25;
          np[k] = p[k];
          bounced = true;
        }
      }
      // 撞顶
      if (nv[2] > 0 && sceneSolid([np[0], np[1], np[2] + r], nt)) {
        nv[2] = -nv[2] * 0.2;
        np[2] = p[2];
        bounced = true;
      }
      // 落地：底下碰到实心
      if (nv[2] < 0 && sceneSolid([np[0], np[1], np[2] - r], nt)) {
        const floorTop = Math.floor(np[2] - r + oy) - oy + 1;
        const qLand = q;
        const qRest = snapQuat(qLand);
        const impact = -nv[2];
        const hop = Math.min(0.3, Math.max(0.08, (2 * 0.3 * impact) / gravity));
        const height = Math.min(0.35, (0.3 * impact) ** 2 / (2 * gravity));
        const slide = 0.25 * hop;
        let rest: V3 = [np[0] + nv[0] * slide, np[1] + nv[1] * slide, floorTop + halfHeight(qRest, piece.size)];
        if (sceneSolid(rest, nt + hop)) rest = [np[0], np[1], rest[2]];
        segs.push({ kind: 'hop', t0: nt, dur: hop, p0: [np[0], np[1], Math.max(np[2], rest[2])], p1: rest, h: height, q0: qLand, q1: qRest });
        const restAt = nt + hop;
        segs.push({ kind: 'rest', t0: restAt, p: rest, q: qRest });
        // 垫着它的那格后来也碎了：到那一刻接着往下掉（不翻滚）
        const under = grid.indexOf(Math.floor(rest[0] + ox), Math.floor(floorTop - 0.5 + oy), Math.floor(oz - rest[1]));
        const underBreak = under >= 0 ? breakSecGrid[under]! : Infinity;
        if (Number.isFinite(underBreak) && underBreak < endSec) {
          t = Math.max(restAt, underBreak);
          p = rest;
          v = [0, 0, 0];
          q = qRest;
          spin = 0;
          flyFrom();
          continue;
        }
        restSec = restAt;
        break;
      }
      p = np;
      v = nv;
      t = nt;
      if (bounced) flyFrom();
    }
    const goneSec = Number.isFinite(restSec) ? restSec + linger : endSec;
    debris.push({ ...piece, restSec, goneSec: goneSec + shrinkSec, segs });
    return debris.length - 1;
  };

  const particles: BreakParticleSpec[] = [];
  const floorUnder = (gx: number, gy: number, gz: number, t: number) => {
    for (let y = gy - 1; y >= gy0; y--) if (solidAt(gx, y, gz, t)) return y + 1 - oy;
    return gy0 - oy;
  };
  events.forEach((ev, e) => {
    const pe = perEvent[e]!;
    if (!pe.cells.length) return;
    const seed = ev.seed ?? 9173 + e * 101;
    const rand = mulberry32(seed * 31 + 17);
    const d = defaults[ev.kind];
    const push = ev.push ?? d.push, spread = ev.spread ?? d.spread, lift = ev.lift ?? d.lift;
    const linger = ev.linger ?? 2.5;
    // 整块碎块：会成块的格里按种子抽 maxDebris 块
    const chunkyCells = pe.cells.filter((ci) => {
      const v = voxelOf(hits[ci]!.index);
      return v > 0 && cubeInfo(v).chunky;
    });
    for (let i = chunkyCells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [chunkyCells[i], chunkyCells[j]] = [chunkyCells[j]!, chunkyCells[i]!];
    }
    const chosen = chunkyCells.slice(0, ev.maxDebris ?? 80).sort((a, b) => a - b);
    const kick = (h: Hit, scale: number, r2: () => number): V3 => {
      const q = cellCenter(h.gx, h.gy, h.gz);
      if (ev.kind === 'sphere') {
        // 从炸点往外，偏上（地里的格也往坑外飞），离炸点近的快
        const away: V3 = [q[0] - ev.center[0], q[1] - ev.center[1], q[2] - ev.center[2]];
        const dist = Math.hypot(away[0], away[1], away[2]);
        const dir = norm([away[0], away[1], away[2] + 1.2 * Math.max(0.5, dist)]);
        const k = push * (0.6 + 0.6 * r2()) * (1.25 - 0.5 * Math.min(1, dist / ev.radius)) * scale;
        return [dir[0] * k + (r2() - 0.5) * spread, dir[1] * k + (r2() - 0.5) * spread, dir[2] * k + lift * (0.5 + 0.7 * r2()) * scale];
      }
      // capsule、cone：沿冲击方向推 + 离开路径轴往外散
      const rad: V3 = [q[0] - h.from[0], q[1] - h.from[1], q[2] - h.from[2]];
      const along = rad[0] * h.push[0] + rad[1] * h.push[1] + rad[2] * h.push[2];
      let out: V3 = [rad[0] - h.push[0] * along, rad[1] - h.push[1] * along, rad[2] - h.push[2] * along];
      out = Math.hypot(out[0], out[1], out[2]) < 1e-3 ? randUnit(r2) : norm(out);
      const kf = push * (0.5 + 0.6 * r2()) * scale, ko = spread * (0.4 + 0.8 * r2()) * scale;
      return [h.push[0] * kf + out[0] * ko + (r2() - 0.5) * 1.5, h.push[1] * kf + out[1] * ko + (r2() - 0.5) * 1.5, h.push[2] * kf + out[2] * ko + lift * (0.3 + 0.7 * r2()) * scale];
    };
    for (const ci of chosen) {
      const h = hits[ci]!;
      const v = voxelOf(h.index);
      const info = cubeInfo(v);
      const r2 = mulberry32(seed * 1009 + ci * 17 + 3);
      const center = cellCenter(h.gx, h.gy, h.gz);
      const start: V3 = [center[0] + info.offset[0], center[1] + info.offset[1], center[2] + info.offset[2]];
      const di = simulate(
        { cell: ci, startSec: h.sec, size: info.size, tex: info.tex, tintMask: info.tinted, tint: tintOf(v, h.gx, h.gz), uvRect: [0, 0, 1], v0: kick(h, 1, r2), axis: randUnit(r2), spin: 4 + 9 * r2() },
        start,
        linger * (0.75 + 0.5 * r2()),
      );
      cells[ci]!.debris = di;
      pe.debris.push(di);
    }
    // 小碎渣：从碎了的会成块的格里随机取，边长 0.15～0.35，飞得快些、停得短
    const chipSources = chunkyCells.length ? chunkyCells : [];
    const chipCount = chipSources.length ? Math.min(240, ev.chips ?? Math.round(chosen.length * 1.5)) : 0;
    for (let k = 0; k < chipCount; k++) {
      const r2 = mulberry32(seed * 7001 + k * 13 + 1);
      const ci = chipSources[Math.floor(r2() * chipSources.length)]!;
      const h = hits[ci]!;
      const v = voxelOf(h.index);
      const info = cubeInfo(v);
      const s = 0.15 + 0.2 * r2();
      const center = cellCenter(h.gx, h.gy, h.gz);
      const start: V3 = [center[0] + (r2() - 0.5) * 0.7, center[1] + (r2() - 0.5) * 0.7, center[2] + (r2() - 0.5) * 0.7];
      const di = simulate(
        { cell: ci, startSec: h.sec, size: [s, s, s], tex: info.tex, tintMask: info.tinted, tint: tintOf(v, h.gx, h.gz), uvRect: [r2() * (1 - s), r2() * (1 - s), s], v0: kick(h, 1.35, r2), axis: randUnit(r2), spin: 8 + 14 * r2() },
        start,
        0.5 + 0.6 * r2(),
      );
      pe.chips.push(di);
    }
    // 破坏粒子：原版每格每轴 4 份（64 颗）；超了预算每轴少分（最少 2 份），再超了按种子抽预算装得下的那么多格出
    const budget = ev.maxParticles ?? 2400;
    const withTex = pe.cells.filter((ci) => voxelOf(hits[ci]!.index) > 0);
    let density = 4;
    while (density > 2 && withTex.length * density ** 3 > budget) density--;
    let emitters = withTex;
    const cap = Math.floor(budget / density ** 3);
    if (withTex.length > cap) {
      const pick = mulberry32(seed * 3301 + 7);
      emitters = withTex
        .map((ci) => ({ ci, k: pick() }))
        .sort((a, b) => a.k - b.k)
        .slice(0, cap)
        .map((o) => o.ci)
        .sort((a, b) => a - b);
    }
    for (const ci of emitters) {
      const h = hits[ci]!;
      const v = voxelOf(h.index);
      const info = cubeInfo(v);
      const tint = tintOf(v, h.gx, h.gz);
      const color: [number, number, number] = [particleShade * tint[0], particleShade * tint[1], particleShade * tint[2]];
      const pr = mulberry32(seed * 4099 + ci * 31 + 17);
      const center = cellCenter(h.gx, h.gy, h.gz);
      const floor = floorUnder(h.gx, h.gy, h.gz, h.sec + 2);
      // 粒子往冲击方向带一点（原版是静止挖掉的，这里是撞碎的）
      const carry: V3 = ev.kind === 'sphere' ? [0, 0, 0] : [h.push[0] * 0.12, h.push[1] * 0.12, h.push[2] * 0.12];
      for (let i = 0; i < density; i++)
        for (let j = 0; j < density; j++)
          for (let k = 0; k < density; k++) {
            const fx = (i + 0.5) / density, fy = (j + 0.5) / density, fz = (k + 0.5) / density;
            const [vx, vy, vz] = particleInitVel(pr, fx - 0.5, fz - 0.5, -(fy - 0.5)); // 游戏坐标（y 朝上）
            const boost = ev.kind === 'sphere' ? 1.8 : 1.3;
            particles.push({
              sec: h.sec,
              p0: [center[0] + fx - 0.5, center[1] + fy - 0.5, center[2] + fz - 0.5],
              v0: [vx * boost + carry[0], -vz * boost + carry[1], vy * boost + carry[2]],
              life: Math.floor(4 / (pr() * 0.9 + 0.1)),
              half: (0.1 * (pr() * 0.5 + 0.5) * 2) / 2,
              tex: info.particle,
              uo: pr() * 3,
              vo: pr() * 3,
              color,
              floor,
            });
          }
    }
    // 烟尘：炸点一团原版爆炸（explosion，照 HugeExplosionSeedParticle 8 刻里每刻 6 个，大小随刻缩）+ poof；撞穿、隧道沿路的碎格冒 poof
    const smoke = ev.smoke ?? 1;
    if (smoke > 0) {
      const sr = mulberry32(seed * 5003 + 11);
      if (ev.kind === 'sphere') {
        const spreadR = Math.max(1.2, ev.radius * 0.8);
        for (let k = 0; k < 8; k++)
          for (let n = 0; n < Math.round(6 * smoke); n++) {
            const at: V3 = [ev.center[0] + (sr() - sr()) * spreadR, ev.center[1] + (sr() - sr()) * spreadR, ev.center[2] + Math.abs(sr() - sr()) * spreadR * 0.8];
            const [s] = serverSendParticles('explosion', (ev.sec + k / 20) * 20, at, 1, [0, 0, 0], 0, seed * 13 + k * 7 + n);
            s!.v = [k / 8, 0, 0]; // HugeExplosionParticle 的大小 = 2 × (1 − xd × 0.5)
            pe.smoke.push(s!);
          }
        pe.smoke.push(...serverSendParticles('poof', ev.sec * 20, [ev.center[0], ev.center[1], ev.center[2] + 0.5], Math.round((16 + ev.radius * ev.radius * 4) * smoke), [ev.radius * 0.5, ev.radius * 0.5, 0.4], 0.12, seed * 17 + 3));
      } else {
        const n = Math.max(1, Math.round(Math.min(60, pe.cells.length * 0.3) * smoke));
        for (let k = 0; k < n; k++) {
          const ci = pe.cells[Math.floor(sr() * pe.cells.length)]!;
          const c = cells[ci]!;
          const h = hits[ci]!;
          const [s] = serverSendParticles('poof', c.sec * 20, c.center, 1, [0.3, 0.3, 0.3], 0.06, seed * 19 + k);
          s!.v = [s!.v![0] + h.push[0] * 0.15, s!.v![1] + h.push[1] * 0.15, s!.v![2] + h.push[2] * 0.15];
          pe.smoke.push(s!);
        }
      }
    }
  });

  // ---------- 6. 洞壁和还没碎到的格（照真实方块表补面，带时间窗） ----------
  const faces = buildStaticFaces({
    grid, origin, cells, hits, perEvent, breakSecGrid, tintOf, voxelOf, solidAt,
  });

  // ---------- 7. 藏格的几组（场景坐标的盒子，沿 x 并成长条） ----------
  const hideTimes = [...new Set(perEvent.map((pe) => pe.hideSec).filter(Number.isFinite))].sort((a, b) => a - b);
  const hideGroups = hideTimes.map((sec) => {
    const list = cells.filter((c) => perEvent[c.event]!.hideSec <= sec).map((c) => c.game);
    return { sec, boxes: mergeBoxes(list, origin) };
  });

  const chipsTotal = perEvent.reduce((s, pe) => s + pe.chips.length, 0);
  return {
    world,
    events,
    cells,
    perEvent,
    debris,
    particles,
    faces,
    hideGroups,
    breakSecOf,
    stats: { cells: cells.length, debris: debris.length - chipsTotal, chips: chipsTotal, particles: particles.length, faces: faces.faceCount, ms: performance.now() - t0ms },
  };
};

// 碎格 → BlockMesh 的 hideBlocks 盒子（场景坐标）。按方块藏看的是「面心沿法向往里退 0.01 落在哪格」（方块网格面.ts 的 innerPoint），
// 盒子比格子每边只收 0.002：这格自己的面都落在里面，邻格的面（往外 0.01）落在外面。同一行（y、z 相同）挨着的格并成一条
const mergeBoxes = (list: V3[], origin: readonly [number, number, number]) => {
  const [ox, oy, oz] = origin;
  const rows = new Map<string, number[]>();
  for (const [x, y, z] of list) {
    const k = `${y},${z}`;
    (rows.get(k) ?? rows.set(k, []).get(k)!).push(x);
  }
  const keys = [...rows.keys()].sort((a, b) => {
    const [ay, az] = a.split(',').map(Number), [by, bz] = b.split(',').map(Number);
    return ay! - by! || az! - bz!;
  });
  const boxes: number[][] = [];
  const e = 0.002;
  for (const k of keys) {
    const [y, z] = k.split(',').map(Number) as [number, number];
    const xs = rows.get(k)!.sort((a, b) => a - b);
    let start = xs[0]!, prev = xs[0]!;
    const flush = () => boxes.push([start - ox + e, oz - z - 1 + e, y - oy + e, prev - ox + 1 - e, oz - z - e, y - oy + 1 - e]);
    for (const x of xs.slice(1)) {
      if (x === prev + 1) {
        prev = x;
        continue;
      }
      flush();
      start = prev = x;
    }
    flush();
  }
  return boxes;
};

// ======================= 洞壁的面 =======================
type FaceCtx = {
  grid: BlockGrid;
  origin: readonly [number, number, number];
  cells: BrokenCell[];
  hits: Hit[];
  perEvent: BreakPlan['perEvent'];
  breakSecGrid: Float32Array;
  tintOf: (voxel: number, gx: number, gz: number) => [number, number, number];
  voxelOf: (idx: number) => number;
  solidAt: (gx: number, gy: number, gz: number, t: number) => boolean;
};
// 一个面在它所在平面上的范围（另外两根场景轴上的最小、最大，格内坐标 0～1）
const faceRect = (faces: ArrayLike<number>, f: number, axis: number): [number, number, number, number] => {
  const a = axis === 0 ? 1 : 0, b = axis === 2 ? 1 : 2;
  let a0 = 1, a1 = 0, b0 = 1, b1 = 0;
  for (let c = 0; c < 4; c++) {
    const va = faces[f + 6 + c * 3 + a]!, vb = faces[f + 6 + c * 3 + b]!;
    a0 = Math.min(a0, va);
    a1 = Math.max(a1, va);
    b0 = Math.min(b0, vb);
    b1 = Math.max(b1, vb);
  }
  return [a0, a1, b0, b1];
};
// 一格的面 f（剔面方向 d）被 d 那边的邻格挡没挡，也就是游戏剔没剔它（Block.shouldRenderFace 拿邻格朝回来那面的遮挡形状盖这一面）：
// 邻格整格不透明；或者邻格是实心层、朝回来那面（剔面方向朝回来的面）有一块盖得住这一面：楼梯背、半砖底这类整格面，还有半砖挨半砖、楼梯挨楼梯的侧面
const occludesFace = (grid: BlockGrid, faces: ArrayLike<number>, f: number, nVoxel: number, dirBack: number) => {
  const { blockProps, faceTable } = grid.table;
  if (!nVoxel) return false;
  if (blockProps.full[nVoxel]) return true;
  if (blockProps.layer[nVoxel] !== 0) return false;
  const axis = dirBack >> 1;
  const [a0, a1, b0, b1] = faceRect(faces, f, axis);
  const nf = faceTable[nVoxel]!;
  const e = 1e-4;
  for (let g = 0; g < nf.length; g += faceStride) {
    if (nf[g] !== dirBack || nf[g + 1] !== dirBack) continue;
    if (nf[g + 29]) return true;
    const [c0, c1, d0, d1] = faceRect(nf, g, axis);
    if (c0 <= a0 + e && c1 >= a1 - e && d0 <= b0 + e && d1 >= b1 - e) return true;
  }
  return false;
};

const buildStaticFaces = (ctx: FaceCtx): StaticFaces => {
  const { grid, origin, cells, hits, perEvent, breakSecGrid, tintOf, voxelOf, solidAt } = ctx;
  const [ox, oy, oz] = origin;
  const { faceTable } = grid.table;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], tex: number[] = [], tint: number[] = [], ao: number[] = [], win: number[] = [], index: number[] = [];
  const lin = (v: number) => Math.pow(Math.max(0, v), 2.2);
  // 碎的格从它那个事件开头起就在网格里藏了（hideBoxesAt），从那时起到它碎之间照原样补画
  const hideSecByIndex = new Map<number, number>();
  cells.forEach((c, i) => hideSecByIndex.set(hits[i]!.index, perEvent[c.event]!.hideSec));
  const breakOf = (idx: number) => (idx < 0 ? Infinity : breakSecGrid[idx]!);
  // 原版平滑光照的环境光遮蔽（ModelBlockRenderer.AmbientOcclusionFace）：一个角 = (面前那格 + 两条边的格 + 角上那格) / 4，整格碰撞箱的算 0.2、别的 1；两条边都挡着时角上算挡着
  const shade = (gx: number, gy: number, gz: number, t: number) => (solidAt(gx, gy, gz, t) ? 0.2 : 1);
  const emitFace = (gx: number, gy: number, gz: number, voxel: number, f: number, from: number, until: number) => {
    if (!(Math.fround(until) > Math.fround(from))) return; // 时间窗存成 32 位浮点，窗在那里空了的面不画
    const faces = faceTable[voxel]!;
    const dir = faces[f]!;
    const base = pos.length / 3;
    const cx = gx - ox, cy = oz - 1 - gz, cz = gy - oy; // 这格在场景里的最小角
    const [tx, ty, tz] = tintOf(voxel, gx, gz);
    const tinted = faces[f + 4] ? 1 : 0;
    const overlay = faces[f + 3]! >= 0 ? faces[f + 3]! : -1;
    const n: V3 = dir < 6 ? sceneDirVec[dir]! : [faces[f + 26]!, faces[f + 27]!, faces[f + 28]!];
    // 面前那格（游戏坐标）
    const front = dir < 6 ? sceneDirGame[dir]! : [0, 0, 0];
    const fx = gx + front[0]!, fy = gy + front[1]!, fz = gz + front[2]!;
    const center = dir < 6 ? shade(fx, fy, fz, from) : 1;
    // 数据里从外面看是顺时针，three 的正面要逆时针：角倒过来（同 网格.ts）
    for (let corner = 0; corner < 4; corner++) {
      const src = 3 - corner;
      const lx = faces[f + 6 + src * 3]!, ly = faces[f + 7 + src * 3]!, lz = faces[f + 8 + src * 3]!;
      pos.push(cx + lx, cy + ly, cz + lz);
      nor.push(n[0], n[1], n[2]);
      uv.push(faces[f + 18 + src * 2]!, faces[f + 19 + src * 2]!);
      tex.push(faces[f + 2]!, overlay, tinted);
      tint.push(lin(tx), lin(ty), lin(tz));
      win.push(from, until);
      let a = 1;
      if (dir < 6 && grid.table.blockProps['光'][voxel]) {
        // 两条切向：场景轴里不是法线的那两根，按角在格里的位置朝哪边
        const axis = dir >> 1;
        const tang = [0, 1, 2].filter((k) => k !== axis);
        const offs = tang.map((k) => {
          const local = [lx, ly, lz][k]!;
          const s = local < 0.5 ? -1 : 1;
          // 场景轴 → 游戏格偏移
          return k === 0 ? [s, 0, 0] : k === 1 ? [0, 0, -s] : [0, s, 0];
        });
        const e1 = shade(fx + offs[0]![0]!, fy + offs[0]![1]!, fz + offs[0]![2]!, from);
        const e2 = shade(fx + offs[1]![0]!, fy + offs[1]![1]!, fz + offs[1]![2]!, from);
        const k = e1 < 1 && e2 < 1 ? 0.2 : shade(fx + offs[0]![0]! + offs[1]![0]!, fy + offs[0]![1]! + offs[1]![1]!, fz + offs[0]![2]! + offs[1]![2]!, from);
        a = (center + e1 + e2 + k) / 4;
      }
      ao.push(lin(a));
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // 要看的格：碎的格（还没碎到时照原样画）和它们的邻格（洞壁）
  const seen = new Set<number>();
  const visit = (gx: number, gy: number, gz: number) => {
    const idx = grid.indexOf(gx, gy, gz);
    if (idx < 0 || seen.has(idx)) return;
    seen.add(idx);
    const voxel = voxelOf(idx);
    if (!voxel) return;
    const faces = faceTable[voxel]!;
    const myBreak = breakOf(idx);
    const broken = Number.isFinite(myBreak);
    const myHide = broken ? hideSecByIndex.get(idx)! : Infinity;
    for (let f = 0; f < faces.length; f += faceStride) {
      const cull = faces[f + 1]!;
      if (cull >= 6) {
        // 不剔的面：没碎的格网格里本来就有；碎的格从藏起来到碎之间照原样画
        if (broken) emitFace(gx, gy, gz, voxel, f, myHide, myBreak);
        continue;
      }
      const off = sceneDirGame[cull]!;
      const nx = gx + off[0], ny = gy + off[1], nz = gz + off[2];
      const nIdx = grid.indexOf(nx, ny, nz);
      const nVoxel = nIdx < 0 ? 0 : voxelOf(nIdx);
      const nOccludes = nIdx < 0 || occludesFace(grid, faces, f, nVoxel, cull ^ 1);
      const nOpen = breakOf(nIdx); // 邻格碎掉的时刻（没碎是 Infinity）
      if (broken) {
        // 还没碎到的格：挨着挡它的邻格这面要等邻格碎了才露出来。邻格是更早的事件碎的（前一个坑的坑壁、这一格后来又被别的事件碎掉），
        // 从邻格碎到这格藏起来之间网格照原样画这格、这面是剔掉的，也得补：从邻格碎的那一刻起一直画到这格碎
        emitFace(gx, gy, gz, voxel, f, nOccludes ? nOpen : myHide, myBreak);
      } else if (nOccludes && Number.isFinite(nOpen)) {
        // 洞壁：游戏剔掉了（邻格挡着），邻格碎了以后露出来，一直画
        emitFace(gx, gy, gz, voxel, f, nOpen, farTime);
      }
    }
  };
  for (const c of cells) {
    const [gx, gy, gz] = c.game;
    visit(gx, gy, gz);
    for (const off of sceneDirGame) visit(gx + off[0], gy + off[1], gz + off[2]);
  }
  return {
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    uv: Float32Array.from(uv),
    tex: Float32Array.from(tex),
    tint: Float32Array.from(tint),
    ao: Float32Array.from(ao),
    win: Float32Array.from(win),
    index: Uint32Array.from(index),
    faceCount: index.length / 6,
  };
};

// ======================= 逐帧取样 =======================
const noBoxes: number[][] = [];
/** 到 sec 为止网格要藏的格（场景坐标的盒子，给 BlockMesh 的 hideBlocks）：只在事件开始的时刻变，同一组返回同一个数组对象（网格不重建） */
export const hideBoxesAt = (plan: BreakPlan, sec: number): number[][] => {
  let out = noBoxes;
  for (const g of plan.hideGroups) if (g.sec <= sec) out = g.boxes;
  return out;
};

/** 到 sec 为止已经碎掉的格 */
export const brokenCellsAt = (plan: BreakPlan, sec: number): BrokenCell[] => plan.cells.filter((c) => c.sec <= sec);

/** 游戏坐标那一格到 sec 时碎没碎（画布拿它藏碎掉的箱子） */
export const cellBrokenAt = (plan: BreakPlan, [gx, gy, gz]: readonly number[], sec: number) => {
  const idx = plan.world.grid.indexOf(gx!, gy!, gz!);
  const s = idx < 0 ? undefined : plan.breakSecOf.get(idx);
  return s !== undefined && s <= sec;
};

/** 一块碎块在 sec 的位置、朝向（四元数 x y z w）、缩放；还没碎或已经缩没了返回 null */
export const debrisPoseAt = (piece: DebrisPiece, sec: number): { p: V3; q: Quat; scale: number } | null => {
  if (sec < piece.startSec || sec >= piece.goneSec) return null;
  let seg = piece.segs[0]!;
  for (const s of piece.segs) if (s.t0 <= sec) seg = s;
  let p: V3, q: Quat;
  if (seg.kind === 'fly') {
    const t = sec - seg.t0;
    p = [seg.p0[0] + seg.v0[0] * t, seg.p0[1] + seg.v0[1] * t, seg.p0[2] + seg.v0[2] * t - 0.5 * seg.g * t * t];
    q = seg.spin ? qMul(qAxisAngle(seg.axis, seg.spin * t), seg.q0) : seg.q0;
  } else if (seg.kind === 'hop') {
    const s = Math.min(1, (sec - seg.t0) / seg.dur);
    const e = 1 - (1 - s) * (1 - s);
    p = [seg.p0[0] + (seg.p1[0] - seg.p0[0]) * e, seg.p0[1] + (seg.p1[1] - seg.p0[1]) * e, seg.p0[2] + (seg.p1[2] - seg.p0[2]) * s + seg.h * 4 * s * (1 - s)];
    q = qSlerp(seg.q0, seg.q1, s * s * (3 - 2 * s));
  } else {
    p = seg.p;
    q = seg.q;
  }
  const shrinkFrom = piece.goneSec - shrinkSec;
  const k = sec <= shrinkFrom ? 1 : Math.max(0, 1 - (sec - shrinkFrom) / shrinkSec);
  return { p, q, scale: k * k * (3 - 2 * k) };
};

// 原版粒子（Particle.tick：先 v.y −= 0.04 × 重力，再挪，再 ×摩擦）走 n 刻的位置，闭式：p_n = p0 + v0 (1 − fⁿ)/(1 − f) − a (n − f (1 − fⁿ)/(1 − f)) / (1 − f)
const particleAt = (p0: V3, v0: V3, n: number, out: number[]) => {
  const f = 0.98, a = 0.04;
  const fn = Math.pow(f, n);
  const geo = (1 - fn) / (1 - f);
  out[0] = p0[0] + v0[0] * geo;
  out[1] = p0[1] + v0[1] * geo;
  out[2] = p0[2] + v0[2] * geo - (a * (n - f * geo)) / (1 - f);
};
/** 破坏粒子在 sec 那一刻的样子：位置（场景）、半边长、贴图号和取的那一小块、颜色；画的时候照游戏在上一刻和这一刻之间插值 */
export type BreakParticleState = { p: V3; half: number; tex: number; uo: number; vo: number; color: [number, number, number] };
export const breakParticlesAt = (plan: BreakPlan, sec: number): BreakParticleState[] => {
  const out: BreakParticleState[] = [];
  const a = [0, 0, 0], b = [0, 0, 0];
  for (const ps of plan.particles) {
    const tau = (sec - ps.sec) * 20;
    if (tau < 0 || tau >= ps.life + 1) continue;
    const k = Math.floor(tau), frac = tau - k;
    particleAt(ps.p0, ps.v0, Math.max(0, k - 1), a);
    particleAt(ps.p0, ps.v0, k, b);
    out.push({
      p: [a[0]! + (b[0]! - a[0]!) * frac, a[1]! + (b[1]! - a[1]!) * frac, Math.max(ps.floor + ps.half * 0.5, a[2]! + (b[2]! - a[2]!) * frac)],
      half: ps.half,
      tex: ps.tex,
      uo: ps.uo,
      vo: ps.vo,
      color: ps.color,
    });
  }
  return out;
};
