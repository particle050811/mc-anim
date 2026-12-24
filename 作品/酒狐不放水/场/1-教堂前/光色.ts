// 教堂前这一场的光走到哪一步（纯数据）：开打时最亮，她张开结界以后火光旺起来、天更压，抽空那一小节近乎全黑，世界劈开以后星空的冷光照进来。天和灯怎么画在 地点/教堂外/天光.tsx。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { cageMoves, dimAt } from './全场.ts';
import { b } from './戏/交接.ts';
import { drainAt, openAt, slashAt } from './戏/世界斩.ts';

export type Mood = {
  /** 全场压暗几成 */
  dim: number;
  /** 天边和结界的火光多旺（0～1） */
  ember: number;
  /** 世界劈开以后，星空照进来几成（0～1） */
  star: number;
};
/** 抽空那一小节压到多黑：只剩天边一线暗红，人靠轮廓光 */
const blackout = 0.94;
/** 她头一回张开结界的时刻 */
const cagedFrom = cageMoves.find((m) => m.act === 'wear')?.t ?? Infinity;
const step = (t: number, from: number, sec: number) => smoothstep01(clamp01((t - from) / sec));
export const moodAt = (t: number): Mood => {
  const caged = step(t, cagedFrom, 0.7), silence = step(t, b(32), 0.2), open = t - openAt;
  // 出刀那两拍还黑着，只有白线亮；世界裂开的那一下光才回来：天边的火还在，裂口里的星光盖过它
  return { dim: 1 - (1 - dimAt(t)) * (1 - (open >= 0 ? blackout * Math.exp(-open * 7) : t >= slashAt ? blackout : Math.max(0.2 * caged, blackout * silence))), ember: lerp(0.3, 1, caged) * (open >= 0 ? lerp(1, lerp(0.7, 1, drainAt(t)), clamp01(open)) : 1), star: open >= 0 ? clamp01(open / 0.3) * lerp(0.7, 0.06, drainAt(t)) : 0 };
};
