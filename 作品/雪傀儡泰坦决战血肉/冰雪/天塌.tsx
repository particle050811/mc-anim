// 天塌：SkyFunnel 整片天的云雪卷成漏斗，几条旋臂往下收到一点；SnowWalls 四面八方的雪墙往中间合拢（S24a）；
// SnowSeal 雪从头顶压下来、脚下涌上来，最后剩一条参差的缝再合死（S24b）。close 都是 0 = 还开着、1 = 合上。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, deg, easeInCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../手书/节拍.ts';
import { sway } from '../手书/摆动.ts';
import { Blocks, chunkGeometry } from './散块.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';
import { waveGeometry } from './雪崩.tsx';

/** 旋臂上的一片方块云：长条、两头碎，长边沿 y */
const slabGeometry = (seed: number) => {
  const r = mulberry32(seed), nx = 7, ny = 20, nz = 4, v = makeVoxels(nx, ny, nz, [-nx / 2, -ny / 2, -nz / 2]);
  const noise = simplex2(seed);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = Math.abs((j + 0.5) / ny - 0.5) * 2, w = (1 - s ** 2.4) * (nx / 2) * (k === 0 || k === nz - 1 ? 0.72 : 1) + noise(j * 0.4, k * 0.7) * 1.1;
    if (Math.abs(i + 0.5 - nx / 2) < w) putTile(v, i, j, k, r() > 0.9 ? tiles.frost : k > 1 ? tiles.snow : tiles.powder);
  }
  return voxelGeometry(v, { seed });
};
let slabs: THREE.BufferGeometry[] | null = null;

export type SkyFunnelProps = {
  /** 漏斗收到哪一点（山顶上方） */
  center: V3;
  film: number;
  /** 收拢 0～1：整个漏斗往里抽紧、转得更快 */
  close?: number;
  /** 漏斗多高、口上多大（米） */
  height?: number;
  mouth?: number;
  neck?: number;
  /** 几条旋臂 */
  arms?: number;
  seed?: number;
  id?: number;
};
export const SkyFunnel: React.FC<SkyFunnelProps> = ({ center, film, close = 0, height = 190, mouth = 300, neck = 26, arms = 5, seed = 4, id = 15 }) => {
  const geometry = (slabs ??= [0, 1, 2].map((i) => slabGeometry(i * 9 + 2)));
  const pieces = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: 460 }, (_, i) => {
      // 口上多、颈上少；每条臂从颈到口绕大半圈
      const t = Math.sqrt((i + r()) / 460), arm = i % arms;
      return { t, a: (arm / arms) * Math.PI * 2 + (1 - t) ** 1.3 * 4.4 + (r() - 0.5) * lerp(0.7, 0.55, t), off: (r() - 0.5) * 2, size: lerp(0.8, 3.1, t) * (0.65 + 0.7 * r()), shape: i % 3, tone: r(), tip: (r() - 0.5) * 0.35 };
    });
  }, [arms, seed]);
  const drawn = 1 - 0.42 * close;
  return (
    <>
      {geometry.map((g, shape) => (
        <Blocks
          key={shape}
          max={160}
          geometry={g}
          id={id}
          weight={0.7}
          reach={5}
          unit={3}
          shadow={false}
          draw={(pen) => {
            const m = new THREE.Matrix4(), lean = new THREE.Matrix4(), size = new THREE.Matrix4();
            for (const p of pieces) {
              if (p.shape !== shape) continue;
              const r = lerp(neck, mouth, p.t ** 1.55) * drawn + p.off * lerp(3, 22, p.t);
              // 里圈转得快；整个漏斗随拍一顿一顿地拧
              const a = p.a - film * lerp(1.1, 0.16, p.t ** 0.6) * (1 + 0.9 * close) - 0.05 * sway(film, { delay: p.t * 0.12 });
              const z = height * p.t ** 0.62 * (1 - 0.18 * close) + p.off * 5;
              m.makeRotationZ(a).multiply(lean.makeRotationY(-lerp(0.95, 0.12, p.t) + p.tip)).multiply(size.makeScale(p.size, p.size, p.size));
              m.setPosition(center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, center[2] + z);
              pen.placed(m, { tile: tiles.snow, glow: 0.05, whiten: 0.2 * p.tone * (1 - p.t) });
            }
          }}
        />
      ))}
    </>
  );
};

export type SnowWallsProps = {
  /** 往哪里合拢（地面上） */
  center: V3;
  film: number;
  close: number;
  /** 合拢前、合拢后离中心多远（米） */
  radius?: readonly [number, number];
  /** 雪墙多高（米） */
  height?: number;
  /** 镜头在中心的哪个方向（弧度，舞台坐标）：那一面压低，不挡住中间 */
  viewFrom?: number;
  seed?: number;
  id?: number;
};
const wallTall = 44;
export const SnowWalls: React.FC<SnowWallsProps> = ({ center, film, close, radius = [230, 96], height = 104, viewFrom = -Math.PI / 2, seed = 6, id = 17 }) => {
  const shapes = useMemo(() => [0, 1, 2].map((i) => waveGeometry(seed * 11 + i * 5, wallTall)), [seed]);
  // 前后两圈错开，外圈更高，合拢时一层压一层
  const lobes = useMemo(
    () =>
      [0, 1].flatMap((row) =>
        Array.from({ length: row ? 17 : 22 }, (_, i, all = row ? 17 : 22) => {
          const a = ((i + 0.5 * row + (hash2(i, row, seed) - 0.5) * 0.4) / all) * Math.PI * 2;
          const away = Math.abs(((a - viewFrom + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
          return { a, row, shape: (i + row) % 3, size: (0.78 + 0.4 * hash2(i, row, seed + 1)) * (row ? 1.35 : 1) * lerp(0.22, 1, smoothstep(0.55, 1.5, away)), late: hash2(i, row, seed + 2) * 0.18 };
        }),
      ),
    [seed, viewFrom],
  );
  return (
    <>
      {shapes.map((g, shape) => (
        <Blocks
          key={shape}
          max={16}
          geometry={g}
          id={id}
          weight={0.85}
          reach={5}
          unit={2}
          draw={(pen) => {
            for (const l of lobes) {
              if (l.shape !== shape) continue;
              const k = clamp01((close - l.late) / (1 - 0.18)), size = (height / wallTall) * l.size * (0.86 + 0.22 * k + 0.012 * sway(film, { flip: l.shape === 1 }));
              const r = lerp(radius[0], radius[1], k) + l.row * 58;
              const m = new THREE.Matrix4().makeRotationZ(l.a + Math.PI).multiply(new THREE.Matrix4().makeRotationY((-6 + 13 * k) / 57.3)).multiply(new THREE.Matrix4().makeScale(size, size, size));
              m.setPosition(center[0] + Math.cos(l.a) * r, center[1] + Math.sin(l.a) * r, center[2] - 2);
              pen.placed(m, { tile: tiles.snow });
            }
          }}
        />
      ))}
    </>
  );
};

export type SnowSealProps = {
  /** 缝的中心 */
  at: V3;
  /** 朝镜头的方向 */
  toward: V3;
  close: number;
  film: number;
  /** 左右多宽、开着时缝多高（米） */
  width?: number;
  gap?: number;
  unit?: number;
  seed?: number;
  id?: number;
};
export const SnowSeal: React.FC<SnowSealProps> = ({ at, toward, close, film, width = 60, gap = 17, unit = 1.4, seed = 8, id = 18 }) => {
  const noise = useMemo(() => simplex2(seed), [seed]);
  const n = Math.ceil(width / unit), rows = 7, tall = 26;
  const squeeze = easeInCubic(clamp01(close)) * 0.65 + clamp01(close) * 0.35, half = lerp(gap / 2, -unit * 2.4, squeeze);
  return (
    <group position={at} rotation={[0, 0, Math.atan2(toward[1], toward[0]) + Math.PI / 2]}>
      <Blocks
        max={n * rows * 2}
        id={id}
        weight={0.85}
        unit={unit}
        draw={(pen) => {
          for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
            const x = (i + 0.5 - n / 2) * unit, y = (row - 1) * unit;
            for (const side of [1, -1]) {
              const h = hash2(i, row, seed + side), big = noise(x * 0.09 + side * 7, row * 0.3);
              // 越靠镜头的一排缩得越高，看得见一层层往下压；中间比两边晚合一点
              const edge = half + row * -0.55 + (row === 0 ? 2.2 : 0) + big * 2.6 + (h - 0.5) * 2.4 + 1.6 * Math.exp(-((x / 9) ** 2)) * (1 - squeeze);
              const z = side * (edge + tall / 2);
              pen.box([x, y, z], [unit, unit, tall], { tile: h > 0.88 ? tiles.packed : h > 0.76 ? tiles.frost : h > 0.4 ? tiles.snow : tiles.powder, glow: 0.12, tall: tall / unit });
            }
          }
        }}
      />
      <Blocks
        max={90}
        geometry={chunkGeometry(2)}
        id={id}
        weight={0.8}
        unit={0.5}
        draw={(pen) => {
          for (let i = 0; i < 90; i++) {
            const [h1, h2, h3] = [hash2(i, 1, seed), hash2(i, 2, seed), hash2(i, 3, seed)], t = (film * (0.9 + 0.6 * h2) + h3) % 1;
            const z = lerp(half + 4, -half - 5, t * t);
            pen.spun([(h1 - 0.5) * width, (h2 * rows - 2) * unit, z], (0.35 + 1.5 * h3 * h3) * (1 - smoothstep(0.85, 1, close)), [h1 - 0.5, h2 - 0.5, h3], h1 * 6 + film * 4, { tile: h2 > 0.75 ? tiles.packed : tiles.snow, glow: 0.2 * beatPulse(film) });
          }
        }}
      />
    </group>
  );
};

/** 方便调用方：舞台上从 a 看向 b 的方位角（度） */
export const headingTo = (a: V3, b: V3) => deg(Math.atan2(b[1] - a[1], b[0] - a[0]));
