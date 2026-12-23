// 拔刀剑锻造台那十八格放什么（纯数据）。次序就是落格的次序：柄头、柄、镡，从刀根往刀尖，再是鞘口往鞘尾，最后一件下绪。
// 格子排成刀和鞘交叉的样子，拔刀剑模组里每把刀的图标都是这么画的。四个无尽锭落在柄头、镡、刀身正中、刀尖。
// 每一格的模组、版本、词条出处和改编说明在 作品/酒狐不放水/十八格来源.tsv，两边次序一致。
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
  /** 属于刀还是鞘：聚合时进哪一边 */
  readonly of: 'blade' | 'sheath';
  /** 由第几个无尽锭（交料.ts 从左数）打成 */
  readonly ingot?: number;
  /** 鞘和刀交叉，图要左右翻过来 */
  readonly flip?: boolean;
  /** 画多大（界面像素），不给就是十八：比原图大两像素，斜着的几格首尾相接 */
  readonly size?: number;
};

const infinity: readonly Trait[] = [['全能', '#453ec7'], ['幸运X', '#34d170'], ['不朽', '#349ad1'], ['基岩破坏者', '#ced134']];
export const parts: readonly Part[] = [
  { x: 0, y: 8, sheetRow: 0, name: '无尽坚韧手柄', ink: '#FF5555', traits: infinity, of: 'blade', ingot: 0 },
  { x: 1, y: 7, sheetRow: 1, name: '炽蓝铁握柄', ink: '#98D2D7', traits: [['蓝焰', '#98D2D7'], ['融毁', '#98D2D7']], of: 'blade' },
  { x: 2, y: 6, sheetRow: 2, name: '无尽宽护手', ink: '#FF5555', traits: infinity, of: 'blade', ingot: 1, size: 27 },
  { x: 3, y: 5, sheetRow: 3, name: '寒霜结晶刀条', ink: '#1F6C7C', traits: [['寒气炼成 II', '#B4DFF4'], ['覆霜之刃', '#1F6C7C']], of: 'blade' },
  { x: 4, y: 4, sheetRow: 4, name: '无尽刀条', ink: '#FF5555', traits: infinity, of: 'blade', ingot: 2 },
  { x: 5, y: 3, sheetRow: 5, name: '永恒刀条', ink: '#9497FF', traits: [['永恒', '#9497FF']], of: 'blade' },
  { x: 6, y: 2, sheetRow: 6, name: '魂之骨刀条', ink: '#2AFEFF', traits: [['噬魂 I', '#2AFEFF']], of: 'blade' },
  { x: 7, y: 1, sheetRow: 7, name: '水晶矩阵刀条', ink: '#42e0f5', traits: [['余震 I', '#42e0f5'], ['贪婪 I', '#D9E6DC'], ['基岩破坏者', '#ced134']], of: 'blade' },
  { x: 8, y: 0, sheetRow: 4, name: '无尽刀条', ink: '#FF5555', traits: infinity, of: 'blade', ingot: 3 },
  { x: 8, y: 8, sheetRow: 8, name: '黑蚀鞘', ink: '#3C234E', traits: [['黑蚀一体', '#3C234E'], ['无我之境 I', '#3C234E']], of: 'sheath', flip: true },
  { x: 7, y: 7, sheetRow: 9, name: '奇美拉α鞘', ink: '#9954B0', traits: [['异生恶血', '#9954B0'], ['不羁原统', '#9954B0']], of: 'sheath', flip: true },
  { x: 6, y: 6, sheetRow: 10, name: '恶意钢鞘', ink: '#233069', traits: [['恶意 II', '#FF0000'], ['傲慢 I', '#233069'], ['桀骜', '#FFFFFF']], of: 'sheath', flip: true },
  { x: 5, y: 5, sheetRow: 11, name: '星界鞘', ink: '#890821', traits: [['望远镜 I', '#894ab3'], ['天文馆 I', '#ff5474']], of: 'sheath', flip: true },
  { x: 3, y: 3, sheetRow: 12, name: '混沌鞘', ink: '#555555', traits: [['灵魂撕裂 III', '#9A5CC6'], ['龙之力 IV', '#96700e'], ['割裂 III', '#601cc4']], of: 'sheath', flip: true },
  { x: 2, y: 2, sheetRow: 13, name: '潜影鞘', ink: '#8D5992', traits: [['硬化', '#8D5992'], ['遁隐', '#8D5992'], ['长臂 I', '#d37cff']], of: 'sheath', flip: true },
  { x: 1, y: 1, sheetRow: 14, name: '灼炎鞘', ink: '#FC2818', traits: [['热斩刃 I', '#FC2818'], ['精神抖擞 I', '#FC2818'], ['过热', '#3A2424']], of: 'sheath', flip: true },
  { x: 0, y: 0, sheetRow: 15, name: '神龙鞘', ink: '#ffff55', traits: [['灵魂撕裂 II', '#9A5CC6'], ['龙之力 III', '#96700e'], ['割裂 II', '#601cc4']], of: 'sheath', flip: true },
  { x: 8, y: 6, sheetRow: 16, name: '以太坚韧套环', ink: '#2deb59', traits: [['犀利', '#eb7a34'], ['偏转', '#398f4d']], of: 'sheath', size: 16 },
];
/** 图集里只有无尽这几行是动图 */
export const animatedRows: readonly number[] = [0, 2, 4];
