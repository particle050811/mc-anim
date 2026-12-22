// 基地的方块光和天光：照游戏的灌水法一格降一级，方块光按颜色分组灌（灯笼的暖黄、灵魂火的青、控制器的蓝……），天光从天上直落再往屋里漫。
// 只算每格的光级（0～15），怎么变成亮度、怎么和太阳叠在一起由画面定。纯计算，不引 engine：正式画面和软件预览共用。
import { idOf, propsOf } from './搭建.ts';

export type LightColor = 'warm' | 'soul' | 'cool' | 'red' | 'violet' | 'green' | 'blue' | 'plasma';
/** 各组光的颜色（线性，乘在被照的面上） */
export const lightColors: Record<LightColor, readonly [number, number, number]> = {
  warm: [1, 0.64, 0.34], soul: [0.3, 0.78, 0.92], cool: [0.8, 0.92, 1], red: [1, 0.22, 0.12],
  violet: [0.56, 0.2, 1], green: [0.3, 1, 0.42], blue: [0.18, 0.32, 1], plasma: [0.12, 0.04, 0.012],
};
export const lightGroups = Object.keys(lightColors) as LightColor[];

type Emit = readonly [LightColor, number];
const lit = (p: Record<string, string>) => p.lit === 'true' || p.active === 'true' || p.powered === 'true';
const always: Record<string, Emit> = {
  'minecraft:lantern': ['warm', 15], 'minecraft:torch': ['warm', 14], 'minecraft:wall_torch': ['warm', 14], 'minecraft:jack_o_lantern': ['warm', 15], 'minecraft:glowstone': ['warm', 15], 'minecraft:shroomlight': ['warm', 15],
  'minecraft:fire': ['warm', 15], 'minecraft:lava': ['warm', 15], 'minecraft:lava_cauldron': ['warm', 15], 'mcwlights:red_paper_lamp': ['warm', 14], 'mcwlights:white_paper_lamp': ['warm', 14], 'twigs:lamp': ['warm', 15], 'twigs:paper_lantern': ['warm', 13],
  'quark:paper_lantern': ['warm', 13], 'youkaishomecoming:moon_lantern': ['warm', 14], 'quark:blaze_lantern': ['warm', 15], 'thermal:lumium_glass': ['warm', 15], 'mekanism:block_refined_glowstone': ['warm', 15],
  'minecraft:ochre_froglight': ['warm', 15], 'minecraft:sea_lantern': ['cool', 15], 'ae2:quartz_fixture': ['cool', 14], 'minecraft:pearlescent_froglight': ['cool', 15], 'minecraft:end_rod': ['cool', 14], 'minecraft:beacon': ['cool', 15], 'goety:freezing_lamp': ['cool', 14],
  'minecraft:soul_lantern': ['soul', 11], 'minecraft:soul_torch': ['soul', 11], 'minecraft:soul_fire': ['soul', 13], 'twigs:soul_lamp': ['soul', 13], 'goety:resonance_crystal': ['soul', 10], 'goety:night_beacon': ['violet', 11], 'goety:void_block': ['violet', 10],
  'minecraft:crying_obsidian': ['violet', 8], 'goety:cursed_cage': ['soul', 6], 'minecraft:sculk': ['soul', 2], 'jiuhu_base:quantum_shell': ['violet', 7], 'advanced_ae:quantum_core': ['violet', 12], 'jiuhu_base:cpu_accelerator': ['violet', 6],
  'jiuhu_base:plasma': ['plasma', 15], 'mekanismgenerators:fusion_reactor_controller': ['plasma', 9], 'mekanism:teleporter': ['green', 10], 'jiuhu_base:energy_cube_ultimate': ['green', 6],
};
const byState: [RegExp, (p: Record<string, string>) => Emit | null][] = [
  [/^goety:shriek_obelisk$/, (p) => (p.powered === 'true' ? ['soul', 14] : null)],
  [/^goety:.*soul_brazier$/, (p) => (lit(p) ? ['soul', 13] : null)],
  [/^goety:.*brazier$/, (p) => (lit(p) ? ['warm', 13] : null)],
  [/^jiuhu_base:stone_lantern$/, (p) => (p.part === 'warm' ? ['warm', 14] : p.part === 'soul' ? ['soul', 12] : null)],
  [/^goety:dark_altar/, (p) => (lit(p) ? ['green', 7] : null)],
  [/_candle$|^minecraft:candle$|candlestick$/, (p) => (p.lit === 'false' ? null : ['warm', 10])],
  [/campfire$/, (p) => (p.lit === 'false' ? null : ['warm', 15])],
  [/furnace$|^minecraft:smoker$|^farmersdelight:stove$|smeltery_controller$|foundry_controller$/, (p) => (lit(p) ? ['warm', 12] : null)],
  [/^minecraft:redstone_lamp$/, (p) => (lit(p) ? ['warm', 15] : null)],
  [/^ae2:controller$/, () => ['blue', 9]],
  [/^thermal:machine_insolator$/, (p) => (lit(p) ? ['warm', 9] : null)],
  [/^thermal:(machine|device|dynamo)_/, (p) => (lit(p) ? ['warm', 6] : null)],
  [/^hostilenetworks:/, () => ['soul', 6]],
  [/^avaritia:.*collector$/, () => ['soul', 6]],
  [/^avaritia:.*compressor$/, () => ['blue', 4]],
  [/^mekanism:.*(_factory|crusher|chamber|smelter|infuser|sawmill|combiner|heater)$/, (p) => (lit(p) ? ['warm', 5] : null)],
  [/^jiuhu_base:cpu_/, () => ['violet', 5]],
  [/^jiuhu_base:energy_cube_/, () => ['green', 6]],
];
/** 方块状态发什么光；不发光返回 null */
export const emission = (s: string): Emit | null => {
  if (!s) return null;
  const id = idOf(s);
  if (always[id]) return always[id]!;
  const hit = byState.find(([re]) => re.test(id));
  return hit ? hit[1](propsOf(s)) : null;
};

export type LightGrid = { min: readonly [number, number, number]; size: readonly [number, number, number]; cells: Uint16Array };
export type BakedLight = { sky: Uint8Array; block: Record<LightColor, Uint8Array> };

/** stops[状态号]：1 = 挡光（整格不透明）；dims[状态号]：树叶、水这类每格多降一级 */
export const bakeLight = ({ size, cells }: LightGrid, palette: readonly string[], stops: Uint8Array, dims: Uint8Array): BakedLight => {
  const [sx, sy, sz] = size, n = cells.length, layer = sx * sz;
  const queue = new Int32Array(n);
  // 从队列里的格往外灌：邻格的级比这格少一（树叶、水少二）就改写再入队
  const flood = (field: Uint8Array, count: number) => {
    let head = 0, tail = count;
    const visit = (o: number, l: number) => {
      const c = cells[o]!;
      if (stops[c]) return;
      const v = l - 1 - dims[c]!;
      if (v > field[o]!) {
        field[o] = v;
        queue[tail] = o;
        if (++tail === n) tail = 0;
      }
    };
    while (head !== tail) {
      const o = queue[head]!;
      if (++head === n) head = 0;
      const l = field[o]!;
      if (l <= 1) continue;
      const x = o % sx, z = Math.floor((o % layer) / sx), y = Math.floor(o / layer);
      if (x > 0) visit(o - 1, l);
      if (x < sx - 1) visit(o + 1, l);
      if (z > 0) visit(o - sx, l);
      if (z < sz - 1) visit(o + sx, l);
      if (y > 0) visit(o - layer, l);
      if (y < sy - 1) visit(o + layer, l);
    }
  };
  const sky = new Uint8Array(n);
  let count = 0;
  for (let c = 0; c < layer; c++) {
    let l = 15;
    for (let y = sy - 1; y >= 0 && l > 0; y--) {
      const o = y * layer + c, s = cells[o]!;
      if (stops[s]) break;
      l -= dims[s]!;
      if (l <= 0) break;
      sky[o] = l;
    }
  }
  // 只有旁边还有更暗的格才需要往外灌
  for (let o = 0; o < n; o++) {
    const l = sky[o]!;
    if (l < 2) continue;
    const x = o % sx, z = Math.floor((o % layer) / sx);
    const darker = (q: number) => sky[q]! < l - 1 && !stops[cells[q]!];
    if ((x > 0 && darker(o - 1)) || (x < sx - 1 && darker(o + 1)) || (z > 0 && darker(o - sx)) || (z < sz - 1 && darker(o + sx)) || (o >= layer && darker(o - layer))) queue[count++] = o;
  }
  flood(sky, count);
  const emits = palette.map(emission);
  const block = {} as Record<LightColor, Uint8Array>;
  for (const g of lightGroups) {
    const field = new Uint8Array(n);
    let k = 0;
    const own = emits.map((e) => (e && e[0] === g ? e[1] : 0));
    if (own.some((v) => v > 0)) for (let o = 0; o < n; o++) if (own[cells[o]!]) { field[o] = own[cells[o]!]!; queue[k++] = o; }
    if (k) flood(field, k);
    block[g] = field;
  }
  return { sky, block };
};

/** 光级 → 亮度（0～1）：近处亮、远处很快暗下去 */
export const levelToLight = (l: number) => {
  const f = l / 15;
  return f * f * (0.35 + 0.65 * f);
};
