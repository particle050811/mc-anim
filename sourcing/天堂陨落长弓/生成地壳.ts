// ./anim --work 天堂陨落长弓 probe <本文件> <输出目录>
// 只查现有 L0 地表，不改地形包。改半径、坑壁或冲击波时在这里改，再生成地壳.ts。
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 共享代码开始
// 地表在场内一律取方块顶面中心，挖框则是游戏格号，from 和 to 两端都含。
// 冲击点、挖框和碎块来自同一组实地落点。L0 只做减法，保留天然悬崖、熔岩海及残余岛体。
import { base64Bytes } from '@engine/core/base64.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutQuad, mulberry32 } from '@engine/core/数学.ts';
import type { LandmarkCutout } from '@engine/voxel/导入地形.ts';
import type { Realm } from './地形包.ts';

export type Scar = { x: number; y: number; z: number; r: number; at: number };
const origins: Record<Realm, V3> = {
  nether: [898, 50, -300],
  end: [1268, 59, 190],
  sky: [364, 169, 224],
  earth: [7966, 110, -5496],
};
const strike = (x: number, y: number, z: number, r: number, at: number): Scar => ({ x, y, z, r, at });
const sites: Record<Realm, Scar[]> = {
  nether: [
    strike(0, 0, 0, 68, 1.4),
    strike(-77, 0, 34, 43, 1.66),
    strike(89, 9, 12, 40, 1.77),
    strike(64, 7, -89, 48, 1.93),
    strike(-82, -10, -99, 46, 2.09),
    strike(-171, 8, 0, 47, 2.42),
    strike(-113, -1, -136, 53, 2.63),
  ],
  end: [
    strike(0, 0, 0, 422, 1.4),
    strike(-262, 1, -536, 382, 1.66),
    strike(547, -7, 452, 396, 1.83),
    strike(-556, -2, 663, 386, 2.02),
    strike(930, 9, -402, 405, 2.24),
    strike(1094, -1, 596, 382, 2.43),
  ],
  sky: [
    strike(0, 0, 0, 182, 1.4),
    strike(-189, 8, 48, 69, 1.69),
    strike(145, -1, -138, 74, 1.84),
    strike(178, 16, 106, 81, 1.97),
    strike(-67, 12, -213, 86, 2.13),
    strike(-108, 12, 200, 77, 2.36),
    strike(-311, 16, -135, 88, 2.62),
  ],
  earth: [
    strike(0, 0, 0, 100, 1.4),
    strike(59, -5, -93, 59, 1.67),
    strike(-112, 11, -7, 61, 1.82),
    strike(-77, 4, 87, 48, 1.94),
    strike(-36, 4, -119, 51, 2.09),
    strike(117, -22, -66, 42, 2.2),
    strike(-171, 13, -102, 58, 2.48),
    strike(-178, -2, 100, 64, 2.66),
  ],
};

export const scars = (realm: Realm) => sites[realm];

const duration = (realm: Realm, scar: Scar) => {
  const main = scar.x === 0 && scar.z === 0;
  return realm === 'end' ? (main ? 1.85 : 1.1) : (main ? 1.12 : .81);
};

export const waveRadius = (realm: Realm, scar: Scar, sec: number) =>
  scar.r * easeInOutQuad((sec - scar.at) / duration(realm, scar));

/** 从命中到冲击波抵达该距离的秒数。 */
export const waveDelay = (realm: Realm, scar: Scar, distance: number) => {
  const q = clamp01(distance / scar.r);
  return duration(realm, scar) * (q < .5 ? Math.sqrt(q / 2) : 1 - Math.sqrt((1 - q) / 2));
};

// 共用四米格，按弧度起伏，边缘以内再退几级台阶。重叠区取较深的一次，避免把同一格挖两次。
const step = 4;
const cap: Record<Realm, number> = { nether: 72, end: 159, sky: 207, earth: 215 };
const bottom = (realm: Realm, scar: Scar, dx: number, dz: number): number | null => {
  const a = Math.atan2(dz, dx), phase = scar.at * 9;
  const ripple = .5 + .18 * Math.sin(3 * a + phase) + .15 * Math.cos(7 * a - phase)
    + .1 * Math.sin(11 * a + phase) + .07 * Math.cos(23 * a + 2 * phase);
  const extent = scar.r * (1 - ripple * (realm === 'end' ? .062 : .137));
  const t = Math.hypot(dx, dz) / extent;
  if (t > 1) return null;
  if (realm === 'end') return 0;
  const surface = origins[realm][1] + scar.y;
  if (realm === 'sky') {
    if (t < .78) return -64;
    return surface - (t < .84 ? 33 : t < .89 ? 18 : t < .94 ? 10 : 4);
  }
  if (realm === 'nether') return Math.max(32, surface - 3 - 3 * Math.round(9 * (1 - t * t)));
  return surface - 3 - 4 * Math.round(.136 * scar.r * (1 - t ** 1.25) ** 1.25);
};

function excavation(realm: Realm) {
  const rows = new Map<number, Map<number, number>>();
  for (const scar of sites[realm]) {
    const z0 = Math.floor((scar.z - scar.r) / step) * step;
    const x0 = Math.floor((scar.x - scar.r) / step) * step;
    for (let z = z0; z <= scar.z + scar.r; z += step) {
      const row = rows.get(z) ?? new Map<number, number>();
      for (let x = x0; x <= scar.x + scar.r; x += step) {
        const h = bottom(realm, scar, x + 1.5 - scar.x, z + 1.5 - scar.z);
        if (h !== null && h < (row.get(x) ?? Infinity)) row.set(x, h);
      }
      if (row.size) rows.set(z, row);
    }
  }
  return rows;
}

const cachedCuts = new Map<Realm, LandmarkCutout[]>();

/** 输出游戏格号。把同高的横向连续格合并为条，再向南合并相同的条。 */
export function cuts(realm: Realm): LandmarkCutout[] {
  const cached = cachedCuts.get(realm);
  if (cached) return cached;
  const [cx, , cz] = origins[realm];
  const rows = excavation(realm);
  if (realm === 'nether') {
    // 每小格任选十六列都处在空气中的一层收口。没有同一层空气的山脊不动，以免切平岩顶。
    let n = 0;
    for (const row of rows.values()) {
      for (const [x, floor] of row) {
        const ceiling = ceilings[n++]!;
        if (ceiling) row.set(x, floor * 256 + ceiling);
        else row.delete(x);
      }
    }
    if (n !== ceilings.length) throw new Error('下界地形变化，请重查岩顶');
  }
  const boxes: LandmarkCutout[] = [];
  const above = new Map<string, LandmarkCutout>();
  for (const z of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(z)!;
    const xs = [...row.keys()].sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) {
      const left = xs[i]!, h = row.get(left)!;
      let right = left;
      i++;
      while (xs[i] === right + step && row.get(xs[i]!) === h) right = xs[i++]!;
      const key = [left, right, h].join(',');
      const up = above.get(key);
      if (up && up.to[2] === cz + z - 1) up.to[2] += step;
      else {
        const floor = realm === 'nether' ? h >>> 8 : h;
        const ceiling = realm === 'nether' ? h & 255 : cap[realm];
        const box = { from: [cx + left, floor, cz + z], to: [cx + right + step - 1, ceiling, cz + z + step - 1] };
        boxes.push(box);
        above.set(key, box);
      }
    }
  }
  cachedCuts.set(realm, boxes);
  return boxes;
}

// 中央坑分出一部分采样给前景，避免 800 米级范围里只碰巧溅起一两块近景碎石。
const debrisCandidates = (scar: Scar) => {
  const rng = mulberry32(1543 + scar.r * 997 + Math.round(100 * scar.at));
  return (accepted: number): [number, number] => {
    const bucket = scar.x || scar.z ? 9 : accepted % 10;
    const r = bucket === 0 ? 19 : bucket <= 3 ? Math.min(80, Math.floor(.7 * scar.r)) : scar.r;
    let x = 0, z = 0;
    do {
      x = Math.floor(rng() * (2 * r + 1)) - r;
      z = Math.floor(rng() * (2 * r + 1)) - r;
    } while (x * x + z * z > r * r);
    return [x + scar.x, z + scar.z];
  };
};
// 共享代码结束

const root = process.env.ANIM_CODE_ROOT!;
const { PackBlockSource } = await import(path.join(root, 'pipeline/世界/查询/源.ts'));
const { loadVoxelLib } = await import(path.join(root, 'pipeline/世界/体素库.ts'));
const { readTerrainTable, versionDir } = await import(path.join(root, 'pipeline/世界/版本.ts'));
const tables = readTerrainTable().pack, lib = await loadVoxelLib();
const ids = { nether: '天陨下界', end: '天陨末地', sky: '天陨天堂', earth: '天陨主世界' };
const shared = (key: string) => readFileSync(import.meta.filename, 'utf8').replaceAll('\r\n', '\n')
  .split('// ' + key + '开始\n')[1]!.split('// ' + key + '结束')[0]!;
type Slice = { state: string; topY: number; bottom: number };
const rock = new PackBlockSource(versionDir(ids.nether, tables[ids.nether].version), lib, ids.nether);
const ceilings: number[] = [];
const [nx, , nz] = origins.nether;
for (const [z, row] of excavation('nether')) {
  for (const [x, floor] of row) {
    const cells: Slice[][] = Array.from({ length: step * step }, (_, k) =>
      rock.列(nx + x + k % step, nz + z + Math.floor(k / step))?.segment ?? []);
    let ceiling = 0;
    for (let y = cap.nether; y >= floor; y -= 2) {
      if (cells.every((col) => col.some((s) => s.state === 'minecraft:air' && s.bottom <= y && s.topY >= y))) {
        ceiling = y;
        break;
      }
    }
    const land = cells.some((col) => col.some((s) => s.state !== 'minecraft:air' && s.topY >= floor && s.bottom <= ceiling));
    ceilings.push(land ? ceiling : 0);
  }
}
const mask = Buffer.from(ceilings).toString('base64').match(/.{1,180}/g)!.map((s) => "  '" + s + "'").join(' +\n');
let source = '// 由生成地壳.ts 从四个保真包生成。画面侧只读挖框和采样结果。\n' + shared('共享代码')
  + '\nconst ceilings = base64Bytes(\n' + mask + ',\n);\n\nconst heights: Record<Realm, string[]> = {\n';
for (const realm of Object.keys(ids) as Realm[]) {
  const pack = ids[realm], version = tables[pack].version;
  const w = new PackBlockSource(versionDir(pack, version), lib, pack);
  const [cx, cy, cz] = origins[realm];
  const used = new Set<string>();
  const netherBounds = new Map<string, [number, number]>();
  if (realm === 'nether') {
    for (const { from: [x0, floor, z0], to: [x1, ceiling, z1] } of cuts(realm)) {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        netherBounds.set([x - cx, z - cz].join(','), [floor, ceiling]);
      }
    }
  }
  source += '  // ' + pack + ' ' + version + '\n  ' + realm + ': [\n';
  for (const scar of scars(realm)) {
    const count = realm === 'end' || scar.at === 1.4 ? 1200 : 500;
    const next = debrisCandidates(scar), packed: number[] = [];
    let n = 0, tries = 0, missed = 0, near = 0;
    const sample = (x: number, z: number) => {
      if (used.has(x + ',' + z)) return;
      const minY = bottom(realm, scar, Math.floor(x / step) * step + 1.5 - scar.x, Math.floor(z / step) * step + 1.5 - scar.z);
      if (minY === null) return;
      const at = scar.at + waveDelay(realm, scar, Math.hypot(x - scar.x, z - scar.z));
      for (const other of scars(realm)) {
        if (other === scar) continue;
        const d = Math.hypot(x - other.x, z - other.z);
        if (d <= other.r && other.at + waveDelay(realm, other, d) < at) return;
      }
      const col: Slice[] = w.列(cx + x, cz + z)?.segment ?? [];
      let ground = col.find((s) => s.state && s.state !== 'minecraft:air');
      if (realm === 'nether') {
        const open = col.find((s) => s.state === 'minecraft:air' && s.bottom <= 71 && s.topY >= 68 && s.topY - s.bottom >= 9);
        if (!open) return;
        ground = col.find((s) => s.topY === open.bottom - 1);
        if (!ground || !/^minecraft:(netherrack|basalt|blackstone|magma_block|crimson_nylium|nether_gold_ore|nether_quartz_ore|gravel|smooth_basalt|soul_sand|soul_soil)(?:\[|$)/.test(ground.state)) return;
      } else if (!ground || (realm === 'end' ? ground.state !== 'minecraft:end_stone'
        : !/^minecraft:(grass_block|gravel|dirt|stone|andesite|granite|diorite)(?:\[|$)/.test(ground.state))) return;
      if (ground.topY < minY || ground.topY > cap[realm] || ground.topY + 1 >= 208 || ground.topY < 0) return;
      if (realm === 'nether') {
        const range = netherBounds.get([x, z].join(','));
        if (!range || ground.topY < range[0] || ground.topY > range[1]) return;
      }
      return ground.topY + 1;
    };
    while (n < count) {
      if (++tries > 150000) throw new Error(realm + ' 地表不足，已取 ' + n + ' / ' + count + '，冲击点 ' + scar.x + ',' + scar.z);
      const [x, z] = next(n);
      const h = sample(x, z);
      if (h === undefined) {
        missed++;
        continue;
      }
      used.add(x + ',' + z);
      while (missed > 0) {
        const skip = Math.min(48, missed);
        packed.push(207 + skip);
        missed -= skip;
      }
      packed.push(h);
      if (Math.hypot(x, z) < 80) near++;
      n++;
    }
    console.log(realm, scar.x, scar.z, n, '近景', near, '候选', tries);
    source += Buffer.from(packed).toString('base64').match(/.{1,180}/g)!.map((s) => "    '" + s + "'").join(' +\n') + ',\n';
  }
  source += '  ],\n';
}
writeFileSync(path.join(process.argv[2] ?? import.meta.dirname, '地壳.ts'), source + '};\n' + shared('采样解码'));

// 采样解码开始

const emitted = new Map<Scar, V3[]>();

/** 只取本次实际挖走的原始实体表面，排除熔岩、树冠、虚空和先前冲击已扫过的地点。 */
export function ejectaSites(realm: Realm, scar: Scar): V3[] {
  const index = sites[realm].findIndex((s) => s.x === scar.x && s.z === scar.z);
  const hit = sites[realm][index];
  if (!hit) throw new Error('冲击点不属于当前维度');
  const prev = emitted.get(hit);
  if (prev) return prev;
  const points: V3[] = [], next = debrisCandidates(hit);
  for (const h of base64Bytes(heights[realm][index]!)) {
    if (h >= 208) {
      for (let i = h - 207; i > 0; i--) next(points.length);
    } else {
      const [x, z] = next(points.length);
      points.push([x, h - origins[realm][1], z]);
    }
  }
  emitted.set(hit, points);
  return points;
}
// 采样解码结束
