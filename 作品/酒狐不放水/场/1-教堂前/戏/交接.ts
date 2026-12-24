// 段与段的交接点：两边各写各的，到这一刻谁站在哪、高多少、血条几成必须对得上。改这里要两边一起改。坐标是场景坐标，z 写离地几格。
// 打戏（第 2～16 小节）一两镜一个文件，跨镜头才用得上的东西（站位、柱子立在哪、哪把幻影剑几时亮几时碎）也全写在这里，别在自己那段另写一份。
import type { V3 } from '@engine/core/坐标.ts';
import { barAt } from '../../../配乐/雨爱.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';

export const b = barAt;
export const onGround = (p: V3): V3 => [p[0], p[1], p[2] + groundY];
/** 她守着的那一点：基岩底下那根黑曜石柱正上方。第 9 小节起她两脚踩在这儿一步不挪，直到第 31 小节吓一跳才离地 */
export const perch: V3 = [pillar.x, -pillar.z, 0];
/** 酒狐出世界斩的地方，面朝正东；拼好的刀也在这儿接 */
export const slashSpot: V3 = [36.2, -pillar.z, 0];
/** 抽第二把刀的地方，面朝 perch；第 3 小节被她拍飞的那把剑就插在旁边 */
export const drawSpot: V3 = [5.6, -121, 0], westBlade: V3 = [6.9, -120.1, 0];
/** 她头一回立的三根柱子（6～8 小节）：第一根当面截住飞剑，三根都在她身后看得见 */
export const trioSpots: readonly V3[] = [[55.5, -108.7, 0], [60.5, -100, 0], [66.5, -113, 0]];
/** 围着 perch 的六根（9～13 小节），离她 10～12 格，照被拆的顺序：西、南、东南、东偏南、东北、东 */
export const ringSpots: readonly V3[] = [[40.9, -132.1, 0], [49.8, -139.1, 0], [57.8, -138.1, 0], [62.9, -133.9, 0], [59.6, -120.6, 0], [64.3, -126.9, 0]];
/** 她头一颗陨石要落的地方：第 3 小节地上就有一圈淡红，第 4 小节末她站到正中当饵 */
export const meteorSpot: V3 = [48, -111, 0];
/** 甩出去的结界罩在哪 */
export const cageSpot: V3 = [61, -128.2, 0];

/** 各段从几时起 */
export const starts = { opening: 0, salvo: b(2, 2), circle: b(4, 2), trio: b(6, 2), dual: b(9), draw: b(10, 1), ring: b(11, 2.8), finale: b(14), reveal: b(17), order: b(20), catchBlade: b(26), brace: b(31), worldCut: b(33), end: b(41) } as const;

/** 开头 → 对射（2:2）：酒狐正往大门冲，每秒 18 格还在加，上身压低，左手拇指推开了镡、右手握着柄，刀还没拔；她刚落地，还往南滑着一点，右手平端着杖，杖尖那团红光最亮。相距 18.7 格 */
export const toSalvo = { t: starts.salvo, fox: [46.1, -102.4, 0] as V3, foxSpeed: [-2.8, 18, 0] as V3, her: [43.2, -83.8, 0] as V3, herSpeed: [0, -4.6, 0] as V3, wand: [43.2, -85.5, 1.3] as V3 } as const;
/** 对射 → 红圈（4:2）：酒狐顺着她左翅上那把剑刚闪到她跟前两格，刀已经拧到身后；她被十字顶退、杖还横着，身上起烟，脚下埋了火陷阱 */
export const toCircle = { t: starts.circle, fox: [58.3, -101.6, 0.1] as V3, her: [60, -100.5, 0.15] as V3 } as const;
/** 红圈 → 三柱（6:2）：她挨了头一刀真的，往东北东倒飞；酒狐刀还没落下，跟着往前压 */
export const toTrio = { t: starts.trio, fox: [49.5, -110.5, 0] as V3, her: [56, -108.6, 0.7] as V3, health: 0.85 } as const;
/** 三柱 → 诱饵（9:0）：三根柱子断了，链子抽了她一下。她在第一根柱子边上捡到那把剑，带着它化烟钻进地里，从 perch 钻出来；酒狐一刀砍在烟上，刹着还往东北滑一点，正转头找人。这时他在她北边 18.6 格 */
export const toBait = { t: starts.dual, fox: [57, -111, 0] as V3, foxSpeed: [2.1, 2.1, 0] as V3, her: perch, health: 0.7 } as const;
/** 诱饵 → 抽刀（10:1）：酒狐顺着西边那把剑闪走，落在 drawSpot */
export const toDraw = { t: starts.draw, fox: drawSpot, her: perch } as const;
/** 六柱 → 大招（14:0）：六根全断了，酒狐劈完最后一根冲过了头，在东边转过身来；结界还套在她身上，护甲暗到只剩脚边一点 */
export const toFinale = { t: starts.finale, fox: [69.5, -127.4, 0] as V3, her: perch } as const;
/** 大招 → 看穿（17:0）：烟散干净了，她一步没挪、刚掸完肩膀；酒狐收了刀背对着她，慢慢回头 */
export const toReveal = { t: starts.reveal, fox: [36.6, -132.9, 0] as V3, her: perch } as const;
/** 看穿 → 下单（20:0） */
export const toOrder = { t: starts.order, fox: [36.4, -133, 0] as V3, her: perch } as const;
/** 接刀 → 蓄势（31:0）：酒狐在 slashSpot，无尽拔刀剑在鞘里、别在左腰；她还站在柱子正上方 */
export const toBrace = { t: starts.brace, fox: slashSpot, her: perch } as const;
/** 蓄势 → 世界斩（33:0）：酒狐还在 slashSpot，刀在鞘里、压到最低；她吓得离了地，悬在柱子正上方，正在刀口上 */
export const toCut = { t: starts.worldCut, fox: slashSpot, her: [perch[0], perch[1], 3.4] as V3 } as const;

/** 跨镜头的幻影剑：几时出手、几时扎上、几时亮（人要顺着它闪了，先亮给观众看）、几时没。镜头用到哪把就照这里的时刻 */
export const blades = {
  /** 穿进她左翅膀，两次瞬步都顺着它，居合那一下碎 */
  wing: { shoot: b(3, 1.4), hit: b(3, 2.9), glints: [b(4, 1.1), b(4, 2.6)], end: b(6, 1) },
  /** 被她一翅膀拍飞，插在西边地上（westBlade）。她早忘了，酒狐靠它逃命 */
  west: { shoot: b(3, 1.2), swat: b(3, 2.2), hit: b(3, 3.9), glints: [b(9, 0.3), b(9, 3.4)], end: b(10, 1.8) },
  /** 留在酒狐肩后跟着跑的四把：升到她头顶，落下来把两扇翅膀钉在地上 */
  kept: { lit: b(3, 0.9), rise: b(4, 3.6), over: b(5, 0.4), fall: b(5, 1.6), hit: b(5, 2.1), end: b(6, 1) },
  /** 被第一根柱子截住；柱子断了掉在她手边，她拔走，插在自己脚尖前当饵，最后一脚踩断 */
  bait: { shoot: b(6, 2.5), hit: b(6, 3.2), glints: [b(7, 1.2), b(9, 0.3)], drop: b(8, 1.4), taken: b(8, 2.4), planted: b(9, 0.2), end: b(9, 3) },
  /** 骗她的那把：扎在第五根柱子上一直亮着，她把陨石拽下来连柱子一起砸了 */
  decoy: { shoot: b(13, 0.4), hit: b(13, 0.9), glints: [b(13, 0.9)], end: b(13, 2) },
} as const;
/** 五次瞬步：几时没、几时到。头两次顺着 wing，第三次顺着柱子上的 bait，第四次顺着她脚边的 bait，第五次顺着 west */
export const blinks = { toHer: [b(4, 1.5), b(4, 1.8)], toCircle: [b(4, 3), b(4, 3.2)], toPillar: [b(7, 1.6), b(7, 1.85)], toPerch: [b(9, 0.55), b(9, 0.8)], toWest: [b(10, 0.65), b(10, 1)] } as const satisfies Record<string, readonly [number, number]>;
