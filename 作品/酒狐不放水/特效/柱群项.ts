// 她立在地面上的黑曜石柱：柱子在，她就打不动，每根有一条紫线连着她。用户 12-23：「上面肯定也放了好几个，只不过在战斗过程中被狠狠打烂了」。
// 几时升起、几时挨刀、怎么碎由各段的戏排，这里是数据和每一刻的状态（纯函数），画在 柱群.tsx。坐标是场景坐标。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';

/** 怎么碎：slice 斜着一刀两断，上半截滑下来砸地；burst 整根炸开；pierce 拦腰打穿，上半截塌下来；topple 连根掀倒，摔碎 */
export type PillarBreak = 'slice' | 'burst' | 'pierce' | 'topple';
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
  /** 那一刀往哪边走，碎块跟着往那边飞 */
  breakDir?: V3;
  style?: PillarBreak;
  seed: number;
};
/** 顶出来几成 */
export const risenAt = (p: Pillar, sec: number) => easeOutCubic(clamp01((sec - p.riseAt) / (p.riseSec ?? 0.35)));
/** 这一刻还护着她的有几根（紫线还连着） */
export const standingAt = (items: readonly Pillar[], sec: number) => items.filter((p) => sec >= p.riseAt && (p.breakAt === undefined || sec < p.breakAt)).length;
