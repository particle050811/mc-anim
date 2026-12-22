// 天塌：SkyFunnel 整片天的云雪卷成漏斗，几条旋臂往下收到一点；SnowWalls 四面八方的雪墙往中间合拢（S24a）；
// SnowSeal 雪从头顶压下来、脚下涌上来，最后剩一条参差的缝再合死（S24b）。close 都是 0 = 还开着、1 = 合上。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../手书/节拍.ts';
import { sway } from '../手书/摆动.ts';
import { Blocks, chunkGeometry } from './散块.tsx';
import { tiles } from './体素.ts';
import { slab, waveGeometry } from './浪形.ts';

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
  /** 整体多亮 */
  bright?: number;
  seed?: number;
  id?: number;
};
const funnelPieces = 600;
export const SkyFunnel: React.FC<SkyFunnelProps> = ({ center, film, close = 0, height = 235, mouth = 220, neck = 11, arms = 4, bright = 0.95, seed = 4, id = 15 }) => {
  const pieces = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: funnelPieces }, (_, i) => {
      // t 从颈（0）到口（1）。across 是在一条旋臂里从前沿到后沿的位置：前沿鼓出来、最亮，往后陷进去、沉进蓝里，盘起来就是一道道螺旋
      const t = ((i + r()) / funnelPieces) ** 0.62, across = r(), tone = (1 - across) ** 1.4;
      return {
        t,
        a: (((i % arms) + across) / arms) * Math.PI * 2 + (1 - t) ** 1.15 * 7.5,
        off: r() - 0.5,
        size: lerp(0.62, 2.8, t ** 1.2) * (0.7 + 0.6 * r()),
        shape: i % 2 ? 2 : (i >> 1) % 2,
        tone: 0.2 + 0.8 * tone,
        tip: (r() - 0.5) * 0.2,
      };
    });
  }, [arms, seed]);
  const pulled = 1 - 0.4 * close;
  return (
    <>
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={shape}
          max={funnelPieces / 2 + 2}
          geometry={slab(shape)}
          id={id}
          weight={0.7}
          reach={5}
          unit={3}
          shadow={false}
          draw={(pen) => {
            const m = new THREE.Matrix4(), lean = new THREE.Matrix4(), climb = new THREE.Matrix4(), size = new THREE.Matrix4();
            for (const p of pieces) {
              if (p.shape !== shape) continue;
              // 喇叭口：下面一截细而直，到上头才张开
              const flare = p.t ** 2.7, r = (lerp(neck, mouth, flare) + (p.tone - 0.4) * lerp(5, 30, p.t) + p.off * lerp(1.5, 8, p.t)) * pulled;
              // 里圈转得快；整个漏斗随拍一顿一顿地拧
              const a = p.a - film * lerp(1.5, 0.2, p.t ** 0.7) * (1 + 0.9 * close) - 0.06 * sway(film, { delay: p.t * 0.12 });
              const z = height * p.t ** 0.85 * (1 - 0.12 * close) + p.off * 5;
              // 片子贴着喇叭壁，长边斜着往上盘
              const slope = Math.atan2(height * 0.85, (mouth - neck) * 2.7 * p.t ** 1.85 + 1);
              m.makeRotationZ(a).multiply(lean.makeRotationY(-slope + p.tip)).multiply(climb.makeRotationZ(-lerp(0.42, 0.2, p.t))).multiply(size.makeScale(p.size, p.size, p.size));
              m.setPosition(center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r, center[2] + z);
              // 颈上最亮，口上沉到夜色里，看得出是往里收的
              pen.placed(m, { tile: tiles.snow, glow: 0.9 * p.tone, whiten: 2 + Math.min(0.999, bright * p.tone * lerp(1.2, 0.85, p.t)) });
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
  /** 离镜头那个方向多少弧度起有墙、到多少弧度长到满高；只要背后那一圈就给大些 */
  gap?: readonly [number, number];
  seed?: number;
  id?: number;
};
const wallTall = 34;
export const SnowWalls: React.FC<SnowWallsProps> = ({ center, film, close, radius = [230, 96], height = 104, viewFrom = -Math.PI / 2, gap = [0.62, 1.45], seed = 6, id = 17 }) => {
  const shapes = useMemo(() => [0, 1, 2].map((i) => waveGeometry(seed * 11 + i * 5, wallTall)), [seed]);
  // 前后两圈错开，外圈更高，合拢时一层压一层
  const lobes = useMemo(
    () =>
      [0, 1].flatMap((row) =>
        Array.from({ length: row ? 14 : 18 }, (_, i, all = row ? 14 : 18) => {
          const a = ((i + 0.5 * row + (hash2(i, row, seed) - 0.5) * 0.4) / all) * Math.PI * 2;
          const away = Math.abs(((a - viewFrom + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
          return { a, row, shape: (i + row) % 3, size: (0.78 + 0.4 * hash2(i, row, seed + 1)) * (row ? 1.35 : 1) * smoothstep(gap[0], gap[1], away), late: hash2(i, row, seed + 2) * 0.18 };
        }),
      ),
    [seed, viewFrom, gap[0], gap[1]],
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
              if (l.shape !== shape || l.size < 0.3) continue;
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
        max={n * rows * 2 * 7}
        id={id}
        weight={0.85}
        unit={unit}
        draw={(pen) => {
          for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
            const x = (i + 0.5 - n / 2) * unit, y = (row - 1) * unit;
            for (const side of [1, -1]) {
              const h = hash2(i, row, seed + side), big = noise(x * 0.09 + side * 7, row * 0.3);
              // 越靠镜头的一排缩得越高，看得见一层层往下压；中间比两边晚合一点
              let from = half + row * -0.55 + (row === 0 ? 2.2 : 0) + big * 2.6 + (h - 0.5) * 2.4 + 1.6 * Math.exp(-((x / 9) ** 2)) * (1 - squeeze);
              // 一根雪柱断成几截，各截前后错开、料不一样；一根到底的话合上以后是一面竖条纹的墙
              for (let part = 0, left = tall; part < 7 && left > 0; part++) {
                const p = hash2(i * 7 + part, row, seed + side + 3), patch = noise(x * 0.13 + 30, from * 0.11 + side * 9), long = Math.min(left, unit * (2 + Math.floor(p * 4)));
                pen.box([x, y + (row === 0 ? (p - 0.7) * 1.7 + 0.9 * patch : 0), side * (from + long / 2)], [unit, unit * (row === 0 ? 1.9 : 1), long], { tile: patch > 0.5 ? tiles.packed : patch > 0.36 ? tiles.frost : p > 0.45 ? tiles.snow : tiles.powder, glow: 0.12, tall: long / unit });
                from += long;
                left -= long;
              }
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
            const x = (h1 - 0.5) * width, z = lerp(half + 4, -half - 5, t * t);
            // 大块往两边掉，缝中间对着脸，只飘碎渣
            const size = (0.35 + 1.5 * h3 * h3) * lerp(0.36, 1, smoothstep(9, 17, Math.abs(x)));
            pen.spun([x, (h2 * rows - 2) * unit, z], size * (1 - smoothstep(0.85, 1, close)), [h1 - 0.5, h2 - 0.5, h3], h1 * 6 + film * 4, { tile: h2 > 0.75 ? tiles.packed : tiles.snow, glow: 0.2 * beatPulse(film) });
          }
        }}
      />
    </group>
  );
};
