// 带火的陨石：黑石头里透着熔岩的纹，外面裹着火，往后拖长长的火尾；挨一刀就碎成两半。照参考片里迎面砸过来的那些。画在 火陨石.tsx。纯类型。
import type { V3 } from '@engine/core/坐标.ts';

export type FireRock = {
  /** 从几秒到几秒在场（场里的秒） */
  from: number;
  to: number;
  /** 球心在哪 */
  at: (sec: number) => V3;
  /** 直径（格） */
  size: number;
  seed: number;
  /** 几时被劈开、刀往哪个方向劈过去；碎块接着往前飞、落地 */
  cutAt?: number;
  cutDir?: V3;
  /** 劈开时不带自己那团星芒：刀上已经画了一团的 */
  quiet?: boolean;
  /** 地面高，两半和碎块落到这儿停住；不给是战场的基岩顶面 */
  ground?: number;
};
