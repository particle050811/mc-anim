// 世界斩切开的那一整块下界（纯数据、纯函数）：从真存档「下界-无结构-1110」里取的一块，西面、断面往里各留一段，别处看不见就不存。
// 坐标照战场（x 东、y 上、z 南），顶层基岩的顶面就是战场的地面（y 7），岩浆面在 y −89。取料脚本 sourcing/extract/下界剖面.ts，存成一张 PNG：每像素四格，逐行是 x，行序先 z 后 y。
// 挑这一块的理由：正对镜头的西面从左到右是玄武岩三角洲、诡异森林、大空腔、一层层绯红森林，岩浆海横贯到底；断面上柱子往东正好有两层绯红森林。
import { Builder } from '../基地/搭建.ts';
import { groundY, pillar } from '../教堂外/战场.ts';

/** 这一块占的范围（格，右边不含）；cutZ 是刀走的那条线 */
export const slab = { x0: -96, x1: 224, y0: groundY - 128, y1: groundY, z0: -83, z1: 309, cutZ: 129 } as const;
/** 画出来的只到这几行（z）：再宽，外侧面就比断面还抢眼。两头各封一层石头，轮廓是一方整齐的块 */
export const shown = { z0: -44, z1: 276 } as const;
/** 存档里对应的西北角（y 从 0 起） */
export const savedCorner = { x: -552, z: 1480 } as const;
export const size = { x: slab.x1 - slab.x0, y: slab.y1 - slab.y0, z: slab.z1 - slab.z0 } as const;
/** 从西面、断面往里各存多深；再往里记成 unknown */
export const kept = 72;
export const unknown = 255;
/** 岩浆海的液面 */
export const seaY = slab.y0 + 32 - 1 / 9;
/** 存进去的方块，下标就是格子里的数 */
export const slabStates = [
  '', 'minecraft:bedrock', 'minecraft:netherrack', 'minecraft:lava', 'minecraft:basalt[axis=y]', 'minecraft:blackstone', 'minecraft:gravel', 'minecraft:magma_block', 'minecraft:glowstone', 'minecraft:nether_gold_ore', 'minecraft:nether_quartz_ore',
  'tconstruct:cobalt_ore', 'minecraft:ancient_debris', 'minecraft:soul_sand', 'minecraft:soul_soil', 'minecraft:crimson_nylium', 'minecraft:nether_wart_block', 'minecraft:crimson_stem[axis=y]', 'minecraft:shroomlight', 'minecraft:warped_nylium', 'minecraft:warped_wart_block', 'minecraft:warped_stem[axis=y]',
  'minecraft:weeping_vines_plant', 'minecraft:weeping_vines', 'minecraft:twisting_vines_plant', 'minecraft:twisting_vines', 'minecraft:crimson_roots', 'minecraft:crimson_fungus', 'minecraft:warped_roots', 'minecraft:warped_fungus', 'minecraft:nether_sprouts', 'minecraft:brown_mushroom', 'minecraft:red_mushroom', 'minecraft:fire', 'minecraft:soul_fire',
  // 下面几样存档里没有，搭上去的
  'minecraft:obsidian', 'minecraft:crying_obsidian', 'minecraft:gilded_blackstone', 'minecraft:grass_block[snowy=false]',
] as const;
const codes = new Map<string, number>(slabStates.map((s, i) => [s, i]));
export const codeOf = (state: string): number => codes.get(state) ?? codes.get(state.split('[')[0]!) ?? slabStates.findIndex((s) => s.split('[')[0] === state.split('[')[0]);
/** 存档里的状态 → 存进去的号。模组往下界加的岩层、晶洞、黑曜石尖柱换回原版的样子，免得和她那几根柱子混了 */
export const savedCode = (state: string, y: number): number => {
  const id = state.split('[')[0]!;
  if (id === 'minecraft:air') return 0;
  if (id === 'minecraft:obsidian') return y > 31 ? 0 : codeOf('minecraft:lava');
  if (id === 'create:scoria' || id === 'create:scorchia') return codeOf('minecraft:blackstone');
  if (/^minecraft:(calcite|smooth_basalt)$/.test(id) || (id.startsWith('tconstruct:') && id !== 'tconstruct:cobalt_ore')) return /bud|cluster/.test(id) ? 0 : codeOf('minecraft:netherrack');
  const code = codeOf(id);
  if (code < 0) throw new Error(`下界剖面的方块表里没有 ${state}`);
  return code;
};

/** 格子坐标 → 数组下标 */
export const cellIndex = (x: number, y: number, z: number) => ((y - slab.y0) * size.z + (z - slab.z0)) * size.x + (x - slab.x0);
export const inSlab = (x: number, y: number, z: number) => x >= slab.x0 && x < slab.x1 && y >= slab.y0 && y < slab.y1 && z >= slab.z0 && z < slab.z1;

/** 藏柱子的那个洞（看穿那一段走过的）贴进来：断面从洞正中过，两边各露半个洞、半截柱子。镜头进去时走的那口井不是世界里真有的，填回去 */
const pasteCave = (cells: Uint8Array, cave: Builder) => {
  const [x0, y0, z0] = cave.min, [sx, sy, sz] = cave.size, rock = codeOf('minecraft:netherrack');
  for (let y = y0; y < y0 + sy; y++)
    for (let z = z0; z < z0 + sz; z++)
      for (let x = x0; x < x0 + sx; x++) {
        const far = Math.hypot(x + 0.5 - pillar.x, z + 0.5 - pillar.z), code = codeOf(cave.get(x, y, z));
        if (y >= 1 || far > 23 || (code > 0 && far > 20.5)) continue;
        // 井口：洞顶以上按实心算
        const well = y > -6 && Math.abs(x + 0.5 - pillar.x) < 3 && Math.abs(z + 0.5 - pillar.z) < 4;
        cells[cellIndex(x, y, z)] = well && y > -4 ? rock : y < y0 + 5 ? codeOf('minecraft:blackstone') : code;
      }
};

/** PNG 的像素 → 整块格子（已经贴上洞和战场的草皮）。field 是战场的方块网格 */
export const readSlab = (px: Uint8Array, cave: Builder, field: Builder): Uint8Array => {
  const cells = new Uint8Array(px.buffer, px.byteOffset, size.x * size.y * size.z).slice();
  pasteCave(cells, cave);
  const grass = codeOf('minecraft:grass_block[snowy=false]'), rock = codeOf('minecraft:netherrack'), full = new Set(['minecraft:netherrack', 'minecraft:bedrock', 'minecraft:blackstone', 'minecraft:basalt', 'minecraft:magma_block', 'minecraft:gravel', 'minecraft:soul_sand', 'minecraft:soul_soil', 'minecraft:obsidian'].map(codeOf));
  for (const z of [shown.z0, shown.z1 - 1]) for (let y = slab.y0; y < slab.y1; y++) for (let x = slab.x0; x < slab.x1; x++) { const o = cellIndex(x, y, z); if (!full.has(cells[o]!)) cells[o] = rock; }
  for (let z = slab.z0; z < slab.z1; z++) for (let x = slab.x0; x < slab.x1; x++) if (field.get(x, groundY - 1, z).startsWith('minecraft:grass_block')) cells[cellIndex(x, groundY - 1, z)] = grass;
  return cells;
};
