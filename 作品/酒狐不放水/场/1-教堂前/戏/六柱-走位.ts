// 六柱这一段谁在哪（纯数据、纯函数）：酒狐几时经过哪、多快，六根柱子几时断、怎么断。时刻从本段第 0 帧数（at），踩拍子的几下写 b()。
// 亚波伦两脚钉在 perch 上，只转身子，所以没有她的走位。坐标是场景坐标，高写离地几格。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite } from '@engine/core/数学.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { PosAt } from '../轨.ts';
import { b, onGround, perch, ringSpots, starts } from './交接.ts';
import { ringPillars } from './诱饵.ts';
import { toRing } from './抽刀.ts';
import { slowMotion } from './慢放.ts';
import { norm } from './小工具.ts';

/** 本段第 f 帧是场里的第几秒 */
export const at = (f: number) => starts.ring + f / 60;
/** 要紧的几下。迅冲斩穿过第一、二根 passes；断的时刻照定稿，第一、二根一起错开 */
export const cue = {
  rockA: at(13), rockB: at(25),
  passA: at(24), passB: at(30), first: b(12, 0.6),
  beam: at(50), lift: at(70), third: b(12, 2),
  clap: at(91), twister: at(95), waves: b(12, 3.2), split: at(117), fourth: b(12, 3.6),
  toss: b(13, 0.4), stuck: b(13, 0.9), step: at(157), grab: at(163), last: b(13, 2),
  face: b(13, 2.7),
} as const;
/** 末两根一起断的慢放：蹬着断桩腾起来时慢下来，最高点最慢，压到底那一下已经快回到原速 */
export const slow = slowMotion({ from: at(158), slowest: at(175), to: at(186), low: 0.24 });
/** 场里第 f 帧折成动作的秒：慢放以后的关键点照样按场里的帧数写 */
export const act = (f: number) => slow.act(at(f));

/** 几时经过哪、那一刻往哪走多快（格/秒）；不写快慢就照前后两点匀出来 */
type Pass = { t: number; p: V3; v?: V3 };
/** 过点的路线：两点之间三次埃尔米特，过点不停、不拐硬弯 */
export const passTrack = (list: readonly Pass[]): PosAt => {
  const passes = list.map((x, i) => { const a = list[Math.max(0, i - 1)]!, z = list[Math.min(list.length - 1, i + 1)]!; return { ...x, v: x.v ?? ([0, 1, 2].map((j) => (z.p[j]! - a.p[j]!) / (z.t - a.t)) as V3) }; });
  return (t) => {
    let i = 0;
    while (i + 1 < passes.length && passes[i + 1]!.t <= t) i++;
    const a = passes[i]!, z = passes[i + 1];
    if (!z || t <= a.t) return onGround(a.p);
    const h = z.t - a.t, k = clamp01((t - a.t) / h), on = (j: 0 | 1 | 2) => hermite(a.p[j], a.v[j] * h, z.p[j], z.v[j] * h, k);
    return onGround([on(0), on(1), Math.max(0, on(2))]);
  };
};
const [p1, p2, p3, p4, p5, p6] = ringSpots as unknown as readonly [V3, V3, V3, V3, V3, V3];
export const spots = { p1, p2, p3, p4, p5, p6 } as const;
/** 火龙卷立在第四根前头，正挡着酒狐 */
export const twisterSpot: V3 = [60.1, -137.1, 0];
export const foxAt: PosAt = slow.play(passTrack([
  { t: starts.ring, p: toRing.fox, v: [34.5, -5.9, 0] },
  { t: at(12), p: [27.3, -126, 0.35], v: [58, -20, 0] },
  { t: cue.passA, p: [40.2, -132.9, 0.35], v: [80, -56, 0] },
  { t: cue.passB, p: [49, -140, 0.25], v: [66, -46, 0] },
  { t: at(39), p: [53.3, -142.5, 0], v: [14, -5, 0] },
  { t: at(51), p: [54.7, -142.55, 0], v: [4, 1.6, 0] },
  { t: at(65), p: [59.9, -139.8, 0], v: [8, 11, 0] },
  { t: at(71), p: [60.35, -138.9, 0], v: [0, 1, 0] },
  { t: at(77), p: [59.7, -138.95, 0], v: [-1, -0.2, 0] },
  { t: at(84), p: [59.55, -139, 0], v: [-0.5, -0.2, 0] },
  // 龙卷在脚边立起来（95）才往左后闪开：早一步就正好挡住她合掌
  { t: at(94), p: [59.05, -139.15, 0], v: [-2, -1.2, 0] },
  { t: at(103), p: [56.05, -141.1, 0], v: [-6, -2.5, 0] },
  { t: at(109), p: [55.9, -141.15, 0], v: [0.5, 0.5, 0] },
  { t: at(115), p: [56.3, -140.85, 0], v: [3, 2.5, 0] },
  { t: at(125), p: [56.5, -140.65, 0], v: [3, 2.5, 0] },
  { t: at(135), p: [59.9, -137.3, 0.2], v: [20, 19, 0] },
  { t: cue.toss, p: [61.2, -135.8, 0], v: [3, 4, 0] },
  { t: at(151), p: [61.8, -135, 0.2], v: [7, 6, 5] },
  { t: cue.step, p: [62.75, -134, 0.95], v: [2, 12, 4] },
  { t: act(161), p: [62.75, -132.9, 1.8] },
  { t: act(172), p: [62.7, -129.1, 4.25] },
  { t: act(177), p: [62.85, -128.1, 4.1] },
  { t: cue.last - slow.late, p: [63.05, -127.35, 0.1], v: [3, 1, -26] },
  { t: act(190), p: [63.25, -127.3, 0], v: [4, 0, 0] },
  { t: act(202), p: [64.6, -127.3, 0], v: [10, 0.4, 0] },
  { t: act(218), p: [68.6, -126.6, 0], v: [13, -1, 0] },
  { t: starts.finale - slow.late, p: [69.5, -127.4, 0], v: [-2, -2, 0] },
]));

/** 每根几时断、怎么断 */
export const breaks = [
  { breakAt: cue.first, breakDir: norm([16, -12.6, 0]), style: 'slice', stump: 0.8 },
  { breakAt: cue.first, breakDir: norm([16, -12.6, 0]), style: 'dice' },
  { breakAt: cue.third, breakDir: norm([0.05, 1, 0]), style: 'pierce', stump: 0.8 },
  { breakAt: cue.fourth, breakDir: norm([5.9, 7.6, 0]), style: 'split', strips: [0, 0.09, 0.17] },
  { breakAt: cue.last, breakDir: norm([0.4, 1, 0]), style: 'burst' },
  { breakAt: cue.last, breakDir: norm([1, 0.5, 0]), style: 'split' },
] as const satisfies readonly Pick<Pillar, 'breakAt' | 'breakDir' | 'style' | 'stump' | 'strips'>[];
/** 第六根的两半倒得比常速快：这一镜在断了 18 帧以后就切走，照原速倒观众看不见它裂开 */
const hasty = 2.1, splitClock: Pillar['clock'] = { act: (t) => slow.act(t) * hasty, real: (a) => slow.real(a / hasty) };
/** 从地里顶出来那一下归「诱饵」（9:1），这里只给断的时刻和断法；末两根断在慢放里，碎块跟着慢 */
// 第一根的上半截正好杵在 大招 末两镜、看穿 头一镜的酒狐和她中间：满屏斩线那一刀切镜时一起扫掉
export const pillars: readonly Pillar[] = ringPillars(breaks).map((p, i) => (p.breakAt === cue.last ? { ...p, clock: p.style === 'split' ? splitClock : slow } : i === 0 ? { ...p, clearAt: b(15, 3) } : p));
export const her = onGround(perch);
