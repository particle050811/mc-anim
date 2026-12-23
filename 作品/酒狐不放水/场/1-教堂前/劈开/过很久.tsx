// 「过了很长一段时间」那一镜里长出来的：花瓣一层层积起来，断口边上冒出菌子、藤蔓垂下去，断口沿上长成一棵小樱花树，对面断口也挂满了藤。
// 照游戏的长法，一格一格蹦出来：每样东西写好第几成时间冒头，分成若干阶段各建一份网格，到哪一阶段画哪份。坐标照 战场.ts（x 东、y 上、z 南）。
import React from 'react';
import * as THREE from 'three';
import { Builder, fractal, hash, state } from '../../../地点/基地/搭建.ts';
import { buildMeshes } from '../../../地点/基地/网格.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { fieldMaterial } from '../../../地点/教堂外/战场材质.ts';
import { cutoutDepth } from '../../../地点/基地/材质.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';

const stages = 18, cut = pillar.z;
type Grow = { x: number; y: number; z: number; block: string; born: number };
const facings = ['north', 'east', 'south', 'west'] as const;
const petals = (x: number, y: number, z: number, amount: number) => ({ x, y, z, block: state('pink_petals', { facing: facings[Math.floor(hash(x, 1, z, 74) * 4)]!, flower_amount: amount }) });

/** 北沿：镜头跟前这一片 */
const north = (): Grow[] => {
  const out: Grow[] = [];
  for (let z = cut - 16; z < cut; z++) for (let x = 20; x < 96; x++) {
    // 花瓣从林子那边一阵阵吹过来，贴着断口、成条成堆地积；一格先一瓣再积到四瓣
    const drift = 0.5 + 0.5 * fractal(x * 0.7 + z * 0.3, z * 1.2, 7, 501), edge = Math.exp(-(cut - 1 - z) / 5), first = 0.02 + 0.72 * (1 - 0.62 * drift - 0.3 * edge) + 0.16 * hash(x, 5, z, 502);
    for (let n = 1; n <= 4; n++) { const born = first + (n - 1) * 0.085; if (born < 1) out.push({ ...petals(x, groundY, z, n), born }); }
    if (drift * 0.6 + edge * 0.5 > 0.62 && hash(x, 6, z, 503) < 0.09 + 0.12 * edge) {
      const r = hash(x, 7, z, 504), block = r < 0.3 ? 'crimson_fungus' : r < 0.46 ? 'warped_fungus' : r < 0.62 ? 'red_mushroom' : r < 0.86 ? 'crimson_roots' : 'nether_sprouts';
      out.push({ x, y: groundY, z, block: `minecraft:${block}`, born: 0.3 + 0.6 * hash(x, 8, z, 505) });
    }
  }
  // 小樱花树：先是一棵树苗，再抽成小树，再散开树冠，有一半伸到裂口外头。照画面收着个头，整棵都看得见
  const [tx, tz] = [46, cut - 2], log = (axis: string) => state('cherry_log', { axis });
  out.push({ x: tx, y: groundY, z: tz, block: 'minecraft:cherry_sapling', born: 0.2 });
  for (let i = 0; i < 4; i++) out.push({ x: tx, y: groundY + i, z: tz, block: log('y'), born: 0.46 + i * 0.012 });
  for (const [dx, dy, dz, a] of [[1, 2, 0, 'x'], [2, 3, 0, 'x'], [-1, 3, 0, 'x']] as const) out.push({ x: tx + dx, y: groundY + dy, z: tz + dz, block: log(a), born: 0.55 });
  const blob = (cx: number, cy: number, cz: number, r: number, ry: number, from: number) => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / r) ** 2;
      if (d <= 1 && !(d > 0.62 && hash(x, y, z, 506) < 0.45)) out.push({ x, y, z, block: 'minecraft:cherry_leaves', born: from + 0.12 * d + 0.03 * hash(x, y, z, 507) });
    }
  };
  blob(tx + 0.2, groundY + 4, tz + 0.3, 2.2, 1.3, 0.48);
  blob(tx + 2, groundY + 3.7, tz + 0.2, 2.1, 1.2, 0.58);
  blob(tx - 1.3, groundY + 3.5, tz - 0.5, 2, 1.1, 0.62);
  // 远一点再冒两棵树苗
  out.push({ x: 40, y: groundY, z: cut - 4, block: 'minecraft:cherry_sapling', born: 0.44 }, { x: 53, y: groundY, z: cut - 3, block: 'minecraft:cherry_sapling', born: 0.7 });
  return out;
};
/** 对面断口：藤蔓从地面那一沿挂下来，贴着断面一格格往下长 */
const south = (): Grow[] => {
  const out: Grow[] = [];
  for (let x = 10; x < 130; x++) {
    const r = hash(x, 1, 0, 511), band = fractal(x, 3, 9, 512);
    if (r > 0.34 + 0.4 * band) continue;
    const long = 2 + Math.floor((hash(x, 2, 0, 513) ** 1.6) * 17), start = 0.08 + 0.5 * hash(x, 3, 0, 514), glow = hash(x, 4, 0, 515) < 0.42;
    for (let i = 0; i < long; i++) {
      const born = start + (0.92 - start) * (i / Math.max(6, long)), last = i === long - 1;
      out.push({ x, y: groundY - 1 - i, z: cut - 1, born, block: glow ? state(last ? 'cave_vines' : 'cave_vines_plant', { berries: hash(x, i, 5, 516) < 0.4 }) : `minecraft:${last ? 'weeping_vines' : 'weeping_vines_plant'}` });
    }
    if (hash(x, 9, 0, 517) < 0.6) out.push({ ...petals(x, groundY, cut, 4), born: 0.35 + 0.5 * hash(x, 10, 0, 518) });
  }
  return out;
};
const boxes = { north: [[18, groundY - 1, cut - 18], [98, groundY + 12, cut + 4]], south: [[8, groundY - 24, cut - 1], [132, groundY + 2, cut + 2]] } as const;
const built = new Map<string, THREE.Mesh[]>();
const meshesAt = (side: Side, stage: number) => {
  const id = `${side}${stage}`;
  let list = built.get(id);
  if (list) return list;
  const b = new Builder([...boxes[side][0]], [...boxes[side][1]]);
  for (const g of (side === 'north' ? north() : south()).filter((x) => x.born <= stage / stages).sort((p, q) => p.born - q.born)) b.put(g.x, g.y, g.z, g.block, 'plant', true);
  list = buildMeshes({ grid: b }).parts.map(({ 种类: kind, geometry }) => {
    const m = new THREE.Mesh(geometry, fieldMaterial(kind));
    m.castShadow = kind !== '半透明';
    m.receiveShadow = true;
    if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
    return m;
  });
  built.set(id, list);
  return list;
};
/** age 过了几成（0～1）。放在那半边世界的组里 */
export const Overgrowth: React.FC<{ side: Side; age: number }> = ({ side, age }) => {
  const stage = Math.floor(age * stages);
  return stage <= 0 ? null : <>{meshesAt(side, stage).map((m, i) => <primitive key={`${stage}-${i}`} object={m} />)}</>;
};
