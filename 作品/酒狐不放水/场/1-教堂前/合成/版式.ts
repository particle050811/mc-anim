// 2D 那一镜的版式（纯数据）：合成树长成无尽催化剂图标的样子，正中一颗催化剂、八道枝、八样料，颜色就是图标里那八道光。
// 树的坐标：原点是正中那颗催化剂，x 朝右、y 朝下，镜头放大 1 倍时一格就是一个页面像素。配方照 Re:Avaritia 1.4.5、神秘农业 7.0.18、拔刀剑重锋 1.9.65 的 data/*/recipes。
import { hex, type Rgb } from './笔.ts';

export const pageWidth = 1280, pageHeight = 720;
export const night = hex('#07040f');
/** 红是还没有，绿是有了；底下两种暗色画没轮到的线 */
export const red = hex('#ff3a4a'), green = hex('#52ef78'), deepRed = hex('#7a2436'), deepGreen = hex('#3f7a55');

/** 永恒奇点要的二十七种奇点，三行九列。最下一行是原版的九样，正中绿宝石；crop 神秘农业里的作物名，item 收成的料，under、over 奇点两层的染色（data/avaritia/singularities/*.json） */
const ore = (id: string, under: string, over: string, item: string, crop = id) => ({ id, under: `#${under}`, over: `#${over}`, item, crop });
export const ores = [
  ore('coal', '261e24', '363739', 'coal'), ore('steel', '232323', '565656', 'steel_essence'), ore('netherite', '1a1616', '443a3b', 'netherite_essence'), ore('obsidian', '100c1c', '3b2754', 'obsidian_cube'), ore('lead', '323562', '6c7d92', 'lead_essence'), ore('refined_obsidian', '8d78b7', 'a9a1b8', 'refined_obsidian_essence'), ore('blue_ice', '6b9dfb', '8eb8fe', 'ice_essence', 'ice'), ore('osmium', 'c0c4cd', 'e6eef7', 'osmium_essence'), ore('platinum', '57b8bc', '6feaef', 'platinum_essence'),
  ore('bronze', 'bb6b3b', 'd99f43', 'bronze_essence'), ore('electrum', '9e8d3e', 'f5f18e', 'electrum_essence'), ore('nickel', 'b1976c', 'e1d798', 'nickel_essence'), ore('quartz', 'b6a48e', 'eae5de', 'quartz', 'nether_quartz'), ore('aluminum', '9a9ca6', 'caccda', 'aluminum_essence'), ore('silver', '5f6e7c', 'c0cdd2', 'silver_essence'), ore('tin', '527889', 'a0bebd', 'tin_essence'), ore('invar', '5d7877', 'bcc5bb', 'invar_essence'), ore('uranium', 'a6c5a4', 'd2f9d1', 'uranium_essence'),
  ore('redstone', '8a0901', 'ff0000', 'redstone'), ore('copper', 'bc5430', 'fa977c', 'copper_ingot'), ore('gold', 'd98e04', 'fdf55f', 'gold_ingot'), ore('glowstone', 'a06135', 'ffd38f', 'glowstone_dust'), ore('emerald', '008e1a', '7df8ac', 'emerald'), ore('diamond', '1aaca8', 'a6fce9', 'diamond'), ore('lapis_lazuli', '1b53a7', '678dea', 'lapis_lazuli'), ore('amethyst_shard', '8d6acc', 'cfa0f3', 'amethyst_shard', 'amethyst'), ore('iron', '6c6c6c', 'e1e1e1', 'iron_ingot'),
] as const;
/** 田里、光里用的颜色：照各自奇点的亮色，太暗的提一点 */
export const oreColor: readonly Rgb[] = ores.map((o) => { const [r, g, b] = hex(o.over), top = Math.max(r, g, b), k = top < 0.75 ? 0.75 / top : 1; return [r * k, g * k, b * k]; });
export const essence = (i: number) => `${ores[i]!.crop}_essence`;
export const emerald = 22;

type Point = readonly [number, number];
/** 一张配方格：中心在哪、一行行写贴图名，'' 是空格 */
export type Recipe = { at: Point; rows: readonly (readonly string[])[] };
export type Cell = { x: number; y: number; icon: string };
/** 一格连边多宽（树的坐标）：贴图一格 2.4，一格 18 */
export const texel = 2.4, pitch = 18 * texel;
export const cellsOf = ({ at: [x, y], rows }: Recipe): readonly Cell[] => {
  const wide = Math.max(...rows.map((r) => r.length));
  return rows.flatMap((row, r) => row.flatMap((icon, c) => (icon ? [{ x: x + (c - (wide - 1) / 2) * pitch, y: y + (r - (rows.length - 1) / 2) * pitch, icon }] : [])));
};
const lines = (names: readonly string[], columns: number) => Array.from({ length: Math.ceil(names.length / columns) }, (_, r) => names.slice(r * columns, (r + 1) * columns));
const drawn = (rows: readonly string[], key: Record<string, string>) => rows.map((row) => [...row].map((ch) => key[ch] ?? ''));

const food = ['apple', 'golden_apple', 'melon_slice', 'glistering_melon_slice', 'sweet_berries', 'chorus_fruit', 'carrot', 'golden_carrot', 'potato', 'poisonous_potato', 'beetroot', 'kelp', 'nether_wart', 'cocoa_beans', 'pitcher_pod', 'honey_bottle', 'cactus_cube', 'bamboo', 'sugar_cane', 'sea_pickle', 'brown_mushroom', 'red_mushroom', 'crimson_fungus', 'warped_fungus', 'wheat', 'pumpkin_cube', 'neutron_nugget'];
const meat = ['porkchop', 'beef', 'mutton', 'cod', 'salmon', 'tropical_fish', 'pufferfish', 'rabbit', 'chicken', 'rotten_flesh', 'spider_eye', 'egg', 'neutron_nugget'];
const pearl = ['   EEE   ', ' EEPPPEE ', ' EPPPPPE ', 'EPPPNPPPE', 'EPPNSNPPE', 'EPPPNPPPE', ' EPPPPPE ', ' EEPPPEE ', '   EEE   '];

/** 一道枝：朝哪边、什么颜色、那样料的图标和每秒几帧、第一圈（它自己的配方）、第二圈（那些料又从哪来）、连过去的折线 */
export type Ray = { id: keyof typeof rayColor; dir: Point; color: Rgb; icon: string; fps: number; inner: Recipe; outer: readonly Recipe[]; wires: readonly (readonly Point[])[]; far: readonly (readonly Point[])[] };
const rayColor = { N: '#ed478a', NE: '#bb5ff7', E: '#8e6bff', SE: '#65d1e0', S: '#93fd7c', SW: '#e9d65e', W: '#ee8742', NW: '#e64452' } as const;
/** 那样料离正中多远；斜着的四道短一点，八个框才排得圆 */
export const reach = 210, slant = 0.82;
const ray = (id: keyof typeof rayColor, dir: Point, icon: string, fps: number, inner: Recipe, outer: readonly Recipe[], wires: Ray['wires'], far: Ray['far']): Ray => ({ id, dir, color: hex(rayColor[id]), icon, fps, inner, outer, wires, far });
export const rays: readonly Ray[] = [
  ray('N', [0, -1], 'record_fragment', 0, { at: [0, -408], rows: drawn([' a ', 'aba', ' a '], { a: 'neutron_pile', b: 'music_disc_mellohi' }) }, [{ at: [-150, -408], rows: [['creeper_essence']] }, { at: [150, -408], rows: [['skeleton_essence']] }], [[[0, -250], [0, -343]]], [[[-65, -408], [-128, -408]], [[65, -408], [128, -408]]]),
  ray('NE', [1, -1], 'neutron_ingot', 6, { at: [486, -330], rows: drawn(['aaa', 'aaa', 'aaa'], { a: 'neutron_nugget' }) }, [{ at: [716, -330], rows: drawn(['aaa', 'aaa', 'aaa'], { a: 'neutron_pile' }) }], [[[200, -200], [330, -330], [421, -330]]], [[[551, -330], [651, -330]]]),
  ray('E', [1, 0], 'endest_pearl', 20, { at: [530, 0], rows: drawn(pearl, { E: 'end_stone_cube', P: 'ender_pearl', N: 'neutron_ingot', S: 'nether_star' }) }, [{ at: [842, 0], rows: drawn(['a', 'b'], { a: 'end_essence', b: 'enderman_essence' }) }], [[[250, 0], [336, 0]]], [[[724, 0], [820, 0]]]),
  ray('SE', [1, 1], 'crystal_matrix_ingot', 0, { at: [486, 330], rows: drawn(['xyx', 'xyx'], { x: 'diamond_lattice', y: 'nether_star' }) }, [{ at: [716, 330], rows: drawn(['x x', ' y ', 'x x'], { x: 'diamond', y: 'netherite_scrap' }) }, { at: [894, 330], rows: [['diamond_essence']] }], [[[200, 200], [330, 330], [421, 330]]], [[[551, 330], [694, 330]], [[738, 330], [872, 330]]]),
  ray('S', [0, 1], 'eternal', 20, { at: [0, 386], rows: lines(ores.map((o) => `singularity_${o.id}`), 9) }, [{ at: [0, 545], rows: lines(ores.map((_, i) => essence(i)), 9) }], [[[0, 250], [0, 321]]], []),
  ray('SW', [-1, 1], 'stew', 10, { at: [-525, 330], rows: lines(food, 9) }, [{ at: [-850, 330], rows: [['nature_essence', 'nether_essence'], ['end_essence', 'dirt_essence']] }], [[[-200, 200], [-330, 330]]], [[[-719, 330], [-807, 330]]]),
  ray('W', [-1, 0], 'bedrock_cube', 0, { at: [-440, 0], rows: drawn(['aaa', 'aaa', 'aaa'], { a: 'deepslate_cube' }) }, [{ at: [-680, 0], rows: drawn(['aaa', 'aba', 'aaa'], { a: 'deepslate_essence', b: 'coal_essence' }) }], [[[-250, 0], [-375, 0]]], [[[-505, 0], [-615, 0]]]),
  ray('NW', [-1, -1], 'cosmic_meatballs', 2, { at: [-505, -330], rows: lines(meat, 7) }, [{ at: [-820, -330], rows: [['pig_essence', 'cow_essence', 'sheep_essence', 'fish_essence'], ['rabbit_essence', 'chicken_essence', 'zombie_essence', 'spider_essence']] }], [[[-200, -200], [-330, -330], [-354, -330]]], [[[-656, -330], [-733, -330]]]),
];
export const seatOf = ({ dir: [dx, dy] }: Ray): Point => { const far = dx && dy ? reach * slant : reach; return [dx * far, dy * far]; };

/** 树干上面那几样：刀、锭在正中，旁边是已经有的（绿）和还没有的（红） */
export const trunk = { blade: -487, ingot: -247, owned: [['dragon_egg', -390], ['obsidian_cube', -195], ['soul_crystal', 195]], missing: [['crystal_matrix_ingot', -330, '40'], ['neutron_ingot', 330, '96']] } as const;
/** 地面在树底下多深；田里一格方块在树的坐标里多宽 */
export const ground = 2400, block = 120;
/** 无尽之锭的配方：N 中子锭、C 水晶矩阵锭、X 无尽催化剂 */
export const ingotRecipe = ['NNNNNNNNN', 'NCXXCXXCN', 'NXCCXCCXN', 'NCXXCXXCN', 'NNNNNNNNN'] as const;
