// 大招（14:0～17:0）几个要紧的时刻，动作（大招.ts）和特效（大招-特效.ts）都从这里取，场里的秒。
import { b } from './交接.ts';

/** 14:0 起第几帧 */
export const at = (frame: number) => b(14) + frame / 60;
export const finaleBeats = {
  /** 收到杖尖、罩住 */
  gather: at(11), land: b(14, 2),
  /** 左手刀扎进地里、人开始往下掉、没了 */
  stab: b(14, 3), sink: at(84), gone: at(91),
  /** 开始攥、炸开 */
  squeeze: b(15) - 13 / 60, burst: b(15),
  /** 她背后裂开口子、当 */
  behind: at(104), clang: b(15, 1),
  /** 落地，全场定住，到入鞘为止 */
  freeze: b(15, 1.7),
  /** 左手刀轻轻入鞘、右手刀重重入鞘 */
  clickL: at(190), click: b(16),
  /** 两下扇翅膀把烟扇开 */
  fan: [at(251), at(267)],
} as const;
