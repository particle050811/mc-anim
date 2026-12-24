// 段与段的交接点：两边各写各的，到这一刻谁站在哪、高多少、血条几成必须对得上。改这里要两边一起改。坐标是场景坐标，z 写离地几格。
import type { V3 } from '@engine/core/坐标.ts';
import { barAt } from '../../../配乐/雨爱.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';

export const b = barAt;
export const onGround = (p: V3): V3 => [p[0], p[1], p[2] + groundY];
/** 她守着的那一点：黑曜石柱正上方 */
export const perch: V3 = [pillar.x, -pillar.z, 1.1];
/** 酒狐出世界斩的地方，面朝正东；拼好的刀也在这儿接 */
export const slashSpot: V3 = [36.2, -pillar.z, 0];

/** 各段从哪个小节起 */
export const starts = { clash: 0, dual: b(9), reveal: b(17), order: b(20), catchBlade: b(26), brace: b(31), worldCut: b(33), end: b(41) } as const;

/** 交手 → 双刀（第 9 小节）：酒狐正往场中央亮起来的紫光那儿跑（往东南，约 18 格/秒），亚波伦不在场上（化烟走了，下一段落在 perch），血条六成 */
export const toDual = { t: b(9), fox: [44.5, -116.5, 0] as V3, health: 0.6 } as const;
/** 双刀 → 看穿（第 17 小节）：大招的烟散干净了，她在 perch 一步没挪、刚掸完肩膀，酒狐停在这儿喘 */
export const toReveal = { t: b(17), fox: [36.6, -132.9, 0] as V3, her: perch } as const;
/** 看穿 → 下单（第 20 小节） */
export const toOrder = { t: b(20), fox: [36.4, -133, 0] as V3, her: perch } as const;
/** 接刀 → 蓄势（第 31 小节）：酒狐在 slashSpot，右手拿着无尽拔刀剑；她在 perch 往东退开几格、离地 3 格多 */
export const toBrace = { t: b(31), fox: slashSpot, her: [perch[0] + 5, perch[1], 3.4] as V3 } as const;
/** 蓄势 → 世界斩（第 33 小节第一拍）：酒狐还在 slashSpot，刀在鞘里、压到最低；她悬在正东 22 格外、离地 3.8 格，正在刀口上 */
export const toCut = { t: b(33), fox: slashSpot, her: [perch[0] + 5.6, perch[1], 3.8] as V3 } as const;
