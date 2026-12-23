// 双刀这一段谁在哪（纯数据、纯函数）：六根柱子围成一圈，酒狐几时经过哪、以什么速度，亚波伦怎么挪。
// 位置写在以她守的那一点为原点的平面上：往东、往北、离地几格。柱子半径不超过 14 格，「看穿」第一镜要读断柱的位置。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite } from '@engine/core/数学.ts';
import type { Pillar, PillarBreak } from '../../../特效/柱群项.ts';
import { moveTrack, type PosAt } from '../轨.ts';
import { b, onGround, perch, toDual, toReveal } from './交接.ts';
import { actionClock, around, groundY, lift, norm } from './小工具.ts';
import type { Stop } from './类型.ts';

const [px, py] = perch;
/** 离她守的那一点往东、往北几格、离地几格 → 场景坐标 */
export const near = (east: number, north: number, h = 0): V3 => onGround([px + east, py + north, h]);
/** 绕那一点 deg 度（0 正东、逆时针）、r 格远、离地 h */
export const ring = (deg: number, r: number, h = 0): V3 => { const o = around(deg, r); return near(o[0], o[1], h); };
const local = (p: V3): V3 => [p[0] - px, p[1] - py, p[2]];

/** 几时经过哪、那一刻往哪走多快（格/秒）；不写速度就看前后两点。cut 是直接出现在这一点 */
type Pass = { t: number; p: V3; v?: V3; cut?: boolean };
/** 过点的路线：两点之间三次埃尔米特，过点不停、不拐硬弯，离地不低于 0 */
const passTrack = (passes: readonly Pass[]): PosAt => {
  for (let i = 1; i < passes.length; i++) if (passes[i]!.t <= passes[i - 1]!.t) throw new Error(`双刀走位没按时间排：第 ${i} 点（${passes[i]!.t} 秒）`);
  const speeds = passes.map(({ t, p, v }, i): V3 => {
    if (v) return v;
    const a = passes[i]!.cut ? undefined : passes[i - 1], z = passes[i + 1]?.cut ? undefined : passes[i + 1], [t0, p0, t1, p1] = [a?.t ?? t, a?.p ?? p, z?.t ?? t, z?.p ?? p];
    return t1 > t0 ? [(p1[0] - p0[0]) / (t1 - t0), (p1[1] - p0[1]) / (t1 - t0), (p1[2] - p0[2]) / (t1 - t0)] : [0, 0, 0];
  });
  return (t) => {
    let i = 0;
    while (i + 1 < passes.length && passes[i + 1]!.t <= t) i++;
    const a = passes[i]!, z = passes[i + 1];
    if (!z || t <= a.t) return onGround([px + a.p[0], py + a.p[1], a.p[2]]);
    const h = z.t - a.t, k = clamp01((t - a.t) / h), v0 = speeds[i]!, v1 = speeds[i + 1]!;
    if (z.cut) return near(a.p[0] + v0[0] * (t - a.t), a.p[1] + v0[1] * (t - a.t), Math.max(0, a.p[2] + v0[2] * (t - a.t)));
    const on = (j: 0 | 1 | 2) => hermite(a.p[j], v0[j] * h, z.p[j], v1[j] * h, k);
    return near(on(0), on(1), Math.max(0, on(2)));
  };
};

// ── 柱子：离她九格上下的一圈，按被打烂的先后排 ──
const pillarPlan = [
  { deg: 205, r: 9, breakAt: b(11, 0), breakDir: norm([1, 0.12, 0]), style: 'slice' },
  { deg: 325, r: 9.1, breakAt: b(11, 1), breakDir: norm([0.95, -0.3, 0]), style: 'topple' },
  { deg: 85, r: 9, breakAt: b(11, 2), breakDir: norm([-0.2, 1, 0]), style: 'burst' },
  { deg: 145, r: 9, breakAt: b(11, 3), breakDir: norm([0.8, -0.6, 0]), style: 'dice' },
  { deg: 265, r: 9.2, breakAt: b(12, 0), breakDir: norm([0.1, -1, 0]), style: 'pierce' },
  { deg: 25, r: 9, breakAt: b(12, 1), breakDir: norm([-0.35, 0.94, 0]), style: 'split' },
] as const satisfies readonly { deg: number; r: number; breakAt: number; breakDir: V3; style: PillarBreak }[];
/** 绕着她一根接一根顶出来：从镜头左手边起，转一圈 */
const riseOrder = [85, 145, 205, 265, 325, 25];
export const pillars: readonly Pillar[] = pillarPlan.map(({ deg, r, ...rest }, i) => ({ at: ring(deg, r), riseAt: b(8, 1.12 + 0.125 * riseOrder.indexOf(deg)), riseSec: 0.28, seed: 20 + i, ...rest }));
const post = pillarPlan.map(({ deg, r }) => around(deg, r));

// ── 亚波伦 ──
/** 她瞬移回来的那一刻：现身在离地两格半，落下来杖尾拄地 */
export const returnSec = b(8, 0.3);
export const plantSec = b(8, 1);
const herKeys = [
  { t: b(8), p: [0, 0, 2.6] }, { t: returnSec + 0.05, p: [0, 0, 2.5], ease: 'linear' }, { t: plantSec, p: [0, 0, 0], ease: 'drop' }, { t: b(8, 1.8), p: [0, 0, 0] },
  { t: b(9), p: [0, 0, 0.5], ease: 'smooth' }, { t: b(10, 2), p: [0, 0, 1.1], ease: 'smooth' }, { t: b(12, 0.5), p: [0, 0, 1.1] },
  { t: b(12, 1.8), p: [0, 0, 0.5], ease: 'smooth' }, { t: b(12, 2.0), p: [0, 0, 0.5] },
  // 头一道流光穿过来，懒懒让半步
  { t: b(12, 2.5), p: [0.55, 0.3, 0.45], ease: 'smooth' }, { t: b(13), p: [0.4, 0.2, 0.3], ease: 'smooth' },
  // 边挨砍边挪，不躲，慢悠悠换地方
  { t: b(13, 1.6), p: [-0.5, 0.7, 0.25], ease: 'smooth' }, { t: b(13, 3), p: [-1.1, 0.2, 0.35], ease: 'smooth' }, { t: b(14), p: [-0.7, -0.6, 0.3], ease: 'smooth' },
  { t: b(14, 1.8), p: [0.3, -0.3, 0.3], ease: 'smooth' }, { t: b(14, 3.6), p: [0.7, 0.5, 0.35], ease: 'smooth' }, { t: b(15, 0.8), p: [0, 0, 0.5], ease: 'smooth' }, { t: b(16), p: [0, 0, perch[2]], ease: 'smooth' },
] as const;
export const herAt = moveTrack(lift(herKeys.map((k) => ({ ...k, p: [px + k.p[0], py + k.p[1], k.p[2]] as V3 }))));

// ── 酒狐 ──
/** 被打飞以后落在西边六十多格外，在那儿觉醒 */
const wake = local([-14, -121, 0]);
const from = (p: V3, x: number, y: number, h: number): V3 => [p[0] + x, p[1] + y, p[2] + h];
/** 绕着这一刻的她 deg 度、r 格、比她的脚高 up */
const beside = (t: number, deg: number, r: number, up = 0): V3 => { const h = local(herAt(t)), o = around(deg, r); return [h[0] + o[0], h[1] + o[1], h[2] - groundY + up]; };

/** 追着冲那一小节，每一下绞碎东西在哪 */
export const chase = {
  first: [-47.2, 10.4, 1.5], skullsA: [-40.4, 9.2, 1.3], second: [-33.6, 5.9, 1.9], skullsB: [-27, 1.9, 1.4], giant: [-20.4, -1.4, 1.7],
} as const satisfies Record<string, V3>;
/** 流光从她身上穿过的四下：几时、往哪个方向、多快 */
export const passes = [
  { t: b(12, 2), v: [-24, 76, 6], up: 1 }, { t: b(12, 2.5), v: [22, -74, -30], up: 1.2 }, { t: b(12, 3), v: [-84, -14, 3], up: 0.9 }, { t: b(12, 3.5), v: [14, 56, 48], up: 0.8 },
] as const satisfies readonly { t: number; v: V3; up: number }[];
/** 最后那一下：从她背后穿过去 */
export const finalSec = b(15, 1);

const foxPasses: Pass[] = [
  // 2-01 从镜头左边冲进来，火里挨着烧砍两刀，被一把推飞
  { t: toDual.t, p: local(toDual.fox), v: [0, 0, 0] },
  { t: b(8, 0.7), p: from(local(toDual.fox), 0.2, -0.3, 0), v: [5, -6, 0] },
  { t: b(8, 1.7), p: [-3.1, 8.6, 0.1], v: [16, -28, 0] },
  { t: b(8, 2.5), p: [-1.35, 1.25, 0.12], v: [3, -4, 0] },
  { t: b(8, 3), p: [-1.6, 0.6, 0.16], v: [-1.5, 1, 0] },
  { t: b(8, 3.42), p: [-1.62, 0.7, 0.2], v: [-1.5, 1, 0] },
  { t: b(8, 3.52), p: [-2.7, 1.45, 0.7], v: [-46, 26, 10] },
  { t: b(8, 3.98), p: [-10.6, 5.9, 2.4], v: [-36, 20, 4] },
  // 2-02 落地往后滑住，拔第二把刀，被风托起来
  { t: b(9), p: from(wake, 1.9, -0.1, 0), v: [-9, 0.6, 0], cut: true },
  { t: b(9, 0.7), p: wake, v: [0, 0, 0] },
  { t: b(9, 0.98), p: wake, v: [0, 0, 1] },
  { t: b(9, 1.7), p: from(wake, 0, 0, 1.15), v: [0, 0, 0.6] },
  { t: b(9, 3.1), p: from(wake, 0.1, 0, 1.4), v: [0, 0, 0] },
  { t: b(9, 3.55), p: from(wake, -0.5, 0, 0.7), v: [0, 0, -2] },
  { t: b(9, 3.95), p: from(wake, 4.4, 0.4, 1.1), v: [32, 3, 2] },
  // 2-03 走一条 S，一路绞过去
  { t: b(10, 1), p: chase.first, v: [34, 2, 0] },
  { t: b(10, 1.5), p: chase.skullsA, v: [32, -11, 0] },
  { t: b(10, 2), p: chase.second, v: [31, -18, 5] },
  { t: b(10, 2.5), p: chase.skullsB, v: [31, -17, -2] },
  { t: b(10, 3), p: chase.giant, v: [30, -12, 0] },
  { t: b(10, 3.5), p: [-14, -3.4, 0.9], v: [29, -4, -1] },
  // 2-04 甲 大远景：一刀两断，从她头顶上翻过去；贴地掀倒对面那根；兜个急弯，迎着镜头炸掉近处这根
  { t: b(11, 0), p: from(post[0]!, 0, 0.35, 1.2), v: [30, 7, 21] },
  { t: b(11, 0.5), p: [-0.2, -1.9, 5], v: [40, -4, 0] },
  { t: b(11, 1), p: from(post[1]!, 0, 0.3, 0.7), v: [30, -3, -13] },
  { t: b(11, 1.36), p: [11.3, -2.9, 1.4], v: [2, 32, 5] },
  { t: b(11, 1.66), p: [6.6, 2.2, 1.9], v: [-40, 18, 0] },
  { t: b(11, 2), p: from(post[2]!, 0.1, 0, 1.3), v: [-10, 46, 1] },
  { t: b(11, 2.28), p: [-2.4, 14.6, 1.9], v: [-24, 52, 4] },
  // 乙 镜头跟在后面跑：切碎一根，贴着她身边绕过去，钻穿对面那根，盘着往天上走
  { t: b(11, 2.3), p: [-17, 18.4, 1.4], v: [30, -36, 0], cut: true },
  { t: b(11, 3), p: from(post[3]!, 0.1, 0.1, 1.2), v: [30, -28, 0] },
  { t: b(11, 3.5), p: [-1.75, -0.9, 1.5], v: [10, -38, 0] },
  { t: b(12, 0), p: from(post[4]!, 0, 0, 1.2), v: [2, -34, 8] },
  // 丙 从天上直直劈下来
  { t: b(12, 0.4), p: [4.6, -7, 5.2], v: [30, 34, 26] },
  { t: b(12, 0.74), p: from(post[5]!, -0.1, -0.1, 8.8), v: [2, 5, 4] },
  { t: b(12, 0.84), p: from(post[5]!, 0, 0, 8.7), v: [0, 0, -30] },
  { t: b(12, 1), p: from(post[5]!, 0, 0, 2.6), v: [0, 0, -100] },
  { t: b(12, 1.05), p: from(post[5]!, 0, 0, 0.1), v: [0, 0, 0] },
  { t: b(12, 1.45), p: from(post[5]!, 0.1, 0, 0.1), v: [0, 0, 0] },
  // 丁 四道流光，方向各不相同
  { t: b(12, 1.5), p: [4.6, -13.4, 1], v: [-14, 60, 2], cut: true },
  ...passes.map(({ t, v, up }): Pass => ({ t, p: beside(t, 0, 0.35, up), v: [...v] })),
  { t: b(12, 3.78), p: [-1.6, 5.4, 4.6], v: [-32, 6, 4] },
  // 2-05 近身，站位都绕着她走
  { t: b(13, 0), p: beside(b(13, 0), 128, 1.45, 0), v: [5, -5, -2] },
  { t: b(13, 0.5), p: beside(b(13, 0.5), 196, 1.4, 0), v: [4, 3, 0] },
  { t: b(13, 1), p: beside(b(13, 1), 160, 1.3, 0.1), v: [-1, 1, 0] },
  { t: b(13, 1.6), p: beside(b(13, 1.6), 148, 2.2, 0), v: [2, -6, 0] },
  { t: b(13, 2), p: beside(b(13, 2), 186, 1.3, 0), v: [6, -6, 1] },
  { t: b(13, 2.33), p: beside(b(13, 2.33), 226, 1.25, 0.4), v: [6, 2, 2.4] },
  { t: b(13, 2.67), p: beside(b(13, 2.67), 190, 1.3, 1), v: [-5, 6, 1.6] },
  { t: b(13, 3), p: beside(b(13, 3), 158, 1.35, 0.3), v: [1, 0, -3] },
  { t: b(13, 3.9), p: beside(b(13, 3.9), 156, 1.3, 0.1), v: [0, 1, 0] },
  { t: b(14, 0.3), p: beside(b(14, 0.3), 150, 1.5, 0.5), v: [2, -2, 7] },
  { t: b(14, 0.65), p: beside(b(14, 0.65), 150, 0.1, 2.5), v: [9, -5, 0] },
  { t: b(14, 1), p: beside(b(14, 1), -30, 1.15, 0.55), v: [2, -1, -6] },
  { t: b(14, 1.5), p: beside(b(14, 1.5), -42, 1.35, 0), v: [2, -1, 0] },
  // 乱斩：绕着她转一圈半，忽左忽右
  ...Array.from({ length: 8 }, (_, i): Pass => ({ t: b(14, 2 + i * 0.25), p: beside(b(14, 2 + i * 0.25), [70, 118, 176, 140, 214, 168, 96, 30][i]!, 1.3 + 0.12 * (i % 3), [0.1, 0.5, 0.1, 0.8, 0.2, 0.9, 0.3, 0.2][i]!) })),
  // 2-06 退到她背后九格，蓄住，从背后穿过去，一路滑到老远
  { t: b(15, 0.28), p: [8.6, 1.3, 0.3], v: [6, 0.5, 0] },
  { t: b(15, 0.62), p: [9.5, 1.3, 0], v: [0.6, 0, 0] },
  { t: b(15, 0.78), p: [9.3, 1.25, 0], v: [-20, -2, 0] },
  { t: finalSec, p: [1, 0.15, 0.25], v: [-90, -12, 0] },
  { t: b(15, 1.45), p: [-8.2, -2, 0.2], v: [-36, -10, -1] },
  { t: b(15, 2.4), p: [-14.1, -3.5, 0], v: [-7, -1.7, 0] },
  { t: toReveal.t, p: local(toReveal.fox), v: [0, 0, 0] },
];
export const foxAt = passTrack(foxPasses);
/** 直接换位置的时刻，拖尾、朝向不跨过去 */
export const foxCuts = foxPasses.filter((k) => k.cut).map((k) => k.t);

/** 打击停顿：砍中那几帧动作定住，再追回来 */
export const stops: readonly Stop[] = [
  [b(8, 2.5), 0.05], [b(8, 3), 0.045],
  [b(10, 1), 0.04], [b(10, 2), 0.045], [b(10, 3), 0.06],
  ...pillarPlan.map((p, i): Stop => [p.breakAt, [0.065, 0.05, 0.05, 0.05, 0.045, 0.08][i]!]),
  ...passes.map((p): Stop => [p.t, 0.04]),
  [b(13, 0), 0.045], [b(13, 0.5), 0.035], [b(13, 1), 0.06], [b(13, 2), 0.025], [b(13, 2.33), 0.025], [b(13, 2.67), 0.035],
  [b(13, 3), 0.05], [b(13, 3.33), 0.03], [b(13, 3.67), 0.03], [b(14, 1), 0.055], [b(14, 1.5), 0.05],
  [finalSec, 0.12],
];
/** 动作的钟：拖尾、旋风、镜头要跟着画面上真的在那儿的她 */
export const acting = actionClock(stops);
export const foxSeen: PosAt = (t) => foxAt(acting(t));
