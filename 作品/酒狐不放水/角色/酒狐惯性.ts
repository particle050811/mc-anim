// 酒狐身子的惯性和提前量：编排只排走位和关键姿态，这里照走位怎么加速、姿势转得多快，自动补上人该有的反应，各段不用自己排。
// - 走位：起跑前压一下、加速往前扑、急停往后仰着蹬住再晃回来、拐弯往里倾、起跳前蹲、落地屈膝再弹起来。两只脚留在原地，腿重新反解，不会跟着身子滑。
// - 腾空：手脚被甩得慢半拍，往下掉时飘起来，悬得久了也慢慢划着，不会僵在一个姿势里。站着有呼吸。
// - 姿势：动起来之前往反方向带一点，停下来冲过头一点再收住。排好的时刻不变：打中的时刻前后（exact）收掉，刀还碰在原来的地方。
// 都是对前后一小段时间求和，只看时间，单独算哪一刻都一样；瞬移、换场（cuts）两边互不相看。要关掉或减弱用 amount（各段写在 fox.inertia）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mod, rad, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import type { FoxMoment } from './酒狐飘动.ts';
import type { Aim, Arm, FoxPose, Leg } from './酒狐姿势.ts';
import { foxLegs, keepFeet } from './酒狐腿.ts';

export type InertiaOptions = {
  /** 直接换了位置的时刻 */
  cuts?: readonly number[];
  /** 姿势要分毫不差的时刻：打中 */
  exact?: readonly number[];
  /** 0 = 照编排原样，1 = 全用上 */
  amount?: (t: number) => number;
  /** 左手空着的程度：空着的手跟着甩，按着鞘、拿着刀就不甩 */
  leftArm?: (t: number) => number;
};
/** 照这个间隔取样；往回看、往前看多少个样 */
const step = 1 / 120, past = 60, ahead = 26;
/** 一个样里走得比这快（格/秒）、转得比这多（度）就当成换了位置、换了姿势 */
const cutSpeed = 150, cutTurn = 45;

// ── 姿势拆成一串数 ──
type Channel = { read: (p: FoxPose) => number; /** 冲过头、提前量的大小；最多多少（度） */ follow: number; lead: number; most: number; /** 晃回来多快（弧度/秒） */ rate: number; /** 转满一圈等于没转 */ turn?: boolean };
const channel = (read: Channel['read'], follow: number, lead: number, most: number, rate: number, turn = false): Channel => ({ read, follow, lead, most, rate, turn });
const arm = (of: (p: FoxPose) => Arm): Channel[] => [channel((p) => of(p)[0], 0.2, 0.08, 14, 22), channel((p) => of(p)[1], 0.16, 0.06, 8, 22), channel((p) => of(p)[2], 0.18, 0.07, 10, 22), channel((p) => of(p)[3], 0.18, 0.08, 14, 24)];
/** 刀尖、刃口的方向是单位向量，1 约等于 57 度 */
const aim = (of: (p: FoxPose) => Aim): Channel[] => [0, 1, 2, 3, 4, 5].map((i) => channel((p) => of(p)[i]!, 0.2, 0.07, 0.22, 26));
const channels: readonly Channel[] = [
  channel((p) => p.pitch, 0.13, 0.08, 7, 17, true), channel((p) => p.roll, 0.12, 0.05, 8, 17, true), channel((p) => p.drill, 0.08, 0.04, 10, 17, true),
  channel((p) => p.bend, 0.22, 0.12, 9, 18), channel((p) => p.twist, 0.2, 0.1, 11, 18), channel((p) => p.lean, 0.22, 0.1, 6, 18),
  channel((p) => p.head[0], 0.24, 0.05, 9, 15), channel((p) => p.head[1], 0.2, 0.05, 10, 15), channel((p) => p.head[2], 0.24, 0.05, 6, 15),
  ...arm((p) => p.armR), ...arm((p) => p.armL), ...aim((p) => p.aimR), ...aim((p) => p.aimL),
];
const added = (p: FoxPose, d: Float64Array): FoxPose => {
  const armOf = (a: Arm, i: number): Arm => [a[0] + d[i]!, a[1] + d[i + 1]!, a[2] + d[i + 2]!, Math.max(0, a[3] + d[i + 3]!)];
  const aimOf = (a: Aim, i: number): Aim => [a[0] + d[i]!, a[1] + d[i + 1]!, a[2] + d[i + 2]!, a[3] + d[i + 3]!, a[4] + d[i + 4]!, a[5] + d[i + 5]!];
  return {
    ...p, pitch: p.pitch + d[0]!, roll: p.roll + d[1]!, drill: p.drill + d[2]!, bend: p.bend + d[3]!, twist: p.twist + d[4]!, lean: p.lean + d[5]!, head: [p.head[0] + d[6]!, p.head[1] + d[7]!, p.head[2] + d[8]!],
    armR: armOf(p.armR, 9), armL: armOf(p.armL, 13), aimR: aimOf(p.aimR, 17), aimL: aimOf(p.aimL, 23),
  };
};

// ── 前后一小段怎么加权。x 是离现在多少秒（正的 = 将来） ──
/** 使劲：将要加速就先扑过去，停下来以后往回晃一点 */
const effortAt = (x: number) => (x >= 0 ? smoothstep01(1 - x / 0.12) : Math.exp(7 * x) * Math.cos(11 * x));
/** 落地：0.08 秒压到最低，0.25 秒弹回来，冲过头一成 */
const landingAt = (x: number) => (x > 0 ? 0 : -Math.exp(8.25 * x) * Math.sin(12.5 * x) * 2.29);
/** 蹬出去之前：0.2 秒前开始蹲，最低在前 0.07 秒，蹬的那一刻正好站起来 */
const crouchAt = (x: number) => (x <= 0 || x >= 0.2 ? 0 : Math.sin(Math.PI * (x / 0.2) ** 0.66) ** 2);
const followAt = (x: number, rate: number) => (x > 0 ? 0 : -Math.exp(0.5 * rate * x) * Math.sin(rate * x));
const leadAt = (x: number) => (x <= 0 || x >= 0.16 ? 0 : Math.sin(Math.PI * (x / 0.16) ** 0.7) ** 2);
/** 多大都不超过 most，小的时候不变 */
const soft = (x: number, most: number) => most * Math.tanh(x / most);

type Loose = { -readonly [K in keyof FoxPose]: FoxPose[K] };
/** 站着喘气：胸口起伏，空着的手跟着浮 */
const breatheIn = (p: Loose, x: number, free: number) => {
  p.bend += 1.1 * x;
  p.head = [p.head[0] + 0.8 * x, p.head[1], p.head[2]];
  p.armL = [p.armL[0], p.armL[1], p.armL[2] - free * 1.6 * x, p.armL[3]];
};
/** 腾空时手脚：f 往前使劲多少、float 往下掉得多快（−1～1），手脚都落在后头；再各自慢慢划 */
const drift = (p: Loose, k: number, f: number, float: number, t: number) => {
  const leg = (l: Leg, side: number): Leg => { const row = Math.sin(t * 7.3 + side * 2.1); return [l[0] + k * (9 * float - 12 * f + 4 * row), Math.max(0, l[1] + k * (12 * float + 8 * Math.abs(f) - 5 * row)), l[2] + k * 2 * float, l[3], l[4]]; };
  p.legR = leg(p.legR, 0);
  p.legL = leg(p.legL, 1);
  p.pitch += k * 2.5 * Math.sin(t * 3.7);
  p.armR = [p.armR[0], p.armR[1], p.armR[2] + k * (8 * float + 2 * Math.sin(t * 6.1)), p.armR[3]];
  p.armL = [p.armL[0] + k * 4 * Math.sin(t * 6.7 + 1), p.armL[1], p.armL[2] - k * (11 * float + 3 * Math.sin(t * 5.3 + 2)), p.armL[3]];
};

type Node = { p: V3; q: Float64Array };
/** 走位、朝向、姿势 → 补上惯性以后的她。同一个函数问同一刻的结果存着，一帧里头发、刀迹要问上百回 */
export const withInertia = (at: (t: number) => V3, yaw: (t: number) => number, pose: (t: number) => FoxPose, { cuts = [], exact = [], amount = () => 1, leftArm = () => 1 }: InertiaOptions = {}) => {
  const nodes = new Map<number, Node>(), done = new Map<number, FoxMoment>();
  const nodeAt = (n: number): Node => {
    let c = nodes.get(n);
    if (!c) {
      if (nodes.size > 6000) nodes.clear();
      const p = pose(n * step);
      c = { p: at(n * step), q: Float64Array.from(channels, (x) => x.read(p)) };
      nodes.set(n, c);
    }
    return c;
  };
  const cutBetween = (n: number) => cuts.some((c) => c > n * step - 1e-9 && c <= (n + 1) * step + 1e-9);
  /** 第 n 个样到下一个样的速度；中间换了位置就没有 */
  const speedAt = (n: number): V3 | undefined => {
    if (cutBetween(n)) return undefined;
    const a = nodeAt(n).p, b = nodeAt(n + 1).p, v: V3 = [(b[0] - a[0]) / step, (b[1] - a[1]) / step, (b[2] - a[2]) / step];
    return Math.hypot(...v) > cutSpeed ? undefined : v;
  };
  const rateAt = (n: number, i: number) => {
    const d = nodeAt(n + 1).q[i]! - nodeAt(n).q[i]!, c = channels[i]!, turned = c.turn ? mod(d + 180, 360) - 180 : d;
    return Math.abs(turned) > (c.most < 1 ? 0.8 : cutTurn) ? 0 : turned / step;
  };
  const compute = (t: number): FoxMoment => {
    const loc = at(t), heading = yaw(t), p = pose(t), k = amount(t) * exact.reduce((m, x) => Math.min(m, t < x ? smoothstep(0.03, 0.1, x - t) : smoothstep(0.015, 0.07, t - x)), 1);
    if (k <= 0) return { loc, yaw: heading, pose: p };
    const here = Math.floor(t / step), offset = new Float64Array(channels.length);
    // ── 走位的加速度 ──
    let ex = 0, ey = 0, ez = 0, land = 0, jump = 0, start = 0, brake = 0;
    const gather = (n: number, v0: V3, v1: V3) => {
      const x = n * step - t, e = effortAt(x), s0 = Math.hypot(v0[0], v0[1]), s1 = Math.hypot(v1[0], v1[1]);
      ex += (v1[0] - v0[0]) * e;
      ey += (v1[1] - v0[1]) * e;
      ez += (v1[2] - v0[2]) * e;
      land += Math.max(0, Math.min(v1[2], 0) - Math.min(v0[2], 0)) * landingAt(x);
      jump += Math.max(0, Math.max(v1[2], 0) - Math.max(v0[2], 0)) * crouchAt(x);
      start += Math.max(0, s1 - s0) * (1 - smoothstep(5, 14, s0)) * crouchAt(x);
      brake += Math.max(0, s0 - s1) * landingAt(x);
    };
    const now = speedAt(here) ?? [0, 0, 0];
    let later = speedAt(here), n = here;
    for (let i = 0, v1 = later; i < past && v1; i++, n--) { const v0 = speedAt(n - 1); if (!v0) break; gather(n, v0, v1); v1 = v0; }
    for (let i = 1; i <= ahead && later; i++) { const v1 = speedAt(here + i); if (!v1) break; gather(here + i, later, v1); later = v1; }
    // ── 姿势转得多快 ──
    const oldest = (() => { let i = 0; while (i < 44 && !cutBetween(here - i - 1)) i++; return i; })(), newest = (() => { let i = 0; while (i < 20 && !cutBetween(here + i)) i++; return i; })();
    channels.forEach((c, i) => {
      let follow = 0, lead = 0, r1 = rateAt(here, i);
      for (let j = 0, r = r1; j < oldest; j++) {
        const r0 = rateAt(here - j - 1, i), dir = Math.sign(r0), drop = Math.max(0, dir * (r0 - r));
        follow += dir * drop * followAt((here - j) * step - t, c.rate);
        r = r0;
      }
      for (let j = 1; j < newest; j++) {
        const r2 = rateAt(here + j, i), dir = Math.sign(r2), rise = Math.max(0, dir * (r2 - r1));
        lead += dir * rise * leadAt((here + j) * step - t);
        r1 = r2;
      }
      offset[i] = k * soft((c.follow * follow) / c.rate - (c.lead * lead) / 22, c.most);
    });
    const q = added(p, offset);
    // ── 换成身子怎么斜、髋挪多少 ──
    const a = rad(heading), [forward, right] = [-Math.sin(a) * ex + Math.cos(a) * ey, Math.cos(a) * ex + Math.sin(a) * ey], push = Math.hypot(forward, right) || 1, hard = Math.tanh(push / 13) * k;
    const [f, r] = [(forward / push) * hard, (right / push) * hard], g = p.ground, air = lerp(0.45, 1, g);
    const legs = foxLegs(p).hip, room = Math.max(0, (legs - p.lift - 0.36) * 0.5);
    const sink = k * g * (0.3 * Math.tanh(land / 9) + 0.2 * Math.tanh(jump / 7) + 0.13 * Math.tanh(start / 9) + 0.12 * Math.tanh(brake / 13)), dip = sink > 0 ? soft(sink, Math.max(0.02, room)) : 0, drop = dip || Math.max(-0.03, sink);
    // 已经折得很低的姿势不再往下折
    const free = k * leftArm(t), fold = dip * (1 - smoothstep(30, 70, p.bend - p.pitch));
    const to: Loose = {
      ...q,
      pitch: q.pitch - 13 * f * air - 30 * fold, roll: q.roll - 11 * r * air, bend: q.bend - 4 * f + 70 * fold, lean: q.lean + 3 * r,
      head: [q.head[0] + 9 * f * air + 45 * fold, q.head[1], q.head[2] - 3 * r],
      armL: [q.armL[0] + free * 24 * f, q.armL[1], q.armL[2] - free * 60 * dip, Math.max(0, q.armL[3] + free * 50 * dip)],
      ears: clamp01(q.ears + 1.3 * dip + 0.25 * hard * (f < 0 ? 1 : 0)),
    };
    const loose = k * (1 - g), calm = k * (1 - smoothstep(0.4, 3, Math.hypot(...now)));
    if (calm > 0) breatheIn(to, calm * Math.sin(t * 2.6), free);
    if (loose > 0) drift(to, loose, f, -Math.tanh(ez / 9), t);
    if (g < 0.02) return { loc, yaw: heading, pose: to };
    // 髋往使劲的方向挪：加速时脚落在身后蹬，刹车时脚在身前顶
    const shift = 0.16 * g, [mr, mf] = [shift * r, shift * f];
    const stepped = keepFeet(p, to, [mr, -drop, mf]);
    return { loc: [loc[0] + Math.cos(a) * mr - Math.sin(a) * mf, loc[1] + Math.sin(a) * mr + Math.cos(a) * mf, loc[2]], yaw: heading, pose: stepped };
  };
  return (t: number): FoxMoment => {
    let m = done.get(t);
    if (!m) {
      if (done.size > 3000) done.clear();
      done.set(t, (m = compute(t)));
    }
    return m;
  };
};
