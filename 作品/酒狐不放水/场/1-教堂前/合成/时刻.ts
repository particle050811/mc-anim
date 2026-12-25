// 合成那一段的时刻（纯数据）：画面和声音都从这里取。u 是从第 20 小节第一拍起走了几拍，0～24，一小节四拍；整拍都有一脚底鼓。
import { barAt as b, beatGrid } from '../../../配乐/雨爱.ts';

/** 歌里的秒 ↔ 拍 */
export const beatOf = (t: number) => (t - b(20)) / beatGrid.beatSec;
export const secOf = (u: number) => b(20, u);

/** 一格一格的事几时发生（拍） */
export const cue = {
  // 01 终端 → 02 合成计划：点无尽拔刀剑，合成计划一格格往外算，点「打开合成树」
  pick: 0.5, plan: 1, tree: 1.75,
  // 03 树干：刀 → 锭；刀旁边还有锻造台 → 无尽块，也从锭来，4 个锭当场滚成 40；再到 440 颗催化剂
  blade: 2, ingot: 2.4, forge: 2.52, block: 2.62, owed: 2.75, catalyst: 3,
  // 04 八道枝；05 一圈圈长，最外圈一起变绿，「开始」亮
  star: 4, inner: 5, outer: 6, ready: 7, start: 8,
  // 06 订单往下扎；07 落到田里站稳，苗才熟，再一列列收
  detach: 8.5, settled: 9.7, ripe: 10, reap: 10.35, rise: 11.05,
  // 08 二十七颗奇点排满，树亮回来，合成一颗永恒奇点
  grid: 11.6, full: 12.5, back: 12.6, eternal: 13,
  // 09 那一颗扔进转化桌；八样料取完，桌子往左让开
  deposit: 13.34, leave: 15.47,
  // 10 整棵树收成催化剂
  fold: 15.6, one: 16,
  // 11 那颗往后退成一格，料一圈圈拍满整屏配方；配方往四边翻开，连压三下，炸出四十个锭
  away: 16.35, open: 17.9, burst: 19,
  // 12 锻造台的 9×9 配方：砖铺成台面、放上工具台、锭拼出两条腿；九个锭并成一个无尽块，再并成锻造台，往下砸
  bricks: 19.5, station: 19.75, thighs: 20, shins: 20.5, fuse: 21, forged: 21.5, drop: 21.72,
  // 切到锻冶场，后面归 锻刀/时刻.ts
  smithy: 22,
} as const;
/** 09 八样料一样样从转化桌里取来、落到树上：正下起顺时针到正上，再从右上到右下。第 23 小节第 3 拍后半多一脚底鼓，正好是第八样 */
export const litAt = { S: 13.66, SW: 14, W: 14.32, NW: 14.6, N: 14.86, NE: 15.08, E: 15.3, SE: 15.5 } as const;
/** 整屏配方从正中往外第几圈几时拍满 */
export const ringAt = [cue.away, 16.75, 17, 17.25, 17.5] as const;
/** 屋子往里压的三下，最后一下砸成锭 */
export const pressAt = [18.5, 18.75, cue.burst] as const;

/** 点了刀以后，身后的三维世界慢下来，被界面和深底盖过去 */
export const slowed = (t: number) => { const from = secOf(cue.pick); return t < from ? t : from + 0.25 * (t - from); };
/** 深底把三维世界全盖住的时刻：往后不用再画它 */
export const covered = cue.blade;
