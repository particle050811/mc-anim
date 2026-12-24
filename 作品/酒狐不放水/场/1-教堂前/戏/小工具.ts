// 写戏用的小工具（纯函数）：机位、出刀的关键姿态、跑步、倒推法术出手的时刻、月牙。各段共用，不带任何一段自己的数。
import { fovToLens, rigSpline, smoothScalar, type Cam, type SplineKey } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite, lerp, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import { getSpellMeta } from '@库/法术/演出/元表.ts';
import { spellDuration, type SpellOptions } from '@库/法术/演出/接口.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { vCross } from '@库/特效/拔刀剑剑技/共用.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { groundY } from '../../../地点/教堂外/战场.ts';
import { foxPoses, foxRun, type Ease, type FoxKey, type FoxPose, type FoxPoseName } from '../../../角色/酒狐姿势.ts';
import { foxCadence } from '../../../角色/酒狐步态.ts';
import { bladeColor, blue, purple, white } from '../../../特效/颜色.ts';
import { velocity, type MoveKey, type PosAt } from '../轨.ts';
import { onGround } from './交接.ts';
import type { Cast, Stop, Trail } from './类型.ts';

export const aspect = 16 / 9;
export { bladeColor, blue, purple, white };

// ── 向量 ──
export const add = (p: V3, x: number, y: number, z: number): V3 => [p[0] + x, p[1] + y, p[2] + z];
export const mix = (p: V3, q: V3, k: number): V3 => lerpV(p, q, k);
export const norm = (v: V3): V3 => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
export const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
/** 绕一点 deg 度（0 = 正东、逆时针）、r 格远 */
export const around = (deg: number, r: number, h = 0): V3 => { const a = (deg * Math.PI) / 180; return [Math.cos(a) * r, Math.sin(a) * r, h]; };
export const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** 走位的关键点写离地几格，这里加上地面 */
export const lift = (keys: readonly MoveKey[]) => keys.map((k) => ({ ...k, p: onGround(k.p) }));

// ── 机位 ──
export const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, aspect), roll });
export const spline = (keys: readonly SplineKey[]) => (t: number) => rigSpline(keys, t);
/** t0 → t1 走到几成 */
export const progress = (t: number, t0: number, t1: number) => clamp01((t - t0) / (t1 - t0));
/** 几个数连成一条没有折角的线：先连成折线，再抹圆，soft 抹多宽（秒）。路过关键点不停顿，也不会冲过头 */
export const flowing = (keys: readonly (readonly [sec: number, value: number])[], soft = 0.045) => (t: number): number => smoothScalar((s) => {
  let i = 0;
  while (i + 2 < keys.length && keys[i + 1]![0] <= s) i++;
  const [p, q] = [keys[i]!, keys[i + 1]!];
  return lerp(p[1], q[1], clamp01((s - p[0]) / (q[0] - p[0])));
}, t, { sigmaSec: soft });
/** 前后 span 秒取平均的位置：跟拍的镜头不跟着人一顿一顿 */
export const followed = (at: PosAt, t: number, span: number, from = -Infinity, to = Infinity): V3 => {
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = -6; i <= 6; i++) {
    const p = at(Math.min(to, Math.max(from, t + (i / 6) * span))), w = 7 - Math.abs(i);
    x += p[0] * w; y += p[1] * w; z += p[2] * w; n += w;
  }
  return [x / n, y / n, z / n];
};
/** 从 p 指向 q 的水平单位向量，和它右手边的那个 */
export const axes = (p: V3, q: V3): [V3, V3] => {
  const d: V3 = [q[0] - p[0], q[1] - p[1], 0], n = Math.hypot(d[0], d[1]) || 1;
  return [[d[0] / n, d[1] / n, 0], [d[1] / n, -d[0] / n, 0]];
};
/** 站在 p 背后：离 q 的反方向 back 格、往右 side 格、高 up 格 */
export const behind = (p: V3, q: V3, back: number, side: number, up: number): V3 => {
  const [f, r] = axes(p, q);
  return [p[0] - f[0] * back + r[0] * side, p[1] - f[1] * back + r[1] * side, p[2] + up];
};

// ── 姿势 ──
export const key = (t: number, pose: FoxKey['pose'], ease?: Ease): FoxKey => ({ t, pose, ease });
/** 一串关键姿态连成一个不停顿的动作：每个数各自走样条，路过关键点不减速，只有头尾停住 */
export const poseFlow = (keys: readonly (readonly [sec: number, pose: FoxPose])[]) => {
  const last = keys.length - 1, sec = (k: number) => keys[Math.min(last, Math.max(0, k))]![0], pose = (k: number) => keys[Math.min(last, Math.max(0, k))]![1];
  return (t: number): FoxPose => {
    let i = 0;
    while (i + 2 <= last && sec(i + 1) <= t) i++;
    const h = sec(i + 1) - sec(i), u = clamp01((t - sec(i)) / h);
    /** 关键点上的速度：前后两段的平均速度，离得近的那段说了算 */
    const speed = (p: number, q: number, r: number, k: number) => { if (k <= 0 || k >= last) return 0; const before = sec(k) - sec(k - 1), after = sec(k + 1) - sec(k); return (((q - p) / before) * after + ((r - q) / after) * before) / (before + after); };
    const run = (p: unknown, q: unknown, r: unknown, s: unknown): unknown => {
      if (typeof q === 'number') return hermite(q, speed(p as number, q, r as number, i) * h, r as number, speed(q, r as number, s as number, i + 1) * h, u);
      const at = (v: unknown, name: string) => (v as Record<string, unknown>)[name];
      if (Array.isArray(q)) return q.map((v, j) => run((p as unknown[])[j], v, (r as unknown[])[j], (s as unknown[])[j]));
      return Object.fromEntries(Object.keys(q as object).map((name) => [name, run(at(p, name), at(q, name), at(r, name), at(s, name))]));
    };
    return run(pose(i - 1), pose(i), pose(i + 1), pose(i + 2)) as FoxPose;
  };
};
/** 一刀：预备摆好的时刻、打中的时刻；打中前 0.09 秒甩出去，打中那一刻走了八成 */
export const cut = (hit: number, wind: FoxPoseName | FoxPose, end: FoxPoseName | FoxPose, lead = 0.2): FoxKey[] => [{ t: hit - lead, pose: wind, ease: 'out' }, { t: hit - 0.085, pose: wind, ease: 'linear' }, { t: hit + 0.05, pose: end, ease: 'snap' }];
/** 站着喘气 */
export const breathe = (name: FoxPoseName, amp: number) => (t: number): FoxPose => {
  const p = foxPoses[name] as FoxPose, k = Math.sin(t * 7.2);
  return { ...p, bend: p.bend + amp * k, head: [p.head[0] - amp * 0.7 * k, p.head[1], p.head[2]], armR: [p.armR[0] + amp * 0.5 * k, p.armR[1], p.armR[2], p.armR[3]], armL: [p.armL[0] - amp * 0.5 * k, p.armL[1], p.armL[2], p.armL[3]] };
};
/** 停的那几帧动作还走多快；停完最多用停的几倍那么久追回来、最快追到几倍速（丝滑尺子第二节：停完一抽一抽就是追得太急） */
const held = 0.06, chase = 6, rush = 1.4;
/** 打击停顿的钟：打中那几帧动作定住，随后慢慢追回来，歌的拍子不受影响。下一次停顿以前一定追平，不然下一刀的姿势对不上打中的时刻 */
export const actionClock = (stops: readonly Stop[]) => {
  const spans = [...stops].sort((x, y) => x[0] - y[0]).map(([sec, hold], i, all) => {
    const until = Math.min(sec + hold * chase, all[i + 1]?.[0] ?? Infinity), rest = until - sec - hold, pace = (until - sec - hold * held) / rest;
    if (!(rest > 0 && pace <= rush)) throw new Error(`第 ${sec.toFixed(3)} 秒停了 ${(hold * 60).toFixed(1)} 帧，离下一次停顿只有 ${((until - sec) * 60).toFixed(1)} 帧，要用 ${pace.toFixed(2)} 倍速才追得上：停短一点，或者把两下隔开`);
    return { sec, hold, until, rest };
  });
  return (t: number): number => {
    const s = spans.find((x) => t > x.sec && t < x.until);
    if (!s) return t;
    const u = t - s.sec;
    if (u < s.hold) return s.sec + u * held;
    // 三次曲线：接着停的那点速度慢慢起来，到头正好回到一倍速
    const x = (u - s.hold) / s.rest, from = s.sec + s.hold * held, m0 = 0.7 * s.rest, m1 = s.rest;
    return from + ((-2 * x + 3) * x * x) * (s.until - from) + ((x - 2) * x + 1) * x * m0 + (x - 1) * x * x * m1;
  };
};
/** 跑步的姿势：步子按她的速度积分，快就倒得快。from、to 是要跑步的那几秒 */
export const runner = (at: PosAt, from: number, to: number, hands?: Parameters<typeof foxRun>[2]) => {
  const rate = 120, phases = new Float32Array(Math.ceil((to - from) * rate) + 2);
  const speedAt = (t: number) => { const v = velocity(at, t); return Math.min(40, Math.hypot(v[0], v[1])); };
  for (let i = 1; i < phases.length; i++) phases[i] = phases[i - 1]! + foxCadence(speedAt(from + i / rate)) / rate;
  return (t: number): FoxPose => {
    const x = clamp01((t - from) / (to - from)) * (phases.length - 2), i = Math.min(phases.length - 2, Math.floor(x));
    return foxRun(lerp(phases[i]!, phases[i + 1]!, x - i), speedAt(t), hands);
  };
};
/** 一刀的刀迹：打中前后各一小段 */
export const swing = (hit: number, hand: 'R' | 'L' = 'R', color: string = bladeColor[hand]): Trail => ({ hand, from: hit - 0.1, to: hit + 0.12, color });

// ── 法术 ──
/** 杖尖大概在哪（纯模块里没有骨骼，画面用真的那一份）：她身前右手边，她面朝酒狐 */
export const wandNear = (herAt: PosAt, foxAt: PosAt) => (t: number): V3 => {
  const p = herAt(t), q = foxAt(t), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, [x, y] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  return [p[0] + x * 0.9 + y * 0.5, p[1] + y * 0.9 - x * 0.5, p[2] + 1.5];
};
type LandOptions = { off?: readonly [number, number, number?]; at?: V3; options?: SpellOptions; end?: number; track?: boolean; loud?: boolean };
/** 写打到的时刻，出手的时刻按各法术自己的飞行时间倒推。off：落在酒狐那时的位置旁边几格（往东、往北、往上） */
export const landing = (herAt: PosAt, foxAt: PosAt, seedFrom: number) => {
  let seed = seedFrom;
  const wand = wandNear(herAt, foxAt);
  return (id: string, hit: number, o: LandOptions = {}): Cast => {
    const f = foxAt(hit), [dx, dy, dz = 0] = o.off ?? [0, 0], target: V3 = o.at ?? [f[0] + dx, f[1] + dy, f[2] + dz], meta = getSpellMeta(id);
    let sec = hit - 0.4;
    for (let i = 0; i < 4; i++) sec = hit - (spellDuration(meta, wand(sec), target, o.options).hitSec ?? 0);
    return { id, sec, target, seed: (seed += 7), options: o.options, end: o.end, track: o.track, loud: o.loud ?? true };
  };
};
export const fast = { highSpeed: 5 } as const;

// ── 刀光 ──
const arc = (t: number, center: V3, from: V3, normal: V3, sweepDeg: number, radius: number, color: Rgb, intensity = 1): SwordArt => ({ kind: 'arc', arc: { sec: t - 0.05, center, from, normal, sweepDeg, radius, color, intensity, sparks: 14, seed: Math.round(t * 60) } });
/** 酒狐身前的月牙：从右手边（往下偏 tilt 弧度）扫过正前方到另一边 */
export const crescent = (foxAt: PosAt, herAt: PosAt) => (t: number, tilt: number, radius: number, color: Rgb, intensity = 1): SwordArt => {
  const p = foxAt(t), q = herAt(t), f = norm([q[0] - p[0], q[1] - p[1], 0]), c = Math.cos(tilt), from: V3 = [f[1] * c, -f[0] * c, -Math.sin(tilt)];
  return arc(t, chest(p), from, vCross(from, f), 175, radius, color, intensity);
};
/** 甩出去的刀气：t 出手，hit 打到她 */
export const wave = (foxAt: PosAt, herAt: PosAt) => (t: number, hit: number, color: Rgb = purple): SwordArt => {
  const from = chest(foxAt(t), 1.2), to = chest(herAt(hit), 1), d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], n = Math.hypot(...d);
  return { kind: 'drive', drive: { sec: t, from, dir: norm(d), roll: -24, speed: n / (hit - t), radius: 2.6, lifeSec: hit - t + 0.18, color } };
};
export { groundY };
