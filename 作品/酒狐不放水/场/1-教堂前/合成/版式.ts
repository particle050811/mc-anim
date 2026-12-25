// 2D 那一镜的版式（纯数据）：合成树长成无尽催化剂图标的样子，正中一颗催化剂、八样料围着，颜色就是图标里那八道光；料的料排在哪一格见 星盘.ts。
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
export type Cell = { x: number; y: number };
/** 塞奇点的那张九列配方格，一格连边多宽（树的坐标）：贴图一格 2.4，一格 18 */
export const texel = 2.4;
const pitch = 18 * texel;

/** 一样料：贴图名、做一份上一级要几个 */
export type Stuff = readonly [icon: string, count: number];
/** 数一张配方：格子里的字母各代表什么，一样东西只列一次 */
const tally = (grid: string, key: Record<string, string>): readonly Stuff[] => Object.entries(key).map(([ch, icon]) => [icon, [...grid].filter((c) => c === ch).length]);
const each = (names: readonly string[]): readonly Stuff[] => names.map((n) => [n, 1]);
const food = ['apple', 'golden_apple', 'melon_slice', 'glistering_melon_slice', 'sweet_berries', 'chorus_fruit', 'carrot', 'golden_carrot', 'potato', 'poisonous_potato', 'beetroot', 'kelp', 'nether_wart', 'cocoa_beans', 'pitcher_pod', 'honey_bottle', 'cactus_cube', 'bamboo', 'sugar_cane', 'sea_pickle', 'brown_mushroom', 'red_mushroom', 'crimson_fungus', 'warped_fungus', 'wheat', 'pumpkin_cube', 'neutron_nugget'];
const meat = ['porkchop', 'beef', 'mutton', 'cod', 'salmon', 'tropical_fish', 'pufferfish', 'rabbit', 'chicken', 'rotten_flesh', 'spider_eye', 'egg', 'neutron_nugget'];
const pearl = '   EEE    EEPPPEE  EPPPPPE EPPPNPPPEEPPNSNPPEEPPPNPPPE EPPPPPE  EEPPPEE    EEE   ';
const ingotFrom = tally('aaaaaaaaa', { a: 'neutron_nugget' }), nuggetFrom = tally('aaaaaaaaa', { a: 'neutron_pile' });

/** 一道角：朝哪边、什么颜色、那样料的图标和每秒几帧、它自己的配方、那些料又从哪来 */
export type Ray = { id: keyof typeof rayColor; dir: Point; color: Rgb; icon: string; fps: number; near: readonly Stuff[]; far: readonly Stuff[] };
const rayColor = { N: '#ed478a', NE: '#bb5ff7', E: '#8e6bff', SE: '#65d1e0', S: '#93fd7c', SW: '#e9d65e', W: '#ee8742', NW: '#e64452' } as const;
const ray = (id: keyof typeof rayColor, dir: Point, icon: string, fps: number, near: Ray['near'], far: Ray['far']): Ray => ({ id, dir, color: hex(rayColor[id]), icon, fps, near, far });
/** 料多的三样（奇点、超级煲、肉丸）错开摆，中间夹着料少的，星的八个角才都排得满 */
export const rays: readonly Ray[] = [
  ray('N', [0, -1], 'record_fragment', 0, tally(' a aba a ', { a: 'neutron_pile', b: 'music_disc_mellohi' }), each(['creeper_essence', 'skeleton_essence'])),
  ray('NE', [1, -1], 'stew', 10, each(food), [...nuggetFrom, ...each(['nature_essence', 'nether_essence', 'end_essence', 'dirt_essence'])]),
  ray('E', [1, 0], 'endest_pearl', 20, tally(pearl, { P: 'ender_pearl', E: 'end_stone_cube', S: 'nether_star', N: 'neutron_ingot' }), [...ingotFrom, ...nuggetFrom, ...each(['end_essence', 'enderman_essence'])]),
  ray('SE', [1, 1], 'crystal_matrix_ingot', 0, tally('xyxxyx', { x: 'diamond_lattice', y: 'nether_star' }), [...tally('x x y x x', { x: 'diamond', y: 'netherite_scrap' }), ['diamond_essence', 1]]),
  ray('S', [0, 1], 'eternal', 20, [...each(ores.map((o) => `singularity_${o.id}`)), ['emerald', 1000], ['diamond', 1000]], each(ores.map((_, i) => essence(i)))),
  ray('SW', [-1, 1], 'neutron_ingot', 6, ingotFrom, nuggetFrom),
  ray('W', [-1, 0], 'bedrock_cube', 0, tally('aaaaaaaaa', { a: 'deepslate_cube' }), tally('aaaabaaaa', { a: 'deepslate_essence', b: 'coal_essence' })),
  ray('NW', [-1, -1], 'cosmic_meatballs', 2, each(meat), [...nuggetFrom, ...each(['pig_essence', 'cow_essence', 'sheep_essence', 'fish_essence', 'rabbit_essence', 'chicken_essence', 'zombie_essence', 'spider_essence'])]),
];
/** 塞奇点的那张配方格：三行九列，镜头从田里回来时单独看它，不在星盘上 */
export const singularityCells: readonly Cell[] = ores.map((_, i) => ({ x: ((i % 9) - 4) * pitch, y: 386 + (Math.floor(i / 9) - 1) * pitch }));

/** 无尽之锭的配方：N 中子锭、C 水晶矩阵锭、X 无尽催化剂 */
export const ingotRecipe = ['NNNNNNNNN', 'NCXXCXXCN', 'NXCCXCCXN', 'NCXXCXXCN', 'NNNNNNNNN'] as const;
/** 锻造台（1.12.2 的神匠锻铸之砧）的配方：三块焦黑砖、一个工具台、四个无尽块。一个无尽块是九个锭，摊成 9×9 正好一格一个，看过去就是一张桌子。B 焦黑砖、S 工具台、I 无尽锭 */
export const forgeRecipe = ['BBBBBBBBB', 'BBBBBBBBB', 'BBBBBBBBB', 'IIISSSIII', 'IIISSSIII', 'IIISSSIII', 'III...III', 'III...III', 'III...III'] as const;
const has = (recipe: readonly string[], what: string) => [...recipe.join('')].filter((c) => c === what).length;
/** 刀要几个锭；连锻造台一共几个锭、几颗催化剂。锻造台也是无尽材料做的，一样得贷（用户 12-24） */
export const bladeIngots = 4, ingotsOwed = bladeIngots + has(forgeRecipe, 'I'), catalystsOwed = ingotsOwed * has(ingotRecipe, 'X');
/** 树干上面那几样：刀、锭在正中，左边是已经有的（绿），右边是锻造台和它要的无尽块；底下催化剂旁边是还没有的（红） */
export const trunk = { blade: -487, ingot: -247, owned: [['dragon_egg', -510], ['obsidian_cube', -350], ['soul_crystal', -190]], block: 215, forge: 430, missing: [['crystal_matrix_ingot', -330, ingotsOwed * has(ingotRecipe, 'C')], ['neutron_ingot', 330, ingotsOwed * has(ingotRecipe, 'N')]] } as const;
/** 地面在树底下多深；田里一格方块在树的坐标里多宽 */
export const ground = 2400, block = 120;
