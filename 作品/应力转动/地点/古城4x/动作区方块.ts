// 古城4x 打斗区每一格的方块（资产 数据/古城4x/动作区方块，配方 sourcing/extract.toml 的「古城4x动作区方块」）：城心传送门、竖井、大道、场子、#240、西边兵营 #210 一带，
// 游戏坐标 x −1110～−690、y −58～−25、z 170～270（城地面方块 y −51，往下多取 7 层给炸坑）。从片场存档 片场-古城4x幽匿 导，和古城4x 的网格同一份存档（多摆的剧情感测体、尖啸体都在）。
// 方块崩碎（库/特效/方块崩碎计划.ts）照它判碎哪些格、补洞壁、碎块落地；坐标、实心判定见 engine/voxel/方块格.ts。纯模块，不带网格。
import raw from 'asset:数据/古城4x/动作区方块';
import { decodeBlockGrid, type BlockGrid, type BlockGridData } from '@engine/voxel/方块格.ts';
import { ORIGIN } from './古城4x坐标.ts';

let grid: BlockGrid | null = null;
/** 打斗区的方块格（头一次用到时才解，约 1 毫秒级；不引这个模块的段不解） */
export const actionAreaBlocks = (): BlockGrid => (grid ??= decodeBlockGrid(raw as unknown as BlockGridData));
/** 古城4x 场景原点（游戏坐标），方块崩碎换场景坐标用 */
export const actionAreaOrigin = ORIGIN;
