// 护盾挨打（纯模块）：刀砍、拳打在铁魔法护盾上，裂纹从打中点往外爬，最后一下整面碎成发光碎片、带着光散开。画在 护盾术.tsx（ShieldDamageFx），形状照 护盾术状态.ts 的真实护盾。
// - 裂纹（护盾模型空间、像素）：刀砍是一道顺着刀扫过去方向的刀口，再从刀口上往两边爬出 5～7 条；拳打是从拳心往外 7～10 条放射，中心一圈压碎的小环。每节带出现时刻（离起点的路程 / 爬的速度），
//   爬到护盾边上就停，每节随机拐、偶尔分叉。
// - 碎：第 breakOn 下（默认第 2 下）或者重拳（强度 ≥ 2.2）。碎片照真玻璃碎法：以那一下为中心，放射线（取那一下的裂纹方向、补齐到 9～13 扇）× 几圈同心环切成格，
//   每格再和 7 块薄板各自求交（都是凸多边形，求交用 Sutherland–Hodgman），所以碎片拼起来正好是原来的护盾。碎片沿面往外、顺着打击方向飞，翻滚、受重力，0.5 秒起慢慢淡掉。
// - 每一下打中还配一个 HitBurstPlan（shield 那一档：电光蓝火星、闪光、灯），碎的那一下更重。
// 时间：秒；裂纹、碎片的形状只看种子和打中点，同一组参数每帧算出来一样。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import type { FxLight } from './动态光.tsx';
import { hitBurstLights, planHitBurst, type HitBurstPlan, type InvertMode } from './打中计划.ts';
import type { GlowItem, Rgb } from './命中火花状态.ts';
import { insideShield, SHIELD_PLATES, SHIELD_PX, shieldBasis, shieldFacing, shieldToLocal, shieldToWorld, type ShieldFrame } from './护盾术状态.ts';
import { vAdd, vMad, vNorm, vScale } from './向量.ts';

type P2 = [number, number];
export type ShieldHit = {
  sec: number;
  /** 打中点（场景坐标，投到护盾面上用） */
  at: V3;
  kind: 'blade' | 'fist';
  /** 刀扫过去的方向 / 拳打进去的方向（场景） */
  dir: V3;
  strength: number;
  /** 这一下打碎；不给按 breakOn 和重拳算 */
  shatter?: boolean;
  /** 只管这一下的打中画法（不给照旧：碎的那一下封顶在重档、不配反色帧和屏幕裂纹，没碎的不超过中档）。uncapped 照 strength 分档（≥ 2.5 终结档自带反色帧、屏幕裂纹），
   *  invert、cracks、invertFrames、cracksSec、cracksWidth、sparkScale、flash、light 同 打中计划.ts 的同名项 */
  look?: { uncapped?: boolean; invert?: boolean; cracks?: boolean; invertFrames?: readonly InvertMode[]; cracksSec?: number; cracksWidth?: number; sparkScale?: number; flash?: number; light?: { scale?: number; distance?: number; decaySec?: number } };
  /** 碎的这一下的碎片（不给照旧）：fine 切得更碎（放射线、同心环都乘这么多，1 = 原样 9～13 扇 × 4 圈）、speed 飞得快几倍、glow 每块沿边描一圈亮线（亮度，0 = 不描）；
   *  solid 几成碎片画成不透光、写深度的实心片（0～1，默认 0：全是加色的透光片）、life 活得长几倍（淡掉的起点和寿命一起乘）、
   *  drag 空气阻力（1/秒，默认 0：一路飞；大了崩出去一截就悬在半空慢慢落，原片 11:26.4 几百块碎块停在空中那样） */
  shards?: { fine?: number; speed?: number; glow?: number; solid?: number; life?: number; drag?: number };
};
export type CrackSeg = { a: P2; b: P2; t0: number; t1: number; w: number };
/** 一块碎片：几块凸多边形（像素，相对碎片中心）、中心（像素）、飞的速度（场景）、翻滚轴和角速度；solid 画成实心片 */
export type Shard = { pieces: { pts: P2[]; plate: number }[]; center: P2; vel: V3; axis: V3; spin: number; fadeAt: number; life: number; solid?: boolean };
/** shardGlow：碎片沿边亮线的亮度（碎的那一下的 shards.glow，0 = 不描）；shardDrag：碎片的空气阻力（shards.drag，0 = 没有） */
export type ShieldDamagePlan = { frame: ShieldFrame; hits: readonly ShieldHit[]; local: P2[]; cracks: CrackSeg[]; shatterSec: number | null; shards: Shard[]; bursts: HitBurstPlan[]; shardGlow: number; shardDrag?: number };

const CRACK_SPEED = 38; // 像素/秒：半个护盾 0.15 秒爬完
const CRACK_COLOR: Rgb = [0.88, 0.97, 1];
const CRACK_GLOW: Rgb = [0.35, 0.78, 1];

/** 从 p 往 angle 走一串折线，出了护盾就停（最后一节截在边上） */
const crackWalk = (rand: () => number, p0: P2, angle0: number, length: number, t0: number, w: number, out: CrackSeg[], depth = 0) => {
  let [x, y] = p0;
  let angle = angle0;
  let dist = 0;
  let t = t0;
  while (dist < length) {
    const step = lerp(0.5, 1.1, rand());
    angle += (rand() - 0.5) * 0.8 + (angle0 - angle) * 0.3;
    let nx = x + Math.cos(angle) * step;
    let ny = y + Math.sin(angle) * step;
    if (!insideShield(nx, ny)) {
      // 二分截到边上
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        if (insideShield(x + (nx - x) * m, y + (ny - y) * m)) lo = m;
        else hi = m;
      }
      nx = x + (nx - x) * lo;
      ny = y + (ny - y) * lo;
      out.push({ a: [x, y], b: [nx, ny], t0: t, t1: t + (step * lo) / CRACK_SPEED, w });
      return;
    }
    out.push({ a: [x, y], b: [nx, ny], t0: t, t1: t + step / CRACK_SPEED, w });
    t += step / CRACK_SPEED;
    dist += step;
    x = nx;
    y = ny;
    if (depth < 1 && rand() < 0.18) crackWalk(rand, [x, y], angle + (rand() < 0.5 ? -1 : 1) * lerp(0.5, 1, rand()), (length - dist) * lerp(0.3, 0.6, rand()), t, w * 0.65, out, depth + 1);
    w *= 0.93;
  }
};

/** 一下打中的裂纹（像素），返回放射线的方向（碎的时候按它切） */
const hitCracks = (h: ShieldHit, c: P2, dir2: P2, t0: number, seed: number, out: CrackSeg[]): number[] => {
  const rand = mulberry32((seed >>> 0) * 7477 + 3);
  const angles: number[] = [];
  const w = 0.11 + 0.04 * h.strength;
  if (h.kind === 'blade') {
    // 刀口：顺着刀扫过去的方向，两头各爬 2～3.5 像素
    const a = Math.atan2(dir2[1], dir2[0]);
    const half = lerp(2, 3.5, rand()) * Math.min(1.4, 0.7 + 0.3 * h.strength);
    crackWalk(rand, c, a, half, t0, w * 1.4, out);
    crackWalk(rand, c, a + Math.PI, half, t0, w * 1.4, out);
    const n = 5 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const along = (rand() * 2 - 1) * half * 0.8;
      const p: P2 = [c[0] + Math.cos(a) * along, c[1] + Math.sin(a) * along];
      const side = i % 2 ? 1 : -1;
      const ang = a + side * (Math.PI / 2 + (rand() - 0.5) * 1.1);
      angles.push(ang);
      crackWalk(rand, p, ang, lerp(3, 9, rand()), t0 + Math.abs(along) / CRACK_SPEED, w, out);
    }
    angles.push(a, a + Math.PI);
  } else {
    const n = 7 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const ang = ((i + (rand() - 0.5) * 0.6) / n) * Math.PI * 2;
      angles.push(ang);
      crackWalk(rand, c, ang, lerp(4, 11, rand()), t0, w * 1.2, out);
    }
    // 拳心一圈压碎的小环
    const r = 0.9 + 0.3 * h.strength;
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      const p0: P2 = [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r];
      const p1: P2 = [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r];
      if (insideShield(...p0) && insideShield(...p1)) out.push({ a: p0, b: p1, t0: t0 + r / CRACK_SPEED, t1: t0 + (r + 0.8) / CRACK_SPEED, w: w * 0.8 });
    }
  }
  return angles;
};

// 凸多边形和矩形求交（Sutherland–Hodgman，四条边各切一刀）
const clipRect = (poly: P2[], [x0, y0, x1, y1]: readonly [number, number, number, number]): P2[] => {
  const edges: [(p: P2) => number][] = [[(p) => p[0] - x0], [(p) => x1 - p[0]], [(p) => p[1] - y0], [(p) => y1 - p[1]]];
  let out = poly;
  for (const [side] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i]!;
      const b = input[(i + 1) % input.length]!;
      const da = side(a);
      const db = side(b);
      if (da >= 0) out.push(a);
      if (da >= 0 !== db >= 0) {
        const k = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      }
    }
    if (!out.length) return [];
  }
  return out;
};
const area = (pts: P2[]) => Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * p[1], 0)) / 2;
const centroid = (pieces: P2[][]): P2 => {
  let ax = 0;
  let ay = 0;
  let total = 0;
  for (const pts of pieces) {
    const a = area(pts);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    ax += cx * a;
    ay += cy * a;
    total += a;
  }
  return total > 0 ? [ax / total, ay / total] : [0, 0];
};

/** 碎片：放射线 × 同心环切格，每格和 7 块薄板各自求交。fine > 1 时放射线多 fine 倍、同心环在 0～8 像素里多切 fine 倍（里密外疏）；speed 是速度倍数；
 *  solid 几成画成实心片、life 寿命倍数（另起一串随机数挑实心片，切法、速度和默认一样） */
const shatterShards = (frame: ShieldFrame, c: P2, angles0: readonly number[], hit: ShieldHit, seed: number, fine = 1, speedK = 1, solid = 0, lifeK = 1): Shard[] => {
  const rand = mulberry32((seed >>> 0) * 9311 + 5);
  // 方向补齐到 9～13 扇、排好，相邻太近的并掉
  const want = Math.round((9 + Math.floor(rand() * 5)) * fine);
  const angles = [...angles0.map((a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI))];
  while (angles.length < want) angles.push(rand() * Math.PI * 2);
  angles.sort((a, b) => a - b);
  const rays = angles.filter((a, i) => i === 0 || a - angles[i - 1]! > 0.25 / fine);
  // 相邻两条隔得太开（> 1.1 弧度）就在中间补一条：每格要是凸的，求交才对
  for (let i = 0; i < rays.length; i++) {
    const next = i + 1 < rays.length ? rays[i + 1]! : rays[0]! + Math.PI * 2;
    if (next - rays[i]! > 1.1 / fine) {
      rays.splice(i + 1, 0, (rays[i]! + next) / 2);
      i--;
    }
  }
  for (let i = 0; i < rays.length; i++) rays[i] = rays[i]! % (Math.PI * 2);
  rays.sort((a, b) => a - b);
  const ringCount = Math.round(3 * fine);
  const rings =
    fine === 1
      ? [0, lerp(1.4, 2.2, rand()), lerp(3.4, 4.6, rand()), lerp(6.2, 8, rand()), 30]
      : [0, ...Array.from({ length: ringCount }, (_, k) => 8 * ((k + 1) / ringCount) ** 1.25), 30];
  // 环上的点（相邻格共用，所以拼得上）：半径抖一点、角度抖一点（切得碎时抖得小，相邻两条线、两圈不交叉）
  const aj = 0.12 / fine;
  const rj = 0.15 / fine;
  const ringPt = rays.map((a) => rings.map((r, j) => (j === 0 ? c : ([c[0] + Math.cos(a + (rand() - 0.5) * aj) * r * lerp(1 - rj, 1 + rj, rand()), c[1] + Math.sin(a + (rand() - 0.5) * aj) * r * lerp(1 - rj, 1 + rj, rand())] as P2))));
  const facing = shieldFacing(frame);
  const { ex, ey } = shieldBasis(frame);
  const push = vNorm(hit.dir);
  const solidRand = mulberry32((seed >>> 0) * 6151 + 29);
  const shards: Shard[] = [];
  for (let i = 0; i < rays.length; i++) {
    const i2 = (i + 1) % rays.length;
    for (let j = 0; j < rings.length - 1; j++) {
      const cell: P2[] = j === 0 ? [c, ringPt[i]![1]!, ringPt[i2]![1]!] : [ringPt[i]![j]!, ringPt[i]![j + 1]!, ringPt[i2]![j + 1]!, ringPt[i2]![j]!];
      // 绕向统一成逆时针（求交不挑绕向，但面积、中心要正）
      const pieces = SHIELD_PLATES.map((p, plate) => ({ pts: clipRect(cell, p.rect), plate })).filter((p) => p.pts.length >= 3 && area(p.pts) > 0.02);
      if (!pieces.length) continue;
      const ctr = centroid(pieces.map((p) => p.pts));
      // 速度：沿面往外（离打中点越近越快）+ 顺着打击方向穿过去 + 一点往上；场景单位
      const radial = [ctr[0] - c[0], ctr[1] - c[1]];
      const rl = Math.hypot(radial[0]!, radial[1]!) || 1;
      const out = vNorm(vAdd(vScale(ex, radial[0]! / rl), vScale(ey, radial[1]! / rl)));
      const near = clamp01(1 - rl / 10);
      const speed = lerp(2, 7, near) * (0.7 + 0.3 * hit.strength) * lerp(0.75, 1.25, rand()) * speedK;
      const vel = vMad(vMad(vScale(out, speed), push, lerp(1.5, 5, rand()) * (0.6 + 0.4 * hit.strength) * speedK), facing, -0.5 * speedK);
      vel[2] += lerp(0.5, 2.5, rand());
      shards.push({
        pieces: pieces.map((p) => ({ pts: p.pts.map((q) => [q[0] - ctr[0], q[1] - ctr[1]] as P2), plate: p.plate })),
        center: ctr,
        vel,
        axis: vNorm([rand() - 0.5, rand() - 0.5, rand() - 0.5]),
        spin: lerp(4, 13, rand()),
        fadeAt: lerp(0.45, 0.8, rand()) * lifeK,
        life: lerp(1.1, 1.7, rand()) * lifeK,
        ...(solid > 0 && solidRand() < solid ? { solid: true } : {}),
      });
    }
  }
  return shards;
};

export const planShieldDamage = (frame: ShieldFrame, hits: readonly ShieldHit[], o: { breakOn?: number; seed?: number; ground?: number } = {}): ShieldDamagePlan => {
  const seed = o.seed ?? 1;
  const breakOn = o.breakOn ?? 2;
  const sorted = [...hits].sort((a, b) => a.sec - b.sec);
  const cracks: CrackSeg[] = [];
  const bursts: HitBurstPlan[] = [];
  const local: P2[] = [];
  let shatterSec: number | null = null;
  let shards: Shard[] = [];
  let shardGlow = 0;
  let shardDrag = 0;
  const facing = shieldFacing(frame);
  const { ex, ey } = shieldBasis(frame);
  sorted.forEach((h, i) => {
    if (shatterSec !== null) return;
    const c = shieldToLocal(frame, h.at);
    local.push(c);
    // 打击方向投到护盾面上（像素方向）
    const d = vNorm(h.dir);
    const dir2: P2 = [d[0] * ex[0] + d[1] * ex[1] + d[2] * ex[2], d[0] * ey[0] + d[1] * ey[1] + d[2] * ey[2]];
    const dl = Math.hypot(...dir2) || 1;
    const angles = hitCracks(h, c, [dir2[0] / dl, dir2[1] / dl], h.sec, seed * 13 + i, cracks);
    const shatter = h.shatter ?? (i + 1 >= breakOn || (h.kind === 'fist' && h.strength >= 2.2));
    const at = shieldToWorld(frame, c[0], c[1], -0.2);
    // 碎的那一下按重档（不到终结档：护盾碎不配反色帧、屏幕裂纹），没碎的不超过中档；look.uncapped 照给的强度分档（全场的终结那一下）
    const L = h.look ?? {};
    const strength = L.uncapped ? h.strength : shatter ? Math.min(2.4, Math.max(1.8, h.strength * 1.2)) : Math.min(1.4, h.strength);
    bursts.push(planHitBurst({ kind: 'shield', at, sec: h.sec, strength, dir: d, normal: facing, ground: o.ground, seed: seed * 17 + i, sparkScale: L.sparkScale ?? (shatter ? 0.8 : 0.45), invert: L.invert, cracks: L.cracks, invertFrames: L.invertFrames, cracksSec: L.cracksSec, cracksWidth: L.cracksWidth, flash: L.flash, light: L.light }));
    if (shatter) {
      shatterSec = h.sec;
      shards = shatterShards(frame, c, angles, h, seed * 19 + i, h.shards?.fine ?? 1, h.shards?.speed ?? 1, h.shards?.solid ?? 0, h.shards?.life ?? 1);
      shardGlow = h.shards?.glow ?? 0;
      shardDrag = h.shards?.drag ?? 0;
    }
  });
  return { frame, hits: sorted, local, cracks, shatterSec, shards, bursts, shardGlow, ...(shardDrag > 0 ? { shardDrag } : {}) };
};

export const shieldShatteredAt = (p: ShieldDamagePlan, sec: number) => p.shatterSec !== null && sec >= p.shatterSec - 1e-6;

/** 裂纹、受击的波纹这一刻的光片（碎了以后没有）：裂纹在护盾面上（frame 是这一刻的护盾，护盾挪了裂纹跟着走） */
export const shieldCrackGlows = (p: ShieldDamagePlan, sec: number, frame: ShieldFrame = p.frame): GlowItem[] => {
  if (shieldShatteredAt(p, sec)) return [];
  const out: GlowItem[] = [];
  const px = SHIELD_PX;
  for (const s of p.cracks) {
    if (sec < s.t0) continue;
    const k = clamp01((sec - s.t0) / Math.max(1e-6, s.t1 - s.t0));
    const b: P2 = [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k];
    const fresh = clamp01(1 - (sec - s.t1) / 0.12);
    const A = shieldToWorld(frame, s.a[0], s.a[1], -0.3);
    const B = shieldToWorld(frame, b[0], b[1], -0.3);
    out.push({ a: A, b: B, w: s.w * px * (1.3 + 0.8 * fresh), color: CRACK_COLOR, alpha: 1 + 0.6 * fresh, hot: 0.8, bias: 0.15 });
    out.push({ a: A, b: B, w: s.w * px * 5, color: CRACK_GLOW, alpha: 0.25 + 0.3 * fresh, hot: 0, bias: 0.15 });
  }
  // 每一下打中：从打中点在护盾面上扩开一圈波纹（0.3 秒跑到 14 像素），护盾外面的那几段不画
  p.hits.forEach((h, i) => {
    const c = p.local[i];
    if (!c) return;
    const u = (sec - h.sec) / 0.3;
    if (u < 0 || u >= 1) return;
    const r = 14 * (1 - (1 - u) ** 3);
    const n = 40;
    for (let j = 0; j < n; j++) {
      const a0 = (j / n) * Math.PI * 2;
      const a1 = ((j + 1) / n) * Math.PI * 2;
      const p0: P2 = [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r];
      const p1: P2 = [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r];
      if (!insideShield((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
      out.push({ a: shieldToWorld(frame, ...p0, -0.3), b: shieldToWorld(frame, ...p1, -0.3), w: 0.25 * px * (1 - u), color: CRACK_GLOW, alpha: 0.9 * (1 - u) ** 2, hot: 0.3, bias: 0.15 });
    }
  });
  return out;
};

/** 碎片这一刻：中心（场景）、翻滚（轴、角）、亮度（碎的头 0.15 秒更亮，fadeAt 起淡掉） */
export type ShardState = { index: number; center: V3; axis: V3; angle: number; alpha: number; boost: number };
export const shieldShardStates = (p: ShieldDamagePlan, sec: number, gravity = 9): ShardState[] => {
  if (p.shatterSec === null || sec < p.shatterSec - 1e-6) return [];
  const t = Math.max(0, sec - p.shatterSec);
  // 线性阻力 k：走的路 = 初速 × (1 − e^(−kt)) / k，重力那份 = g (t − 那个系数) / k；k = 0 照真空抛体。翻滚也跟着慢下来，留三成接着转
  const k = p.shardDrag ?? 0;
  const travel = k > 0 ? (1 - Math.exp(-k * t)) / k : t;
  const fall = k > 0 ? (gravity * (t - travel)) / k : 0.5 * gravity * t * t;
  const turn = k > 0 ? travel + 0.3 * (t - travel) : t;
  return p.shards.flatMap((s, index) => {
    if (t >= s.life) return [];
    const c0 = shieldToWorld(p.frame, s.center[0], s.center[1]);
    const center: V3 = [c0[0] + s.vel[0] * travel, c0[1] + s.vel[1] * travel, c0[2] + s.vel[2] * travel - fall];
    const alpha = clamp01(1 - (t - s.fadeAt) / (s.life - s.fadeAt));
    return [{ index, center, axis: s.axis, angle: s.spin * turn, alpha, boost: 1 + 2.2 * clamp01(1 - t / 0.15) }];
  });
};

/** 碎片带着的光：碎的那一刻一大团蓝光，之后几块大碎片各带一点光往外散（灯交给 FxLightPool，最多挑 6 盏） */
export const shieldDamageLights = (p: ShieldDamagePlan, sec: number): FxLight[] => {
  const out = p.bursts.flatMap((b) => hitBurstLights(b, sec));
  const shards = shieldShardStates(p, sec);
  const t = p.shatterSec === null ? 0 : sec - p.shatterSec;
  if (shards.length && t < 0.9) {
    const k = clamp01(1 - t / 0.9);
    for (const s of shards.filter((_, i) => i % 7 === 0).slice(0, 3)) out.push({ at: s.center, color: '#62c8ff', intensity: 14 * k * s.alpha, distance: 5, decay: 2 });
  }
  return out;
};

/** 碎片在护盾贴图上的坐标（照那块薄板正面的取法），给 护盾术.tsx 建碎片网格 */
export const shardUv = (plate: number, x: number, y: number): P2 => {
  const { rect, tex } = SHIELD_PLATES[plate]!;
  return [(tex[0] + 0.1 + (x - rect[0])) / 64, (tex[1] + 0.1 + (y - rect[1])) / 32];
};
