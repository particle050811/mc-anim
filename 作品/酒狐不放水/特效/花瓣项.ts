// 花瓣受的风：打击、落地、冲刺、出刀把地上的花瓣掀开，画在 花瓣.tsx。纯类型。
import type { V3 } from '@engine/core/坐标.ts';

export type Gust = {
  /** 几时起风（场里的秒）、从哪起 */
  sec: number;
  at: V3;
  /** 吹到多远（格）、多猛（1 = 重重落地那种） */
  radius: number;
  power: number;
  /** ring 一圈往外推；wake 顺着 dir 拖一道；lift 往上卷 */
  kind: 'ring' | 'wake' | 'lift';
  dir?: V3;
};
