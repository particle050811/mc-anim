// ./anim --work 天堂陨落长弓 probe <本文件> <输出目录>
// 只查现有 L0 地表，不改地形包。改半径、坑壁或冲击波时在这里改，再生成地壳.ts。
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// 共享代码开始
// 地表在场内一律取方块顶面中心，挖框则是游戏格号，from 和 to 两端都含。
// 冲击点、挖框和碎块来自同一组实地落点。所有击中列整列清空，包括下界的岩顶、熔岩和主世界的基岩。
import { base64Bytes } from '@engine/core/base64.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInOutQuad, easeOutQuad, mulberry32 } from '@engine/core/数学.ts';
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
    strike(0, 0, 0, 121, 1.4),
    strike(-215, -11, 122, 142, 1.75),
    strike(150, 13, -217, 148, 1.93),
    strike(-225, -5, -238, 152, 2.18),
    strike(51, 2, 296, 151, 2.38),
    strike(308, -15, 28, 158, 2.64),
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
    strike(142, 17, -201, 140, 1.73),
    strike(63, 16, 273, 146, 2.02),
    strike(-325, 0, -157, 146, 2.28),
    strike(-315, 3, 202, 150, 2.59),
  ],
  earth: [
    strike(0, 0, 0, 228, 1.4),
    strike(-295, -3, -295, 157, 1.82),
    strike(-416, -12, 106, 164, 2.05),
    strike(87, -34, 413, 143, 2.27),
    strike(293, -36, -295, 151, 2.5),
    strike(-271, -30, 397, 150, 2.73),
    strike(-12, -20, -416, 144, 2.98),
    strike(392, -40, 179, 166, 3.23),
    strike(-580, -23, -210, 162, 3.5),
    strike(-550, -28, 542, 183, 3.78),
    strike(-108, -36, 679, 154, 4.07),
  ],
};

export const scars = (realm: Realm) => sites[realm];
export const scarCapacity = Math.max(...Object.values(sites).map(list => list.length));

const duration = (realm: Realm, scar: Scar) => {
  const main = scar.x === 0 && scar.z === 0;
  return realm === 'end' ? (main ? 1.85 : 1.1) : (main ? 1.12 : .81);
};

// 岩板最先离开中心，断面扩张到边缘才逐渐停下。下方对同一条曲线求逆，保证抛射和挖除同拍。
export const waveRadius=(realm:Realm,scar:Scar,sec:number)=>{
  const t=(sec-scar.at)/duration(realm,scar);
  const factor=realm==='earth'?easeInOutQuad(t):.65*easeOutQuad(t)+.35*easeInOutQuad(t);
  return scar.r*factor;
};

export const waveDelay=(realm:Realm,scar:Scar,distance:number)=>{
  const q=clamp01(distance/scar.r);
  const t=realm==='earth'?(q<.5?Math.sqrt(q/2):1-Math.sqrt((1-q)/2)):
    q<.6625 ? 2*q/(1.3+Math.sqrt(1.69+.2*q)) : 1-Math.sqrt((1-q)/1.35);
  return duration(realm,scar)*t;
};

// 天堂使用主世界维度类型。游戏维度高度按整格首尾包含，下界虽有基岩顶仍把顶上方算在内。
const limits: Record<Realm, [number, number]> = {
  nether: [0, 255],
  end: [0, 255],
  sky: [-64, 319],
  earth: [-64, 319],
};
const step = 4;
const within = (realm: Realm, scar: Scar, x: number, z: number) => {
  const dx = x + (step - 1) / 2 - scar.x, dz = z + (step - 1) / 2 - scar.z;
  // 主世界第九坑靠第二坑的一侧留下连续岩梁，避免两个全高切口之间只剩一条直通虚空的窄缝。
  if (realm === 'earth' && scar === sites.earth[8]) {
    const neighbor = sites.earth[1]!;
    if (Math.hypot(dx + scar.x - neighbor.x, dz + scar.z - neighbor.z) < neighbor.r + 8) return false;
  }
  const a = Math.atan2(dz, dx), phase = scar.at * 9;
  const ripple = .5 + .18 * Math.sin(3 * a + phase) + .15 * Math.cos(7 * a - phase)
    + .1 * Math.sin(11 * a + phase) + .07 * Math.cos(23 * a + 2 * phase);
  const extent = scar.r * (1 - ripple * (realm === 'end' ? .062 : .137));
  return dx * dx + dz * dz <= extent * extent;
};

// 大地崩解的染色器在可见波前外再留五米，盖过边缘整格取整和粗级边界。
export const frontRadius = (realm: Realm, scar: Scar, sec: number) =>
  waveRadius(realm, scar, sec) * (1 + 5 / scar.r);

/** 该局部坐标第一次贯穿的段内秒数，覆盖范围外为 Infinity。多个冲击相交时先到的一支生效。 */
export function cutTime(realm: Realm, x: number, z: number): number {
  const i = Math.floor(x + .5), j = Math.floor(z + .5);
  const gx = Math.floor(i / step) * step, gz = Math.floor(j / step) * step;
  let inside = false, first = Infinity;
  for (const s of sites[realm]) {
    const d = Math.hypot(i - s.x, j - s.z);
    if (d > s.r + 5) continue;
    if (!inside) inside = within(realm, s, gx, gz);
    first = Math.min(first, s.at + waveDelay(realm, s, d / (1 + 5 / s.r)));
  }
  return inside ? first : Infinity;
}

export const cutAt = (realm: Realm, x: number, z: number, sec: number) =>
  sec >= cutTime(realm, x, z);

const cachedCuts = new Map<Realm, LandmarkCutout[]>();

/** 先合并不规则边缘内的重叠列，再把每行的连续格合成长条、前后相同的条并成盒。 */
export function cuts(realm: Realm): LandmarkCutout[] {
  const cached = cachedCuts.get(realm);
  if (cached) return cached;
  const [cx, , cz] = origins[realm];
  const [floor, ceiling] = limits[realm];
  const rows = new Map<number, Set<number>>();
  for (const scar of sites[realm]) {
    const z0 = Math.floor((scar.z - scar.r) / step) * step;
    const x0 = Math.floor((scar.x - scar.r) / step) * step;
    for (let z = z0; z <= scar.z + scar.r; z += step) {
      const row = rows.get(z) ?? new Set<number>();
      for (let x = x0; x <= scar.x + scar.r; x += step) {
        if (within(realm, scar, x, z)) row.add(x);
      }
      if (row.size) rows.set(z, row);
    }
  }
  const boxes: LandmarkCutout[] = [];
  const above = new Map<string, LandmarkCutout>();
  for (const z of [...rows.keys()].sort((a, b) => a - b)) {
    const xs = [...rows.get(z)!].sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) {
      const left = xs[i++]!;
      let right = left;
      while (xs[i] === right + step) right = xs[i++]!;
      const key = [left, right].join(',');
      const up = above.get(key);
      if (up && up.to[2] === cz + z - 1) up.to[2] += step;
      else {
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
let source = '// 由生成地壳.ts 实查原始地表。画面侧只读挖框和采样结果。\n' + shared('共享代码')
  + '\nconst heights: Record<Realm, string[]> = {\n';
for (const realm of Object.keys(ids) as Realm[]) {
  const pack = ids[realm], version = tables[pack].version;
  const w = new PackBlockSource(versionDir(pack, version), lib, pack);
  const [cx, , cz] = origins[realm];
  const used = new Set<string>();
  source += '  // ' + pack + ' ' + version + '\n  ' + realm + ': [\n';
  for (const scar of scars(realm)) {
    const count = realm === 'end' || scar.at === 1.4 ? 1200 : 500;
    const next = debrisCandidates(scar), packed: number[] = [];
    let n = 0, tries = 0, missed = 0, near = 0;
    const sample = (x: number, z: number) => {
      if (used.has(x + ',' + z)) return;
      if (!within(realm, scar, Math.floor(x / step) * step, Math.floor(z / step) * step)) return;
      const at = scar.at + waveDelay(realm, scar, Math.hypot(x - scar.x, z - scar.z) / (1 + 5 / scar.r));
      for (const other of scars(realm)) {
        if (other === scar) continue;
        const d = Math.hypot(x - other.x, z - other.z);
        if (d <= other.r + 5 && other.at + waveDelay(realm, other, d / (1 + 5 / other.r)) < at) return;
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
      if (ground.topY + 1 >= 208 || ground.topY < 0) return;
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
