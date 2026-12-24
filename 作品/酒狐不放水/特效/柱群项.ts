// 她立在地面上的黑曜石柱：柱子在，她就打不动，每根有一条紫线连着她。用户 12-23：「上面肯定也放了好几个，只不过在战斗过程中被狠狠打烂了」。
// 几时升起、几时挨刀、怎么碎由各段的戏排；这里是数据，和跟着每根自动来的震屏、灯、烟、掀花瓣（全场.ts 一并收走，段里不用再写）。画在 柱群.tsx。坐标是场景坐标。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { dustJet, dustRing, type Puff } from '@库/特效/烟尘计划.ts';
import type { Impact } from '@库/特效/震屏.ts';
import type { Gust } from './花瓣项.ts';

/** 怎么碎：slice 斜着一刀两断，上半截滑下来砸地；burst 整根炸开；pierce 拦腰打穿，上半截塌下来；topple 连根掀倒，摔碎；split 竖着从顶劈到底，两半往两边倒；dice 横着连切，一片片错开滑下来 */
export type PillarBreak = 'slice' | 'burst' | 'pierce' | 'topple' | 'split' | 'dice';
export type Pillar = {
  /** 底面中心，z 就是基岩顶面 */
  at: V3;
  /** 几时开始从地里顶出来（场里的秒）、顶多久 */
  riseAt: number;
  riseSec?: number;
  /** 砍了没断的那几下：每下多一道裂纹、抖一下 */
  chips?: readonly number[];
  /** 几时碎；不给就一直立着 */
  breakAt?: number;
  /** 那一刀往哪边走，碎块跟着往那边飞；split 的两半往它的左右倒 */
  breakDir?: V3;
  style?: PillarBreak;
  /** 碎了以后留多高的断桩（格），断口一列高一列低；不给就按碎法自己的，都不到一格。连根掀倒、竖着劈开的不用给 */
  stump?: number;
  /** split 不对半劈，顺着刀竖着切成三条，一条接一条倒下来：每条几时松开（从碎的那一刻起几秒，左、中、右） */
  strips?: readonly [number, number, number];
  /** 从这一刻起断桩和碎块都不画了：挡着后面的戏，趁切镜清场 */
  clearAt?: number;
  /** 碎的时候走哪只钟：慢放里碎的给 slowMotion（戏/慢放.ts）的返回值，碎块、线头、落地的时刻一起慢，火星照飘。不给就按场里的秒 */
  clock?: { /** 场里的秒 → 动作的秒 */ act: (t: number) => number; /** 反过来 */ real: (a: number) => number };
  seed: number;
};
/** 顶出来几成 */
export const risenAt = (p: Pillar, sec: number) => easeOutCubic(clamp01((sec - p.riseAt) / (p.riseSec ?? 0.35)));
/** 这一刻还护着她的有几根（紫线还连着） */
export const standingAt = (items: readonly Pillar[], sec: number) => items.filter((p) => sec >= p.riseAt && (p.breakAt === undefined || sec < p.breakAt)).length;

const grit = [0.2, 0.15, 0.25] as const;
const chest = (p: Pillar, h: number): V3 => [p.at[0], p.at[1], p.at[2] + h];
/** 上半截砸到地上的时刻（碎的那一刻往后几秒） */
export const fallSec: Record<PillarBreak, number> = { slice: 0.44, burst: 0, pierce: 0.5, topple: 0.52, split: 0.62, dice: 0.3 };

/** 碎了几秒，还没碎是负的；上半截砸到地上是场里的第几秒。写了 clock 的都照那只钟 */
export const brokenFor = (p: Pillar, sec: number): number => (p.breakAt === undefined ? -1 : p.clock ? p.clock.act(sec) - p.clock.act(p.breakAt) : sec - p.breakAt);
export const landsAt = (p: Pillar): number => { const from = p.breakAt ?? 0, fall = fallSec[p.style ?? 'burst']; return p.clock ? p.clock.real(p.clock.act(from) + fall) : from + fall; };

export const pillarPuffs = (items: readonly Pillar[]): Puff[] => items.flatMap((p) => {
  const floor = p.at[2], style = p.style ?? 'burst', d = p.breakDir ?? [1, 0, 0], drop = p.breakAt === undefined ? 0 : landsAt(p);
  return [
    ...dustRing({ sec: p.riseAt, at: p.at, radius: 2.2, height: 0.8, count: 16, color: [...grit], floor, seed: p.seed }),
    ...(p.breakAt === undefined ? [] : [
      ...dustJet({ sec: p.breakAt, at: chest(p, 1.5), dir: d, speed: 9, count: 12, cone: 0.7, size: 0.5, life: 0.9, color: [...grit], floor, seed: p.seed + 1, alpha: 0.5 }),
      ...(style === 'burst' ? [] : dustRing({ sec: drop, at: style === 'split' ? p.at : [p.at[0] + d[0] * 1.4, p.at[1] + d[1] * 1.4, floor], radius: 2.6, height: 0.9, count: 20, color: [...grit], floor, seed: p.seed + 2 })),
    ]),
  ];
});
export const pillarImpacts = (items: readonly Pillar[]): Impact[] => items.flatMap((p) => [
  { sec: p.riseAt, strength: 0.008, durationSec: 0.3 },
  ...(p.breakAt === undefined ? [] : [{ sec: p.breakAt, strength: 0.016, durationSec: 0.35 }, { sec: landsAt(p), strength: 0.01, durationSec: 0.25 }]),
]);
export const pillarGusts = (items: readonly Pillar[]): Gust[] => items.flatMap((p): Gust[] => [
  { sec: p.riseAt, at: p.at, radius: 3.2, power: 0.45, kind: 'ring' },
  ...(p.breakAt === undefined ? [] : [{ sec: landsAt(p), at: p.at, radius: 5, power: 0.6, kind: 'ring' as const, dir: p.breakDir }]),
]);
/** 顶出来和碎掉那一下的紫光 */
export const pillarLights = (items: readonly Pillar[], sec: number): FxLight[] => items.flatMap((p) => {
  const glow = (at: number, peak: number, decay: number, h: number): FxLight[] => (sec < at || sec > at + decay * 5 ? [] : [{ at: chest(p, h), color: '#a04cff', intensity: peak * Math.exp(-(sec - at) / decay), distance: 11 }]);
  return [...glow(p.riseAt, 22, 0.16, 0.5), ...(p.breakAt === undefined ? [] : glow(p.breakAt, 60, 0.09, 1.7))];
});
