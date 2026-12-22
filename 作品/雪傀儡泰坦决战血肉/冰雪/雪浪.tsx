// 风眼炸开的雪浪：以一点为中心，每拍一圈方块雪墙往外推，前缘最高、后面拖一道坡，浪头上卷着朝外的雪爪，碎块飞在前头。
// 雪墙是一格格的柱子随浪过去升起又落下，不逐帧换格子；一圈推完正好下一圈从脚下起来，所以什么时候切进来都接得上。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { beatSec, beatsAt } from '../手书/节拍.ts';
import { Blocks } from './散块.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';

/** 雪爪：从地上立起来、往 +x 卷过去、越卷越细的一条方块雪浪，梢上散成几块。雪浪的浪头、雪崩的浪尖都用它 */
export const clawGeometry = (seed: number, long = 18, wide = 3.2, curl = 1) => {
  const r = mulberry32(seed), n = Math.ceil(long * 1.3), v = makeVoxels(n * 2, 11, n + 6, [-n * 0.6, -5.5, -3]);
  const put = (x: number, y: number, z: number, tile: number) => putTile(v, Math.floor(x + n * 0.6), Math.floor(y + 5.5), Math.floor(z + 3), tile);
  let x = 0, z = -2, turn = 0;
  for (let d = 0; d < long; d += 0.5) {
    const t = d / long, w = wide * (1 - t) ** 0.75 + 0.35;
    turn = (0.22 + 2.25 * t ** 1.5) * curl;
    x += Math.sin(turn) * 0.5;
    z += Math.cos(turn) * 0.5;
    for (let b = -w; b <= w; b++) for (let a = -w * 0.8; a <= w * 0.8; a++) {
      if (Math.abs(a) / (w * 0.8 + 0.1) + Math.abs(b) / (w + 0.1) > 1.35) continue;
      // 朝外（卷进去那面）是冰，背上是雪
      const inner = a > w * 0.15;
      const px = x + Math.cos(turn) * a, pz = z - Math.sin(turn) * a, h = hash2(Math.round(px), Math.round(b) + 20, seed);
      put(px, b, pz, inner ? (Math.round(b + 9) % 3 === 0 ? tiles.blue : h > 0.5 ? tiles.packed : tiles.ice) : t > 0.55 || h > 0.25 ? tiles.snow : tiles.frost);
    }
    if (t > 0.72 && r() > 0.45) put(x + Math.cos(turn - 0.6) * (1.5 + r() * 2.5), (r() - 0.5) * 5, z + (r() - 0.3) * 4, tiles.snow);
  }
  return voxelGeometry(v, { seed, glow: () => 0.3 });
};
const claws = new Map<number, THREE.BufferGeometry>();
export const claw = (i: number) => {
  let g = claws.get(i);
  if (!g) claws.set(i, (g = clawGeometry(i * 31 + 5, [18, 15, 20][i % 3]!, [3.2, 2.6, 3.4][i % 3]!)));
  return g;
};

export type SnowRingsProps = {
  center: V3;
  film: number;
  /** 从多远起、推到多远（米） */
  from?: number;
  reach?: number;
  /** 浪头最高多高（米） */
  height?: number;
  /** 一格多大（米） */
  unit?: number;
  /** 第一圈从哪一刻起（全片秒），之前的拍子不出 */
  start?: number;
  ground?: (x: number, y: number) => number;
  /** 哪个方向的浪压低（弧度，舞台坐标），给镜头让路；宽度约一百二十度 */
  lowAt?: number;
  seed?: number;
  id?: number;
};
const lump = simplex2(77);
export const SnowRings: React.FC<SnowRingsProps> = ({ center, film, from = 13, reach = 62, height = 13, unit = 1.5, start = -Infinity, ground, lowAt, seed = 3, id = 26 }) => {
  const beats = beatsAt(film), first = Math.floor(beats);
  // 一圈活一拍半，所以同时最多两圈
  const rings = [0, 1].map((i) => ({ index: first - i, age: beats - first + i })).filter((w) => w.age < 1.5 && (w.index - beats) * beatSec + film >= start - 1e-3);
  const cells = useMemo(() => {
    const n = Math.ceil((reach + 8) / unit), list: { x: number; y: number; d: number; a: number; h: number; z: number }[] = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i + 0.5) * unit, y = (j + 0.5) * unit, d = Math.hypot(x, y);
      if (d > reach + 8 || d < from - 3) continue;
      list.push({ x: center[0] + x, y: center[1] + y, d, a: Math.atan2(y, x), h: hash2(i, j, seed), z: ground ? ground(center[0] + x, center[1] + y) : center[2] });
    }
    return list;
  }, [center[0], center[1], center[2], from, reach, unit, seed, ground]);
  const wave = (age: number) => ({ r: lerp(from, reach, easeOutCubic(age / 1.35)), tall: height * smoothstep(0, 0.14, age) * (1 - smoothstep(0.55, 1.45, age)) });
  const calm = (a: number) => (lowAt === undefined ? 1 : lerp(0.28, 1, smoothstep(0.6, 1.35, Math.abs(((a - lowAt + Math.PI * 5) % (Math.PI * 2)) - Math.PI))));
  /** 一圈上各处高低不齐 */
  const crest = (a: number, index: number) => 0.62 + 0.38 * lump(Math.cos(a) * 3.1 + index * 5.3, Math.sin(a) * 3.1) + 0.22 * lump(Math.cos(a) * 9 + index, Math.sin(a) * 9);
  return (
    <>
      <Blocks
        max={cells.length}
        id={id}
        weight={0.7}
        unit={unit}
        draw={(pen) => {
          for (const c of cells) {
            let tall = 0;
            for (const { index, age } of rings) {
              const { r, tall: top } = wave(age);
              const u = (c.d - r) / unit;
              // 前缘两格内立起来，后面拖十几米的坡
              const shape = u > 0 ? Math.max(0, 1 - u / 2.2) : Math.exp(u / 5.5);
              tall = Math.max(tall, top * shape * crest(c.a, index) * calm(c.a) * (0.72 + 0.5 * c.h));
            }
            if (tall < 0.5) continue;
            pen.box([c.x, c.y, c.z + tall / 2 - 0.2], [unit, unit, tall], { tile: c.h > 0.86 ? tiles.frost : c.h > 0.80 ? tiles.packed : c.h > 0.4 ? tiles.snow : tiles.powder, glow: 0.15, tall: tall / unit });
          }
        }}
      />
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={shape}
          max={80}
          geometry={claw(shape)}
          id={id}
          weight={0.8}
          unit={unit}
          draw={(pen) => {
            const m = new THREE.Matrix4(), turn = new THREE.Matrix4();
            for (const { index, age } of rings) {
              const { r, tall } = wave(age);
              for (let i = 0; i < 39; i++) {
                if (i % 3 !== shape) continue;
                const h = hash2(i, index, seed + 9), a = ((i + h * 0.7) / 39) * Math.PI * 2, size = (tall / 15) * (0.45 + 0.85 * hash2(i, index, seed + 11)) * crest(a, index) * calm(a);
                if (size < 0.12) continue;
                const x = center[0] + Math.cos(a) * (r - 1.5), y = center[1] + Math.sin(a) * (r - 1.5);
                m.makeRotationZ(a).multiply(turn.makeScale(size, size * 1.15, size)).setPosition(x, y, (ground ? ground(x, y) : center[2]) + 1);
                pen.placed(m, { tile: tiles.snow, glow: 0.1 });
              }
            }
          }}
        />
      ))}
      <Blocks
        max={420}
        id={id}
        weight={0.6}
        unit={0.8}
        draw={(pen) => {
          for (const { index, age } of rings) {
            const { r, tall } = wave(age), t = age * beatSec;
            for (let i = 0; i < 200; i++) {
              const h1 = hash2(i, index, 21), h2 = hash2(i, index, 22), h3 = hash2(i, index, 23), a = h1 * Math.PI * 2, low = calm(a);
              const out = r + (1 - Math.exp(-3 * t)) * (4 + 22 * h2), up = 2 + tall * (0.4 + 0.9 * h3) + (20 * h3 + 6) * t - 26 * t * t;
              const size = (0.4 + 1.5 * h2 * h2) * clamp01(age * 8) * (1 - smoothstep(0.9, 1.5, age)) * low;
              if (up < 0 || size < 0.1) continue;
              pen.spun([center[0] + Math.cos(a) * out, center[1] + Math.sin(a) * out, center[2] + up], size, [h1 - 0.5, h2 - 0.5, h3], h1 * 6 + t * 5, { tile: h2 > 0.7 ? tiles.packed : tiles.snow });
            }
          }
        }}
      />
    </>
  );
};
