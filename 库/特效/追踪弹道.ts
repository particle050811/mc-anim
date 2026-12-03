// 追踪弹道（纯模块）：会拐弯的投射物（刘心忠的追踪迫击炮），比例导引追一个随时间动的目标点，转向率有上限、导引头有视场，目标闪出视场就失锁、拐不回来。
// 为什么这样做：用户 12-02「苦力怕迫击炮……应该要自带追踪，并且速度非常快」。原版铁魔法 LobCreeper 是抛物线、17.6 米/秒（苦力怕迫击炮.tsx），这里是剧情加强版。
// 导引：纯比例导引——速度方向的转动角速度 = N × 视线角速度（dv̂/dt = N·(Ω × v̂)，Ω = r × ṙ / |r|²），模长封顶 maxTurnDegPerSec；导引时速度大小不变、不受重力。
//   出膛先按出手方向飞 armSec 秒（几发先散开），再开始导引往目标收；视线和速度夹角超过 seekerHalfAngleDeg 就失锁（擦过去以后目标到了身后），之后直飞、受重力，撞地或撞墙炸。
// 劈开（cutShell）：刀劈中的那一刻弹体分成两半，各自按 ±劈开面法向分开、翻滚、受重力，一半炸、一半熄（熄的落地躺着）。
// 输出都是普通数据：路径按固定步长积分好（stepSec），任意时刻插值取；爆炸事件（位置、时刻、威力、种子）交给爆炸那一路，打中事件交给打击反馈。
// 坐标：场景坐标（Z 朝上，格 = 米）；时间：秒（和画面同一个钟）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, mulberry32, rad } from '../../engine/core/数学.ts';

export type TargetFn = (sec: number) => V3;

export type HomingTuning = {
  /** 速度（格/秒），默认 50 */
  speed?: number;
  /** 导引常数 N，默认 4 */
  navGain?: number;
  /** 最大转向率（度/秒），默认 200（50 格/秒时最小转弯半径约 14 格） */
  maxTurnDegPerSec?: number;
  /** 导引头视场半角（度）：目标偏出这个角就失锁，默认 80 */
  seekerHalfAngleDeg?: number;
  /** 出膛后几秒开始导引，默认 0.1 */
  armSec?: number;
  /** 离目标点这么近就算打中（格），默认 0.7 */
  proximity?: number;
  /** 失锁以后的重力（格/秒²），默认 20（原版投射物 0.05 格/刻²） */
  gravity?: number;
  /** 地面高度（场景 z），飞到它以下算撞地；默认不撞 */
  groundZ?: number;
  /** 别的东西挡着（墙）：给场景点返回 true 算撞上 */
  solidAt?: (p: V3) => boolean;
  /** 最长飞几秒，默认 4 */
  maxSec?: number;
  /** 积分步长（秒），默认 1/480 */
  stepSec?: number;
};

export type HomingShot = HomingTuning & { from: V3; dir: V3; launchSec: number; target: TargetFn; seed?: number };

export type HomingEndKind = 'hit' | 'ground' | 'wall' | 'timeout';
export type HomingSample = { p: V3; v: V3 };
export type HomingPath = {
  launchSec: number;
  stepSec: number;
  /** 第 i 个是 launchSec + i × stepSec 那一刻（最后一个是 end.sec，可能不在整步上） */
  samples: HomingSample[];
  end: { kind: HomingEndKind; sec: number; at: V3; vel: V3 };
  /** 失锁的时刻（没失锁就是 undefined） */
  lostSec?: number;
  /** 离目标最近的那一刻 */
  closest: { sec: number; dist: number };
  seed: number;
  speed: number;
};

// ---------- 向量 ----------
const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vScale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const vDot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vLen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const vNorm = (a: V3): V3 => vScale(a, 1 / (vLen(a) || 1));
const vMix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 和 axis 垂直的单位向量（尽量靠 ref） */
const perpTo = (axis: V3, ref: V3 = [0, 0, 1]): V3 => {
  let n = vSub(ref, vScale(axis, vDot(ref, axis)));
  if (vLen(n) < 1e-6) n = vSub([1, 0, 0], vScale(axis, axis[0]));
  return vNorm(n);
};
/** v 绕单位轴 k 转 angle 弧度（罗德里格斯） */
const rotateAbout = (v: V3, k: V3, angle: number): V3 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return vAdd(vAdd(vScale(v, c), vScale(vCross(k, v), s)), vScale(k, vDot(k, v) * (1 - c)));
};
export const homingVec = { add: vAdd, sub: vSub, scale: vScale, dot: vDot, cross: vCross, len: vLen, norm: vNorm, mix: vMix, perpTo, rotateAbout };

const DEFAULTS = { speed: 50, navGain: 4, maxTurnDegPerSec: 200, seekerHalfAngleDeg: 80, armSec: 0.1, proximity: 0.7, gravity: 20, groundZ: -Infinity, maxSec: 4, stepSec: 1 / 480 };

/** 目标速度：中心差分 */
const targetVel = (target: TargetFn, sec: number): V3 => vScale(vSub(target(sec + 1 / 240), target(sec - 1 / 240)), 120);

/** 线段 a→b 上离点 q 最近的参数（0～1） */
const closestParam = (a: V3, b: V3, q: V3) => {
  const ab = vSub(b, a);
  const l2 = vDot(ab, ab);
  return l2 > 1e-12 ? clamp01(vDot(vSub(q, a), ab) / l2) : 0;
};

/** 飞一发：从 launchSec 积分到撞上、打中或飞满 maxSec */
export const flyHoming = (shot: HomingShot): HomingPath => {
  const o = { ...DEFAULTS, ...shot };
  const h = o.stepSec;
  const maxTurn = rad(o.maxTurnDegPerSec);
  const cosFov = Math.cos(rad(o.seekerHalfAngleDeg));
  let p: V3 = [...shot.from];
  let dirN = vNorm(shot.dir);
  let v = vScale(dirN, o.speed);
  let locked = true;
  let lostSec: number | undefined;
  const samples: HomingSample[] = [{ p, v }];
  let closest = { sec: shot.launchSec, dist: vLen(vSub(shot.target(shot.launchSec), p)) };
  const steps = Math.ceil(o.maxSec / h);
  for (let i = 0; i < steps; i++) {
    const t = shot.launchSec + i * h;
    const age = i * h;
    if (locked && age >= o.armSec) {
      const r = vSub(shot.target(t), p);
      const range = vLen(r);
      dirN = vNorm(v);
      if (range > 1e-6 && vDot(dirN, r) / range < cosFov) {
        locked = false;
        lostSec = t;
      } else if (range > 1e-6) {
        const rDot = vSub(targetVel(shot.target, t), v);
        const losRate = vScale(vCross(r, rDot), 1 / (range * range));
        const turn = vScale(vCross(losRate, dirN), o.navGain);
        const rate = vLen(turn);
        if (rate > 1e-9) {
          const angle = Math.min(rate, maxTurn) * h;
          const towards = vScale(turn, 1 / rate);
          dirN = vNorm(vAdd(vScale(dirN, Math.cos(angle)), vScale(towards, Math.sin(angle))));
          v = vScale(dirN, o.speed);
        }
      }
    }
    if (!locked) v = [v[0], v[1], v[2] - o.gravity * h];
    const next = vAdd(p, vScale(v, h));
    // 打中：这一步走过的线段离目标（取步中）够近
    const q = shot.target(t + h / 2);
    const k = closestParam(p, next, q);
    const near = vMix(p, next, k);
    const dist = vLen(vSub(q, near));
    if (dist < closest.dist) closest = { sec: t + k * h, dist };
    if (dist < o.proximity) {
      samples.push({ p: near, v });
      return { launchSec: shot.launchSec, stepSec: h, samples, end: { kind: 'hit', sec: t + k * h, at: near, vel: v }, lostSec, closest, seed: shot.seed ?? 1, speed: o.speed };
    }
    if (next[2] < o.groundZ) {
      const f = (p[2] - o.groundZ) / Math.max(1e-9, p[2] - next[2]);
      const at = vMix(p, next, f);
      samples.push({ p: at, v });
      return { launchSec: shot.launchSec, stepSec: h, samples, end: { kind: 'ground', sec: t + f * h, at, vel: v }, lostSec, closest, seed: shot.seed ?? 1, speed: o.speed };
    }
    if (o.solidAt?.(next)) {
      samples.push({ p: next, v });
      return { launchSec: shot.launchSec, stepSec: h, samples, end: { kind: 'wall', sec: t + h, at: next, vel: v }, lostSec, closest, seed: shot.seed ?? 1, speed: o.speed };
    }
    p = next;
    samples.push({ p, v });
  }
  const last = samples[samples.length - 1]!;
  return { launchSec: shot.launchSec, stepSec: h, samples, end: { kind: 'timeout', sec: shot.launchSec + steps * h, at: last.p, vel: last.v }, lostSec, closest, seed: shot.seed ?? 1, speed: o.speed };
};

/** 这一刻的位置、速度；没出膛、已经炸了（sec ≥ end.sec）给 undefined */
export const homingStateAt = (path: HomingPath, sec: number): HomingSample | undefined => {
  if (sec < path.launchSec - 1e-9 || sec >= path.end.sec) return undefined;
  const x = (sec - path.launchSec) / path.stepSec;
  const i = Math.min(path.samples.length - 2, Math.max(0, Math.floor(x)));
  const a = path.samples[i]!;
  const b = path.samples[i + 1] ?? a;
  // 最后一段可能不满一步（打中、撞地在步中间）
  const segEnd = i + 1 === path.samples.length - 1 ? (path.end.sec - path.launchSec) / path.stepSec : i + 1;
  const f = clamp((x - i) / Math.max(1e-9, segEnd - i), 0, 1);
  return { p: vMix(a.p, b.p, f), v: vMix(a.v, b.v, f) };
};

// ---------- 齐射：几发先散开再收 ----------
export type VolleyOptions = HomingTuning & {
  /** 出膛的点（杖头） */
  from: V3;
  launchSec: number;
  target: TargetFn;
  /** 几发，默认 5 */
  count?: number;
  /** 出手方向的中心；不给 = 对着出手那一刻的目标，再往上抬 elevDeg */
  aim?: V3;
  /** 上抬（度），默认 15 */
  elevDeg?: number;
  /** 各发偏离中心方向的角（度），默认 38 */
  spreadDeg?: number;
  /** 各发在中心方向周围排开的方位角跨度（度，从「上」量起、左右对称），默认 200：像花瓣一样往上、往两边张开 */
  fanDeg?: number;
  /** 相邻两发隔几秒出膛，默认 0.05 */
  intervalSec?: number;
  /** 各发速度差（比例），默认 0.06 */
  speedJitter?: number;
  seed?: number;
};

export const homingVolley = (o: VolleyOptions): HomingPath[] => {
  const count = o.count ?? 5;
  const seed = o.seed ?? 1;
  const rand = mulberry32(seed * 7907 + 13);
  const t0 = o.target(o.launchSec);
  const flat = vSub(t0, o.from);
  const base = o.aim ? vNorm(o.aim) : (() => {
    const horiz = vNorm([flat[0], flat[1], 0]);
    const pitch = Math.atan2(flat[2], Math.hypot(flat[0], flat[1])) + rad(o.elevDeg ?? 15);
    return vNorm([horiz[0] * Math.cos(pitch), horiz[1] * Math.cos(pitch), Math.sin(pitch)]);
  })();
  const up = perpTo(base, [0, 0, 1]);
  const side = vCross(base, up);
  const spread = rad(o.spreadDeg ?? 38);
  const fan = rad(o.fanDeg ?? 200);
  // 出膛顺序打乱（同一个种子每次一样），免得从左到右一发一发像扫射
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => mulberry32(seed * 31 + a)() - mulberry32(seed * 31 + b)());
  return Array.from({ length: count }, (_, i) => {
    const psi = count === 1 ? 0 : -fan / 2 + (fan * i) / (count - 1) + (rand() - 0.5) * rad(10);
    const off = spread * (0.85 + 0.3 * rand());
    const radial = vAdd(vScale(up, Math.cos(psi)), vScale(side, Math.sin(psi)));
    const dir = vNorm(vAdd(vScale(base, Math.cos(off)), vScale(radial, Math.sin(off))));
    const speed = (o.speed ?? DEFAULTS.speed) * (1 + (rand() - 0.5) * 2 * (o.speedJitter ?? 0.06));
    const launchSec = o.launchSec + order.indexOf(i) * (o.intervalSec ?? 0.05);
    return flyHoming({ ...o, speed, from: vAdd(o.from, vScale(dir, 0.35)), dir, launchSec, seed: seed * 101 + i });
  });
};

// ---------- 事件 ----------
/** 爆炸事件：交给爆炸那一路（画面先接 库/特效/爆炸计划.ts 的 explosionFx：at、sec、size、seed） */
export type BlastEvent = { at: V3; sec: number; size: number; seed: number; cause: HomingEndKind | 'half' };
/** 打中事件：交给打击反馈那一路（位置、方向、速度） */
export type ImpactEvent = { at: V3; sec: number; dir: V3; speed: number };

/** 一发的爆炸：打中、撞地、撞墙都炸；飞满时间的不炸（熄掉） */
export const pathBlast = (path: HomingPath, size = 3): BlastEvent | undefined =>
  path.end.kind === 'timeout' ? undefined : { at: path.end.at, sec: path.end.sec, size, seed: path.seed, cause: path.end.kind };
/** 打中目标的那一下 */
export const pathImpact = (path: HomingPath): ImpactEvent | undefined =>
  path.end.kind === 'hit' ? { at: path.end.at, sec: path.end.sec, dir: vNorm(path.end.vel), speed: vLen(path.end.vel) } : undefined;

// ---------- 劈开 ----------
export type HalfFate = { kind: 'explode'; afterSec: number; size?: number } | { kind: 'fizzle'; afterSec: number };
export type CutOptions = {
  path: HomingPath;
  /** 刀劈中的时刻（要在这一发飞着的时候） */
  sec: number;
  /** 刀走的方向（场景向量）：劈开面过刀走的方向和弹的飞行方向，两半往面的两边分 */
  bladeDir: V3;
  /** 两半往两边分开的速度（格/秒），默认 9 */
  splitSpeed?: number;
  /** 两半保留原来速度的比例，默认 0.55 */
  keep?: number;
  /** 翻滚（度/秒），默认 900 */
  spinDegPerSec?: number;
  /** 两半各自的结局，默认 [0.16 秒后炸（威力 2.2）, 0.22 秒后熄] */
  fates?: readonly [HalfFate, HalfFate];
  gravity?: number;
  groundZ?: number;
  seed?: number;
};
export type CutHalf = {
  /** +1、−1：在劈开面法向的哪一边 */
  side: 1 | -1;
  /** 劈开那一刻这一半的中心（劈开面法向往这边挪 0.12 格）、速度 */
  p0: V3;
  v0: V3;
  /** 翻滚轴（单位）、角速度（度/秒） */
  spinAxis: V3;
  spinDegPerSec: number;
  fate: HalfFate;
  /** 炸（这一半没了）或熄（不再冒火星、不发光）的时刻 */
  fateSec: number;
  /** 落地的时刻（之后躺着不动）；炸在落地前的没有 */
  landSec?: number;
};
export type CutShell = { sec: number; at: V3; vel: V3; normal: V3; halves: [CutHalf, CutHalf]; gravity: number; groundZ: number; blasts: BlastEvent[] };

const HALF_REST = 0.12; // 半个头躺在地上，中心离地多高

export const cutShell = (o: CutOptions): CutShell => {
  const st = homingStateAt(o.path, o.sec);
  if (!st) throw new Error(`cutShell：${o.sec} 秒这一发不在飞（${o.path.launchSec}～${o.path.end.sec}）`);
  const gravity = o.gravity ?? DEFAULTS.gravity;
  const groundZ = o.groundZ ?? -Infinity;
  const fwd = vNorm(st.v);
  let normal = vCross(vNorm(o.bladeDir), fwd);
  normal = vLen(normal) < 1e-6 ? perpTo(fwd) : vNorm(normal);
  const rand = mulberry32((o.seed ?? o.path.seed) * 3571 + 7);
  const fates = o.fates ?? [{ kind: 'explode', afterSec: 0.16, size: 2.2 }, { kind: 'fizzle', afterSec: 0.22 }];
  const blasts: BlastEvent[] = [];
  const halves = ([1, -1] as const).map((side, i): CutHalf => {
    const p0 = vAdd(st.p, vScale(normal, 0.12 * side));
    const v0 = vAdd(vAdd(vScale(st.v, o.keep ?? 0.55), vScale(normal, (o.splitSpeed ?? 9) * side * (0.9 + 0.2 * rand()))), [0, 0, 2 + rand()]);
    const spinAxis = vNorm(vCross(fwd, vScale(normal, side)));
    const fate = fates[i]!;
    const landTau = groundZ > -Infinity ? landingTau(p0[2] - (groundZ + HALF_REST), v0[2], gravity) : Infinity;
    const fateSec = o.sec + (fate.kind === 'explode' ? Math.min(fate.afterSec, landTau) : fate.afterSec);
    const landsFirst = Number.isFinite(landTau) && !(fate.kind === 'explode' && landTau >= fate.afterSec);
    const half: CutHalf = { side, p0, v0, spinAxis, spinDegPerSec: (o.spinDegPerSec ?? 900) * (0.8 + 0.4 * rand()), fate, fateSec, landSec: landsFirst ? o.sec + landTau : undefined };
    if (fate.kind === 'explode') blasts.push({ at: halfStateAt({ sec: o.sec, gravity, groundZ }, half, fateSec - 1e-6)!.p, sec: fateSec, size: fate.size ?? 2.2, seed: (o.seed ?? o.path.seed) * 17 + i, cause: 'half' });
    return half;
  }) as [CutHalf, CutHalf];
  return { sec: o.sec, at: st.p, vel: st.v, normal, halves, gravity, groundZ, blasts };
};

/** 从高 h（> 0 时在地面以上）、竖直速度 vz、重力 g 落到 0 要多久 */
const landingTau = (h: number, vz: number, g: number) => {
  if (h <= 0) return 0;
  if (g <= 0) return vz < 0 ? h / -vz : Infinity;
  return (vz + Math.sqrt(vz * vz + 2 * g * h)) / g;
};

/** 半个弹这一刻的中心、速度、翻过的角（度）；炸了以后 undefined，落地以后躺在落点、不再翻 */
export const halfStateAt = (cut: Pick<CutShell, 'sec' | 'gravity' | 'groundZ'>, half: CutHalf, sec: number): { p: V3; v: V3; spinDeg: number; landed: boolean } | undefined => {
  if (sec < cut.sec - 1e-9) return undefined;
  if (half.fate.kind === 'explode' && sec >= half.fateSec) return undefined;
  const landed = half.landSec !== undefined && sec >= half.landSec;
  const tau = Math.max(0, (landed ? half.landSec! : sec) - cut.sec);
  const p: V3 = [half.p0[0] + half.v0[0] * tau, half.p0[1] + half.v0[1] * tau, half.p0[2] + half.v0[2] * tau - 0.5 * cut.gravity * tau * tau];
  if (landed) p[2] = cut.groundZ + HALF_REST;
  const v: V3 = landed ? [0, 0, 0] : [half.v0[0], half.v0[1], half.v0[2] - cut.gravity * tau];
  return { p, v, spinDeg: half.spinDegPerSec * tau, landed };
};
