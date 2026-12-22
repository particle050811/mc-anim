// 酸液：血肉重铸的胃酸，亮绿、自己发光，全用小方块堆。酸液团（触手举着的弹药）和地上的酸液池，冒泡、往下滴。
// 画布里不放灯：照亮周围用 acidLamp 给的灯，写进镜头的 look.lamps。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mod } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { Lamp } from '../手书/布光.ts';
import { beatPulse } from '../手书/节拍.ts';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { greyTint, shadeTint } from './料.ts';

const tones = { hot: shadeTint(1.05, 1.1, 0.95), mid: shadeTint(0.72, 0.86, 0.6), deep: shadeTint(0.34, 0.5, 0.3), scum: greyTint('#4a5a12'), rim: greyTint('#2c0f26'), rimPink: greyTint('#7d1531') };

/** 酸液照亮周围用的灯。size 是酸液团直径或池子宽（米） */
export const acidLamp = (at: V3, size: number, strength = 1): Lamp => ({ pos: at, radius: 3 + size * 2.2, color: '#a6ff3a', strength: 1.5 * strength, wrap: 0.45, glow: 0.6 });

export type AcidBall = { at: V3; size: number; seed?: number; /** 结冰 0～1 */ frost?: number };
/** 一团酸液的方块写进块云：直径约 5 格，外面一层一鼓一鼓，底下拉出几滴 */
export const writeAcid = (put: PutBlock, { at, size, seed = 0, frost = 0 }: AcidBall, film: number) => {
  if (size <= 0) return;
  const n = 2, cell = size / (n * 2 + 0.6), m = new THREE.Matrix4();
  const pulse = 1 + 0.07 * beatPulse(film, 4) * (1 - frost);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
    const r = Math.hypot(i, j, k), h = hash2(i * 31 + j * 7, k, 91 + seed);
    if (r > n + 0.35 * h || r < n - 1.3) continue;
    const swell = pulse * (1 + (1 - frost) * 0.09 * Math.sin(film * 6.2 + h * 6.28 + k)), big = cell * (0.96 + 0.34 * h);
    m.makeTranslation(at[0] + i * cell * swell, at[1] + j * cell * swell, at[2] + k * cell * swell * 0.94);
    const tone = k > 0 || h > 0.86 ? tones.hot : k < 0 && h < 0.75 ? tones.deep : tones.mid;
    put(m, [big, big, big], { tile: 'acid', tint: tone, glow: tone === tones.hot ? 1.5 : 1, seed: h, frost, tileM: cell });
  }
  if (frost > 0.4) return;
  for (let i = 0; i < 5; i++) {
    const h = hash2(i, 5, 92 + seed), t = mod(film * 0.77 + h * 3.1, 1), x = (hash2(i, 6, 92 + seed) - 0.5) * size * 0.7, y = (hash2(i, 7, 92 + seed) - 0.5) * size * 0.7;
    const w = cell * (0.5 + 0.35 * h), hang = clamp01(t / 0.45), fall = Math.max(0, t - 0.45);
    // 先挂着拉长，再断开往下落
    const long = w * (1 + 2.6 * hang * (fall > 0 ? Math.max(0.3, 1 - fall * 3) : 1));
    m.makeTranslation(at[0] + x, at[1] + y, at[2] - size * 0.46 - long / 2 - 26 * fall * fall);
    put(m, [w, w, long], { tile: 'acid', tint: tones.mid, glow: 0.9, seed: h, tileM: cell });
  }
};
export const acidCells = 140;

export const AcidBlob: React.FC<AcidBall & { film: number }> = ({ film, ...ball }) => <BlockCloud capacity={acidCells} write={(put) => writeAcid(put, ball, film)} castShadow={false} />;

/** 地上的酸液池：不规则的一摊，边上一圈紫黑的肉沿，冒泡，泡破了溅几粒 */
export const AcidPool: React.FC<{ at: V3; radius: number; film: number; seed?: number; cell?: number }> = ({ at, radius, film, seed = 0, cell = 0.5 }) => {
  const n = Math.ceil(radius / cell) + 2;
  const edge = (i: number, j: number) => {
    const a = Math.atan2(j, i);
    return Math.hypot(i, j) * cell - radius * (0.74 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 5 + seed * 2.3));
  };
  const write = (put: PutBlock) => {
    const m = new THREE.Matrix4();
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const d = edge(i, j), h = hash2(i, j, 95 + seed);
      if (d > cell * 2.4) continue;
      const x = at[0] + (i + 0.5) * cell, y = at[1] + (j + 0.5) * cell;
      if (d > 0) {
        const high = cell * (0.5 + 0.9 * h) * (1 - d / (cell * 3));
        put(m.makeTranslation(x, y, at[2] + high / 2 - 0.05), [cell, cell, high], { tile: 'grainGrey', tint: h > 0.6 ? tones.rimPink : tones.rim, seed: h, tileM: cell });
        continue;
      }
      const level = 0.1 + 0.05 * Math.sin(film * 3.1 + i * 0.9 + j * 0.6);
      const shallow = d > -cell * 1.5;
      put(m.makeTranslation(x, y, at[2] + level - cell / 2), [cell, cell, cell], { tile: 'acid', tint: shallow ? tones.deep : h > 0.8 ? tones.hot : tones.mid, glow: shallow ? 0.5 : 0.85, seed: Math.floor(h * 5) / 5, tileM: cell });
    }
    const bubbles = Math.round(radius * 3);
    for (let b = 0; b < bubbles; b++) {
      const h = hash2(b, 1, 96 + seed), a = hash2(b, 2, 96 + seed) * Math.PI * 2, r = Math.sqrt(hash2(b, 3, 96 + seed)) * radius * 0.6;
      const t = mod(film * (0.5 + 0.35 * h) + h * 7, 1), x = at[0] + Math.cos(a) * r, y = at[1] + Math.sin(a) * r, big = cell * (0.5 + 0.8 * h);
      if (t < 0.72) {
        const s = big * (t / 0.72) ** 0.6;
        put(m.makeTranslation(x, y, at[2] + 0.1 + s * 0.35), [s, s, s], { tile: 'acid', tint: tones.hot, glow: 1, seed: h, tileM: big });
      } else {
        const u = (t - 0.72) / 0.28;
        for (let q = 0; q < 4; q++) {
          const c = q * 1.57 + h * 3, s = big * 0.34 * (1 - u * 0.7);
          put(m.makeTranslation(x + Math.cos(c) * u * big * 1.6, y + Math.sin(c) * u * big * 1.6, at[2] + 0.3 + big * (2.4 * u - 3 * u * u)), [s, s, s], { tile: 'acid', tint: tones.hot, glow: 1.1, seed: h, tileM: s });
        }
      }
    }
  };
  return <BlockCloud capacity={(2 * n + 1) ** 2 + Math.round(radius * 12) + 8} write={write} castShadow={false} />;
};
