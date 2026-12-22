import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { writeNbt } from '../nbt.ts';
import { biomeShares, readScoutGrid, scoutBox, scoutSamples, scoutTable, scoutTiles, valleySites, type ScoutGrid } from './勘察.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), '勘察-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('选址粗勘察', () => {
  it('两角不分先后，向外对齐到取样块，步长只收 2 的幂', () => {
    const box = { x0: -512, z0: -512, tilesX: 2, tilesZ: 1 };
    expect(scoutBox('-1,-300,5,-20', 8)).toEqual(box);
    expect(scoutBox('5,-20,-1,-300', 8)).toEqual(box);
    expect(scoutTiles(box, 8)).toEqual([[-512, -512], [0, -512]]);
    for (const stride of [0, 3, 512, 1.5]) expect(() => scoutBox('0,0,1,1', stride)).toThrow(/2 的幂/);
  });

  it('几块拼成一张网格：各块的调色板不同，状态和群系按名字对上；种子不对的文件拒绝', () => {
    const box = scoutBox('0,0,127,63', 1), n = scoutSamples ** 2;
    const write = (seed: string, x: number, name: string, biome: string, y: number) =>
      fs.writeFileSync(path.join(dir, `${seed}.${x}.0.nbt`), gzipSync(writeNbt({
        seed: { t: 'long', v: 7n }, x: { t: 'int', v: x }, z: { t: 'int', v: 0 }, stride: { t: 'int', v: 1 },
        heights: { t: 'intArray', v: new Int32Array(n).fill(y) }, states: { t: 'intArray', v: new Int32Array(n) }, biomeIds: { t: 'intArray', v: new Int32Array(n) },
        palette: { t: 'list', elementType: 'compound', v: [{ t: 'compound', v: { Name: { t: 'string', v: name } } }] },
        biomes: { t: 'list', elementType: 'string', v: [{ t: 'string', v: biome }] },
      })));
    write('7', 0, 'minecraft:snow_block', 'minecraft:grove', 90);
    write('7', 64, 'minecraft:stone', 'minecraft:jagged_peaks', 200);
    write('8', 0, 'minecraft:stone', 'minecraft:plains', 70);
    const g = readScoutGrid(dir, '7', box, 1);
    expect([g.nx, g.nz]).toEqual([128, 64]);
    const at = (x: number, z: number) => [g.height[z * g.nx + x], g.stateTable[g.state[z * g.nx + x]!], g.biomeTable[g.biome[z * g.nx + x]!]];
    expect(at(63, 10)).toEqual([90, 'minecraft:snow_block', 'minecraft:grove']);
    expect(at(64, 10)).toEqual([200, 'minecraft:stone', 'minecraft:jagged_peaks']);
    expect(biomeShares(g)).toEqual([['minecraft:grove', 0.5], ['minecraft:jagged_peaks', 0.5]]);
    expect(scoutTable(g).split('\n')[65]).toBe('64\t0\t200\tminecraft:jagged_peaks\tminecraft:stone');
    expect(() => readScoutGrid(dir, '8', scoutBox('0,0,1,1', 1), 1)).toThrow(/种子/);
  });

  it('雪山谷：三面有墙、留着开口的谷底才算，四面都平或四面都围死的不算', () => {
    const stride = 16, nx = 128, nz = 128;
    /** 谷底 y 100、半径 200 米，外面是 y 250 的山，开口朝东张开 open 度 */
    const land = (open: number): ScoutGrid => {
      const height = new Int16Array(nx * nz);
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const [x, z] = [(i - nx / 2) * stride, (j - nz / 2) * stride];
          height[j * nx + i] = Math.hypot(x, z) < 200 || Math.abs((Math.atan2(z, x) * 180) / Math.PI) < open / 2 ? 100 : 250;
        }
      return { seed: '1', stride, x0: (-nx / 2) * stride, z0: (-nz / 2) * stride, nx, nz, height, state: new Uint16Array(nx * nz), biome: new Uint8Array(nx * nz), stateTable: ['minecraft:snow_block'], biomeTable: ['minecraft:snowy_plains'] };
    };
    const [best] = valleySites(land(100), 1);
    expect(best).toMatchObject({ y: 100, peak: 250, biome: 'minecraft:snowy_plains' });
    expect(Math.hypot(best!.x, best!.z)).toBeLessThan(200);
    expect(valleySites(land(361))).toEqual([]);
    expect(valleySites(land(0))).toEqual([]);
  });
});
