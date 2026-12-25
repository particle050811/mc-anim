// 锻刀那一段的时刻（纯数据）：画面和声音都从这里取。时间是歌里的秒，b(小节, 拍)。
import { barAt as b } from '../../../配乐/雨爱.ts';

/** 这一段的头一帧。前面那一小节半的锻冶场在合成段里画，两段是同一镜 */
export const handoverAt = b(26);
/** 从 2D 切到锻冶场，锻造台正往下掉；它先落地，四个锭再一个个砸在砧面上，最重的一下在第 26 小节第一拍 */
export const smithyAt = b(25, 2), tableAt = b(25, 2.5), landAt = [b(25, 3), b(25, 3.5), b(25, 3.75), handoverAt] as const;

// ── 神匠锻铸之砧 ──
/** 界面弹开；点中左边末格那把刀，空格子从柄头往鞘尾一路排出来 */
export const openAt = b(26, 1), pickAt = b(26, 1.3);
/** 二十二件落格（次序照 部件表.ts）。四个锭一拍一个，把刀的架子立起来；柄、镡、刀条连成一片从柄头刷到刀尖；喘一口气，五对鞘再一片刷过去 */
export const placeAt = [2, 3, 4, 5, 5.7, 5.85, 6, 6, 6.2, 6.4, 6.6, 7, 7, 7.15, 7.15, 7.3, 7.3, 7.45, 7.45, 7.6, 7.6, 7.75].map((beat) => b(26, beat));
/** 锭提起来、砸进自己那一格要多久；落地当场打成部件 */
export const ingotFlight = 0.34;
/** 刀身从柄头到刀尖齐了的那一件 */
export const bladeDone = placeAt[10]!;
/** 成品格里出现那把刀 */
export const resultAt = b(28);
/** 界面开始淡；退干净的那一刻起，留在原位的部件换成三维的 */
export const fadeAt = b(28, 0.85), detachAt = b(28, 1.25);

// ── 聚合 ──
/** 刀身从柄头往刀尖一段段扣上，全在十六分音符上：柄头、两节柄、镡是一句，四节刀条是一句；镡压在第四拍，刀尖压在第 29 小节第一拍 */
export const bladeLatch = [2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4].map((beat) => b(28, beat));
/** 光着的整把刀亮给人看：一道光从刀根跑到刀尖 */
export const shineAt = b(29, 0.5);
/** 五对鞘一对对扣成真鞘，从鞘口往鞘尾，也在十六分音符上 */
export const fuseAt = [1.25, 1.5, 1.75, 2, 2.25].map((beat) => b(29, beat));
/** 两片鞘绕着刀旋半圈合上来，扣严 */
export const sheathFrom = b(29, 2.25), sheathShut = b(29, 3);
/** 鞘扣严了，绑在外边的那把短刀才从左后方现形，贴上来扣住 */
export const twinFrom = b(29, 3.02), twinLatch = b(29, 3.5);
/** 星河往刀里收 */
export const collapseAt = b(29, 3.15);
/** 唱到「彩虹」：带鞘的整把刀亮开，名字和属性弹出来 */
export const flashAt = b(30);
/** 面板收起来 */
export const panelsOffAt = b(30, 2);

// ── 回教堂前 ──
/** 从刀心荡开一圈彩虹，圈里换成教堂前，刀还在同一个地方、同一个角度，跟着就往下落；wipeSec 秒荡出画面 */
export const backAt = panelsOffAt, wipeSec = 0.13;
/** 她左手接住鞘口 */
export const catchAt = b(30, 2.7);
/** 别进腰带 */
export const beltAt = b(30, 3.5);
