// 合成那一段的时刻（纯数据）：画面和声音都从这里取。u 是从第 20 小节第一拍起走了几拍，0～24，一小节四拍；整拍都有一脚底鼓。
import { barAt as b, beatGrid } from '../../../配乐/雨爱.ts';

/** 歌里的秒 ↔ 拍 */
export const beatOf = (t: number) => (t - b(20)) / beatGrid.beatSec;
export const secOf = (u: number) => b(20, u);

/** 一格一格的事几时发生（拍） */
export const cue = {
  // 01 终端 → 02 合成计划：点无尽拔刀剑，合成计划一格格往外算，点「打开合成树」
  pick: 0.5, plan: 1, tree: 1.75,
  // 03 树干：刀 → 4 个锭 → 44 颗催化剂
  blade: 2, ingot: 2.5, catalyst: 3,
  // 04 八道枝；05 一圈圈长，最外圈一起变绿，「开始」亮
  star: 4, inner: 5, outer: 6, ready: 7, start: 8,
  // 06 订单往下扎；07 落到田里站稳，苗才熟，再一列列收
  detach: 8.5, settled: 9.7, ripe: 10, reap: 10.5, rise: 11.4,
  // 08 二十七颗奇点排满，合成永恒奇点
  grid: 12, full: 13, eternal: 13.5,
  // 10 整棵树收成催化剂
  fold: 15.6, one: 16,
  // 11 四十四颗摆进四张配方，压成四个锭
  stack: 17, sheets: 17.5, press: 19.5, ingots: 20,
  // 12 四个锭排好，枝一根根变绿，刀亮；最后只剩四个锭
  row: 20.3, owned: 22, leave: 22.75, clear: 23.8,
} as const;
/** 09 八样料一样样做好：正下起顺时针到正上，再从右上到右下。第 23 小节第 3 拍后半多一脚底鼓，正好是第八样 */
export const litAt = { S: 14, SW: 14.28, W: 14.54, NW: 14.78, N: 15, NE: 15.2, E: 15.36, SE: 15.5 } as const;
/** 四根枝变绿 */
export const linkAt = [21, 21.25, 21.5, 21.75] as const;

/** 点了刀以后，身后的三维世界慢下来，被界面和深底盖过去 */
export const slowed = (t: number) => { const from = secOf(cue.pick); return t < from ? t : from + 0.25 * (t - from); };
/** 深底把三维世界全盖住的时刻：往后不用再画它 */
export const covered = cue.blade;
