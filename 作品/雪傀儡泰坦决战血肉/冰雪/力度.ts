// 拍点上的一下重动作：先往反方向收，拍前猛甩，拍点上冲过头，再落回来站住。触手、举手、冰锥后缩、雪墙合拢都用它，力度才一致。
import { lerp, smoothstep } from '@engine/core/数学.ts';

export type SlamOptions = {
  /** 拍前多少秒开始收 */
  before?: number;
  /** 甩过去用几秒，正好在拍点到位 */
  strike?: number;
  /** 反方向收多少、冲过头多少（全程是 1） */
  wind?: number;
  over?: number;
  /** 冲过头以后几秒落回 */
  settle?: number;
};
/** 0 → 1：at 之前是 0（中间会收成负的），at 上到 1 + over，随后停在 1 */
export const slam = (film: number, at: number, { before = 0.34, strike = 0.1, wind = 0.22, over = 0.16, settle = 0.2 }: SlamOptions = {}) => {
  const t = film - at;
  if (t < -strike) return -wind * smoothstep(-before, -strike, t);
  if (t < 0) return lerp(-wind, 1 + over, ((t + strike) / strike) ** 1.6);
  return 1 + over * (1 - smoothstep(0, settle, t));
};
