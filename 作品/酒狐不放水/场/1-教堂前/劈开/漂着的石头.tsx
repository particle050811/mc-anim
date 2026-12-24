// 顺着裂口往前冲的那一镜，两面墙平得像窗，光看墙看不出在动。裂口里漂着从断口上崩下来的石头，一团团擦着镜头过去：看得出多快、裂口多宽。
// 石头定在世界里，只慢慢往下沉、慢慢转；镜头要走的那条道空着。时间的纯函数。
import React from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { flight, gapAt, shotFrom } from '../戏/世界斩.ts';
import { Shards, type Shard } from './碎块.tsx';

const cutY = -pillar.z;
type Lump = { x: number; /** 横着在裂口的几成处（−1～1）、离地面多深 */ aside: number; deep: number; sink: number; turn: V3; spin: V3; cubes: readonly { state: string; at: V3; size: number }[] };
/** 一团：上头是基岩，底下是下界岩，少一两角 */
const lumps: readonly Lump[] = Array.from({ length: 40 }, (_, i) => {
  const r = mulberry32(9200 + i * 31), big = r() < 0.3, [w, h, d] = big ? [3, 2, 3] : r() < 0.5 ? [2, 2, 1] : [1, 1, 1], cubes: Lump['cubes'][number][] = [], unit = big ? 0.9 : 0.55 + 0.45 * r();
  for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) {
    if (w * h * d > 1 && r() < 0.26) continue;
    const q = r(), state = z === h - 1 && h > 1 && q < 0.8 ? 'minecraft:bedrock' : q < 0.72 ? 'minecraft:netherrack' : q < 0.88 ? 'minecraft:blackstone' : 'minecraft:magma_block';
    cubes.push({ state, at: [(x - (w - 1) / 2) * unit, (y - (d - 1) / 2) * unit, (z - (h - 1) / 2) * unit], size: unit });
  }
  const side = i % 2 ? 1 : -1, near = 0.17 + 0.6 * r() ** 1.3;
  return { x: flight.from + 26 + i * 6.6 + 5 * r(), aside: side * near, deep: 4 + 34 * r(), sink: 0.5 + 1.4 * r(), turn: [r() * 6, r() * 6, r() * 6], spin: [(r() - 0.5) * 0.9, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9], cubes };
});
const turned = new THREE.Quaternion(), euler = new THREE.Euler(), offset = new THREE.Vector3();
const shardsAt = (t: number): Shard[] => {
  const since = t - shotFrom.flight, half = gapAt(t) / 2;
  return lumps.flatMap((l) => {
    const turn: V3 = [l.turn[0] + l.spin[0] * since, l.turn[1] + l.spin[1] * since, l.turn[2] + l.spin[2] * since];
    turned.setFromEuler(euler.set(...turn));
    return l.cubes.map((c): Shard => { offset.set(...c.at).applyQuaternion(turned); return { state: c.state, at: [l.x + offset.x, cutY - half + l.aside * half + offset.y, groundY - l.deep - l.sink * since + offset.z], turn, size: c.size }; });
  });
};
export const DriftRocks: React.FC<{ t: number }> = ({ t }) => (t < shotFrom.flight || t >= shotFrom.ages ? null : <Shards items={shardsAt(t)} />);
