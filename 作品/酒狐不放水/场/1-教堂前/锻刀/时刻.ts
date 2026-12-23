// 锻刀那一段的时刻（纯数据）：画面和声音都从这里取。时间是歌里的秒，b(小节, 拍)。
import { barAt as b } from '../../../配乐/雨爱.ts';

/** 从合成那段接过来的头一帧 */
export const handoverAt = b(26);

// ── 拔刀剑锻造台 ──
/** 界面弹开；点中左边末格那把刀，十八个空格沿着刀和鞘排出来 */
export const openAt = b(26, 1), pickAt = b(26, 1.75);
/** 四个无尽锭飞起来、落进各自格子的时刻 */
export const ingotFlight = [0, 1, 2, 3].map((i) => ({ from: b(26, 2 + i * 0.2), to: b(26, 2.5 + i * 0.25) }));
/** 十八件部件落格：头一件压在第 27 小节第一拍，先一拍、半拍一件，第 28 小节第一拍刀尖归位，鞘那几件越来越快 */
export const placeAt = [0, 1, 1.5, 2, 2.5, 3, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 5.125, 5.25, 5.375, 5.5, 5.75].map((beat) => b(27, beat));
/** 刀尖归位的那一件：刀这条斜线到这里齐了 */
export const bladeDone = placeAt[8]!;
/** 成品格里出现那把刀 */
export const resultAt = b(28, 2);
/** 界面退干净，部件留在原来的位置，从这一刻起是三维的 */
export const detachAt = b(28, 2.5);

// ── 聚合 ──
/** 刀那九件从柄头、柄、镡往刀尖一件件扣上：第 29 小节起半拍一件，末一件刀尖正好扣在第 30 小节第一拍 */
export const bladeLatch = Array.from({ length: 9 }, (_, i) => b(29, i * 0.5));
/** 鞘那九件插在两下中间，从鞘口往鞘尾 */
export const sheathLatch = [0.25, 0.75, 1.25, 1.75, 2.25, 2.75, 3.25, 3.5, 3.75].map((beat) => b(29, beat));
/** 第几件（部件表的次序）几时扣上 */
export const latchAt = [...bladeLatch, ...sheathLatch];
/** 星河往刀里收 */
export const collapseAt = b(29, 2.9);
/** 最后一件扣上，整把刀闪开，唱到「彩虹」 */
export const flashAt = b(30, 0);
/** 面板收起来 */
export const panelsOffAt = b(30, 1.5);

// ── 回教堂前 ──
/** 从刀心荡开一圈彩虹，圈里换成教堂前，刀还在同一个地方、同一个角度；wipeSec 秒荡出画面 */
export const backAt = b(30, 1.5), wipeSec = 0.13;
/** 刀往她手里飞 */
export const flyAt = backAt + 0.04;
/** 手抓住刀 */
export const catchAt = b(30, 2);
/** 顺势一挥，刀正扫过身前 */
export const swingAt = b(30, 2.5);
/** 甩出去的彩光冲到亚波伦脚下 */
export const waveHitsAt = b(30, 3);
