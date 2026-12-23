// 裹着酒狐的旋风：一缕缕笔触绕着她往上卷，跑起来就拖在身后。画在 旋风.tsx，卷起来的花瓣由 whirlGusts 交给 花瓣.tsx 画，不另做一套。纯模块。
import type { V3 } from '@engine/core/坐标.ts';
import { vLen, vScale, vSub } from '@库/特效/向量.ts';
import type { Gust } from './花瓣项.ts';

export type Whirl = {
  /** 从几秒到几秒（场里的秒），两头自己长出来、散掉 */
  from: number;
  to: number;
  /** 脚底在哪：人在动，风跟着人走，跑快了往后拖长 */
  at: (sec: number) => V3;
  /** 半径、高（格） */
  radius: number;
  height: number;
  /** 不给就是淡白的风：几缕细的，夹着灰，主要看它卷起来的花瓣，盖不住人。给 '#rrggbb' 就是参考片那种一大团浓的 */
  color?: string;
  /** 这一刻多猛（0～1）；不给的话淡白的风是 0.3，给了颜色的是 1 */
  power?: (sec: number) => number;
  /** 地面高：人浮在空中时风从地上卷起来，不从脚底起；不给是战场的基岩顶面 */
  ground?: number;
  seed: number;
};
export const whirlPower = (w: Whirl, sec: number): number => Math.min(1, Math.max(0, w.power?.(sec) ?? (w.color ? 1 : 0.3)));

/** 隔多久卷起一拨花瓣，再密就挡住人了；一拨的劲：三成力的风也要把花瓣带过头顶，花瓣才是主角 */
const every = 0.26, lift = 1.55;
/** 这团风卷起来的花瓣：人站着时脚边一拨接一拨地绕着往上走。人跑起来身后那一溜 花瓣.tsx 自己会带，这里不再给 */
export const whirlGusts = (items: readonly Whirl[]): Gust[] => items.flatMap((w) => Array.from({ length: Math.max(0, Math.floor((w.to - w.from) / every)) }, (_, i): Gust | null => {
  const sec = w.from + i * every, speed = vLen(vScale(vSub(w.at(sec), w.at(sec - 1 / 60)), 60)), power = whirlPower(w, sec);
  return power <= 0.02 || speed > 7 ? null : { sec, at: w.at(sec), radius: w.radius * 1.35, power: lift * power ** 0.5, kind: 'lift' };
}).filter((g) => g !== null));
