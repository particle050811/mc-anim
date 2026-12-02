import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { assetJsonTable } from '../../资产/node资产.ts';

// 贴结构碰到区段 k底：体素库要在 Node 里注册 asset: 钩子，vitest 里起子进程跑；数据根里没有方块表字节（刚 clone）就跳过。
const hasBytes = (() => {
  try {
    return !!assetJsonTable()['数据/场景/关键帧/方块表'];
  } catch {
    return false;
  }
})();
const fileUrl = (relPath: string) => JSON.stringify(pathToFileURL(path.join(import.meta.dirname, relPath)).href);
// 一个第 0 级区段（k底 0，存两层：草、空气），在 (5, 10) 那列贴一根竖着的结构，最底下一格摆在 z0；打出那列和隔壁一列从 z0 往上的方块、新 k底、报告
const script = (column: string[], z0: number) => `
import { loadImportedVoxelLib } from ${fileUrl('../体素库.ts')};
import { EntryTable } from ${fileUrl('../烘焙/条目.ts')};
import { pasteStructure } from ${fileUrl('./贴结构.ts')};
const lib = await loadImportedVoxelLib(), table = new EntryTable(lib.knowledge);
const grass = table.internState('minecraft:grass_block[snowy=false]');
const n = 66, vox = new Uint16Array(n * n * 2).fill(1, 0, n * n);
const h = { id: { L: 0, i: 0, j: 0 }, grid: { nx: n, ny: n, nz: 2, cell: 1, origin: [0, 0, 0], vox, palette: [] }, palette: [0, 65535, grass, 65535] };
const held = new Map([['k', h]]);
const column = ${JSON.stringify(column)};
const s = { size: [1, column.length, 1], palette: column, ids: Int32Array.from(column, (_, i) => i), blockEntityCount: 0, 格式: 'schem3' };
const r = pasteStructure(lib, table, 0, [0, 0, 0], s, [5, ${z0}, -11], held, 'minecraft:stone');
const g = h.grid, k0 = g.origin[2];
const at = (x, y) => Array.from({ length: g.nz }, (_, k) => table.stateList[h.palette[2 * g.vox[(k * g.ny + y + 1) * g.nx + x + 1]]] ?? 'minecraft:air').slice(${z0} - k0);
console.log(JSON.stringify({ k0, here: at(5, 10), beside: at(6, 10), lowered: r.lowered, buried: r.buried }));
`;
const run = (column: string[], z0: number) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script(column, z0)], { encoding: 'utf8', cwd: path.join(import.meta.dirname, '../../..') });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').at(-1)!) as { k0: number; here: string[]; beside: string[]; lowered: number; buried: number };
};

describe.skipIf(!hasBytes)('贴结构碰到区段 k底', () => {
  it('水落到 k底 以下：区段往下扩到结构的底，新层先填石头再贴，隔壁列新层是石头、原来的不动', () => {
    expect(run(['minecraft:dirt', 'minecraft:water[level=0]', 'minecraft:water[level=0]', 'minecraft:air'], -3)).toEqual({
      k0: -3,
      here: ['minecraft:dirt', 'minecraft:water[level=0]', 'minecraft:water[level=0]', 'minecraft:air', 'minecraft:air'],
      beside: ['minecraft:stone', 'minecraft:stone', 'minecraft:stone', 'minecraft:grass_block[snowy=false]', 'minecraft:air'],
      lowered: 1,
      buried: 0,
    });
  }, 60_000);
  it('只有整格不透明的落到 k底 以下：不扩，跳过', () => {
    expect(run(['minecraft:dirt', 'minecraft:stone', 'minecraft:dirt'], -2)).toMatchObject({ k0: 0, lowered: 0, buried: 2 });
  }, 60_000);
});
