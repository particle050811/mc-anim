// 交手这一段谁几时在哪：节拍点和两个人的走位（纯数据、纯函数）。姿势、机位、特效都从这里取时刻和位置，不各写各的。
// 站位的规矩：前半场镜头在西边往东看，酒狐一直在画面右边、亚波伦在左边；翻过头顶以后酒狐落在东边，镜头换到南边往北看，左右还是这样，教堂在背后。
import type { V3 } from '@engine/core/坐标.ts';
import { moveTrack, type MoveKey } from '../轨.ts';
import { b, perch, toDual } from './交接.ts';
import { lift } from './小工具.ts';

/** 节拍点：招式、打中、柱子都踩在这些时刻上（场里的秒） */
export const cue = {
  /** 火球出手、被一刀两半 */
  fire: b(0, 2.2), split: b(1, 0),
  /** 飞剑拨开两把、骷髅头抽回去、炸在亚波伦身前 */
  flickA: b(1, 0.75), flickB: b(1, 1.2), bat: b(1, 2.5), skullBack: b(2, 0),
  /** 黑光束扫过来、滑铲、居合、燕返、杖尾戳 */
  beam: b(2, 0.55), slide: b(2, 0.7), iai: b(2, 2), swallow: b(2, 2.8), jab: b(2, 3.4),
  /** 蛛腿四下 */
  stabs: [b(3, 0), b(3, 0.33), b(3, 0.66), b(3, 1)] as const,
  /** 杖抡过来、从头顶翻过去、背后那一刀 */
  sweep: b(3, 1.5), over: b(3, 1.85), backCut: b(3, 3),
  /** 一掌推飞、拄杖、柱子从脚底下顶起来、跳劈没用 */
  blast: b(4, 0), stomp: b(4, 1), launch: b(4, 1.5), clang: b(4, 2.6),
  /** 看懂了；三根柱子 */
  realize: b(4, 3.1), pillarA: b(5, 0), pillarB: b(5, 1), pillarC: b(5, 2),
  /** 她升空、雨下来；起跳、踩四颗流星、到顶 */
  ascend: b(5, 2.2), leap: b(6, 0), steps: [b(6, 0.5), b(6, 1), b(6, 1.5), b(6, 2)] as const, apex: b(6, 3.4),
  /** 天上那一刀、砸地、她没了、砍空 */
  skyCut: b(7, 0), crash: b(7, 1.5), vanish: b(7, 2.6), hollow: b(7, 3),
} as const;

/** 三根柱子立在哪（离地 0）：A 在她南边、B 在西边、C 就在酒狐刹停的脚底下 */
export const pillarSpots = { a: [46.4, -119.6, 0] as V3, b: [35.6, -116.2, 0] as V3, c: [53.6, -112.8, 0] as V3 } as const;
/** 踩着往上的四颗流星（离地几格） */
export const stepSpots: readonly V3[] = [[36.5, -121.5, 5.2], [43.5, -123, 10], [49.4, -117.4, 14.6], [47.6, -110.8, 19]];

const herKeys: MoveKey[] = [
  { t: 0, p: [43.5, -101.6, 2.1] },
  { t: cue.fire - 0.3, p: [43.5, -101.6, 2.2], ease: 'smooth' },
  { t: cue.split, p: [44.6, -103.8, 1.9], ease: 'smooth' },
  { t: b(1, 1.6), p: [47.6, -106.4, 1.5], ease: 'smooth' },
  { t: b(1, 3.2), p: [43.6, -109.4, 1.3], ease: 'smooth' },
  { t: cue.skullBack, p: [43.5, -109.6, 1.2], ease: 'linear' },
  { t: cue.skullBack + 0.16, p: [43.2, -108.2, 0.9], ease: 'fling' },
  { t: cue.iai - 0.12, p: [43.2, -110.9, 0.35], ease: 'smooth' },
  { t: cue.iai, p: [43.2, -111, 0.3], ease: 'linear' },
  { t: cue.iai + 0.3, p: [42.6, -109.7, 0.15], ease: 'fling' },
  { t: cue.swallow, p: [43.5, -109.9, 0.2], ease: 'smooth' },
  { t: cue.jab, p: [42.9, -110.9, 0.25], ease: 'smooth' },
  { t: cue.stabs[3], p: [42.3, -112.4, 0.3], ease: 'linear' },
  { t: cue.sweep, p: [42.4, -112.5, 0.2], ease: 'smooth' },
  { t: cue.backCut, p: [42.3, -112.4, 0.15], ease: 'linear' },
  { t: cue.backCut + 0.2, p: [40.9, -113.2, 0.25], ease: 'fling' },
  { t: cue.blast - 0.05, p: [42.4, -112.4, 0.3], ease: 'smooth' },
  { t: cue.stomp - 0.15, p: [42.6, -112.3, 0.7], ease: 'smooth' },
  { t: cue.stomp, p: [42.6, -112.3, 0], ease: 'drop' },
  { t: cue.realize, p: [42.6, -112.3, 0] },
  { t: cue.pillarA, p: [43, -111.6, 0.7], ease: 'smooth' },
  { t: cue.pillarB, p: [43.6, -110.4, 1.2], ease: 'smooth' },
  { t: cue.pillarC, p: [44.2, -110.2, 1.4], ease: 'smooth' },
  { t: cue.pillarC + 0.12, p: [43.9, -109.6, 1.6], ease: 'fling' },
  { t: cue.leap, p: [43.5, -112, 15], ease: 'fling' },
  { t: b(6, 1.4), p: [42.6, -112.8, 16.4], ease: 'smooth' },
  { t: cue.steps[3], p: [43.6, -112.4, 16.6], ease: 'smooth' },
  { t: cue.skyCut - 0.04, p: [43.5, -112.4, 16.2], ease: 'smooth' },
  { t: cue.skyCut, p: [43.5, -112.4, 16.1], ease: 'linear' },
  { t: cue.skyCut + 0.08, p: [43.5, -112.4, 15.4], ease: 'linear' },
  { t: cue.crash, p: [43.5, -112.6, 0.05], ease: 'linear' },
  { t: cue.vanish, p: [43.5, -112.6, 0.05] },
  { t: cue.vanish + 0.02, p: perch, cut: true },
];
const foxKeys: MoveKey[] = [
  { t: 0, p: [40, -171, 0] },
  { t: b(0, 1.2), p: [40, -171, 0] },
  { t: cue.split, p: [42.6, -147, 0], ease: 'linear', bow: 1 },
  { t: cue.flickB, p: [41.4, -134.4, 0], ease: 'linear', bow: -0.8 },
  { t: cue.bat - 0.05, p: [36.6, -127.2, 0], ease: 'linear', bow: 1.2 },
  { t: cue.bat + 0.14, p: [36.9, -126, 0], ease: 'linear' },
  { t: b(1, 3.6), p: [43.5, -125.4, 0], ease: 'dash', bow: 1.6 },
  { t: cue.slide, p: [45.6, -121.6, 0], ease: 'linear', bow: -0.6 },
  { t: cue.iai - 0.1, p: [43.5, -113.2, 0], ease: 'linear' },
  { t: cue.iai, p: [43.4, -112.7, 0], ease: 'linear' },
  { t: cue.iai + 0.14, p: [43.1, -112, 0], ease: 'fling' },
  { t: cue.swallow, p: [42.9, -111.4, 0], ease: 'smooth' },
  { t: cue.swallow + 0.12, p: [42.2, -111.4, 0], ease: 'fling' },
  { t: cue.jab, p: [41.9, -112.4, 0], ease: 'smooth' },
  { t: cue.stabs[0], p: [41.3, -112.9, 0], ease: 'fling' },
  { t: cue.stabs[1], p: [41.1, -113.4, 0], ease: 'fling' },
  { t: cue.stabs[2], p: [40.8, -113.8, 0], ease: 'fling' },
  { t: cue.stabs[3], p: [40.6, -114.1, 0], ease: 'fling' },
  { t: cue.sweep - 0.06, p: [41, -113.8, 0.2], ease: 'smooth' },
  { t: cue.over, p: [42.6, -112.3, 2.7], ease: 'fling' },
  { t: b(3, 2.45), p: [44.6, -111, 0], ease: 'drop' },
  { t: cue.backCut - 0.02, p: [44, -111.5, 0], ease: 'smooth' },
  { t: cue.backCut + 0.16, p: [43.4, -111.8, 0], ease: 'fling' },
  { t: cue.blast - 0.04, p: [43.8, -112, 0], ease: 'smooth' },
  { t: cue.blast, p: [44, -112.1, 0.1], ease: 'linear' },
  { t: cue.blast + 0.28, p: [51.6, -112.6, 0.4], ease: 'fling', hop: 1.1 },
  { t: cue.launch - 0.04, p: [pillarSpots.c[0], pillarSpots.c[1], 0], ease: 'fling' },
  { t: cue.launch + 0.02, p: [53.6, -112.8, 0.3], ease: 'linear' },
  { t: cue.launch + 0.22, p: [52.6, -112.8, 8.4], ease: 'fling' },
  { t: cue.clang, p: [44, -112.2, 1.1], ease: 'drop' },
  { t: cue.clang + 0.2, p: [44.9, -112.2, 0.9], ease: 'fling' },
  { t: cue.realize, p: [45.1, -112.3, 0], ease: 'drop' },
  { t: cue.realize + 0.2, p: [45.2, -112.5, 0], ease: 'smooth' },
  { t: cue.pillarA, p: [46.1, -118.9, 0], ease: 'drop' },
  { t: cue.pillarA + 0.14, p: [46.8, -122.6, 0], ease: 'fling' },
  { t: cue.pillarA + 0.27, p: [45.7, -121, 1.7], ease: 'smooth' },
  { t: cue.pillarB, p: [36, -116.4, 1.1], ease: 'drop' },
  { t: cue.pillarB + 0.16, p: [30.9, -114.2, 0], ease: 'fling' },
  { t: cue.pillarC - 0.2, p: [30.4, -114, 0] },
  { t: cue.pillarC, p: [31.4, -114, 0], ease: 'smooth' },
  { t: b(5, 3), p: [32.6, -115.4, 0], ease: 'smooth' },
  { t: cue.leap - 0.08, p: [33.4, -117.6, 0], ease: 'smooth' },
  { t: cue.leap, p: [33.6, -118, 0], ease: 'linear' },
  { t: cue.steps[0], p: stepSpots[0]!, ease: 'smooth', hop: 0.8 },
  { t: cue.steps[1], p: stepSpots[1]!, ease: 'smooth', hop: 1.1 },
  { t: cue.steps[2], p: stepSpots[2]!, ease: 'smooth', hop: 1.1 },
  { t: cue.steps[3], p: stepSpots[3]!, ease: 'smooth', hop: 1.1 },
  { t: cue.apex, p: [43.6, -113, 27], ease: 'fling' },
  { t: b(6, 3.65), p: [43.6, -113, 27.2], ease: 'smooth' },
  { t: cue.skyCut, p: [43.5, -113, 17.3], ease: 'drop' },
  { t: cue.skyCut + 0.08, p: [43.5, -113, 16.6], ease: 'linear' },
  { t: cue.crash, p: [43.5, -113.1, 0.6], ease: 'linear' },
  { t: cue.crash + 0.12, p: [43.5, -113.3, 0], ease: 'smooth' },
  { t: cue.vanish, p: [43.5, -113.5, 0], ease: 'smooth' },
  { t: cue.hollow, p: [43.4, -113, 0], ease: 'fling' },
  { t: toDual.t, p: toDual.fox, ease: 'smooth' },
];
export const herAt = moveTrack(lift(herKeys));
export const foxAt = moveTrack(lift(foxKeys));

/** 开场那颗大火球的球心：从杖尖出手，直奔酒狐，在她刀口上裂开 */
export const fireFrom: V3 = [44.9, -102.4, 10.9], fireTo: V3 = [42.6, -145.8, 8.35];
export const fireAt = (t: number): V3 => {
  const k = (t - cue.fire) / (cue.split - cue.fire);
  return [fireFrom[0] + (fireTo[0] - fireFrom[0]) * k, fireFrom[1] + (fireTo[1] - fireFrom[1]) * k, fireFrom[2] + (fireTo[2] - fireFrom[2]) * k + 1.6 * 4 * Math.min(1, k) * (1 - Math.min(1, k))];
};
