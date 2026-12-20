// ./anim --work 天堂陨落长弓 probe <本文件> <输出目录>
// 只读当前登记的四份地形包。重算落点后再运行生成末地远雨点.ts，让两组避开同一格。
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 共享代码开始
// L0 包的真实落点。格心由固定种子还原，表只保存对应的相对顶高和跳过的候选数。
// 不更改下列种子、抽样顺序和地形原点。原点或地形有变化时用新包重查。
import { mulberry32 } from '@engine/core/数学.ts';
import { base64Bytes } from '@engine/core/base64.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Realm } from './地形包.ts';

const directions: Record<Realm, [number, number, number]> = {
  nether: [-10, -8, 178164],
  end: [0, 0, 398398],
  sky: [10, -7, 468080],
  earth: [-9, 7, 649966],
};

function* candidates(realm: Realm): Generator<[number, number]> {
  const [dx, dz, seed] = directions[realm];
  const rng = mulberry32(seed);
  for (;;) {
    const band = rng();
    const [inner, outer] = band < .26 ? [16, 43] : band < .6 ? [44, 79] : [80, realm === 'end' ? 195 : 150];
    let x = 0, z = 0;
    do {
      x = Math.floor(rng() * (outer * 2 + 1)) - outer;
      z = Math.floor(rng() * (outer * 2 + 1)) - outer;
    } while (x * x + z * z < inner * inner || x * x + z * z >= (outer + 1) ** 2);

    // 末地的俯冲和绕岛会扫过四方。其余维度优先取镜头前方九十度内的点。
    if (realm !== 'end' && rng() < .81) {
      if (x * dx + z * dz < 0) { x = -x; z = -z; }
      if (x * dx + z * dz < Math.abs(x * dz - z * dx)) {
        [x, z] = x * dz > z * dx ? [-z, x] : [z, -x];
      }
    }
    yield [x, z];
  }
}
// 共享代码结束

const root = process.env.ANIM_CODE_ROOT!;
const output = process.argv[2] ?? import.meta.dirname;
const { PackBlockSource } = await import(path.join(root, 'pipeline/世界/查询/源.ts'));
const { loadVoxelLib } = await import(path.join(root, 'pipeline/世界/体素库.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root, 'pipeline/世界/版本.ts'));
const versions = readTerrainTable().pack;
const lib = await loadVoxelLib();
const places = {
  nether: ['天陨下界', 898, 50, -300, 2600],
  end: ['天陨末地', 1268, 59, 190, 3200],
  sky: ['天陨天堂', 364, 169, 224, 2600],
  earth: ['天陨主世界', 7966, 110, -5496, 2600],
} as const;

// 天然平整处预留给次级感染点，周围三米不落远景箭。
const reserved: Record<Realm, [number, number][]> = {
  nether: [[16, 1], [-4, -13], [6, 25], [-23, -10], [20, -14], [14, 13], [3, 39], [-31, -20], [40, 2], [50, 37], [52, -46], [63, 17], [-47, -14]],
  end: [[19, 0], [-11, 14], [7, -11], [6, 15], [-9, -10], [21, -12], [-5, 25], [23, 16], [15, -33], [7, 41], [36, -9], [-19, 33], [44, 42], [46, -40], [1, 58], [-43, -43], [57, 6], [-41, 38], [30, 46], [42, -28], [-32, 50]],
  sky: [[14, 1], [-18, 18], [7, -11], [12, 15], [29, -5], [-7, 25], [11, 30], [-31, -18], [41, -2], [-34, -42], [60, 4], [14, -60]],
  earth: [[18, 0], [-14, 13], [2, -21], [10, 10], [-18, -6], [23, -15], [-11, -18], [-33, 20], [13, -38], [-40, -14], [35, -12], [-57, 3], [41, -38], [-34, -49], [68, 4], [22, -51], [-55, -16]],
};

const shared = (key: string) => readFileSync(import.meta.filename, 'utf8').replaceAll('\r\n', '\n')
  .split('// ' + key + '开始\n')[1]!.split('// ' + key + '结束')[0]!;
let source = shared('共享代码') + '\nconst profiles: Record<Realm, string> = {\n';

type Column = { topY: number; bottom: number; state: string | null };
for (const realm of Object.keys(places) as Realm[]) {
  const [pack, cx, cy, cz, count] = places[realm];
  const version = versions[pack].version;
  const w = new PackBlockSource(versionDir(pack, version), lib, pack);
  const occupied = new Set<string>();
  const bytes: number[] = [];
  let rejected = 0, read = 0;
  const at = (x: number, z: number) => {
    if (occupied.has(x + ',' + z) || reserved[realm].some(([i, j]) => (i - x) ** 2 + (j - z) ** 2 <= 9)) return;
    const column: Column[] = w.列(cx + x, cz + z)?.segment ?? [];
    let bed = column.find((s) => s.state && s.state !== 'minecraft:air');
    if (realm === 'nether') {
      const open = column.find((s) => s.state === 'minecraft:air' && s.topY >= 70 && s.bottom <= 65 && s.topY - s.bottom >= 27);
      if (!open) return;
      bed = column.find((s) => s.topY === open.bottom - 1);
      if (!bed?.state || !/^minecraft:(netherrack|blackstone|basalt|smooth_basalt|soul_sand|soul_soil|nether_gold_ore|nether_quartz_ore|magma_block|lava\[level=0\])$/.test(bed.state)) return;
    } else if (!bed?.state || (realm === 'end'
      ? bed.state !== 'minecraft:end_stone'
      : !/^minecraft:(grass_block\[snowy=false\]|stone|dirt|gravel|andesite|granite|diorite)$/.test(bed.state))) return;
    const y = bed.topY + 1 - cy;
    if (y < -72 || y > 55 || (realm === 'sky' && y < -20)) return;
    const lava = bed.state.startsWith('minecraft:lava');
    const code = y + (lava ? 18 : 72);
    if (realm === 'nether' && (code < 0 || (code < 48) !== lava)) throw new Error('熔岩和实体格高度编码冲突');
    return code;
  };

  for (const [x, z] of candidates(realm)) {
    if (++read > 150000) throw new Error(realm + ' 可用点不足');
    const height = at(x, z);
    if (height === undefined) {
      rejected++;
      continue;
    }
    occupied.add(x + ',' + z);
    while (rejected > 0) {
      const skips = Math.min(128, rejected);
      bytes.push(127 + skips);
      rejected -= skips;
    }
    bytes.push(height);
    if (occupied.size >= count) break;
  }
  const encoded = Buffer.from(bytes).toString('base64').match(/.{1,180}/g)!.map((s) => "    '" + s + "'").join(' +\n');
  source += '  ' + realm + ':\n' + encoded + ',\n';
  console.log(pack, version, occupied.size);
}
writeFileSync(path.join(output, '雨点.ts'), source + '};\n' + shared('解码代码'));

// 解码代码开始

const cache = new Map<Realm, V3[]>();

/** 每处均为相对柱脚的方块顶面中心，未按距离或方向排序。下界包含静止熔岩面。 */
export function rainSites(realm: Realm): V3[] {
  const prev = cache.get(realm);
  if (prev) return prev;
  const points: V3[] = [];
  const stream = candidates(realm);
  for (const code of base64Bytes(profiles[realm])) {
    if (code >= 128) {
      for (let i = 127; i < code; i++) stream.next();
    } else {
      const [x, z] = stream.next().value;
      // 下界低码留给熔岩。方块表的顶高 14.222/16，按网格的 1/64 精度取整，低于格顶 7/64 米。
      const y = realm === 'nether' && code < 48 ? code - 18 - 7 / 64 : code - 72;
      points.push([x, y, z]);
    }
  }
  cache.set(realm, points);
  return points;
}
// 解码代码结束
