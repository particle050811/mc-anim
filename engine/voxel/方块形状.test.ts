import { describe, expect, it } from 'vitest';
import { FULL_CELL, columnGround, pointDepth } from '../core/体素碰撞.ts';
import { decodeBlockGrid, type BlockGridData } from './方块格.ts';
import { partialShapes, sceneCellToGame, sceneGridShapes, toSceneBoxes } from './方块形状.ts';

// 方块格.py 的格式：(调色表号, 连续格数) 的 LEB128 对，按 (y, z, x) 顺序
const encodeRuns = (cells: number[]) => {
  const bytes: number[] = [];
  const put = (v: number) => {
    do {
      let b = v & 0x7f;
      v = Math.floor(v / 128);
      if (v) b |= 0x80;
      bytes.push(b);
    } while (v);
  };
  for (let i = 0; i < cells.length; ) {
    let n = 1;
    while (i + n < cells.length && cells[i + n] === cells[i]) n++;
    put(cells[i]!);
    put(n);
    i += n;
  }
  return Buffer.from(bytes).toString('base64');
};

describe('方块形状', () => {
  it('不满一格的方块按原版外形', () => {
    expect(partialShapes('minecraft:deepslate_tile_slab[type=bottom,waterlogged=false]')).toEqual([[0, 0, 0, 1, 0.5, 1]]);
    expect(partialShapes('minecraft:deepslate_tile_slab[type=top,waterlogged=true]')).toEqual([[0, 0.5, 0, 1, 1, 1]]);
    expect(partialShapes('minecraft:deepslate_tile_slab[type=double,waterlogged=false]')).toBe(FULL_CELL);
    // 朝东的楼梯：下半格 + 东半边上层
    expect(partialShapes('minecraft:deepslate_tile_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]')).toEqual([[0, 0, 0, 1, 0.5, 1], [0.5, 0.5, 0, 1, 1, 1]]);
    // 朝北的外角左：北半边里靠西的四分之一；倒装的台阶在下半
    expect(partialShapes('minecraft:deepslate_tile_stairs[facing=north,half=top,shape=outer_left,waterlogged=false]')).toEqual([[0, 0.5, 0, 1, 1, 1], [0, 0, 0, 0.5, 0.5, 0.5]]);
    expect(partialShapes('minecraft:deepslate_tile_stairs[facing=south,half=bottom,shape=inner_right,waterlogged=false]')?.length).toBe(3);
    expect(partialShapes('minecraft:deepslate_tile_wall[east=none,north=low,south=low,up=false,waterlogged=false,west=none]')).toEqual([[5 / 16, 0, 0, 11 / 16, 14 / 16, 0.5], [5 / 16, 0, 0.5, 11 / 16, 14 / 16, 1]]);
    expect(partialShapes('minecraft:sculk_shrieker[can_summon=true,shrieking=false,waterlogged=false]')).toEqual([[0, 0, 0, 1, 0.5, 1]]);
    expect(partialShapes('minecraft:gray_carpet')).toEqual([[0, 0, 0, 1, 1 / 16, 1]]);
    expect(partialShapes('quark:ancient_chest[facing=north,type=single,waterlogged=false]')).toEqual([[1 / 16, 0, 1 / 16, 15 / 16, 14 / 16, 15 / 16]]);
    expect(partialShapes('minecraft:ladder[facing=west,waterlogged=false]')).toEqual([[13 / 16, 0, 0, 1, 1, 1]]);
    // 没体积的、认不得的
    expect(partialShapes('minecraft:sculk_vein[down=true,east=false,north=false,south=false,up=false,waterlogged=false,west=false]')).toBeNull();
    expect(partialShapes('minecraft:white_candle[candles=2,lit=true,waterlogged=false]')).toBeNull();
    expect(partialShapes('minecraft:water[level=0]')).toBeNull();
    expect(partialShapes('minecraft:deepslate')).toBeUndefined();
  });

  it('游戏格内坐标换场景格内坐标：Y = 1 − z、Z = y', () => {
    expect(toSceneBoxes(FULL_CELL)).toBe(FULL_CELL);
    // 下半砖：场景里 z 0～0.5
    expect(toSceneBoxes([[0, 0, 0, 1, 0.5, 1]])).toEqual([[0, 0, 0, 1, 1, 0.5]]);
    // 梯子贴在南面（游戏 z 13～16）→ 场景 Y 0～3/16（南 = −Y）
    expect(toSceneBoxes([[0, 0, 13 / 16, 1, 1, 1]])).toEqual([[0, 0, 0, 1, 3 / 16, 1]]);
  });

  it('方块格按场景坐标查：碎了的去掉、另放的加上', () => {
    const palette = ['minecraft:air', 'minecraft:stone', 'minecraft:stone_slab[type=bottom,waterlogged=false]', 'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]'];
    const [w, h, l] = [3, 2, 2];
    const cells = new Array(w * h * l).fill(0);
    const at = (x: number, y: number, z: number) => (y * l + z) * w + x;
    for (let x = 0; x < w; x++) for (let z = 0; z < l; z++) cells[at(x, 0, z)] = 1;
    cells[at(0, 1, 0)] = 2;
    cells[at(1, 1, 0)] = 3;
    const data: BlockGridData = { format: '方块格/1', min: [0, 0, 0], size: [w, h, l], order: 'yzx', palette, runs: encodeRuns(cells) };
    const grid = decodeBlockGrid(data);
    // 场景原点 = 游戏 (0, 0, 2)：游戏格 (x, y, z) 在场景格 (x, 1 − z, y)
    const origin = [0, 0, 2];
    const shapes = sceneGridShapes(grid, origin);
    expect(sceneCellToGame(0, 1, 1, origin)).toEqual([0, 1, 0]);
    expect(columnGround(shapes, 0.5, 1.5, 3)).toBeCloseTo(1.5); // 下半砖
    expect(columnGround(shapes, 1.75, 1.5, 3)).toBeCloseTo(2); // 楼梯东半
    expect(columnGround(shapes, 1.25, 1.5, 3)).toBeCloseTo(1.5);
    expect(columnGround(shapes, 2.5, 1.5, 3)).toBe(1); // 石头
    expect(pointDepth(shapes, [2.5, 0.5, 0.8])).toBeCloseTo(0.2);
    // 碎了：那一格的石头去掉；另放：游戏 (2, 1, 1) 放一块羊毛
    const stoneIndex = grid.indexOf(2, 0, 1);
    const changed = sceneGridShapes(grid, origin, { removed: (i) => i === stoneIndex, placed: (x, y, z) => (x === 2 && y === 1 && z === 1 ? FULL_CELL : undefined) });
    expect(pointDepth(changed, [2.5, 0.5, 0.8])).toBe(0);
    expect(columnGround(changed, 2.5, 0.5, 3)).toBe(2);
    // 范围外是空气
    expect(shapes(10, 0, 0)).toBeNull();
  });

  it('挡视线的形状：栅栏、玻璃板、铁栏杆、梯子看得穿', () => {
    const palette = ['minecraft:air', 'minecraft:dark_oak_fence[east=true,north=false,south=false,waterlogged=false,west=false]', 'minecraft:iron_bars[east=false,north=true,south=true,waterlogged=false,west=false]', 'minecraft:deepslate_tile_wall[east=none,north=low,south=low,up=true,waterlogged=false,west=none]', 'minecraft:stone'];
    const data: BlockGridData = { format: '方块格/1', min: [0, 0, 0], size: [4, 1, 1], order: 'yzx', palette, runs: encodeRuns([1, 2, 3, 4]) };
    const grid = decodeBlockGrid(data);
    const origin = [0, 0, 1];
    const body = sceneGridShapes(grid, origin), sight = sceneGridShapes(grid, origin, { sight: true });
    expect([0, 1, 2, 3].map((i) => !!body(i, 0, 0)?.length)).toEqual([true, true, true, true]);
    expect([0, 1, 2, 3].map((i) => !!sight(i, 0, 0)?.length)).toEqual([false, false, true, true]);
  });
});
