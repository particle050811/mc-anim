import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { assetJsonTable } from '../../资产/node资产.ts';

// 存档里的粗级照真实高度（真实地面.ts）：体素库要在 Node 里注册 asset: 钩子，vitest 里起子进程跑；数据根里没有方块表字节（刚 clone）就跳过。
const hasBytes = (() => {
  try {
    return !!assetJsonTable()['数据/场景/关键帧/方块表'];
  } catch {
    return false;
  }
})();
const fileUrl = (relPath: string) => JSON.stringify(pathToFileURL(path.join(import.meta.dirname, relPath)).href);
// 子级每列：石头垫底、沙到 sand(dx, dy) 格（全局格号，dx、dy 是这列在 2×2 里的位置），往上到 −1 是水（只在沙低于 −1 时），cover 是沙上面一格（树叶、积雪片）。
// 父级的原样 = 子级照 Mipper 合（parentTerrain 不开 seabed）；打出修过的父块内列 [最高的非水格, 那格方块, 海面那格（−1）, 海底层]，改没改
const script = (sand: string, cover: string, ground: string) => `
import { loadFarVoxelLib } from ${fileUrl('../体素库.ts')};
import { EntryTable } from ${fileUrl('../烘焙/条目.ts')};
import { fromColumnMajor, toColumnMajor } from ${fileUrl('../烘焙/区段编码.ts')};
import { parentTerrain } from ${fileUrl('./照抄.ts')};
import { trueSurface } from ${fileUrl('./真实地面.ts')};
const lib = await loadFarVoxelLib(), table = new EntryTable(lib.knowledge);
const [stone, sand, water, top] = ['minecraft:stone', ${JSON.stringify(ground)}, 'minecraft:water', ${JSON.stringify(cover || 'minecraft:air')}].map((s) => table.internState(s));
const kBottom = -8, nz = 16, sandTop = (dx, dy) => (${sand});
const cm = new Uint16Array(66 * 66 * nz).map((_, n) => {
  const col = Math.floor(n / nz), k = kBottom + n % nz, s = sandTop((col % 66 + 1) % 2, (Math.floor(col / 66) + 1) % 2);
  return k < s - 1 ? 1 : k <= s ? 2 : ${!!cover} && k === s + 1 ? 4 : k <= -1 ? 3 : 0;
});
const read = (id) => fromColumnMajor(id, kBottom, nz, cm, [0, 65535, stone, 65535, sand, 65535, water, 0, top, 0], 66 * 66);
const id = { L: 4, i: 0, j: 0 }, raw = parentTerrain(lib, table, id, read, false), truth = trueSurface(lib, table, -2);
const out = truth.fix(id, raw, (c) => truth.surfaceOf(read(c)));
const dense = toColumnMajor(out), rows = [];
for (let y = 1; y < 65; y++) for (let x = 1; x < 65; x++) {
  const col = y * 66 + x, at = (k) => k - out.kBottom < out.nz ? table.stateList[out.palette[2 * dense[col * out.nz + k - out.kBottom]]] : 'minecraft:air';
  let k = out.kBottom + out.nz - 1;
  while (k > out.kBottom && (at(k) === 'minecraft:air' || at(k) === 'minecraft:water')) k--;
  rows.push([k, at(k), at(-1), out.seabed?.[col] ?? 0]);
}
console.log(JSON.stringify({ changed: out !== raw, rows: [...new Set(rows.map((r) => r.join()))] }));
`;
const run = (sand: string, cover = '', ground = 'minecraft:sand') => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script(sand, cover, ground)], { encoding: 'utf8', cwd: path.join(import.meta.dirname, '../../..') });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').at(-1)!) as { changed: boolean; rows: string[] };
};

describe.skipIf(!hasBytes)('存档里的粗级照真实高度', () => {
  it('陆地：子列地面面 4、5 格（平均 4.5）→ 父级 2.25 格，地面在第 1 格、抬 4/16；Mipper 是第 2 格整格', () => {
    expect(run('dx ? 4 : 3')).toEqual({ changed: true, rows: ['1,minecraft:sand,minecraft:stone,4'] });
  }, 60_000);
  it('树叶盖着的列照旧（网格抬的会是树叶）', () => {
    expect(run('dx ? 4 : 3', 'minecraft:oak_leaves[distance=1,persistent=false,waterlogged=false]').changed).toBe(false);
  }, 60_000);
  it('盖积雪片：网格不抬积雪片，地面取整到整格（2.25 → 2），雪放在上面一格', () => {
    expect(run('dx ? 4 : 3', 'minecraft:snow[layers=1]')).toEqual({ changed: true, rows: ['2,minecraft:snow[layers=1],minecraft:stone,0'] });
  }, 60_000);
  it('三列水一列陆地：算水下，海底取三列水的平均，露出海面的那块陆地不要', () => {
    // 水下子列海底面 −4 + 1 = −3 格 → 父级 −1.5：海底在 −3 格、抬 8/16，海面那格是水
    expect(run('dx && dy ? 0 : -4')).toEqual({ changed: true, rows: ['-3,minecraft:sand,minecraft:water,8'] });
  }, 60_000);
  it('冰山边上三列水一列浮冰：算陆地，冰面取那列的高度（不凹成水）', () => {
    // 浮冰子列地面面 0 + 1 = 1 格 → 父级 0.5 格：冰在 −1 格、抬 8/16
    expect(run('dx && dy ? 0 : -4', '', 'minecraft:packed_ice')).toEqual({ changed: true, rows: ['-1,minecraft:packed_ice,minecraft:packed_ice,8'] });
  }, 60_000);
});
