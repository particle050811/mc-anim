// 基地用料：神社的朱漆木、漆喰、绿锈铜瓦，山体的石头，机房的深色壳。换料改这里，搭建各处只写名字。
import type { RoofMaterial } from './屋顶.ts';
import { hash, pick, state } from './搭建.ts';

const own = (n: string, p: Record<string, string | number | boolean> = {}) => state(`jiuhu_base:${n}`, p);

export const wood = {
  /** 朱漆的柱、梁、鸟居 */
  red: own('vermilion_planks'),
  redPost: own('vermilion_log', { axis: 'y' }),
  redBeamX: own('vermilion_log', { axis: 'x' }),
  redBeamZ: own('vermilion_log', { axis: 'z' }),
  redStairs: 'jiuhu_base:vermilion_stairs',
  redSlab: 'jiuhu_base:vermilion_slab',
  redFence: 'jiuhu_base:vermilion_fence',
  black: own('lacquer_planks'),
  blackPost: own('lacquer_log', { axis: 'y' }),
  blackBeamX: own('lacquer_log', { axis: 'x' }),
  blackBeamZ: own('lacquer_log', { axis: 'z' }),
  blackSlab: 'jiuhu_base:lacquer_slab',
  floor: 'minecraft:spruce_planks',
  floorSlab: 'minecraft:spruce_slab',
  floorStairs: 'minecraft:spruce_stairs',
  dark: 'minecraft:dark_oak_planks',
  darkPost: state('stripped_dark_oak_log', { axis: 'y' }),
  darkBeamX: state('stripped_dark_oak_log', { axis: 'x' }),
  darkBeamZ: state('stripped_dark_oak_log', { axis: 'z' }),
  darkSlab: 'minecraft:dark_oak_slab',
  darkFence: 'minecraft:dark_oak_fence',
  brownPost: state('stripped_spruce_log', { axis: 'y' }),
  brownBeamX: state('stripped_spruce_log', { axis: 'x' }),
  brownBeamZ: state('stripped_spruce_log', { axis: 'z' }),
  brownFence: 'minecraft:spruce_fence',
} as const;

export const wall = {
  plaster: 'youkaishomecoming:sikkui',
  framed: 'youkaishomecoming:framed_sikkui',
  grid: 'youkaishomecoming:grid_framed_sikkui',
  cross: 'youkaishomecoming:cross_framed_sikkui',
  fine: 'youkaishomecoming:fine_grid_framed_sikkui',
  gold: 'minecraft:gold_block',
} as const;

/** 绿锈铜瓦：本殿、三重塔、舞台的檐 */
export const copperRoof: RoofMaterial = {
  full: 'create:oxidized_copper_shingles',
  stairs: 'create:oxidized_copper_shingle_stairs',
  slab: 'create:oxidized_copper_shingle_slab',
  soffit: state('jiuhu_base:vermilion_slab', { type: 'top' }),
};
/** 黑瓦：住处、锻冶场、土藏 */
export const blackRoof: RoofMaterial = {
  full: 'twigs:black_silt_shingles',
  stairs: 'twigs:black_silt_shingle_stairs',
  slab: 'twigs:black_silt_shingle_slab',
  soffit: state('dark_oak_slab', { type: 'top' }),
};
/** 茅草顶：最早那间小屋、水车坊 */
export const thatchRoof: RoofMaterial = {
  full: 'jiuhu_base:kaya_planks',
  stairs: 'jiuhu_base:kaya_stairs',
  slab: 'jiuhu_base:kaya_slab',
  soffit: state('spruce_slab', { type: 'top' }),
};

/** 山体露出来的石头：大片是石头和安山岩，夹几层凝灰岩，低处和背阴处长苔 */
export const rock = (x: number, y: number, z: number) => {
  const band = Math.sin(y * 0.55 + Math.sin(x * 0.07) * 2 + Math.sin(z * 0.09) * 2);
  const r = hash(x >> 1, y >> 1, z >> 1, 3);
  if (band > 0.82) return r < 0.7 ? 'minecraft:tuff' : 'minecraft:andesite';
  if (band < -0.86) return r < 0.6 ? 'minecraft:andesite' : 'minecraft:stone';
  return pick(r, [['minecraft:stone', 60], ['minecraft:andesite', 22], ['minecraft:cobblestone', 9], ['minecraft:mossy_cobblestone', 9]]);
};
/** 石垣：台基、护坡的大块石 */
export const masonry = (x: number, y: number, z: number) =>
  pick(hash(x, y, z, 11), [['minecraft:cobblestone', 30], ['minecraft:stone', 22], ['minecraft:andesite', 22], ['minecraft:mossy_cobblestone', 14], ['minecraft:stone_bricks', 12]]);
/** 参道的石板 */
export const paving = (x: number, z: number) =>
  pick(hash(x, 0, z, 23), [['minecraft:stone_bricks', 46], ['minecraft:polished_andesite', 26], ['minecraft:andesite', 12], ['minecraft:mossy_stone_bricks', 9], ['minecraft:cracked_stone_bricks', 7]]);

export const hall = {
  /** 机房的壳：陨石砖和工业铁 */
  wall: 'ae2:sky_stone_brick',
  wallFine: 'ae2:sky_stone_small_brick',
  smooth: 'ae2:smooth_sky_stone_block',
  iron: 'create:industrial_iron_block',
  floor: 'minecraft:polished_deepslate',
  floorTile: 'minecraft:deepslate_tiles',
  grate: 'minecraft:iron_trapdoor',
  light: 'minecraft:sea_lantern',
} as const;
