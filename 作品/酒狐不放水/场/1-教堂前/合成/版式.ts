// 2D 那一镜的版式（纯数据）：画面正中一个圆从头用到尾（图标的白心 → 太阳 → 黑洞 → 珍珠 → 锅口 → …… → 催化剂），八样料绕着它排成一圈。
// 催化剂的图标正好八道光芒、八种颜色，一道对一样料：做好一样，点亮一道，颜色照色轮顺时针走一圈，最后八道并回那颗星。
import { hex, type Rgb } from './笔.ts';

export const pageWidth = 1280, pageHeight = 720;
export const center = [640, 360] as const;
/** 2D 世界的地平线：三维的画面就是在这条线上被压扁的 */
export const horizon = 520;

/** 种的八种作物，从左到右照彩虹排。item 收成后的材料，under、over 是 Re:Avaritia 1.4.5 里这种奇点两层的染色（data/avaritia/singularities/*.json），glow 发光用的颜色 */
export const ores = [
  { id: 'redstone', item: 'redstone', under: '#8a0901', over: '#ff0000', glow: '#ff3b30' },
  { id: 'copper', item: 'copper_ingot', under: '#bc5430', over: '#fa977c', glow: '#ff8a4a' },
  { id: 'gold', item: 'gold_ingot', under: '#d98e04', over: '#fdf55f', glow: '#ffd838' },
  { id: 'emerald', item: 'emerald', under: '#008e1a', over: '#7df8ac', glow: '#3fe26d' },
  { id: 'diamond', item: 'diamond', under: '#1aaca8', over: '#a6fce9', glow: '#4ff0e6' },
  { id: 'lapis_lazuli', item: 'lapis_lazuli', under: '#1b53a7', over: '#678dea', glow: '#4a7dff' },
  { id: 'amethyst', item: 'amethyst_shard', under: '#8d6acc', over: '#cfa0f3', glow: '#b57bff' },
  { id: 'iron', item: 'iron_ingot', under: '#6c6c6c', over: '#e1e1e1', glow: '#ffe6f2' },
] as const;

/** 一样料：图标、在圈上的位置、这一段的主色、身后那面墙用什么方块 */
export type Dish = { id: string; icon: string; fps: number; slot: readonly [number, number]; color: Rgb; deep: Rgb; wall: string; wallTint: Rgb };
/** 八样料照做好的先后排，正好从正右边起顺时针一圈，颜色照催化剂图标那一道光芒取 */
export const dishes: readonly Dish[] = [
  { id: '永恒奇点', icon: 'eternal', fps: 20, slot: [1116, 360], color: hex('#6f6bff'), deep: hex('#0a1250'), wall: 'lapis_block', wallTint: hex('#6f7cff') },
  { id: '水晶矩阵锭', icon: 'crystal_matrix_ingot', fps: 0, slot: [1002, 578], color: hex('#4fe9ef'), deep: hex('#05454f'), wall: 'crystal_matrix', wallTint: hex('#a8f0f4') },
  { id: '终望珍珠', icon: 'endest_pearl', fps: 20, slot: [640, 640], color: hex('#7dff72'), deep: hex('#0f4a2c'), wall: 'end_stone', wallTint: hex('#b9e88e') },
  { id: '超级煲', icon: 'stew', fps: 10, slot: [278, 578], color: hex('#ffe14f'), deep: hex('#6b4a00'), wall: 'hay_block_side', wallTint: hex('#ffe873') },
  { id: '基岩', icon: 'bedrock_cube', fps: 0, slot: [164, 360], color: hex('#ff9240'), deep: hex('#4a1600'), wall: 'magma', wallTint: hex('#ffb27a') },
  { id: '寰宇肉丸', icon: 'cosmic_meatballs', fps: 2, slot: [278, 142], color: hex('#ff4f5e'), deep: hex('#5a0418'), wall: 'nether_wart_block', wallTint: hex('#ff8a8a') },
  { id: '唱片残片', icon: 'record_fragment', fps: 0, slot: [640, 80], color: hex('#ff4fb0'), deep: hex('#560536'), wall: 'note_block', wallTint: hex('#ff6fc0') },
  { id: '中子锭', icon: 'neutron_ingot', fps: 6, slot: [1002, 142], color: hex('#c08bff'), deep: hex('#2a1250'), wall: 'collector_front', wallTint: hex('#c9b2ff') },
];
/** 正中那样东西多大、圈上的格子多大 */
export const coreSize = 288, slotSize = 90;
