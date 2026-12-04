// 方块崩碎的计划（纯模块，不引 react、three）：撞穿墙、炸坑、音爆隧道时哪些格碎、几时碎、碎块怎么飞怎么落、洞壁补哪几面。画在 方块崩碎.tsx（`BlockBreaks`），古城4x 画布的 `breaks` 接它。
// 用户 12-01 重做古城打斗：「强者不绕方块，直接撞碎方块」「迫击炮要把方块擦掉、要有方块飞溅」。
// 场景只有网格（方块网格.tsx，游戏画出来的面），方块从方块格（engine/voxel/方块格.ts）查。碎格在网格里按方块藏（`hideBoxesAt` → BlockMesh 的 hideBlocks）；洞旁还在的格朝洞那面
// 游戏剔掉了，照真实方块表补上（`faces`，洞壁）。藏格一变网格就要在工人里重排面、重传显存，所以一个事件的格在它头一格碎时一起藏，还没轮到的格照原样画在原位
// （`faces` 里带时间窗的面），到它碎的那一刻换成碎块或粒子。
// 坐标：输入输出都是场景坐标（Z 朝上、北 = +Y，1 = 一格），原点 = 网格的 origin（古城4x 是游戏 (−720, −50, 240)）；方块格按游戏坐标查。
// 时间：秒，和给 `BlockBreaks` 的 sec 同一个钟。确定性：随机全用 mulberry32，按事件的 seed 和格子算；`planBreaks` 按 world、events 对象缓存。
// 碎块重力 32 格/秒²（玩家），撞墙反弹、落地弹几下再摆正、停 linger 秒后缩没；破坏粒子照原版 TerrainParticle（方块破坏粒子.tsx 文件头），按 maxParticles 封顶减密度。
// 量级（用户 12-02：「我们差的不是有没有，是量级」，标尺是《设身处地10》0:48 炸开那一下的几百上千块）：一格不是整块飞，按离冲击点多近碎成整块、几块半块、一把小碎渣，
// 碎块带这一格真实贴图的一小块；重的碎块落地砸得快就再碎成几块小渣（shatter）、扬一小股尘；尘是 烟尘计划.ts 的烟尘团（受灯），原版 poof 默认不出了（smoke）。
// 飞溅（spray）不碎格，只从方块表面崩出碎渣：踩地、落地、砸地的一圈、墙面挨了一下。吸（suck）也不碎格：地上的碎块被吸起来、成串地打着旋卷进一点（音爆蓄力，原片 0:47.2 的一串方块）。
// 碎法大小混着（少量整块、半块、四分之一块、大量小碎渣），球形往上一个锥面飞开；trails 让一部分碎渣飞起来以后拖一阵发光亮线（原片 0:48.6～49.4 的金色亮线；长的贴着弯路画，吸进胸口的串、音爆的沟也用）。
import type { V3 } from '../../engine/core/坐标.ts';
import { mulberry32 } from '../../engine/core/数学.ts';
import type { BlockGrid } from '../../engine/voxel/方块格.ts';
import { faceStride } from '../../engine/voxel/真实方块表.ts';
import { serverSendParticles, type ParticleSpawn } from './原版粒子状态.ts';
import { particleInitVel } from './粒子物理.ts';
import { dustColors, dustJet, dustWalls, planeAxes, type Puff, type Rgb } from './烟尘计划.ts';
import { Glow } from './光片项.ts';
import type {
  BreakEvent,
  BreakScaleMode,
  BreakTrailOptions,
  CapsuleBreak,
  ConeBreak,
  MountainBreakPreset,
  PathPoint,
  RimTiltOptions,
  SphereBreak,
  SprayBreak,
  SuckBreak,
} from './方块崩碎预设.ts';

export {
  MOUNTAIN_BREAK_PRESETS,
  mountainPresetCommon,
  mountainSonicTrench,
  mountainSphereBreak,
  mountainWallBreach,
  type BreakEvent,
  type BreakEventCommon,
  type BreakScaleMode,
  type BreakTrailOptions,
  type CapsuleBreak,
  type ConeBreak,
  type MountainBreakPreset,
  type PathPoint,
  type RimTiltOptions,
  type SphereBreak,
  type SprayBreak,
  type SuckBreak,
} from './方块崩碎预设.ts';

/** 场景：方块格、场景原点（游戏坐标）、群系（染色用）、重力（格/秒²）。
 *  collide：格里没有的实心（游戏坐标那一格、那一刻）：碎块撞墙、落地、破坏粒子找地面都算它，碎只碎格里的。
 *  只拿几格单算一份计划时给（炸开的羊毛不在地形里：格是那几格加一圈空气，不给的话碎块穿过那圈空气、落到格外，陷进真地面一格）；不给时格外当实心。
 *  protected：硬保护区（返回 true 的游戏格永不碎、永不被连带碎、永不被坑沿翘起，古城尖啸体/感测体/剧情箱子用）。
 *  minGameY：最低可碎游戏 Y 层（不给不限），爆山级巨坑防止挖穿底板露虚空 */
export type BreakWorld = {
  grid: BlockGrid;
  origin: readonly [number, number, number];
  biome?: string;
  gravity?: number;
  collide?: (gx: number, gy: number, gz: number, sec: number) => boolean;
  protected?: (gx: number, gy: number, gz: number) => boolean;
  minGameY?: number;
};

// 各形状的默认量级：球（爆炸）推得最快、碎得最细；胶囊（人、怪撞穿）往前推；锥（音爆）往前推、往两边翻
const defaults = {
  sphere: { push: 22, spread: 6, lift: 8, jitter: 0.6, maxDebris: 900, chipsPer: 3, maxChips: 3200, maxParticles: 3600, shatter: 11 },
  capsule: { push: 13, spread: 6, lift: 3, jitter: 0.5, maxDebris: 300, chipsPer: 1.4, maxChips: 1000, maxParticles: 2400, shatter: 12 },
  cone: { push: 18, spread: 10, lift: 5, jitter: 0.4, maxDebris: 500, chipsPer: 1.4, maxChips: 1600, maxParticles: 3000, shatter: 12 },
  spray: { push: 6, spread: 2, lift: 3, jitter: 0, maxDebris: 0, chipsPer: 0, maxChips: 600, maxParticles: 600, shatter: 0 },
  suck: { push: 0, spread: 0, lift: 0, jitter: 0, maxDebris: 0, chipsPer: 0, maxChips: 400, maxParticles: 0, shatter: 0 },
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
  | { kind: 'rest'; t0: number; p: V3; q: Quat }
  // 吸：从 p0 打着旋卷进 to（t0 到 t1，越来越快），离地时先往上抬 lift 格
  | { kind: 'spiral'; t0: number; t1: number; p0: V3; to: V3; swirl: number; lift: number; axis: V3; spin: number };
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
  /** 缩没用几秒（落地再碎的那块 0：碎的那一刻直接换成小渣） */
  shrink: number;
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
/** 坑沿被震歪压斜的永久留痕方块（从原位抬起/压斜后卡在坑沿，跨段常驻） */
export type RimTiltCell = { game: V3; center: V3; sec: number; event: number; debris: number };
export type BreakPlan = {
  world: BreakWorld;
  events: readonly BreakEvent[];
  cells: BrokenCell[];
  /** 坑沿被压斜翘起的方块（网格里原位藏掉、洞壁补齐、InstancedMesh 永久画斜块；不启用 rimTilt 时可为空数组或省略） */
  tiltedCells?: RimTiltCell[];
  /** 每个事件：它的格（cells 下标，按碎的时刻排）、头一格碎的时刻（网格在这一刻藏这些格）、大碎块、小碎渣（含落地再碎的）、原版烟、烟尘团 */
  perEvent: { cells: number[]; hideSec: number; debris: number[]; chips: number[]; smoke: ParticleSpawn[]; dust: Puff[] }[];
  debris: DebrisPiece[];
  /** 全部事件的烟尘团（给 烟尘团.tsx 的 DustPuffs 一次画完） */
  dust: Puff[];
  particles: BreakParticleSpec[];
  faces: StaticFaces;
  /** 藏格的几组（按时刻排，后一组含前一组）：时刻、盒子（场景坐标，给 BlockMesh 的 hideBlocks） */
  hideGroups: { sec: number; boxes: number[][] }[];
  /** 方块格下标 → 碎的时刻（没碎的不在里面） */
  breakSecOf: Map<number, number>;
  /** 拖发光亮线的碎渣/大碎块（breakTrailGlows 画） */
  trails: BreakTrail[];
  stats: { cells: number; tilted?: number; debris: number; chips: number; particles: number; faces: number; dust: number; ms: number };
};

/** 一颗拖亮线的碎渣：debris 下标、开始拖的时刻、拖几秒、颜色（sRGB）、宽（格）、线长（秒，0 = 默认 0.05～0.08）、褪法指数 */
export type BreakTrail = { piece: number; sec: number; dur: number; color: Rgb; width: number; len: number; fall: number };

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
  const isProtected = world.protected;
  const minGameY = world.minGameY ?? -Infinity;
  // 方块格最外一层不碎（邻居在格外，洞壁补不了）；硬保护区与底板下限同样不碎
  const inner = (gx: number, gy: number, gz: number) =>
    gx > gx0 && gy > gy0 && gz > gz0 && gx < gx0 + gw - 1 && gy < gy0 + gh - 1 && gz < gz0 + gl - 1 && gy >= minGameY && !(isProtected && isProtected(gx, gy, gz));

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
    if (ev.kind === 'spray' || ev.kind === 'suck') return; // 飞溅、吸不碎格
    const ragged = ev.ragged ?? 0;
    if (ev.kind === 'sphere') {
      const jit = ev.jitter ?? defaults.sphere.jitter;
      const spreadSpeed = ev.spreadSpeed ?? 60;
      const vScale = Math.max(0.2, ev.verticalScale ?? 1);
      // 低频起伏：几个随机方向上的余弦叠起来（方向的函数，−1～1）
      const rand = mulberry32(seed * 7 + 1);
      const lobes = Array.from({ length: 4 }, () => ({ d: randUnit(rand), k: 1.5 + rand() * 2, ph: rand() * Math.PI * 2 }));
      const r = ev.radius, c = ev.center, reach = r + jit + ragged + 1;
      const reachZ = r * vScale + jit + ragged + 1;
      scanBox([c[0] - reach, c[1] - reach, c[2] - reachZ], [c[0] + reach, c[1] + reach, c[2] + reachZ], (gx, gy, gz, q) => {
        const d: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        const dist = vScale === 1 ? Math.hypot(d[0], d[1], d[2]) : Math.hypot(d[0], d[1], d[2] / vScale);
        const dir = norm(d);
        let low = 0;
        for (const l of lobes) low += Math.cos(l.k * (dir[0] * l.d[0] + dir[1] * l.d[1] + dir[2] * l.d[2]) + l.ph) / lobes.length;
        const n1 = cellNoise(gx, gy, gz, seed);
        const ragOff = ragged > 0 ? ragged * (0.55 * low * 1.4 + 0.45 * cellNoise(gx >> 1, gy, gz >> 1, seed + 53)) : 0;
        if (dist > r + jit * (0.6 * low * 1.6 + 0.4 * n1) + ragOff) return;
        const rawDist = Math.hypot(d[0], d[1], d[2]);
        consider({ index: grid.indexOf(gx, gy, gz), gx, gy, gz, sec: ev.sec + rawDist / spreadSpeed, push: dir, from: c }, e);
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
      const reach = Math.max(a.hw, a.hh, b.hw, b.hh) + jit + ragged + 1;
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
        // 椭圆截面：m < 1 在里面；边缘按格抖 jit 格（沿这一格的方向量：截面在这个方向上的半径 = |d| / m）；ragged 叠加阶梯锯齿咬合缺口
        const m = Math.sqrt((ds / hw) ** 2 + (du / hh) ** 2 + (df / hw) ** 2);
        const dist = Math.hypot(ds, du, df);
        const ragOff = ragged > 0 ? ragged * (0.65 * cellNoise(gx >> 1, gy >> 1, gz >> 1, seed + 71) + 0.35 * cellNoise(gx, gy, gz, seed + 131)) : 0;
        if (m > 1e-9 && dist > dist / m + jit * cellNoise(gx, gy, gz, seed) + ragOff) return;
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
  const perEvent: BreakPlan['perEvent'] = events.map(() => ({ cells: [], hideSec: Infinity, debris: [], chips: [], smoke: [], dust: [] }));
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
  const { collide } = world;
  const solidAt = (gx: number, gy: number, gz: number, t: number) => {
    const idx = grid.indexOf(gx, gy, gz);
    if (idx < 0) return collide ? collide(gx, gy, gz, t) : true; // 没给 collide：方块格外面当实心（碎块到边上弹回来）
    if (grid.paletteSolid[grid.cells[idx]!] === 1 && !brokenBy(idx, t)) return true;
    return collide ? collide(gx, gy, gz, t) : false;
  };
  const sceneSolid = (s: V3, t: number) => solidAt(Math.floor(s[0] + ox), Math.floor(s[2] + oy), Math.floor(oz - s[1]), t);

  // ---------- 4. 方块的面、贴图（真实方块表） ----------
  const voxelOf = (idx: number) => grid.paletteVoxel[grid.cells[idx]!]!;
  const tintOf = (voxel: number, gx: number, gz: number): [number, number, number] => {
    const c = blockProps.tint[voxel] ? blockTint(voxel, biome, gx, gz) : 0xffffff;
    return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  };
  // 六面各取一张贴图（碎块是个方盒）：有朝这面的面用它，没有的用侧面、再没有用随便一张；粒子取侧面
  const cubeTex = new Map<number, { tex: number[]; tinted: number; particle: number; size: V3; offset: V3; chunky: boolean; full: boolean }>();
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
    info = { tex, tinted, particle: side >= 0 ? side : byDir[4]! >= 0 ? byDir[4]! : any, size, offset, chunky: any >= 0 && chunky, full: !!solid };
    cubeTex.set(voxel, info);
    return info;
  };

  // ---------- 5. 碎块、碎渣的运动 ----------
  const debris: DebrisPiece[] = [];
  // 落地再碎：那一刻、位置、速度、大小、它的贴图（小渣在它那一小块里再取更小的一块）
  type Shatter = { sec: number; p: V3; v: V3; size: number; piece: Omit<DebrisPiece, 'restSec' | 'goneSec' | 'segs' | 'shrink'>; ptex: number; event: number; seed: number };
  const shatters: Shatter[] = [];
  type SimOpts = { linger: number; shatterSpeed: number; event: number; seed: number; ptex: number };
  const simulate = (piece: Omit<DebrisPiece, 'restSec' | 'goneSec' | 'segs' | 'shrink'>, start: V3, o: SimOpts) => {
    const segs: Segment[] = [];
    const big = Math.max(piece.size[0], piece.size[1], piece.size[2]);
    const r = 0.42 * big;
    const rb = mulberry32(o.seed * 2971 + 5);
    let p: V3 = [...start];
    let v: V3 = [...piece.v0];
    let t = piece.startSec;
    let q: Quat = qIdentity;
    let spin = piece.spin;
    let segStart = t;
    let segQ = q;
    let bounces = 0;
    const flyFrom = () => {
      segs.push({ kind: 'fly', t0: t, p0: [...p], v0: [...v], g: gravity, q0: q, axis: piece.axis, spin });
      segStart = t;
      segQ = q;
    };
    flyFrom();
    let restSec = Infinity;
    let shatteredAt = NaN;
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
        const impact = -nv[2];
        // 砸得快的大块再碎：这一刻整块换成几块小渣（不缩），后面统一出
        if (o.shatterSpeed > 0 && big >= 0.33 && Math.hypot(nv[0], nv[1], nv[2]) > o.shatterSpeed) {
          shatters.push({ sec: nt, p: [np[0], np[1], floorTop + 0.5 * r], v: nv, size: big, piece, ptex: o.ptex, event: o.event, seed: o.seed });
          shatteredAt = nt;
          break;
        }
        // 弹：竖直速度够大就弹起来接着翻（最多 3 下），每下竖直剩 0.26～0.42、水平剩 0.6
        if (impact > 3.2 && bounces < 3) {
          bounces++;
          nv[2] = impact * (0.26 + 0.16 * rb());
          nv[0] *= 0.6;
          nv[1] *= 0.6;
          spin *= 0.55 + 0.2 * rb();
          np[2] = Math.max(np[2], floorTop + r);
          p = np;
          v = nv;
          t = nt;
          flyFrom();
          continue;
        }
        const qLand = q;
        const qRest = snapQuat(qLand);
        const hop = Math.min(0.3, Math.max(0.08, (2 * 0.3 * impact) / gravity));
        const height = Math.min(0.35, (0.3 * impact) ** 2 / (2 * gravity));
        const slide = 0.25 * hop;
        let rest: V3 = [np[0] + nv[0] * slide, np[1] + nv[1] * slide, floorTop + halfHeight(qRest, piece.size)];
        if (sceneSolid(rest, nt + hop)) rest = [np[0], np[1], rest[2]];
        segs.push({ kind: 'hop', t0: nt, dur: hop, p0: [np[0], np[1], Math.max(np[2], rest[2])], p1: rest, h: height, q0: qLand, q1: qRest });
        const restAt = nt + hop;
        segs.push({ kind: 'rest', t0: restAt, p: rest, q: qRest });
        // 垫着它的那格后来也碎了（那时它还没缩没）：到那一刻接着往下掉（不翻滚）
        const under = grid.indexOf(Math.floor(rest[0] + ox), Math.floor(floorTop - 0.5 + oy), Math.floor(oz - rest[1]));
        const underBreak = under >= 0 ? breakSecGrid[under]! : Infinity;
        if (Number.isFinite(underBreak) && underBreak < Math.min(endSec, restAt + o.linger)) {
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
    const shattered = Number.isFinite(shatteredAt);
    const goneSec = shattered ? shatteredAt : (Number.isFinite(restSec) ? restSec + o.linger : endSec) + shrinkSec;
    debris.push({ ...piece, restSec, goneSec, shrink: shattered ? 0 : shrinkSec, segs });
    return debris.length - 1;
  };

  const particles: BreakParticleSpec[] = [];
  const trails: BreakTrail[] = [];
  // 给了 collide 地面可以在格底下（几格单算的计划，格只比那几格大一圈）
  const floorBottom = collide ? gy0 - 16 : gy0;
  const floorUnder = (gx: number, gy: number, gz: number, t: number) => {
    for (let y = gy - 1; y >= floorBottom; y--) if (solidAt(gx, y, gz, t)) return y + 1 - oy;
    return floorBottom - oy;
  };
  const sceneFloorUnder = (s: V3, t: number) => floorUnder(Math.floor(s[0] + ox), Math.floor(s[2] + oy) + 1, Math.floor(oz - s[1]), t);
  const pushParticle = (sec: number, p0: V3, v0: V3, tex: number, color: [number, number, number], floor: number, pr: () => number) =>
    particles.push({ sec, p0, v0, life: Math.floor(4 / (pr() * 0.9 + 0.1)), half: (0.1 * (pr() * 0.5 + 0.5) * 2) / 2, tex, uo: pr() * 3, vo: pr() * 3, color, floor });
  const shadeOf = (tint: [number, number, number]): [number, number, number] => [particleShade * tint[0], particleShade * tint[1], particleShade * tint[2]];
  // 一格（整格不透明的方块）碎成几块（少量整块、半块、四分之一块、大量小碎渣）：near 0～1 越靠近冲击点碎得越细；
  // 离得远的偶尔整块掀起来，再是对半的两块、四块四分之一，其余碎成 3～5 块小的（0.24～0.42）；剩下的料当小碎渣（chips）飞
  type Frag = { size: V3; off: V3; uv: [number, number, number] };
  const fragmentsOf = (near: number, r2: () => number): Frag[] => {
    const x = r2();
    const pWhole = 0.04 + 0.16 * (1 - near) ** 2;
    if (x < pWhole) {
      const s = 0.86 + 0.14 * r2();
      return [{ size: [s, s, s], off: [0, 0, 0], uv: [0, 0, 1] }];
    }
    if (x < pWhole + 0.2 * (1 - 0.5 * near)) {
      const ax = Math.floor(r2() * 3);
      return [-1, 1].map((side) => {
        const size: V3 = [0.9, 0.9, 0.9];
        size[ax] = 0.44;
        const off: V3 = [0, 0, 0];
        off[ax] = side * 0.25;
        return { size, off, uv: [r2() * 0.3, r2() * 0.3, 0.7] };
      });
    }
    if (x < pWhole + 0.5) {
      return Array.from({ length: 4 }, () => {
        const s = 0.42 + 0.1 * r2();
        const size: V3 = [s * (0.9 + 0.2 * r2()), s * (0.9 + 0.2 * r2()), s * (0.9 + 0.2 * r2())];
        const off: V3 = [0, 1, 2].map((k) => (r2() < 0.5 ? -1 : 1) * 0.5 * (1 - size[k]!)) as V3;
        return { size, off, uv: [r2() * (1 - s), r2() * (1 - s), s] };
      });
    }
    const n = 3 + Math.floor(r2() * 3);
    return Array.from({ length: n }, () => {
      const s = 0.24 + 0.18 * r2();
      const size: V3 = [s * (0.85 + 0.3 * r2()), s * (0.85 + 0.3 * r2()), s * (0.85 + 0.3 * r2())];
      const off: V3 = [0, 1, 2].map((k) => (r2() - 0.5) * (1 - size[k]!)) as V3;
      return { size, off, uv: [r2() * (1 - s), r2() * (1 - s), s] };
    });
  };
  // 爆山级碎法（scaleMode === 'mountain'，对标《设身处地10》10:04 & 11:26.5）：
  // 提高整块与成片连体飞石比例（少量 1.15～1.5 格连体大块 + 大量饱满整块/厚重半块），远景和近景都读得出“爆山/拆墙”的体量感
  const mountainFragmentsOf = (near: number, r2: () => number): Frag[] => {
    const x = r2();
    const pCluster = 0.08 + 0.08 * (1 - near);
    if (x < pCluster) {
      const ax = Math.floor(r2() * 3);
      const size: V3 = [0.92 + 0.16 * r2(), 0.92 + 0.16 * r2(), 0.88 + 0.16 * r2()];
      size[ax] = 1.28 + 0.28 * r2();
      return [{ size, off: [0, 0, 0], uv: [0, 0, 1] }];
    }
    const pWhole = pCluster + 0.24 + 0.2 * (1 - near) ** 1.5;
    if (x < pWhole) {
      const s = 0.9 + 0.14 * r2();
      return [{ size: [s, s, s], off: [0, 0, 0], uv: [0, 0, 1] }];
    }
    if (x < pWhole + 0.32) {
      const ax = Math.floor(r2() * 3);
      return [-1, 1].map((side) => {
        const size: V3 = [0.92, 0.92, 0.92];
        size[ax] = 0.48;
        const off: V3 = [0, 0, 0];
        off[ax] = side * 0.24;
        return { size, off, uv: [r2() * 0.28, r2() * 0.28, 0.72] };
      });
    }
    const n = 3 + Math.floor(r2() * 2);
    return Array.from({ length: n }, () => {
      const s = 0.34 + 0.22 * r2();
      const size: V3 = [s * (0.9 + 0.2 * r2()), s * (0.9 + 0.2 * r2()), s * (0.9 + 0.2 * r2())];
      const off: V3 = [0, 1, 2].map((k) => (r2() - 0.5) * Math.max(0.05, 1 - size[k]!)) as V3;
      return { size, off, uv: [r2() * (1 - Math.min(0.9, s)), r2() * (1 - Math.min(0.9, s)), Math.min(0.95, s)] };
    });
  };
  // 飞溅取贴图：表面上的点往里走，第一格会成块的实心格
  const surfaceVoxel = (p: V3, n: V3, t: number) => {
    for (let d = 0.25; d <= 2.3; d += 0.5) {
      const s: V3 = [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d];
      const gx = Math.floor(s[0] + ox), gy = Math.floor(s[2] + oy), gz = Math.floor(oz - s[1]);
      if (!solidAt(gx, gy, gz, t)) continue;
      const idx = grid.indexOf(gx, gy, gz);
      const v = idx >= 0 ? voxelOf(idx) : 0;
      if (v > 0 && cubeInfo(v).chunky) return { v, gx, gz };
    }
    return null;
  };
  // 拖亮线的碎渣/大碎块：默认从碎渣里均匀挑 trails.count 颗；includeDebris 为 true 时兼挑高速大碎块（用户 12-04 拍板第 6 条：重击大碎块留金色亮线）
  const addTrails = (ev: BreakEvent, chips: readonly number[], seed: number, bigDebris: readonly number[] = []) => {
    if (!ev.trails) return;
    const tr = mulberry32(seed * 5303 + 11);
    const pushFrom = (pool: readonly number[], quota: number, widthMul = 1) => {
      if (!pool.length || quota <= 0) return;
      const n = Math.min(quota, pool.length);
      const step = pool.length / n;
      for (let i = 0; i < n; i++) {
        const di = pool[Math.floor(i * step)]!;
        trails.push({
          piece: di,
          sec: debris[di]!.startSec,
          dur: (ev.trails!.dur ?? 0.3) * (0.6 + 0.7 * tr()),
          color: ev.trails!.color ?? [1, 0.8, 0.36],
          width: (ev.trails!.width ?? 0.05) * widthMul * (0.7 + 0.6 * tr()),
          len: ev.trails!.len ?? 0,
          fall: ev.trails!.fall ?? 1.3,
        });
      }
    };
    if (ev.trails.includeDebris && bigDebris.length) {
      const bigCount = Math.min(bigDebris.length, Math.max(1, Math.round(ev.trails.count * 0.45)));
      pushFrom(bigDebris, bigCount, 1.35);
      pushFrom(chips, Math.max(0, ev.trails.count - bigCount), 1);
      return;
    }
    pushFrom(chips, ev.trails.count, 1);
  };
  const eventParticles = new Map<number, number>();
  events.forEach((ev, e) => {
    const before = particles.length;
    eventPass(ev, e);
    eventParticles.set(e, particles.length - before);
  });
  function eventPass(ev: BreakEvent, e: number) {
    const pe = perEvent[e]!;
    const seed = ev.seed ?? 9173 + e * 101;
    const d = defaults[ev.kind];
    const push = ev.push ?? d.push, spread = ev.spread ?? d.spread, lift = ev.lift ?? d.lift;
    const linger = ev.linger ?? 2.5;
    const shatterSpeed = ev.shatter ?? d.shatter;
    const dustK = ev.dust ?? 1;
    const dustColor = ev.dustColor ?? dustColors.deepslate;
    if (ev.kind === 'spray') {
      // ---- 飞溅：不碎格，表面崩出碎渣、几颗破坏粒子、一小股尘 ----
      const n = norm(ev.normal ?? [0, 0, 1]);
      const [u, w] = planeAxes(n);
      const r0 = ev.ring ?? 0, r1 = Math.max(r0 + 1e-3, ev.radius ?? 0.4);
      const [smin, smax] = ev.size ?? [0.07, 0.2];
      const speed = ev.speed ?? 6, cone = ev.cone ?? 0.7, spreadSpeed = ev.spreadSpeed ?? 60;
      const kickV = ev.kick ?? [0, 0, 0];
      const count = Math.min(d.maxChips * 4, ev.count);
      for (let k = 0; k < count; k++) {
        const r2 = mulberry32(seed * 7001 + k * 13 + 1);
        const ang = r2() * Math.PI * 2;
        const rr = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * r2());
        const radial: V3 = [u[0] * Math.cos(ang) + w[0] * Math.sin(ang), u[1] * Math.cos(ang) + w[1] * Math.sin(ang), u[2] * Math.cos(ang) + w[2] * Math.sin(ang)];
        const pos: V3 = [ev.at[0] + radial[0] * rr, ev.at[1] + radial[1] * rr, ev.at[2] + radial[2] * rr];
        const t0 = ev.sec + rr / spreadSpeed;
        const surf = surfaceVoxel(pos, n, t0);
        if (!surf) continue;
        const info = cubeInfo(surf.v);
        const s = smin + (smax - smin) * r2() * r2();
        const jit = randUnit(r2);
        const dir = norm([n[0] + radial[0] * (0.3 + 0.5 * r2()) + jit[0] * Math.tan(cone) * 0.6, n[1] + radial[1] * (0.3 + 0.5 * r2()) + jit[1] * Math.tan(cone) * 0.6, n[2] + radial[2] * (0.3 + 0.5 * r2()) + jit[2] * Math.tan(cone) * 0.6]);
        const sp = speed * (0.45 + 0.75 * r2());
        const v0: V3 = [dir[0] * sp + kickV[0], dir[1] * sp + kickV[1], dir[2] * sp + kickV[2]];
        const start: V3 = [pos[0] + n[0] * (0.6 * s + 0.02), pos[1] + n[1] * (0.6 * s + 0.02), pos[2] + n[2] * (0.6 * s + 0.02)];
        const tint = tintOf(surf.v, surf.gx, surf.gz);
        const di = simulate(
          { cell: -1, startSec: t0, size: [s, s, s], tex: info.tex, tintMask: info.tinted, tint, uvRect: [r2() * (1 - s), r2() * (1 - s), s], v0, axis: randUnit(r2), spin: 8 + 16 * r2() },
          start,
          { linger: 0.35 + 0.5 * r2(), shatterSpeed: 0, event: e, seed: seed * 977 + k, ptex: info.particle },
        );
        pe.chips.push(di);
        if (k % 2 === 0) {
          const floor = sceneFloorUnder(start, t0 + 1);
          pushParticle(t0, start, [v0[0] / 30, v0[1] / 30, v0[2] / 30], info.particle, shadeOf(tint), floor, r2);
        }
      }
      if (dustK > 0 && count > 0) {
        const floor = sceneFloorUnder(ev.at, ev.sec + 1);
        pe.dust.push(...dustJet({ sec: ev.sec, at: [ev.at[0] + n[0] * 0.2, ev.at[1] + n[1] * 0.2, ev.at[2] + n[2] * 0.2], dir: [n[0] + kickV[0] * 0.05, n[1] + kickV[1] * 0.05, n[2] + kickV[2] * 0.05], speed: speed * 0.45, count: Math.round(Math.min(28, 3 + count * 0.12) * dustK), size: 0.25 + 0.35 * r1, life: 1.1, cone: 1.1, color: dustColor, floor, seed: seed * 3 + 1, spreadSec: (r1 / spreadSpeed) * 0.8 }));
      }
      return;
    }
    if (ev.kind === 'suck') {
      // ---- 吸：地上的碎块成串地被吸起来、打着旋卷进 to ----
      // 一串里的碎块走同一条螺旋（同样的圈数、抬高、飞行时长），只是一颗跟一颗晚 gap 秒起、起点沿地面挪一点：看上去是一条串着方块的带子（原片 0:47.2）
      const streams = Math.max(1, ev.streams ?? 6);
      const [smin, smax] = ev.size ?? [0.08, 0.26];
      const swirl = ev.swirl ?? 1.1;
      const span = Math.max(1e-3, ev.sec1 - ev.sec0);
      const count = Math.min(d.maxChips, ev.count);
      const per = Math.ceil(count / streams);
      // 一串的方块在 0.35 秒里陆续离地（串长），每颗飞 flight 秒；越晚起的串飞得越快，各串收完的时刻从头一串收完排到 sec1：
      // 蓄力中间一直有几串在卷，到出手全收进去（不压缩飞行时长，压缩了末尾会绞成一团）
      const gap = Math.min(0.03, Math.min(0.35, span * 0.3) / per);
      const len = per * gap;
      const f0 = Math.min(0.6 * span, 0.95), f1 = Math.min(f0, 0.55);
      const end0 = Math.min(ev.sec1, ev.sec0 + len + f0);
      const sr = mulberry32(seed * 4211 + 9);
      for (let j = 0; j < streams; j++) {
        const a0 = (j / streams) * Math.PI * 2 + (sr() - 0.5) * 0.7;
        const rr = ev.radius * (0.6 + 0.4 * sr());
        const q = streams > 1 ? j / (streams - 1) : 1;
        const flight = (f0 + (f1 - f0) * q) * (0.95 + 0.1 * sr());
        const born = Math.max(ev.sec0, end0 + (ev.sec1 - end0) * q - len - flight);
        const turn = (sr() < 0.5 ? -1 : 1) * swirl * (0.85 + 0.3 * sr());
        const lift = 0.5 + 0.6 * sr();
        const step = (0.05 + 0.04 * sr()) * -Math.sign(turn);
        for (let i = 0; i < per && j * per + i < count; i++) {
          const r2 = mulberry32(seed * 7001 + (j * per + i) * 13 + 5);
          const ang = a0 + (r2() - 0.5) * 0.06 + i * step;
          const rad = rr * (0.95 + 0.1 * r2());
          const pos: V3 = [ev.to[0] + Math.cos(ang) * rad, ev.to[1] + Math.sin(ang) * rad, ev.ground];
          const t0 = born + i * gap;
          const t1 = Math.min(ev.sec1, t0 + flight);
          if (t1 <= t0 + 0.08) continue;
          const surf = surfaceVoxel(pos, [0, 0, 1], t0);
          if (!surf) continue;
          const info = cubeInfo(surf.v);
          const sz = smin + (smax - smin) * r2() * r2();
          const start: V3 = [pos[0], pos[1], ev.ground + 0.5 * sz + 0.02];
          const axis = randUnit(r2);
          const spin = 6 + 10 * r2();
          debris.push({
            cell: -1,
            startSec: t0,
            size: [sz, sz, sz],
            tex: info.tex,
            tintMask: info.tinted,
            tint: tintOf(surf.v, surf.gx, surf.gz),
            uvRect: [r2() * (1 - sz), r2() * (1 - sz), sz],
            v0: [0, 0, 0],
            axis,
            spin,
            restSec: t1,
            goneSec: t1,
            shrink: 0,
            segs: [{ kind: 'spiral', t0, t1, p0: start, to: ev.to, swirl: turn, lift: lift + 0.15 * (r2() - 0.5), axis, spin }],
          });
          pe.chips.push(debris.length - 1);
        }
      }
      addTrails(ev, pe.chips, seed);
      return;
    }
    if (!pe.cells.length) return;
    const rand = mulberry32(seed * 31 + 17);
    // 会成块的格，按种子打乱（大碎块按这个顺序装，装满了剩下的格只出碎渣和粒子）
    const chunkyCells = pe.cells.filter((ci) => {
      const v = voxelOf(hits[ci]!.index);
      return v > 0 && cubeInfo(v).chunky;
    });
    for (let i = chunkyCells.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [chunkyCells[i], chunkyCells[j]] = [chunkyCells[j]!, chunkyCells[i]!];
    }
    // 离冲击点多近（0～1）：球按离炸点的距离、胶囊和锥按离路径轴的距离
    const nearOf = (h: Hit) => {
      const q = cellCenter(h.gx, h.gy, h.gz);
      if (ev.kind === 'sphere') return 1 - Math.min(1, Math.hypot(q[0] - ev.center[0], q[1] - ev.center[1], q[2] - ev.center[2]) / Math.max(0.5, ev.radius));
      const reach = ev.kind === 'capsule' ? Math.max(ev.width ?? (ev.radius ?? 0.8) * 2, ev.height ?? (ev.radius ?? 0.8) * 2) / 2 : Math.max(ev.r0, ev.r1);
      return 1 - Math.min(1, Math.hypot(q[0] - h.from[0], q[1] - h.from[1], q[2] - h.from[2]) / Math.max(0.5, reach));
    };
    const isMountain = ev.scaleMode === 'mountain';
    const kick = (h: Hit, q: V3, scale: number, r2: () => number): V3 => {
      if (ev.kind === 'sphere') {
        // 从炸点往外、往上一个锥面（地里的格也往坑外飞，仰角五十度上下），离炸点近的快
        const away: V3 = [q[0] - ev.center[0], q[1] - ev.center[1], q[2] - ev.center[2]];
        const dist = Math.hypot(away[0], away[1], away[2]);
        const dir = norm([away[0], away[1], away[2] + (isMountain ? 1.05 : 1.25) * Math.max(0.5, dist)]);
        const k = push * (0.55 + 0.6 * r2()) * (1.3 - 0.7 * Math.min(1, dist / ev.radius)) * scale;
        const v: V3 = [dir[0] * k + (r2() - 0.5) * spread, dir[1] * k + (r2() - 0.5) * spread, dir[2] * k + lift * (0.5 + 0.7 * r2()) * scale];
        // 封顶默认 1.45 × push（mountain 模式 1.85 × push，或调用方 maxSpeed）
        const sp = Math.hypot(v[0], v[1], v[2]), vmax = ev.maxSpeed ?? (isMountain ? 1.85 : 1.45) * push;
        return sp > vmax ? [(v[0] * vmax) / sp, (v[1] * vmax) / sp, (v[2] * vmax) / sp] : v;
      }
      // capsule、cone：沿冲击方向推 + 离开路径轴往外散
      const rad: V3 = [q[0] - h.from[0], q[1] - h.from[1], q[2] - h.from[2]];
      const along = rad[0] * h.push[0] + rad[1] * h.push[1] + rad[2] * h.push[2];
      let out: V3 = [rad[0] - h.push[0] * along, rad[1] - h.push[1] * along, rad[2] - h.push[2] * along];
      out = Math.hypot(out[0], out[1], out[2]) < 1e-3 ? randUnit(r2) : norm(out);
      const kf = push * (0.5 + 0.6 * r2()) * scale, ko = spread * (0.4 + 0.8 * r2()) * scale;
      return [h.push[0] * kf + out[0] * ko + (r2() - 0.5) * 1.5, h.push[1] * kf + out[1] * ko + (r2() - 0.5) * 1.5, h.push[2] * kf + out[2] * ko + lift * (0.3 + 0.7 * r2()) * scale];
    };
    // 大碎块：整格不透明的按 fragmentsOf（或爆山级 mountainFragmentsOf）碎；半砖、楼梯这类不满一格的整块飞（大小按模型）
    const maxBig = ev.maxDebris ?? d.maxDebris;
    for (const ci of chunkyCells) {
      if (pe.debris.length >= maxBig) break;
      const h = hits[ci]!;
      const v = voxelOf(h.index);
      const info = cubeInfo(v);
      const r2 = mulberry32(seed * 1009 + ci * 17 + 3);
      const center = cellCenter(h.gx, h.gy, h.gz);
      const tint = tintOf(v, h.gx, h.gz);
      const frags: Frag[] = info.full ? (isMountain ? mountainFragmentsOf(nearOf(h), r2) : fragmentsOf(nearOf(h), r2)) : [{ size: info.size, off: info.offset, uv: [0, 0, 1] }];
      for (const f of frags) {
        if (pe.debris.length >= maxBig) break;
        const start: V3 = [center[0] + f.off[0], center[1] + f.off[1], center[2] + f.off[2]];
        const big = Math.max(f.size[0], f.size[1], f.size[2]);
        const di = simulate(
          { cell: ci, startSec: h.sec, size: f.size, tex: info.tex, tintMask: info.tinted, tint, uvRect: f.uv, v0: kick(h, start, isMountain ? Math.max(0.72, 1.28 - 0.28 * big) : 1.25 - 0.35 * big, r2), axis: randUnit(r2), spin: 4 + 9 * r2() },
          start,
          { linger: linger * (0.75 + 0.5 * r2()), shatterSpeed, event: e, seed: seed * 613 + ci * 7 + pe.debris.length, ptex: info.particle },
        );
        if (cells[ci]!.debris < 0) cells[ci]!.debris = di;
        pe.debris.push(di);
      }
    }
    // 小碎渣：从碎了的会成块的格里随机取，边长 chipSize（默认球 0.05～0.2、其余 0.07～0.24，偏小），飞得快、停得短；显式传了 chips 时不被形状默认 maxChips 截断
    const [cmin, cmax] = ev.chipSize ?? (ev.kind === 'sphere' ? [0.05, 0.2] : [0.07, 0.24]);
    const chipCap = ev.chips !== undefined ? Math.max(d.maxChips, ev.chips) : d.maxChips;
    const chipCount = chunkyCells.length ? Math.min(chipCap, ev.chips ?? Math.round(Math.max(pe.debris.length, chunkyCells.length) * d.chipsPer)) : 0;
    for (let k = 0; k < chipCount; k++) {
      const r2 = mulberry32(seed * 7001 + k * 13 + 1);
      const ci = chunkyCells[Math.floor(r2() * chunkyCells.length)]!;
      const h = hits[ci]!;
      const v = voxelOf(h.index);
      const info = cubeInfo(v);
      const s = cmin + (cmax - cmin) * r2() * r2();
      const center = cellCenter(h.gx, h.gy, h.gz);
      const start: V3 = [center[0] + (r2() - 0.5) * 0.8, center[1] + (r2() - 0.5) * 0.8, center[2] + (r2() - 0.5) * 0.8];
      const di = simulate(
        { cell: ci, startSec: h.sec, size: [s, s, s], tex: info.tex, tintMask: info.tinted, tint: tintOf(v, h.gx, h.gz), uvRect: [r2() * (1 - s), r2() * (1 - s), s], v0: kick(h, start, 1.3 + 0.55 * r2(), r2), axis: randUnit(r2), spin: 8 + 16 * r2() },
        start,
        { linger: 0.4 + 0.6 * r2(), shatterSpeed: 0, event: e, seed: seed * 389 + k, ptex: info.particle },
      );
      pe.chips.push(di);
    }
    addTrails(ev, pe.chips, seed, pe.debris);
    // 破坏粒子：原版每格每轴 4 份（64 颗）；超了预算每轴少分（最少 2 份），再超了按种子抽预算装得下的那么多格出
    const budget = ev.maxParticles ?? d.maxParticles;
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
      const color = shadeOf(tintOf(v, h.gx, h.gz));
      const pr = mulberry32(seed * 4099 + ci * 31 + 17);
      const center = cellCenter(h.gx, h.gy, h.gz);
      const floor = floorUnder(h.gx, h.gy, h.gz, h.sec + 2);
      // 粒子往冲击方向带一点（原版是静止挖掉的，这里是撞碎的）
      const carry: V3 = ev.kind === 'sphere' ? [0, 0, 0] : [h.push[0] * 0.12, h.push[1] * 0.12, h.push[2] * 0.12];
      const boost = ev.kind === 'sphere' ? 2.6 : 1.6;
      for (let i = 0; i < density; i++)
        for (let j = 0; j < density; j++)
          for (let k = 0; k < density; k++) {
            const fx = (i + 0.5) / density, fy = (j + 0.5) / density, fz = (k + 0.5) / density;
            const [vx, vy, vz] = particleInitVel(pr, fx - 0.5, fz - 0.5, -(fy - 0.5)); // 游戏坐标（y 朝上）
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
    // 原版烟（默认不出）：炸点一团原版爆炸（explosion，照 HugeExplosionSeedParticle 8 刻里每刻 6 个，大小随刻缩）+ poof；撞穿、隧道沿路的碎格冒 poof
    const smoke = ev.smoke ?? 0;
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
    // 烟尘团：球从坑里往上冒一股；胶囊沿撞过的格往前喷；锥沿隧道往两边翻成两道尘墙（dustDelay 秒以后）
    if (dustK > 0) {
      const sr = mulberry32(seed * 5011 + 23);
      const late = ev.dustDelay ?? 0;
      if (ev.kind === 'sphere') {
        const floor = sceneFloorUnder([ev.center[0], ev.center[1], ev.center[2] + 1], ev.sec + 3);
        pe.dust.push(...dustJet({ sec: ev.sec + late, at: ev.center, dir: [0, 0, 1], speed: 4 + 1.5 * ev.radius, count: Math.round((8 + ev.radius * ev.radius * 2.5) * dustK), cone: 1.0, size: 0.5 + 0.3 * ev.radius, life: 2.4, color: dustColor, floor, seed: seed * 7 + 2, spreadSec: 0.12 }));
      } else if (ev.kind === 'capsule') {
        const n = Math.round(Math.min(40, 4 + pe.cells.length * 0.35) * dustK);
        for (let k = 0; k < n; k++) {
          const ci = pe.cells[Math.floor(sr() * pe.cells.length)]!;
          const c = cells[ci]!;
          const h = hits[ci]!;
          const floor = sceneFloorUnder(c.center, c.sec + 2);
          pe.dust.push(...dustJet({ sec: c.sec + late, at: c.center, dir: [h.push[0], h.push[1], h.push[2] + 0.25], speed: push * 0.45, count: 1, cone: 0.7, size: 0.55 + 0.3 * sr(), life: 1.8, color: dustColor, floor, seed: seed * 29 + k }));
        }
      } else {
        const len = Math.hypot(ev.to[0] - ev.from[0], ev.to[1] - ev.from[1], ev.to[2] - ev.from[2]);
        const lowFrom: V3 = [ev.from[0], ev.from[1], ev.from[2] - ev.r0 * 0.6], lowTo: V3 = [ev.to[0], ev.to[1], ev.to[2] - ev.r1 * 0.6];
        const floor = sceneFloorUnder([ev.to[0], ev.to[1], ev.to[2]], ev.sec + 3);
        pe.dust.push(...dustWalls({ sec: ev.sec + late, from: lowFrom, to: lowTo, speed: ev.speed ?? 80, side: 1.6 * ev.r1, height: 1.1 * ev.r1, count: Math.round(Math.min(110, 10 + len * 2.5) * dustK), color: dustColor, floor, seed: seed * 11 + 5 }));
      }
    }
  }
  // 落地再碎：每次 3～6 块小渣（父块的 0.28～0.5），顺着落地的速度往前、往四周弹开；几颗破坏粒子；扬一小股尘（一个事件最多 120 股）
  const shatterDust = new Map<number, number>();
  const particlesOf = new Map<number, number>(eventParticles);
  shatters.forEach((sh, n) => {
    const pe = perEvent[sh.event]!;
    const ev = events[sh.event]!;
    const r2 = mulberry32(sh.seed * 4111 + n * 7 + 1);
    const kids = 3 + Math.floor(r2() * 4);
    const parent = sh.piece;
    for (let k = 0; k < kids; k++) {
      const s = Math.max(0.06, sh.size * (0.28 + 0.22 * r2()));
      const ang = r2() * Math.PI * 2, out = 1.5 + 3.5 * r2();
      const v0: V3 = [sh.v[0] * (0.25 + 0.45 * r2()) + Math.cos(ang) * out, sh.v[1] * (0.25 + 0.45 * r2()) + Math.sin(ang) * out, -sh.v[2] * (0.12 + 0.3 * r2()) + 1 + 2 * r2()];
      const us = parent.uvRect[2] * Math.min(1, s / sh.size);
      const uvRect: [number, number, number] = [parent.uvRect[0] + r2() * (parent.uvRect[2] - us), parent.uvRect[1] + r2() * (parent.uvRect[2] - us), us];
      const start: V3 = [sh.p[0] + (r2() - 0.5) * sh.size * 0.5, sh.p[1] + (r2() - 0.5) * sh.size * 0.5, sh.p[2] + s * 0.5];
      const di = simulate(
        { cell: parent.cell, startSec: sh.sec, size: [s, s, s], tex: parent.tex, tintMask: parent.tintMask, tint: parent.tint, uvRect, v0, axis: randUnit(r2), spin: 10 + 14 * r2() },
        start,
        { linger: 0.4 + 0.5 * r2(), shatterSpeed: 0, event: sh.event, seed: sh.seed * 31 + k, ptex: sh.ptex },
      );
      pe.chips.push(di);
    }
    const floor = sh.p[2] - sh.size * 0.25;
    // 这几颗也算进这个事件的破坏粒子预算
    const budget = ev.maxParticles ?? defaults[ev.kind].maxParticles;
    const used = particlesOf.get(sh.event) ?? 0;
    const room = Math.max(0, Math.min(4, budget - used));
    particlesOf.set(sh.event, used + room);
    for (let k = 0; k < room; k++) {
      const vv: V3 = [(r2() - 0.5) * 0.2, (r2() - 0.5) * 0.2, 0.08 + 0.1 * r2()];
      pushParticle(sh.sec, [sh.p[0], sh.p[1], sh.p[2]], vv, sh.ptex, shadeOf(parent.tint), floor, r2);
    }
    const dustK = ev.dust ?? 1;
    const made = shatterDust.get(sh.event) ?? 0;
    if (dustK > 0 && made < 120 && r2() < 0.6) {
      shatterDust.set(sh.event, made + 1);
      pe.dust.push(...dustJet({ sec: sh.sec, at: sh.p, dir: [sh.v[0] * 0.1, sh.v[1] * 0.1, 1], speed: 1.6, count: 1, cone: 0.8, size: 0.25 + 0.45 * sh.size, life: 1.1, color: ev.dustColor ?? dustColors.deepslate, floor, seed: sh.seed * 17 + n }));
    }
  });

  // ---------- 5.5 坑沿受压倾斜翘起方块（rimTilt，对标《设身处地10》6:12.5 与 12-04 第 2 条） ----------
  // 在破洞外沿 width 格以内的未碎暴露实心整块，震起后压斜/上翘永久卡在坑沿（跨段常驻）；原格并进 hideGroups 藏掉、邻格由 StaticFaces 补齐洞壁面
  type TiltInternal = RimTiltCell & { index: number };
  const tiltedInternal: TiltInternal[] = [];
  const tiltedUsed = new Set<number>();
  events.forEach((ev, e) => {
    if (!ev.rimTilt || ev.kind === 'spray' || ev.kind === 'suck') return;
    const pe = perEvent[e]!;
    if (!pe.cells.length) return;
    const opt: RimTiltOptions = ev.rimTilt === true ? {} : ev.rimTilt;
    const width = Math.max(1, opt.width ?? 2.0);
    const maxStep = Math.ceil(width);
    const maxDeg = opt.maxDeg ?? 28;
    const maxLift = opt.maxLift ?? 0.45;
    const density = opt.density ?? 0.65;
    const maxCount = opt.maxCount ?? 100;
    const seed = ev.seed ?? 9173 + e * 101;
    // 从事件边界碎格往外 BFS 到 maxStep 格，找暴露在空气或洞口的实心整块
    type Cand = { idx: number; gx: number; gy: number; gz: number; step: number; anchor: Hit; topOpen: boolean };
    const visited = new Map<number, number>();
    const queue: { gx: number; gy: number; gz: number; step: number; anchor: Hit }[] = [];
    for (const ci of pe.cells) {
      const h = hits[ci]!;
      let onEdge = false;
      for (let d = 0; d < 6; d++) {
        const [dx, dy, dz] = sceneDirGame[d]!;
        const nIdx = grid.indexOf(h.gx + dx, h.gy + dy, h.gz + dz);
        if (nIdx >= 0 && !best.has(nIdx)) {
          onEdge = true;
          break;
        }
      }
      if (onEdge) queue.push({ gx: h.gx, gy: h.gy, gz: h.gz, step: 0, anchor: h });
    }
    const cands: Cand[] = [];
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi]!;
      if (cur.step >= maxStep) continue;
      const nStep = cur.step + 1;
      for (let d = 0; d < 6; d++) {
        const [dx, dy, dz] = sceneDirGame[d]!;
        const nx = cur.gx + dx, ny = cur.gy + dy, nz = cur.gz + dz;
        if (!inner(nx, ny, nz)) continue;
        const nIdx = grid.indexOf(nx, ny, nz);
        if (nIdx < 0 || best.has(nIdx) || tiltedUsed.has(nIdx)) continue;
        const prevStep = visited.get(nIdx);
        if (prevStep !== undefined && prevStep <= nStep) continue;
        visited.set(nIdx, nStep);
        const p = grid.paletteAt(nx, ny, nz);
        if (!breakable(p) || grid.paletteSolid[p] !== 1) continue;
        const v = voxelOf(nIdx);
        if (!v || !cubeInfo(v).full) continue;
        // 只要紧挨破洞，或本身朝空气暴露（尤其是顶面朝空的地表块）就入选
        const upIdx = grid.indexOf(nx, ny + 1, nz);
        const topOpen = upIdx >= 0 && (!grid.paletteSolid[grid.cells[upIdx]!] || best.has(upIdx));
        let exposed = nStep === 1 || topOpen;
        if (!exposed) {
          for (let k = 0; k < 6; k++) {
            const [ex, ey, ez] = sceneDirGame[k]!;
            const eIdx = grid.indexOf(nx + ex, ny + ey, nz + ez);
            if (eIdx >= 0 && !grid.paletteSolid[grid.cells[eIdx]!]) {
              exposed = true;
              break;
            }
          }
        }
        if (exposed) cands.push({ idx: nIdx, gx: nx, gy: ny, gz: nz, step: nStep, anchor: cur.anchor, topOpen });
        if (nStep < maxStep) queue.push({ gx: nx, gy: ny, gz: nz, step: nStep, anchor: cur.anchor });
      }
    }
    if (!cands.length) return;
    // 地表坑沿块优先排前，同组内按种子打乱
    const rt = mulberry32(seed * 8291 + 19);
    const ranked = cands
      .map((c) => ({ c, score: (c.topOpen ? 0 : 1) + (c.step - 1) * 0.35 + rt() * 0.8 }))
      .sort((a, b) => a.score - b.score);
    let picked = 0;
    for (const { c } of ranked) {
      if (picked >= maxCount) break;
      if (rt() > density) continue;
      if (tiltedUsed.has(c.idx)) continue;
      tiltedUsed.add(c.idx);
      picked++;
      const center = cellCenter(c.gx, c.gy, c.gz);
      const falloff = 1 - Math.min(1, (c.step - 1) / Math.max(1, width)) * 0.45;
      const from = c.anchor.from;
      const away: V3 = [center[0] - from[0], center[1] - from[1], center[2] - from[2]];
      const radH: V3 = Math.hypot(away[0], away[1]) > 1e-3 ? norm([away[0], away[1], 0]) : [1, 0, 0];
      // 切向水平轴 + 轻微偏转，让相邻坑沿块不排成呆板一圈
      const tiltAxis = norm([-radH[1] + (rt() - 0.5) * 0.45, radH[0] + (rt() - 0.5) * 0.45, (rt() - 0.5) * 0.2]);
      const outwardLift = rt() < 0.68;
      const deg = (11 + (maxDeg - 11) * (0.4 + 0.6 * rt())) * falloff;
      const ang = (outwardLift ? 1 : -1) * (deg * Math.PI) / 180;
      const qTilt = qAxisAngle(tiltAxis, ang);
      const liftZ = outwardLift ? (0.1 + maxLift * (0.35 + 0.65 * rt())) * falloff : -(0.06 + 0.16 * rt()) * falloff;
      const shiftOut = (outwardLift ? 0.08 + 0.16 * rt() : -0.05 * rt()) * falloff;
      const restPos: V3 = [center[0] + radH[0] * shiftOut, center[1] + radH[1] * shiftOut, center[2] + liftZ];
      const tiltSec = c.anchor.sec + c.step / 42;
      const hopDur = 0.1 + 0.08 * rt();
      const hopH = outwardLift ? (0.1 + 0.22 * rt()) * falloff : 0.04;
      const v = voxelOf(c.idx);
      const info = cubeInfo(v);
      const di = debris.length;
      debris.push({
        cell: -1,
        startSec: tiltSec,
        size: [1, 1, 1],
        tex: info.tex,
        tintMask: info.tinted,
        tint: tintOf(v, c.gx, c.gz),
        uvRect: [0, 0, 1],
        v0: [0, 0, 0],
        axis: tiltAxis,
        spin: 0,
        restSec: tiltSec + hopDur,
        goneSec: farTime,
        shrink: 0,
        segs: [
          { kind: 'hop', t0: tiltSec, dur: hopDur, p0: center, p1: restPos, h: hopH, q0: qIdentity, q1: qTilt },
          { kind: 'rest', t0: tiltSec + hopDur, p: restPos, q: qTilt },
        ],
      });
      tiltedInternal.push({ index: c.idx, game: [c.gx, c.gy, c.gz], center, sec: tiltSec, event: e, debris: di });
      pe.hideSec = Math.min(pe.hideSec, tiltSec);
    }
  });
  const tiltedCells: RimTiltCell[] = tiltedInternal.map(({ index: _idx, ...rest }) => rest);

  // ---------- 6. 洞壁和还没碎到的格（照真实方块表补面，带时间窗） ----------
  let openSecGrid = breakSecGrid;
  if (tiltedInternal.length) {
    openSecGrid = new Float32Array(breakSecGrid);
    for (const tc of tiltedInternal) openSecGrid[tc.index] = Math.min(openSecGrid[tc.index]!, tc.sec);
  }
  const faces = buildStaticFaces({
    grid, origin, cells, hits, tilted: tiltedInternal, perEvent, breakSecGrid: openSecGrid, tintOf, voxelOf, solidAt,
  });

  // ---------- 7. 藏格的几组（场景坐标的盒子，沿 x 并成长条） ----------
  const hideTimes = [...new Set(perEvent.map((pe) => pe.hideSec).filter(Number.isFinite))].sort((a, b) => a - b);
  const hideGroups = hideTimes.map((sec) => {
    const list = [
      ...cells.filter((c) => perEvent[c.event]!.hideSec <= sec).map((c) => c.game),
      ...tiltedInternal.filter((tc) => perEvent[tc.event]!.hideSec <= sec).map((tc) => tc.game),
    ];
    return { sec, boxes: mergeBoxes(list, origin) };
  });

  const chipsTotal = perEvent.reduce((s, pe) => s + pe.chips.length, 0);
  const dust = perEvent.flatMap((pe) => pe.dust);
  return {
    world,
    events,
    cells,
    tiltedCells,
    perEvent,
    debris,
    dust,
    particles,
    faces,
    hideGroups,
    breakSecOf,
    trails,
    stats: { cells: cells.length, tilted: tiltedCells.length, debris: debris.length - chipsTotal - tiltedCells.length, chips: chipsTotal, particles: particles.length, faces: faces.faceCount, dust: dust.length, ms: performance.now() - t0ms },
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
  tilted: readonly (RimTiltCell & { index: number })[];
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
  const { grid, origin, cells, hits, tilted, perEvent, breakSecGrid, tintOf, voxelOf, solidAt } = ctx;
  const [ox, oy, oz] = origin;
  const { faceTable } = grid.table;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], tex: number[] = [], tint: number[] = [], ao: number[] = [], win: number[] = [], index: number[] = [];
  const lin = (v: number) => Math.pow(Math.max(0, v), 2.2);
  // 碎的格（与坑沿被翘起的格）从它那个事件开头起就在网格里藏了（hideBoxesAt），从那时起到它碎/翘起之间照原样补画
  const hideSecByIndex = new Map<number, number>();
  cells.forEach((c, i) => hideSecByIndex.set(hits[i]!.index, perEvent[c.event]!.hideSec));
  for (const tc of tilted) hideSecByIndex.set(tc.index, perEvent[tc.event]!.hideSec);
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
  for (const tc of tilted) {
    const [gx, gy, gz] = tc.game;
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
  if (seg.kind === 'spiral') {
    // 越来越快（进度 u^1.8）；水平绕 to 转 swirl 圈、半径缩到 0；离地先抬起来，高度按 (1 − u)^1.4 升到 to（半径还有一半就已经升到七成，像一个漏斗）；最后一成缩没
    const u = Math.min(1, (sec - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0));
    const k = u ** 1.8;
    const ang = seg.swirl * 2 * Math.PI * k;
    const c = Math.cos(ang), sn = Math.sin(ang);
    const dx = seg.p0[0] - seg.to[0], dy = seg.p0[1] - seg.to[1], dz = seg.p0[2] - seg.to[2];
    const shrinkR = 1 - k;
    p = [seg.to[0] + (dx * c - dy * sn) * shrinkR, seg.to[1] + (dx * sn + dy * c) * shrinkR, seg.to[2] + dz * (1 - u) ** 1.4 + seg.lift * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - k)];
    q = qAxisAngle(seg.axis, seg.spin * (sec - seg.t0));
    const e = Math.min(1, Math.max(0, (u - 0.88) / 0.12));
    return { p, q, scale: 1 - e * e * (3 - 2 * e) };
  }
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
  const shrinkFrom = piece.goneSec - piece.shrink;
  const k = sec <= shrinkFrom || piece.shrink <= 0 ? 1 : Math.max(0, 1 - (sec - shrinkFrom) / piece.shrink);
  return { p, q, scale: k * k * (3 - 2 * k) };
};

/** 这一刻拖亮线的碎渣：主画面的亮线（头上亮、往后淡）和泛光层的一圈柔光（BloomGlowQuads 画）。亮线长 = 碎渣身后 len 秒走过的路（默认 0.05～0.08），长的分四截贴着弯路 */
export const breakTrailGlows = (plan: BreakPlan, sec: number): { glows: Glow[]; bloom: Glow[] } => {
  const glows: Glow[] = [], bloom: Glow[] = [];
  for (const tr of plan.trails) {
    const t = sec - tr.sec;
    if (t < 0 || t >= tr.dur) continue;
    const piece = plan.debris[tr.piece]!;
    const head = debrisPoseAt(piece, sec);
    if (!head || head.scale <= 0) continue;
    const u = t / tr.dur;
    // 碎块缩没的时候线跟着淡（吸进胸口的那一下不绞成一团亮）
    const a = Math.min(1, t / 0.04) * (1 - u) ** tr.fall * head.scale;
    const len = tr.len > 0 ? tr.len : 0.05 + 0.03 * (1 - u);
    const n = tr.len > 0.09 ? 4 : 1;
    let prev = head.p;
    for (let j = 1; j <= n; j++) {
      const q = debrisPoseAt(piece, Math.max(piece.startSec, sec - (len * j) / n));
      if (!q) break;
      // 越往后越细越淡
      const f = 1 - (j - 1) / n;
      glows.push(new Glow(q.p, prev, tr.width * (1 - 0.4 * u) * (0.5 + 0.5 * f), tr.color, a * f, 0.85 * (1 - u) * f));
      if (j === 1) bloom.push(new Glow(q.p, prev, tr.width * 3, tr.color, 0.2 * a, 0.2));
      prev = q.p;
    }
  }
  return { glows, bloom };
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

/** 表面在不在（裂纹贴花裁边用，裂纹计划.ts 的 clip）：场景点 p 往 −normal 退 0.3 格那一格是实心、往 +normal 进 0.3 格那一格不是 */
export const exposedSurface = (world: BreakWorld, normal: readonly number[]) => {
  const [ox, oy, oz] = world.origin;
  const solid = (s: readonly number[]) => world.grid.solidAt(Math.floor(s[0]! + ox), Math.floor(s[2]! + oy), Math.floor(oz - s[1]!));
  return (p: V3) => solid([p[0] - normal[0]! * 0.3, p[1] - normal[1]! * 0.3, p[2] - normal[2]! * 0.3]) && !solid([p[0] + normal[0]! * 0.3, p[1] + normal[1]! * 0.3, p[2] + normal[2]! * 0.3]);
};
