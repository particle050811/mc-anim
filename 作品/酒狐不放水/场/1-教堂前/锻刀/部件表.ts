// 神匠锻铸之砧上那张合成表（纯数据）：九乘九的格子里斜着一把插在鞘里的刀，右上是柄头，左下是鞘尾，和成品图标一个摆法（用户 2026-12-24 定）。
// 柄一格宽，镡横过来三格，刀条在正中；鞘从镡开始两边各贴一排，两边同一种料，尽头一格横过来收口；下绪挂在鞘口。
// 次序就是落格的次序：四个无尽锭先打成柄头、镡、刀条、鞘尾，把刀的架子立起来；再补柄、镡的两翼、刀条；最后鞘从鞘口往鞘尾一对一对合上。
// 每一格的模组、版本、词条出处和改编说明在 作品/酒狐不放水/二十二格来源.tsv，两边次序一致。
export type Trait = readonly [text: string, color: string];
export type Part = {
  /** 九乘九的格子里第几列、第几行 */
  readonly x: number;
  readonly y: number;
  /** 部件图集里第几行（次序见 sourcing/extract/匠魂拔刀剑.py） */
  readonly sheetRow: number;
  readonly name: string;
  /** 匠魂给这种材料登记的字色 */
  readonly ink: string;
  readonly traits: readonly Trait[];
  /** 进三维以后拼进哪一块：刀、鞘靠刀背的半片（右下）、靠刃口的半片（左上），还是和鞘绑在一起的那把 */
  readonly of: 'blade' | 'back' | 'edge' | 'twin';
  /** 由第几个无尽锭（交料.ts 从左数）打成 */
  readonly ingot?: number;
  /** 画多大（界面像素）；格子十八见方，原图十六 */
  readonly size: number;
  /** 离格子正中偏多少（界面像素）：鞘往刀条贴紧一点 */
  readonly nudge?: readonly [x: number, y: number];
  /** 左右翻过来画：鞘尾要横过来 */
  readonly flip?: true;
};

const infinity = { ink: '#FF5555', traits: [['全能', '#453ec7'], ['幸运X', '#34d170'], ['不朽', '#349ad1'], ['基岩破坏者', '#ced134']] } as const;
const wing = { sheetRow: 6, name: '多彩合金宽护手', ink: '#D95779', traits: [['无所不能', '#D95779']], of: 'blade', size: 36 } as const;
/** 原图的柄头、刀根都在左下，摆进格子整张转半圈 */
export const partTurn = Math.PI;
/** 一对鞘：n = 从鞘口数第几对，两边同一种料 */
const pair = (n: number, sheetRow: number, name: string, ink: string, traits: readonly Trait[]): readonly Part[] => [
  { x: 5 - n, y: 4 + n, sheetRow, name, ink, traits, of: 'back', size: 24, nudge: [-2, -2] },
  { x: 4 - n, y: 3 + n, sheetRow, name, ink, traits, of: 'edge', size: 24, nudge: [2, 2] },
];
/** 鞘上这一格是从鞘口数第几对 */
export const pairOf = (p: Part) => (p.of === 'back' ? 5 : 4) - p.x;
/** 在刀上排到第几格：柄头 0，鞘尾 16 */
export const alongOf = (p: Part) => 8 - p.x + p.y;
export const parts: readonly Part[] = [
  { x: 8, y: 0, sheetRow: 0, name: '无尽坚韧手柄', ...infinity, of: 'blade', ingot: 0, size: 20 },
  { x: 5, y: 3, sheetRow: 1, name: '无尽宽护手', ...infinity, of: 'blade', ingot: 1, size: 36 },
  { x: 3, y: 5, sheetRow: 2, name: '无尽刀条', ...infinity, of: 'blade', ingot: 2, size: 20 },
  { x: 0, y: 8, sheetRow: 3, name: '无尽鞘', ...infinity, of: 'twin', ingot: 3, size: 26, nudge: [1, -1], flip: true },
  { x: 7, y: 1, sheetRow: 4, name: '寒霜结晶坚韧手柄', ink: '#1F6C7C', traits: [['寒气炼成 II', '#B4DFF4'], ['覆霜之刃', '#1F6C7C']], of: 'blade', size: 20 },
  { x: 6, y: 2, sheetRow: 5, name: '炽蓝铁握柄', ink: '#98D2D7', traits: [['蓝焰', '#98D2D7'], ['融毁', '#98D2D7']], of: 'blade', size: 20 },
  { x: 6, y: 4, ...wing },
  { x: 4, y: 2, ...wing },
  { x: 4, y: 4, sheetRow: 7, name: '水晶矩阵刀条', ink: '#42e0f5', traits: [['余震 I', '#42e0f5'], ['贪婪 I', '#D9E6DC'], ['基岩破坏者', '#ced134']], of: 'blade', size: 20 },
  { x: 2, y: 6, sheetRow: 8, name: '永恒刀条', ink: '#9497FF', traits: [['永恒', '#9497FF']], of: 'blade', size: 20 },
  { x: 1, y: 7, sheetRow: 9, name: '魂之骨刀条', ink: '#2AFEFF', traits: [['噬魂 I', '#2AFEFF']], of: 'blade', size: 20 },
  ...pair(0, 10, '混沌鞘', '#555555', [['灵魂撕裂 III', '#9A5CC6'], ['龙之力 IV', '#96700e'], ['割裂 III', '#601cc4']]),
  ...pair(1, 11, '黑蚀鞘', '#3C234E', [['黑蚀一体', '#3C234E'], ['无我之境 I', '#3C234E']]),
  ...pair(2, 12, '潜影鞘', '#8D5992', [['硬化', '#8D5992'], ['遁隐', '#8D5992'], ['长臂 I', '#d37cff']]),
  ...pair(3, 13, '星界鞘', '#890821', [['望远镜 I', '#894ab3'], ['天文馆 I', '#ff5474']]),
  ...pair(4, 14, '神龙鞘', '#ffff55', [['灵魂撕裂 II', '#9A5CC6'], ['龙之力 III', '#96700e'], ['割裂 II', '#601cc4']]),
  { x: 3, y: 3, sheetRow: 15, name: '以太坚韧套环', ink: '#2deb59', traits: [['犀利', '#eb7a34'], ['偏转', '#398f4d']], of: 'twin', size: 17, nudge: [-1, -1] },
];
/** 图集里只有无尽这几行是动图 */
export const animatedRows: readonly number[] = [0, 1, 2, 3];
