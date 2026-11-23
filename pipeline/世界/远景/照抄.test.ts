import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assetJsonTable } from '../../资产/node资产.ts';
import { intersects, landmarkState, sampleIndex, transformColumn } from './照抄.ts';

describe('真实来源地块', () => {
  it('巨人小屋连云底一起排除，普通林冠仍可照抄', () => {
    for (const state of ['giant_leaves[persistent=true]', 'fluffy_cloud', 'wispy_cloud', 'giant_log']) expect(landmarkState(`twilightforest:${state}`)).toBe(true);
    expect(landmarkState('twilightforest:canopy_leaves')).toBe(false);
  });
  it('有多个来源时，相邻样地使用不相交的来源池', () => {
    for (const count of [1, 2, 3, 48]) for (const roll of [0, 0.5, 0.99999]) {
      const index = sampleIndex(count, -2, 3, roll);
      expect(index).toBeLessThan(count);
      if (count > 1) for (const [x,y] of [[-1,3],[-2,2]] as const) expect(sampleIndex(count,x,y,0.99999-roll) % 2).not.toBe(index % 2);
    }
  });
  it('八种姿态各自一一映射，不把转过的行抄成同一列', () => {
    const poses = Array.from({ length: 8 }, (_, pose) => Array.from({ length: 256 }, (_, index) => transformColumn(index % 16, index >> 4, pose)));
    expect(new Set(poses.map(pose => pose.join(','))).size).toBe(8);
    for (const pose of poses) expect([...pose].sort((left, right) => left - right)).toEqual(poses[0]);
  });

  it('以游戏坐标排除碰到结构或留出区的整块，不误排负坐标另一边', () => {
    const origin: [number, number, number] = [-6144, 0, 2048];
    const id = { L: 3, i: -1, j: 1 };
    expect(intersects(id, origin, [[-6145, 1024, -6145, 1024]])).toBe(true);
    expect(intersects(id, origin, [[-6144, 1024, -6144, 1024], [-6200, 1536, -6200, 1536]])).toBe(false);
  });
});

// 粗级海底（parentTerrain 的 seabed）：体素库要在 Node 里注册 asset: 钩子，vitest 里起子进程跑；数据根里没有方块表字节（刚 clone）就跳过。
const hasBytes = (() => {
  try {
    const t = assetJsonTable();
    return !!t['数据/场景/关键帧/方块表'];
  } catch {
    return false;
  }
})();
const fileUrl = (relPath: string) => JSON.stringify(pathToFileURL(path.join(import.meta.dirname, relPath)).href);
// 子级一格 8 米、海面那格是 −1（主世界 oy 64）；每列一样：石头到 floor − 1，floor 是沙，往上到 −1 是水；ice 时 −1 换成冰（每个 2×2 里冰几列）；childRaise 是子级每列的海底层。
// 打出父块每列的 [海底格, 海底方块, 海面那格方块, 海底层]
const seabedScript = (floor: number, seabed: boolean, ice: 0 | 1 | 4, childRaise: number) => `
import { loadFarVoxelLib } from ${fileUrl('../体素库.ts')};
import { EntryTable } from ${fileUrl('../烘焙/条目.ts')};
import { fromColumnMajor, toColumnMajor } from ${fileUrl('../烘焙/区段编码.ts')};
import { parentTerrain } from ${fileUrl('./照抄.ts')};
const lib = await loadFarVoxelLib(), table = new EntryTable(lib.knowledge);
const [stone, sand, water, ice] = ['minecraft:stone', 'minecraft:sand', 'minecraft:water', 'minecraft:ice'].map((s) => table.internState(s));
const kBottom = -8, nz = 8, column = Array.from({ length: nz }, (_, h) => (kBottom + h < ${floor} ? 1 : kBottom + h === ${floor} ? 2 : 3));
// 围边占 1 列，子列 2a、2b（偶数）在数组里是奇数号：每个 2×2 的西北那列
const iced = (col) => ${ice} === 4 || (${ice} === 1 && col % 66 % 2 === 1 && Math.floor(col / 66) % 2 === 1);
const cm = new Uint16Array(66 * 66 * nz).map((_, n) => (n % nz === nz - 1 && iced(Math.floor(n / nz)) ? 4 : column[n % nz]));
const read = (id) => ({ ...fromColumnMajor(id, kBottom, nz, cm, [0, 65535, stone, 65535, sand, 65535, water, 0, ice, 65535], 66 * 66), ...(${childRaise} ? { seabed: new Uint8Array(66 * 66).fill(${childRaise}) } : {}) });
const out = parentTerrain(lib, table, { L: 4, i: 0, j: 0 }, read, ${seabed});
const dense = toColumnMajor(out), rows = [];
for (let col = 0; col < 66 * 66; col++) {
  const at = (k) => table.stateList[out.palette[2 * dense[col * out.nz + k - out.kBottom]]];
  let k = -1;
  while (at(k) === 'minecraft:water' || at(k) === 'minecraft:ice') k--;
  rows.push([k, at(k), at(-1), out.seabed?.[col] ?? 0]);
}
console.log(JSON.stringify(rows));
`;
const runSeabed = (floor: number, seabed: boolean, ice: 0 | 1 | 4 = 0, childRaise = 0) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', seabedScript(floor, seabed, ice, childRaise)], { encoding: 'utf8', cwd: path.join(import.meta.dirname, '../../..') });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').at(-1)!) as [number, string, string, number][];
};

describe.skipIf(!hasBytes)('粗级海底照子级', () => {
  it('浅海：Mipper 把沙胀进海面那格；照子级的海底面在真实高度（子级 −8 米 = 父级海面那格的半格），顶上是沙', () => {
    expect(new Set(runSeabed(-2, false).map(([, , top]) => top))).toEqual(new Set(['minecraft:sand']));
    expect(new Set(runSeabed(-2, true).map((row) => row.join()))).toEqual(new Set(['-2,minecraft:sand,minecraft:water,8']));
  });
  it('海底面落在两档正中：Mipper 一律往上胀；照子级的不取整，海底那格往上抬半格', () => {
    expect(new Set(runSeabed(-4, false).map(([k]) => k))).toEqual(new Set([-2]));
    expect(new Set(runSeabed(-4, true).map((row) => row.join()))).toEqual(new Set(['-3,minecraft:sand,minecraft:water,8']));
  }, 60_000);
  it('子级带海底层：父级的海底面照子级抬过的高度平均', () => {
    // 子级海底面 −3 + 1 + 8/16 = −1.5 格 → 父级 −0.75 格：海底是 −2 格，抬 4/16
    expect(new Set(runSeabed(-3, true, 0, 8).map((row) => row.join()))).toEqual(new Set(['-2,minecraft:sand,minecraft:water,4']));
  }, 60_000);
  it('不开 coarseSeabed 不带海底层', () => {
    expect(new Set(runSeabed(-3, false).map(([, , , raise]) => raise))).toEqual(new Set([0]));
  }, 60_000);
  it('海面结冰：四子列都是冰留冰，四个里只一列冰的成水', () => {
    expect(new Set(runSeabed(-2, true, 4).map((row) => row.join()))).toEqual(new Set(['-2,minecraft:sand,minecraft:ice,8']));
    const rows = runSeabed(-2, true, 1).filter((_, col) => col % 66 > 0 && col % 66 < 65 && col >= 66 && col < 65 * 66);
    expect(new Set(rows.map((row) => row.join()))).toEqual(new Set(['-2,minecraft:sand,minecraft:water,8']));
  }, 60_000);
});
