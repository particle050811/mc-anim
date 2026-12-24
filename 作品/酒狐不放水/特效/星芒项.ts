// 打中那一刻炸开的金色长火星：从一点往外放射，又多又长又亮，照参考片（可灵那条 26～30 秒）里砍中的样子。画在 星芒.tsx。纯类型。坐标是场景坐标。
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

export type Starburst = {
  /** 几时炸（场里的秒）、从哪炸 */
  sec: number;
  at: V3;
  /** 主要往哪边喷；不给就四面八方 */
  dir?: V3;
  /** 1 = 普通一刀，2 = 满屏 */
  strength: number;
  /** 不给就是金橙色 */
  color?: Rgb;
  /** 整团往哪边漂（格/秒，很快慢下来）；不给就停在原地。追着跑砍出来的火星带着刀的冲劲，镜头又跟着人跑：停在原地的话镜头会从爆点里穿过去，满屏发白 */
  drift?: V3;
  seed: number;
};
