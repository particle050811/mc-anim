import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { blockAt } from '../列段.ts';
import { writeNbt } from '../nbt.ts';
import { readDecl } from '../声明.ts';
import { readSeedRegion, tileSide } from './列段.ts';
import { validateSeedPack } from './流程.ts';
import { seedRegions } from './范围.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), '种子地形-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('主世界种子取材', () => {
  it('两角包含端点，跨负坐标对齐，重复和反向选区不改变顺序', () => {
    const expected = [
      { rx: -1, rz: -1, tiles: [[-64, -64]] },
      { rx: 0, rz: -1, tiles: [[0, -64], [64, -64]] },
    ];
    expect(seedRegions(['-1,-64,64,-1'])).toEqual(expected);
    expect(seedRegions(['64,-1,0,-1', '63,-62,-1,-2'])).toEqual(expected);
    expect(() => seedRegions(['-1,0,,2'])).toThrow(/四个整数/);
  });

  it('专用包不能覆盖原存档、正式底包或其他作品，不把非主世界错当主世界', () => {
    const w = readDecl('主世界-116');
    for (const name of ['主世界-116-存档', '主世界-116', '天陨主世界', '../原存档']) expect(() => validateSeedPack(w, name)).toThrow();
    expect(() => validateSeedPack({ ...w, dimension: 'twilightforest:twilight_forest' }, '测试')).toThrow(/主世界/);
  });

  it('按真实游戏高度读取花、带属性的树叶和未取样空列，拒绝错种子和错位的瓦片', () => {
    const seed = '-8300000000000000123';
    const counts = new Int32Array(tileSide ** 2).fill(2);
    const runs: number[] = [];
    for (let i = 0; i < counts.length; i++) {
      if (i === tileSide + 2) {
        counts[i] = 5;
        runs.push(76, 0, 0, 75, 2, 0, 71, 0, 0, 70, 3, 0, -64, 1, 0);
      } else runs.push(70, 0, 0, -64, 1, 0);
    }
    const bytes = writeNbt({
      x: { t: 'int', v: -64 }, z: { t: 'int', v: 512 }, seed: { t: 'long', v: BigInt(seed) },
      minY: { t: 'int', v: -64 }, maxY: { t: 'int', v: 512 },
      counts: { t: 'intArray', v: counts }, runs: { t: 'intArray', v: runs },
      biomes: { t: 'list', elementType: 'string', v: [{ t: 'string', v: 'minecraft:flower_forest' }] },
      palette: { t: 'list', elementType: 'compound', v: [
        { t: 'compound', v: { Name: { t: 'string', v: 'minecraft:air' } } },
        { t: 'compound', v: { Name: { t: 'string', v: 'minecraft:dirt' } } },
        { t: 'compound', v: { Name: { t: 'string', v: 'minecraft:oak_leaves' }, Properties: { t: 'compound', v: {
          persistent: { t: 'string', v: 'false' }, distance: { t: 'string', v: '2' }, waterlogged: { t: 'string', v: 'false' },
        } } } },
        { t: 'compound', v: { Name: { t: 'string', v: 'minecraft:poppy' } } },
      ] },
    });
    fs.writeFileSync(path.join(dir, '-64.512.nbt'), gzipSync(bytes));
    const region = seedRegions(['-64,512,-1,575'])[0]!;
    const r = readSeedRegion(dir, seed, region);
    expect(blockAt(r, -62, 70, 513)).toEqual({ state: 'minecraft:poppy', biome: 'minecraft:flower_forest' });
    expect(blockAt(r, -62, 75, 513)?.state).toBe('minecraft:oak_leaves[waterlogged=false]');
    expect(blockAt(r, -62, 74, 513)?.state).toBe('minecraft:air');
    expect(blockAt(r, -62, -64, 513)?.state).toBe('minecraft:dirt');
    expect(blockAt(r, -65, 70, 513)).toBeNull();
    expect(() => readSeedRegion(dir, '116', region)).toThrow(/种子/);
    expect(() => readSeedRegion(dir, seed, { ...region, rz: 0 })).toThrow(/坐标/);
  });
});
