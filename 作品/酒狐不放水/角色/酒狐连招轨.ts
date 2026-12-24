// 酒狐连着出招的姿势轨（纯函数）：一串招打下来中间不换架、不停。用法：const combo = comboTrack([{ hit, wind, strike, end }, …], 起头的姿势, 收尾的姿势)，
// 当函数姿势放进 fox.poses：{ t: 起, pose: combo }, { t: 止, pose: combo }。招与招隔 18～26 帧最好，再密就没有预备了。和 foxTrack 差在四处：
// 1. 每个关节自己一条曲线，路过关键姿态时速度是连着的，真要折返的关节才慢到 0；foxTrack 整个人共用一个进度，到每个关键姿态都重新起步。
// 2. 下盘先动，腰跟上，手臂再到，刀最后甩出来（ahead 那张表）；打中那一刻手和刀分毫不差。
// 3. 收势不用排：砍过去以后一路慢慢带到下一招的蓄，这一段就是下一招的预备；隔得久才多带出去一点再收回来。
// 4. 刀往哪指走最短的那段弧。两个方向直接按比例混，夹角一大，半路会猛地一翻。居合出鞘这种要指定从哪边绕的，把蓄的 aim 写成刀真正出来的方向。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite } from '@engine/core/数学.ts';
import { vAdd, vCross, vDot, vLen, vMad, vNorm, vScale } from '@库/特效/向量.ts';
import type { Aim, Arm, FoxPose, Leg } from './酒狐姿势.ts';

const frame = 1 / 60;
/** 蓄满、打中、甩过去、多带出去的那一点；free 是别的姿势 */
export type FlowKind = 'free' | 'wind' | 'hit' | 'end' | 'over';
export type FlowKey = { t: number; pose: FoxPose; kind?: FlowKind };
export type FlowBlow = {
  /** 打中的时刻 */ hit: number;
  wind: FoxPose; strike: FoxPose; end: FoxPose;
  /** 蓄满到打中、打中到甩过去各几帧，默认 5 */ out?: number; through?: number;
  /** 隔得久的时候多带出去几成、用几帧 */ over?: number; settle?: number;
};
/** 各部分比手臂早几帧到（负的是晚） */
const ahead: Record<'lower' | 'waist' | 'arm' | 'blade', Record<FlowKind, number>> = {
  lower: { free: 2, wind: 3, hit: 2, end: 2, over: 2 }, waist: { free: 1, wind: 2, hit: 1, end: 1, over: 1 },
  arm: { free: 0, wind: 0, hit: 0, end: 0, over: 0 }, blade: { free: 0, wind: -1, hit: 0, end: -1, over: -2 },
};
/** 招与招隔得比这久，才多带出去再收回来；不然中间会停住 */
const roomy = 18 * frame;

// ── 一串数的曲线：两点之间不冲过头，过点速度连续 ──
/** 过这一点该多快：两边方向相反就停；打中那一刻给到最快 */
const speedThrough = (a: number, b: number, h0: number, h1: number, kind: FlowKind) => {
  if (a * b <= 0) return 0;
  const p = Math.abs(a), q = Math.abs(b), w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
  return Math.sign(a) * (kind === 'hit' ? Math.min(1.8 * p, 2.4 * q) : (w0 + w1) / (w0 / p + w1 / q));
};
/** given：这一点的速度自己定（段与段的接缝）。头尾不给就是 0 */
const curveOf = (t: readonly number[], v: readonly (readonly number[])[], kinds: readonly FlowKind[], given: readonly (readonly number[] | undefined)[] = []) => {
  const last = t.length - 1, slope = (k: number, c: number) => (v[k + 1]![c]! - v[k]![c]!) / (t[k + 1]! - t[k]!);
  const speed = v.map((row, k) => given[k] ?? row.map((_, c) => (k === 0 || k === last ? 0 : speedThrough(slope(k - 1, c), slope(k, c), t[k]! - t[k - 1]!, t[k + 1]! - t[k]!, kinds[k]!))));
  return (x: number): number[] => { if (last < 1) return [...v[0]!]; const { k, h, s } = spotOf(t, x); return v[k]!.map((p, c) => hermite(p, speed[k]![c]! * h, v[k + 1]![c]!, speed[k + 1]![c]! * h, s)); };
};
/** x 落在第几段、那段多长、走到几成 */
const spotOf = (t: readonly number[], x: number) => { let k = 0; while (k + 2 < t.length && t[k + 1]! <= x) k++; const h = t[k + 1]! - t[k]!; return { k, h, s: clamp01((x - t[k]!) / h) }; };

// ── 刀的朝向：四元数 [x, y, z, w]，刀身朝 +Y、刃口朝 +Z ──
type Turn = readonly [x: number, y: number, z: number, w: number];
const after = (a: Turn, b: Turn): Turn => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz]; };
const back = ([x, y, z, w]: Turn): Turn => [-x, -y, -z, w];
/** 转动矢量（方向是轴，长短是弧度）和四元数互换 */
const turnBy = (v: V3): Turn => { const n = vLen(v), s = n < 1e-9 ? 0.5 : Math.sin(n / 2) / n; return [v[0] * s, v[1] * s, v[2] * s, Math.cos(n / 2)]; };
const vectorOf = (q: Turn): V3 => { const f = q[3] < 0 ? -1 : 1, s = Math.hypot(q[0], q[1], q[2]); return s < 1e-9 ? [0, 0, 0] : vScale([q[0], q[1], q[2]], (2 * Math.atan2(s, q[3] * f) * f) / s); };
const aimTurn = (a: Aim): Turn => {
  const y = vNorm([a[0], a[1], a[2]]), edge: V3 = [a[3], a[4], a[5]], z = vNorm(vMad(edge, y, -vDot(edge, y))), x = vCross(y, z), w = 1 + x[0] + y[1] + z[2];
  if (w > 1e-4) { const s = 2 * Math.sqrt(w); return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
const turnAim = ([x, y, z, w]: Turn): Aim => [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
/** 每一段走最短的那边；过点多快的规矩和上面一样，往哪转取两边的平均 */
const turnsOf = (t: readonly number[], q: readonly Turn[], kinds: readonly FlowKind[]) => {
  const rate = (k: number) => vScale(vectorOf(after(back(q[k]!), q[k + 1]!)), 1 / (t[k + 1]! - t[k]!));
  const spin = q.map((_, k): V3 => {
    if (k === 0 || k === q.length - 1) return [0, 0, 0];
    const a = rate(k - 1), b = rate(k), [p, r] = [vLen(a), vLen(b)]; if (p < 1e-6 || r < 1e-6) return [0, 0, 0];
    const [ua, ub] = [vScale(a, 1 / p), vScale(b, 1 / r)];
    return vScale(vNorm(vAdd(ua, ub)), Math.max(0, vDot(ua, ub)) * speedThrough(p, r, t[k]! - t[k - 1]!, t[k + 1]! - t[k]!, kinds[k]!));
  });
  return (x: number): Turn => {
    const { k, h, s } = spotOf(t, x), a = vScale(spin[k]!, h / 3), b = vScale(spin[k + 1]!, h / 3), mid = vectorOf(after(after(turnBy(vScale(a, -1)), after(back(q[k]!), q[k + 1]!)), turnBy(vScale(b, -1))));
    return after(after(after(q[k]!, turnBy(vScale(a, 1 - (1 - s) ** 3))), turnBy(vScale(mid, 3 * s * s - 2 * s ** 3))), turnBy(vScale(b, s ** 3)));
  };
};

// ── 姿势拆成四份各走各的 ──
const five = (l: Leg) => [0, 1, 2, 3, 4].map((i) => (l as readonly number[])[i] ?? 0);
const parts = {
  lower: (p: FoxPose) => [p.pitch, p.roll, p.drill, p.ground, p.lift, ...five(p.legR), ...five(p.legL)],
  waist: (p: FoxPose) => [p.bend, p.twist, p.lean, ...p.head, p.ears],
  arm: (p: FoxPose) => [...p.armR, ...p.armL],
} as const;
/** 一串关键姿态 → 每一刻的姿势。头一条以前、末一条以后定在那两个姿势上 */
export const flowTrack = (keys: readonly FlowKey[]) => {
  if (keys.length < 2) throw new Error('连招轨至少要两个姿势');
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`连招轨没按时间排：第 ${i} 个（${keys[i]!.t} 秒）`);
  const kinds = keys.map((k) => k.kind ?? 'free');
  const times = (part: keyof typeof ahead) => { const t = keys.map((k, i) => k.t - ahead[part][kinds[i]!] * frame); for (let i = 1; i < t.length; i++) t[i] = Math.max(t[i]!, t[i - 1]! + frame / 2); return t; };
  const [lower, waist, arm] = (['lower', 'waist', 'arm'] as const).map((part) => curveOf(times(part), keys.map((k) => parts[part](k.pose)), kinds)) as [(x: number) => number[], (x: number) => number[], (x: number) => number[]];
  const blade = times('blade'), right = turnsOf(blade, keys.map((k) => aimTurn(k.pose.aimR)), kinds), left = turnsOf(blade, keys.map((k) => aimTurn(k.pose.aimL)), kinds);
  return (sec: number): FoxPose => {
    const l = lower(sec), w = waist(sec), a = arm(sec), leg = (i: number) => [l[i]!, Math.max(0, l[i + 1]!), l[i + 2]!, l[i + 3]!, l[i + 4]!] as unknown as Leg, armOf = (i: number): Arm => [a[i]!, a[i + 1]!, a[i + 2]!, Math.max(0, a[i + 3]!)];
    return { pitch: l[0]!, roll: l[1]!, drill: l[2]!, ground: clamp01(l[3]!), lift: l[4]!, legR: leg(5), legL: leg(10), bend: w[0]!, twist: w[1]!, lean: w[2]!, head: [w[3]!, w[4]!, w[5]!], ears: w[6]!, armR: armOf(0), armL: armOf(4), aimR: turnAim(right(sec)), aimL: turnAim(left(sec)) };
  };
};

/** 多带出去的样子：腰和手臂接着原来的方向走 k 成，刀绕原来的轴多转 k 成，脚站在原处 */
const carried = (from: FoxPose, to: FoxPose, k: number): FoxPose => {
  const on = (a: number, b: number) => b + (b - a) * k, arm = (a: Arm, b: Arm): Arm => [on(a[0], b[0]), on(a[1], b[1]), on(a[2], b[2]), Math.max(0, on(a[3], b[3]))];
  const aim = (a: Aim, b: Aim): Aim => { const [p, q] = [aimTurn(a), aimTurn(b)]; return turnAim(after(q, turnBy(vScale(vectorOf(after(back(p), q)), k)))); };
  return { ...to, bend: on(from.bend, to.bend), twist: on(from.twist, to.twist), lean: on(from.lean, to.lean), armR: arm(from.armR, to.armR), armL: arm(from.armL, to.armL), aimR: aim(from.aimR, to.aimR), aimL: aim(from.aimL, to.aimL) };
};
/** 一串招 → 关键姿态。from、to 是接进来、交出去的姿势 */
export const comboKeys = (blows: readonly FlowBlow[], from: FlowKey, to: FlowKey): FlowKey[] => [
  from,
  ...blows.flatMap((b, i): FlowKey[] => {
    const { out = 5, through = 5, over = 0.12, settle = 5 } = b, end = b.hit + through * frame, following = blows[i + 1], next = following ? following.hit - (following.out ?? 5) * frame : to.t;
    return [{ t: b.hit - out * frame, pose: b.wind, kind: 'wind' }, { t: b.hit, pose: b.strike, kind: 'hit' }, { t: end, pose: b.end, kind: 'end' }, ...(over > 0 && next - end > roomy ? [{ t: end + settle * frame, pose: carried(b.strike, b.end, over), kind: 'over' as const }] : [])];
  }),
  to,
];
export const comboTrack = (blows: readonly FlowBlow[], from: FlowKey, to: FlowKey) => flowTrack(comboKeys(blows, from, to));

/** 走位也用同一种曲线：脚底的速度过点连续，不会到每个点停一下。speed 这一点的速度自己定（格/秒，接上下一段用）；cut 直接出现在这一点（瞬步） */
export type PathKey = { t: number; p: V3; speed?: V3; cut?: boolean };
export const flowPath = (keys: readonly PathKey[]) => {
  const runs: PathKey[][] = [];
  for (const k of keys) if (k.cut || !runs.length) runs.push([k]); else runs.at(-1)!.push(k);
  const curves = runs.map((run) => ({ from: run[0]!.t, at: curveOf(run.map((k) => k.t), run.map((k) => k.p), run.map(() => 'free' as const), run.map((k) => k.speed)) }));
  return (t: number): V3 => { let i = 0; while (i + 1 < curves.length && curves[i + 1]!.from <= t) i++; return curves[i]!.at(t) as V3; };
};
