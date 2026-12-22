// 风眼炸开的雪浪：以一点为中心，每拍一圈方块雪墙往外推，墙是雪崩那种卷着头的浪围成的。拍前小半拍下一圈先在脚边往里收、拱起来，拍点上炸开，两圈之间不空。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatSec, beatsAt } from '../手书/节拍.ts';
import { Blocks, chunkGeometry } from './散块.tsx';
import { tiles } from './体素.ts';
import { claw, waveGeometry } from './浪形.ts';

export type SnowRingsProps = {
  center: V3;
  film: number;
  /** 从多远起、推到多远（米） */
  from?: number;
  reach?: number;
  /** 浪头最高多高（米） */
  height?: number;
  /** 第一圈从哪一刻起（全片秒），之前的拍子不出 */
  start?: number;
  /** 整串提前几秒：浪从地里拱起来要两三帧，提前这么多，看着才跟拍子一起炸开 */
  early?: number;
  /** 地面多高，要随位置连续变（地点/脚下.ts 的 softGround），不然浪一路走一路蹦 */
  ground?: (x: number, y: number) => number;
  /** 镜头站在哪（舞台坐标）：朝它那一片浪压低，露出中间的人；离它越近浪越矮，十六米以内没有，不会有整块浪从镜头边上蹦过去 */
  view?: readonly [x: number, y: number];
  /** 从 start 起每一圈多大，默认都是 1 */
  power?: readonly number[];
  /** 有人把一侧的浪推走：at 那一刻起，angle 方向（弧度）的浪猛地往外冲 far 米、拔高；同一拍新起的那一圈在这一侧不出，扫过的地方是空的 */
  shove?: { at: number; angle: number; far: number };
  seed?: number;
  id?: number;
};
const ringTall = 17;
const perRing = 20;
/** 拍前几拍起浪、一圈活几拍 */
const rouse = 0.45, alive = 1.9;
/** 每拍一圈：二十段卷着头的方块浪围成一圈往外冲，浪唇上伸着雪爪，碎块飞在前头 */
export const SnowRings: React.FC<SnowRingsProps> = ({ center, film, from = 15, reach = 66, height = 24, start = -Infinity, early = 0, ground, view, power, shove, seed = 3, id = 26 }) => {
  const shapes = useMemo(() => [0, 1, 2].map((i) => waveGeometry(seed * 23 + i * 3, ringTall)), [seed]);
  const now = film + early, beats = beatsAt(now), first = Math.floor(beats);
  const rings = [-1, 0, 1].map((i) => ({ index: first - i, age: beats - first + i })).filter((w) => w.age > -rouse && w.age < alive && (w.index - beats) * beatSec + now >= start - 0.04);
  const wave = (age: number) => {
    if (age < 0) {
      const u = 1 + age / rouse;
      return { r: lerp(from + 7, from, u ** 2), rise: 0.42 * u ** 1.6 };
    }
    return { r: lerp(from, reach, easeOutCubic(Math.min(1, age / 1.6))), rise: (0.42 + 0.58 * smoothstep(0, 0.16, age)) * (1 - smoothstep(0.95, alive, age)) };
  };
  // 浪只会离镜头越来越近，所以这一项一路往下走，浪头是涨起来再塌下去，不来回蹦
  const calm = (a: number, r: number) => {
    if (!view) return 1;
    const lowAt = Math.atan2(view[1] - center[1], view[0] - center[0]), away = Math.hypot(center[0] + Math.cos(a) * r - view[0], center[1] + Math.sin(a) * r - view[1]);
    return lerp(0.3 * (1 - smoothstep(20, 34, r)), 1, smoothstep(0.35, 1.25, Math.abs(((a - lowAt + Math.PI * 5) % (Math.PI * 2)) - Math.PI))) * smoothstep(16, 44, away);
  };
  const startIndex = Number.isFinite(start) ? Math.round(beatsAt(start)) : 0;
  const strong = (index: number) => power?.[index - startIndex] ?? 1;
  const pushed = shove && film > shove.at ? easeOutCubic(Math.min(1, (film - shove.at) / 0.4)) : 0;
  const sector = (a: number) => (shove ? 1 - smoothstep(0.5, 1.25, Math.PI - Math.abs((((a - shove.angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI)) : 0);
  const shoved = (a: number) => pushed * sector(a);
  const cleared = shove ? Math.round(beatsAt(shove.at)) : Infinity;
  /** 第几圈的第几段：朝哪边、多大、推到多远（far）、被推走了几成（away）。高矮按推走以后实际在哪算，不然被推的那一片会原样从镜头边上蹦过去 */
  const lobe = (i: number, index: number, r: number, age: number) => {
    const a = ((i + 0.55 * hash2(i, index, seed) + index * 0.37) / perRing) * Math.PI * 2, away = shoved(a);
    const far = r + (hash2(i, index, seed + 2) - 0.5) * 9 * clamp01(age * 2) + away * (shove?.far ?? 0);
    return { a, away, far, size: (0.72 + 0.5 * hash2(i, index, seed + 1)) * calm(a, far) * (index === cleared ? 1 - sector(a) : 1) };
  };
  const base = (x: number, y: number) => (ground ? ground(x, y) : center[2]);
  return (
    <>
      {shapes.map((g, shape) => (
        <Blocks
          key={`浪${shape}`}
          max={perRing * 2}
          geometry={g}
          id={id}
          weight={0.85}
          draw={(pen) => {
            for (const { index, age } of rings) {
              const { r, rise } = wave(age);
              for (let i = shape; i < perRing; i += 3) {
                const l = lobe(i, index, r, age), { far } = l, tall = (height / ringTall) * l.size * rise * strong(index) * (1 + 0.45 * l.away);
                if (tall < 0.06) continue;
                const x = center[0] + Math.cos(l.a) * far, y = center[1] + Math.sin(l.a) * far;
                // 前后压扁一半：浪背短，不至于一路坡到脚下
                const wide = Math.max(tall, (far * Math.PI * 2) / perRing / 17);
                const m = new THREE.Matrix4().makeRotationZ(l.a).multiply(new THREE.Matrix4().makeRotationY(age < 0 ? 0.10 + 0.5 * age : 0.10 + 0.14 * age)).multiply(new THREE.Matrix4().makeScale(tall * 0.62, wide, tall)).setPosition(x, y, base(x, y) - 1);
                pen.placed(m, { tile: tiles.snow });
              }
            }
          }}
        />
      ))}
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={`爪${shape}`}
          max={perRing * 3}
          geometry={claw(shape)}
          id={id}
          weight={0.85}
          draw={(pen) => {
            for (const { index, age } of rings) {
              const { r, rise } = wave(age);
              for (let i = shape; i < perRing * 2; i += 3) {
                const l = lobe(i >> 1, index, r, age), h = hash2(i, index, seed + 9), size = (height / 24) * l.size * rise * strong(index) * (1 + 0.45 * l.away) * (0.55 + 0.7 * h);
                if (size < 0.1) continue;
                const a = l.a + (h - 0.5) * 0.3, far = l.far - 4 * l.size, x = center[0] + Math.cos(a) * far, y = center[1] + Math.sin(a) * far;
                const m = new THREE.Matrix4().makeRotationZ(a + (h - 0.5) * 0.5).multiply(new THREE.Matrix4().makeRotationY(0.5)).multiply(new THREE.Matrix4().makeScale(size, size, size)).setPosition(x, y, base(x, y) + height * l.size * rise * strong(index) * (1 + 0.45 * l.away) * 0.66);
                pen.placed(m, { tile: tiles.snow });
              }
            }
          }}
        />
      ))}
      {[1, 2].map((shape) => (
        <Blocks
          key={`块${shape}`}
          max={200}
          geometry={chunkGeometry(shape)}
          id={id}
          weight={0.7}
          unit={0.8}
          shadow={false}
          draw={(pen) => {
            for (const { index, age } of rings) {
              if (age < 0) continue;
              const { r, rise } = wave(age), t = age * beatSec;
              for (let i = shape - 1; i < 190; i += 2) {
                const [h1, h2, h3] = [hash2(i, index, 21), hash2(i, index, 22), hash2(i, index, 23)], a = h1 * Math.PI * 2, away = shoved(a), low = calm(a, r + away * (shove?.far ?? 0) * 1.3) * (index === cleared ? 1 - sector(a) : 1);
                // 正对镜头那一片不飞碎块：会糊在中间那个人身上
                if (low < 0.75) continue;
                const out = r + away * (shove?.far ?? 0) * 1.3 + (1 - Math.exp(-3 * t)) * (4 + 24 * h2), up = 2 + height * rise * (0.35 + 0.9 * h3) + (24 * h3 + 6) * t - 26 * t * t;
                const size = (0.5 + 2.1 * h2 * h2) * clamp01(age * 8) * (1 - smoothstep(1, alive, age)) * low;
                if (up < 0 || size < 0.15) continue;
                pen.spun([center[0] + Math.cos(a) * out, center[1] + Math.sin(a) * out, center[2] + up], size, [h1 - 0.5, h2 - 0.5, h3], h1 * 6 + t * 5, { tile: h2 > 0.7 ? tiles.packed : tiles.snow });
              }
            }
          }}
        />
      ))}
    </>
  );
};
