// 连招轨：一串招式连着打，中间不另外换架。要用就整份拷到 作品/酒狐不放水/角色/，当一个函数姿势放进 foxTrack：{ t: 起, pose: combo }, { t: 止, pose: combo }。
// 和 foxTrack 差在四处：
// 1. 每个关节自己一条曲线，路过关键姿态时速度是连着的，只有真要折返的关节才慢到 0；foxTrack 是整个人共用一个进度，到每个关键姿态都重新起步。
// 2. 下盘先动，腰跟上，手臂再到，刀最后甩出来（ahead 那张表）；打中那一刻手和刀分毫不差。
// 3. 收势不用排：甩过去以后多带出去一点，再一路慢慢带到下一招的蓄，这一段就是下一招的预备。
// 4. 刀往哪指走球面。两个方向直接按比例混，夹角一大，半路会猛地一翻。
import type { Aim, Arm, FoxPose, Leg } from '../../../角色/酒狐姿势.ts';

const frame = 1 / 60;
/** 蓄满、打中、甩过去、多带出去的那一点；free 是别的姿势 */
export type FlowKind = 'free' | 'wind' | 'hit' | 'end' | 'over';
export type FlowKey = { t: number; pose: FoxPose; kind?: FlowKind };
export type Blow = {
  /** 打中的时刻（动作的钟） */ hit: number;
  wind: FoxPose; strike: FoxPose; end: FoxPose;
  /** 蓄满到打中、打中到甩过去各几帧 */ out?: number; through?: number;
  /** 甩过去以后多带出去几成、用几帧 */ over?: number; settle?: number;
};
/** 各部分比手臂早几帧到（负的是晚） */
const ahead: Record<'lower' | 'waist' | 'arm' | 'blade', Record<FlowKind, number>> = {
  lower: { free: 2, wind: 3, hit: 2, end: 2, over: 2 }, waist: { free: 1, wind: 2, hit: 1, end: 1, over: 1 },
  arm: { free: 0, wind: 0, hit: 0, end: 0, over: 0 }, blade: { free: 0, wind: -1, hit: 0, end: -1, over: -2 },
};

// ── 一个数的曲线：保持单调的三次，过点速度连续 ──
/** 过这一点该多快：两边方向相反就停；打中那一刻给到最快 */
const speedThrough = (a: number, b: number, h0: number, h1: number, kind: FlowKind) => {
  if (a * b <= 0) return 0;
  const [p, q] = [Math.abs(a), Math.abs(b)], w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
  return Math.sign(a) * (kind === 'hit' ? Math.min(1.8 * p, 2.4 * q) : (w0 + w1) / (w0 / p + w1 / q));
};
type Curve = { t: number[]; v: number[][]; m: number[][] };
const curve = (t: number[], v: number[][], kinds: FlowKind[]): Curve => {
  const n = t.length, slope = (k: number, c: number) => (v[k + 1]![c]! - v[k]![c]!) / Math.max(1e-6, t[k + 1]! - t[k]!);
  return { t, v, m: v.map((row, k) => row.map((_, c) => (k === 0 || k === n - 1 ? 0 : speedThrough(slope(k - 1, c), slope(k, c), t[k]! - t[k - 1]!, t[k + 1]! - t[k]!, kinds[k]!)))) };
};
const spotOf = (t: readonly number[], x: number) => { let k = 0; while (k + 2 < t.length && t[k + 1]! <= x) k++; const h = Math.max(1e-6, t[k + 1]! - t[k]!); return { k, h, s: Math.min(1, Math.max(0, (x - t[k]!) / h)) }; };
const sampleCurve = ({ t, v, m }: Curve, x: number) => {
  const { k, h, s } = spotOf(t, x), a = v[k]!, b = v[k + 1]!, s2 = s * s, s3 = s2 * s;
  return a.map((p, c) => (2 * s3 - 3 * s2 + 1) * p + (s3 - 2 * s2 + s) * h * m[k]![c]! + (3 * s2 - 2 * s3) * b[c]! + (s3 - s2) * h * m[k + 1]![c]!);
};

// ── 刀的朝向：四元数 [x, y, z, w]，刀身朝 +Y、刃口朝 +Z ──
type Q = readonly [number, number, number, number];
type V = readonly [number, number, number];
const mul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const exp = (v: V): Q => { const n = Math.hypot(...v); if (n < 1e-9) return [0, 0, 0, 1]; const s = Math.sin(n / 2) / n; return [v[0] * s, v[1] * s, v[2] * s, Math.cos(n / 2)]; };
const log = (q: Q): V => { const f = q[3] < 0 ? -1 : 1, s = Math.hypot(q[0], q[1], q[2]); if (s < 1e-9) return [0, 0, 0]; const k = (2 * Math.atan2(s, q[3] * f) * f) / s; return [q[0] * k, q[1] * k, q[2] * k]; };
const by = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];
const unit = (v: V): V => by(v, 1 / (Math.hypot(...v) || 1));
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const aimToQ = (a: Aim): Q => {
  const y = unit([a[0], a[1], a[2]]), e: V = [a[3], a[4], a[5]], d = dot(e, y), z = unit([e[0] - y[0] * d, e[1] - y[1] * d, e[2] - y[2] * d]), x = cross(y, z), w = 1 + x[0] + y[1] + z[2];
  if (w > 1e-4) { const s = 2 * Math.sqrt(w); return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
const qToAim = ([x, y, z, w]: Q): Aim => [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
type Turns = { t: number[]; q: Q[]; w: V[] };
/** 每一段走最短的那边；过点的转速规矩和上面一样，方向取两边的平均 */
const turns = (t: number[], q: Q[], kinds: FlowKind[]): Turns => {
  const rate = (k: number) => by(log(mul(inv(q[k]!), q[k + 1]!)), 1 / Math.max(1e-6, t[k + 1]! - t[k]!));
  const w = q.map((_, k): V => {
    if (k === 0 || k === q.length - 1) return [0, 0, 0];
    const a = rate(k - 1), b = rate(k), [p, r] = [Math.hypot(...a), Math.hypot(...b)]; if (p < 1e-6 || r < 1e-6) return [0, 0, 0];
    const [ua, ub] = [by(a, 1 / p), by(b, 1 / r)], along = Math.max(0, dot(ua, ub));
    return by(unit([ua[0] + ub[0], ua[1] + ub[1], ua[2] + ub[2]]), along * speedThrough(p, r, t[k]! - t[k - 1]!, t[k + 1]! - t[k]!, kinds[k]!));
  });
  return { t, q, w };
};
const sampleTurns = ({ t, q, w }: Turns, x: number): Q => {
  const { k, h, s } = spotOf(t, x), a = by(w[k]!, h / 3), b = by(w[k + 1]!, h / 3), mid = log(mul(mul(exp(by(a, -1)), mul(inv(q[k]!), q[k + 1]!)), exp(by(b, -1))));
  return mul(mul(mul(q[k]!, exp(by(a, 1 - (1 - s) ** 3))), exp(by(mid, 3 * s * s - 2 * s ** 3))), exp(by(b, s ** 3)));
};

// ── 姿势拆成四份 ──
const five = (l: Leg) => [0, 1, 2, 3, 4].map((i) => (l as readonly number[])[i] ?? 0);
const read = {
  lower: (p: FoxPose) => [p.pitch, p.roll, p.drill, p.ground, p.lift, ...five(p.legR), ...five(p.legL)],
  waist: (p: FoxPose) => [p.bend, p.twist, p.lean, ...p.head, p.ears],
  arm: (p: FoxPose) => [...p.armR, ...p.armL],
} as const;
/** 给一串关键姿态，返回每一刻的姿势。头尾速度是 0 */
export const flowTrack = (keys: readonly FlowKey[]) => {
  const kinds = keys.map((k) => k.kind ?? 'free');
  const times = (part: keyof typeof ahead) => { const t = keys.map((k, i) => k.t - ahead[part][kinds[i]!] * frame); for (let i = 1; i < t.length; i++) t[i] = Math.max(t[i]!, t[i - 1]! + 0.5 * frame); return t; };
  const part = (name: keyof typeof read) => curve(times(name), keys.map((k) => read[name](k.pose)), kinds), lower = part('lower'), waist = part('waist'), arm = part('arm');
  const blade = times('blade'), right = turns(blade, keys.map((k) => aimToQ(k.pose.aimR)), kinds), left = turns(blade, keys.map((k) => aimToQ(k.pose.aimL)), kinds);
  return (sec: number): FoxPose => {
    const l = sampleCurve(lower, sec), w = sampleCurve(waist, sec), a = sampleCurve(arm, sec), leg = (i: number) => [l[i]!, Math.max(0, l[i + 1]!), l[i + 2]!, l[i + 3]!, l[i + 4]!] as unknown as Leg, armOf = (i: number): Arm => [a[i]!, a[i + 1]!, a[i + 2]!, Math.max(0, a[i + 3]!)];
    return { pitch: l[0]!, roll: l[1]!, drill: l[2]!, ground: Math.min(1, Math.max(0, l[3]!)), lift: l[4]!, legR: leg(5), legL: leg(10), bend: w[0]!, twist: w[1]!, lean: w[2]!, head: [w[3]!, w[4]!, w[5]!], ears: w[6]!, armR: armOf(0), armL: armOf(4), aimR: qToAim(sampleTurns(right, sec)), aimL: qToAim(sampleTurns(left, sec)) };
  };
};

/** 甩过去以后多带出去的样子：腰和手臂接着原来的方向走 k 成，刀绕原来的轴多转 k 成，脚站在原处 */
const carried = (from: FoxPose, to: FoxPose, k: number): FoxPose => {
  const on = (a: number, b: number) => b + (b - a) * k, arm = (a: Arm, b: Arm): Arm => [on(a[0], b[0]), on(a[1], b[1]), on(a[2], b[2]), Math.max(0, on(a[3], b[3]))];
  const aim = (a: Aim, b: Aim): Aim => { const [p, q] = [aimToQ(a), aimToQ(b)]; return qToAim(mul(q, exp(by(log(mul(inv(p), q)), k)))); };
  return { ...to, bend: on(from.bend, to.bend), twist: on(from.twist, to.twist), lean: on(from.lean, to.lean), armR: arm(from.armR, to.armR), armL: arm(from.armL, to.armL), aimR: aim(from.aimR, to.aimR), aimL: aim(from.aimL, to.aimL) };
};
/** 一串招 → 关键姿态。下一招的蓄不到 18 帧就来了，砍完直接一路走过去；隔得久才多带出去一点再收回来，不然中间会停住 */
export const comboKeys = (blows: readonly Blow[], from: FlowKey, to: FlowKey): FlowKey[] => [
  from,
  ...blows.flatMap((b, i): FlowKey[] => {
    const { out = 5, through = 5, over = 0.12, settle = 5 } = b, end = b.hit + through * frame, rest = end + settle * frame, next = i + 1 < blows.length ? blows[i + 1]!.hit - (blows[i + 1]!.out ?? 5) * frame : to.t;
    return [{ t: b.hit - out * frame, pose: b.wind, kind: 'wind' }, { t: b.hit, pose: b.strike, kind: 'hit' }, { t: end, pose: b.end, kind: 'end' }, ...(over > 0 && next - end > 18 * frame ? [{ t: rest, pose: carried(b.strike, b.end, over), kind: 'over' as const }] : [])];
  }),
  to,
];
export const comboTrack = (blows: readonly Blow[], from: FlowKey, to: FlowKey) => flowTrack(comboKeys(blows, from, to));
/** 走位也用同一种曲线：脚底的速度过点连续。给几个时刻和位置就行 */
export const flowPath = (keys: readonly { t: number; p: readonly [number, number, number] }[]) => { const c = curve(keys.map((k) => k.t), keys.map((k) => [...k.p]), keys.map(() => 'free')); return (sec: number) => sampleCurve(c, sec) as [number, number, number]; };
/** 打击停顿不追：停的几帧只走 6%，停完照常走，后面的招整体晚那么几帧。返回「画面上的秒 → 动作的秒」和反过来那个，排后面的招用 */
export const restClock = (stops: readonly (readonly [sec: number, frames: number])[]) => {
  const act = (t: number) => { let late = 0; for (const [s, n] of stops) { const u = t - late - s; if (u > 0) late += Math.min(u, n * frame) * 0.94; } return t - late; };
  return { act, screen: (a: number) => { let t = a; for (let i = 0; i < 24; i++) t += a - act(t); return t; } };
};
