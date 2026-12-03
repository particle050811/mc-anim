// 方块状态 → 格里的形状（几个盒子），给 engine/core/体素碰撞.ts 查穿模、找地面、射线挡没挡。纯模块。
// 整格的（真实方块表的「满」「遮」，即 方块格.ts 的 paletteSolid）给整格；不满一格又看得见、挡得住人的，按原版 1.20.1 的外形（像素，16 = 一格；墙、栅栏取画出来的高度，不取 1.5 格的碰撞高）：
// 半砖、楼梯、墙、栅栏、玻璃板和铁栏杆、地毯、雪层、感测体和尖啸体、箱子、灯笼、梯子、活板门、讲台、营火、头颅、中继器和比较器、活塞（当整格）。
// 花草、幽匿脉络、发光地衣、蜡烛、火把、红石线、拉杆、压力板、紫水晶芽、火、液体这些没体积或很小的当空；没列的不满一格的方块也当空（partialShapes 返回 undefined）。
// 挡视线（sight）另算：栅栏、玻璃板、铁栏杆、梯子看得穿，挡不住人，当空（6-破墙追击 一根栅栏柱挡在黄叛胸口、头前面，画面上人还看得见）。
// 坐标：partialShapes 给游戏坐标的格内盒子（x 东、y 上、z 南，0～1）；sceneGridShapes 按场景坐标查（场景 = (x − ox, oz − z, y − oy)，同 方块崩碎计划.ts），盒子换成场景的格内坐标。
import { FULL_CELL, type CellBox, type CellShapes } from '../core/体素碰撞.ts';
import type { BlockGrid } from './方块格.ts';

type Px = readonly [number, number, number, number, number, number];
const px = (...boxes: Px[]): CellBox[] => boxes.map((b) => b.map((v) => v / 16) as unknown as CellBox);

/** 方块状态串里的属性（"minecraft:oak_stairs[facing=east,half=bottom]" → { facing: 'east', half: 'bottom' }） */
const propsOf = (state: string): Record<string, string> => {
  const m = /\[(.*)\]$/.exec(state);
  if (!m) return {};
  return Object.fromEntries(m[1]!.split(',').map((kv) => kv.split('=') as [string, string]));
};

// 朝向的左手边（站在方块上朝 facing 看）：北 → 西、东 → 北、南 → 东、西 → 南
const leftOf: Record<string, string> = { north: 'west', east: 'north', south: 'east', west: 'south' };
const opposite: Record<string, string> = { north: 'south', south: 'north', east: 'west', west: 'east' };
// 水平方向占的半边（像素）：[x0, x1, z0, z1]
const halfOf: Record<string, [number, number, number, number]> = { north: [0, 16, 0, 8], south: [0, 16, 8, 16], west: [0, 8, 0, 16], east: [8, 16, 0, 16] };
const quarter = (a: string, b: string): [number, number, number, number] => {
  const [ax0, ax1, az0, az1] = halfOf[a]!, [bx0, bx1, bz0, bz1] = halfOf[b]!;
  return [Math.max(ax0, bx0), Math.min(ax1, bx1), Math.max(az0, bz0), Math.min(az1, bz1)];
};

// 楼梯（StairBlock）：底下（或顶上）半格 + 另一半高里台阶那一块：straight 朝 facing 的半边，outer_* 朝 facing 那半边里靠左 / 右的四分之一，
// inner_* 朝 facing 的半边再加背面靠左 / 右的四分之一
const stairs = (p: Record<string, string>): CellBox[] => {
  const facing = p.facing ?? 'north', top = p.half === 'top';
  const left = leftOf[facing]!, right = opposite[left]!, back = opposite[facing]!;
  const base: Px = top ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16];
  const [y0, y1] = top ? [0, 8] : [8, 16];
  const parts: [number, number, number, number][] = [];
  const shape = p.shape ?? 'straight';
  if (shape === 'straight') parts.push(halfOf[facing]!);
  else if (shape === 'outer_left') parts.push(quarter(facing, left));
  else if (shape === 'outer_right') parts.push(quarter(facing, right));
  else if (shape === 'inner_left') parts.push(halfOf[facing]!, quarter(back, left));
  else if (shape === 'inner_right') parts.push(halfOf[facing]!, quarter(back, right));
  return px(base, ...parts.map(([x0, x1, z0, z1]): Px => [x0, y0, z0, x1, y1, z1]));
};

// 墙：中柱 4～12（up=true 时），连出去的一截宽 5～11，low 高 14、tall 高 16
const wall = (p: Record<string, string>): CellBox[] => {
  const boxes: Px[] = [];
  if (p.up === 'true') boxes.push([4, 0, 4, 12, 16, 12]);
  const arm = (side: string): Px | null => {
    const h = p[side] === 'tall' ? 16 : p[side] === 'low' ? 14 : 0;
    if (!h) return null;
    return side === 'north' ? [5, 0, 0, 11, h, 8] : side === 'south' ? [5, 0, 8, 11, h, 16] : side === 'west' ? [0, 0, 5, 8, h, 11] : [8, 0, 5, 16, h, 11];
  };
  for (const side of ['north', 'south', 'west', 'east']) {
    const b = arm(side);
    if (b) boxes.push(b);
  }
  return px(...boxes);
};

// 栅栏：柱 6～10 高 16，连出去的两根横杆合成一块 7～9、高 6～15；玻璃板、铁栏杆：中间 7～9，连出去的一截到格边
const fence = (p: Record<string, string>): CellBox[] => {
  const boxes: Px[] = [[6, 0, 6, 10, 16, 10]];
  if (p.north === 'true') boxes.push([7, 6, 0, 9, 15, 6]);
  if (p.south === 'true') boxes.push([7, 6, 10, 9, 15, 16]);
  if (p.west === 'true') boxes.push([0, 6, 7, 6, 15, 9]);
  if (p.east === 'true') boxes.push([10, 6, 7, 16, 15, 9]);
  return px(...boxes);
};
const pane = (p: Record<string, string>): CellBox[] => {
  const boxes: Px[] = [[7, 0, 7, 9, 16, 9]];
  if (p.north === 'true') boxes.push([7, 0, 0, 9, 16, 7]);
  if (p.south === 'true') boxes.push([7, 0, 9, 9, 16, 16]);
  if (p.west === 'true') boxes.push([0, 0, 7, 7, 16, 9]);
  if (p.east === 'true') boxes.push([9, 0, 7, 16, 16, 9]);
  return px(...boxes);
};
// 贴着一面的薄板（梯子、打开的活板门）：facing 是朝外的方向，板贴在背面
const plate = (facing: string): CellBox[] =>
  px(facing === 'north' ? [0, 0, 13, 16, 16, 16] : facing === 'south' ? [0, 0, 0, 16, 16, 3] : facing === 'west' ? [13, 0, 0, 16, 16, 16] : [0, 0, 0, 3, 16, 16]);

/** 不满一格的方块的形状（游戏格内坐标）：认得的给盒子（没体积的给 null），认不得的给 undefined（交给真实方块表的满不满） */
export const partialShapes = (state: string): readonly CellBox[] | null | undefined => {
  const name = state.replace(/\[.*$/, '').replace(/^[^:]+:/, '');
  const p = propsOf(state);
  if (/_slab$/.test(name)) return p.type === 'double' ? FULL_CELL : px(p.type === 'top' ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16]);
  if (/_stairs$/.test(name)) return stairs(p);
  if (/_wall$/.test(name)) return wall(p);
  if (/_fence$/.test(name)) return fence(p);
  if (/_pane$/.test(name) || name === 'iron_bars') return pane(p);
  if (/_carpet$/.test(name) || name === 'moss_carpet') return px([0, 0, 0, 16, 1, 16]);
  if (name === 'snow') return px([0, 0, 0, 16, 2 * Number(p.layers ?? 1), 16]);
  if (name === 'sculk_sensor' || name === 'calibrated_sculk_sensor' || name === 'sculk_shrieker') return px([0, 0, 0, 16, 8, 16]);
  if (/chest$/.test(name)) return px([1, 0, 1, 15, 14, 15]);
  if (name === 'lantern' || name === 'soul_lantern') return p.hanging === 'true' ? px([5, 1, 5, 11, 8, 11], [6, 8, 6, 10, 10, 10]) : px([5, 0, 5, 11, 7, 11], [6, 7, 6, 10, 9, 10]);
  if (name === 'ladder') return plate(p.facing ?? 'north');
  if (/_trapdoor$/.test(name)) return p.open === 'true' ? plate(p.facing ?? 'north') : px(p.half === 'top' ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16]);
  if (name === 'lectern') return px([0, 0, 0, 16, 2, 16], [4, 2, 4, 12, 13, 12], [0, 13, 0, 16, 15, 16]);
  if (name === 'campfire' || name === 'soul_campfire') return px([0, 0, 0, 16, 7, 16]);
  if (/_(skull|head)$/.test(name) && !/_wall_/.test(name)) return px([4, 0, 4, 12, 8, 12]);
  if (/_wall_(skull|head)$/.test(name)) return px([4, 4, 4, 12, 12, 12]);
  if (name === 'repeater' || name === 'comparator') return px([0, 0, 0, 16, 2, 16]);
  if (name === 'piston' || name === 'sticky_piston') return FULL_CELL;
  if (/^(air|cave_air|void_air|water|lava|bubble_column)$/.test(name)) return null;
  if (/(vein|lichen|vine|vines|candle|torch|wire|lever|pressure_plate|_bud|cluster|fire|button|rail|sapling|flower|grass|fern|roots|sprouts|mushroom|piston_head|moving_piston|tripwire|cobweb|light)$/.test(name)) return null;
  return undefined;
};

/** 游戏格内的盒子 → 场景格内的盒子（场景 X = x、Y = 1 − z、Z = y） */
export const toSceneBoxes = (boxes: readonly CellBox[]): readonly CellBox[] =>
  boxes === FULL_CELL ? FULL_CELL : boxes.map((b) => [b[0], 1 - b[5], b[1], b[3], 1 - b[2], b[4]] as CellBox);

/** 看得穿的（挡视线时当空）：栅栏、玻璃板、铁栏杆、梯子 */
const seeThrough = (state: string) => /(_fence|_pane|^iron_bars|^ladder)$/.test(state.replace(/\[.*$/, '').replace(/^[^:]+:/, ''));
/** 方块格每个调色表号的形状（游戏格内坐标）：表里满或遮的给整格，别的按 partialShapes，认不得的当空；sight：挡视线用，看得穿的也当空 */
export const paletteShapes = (grid: BlockGrid, sight = false): (readonly CellBox[] | null)[] =>
  grid.palette.map((state, i) => (i === 0 || (sight && seeThrough(state)) ? null : grid.paletteSolid[i] ? FULL_CELL : (partialShapes(state) ?? null)));

export type GridShapeOptions = {
  /** 这一格（方块格下标）不算了：碎了、挖走了 */
  removed?: (index: number) => boolean;
  /** 另外放的方块（游戏坐标的格）：给形状（游戏格内坐标）就用它，undefined 照方块格 */
  placed?: (gx: number, gy: number, gz: number) => readonly CellBox[] | undefined;
  /** 查挡视线的形状（看得穿的当空），不是挡人的 */
  sight?: boolean;
};
/** 场景格 → 游戏格 */
export const sceneCellToGame = (i: number, j: number, k: number, origin: readonly number[]): [number, number, number] => [i + origin[0]!, k + origin[1]!, origin[2]! - 1 - j];

// 调色表的场景形状按方块格只换一次（逐帧换碎格、羊毛时每帧都要建一个查询函数）；挡人、挡视线各一份
const sceneCache = [new WeakMap<BlockGrid, (readonly CellBox[] | null)[]>(), new WeakMap<BlockGrid, (readonly CellBox[] | null)[]>()] as const;
const placedCache = new WeakMap<readonly CellBox[], readonly CellBox[]>();
/** 方块格按场景坐标查形状（origin 是场景原点的游戏坐标）；方块格范围外是空气 */
export const sceneGridShapes = (grid: BlockGrid, origin: readonly number[], o: GridShapeOptions = {}): CellShapes => {
  const cache = sceneCache[o.sight ? 1 : 0];
  let scene = cache.get(grid);
  if (!scene) cache.set(grid, (scene = paletteShapes(grid, o.sight).map((b) => (b ? toSceneBoxes(b) : null))));
  const palette = scene;
  const [ox, oy, oz] = [origin[0]!, origin[1]!, origin[2]!];
  return (i, j, k) => {
    const gx = i + ox, gy = k + oy, gz = oz - 1 - j;
    if (o.placed) {
      const extra = o.placed(gx, gy, gz);
      if (extra) {
        let s = placedCache.get(extra);
        if (!s) placedCache.set(extra, (s = toSceneBoxes(extra)));
        return s;
      }
    }
    const index = grid.indexOf(gx, gy, gz);
    if (index < 0 || (o.removed && o.removed(index))) return null;
    return palette[grid.cells[index]!]!;
  };
};
