// 交手这一段谁几时在哪：节拍点和两个人的走位（纯数据、纯函数）。姿势、机位、特效都从这里取时刻和位置，不各写各的。
// 打着跑、跑着打：她往西退着放法术，酒狐一路追；贴身以后她把酒狐往东压回来；挨一掌飞回西边；最后踩着流星一路往东，打回场中央。
// 镜头大多在南边往北看：翻过她头顶以前酒狐在画面右边，以后在左边。
import type { V3 } from '@engine/core/坐标.ts';
import { moveTrack, type MoveKey } from '../轨.ts';
import { b, perch, toDual } from './交接.ts';
import { groundY, lift } from './小工具.ts';
import type { Stop } from './类型.ts';

/** 节拍点：招式、打中、柱子都踩在这些时刻上（场里的秒） */
export const cue = {
  /** 火球出手、被一刀两半 */
  fire: b(0, 2.2), split: b(1, 0),
  /** 拨开两把飞剑、躲开一道雷、骷髅头抽回去、炸在亚波伦身前 */
  flickA: b(1, 1), flickB: b(1, 1.5), bolt: b(1, 2), bat: b(1, 2.5), skullBack: b(2, 0),
  /** 黑光束扫过来、滑铲；居合、燕返、平突；杖尾戳 */
  beam: b(2, 0.5), slide: b(2, 0.7), iai: b(2, 2), swallow: b(2, 2.5), poke: b(2, 3), jab: b(2, 3.5),
  /** 蛛腿四下 */
  stabs: [b(3, 0), b(3, 0.33), b(3, 0.66), b(3, 1)] as const,
  /** 杖抡过来、从头顶翻过去、背后那一刀 */
  sweep: b(3, 1.5), over: b(3, 2), backCut: b(3, 3),
  /** 一掌推飞、拄杖、柱子从脚底下顶起来、切到她正面看链子一条条搭上、跳劈没用 */
  blast: b(4, 0), stomp: b(4, 1), launch: b(4, 1.25), linked: b(4, 1.6), clang: b(4, 2.5),
  /** 看懂了；三根柱子，打第三根的两道刀气几时出手 */
  realize: b(4, 3), pillarA: b(5, 0), pillarB: b(5, 1), waves: [b(5, 1.42), b(5, 1.7)] as const, pillarC: b(5, 2.25),
  /** 她升空、雨下来；起跳、踩四颗流星（半路切开一颗小的）、到顶 */
  ascend: b(5, 3), leap: b(6, 0), steps: [b(6, 0.5), b(6, 1), b(6, 1.5), b(6, 2)] as const, airCut: b(6, 1.27), apex: b(6, 3.3),
  /** 天上那一刀、砸地、她没了、砍空 */
  skyCut: b(7, 0), crash: b(7, 1.5), vanish: b(7, 2.6), hollow: b(7, 3),
} as const;

/** 三根柱子立在哪（离地 0）：A 在她西南边，B 就在酒狐刹停的脚底下，C 在她正背后 */
export const pillarSpots = { a: [6.6, -126.4, 0] as V3, b: [1.6, -118, 0] as V3, c: [26.6, -118.7, 0] as V3 } as const;
/** 踩着往上的四颗流星（离地几格） */
export const stepSpots: readonly V3[] = [[22, -118.4, 5.2], [29.2, -119.6, 9.8], [35.8, -117.6, 14.4], [40.8, -113.6, 18.8]];

const herKeys: MoveKey[] = [
  { t: 0, p: [43.5, -101.6, 2.1] },
  { t: cue.fire - 0.3, p: [43.5, -101.6, 2.2], ease: 'smooth' },
  { t: cue.split, p: [45.6, -107.6, 2.1], ease: 'smooth' },
  // 迎着扑下来，看见酒狐冲过来了，折向西边退着放
  { t: cue.flickA, p: [44.4, -117.4, 1.8], ease: 'linear' },
  { t: cue.flickB, p: [40.8, -120.6, 1.6], ease: 'linear' },
  { t: cue.bat, p: [31.4, -121.2, 1.1], ease: 'linear' },
  { t: cue.skullBack, p: [18.8, -120.6, 0.6], ease: 'linear' },
  { t: cue.skullBack + 0.17, p: [15.6, -120.4, 0.5], ease: 'fling' },
  { t: cue.iai - 0.1, p: [9, -120, 0.12], ease: 'smooth', hop: 0.95 },
  { t: cue.iai, p: [8.5, -120, 0.03], ease: 'linear' },
  { t: cue.swallow, p: [5.5, -119.8, 0.06], ease: 'fling' },
  { t: cue.poke, p: [3.7, -119.6, 0.15], ease: 'smooth' },
  { t: cue.jab, p: [3.5, -119.5, 0.2], ease: 'smooth' },
  // 反过来压着酒狐往东打
  { t: cue.stabs[0], p: [5, -119.4, 0.25], ease: 'smooth' },
  { t: cue.stabs[3], p: [11.4, -119, 0.3], ease: 'linear' },
  { t: cue.sweep, p: [12.8, -118.8, 0.2], ease: 'smooth' },
  { t: cue.backCut, p: [13.6, -118.6, 0.15], ease: 'smooth' },
  { t: cue.backCut + 0.2, p: [17.4, -118.4, 0.25], ease: 'fling' },
  { t: cue.blast - 0.05, p: [16.9, -118.4, 0.02], ease: 'smooth' },
  { t: cue.stomp - 0.15, p: [16.2, -118.2, 0.8], ease: 'smooth' },
  { t: cue.stomp, p: [16.2, -118.2, 0], ease: 'drop' },
  { t: cue.pillarC - 0.14, p: [16.2, -118.2, 0] },
  // 刀气擦着身边过去，她往旁边让了半步
  { t: cue.pillarC - 0.03, p: [16.1, -119, 0.1], ease: 'smooth' },
  { t: cue.ascend, p: [16.3, -119, 0.15], ease: 'smooth' },
  { t: cue.ascend + 0.2, p: [18.6, -117.9, 6.6], ease: 'fling' },
  { t: cue.leap, p: [23, -116.8, 10], ease: 'linear' },
  { t: cue.steps[2], p: [38, -112.6, 16.2], ease: 'smooth' },
  { t: b(6, 2.8), p: [43.6, -113.2, 16.4], ease: 'smooth' },
  { t: cue.skyCut, p: [43.5, -113.5, 16.1], ease: 'smooth' },
  { t: cue.skyCut + 0.08, p: [43.5, -113.5, 15.4], ease: 'linear' },
  { t: cue.crash, p: [43.5, -114.2, 0.05], ease: 'linear' },
  { t: cue.vanish, p: [43.5, -114.2, 0.05] },
  { t: cue.vanish + 0.02, p: perch, cut: true },
];
export const herAt = moveTrack(lift(herKeys));
/** 贴身的时候按她站的地方算：往东、往北几格，离地几格 */
const beside = (t: number, east: number, north: number, up = 0): V3 => { const p = herAt(t); return [p[0] + east, p[1] + north, up]; };

const foxKeys: MoveKey[] = [
  { t: 0, p: [66, -171, 0] },
  { t: b(0, 0.9), p: [66, -171, 0] },
  { t: cue.split, p: [57, -144, 0], ease: 'linear', bow: 1 },
  { t: cue.flickA, p: [52.4, -132.4, 0], ease: 'linear', bow: -0.6 },
  { t: cue.flickB, p: [48.6, -127.6, 0], ease: 'linear', bow: 0.3 },
  // 往南一闪躲开落雷，再折回来
  { t: cue.bolt, p: [44.6, -125.8, 0], ease: 'linear', bow: 0.6 },
  { t: cue.bat - 0.04, p: [41.2, -123.4, 0], ease: 'linear', bow: -0.5 },
  { t: cue.bat + 0.1, p: [39.8, -122.9, 0], ease: 'linear' },
  { t: cue.skullBack, p: [28.4, -121.9, 0], ease: 'dash', bow: 0.8 },
  { t: cue.slide, p: [20.8, -121.6, 0], ease: 'linear', bow: -0.4 },
  { t: cue.iai - 0.1, p: beside(cue.iai - 0.1, 1.95, -0.55), ease: 'linear' },
  { t: cue.iai, p: beside(cue.iai, 1.55, -0.3), ease: 'linear' },
  { t: cue.swallow, p: beside(cue.swallow, 1.5, -0.1), ease: 'fling' },
  { t: cue.poke, p: beside(cue.poke, 1.75, -0.1), ease: 'smooth' },
  { t: cue.jab, p: beside(cue.jab, 2, -0.1), ease: 'smooth' },
  // 蛛腿一下一下顶过来，每格一下退两格多
  { t: cue.stabs[0], p: beside(cue.stabs[0], 2.35, -0.1), ease: 'fling' },
  { t: cue.stabs[1], p: beside(cue.stabs[1], 2.35, -0.3), ease: 'fling' },
  { t: cue.stabs[2], p: beside(cue.stabs[2], 2.35, 0.2), ease: 'fling' },
  { t: cue.stabs[3], p: beside(cue.stabs[3], 2.35, -0.1), ease: 'fling' },
  { t: cue.sweep - 0.05, p: beside(cue.sweep, 1.9, -0.1, 0.25), ease: 'smooth' },
  { t: cue.over, p: beside(cue.over, 0.1, 0, 2.7), ease: 'fling' },
  { t: b(3, 2.5), p: beside(b(3, 2.5), -2, -0.1), ease: 'drop' },
  { t: cue.backCut, p: beside(cue.backCut, -1.5, -0.1), ease: 'smooth' },
  { t: cue.backCut + 0.18, p: beside(cue.backCut + 0.18, -1.9, -0.1), ease: 'fling' },
  { t: cue.blast, p: beside(cue.blast, -1.02, -0.1, 0.32), ease: 'smooth' },
  // 一掌飞出去十来格，刀钉在地上拖着刹停，正停在 B 柱要冒出来的地方
  { t: cue.blast + 0.25, p: [4.4, -118.2, 0.2], ease: 'linear', hop: 1.1 },
  { t: cue.launch - 0.03, p: [pillarSpots.b[0], pillarSpots.b[1], 0], ease: 'fling' },
  { t: cue.launch + 0.02, p: [1.6, -118, 0.3], ease: 'linear' },
  { t: cue.launch + 0.12, p: [1.9, -118, 3.6], ease: 'linear' },
  // 到顶时已经快到她头顶了，几乎是直直砸下来：镜头正对着她，平着飞过来会从镜头边上贴脸掠过去
  { t: cue.launch + 0.36, p: [13.6, -119.3, 8.2], ease: 'fling' },
  // 绕到她南边落刀：正西那条紫线不会压在身上
  { t: cue.clang, p: beside(cue.clang, -0.4, -1.45, 0.75), ease: 'drop' },
  { t: cue.clang + 0.14, p: beside(cue.clang, -1.1, -3.4, 0.6), ease: 'fling' },
  { t: cue.realize - 0.03, p: beside(cue.clang, -1.3, -4.1), ease: 'drop' },
  { t: cue.pillarA - 0.2, p: beside(cue.clang, -1.6, -4.4), ease: 'smooth' },
  { t: cue.pillarA, p: [7.6, -125.4, 0], ease: 'drop' },
  { t: cue.pillarA + 0.12, p: [3.4, -128.2, 0], ease: 'fling' },
  { t: cue.pillarA + 0.22, p: [5.2, -126.8, 1.8], ease: 'smooth' },
  { t: cue.pillarB, p: [1.7, -118.3, 1.1], ease: 'linear' },
  { t: cue.pillarB + 0.14, p: [-1.4, -113.6, 0], ease: 'fling' },
  { t: b(5, 2), p: [-1, -113.8, 0], ease: 'smooth' },
  { t: cue.pillarC, p: [-0.4, -114.2, 0], ease: 'smooth' },
  { t: cue.leap - 0.07, p: [14.6, -117, 0], ease: 'linear', bow: -1.2 },
  { t: cue.leap, p: [15.6, -117.2, 0], ease: 'linear' },
  { t: cue.steps[0], p: stepSpots[0]!, ease: 'linear', hop: 0.7 },
  { t: cue.steps[1], p: stepSpots[1]!, ease: 'linear', hop: 0.8 },
  { t: cue.steps[2], p: stepSpots[2]!, ease: 'linear', hop: 0.8 },
  { t: cue.steps[3], p: stepSpots[3]!, ease: 'linear', hop: 0.8 },
  // 从她头顶上翻过去，到她北边转过身来往下劈
  { t: cue.apex, p: [43.6, -112.4, 25.6], ease: 'fling' },
  { t: b(6, 3.6), p: [43.6, -112.3, 25.8], ease: 'smooth' },
  { t: cue.skyCut, p: [43.5, -112.4, 17.2], ease: 'drop' },
  { t: cue.skyCut + 0.08, p: [43.5, -112.5, 16.5], ease: 'linear' },
  { t: cue.crash, p: [43.5, -113.05, 0.35], ease: 'linear' },
  { t: cue.crash + 0.1, p: [43.5, -113.1, 0], ease: 'smooth' },
  { t: cue.vanish, p: [43.5, -113.1, 0] },
  { t: cue.hollow, p: [43.4, -113.9, 0], ease: 'fling' },
  { t: toDual.t, p: toDual.fox, ease: 'smooth' },
];
export const foxAt = moveTrack(lift(foxKeys));

/** 开场那颗大火球的球心：从杖尖出手，直奔酒狐，在她刀口上裂开；裂开以后还照原来的方向往前冲 */
export const fireFrom: V3 = [43.2, -103, 10.7], fireTo: V3 = [56.4, -142.7, groundY + 1.35];
export const fireAt = (t: number): V3 => {
  const k = (t - cue.fire) / (cue.split - cue.fire), up = Math.min(1, k);
  return [fireFrom[0] + (fireTo[0] - fireFrom[0]) * k, fireFrom[1] + (fireTo[1] - fireFrom[1]) * k, fireFrom[2] + (fireTo[2] - fireFrom[2]) * Math.min(1.1, k) + 5.6 * up * (1 - up)];
};
/** 骷髅头：从杖尖飞过来，在酒狐刀背上挨一下，原路回去炸在她合拢的蛛腿上 */
export const skullFrom = cue.bat - 0.3;
export const skullAt = (t: number): V3 => {
  const meet = foxAt(cue.bat), away = herAt(skullFrom), home = herAt(cue.skullBack), at: V3 = [meet[0] - 1.5, meet[1] + 0.36, meet[2] + 0.92];
  const [from, to, k] = t < cue.bat ? [[away[0] + 1.12, away[1] - 1.01, away[2] + 1.44] as V3, at, (t - skullFrom) / (cue.bat - skullFrom)] : [at, [home[0] + 0.85, home[1] - 0.1, home[2] + 1] as V3, (t - cue.bat) / (cue.skullBack - cue.bat)], x = Math.min(1, Math.max(0, k));
  return [from[0] + (to[0] - from[0]) * x, from[1] + (to[1] - from[1]) * x, from[2] + (to[2] - from[2]) * x + (t < cue.bat ? 0 : 0.9 * 4 * x * (1 - x))];
};
/** 所有打中停顿：[几时、定住几秒]。动作和跟拍的镜头走同一只钟 */
export const stops: readonly Stop[] = [[cue.split, 0.05], [cue.iai, 0.08], [cue.backCut, 0.07], [cue.blast, 0.06], [cue.clang, 0.09], [cue.skyCut, 0.12]];
