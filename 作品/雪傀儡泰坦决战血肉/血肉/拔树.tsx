// 连根拔起来的云杉：树干、一层层带雪的叶子、底下一坨带着土和根须的泥。给触手卷着举起来用（grabHold 给出攥住的那一点和树头朝哪）。
// 本地坐标：树根在原点，+z 是树梢；攥的那一点在离根 grip 米处。摇的时候叶子上的雪往下掉。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../演出/画布.tsx';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { greyTint, shadeTint, type Rgb, type TileName } from './料.ts';

type Cell = { at: V3; tile: TileName; tint: Rgb; tall: number; h: number };
const tones = { leaf: shadeTint(1.7), leafDark: shadeTint(1.05), snow: greyTint('#f2f8ff'), dirt: greyTint('#4a2f22'), dirtDark: greyTint('#2c1a16'), bark: shadeTint(1) };
/** 一棵 high 米高的云杉，一格一米 */
const spruce = (high: number, seed: number): Cell[] => {
  const cells: Cell[] = [], leaves = new Map<string, V3>();
  for (let z = 0; z < high - 1; z++) cells.push({ at: [0, 0, z + 0.5], tile: 'trunk', tint: tones.bark, tall: 1, h: hash2(z, 1, seed) });
  for (let z = 5; z <= high; z++) {
    const down = high - z, r = down < 2 ? 0.5 : Math.min(4.6, 0.7 + down * 0.27 + (down % 3 === 0 ? 1.3 : down % 3 === 1 ? 0.5 : -0.2)), n = Math.ceil(r);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      if (Math.hypot(i, j) > r + 0.35 * (hash2(i * 7 + z, j, seed) - 0.5)) continue;
      if (i === 0 && j === 0 && z < high - 1) continue;
      leaves.set(`${i},${j},${z}`, [i, j, z]);
    }
  }
  for (const [i, j, z] of leaves.values()) {
    const h = hash2(i * 13 + z, j, seed + 1);
    if ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, b, c]) => leaves.has(`${i + a!},${j + b!},${z + c!}`))) continue;
    cells.push({ at: [i, j, z + 0.5], tile: 'needles', tint: h > 0.45 ? tones.leaf : tones.leafDark, tall: 1, h });
    if (!leaves.has(`${i},${j},${z + 1}`) && h > 0.16) cells.push({ at: [i, j, z + 1.14], tile: 'plainGrey', tint: tones.snow, tall: 0.3, h });
  }
  // 根上带起来的一坨泥，下面垂着几条根
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -3; k < 0; k++) {
    const h = hash2(i * 5 + k, j, seed + 2);
    if (Math.hypot(i, j, (k + 1) * 0.9) < 2.3 + 0.6 * (h - 0.5)) cells.push({ at: [i, j, k + 0.5], tile: 'grainGrey', tint: h > 0.5 ? tones.dirt : tones.dirtDark, tall: 1, h });
  }
  for (let q = 0; q < 7; q++) for (let k = 0; k < 2 + 4 * hash2(q, 1, seed + 3); k++) cells.push({ at: [2 * Math.cos(q * 0.9) * (1 - k * 0.08), 2 * Math.sin(q * 0.9) * (1 - k * 0.08), -2.6 - k * 0.9], tile: 'trunk', tint: tones.bark, tall: 1, h: 0.5 });
  return cells;
};

export type UprootedSpruceProps = {
  /** 攥住的那一点、树头朝哪：grabHold 的结果 */
  at: V3;
  up: V3;
  /** 攥在离根多高 */
  grip?: number;
  high?: number;
  scale?: number;
  /** 拔出来的那一刻、每次猛晃的时刻（全片秒）：掉土、掉雪 */
  film: number;
  drops?: readonly number[];
  seed?: number;
  ink?: number;
};
export const UprootedSpruce: React.FC<UprootedSpruceProps> = ({ at, up, grip = 3, high = 18, scale = 1, film, drops = [], seed = 3, ink = 16 }) => {
  const cells = useMemo(() => spruce(high, seed), [high, seed]);
  const z = new THREE.Vector3(...up).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  const frame = new THREE.Matrix4().makeBasis(x, y, z).setPosition(...at).multiply(new THREE.Matrix4().makeTranslation(0, 0, -grip * scale));
  const tree = (put: PutBlock) => {
    const m = new THREE.Matrix4(), rest = new THREE.Matrix4();
    for (const c of cells) {
      rest.makeTranslation(c.at[0] * scale, c.at[1] * scale, c.at[2] * scale);
      const thin = c.tile === 'trunk' && c.at[2] < 0 ? 0.55 : 1;
      put(m.multiplyMatrices(frame, rest), [scale * thin, scale * thin, scale * c.tall], { tile: c.tile, tint: c.tint, seed: Math.floor(c.h * 4) / 4, tileM: scale });
    }
  };
  /** 掉下来的雪和土：从那一刻起自由落体 */
  const crumbs = (put: PutBlock) => {
    const m = new THREE.Matrix4(), spot = new THREE.Vector3();
    drops.forEach((t, d) => {
      const sec = film - t;
      if (sec < 0 || sec > 1.4) return;
      for (let i = 0; i < 34; i++) {
        const [h, g, k] = [hash2(i, d, seed + 5), hash2(i, d, seed + 6), hash2(i, d, seed + 7)], dirt = i % 3 === 0;
        spot.set((h - 0.5) * 7 * scale, (g - 0.5) * 7 * scale, (dirt ? -2 : 4 + k * 12) * scale).applyMatrix4(frame);
        const big = scale * (0.3 + 0.7 * k * k) * (1 - smoothstep(0.9, 1.4, sec));
        m.makeRotationFromEuler(new THREE.Euler(h * 6 + sec * 5 * g, g * 6, k * 6)).setPosition(spot.x + (h - 0.5) * 16 * sec, spot.y + (g - 0.5) * 16 * sec, spot.z + 5 * k * sec - 20 * sec * sec);
        put(m, [big, big, big], { tile: dirt ? 'grainGrey' : 'plainGrey', tint: dirt ? tones.dirt : tones.snow, seed: h });
      }
    });
  };
  return (
    <Ink id={ink} weight={1} reach={6} unit={scale * 1.4}>
      <BlockCloud capacity={cells.length} write={tree} />
      <BlockCloud capacity={Math.max(1, drops.length * 34)} write={crumbs} />
    </Ink>
  );
};
