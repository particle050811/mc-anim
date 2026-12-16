// 临时取材模组（sourcing/seedgen/Tile.java）每块写一个 NBT。只读本次点名的块，
// 不把沙盒出生点、历史存档或上一次取样混进来。按游戏坐标组装，烘焙端仍只认标准列段。
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readNbt, type Compound } from '../nbt.ts';
import { columnIndex, REGION_COLUMN_COUNT, startTable, type UnpackedColumnSegmentRegion } from '../列段.ts';
import { stateString } from '../存档.ts';

export const tileSide = 64;
export type Origin = [number, number];
export type SeedRegion = { rx: number; rz: number; tiles: Origin[] };

const paletteIndex = (names: string[], limit: number) => {
  const ids = new Map(names.map((name, i) => [name, i]));
  return (name: string) => {
    let id = ids.get(name);
    if (id === undefined) {
      if (names.length === limit) throw new Error(`种子地形区域色板超出 ${limit} 项：${name}`);
      id = names.push(name) - 1;
      ids.set(name, id);
    }
    return id;
  };
};

export const readSeedRegion = (dir: string, seed: string, region: SeedRegion): UnpackedColumnSegmentRegion => {
  const { rx, rz } = region;
  const counts = new Uint16Array(REGION_COLUMN_COUNT);
  const stateTable = ['minecraft:air'], biomeTable: string[] = [];
  const stateId = paletteIndex(stateTable, 65536), biomeId = paletteIndex(biomeTable, 256);
  let yBottom = 0, yTop = -1;
  const tiles = region.tiles.map(([x, z], n) => {
    const file = path.join(dir, `${x}.${z}.nbt`);
    const tag = readNbt(gunzipSync(fs.readFileSync(file)));
    if (tag.seed !== BigInt(seed) || tag.x !== x || tag.z !== z || x >> 9 !== rx || z >> 9 !== rz || x % tileSide || z % tileSide)
      throw new Error(`${file} 种子或坐标不符`);
    if (!n) {
      yBottom = tag.minY as number;
      yTop = (tag.maxY as number) - 1;
    }
    if (tag.minY !== yBottom || tag.maxY !== yTop + 1 || yBottom < -32768 || yTop > 32767 || yBottom >= yTop)
      throw new Error(`${file} 维度高度不符`);
    const states = (tag.palette as Compound[]).map((b) => stateId(stateString(b.Name as string, b.Properties as Record<string, string>)));
    const biomes = (tag.biomes as string[]).map(biomeId);
    const { counts: lengths, runs } = tag;
    if (!(lengths instanceof Int32Array) || lengths.length !== tileSide ** 2 || !(runs instanceof Int32Array))
      throw new Error(`${file} 列段数组不完整`);
    const base = columnIndex(rx, rz, x, z);
    let total = 0;
    for (let i = 0; i < lengths.length; i++) {
      const col = base + Math.floor(i / tileSide) * 512 + i % tileSide;
      const size = lengths[i]!;
      if (counts[col] || size <= 0 || size > yTop - yBottom + 1) throw new Error(`${file} 第 ${i} 列重复或段数异常`);
      counts[col] = size;
      total += size;
    }
    if (total * 3 !== runs.length) throw new Error(`${file} 段数与数据长度不符`);
    return { file, base, states, biomes, runs };
  });
  // 先算各列在整个区域的偏移，再按块写进连续数组；没采的地方保持空列。
  const runStarts = startTable(counts), size = runStarts[REGION_COLUMN_COUNT]!;
  const state = new Uint16Array(size), bottom = new Int16Array(size), biome = new Uint8Array(size);
  for (const { file, base, states, biomes, runs } of tiles) {
    let p = 0;
    for (let row = 0; row < tileSide; row++) {
      const first = base + row * 512;
      for (let c = first; c < first + tileSide; c++) {
        let top = yTop + 1;
        for (let j = runStarts[c]!; j < runStarts[c + 1]!; j++) {
          const y = runs[p++]!, st = states[runs[p++]!], bi = biomes[runs[p++]!];
          if (y >= top || y < yBottom || st === undefined || bi === undefined)
            throw new Error(`${file} 第 ${c} 列高度或色板号非法`);
          bottom[j] = top = y;
          state[j] = st;
          biome[j] = bi;
        }
        if (top !== yBottom) throw new Error(`${file} 第 ${c} 列没到底`);
      }
    }
  }
  return { rx, rz, seed, yBottom, yTop, stateTable, biomeTable, 段数: counts, runStarts, state, bottom, biome };
};
