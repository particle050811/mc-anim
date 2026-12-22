// 方块雪崩：几十米高、上百米宽的一道浪。背上是雪坡，迎面凹进去、顶上往前卷，凹面有顺着浪往上走的冰纹，浪尖伸着雪爪、往下掉块，后面拖一团团雪烟。
// 整道浪是十来段并排的体素块，每段是硬的，推进、前倾、随拍起伏各差一点，所以看着是活的又不逐帧换格子。
// 组件只管从 −x 往 +x 推，heading 转方向；浪唇推到 at 那条线上算 progress = 1，再往前压由调用方挪 at。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { sway } from '../手书/摆动.ts';
import { Blocks, chunkGeometry } from './散块.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';
import { claw } from './雪浪.tsx';

// 浪的剖面（x 往前、z 往上，都按浪高 1 写），从背后的脚下绕过浪尖到迎面的脚下
const profile: readonly [number, number][] = [
  [-1.45, 0], [-1.15, 0.13], [-0.88, 0.31], [-0.62, 0.55], [-0.38, 0.78], [-0.14, 0.94], [0.08, 1.0], [0.27, 0.96], [0.41, 0.84], [0.48, 0.68], [0.47, 0.60],
  [0.39, 0.66], [0.27, 0.755], [0.10, 0.765], [-0.06, 0.68], [-0.16, 0.52], [-0.18, 0.35], [-0.11, 0.20], [0.02, 0.09], [0.20, 0.03], [0.30, 0],
];
/** 浪唇、浪尖在剖面上的位置，挂雪爪、掉块用 */
const lip: [number, number] = [0.47, 0.64];

export type WavePalette = { back: (h: number) => number; face: (stripe: number, h: number) => number; toe: (h: number) => number };
const snowPalette: WavePalette = {
  back: (h) => (h > 0.90 ? tiles.packed : h > 0.80 ? tiles.frost : h > 0.38 ? tiles.snow : tiles.powder),
  face: (stripe, h) => (stripe > 0.42 ? tiles.deep : stripe > 0.08 ? tiles.blue : stripe > -0.28 ? tiles.packed : h > 0.4 ? tiles.frost : tiles.ice),
  toe: (h) => (h > 0.66 ? tiles.packed : h > 0.44 ? tiles.blue : tiles.snow),
};

const lobeWide = 21;
/** 一段浪：tall 米高、lobeWide 米宽。两侧收低，拼起来是一道道浪头 */
export const waveGeometry = (seed: number, tall: number, palette: WavePalette = snowPalette) => {
  const noise = simplex2(seed), r = mulberry32(seed);
  const x0 = Math.ceil(tall * 1.62), nx = x0 + Math.ceil(tall * 0.75), nz = Math.ceil(tall * 1.12) + 2;
  const v = makeVoxels(nx, lobeWide, nz, [-x0, -lobeWide / 2, -1]);
  const phase = r() * 10;
  for (let j = 0; j < lobeWide; j++) {
    const s = (j + 0.5) / lobeWide - 0.5;
    const high = tall * (0.80 + 0.22 * Math.cos(s * Math.PI) + 0.07 * noise(j * 0.35, 1)), push = tall * 0.05 * noise(j * 0.22, 9) + tall * 0.07 * Math.cos(s * Math.PI);
    const pts = profile.map(([x, z], i): [number, number] => {
      const rough = i < 9 ? 1 + 0.045 * noise(i * 0.9 + phase, j * 0.28) : 1 + 0.02 * noise(i * 1.3, j * 0.4);
      return [x * high + push * z, z * high * rough];
    });
    for (let k = 0; k < nz; k++) {
      const z = k - 0.5;
      const cuts: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [xa, za] = pts[i]!, [xb, zb] = pts[(i + 1) % pts.length]!;
        if (za <= z !== zb <= z) cuts.push(xa + ((z - za) / (zb - za)) * (xb - xa));
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        const [from, to] = [cuts[c]!, cuts[c + 1]!];
        for (let i = Math.max(0, Math.round(from + x0)); i < Math.min(nx, Math.round(to + x0)); i++) {
          const h = hash2(i, j * 3 + k * 57, seed), ahead = to - (i - x0);
          // 迎面那层：纹路顺着浪面往上走，一道深一道浅；背上和浪尖是雪
          const hollow = z < high * 0.84 && ahead < 5;
          const stripe = noise(j * 0.34 + z * 0.045 + 3, z * 0.018 + phase);
          const base = z < high * 0.10 && ahead < 12;
          putTile(v, i, j, k, base ? palette.toe(h) : hollow ? palette.face(stripe, h) : palette.back(h));
        }
      }
    }
    // 脚下翻起来的乱块
    for (let i = 0; i < 5; i++) {
      const x = tall * (0.22 + 0.34 * r()), high2 = 1 + Math.floor(r() * tall * 0.10);
      for (let k = 0; k < high2; k++) putTile(v, Math.round(x + x0), j, k, palette.toe(r()));
    }
  }
  return voxelGeometry(v, { seed, skip: [5], glow: (i, _j, k) => (i > x0 - tall * 0.3 ? 0.28 + 0.3 * (k / nz) : 0.1) });
};

/** 一团方块雪烟：几个球摞在一起切成格 */
export const puffGeometry = (seed: number) => {
  const r = mulberry32(seed), n = 16, v = makeVoxels(n, n, n, [-0.5, -0.5, -0.5], 1 / n);
  const balls = Array.from({ length: 6 }, (_, i) => ({ p: [8 + (r() - 0.5) * 8, 8 + (r() - 0.5) * 8, 6 + (r() - 0.35) * 7], s: i === 0 ? 5.4 : 2.6 + r() * 2.4 }));
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (balls.some((b) => Math.hypot(i + 0.5 - b.p[0]!, j + 0.5 - b.p[1]!, k + 0.5 - b.p[2]!) < b.s)) putTile(v, i, j, k, hash2(i, j + k * 17, seed) > 0.85 ? tiles.powder : tiles.snow);
  }
  return voxelGeometry(v, { seed });
};
const puffs = new Map<number, THREE.BufferGeometry>();
export const puff = (i: number) => {
  let g = puffs.get(i);
  if (!g) puffs.set(i, (g = puffGeometry(i * 17 + 3)));
  return g;
};

export type AvalancheProps = {
  /** 浪唇压到哪里（那条线的中点，地面高度） */
  at: V3;
  /** 往哪边推（度，0 = +x） */
  heading?: number;
  /** 多宽、多高（米） */
  width?: number;
  height?: number;
  /** 0 = 还在一浪开外，1 = 浪唇压到 at */
  progress: number;
  film: number;
  /** 从多远推过来（米） */
  travel?: number;
  seed?: number;
  id?: number;
  /** 换料：同一套浪形给别的浪当替身用 */
  palette?: WavePalette;
  material?: THREE.Material;
  /** 不要雪烟、雪爪 */
  bare?: boolean;
};
export const Avalanche: React.FC<AvalancheProps> = ({ at, heading = 0, width = 120, height = 46, progress, film, travel = 90, seed = 1, id = 27, palette, material, bare = false }) => {
  const shapes = useMemo(() => [0, 1, 2].map((i) => waveGeometry(seed * 40 + i * 7 + 1, height, palette)), [seed, height, palette]);
  const lobes = useMemo(() => {
    const r = mulberry32(seed + 90), step = 13.5, n = Math.max(1, Math.round(width / step));
    return Array.from({ length: n }, (_, i) => ({ y: (i + 0.5 - n / 2) * step + (r() - 0.5) * 2, shape: i % 3, size: 0.86 + 0.22 * r(), late: r() * 0.12, ahead: (r() - 0.5) * 9, flip: r() > 0.5 }));
  }, [width, seed]);
  const poseOf = (l: (typeof lobes)[number]) => {
    const k = clamp01((progress - l.late * (1 - progress)) / 1), bob = sway(film, { delay: l.late * 0.6, flip: l.flip });
    // 越到跟前卷得越厉害：整段绕脚下往前倾
    return { x: -travel * (1 - k) + l.ahead - lip[0] * height * l.size, tilt: rad(-7 + 11 * smoothstep(0.3, 1, k) + bob * 0.9), size: l.size * (1 + 0.012 * bob) };
  };
  const place = (l: (typeof lobes)[number], x: number, y: number, z: number, size: number) => {
    const p = poseOf(l), m = new THREE.Matrix4().makeRotationY(p.tilt), local = new THREE.Matrix4().makeScale(size, size, size).setPosition(x * height * p.size, y, z * height * p.size);
    return new THREE.Matrix4().makeTranslation(p.x, l.y, 0).multiply(m).multiply(local);
  };
  const look = { tile: tiles.snow };
  return (
    <group position={at} rotation={[0, 0, rad(heading)]}>
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={`浪${shape}`}
          max={lobes.length}
          geometry={shapes[shape]!}
          {...(material ? { material } : {})}
          id={id}
          weight={0.85}
          draw={(pen) => {
            for (const l of lobes) if (l.shape === shape) pen.placed(place(l, 0, 0, 0, poseOf(l).size), look);
          }}
        />
      ))}
      {!bare &&
        [0, 1, 2].map((shape) => (
          <Blocks
            key={`爪${shape}`}
            max={lobes.length * 5}
            geometry={claw(shape)}
            id={id}
            weight={0.85}
            draw={(pen) => {
              lobes.forEach((l, i) => {
                for (let c = 0; c < 5; c++) {
                  if ((c + i) % 3 !== shape) continue;
                  const h = hash2(i, c, seed + 3), back = hash2(i, c, seed + 4);
                  // 一半挂在浪唇上往下抓，一半在浪顶往上扬
                  const top = c % 2 === 0;
                  const m = place(l, top ? 0.05 + 0.2 * back : lip[0] - 0.09, (c - 2) * 4 + (h - 0.5) * 3, top ? 0.93 : 0.72, (height / 46) * (0.55 + 0.5 * h));
                  pen.placed(m.multiply(new THREE.Matrix4().makeRotationY(rad(top ? 34 : 78))), look);
                }
              });
            }}
          />
        ))}
      {/* 从浪唇往下掉的块、脚下翻滚的大块 */}
      {[0, 1].map((shape) => (
        <Blocks
          key={`块${shape}`}
          max={260}
          geometry={chunkGeometry(shape + 2)}
          id={id}
          weight={0.8}
          {...(material ? { material } : {})}
          draw={(pen) => {
            for (let i = shape; i < 420; i += 2) {
              const [h1, h2, h3, h4] = [hash2(i, 1, seed), hash2(i, 2, seed), hash2(i, 3, seed), hash2(i, 4, seed)];
              const l = lobes[Math.floor(h1 * lobes.length)]!, p = poseOf(l), y = l.y + (h2 - 0.5) * 15;
              const roll = i % 5 === 0;
              const period = roll ? 0.9 + h3 * 0.6 : 1.1 + h3 * 0.7, t = (film / period + h4) % 1, sec = t * period;
              const x = p.x + (roll ? 0.30 + 0.42 * t : lip[0] + 0.03) * height * l.size + (roll ? 0 : sec * (6 + 16 * h2));
              const z = roll ? height * 0.10 * Math.abs(Math.sin(t * 9 + h1 * 6)) + 1.5 : (lip[1] + 0.22 * (h3 - 0.3)) * height * l.size + 5 * h4 * sec - 24 * sec * sec;
              const size = (roll ? 2.2 + 4.2 * h2 * h2 : 0.7 + 2.6 * h1 * h2) * smoothstep(0, 0.08, t) * (1 - smoothstep(0.86, 1, t)) * (height / 46);
              if (z < 0) continue;
              pen.spun([x, y, z], size, [h1 - 0.5, h2, h3 - 0.5], h4 * 6 + film * (roll ? 5 : 3), { tile: material ? 1 + Math.floor(h3 * 3) : h3 > 0.62 ? tiles.packed : h3 > 0.44 ? tiles.blue : tiles.snow });
            }
          }}
        />
      ))}
      {!bare &&
        [0, 1, 2].map((shape) => (
          <Blocks
            key={`烟${shape}`}
            max={90}
            geometry={puff(shape)}
            id={id + 1}
            weight={0.55}
            unit={1.5}
            shadow={false}
            draw={(pen) => {
              for (let i = shape; i < 200; i += 3) {
                const [h1, h2, h3, h4] = [hash2(i, 5, seed), hash2(i, 6, seed), hash2(i, 7, seed), hash2(i, 8, seed)];
                const l = lobes[Math.floor(h1 * lobes.length)]!, p = poseOf(l), t = (film / (2.2 + h2 * 1.6) + h3) % 1;
                // 从背坡上冒出来，边胀边往后、往上飘
                const from = -0.12 - 1.15 * h4, rise = from > -0.5 ? 0.86 + from * 0.55 : Math.max(0.05, 0.58 + (from + 0.5) * 0.8);
                const x = p.x + (from - 0.35 * t) * height, z = (rise + 0.10 + 0.34 * t * (0.4 + h2)) * height;
                const size = height * (0.16 + 0.22 * h2) * (0.45 + 0.75 * t) * smoothstep(0, 0.12, t) * (1 - smoothstep(0.72, 1, t));
                pen.spun([x, l.y + (h3 - 0.5) * 22, z], size, [0, 0, 1], h1 * 6.28, { tile: tiles.snow, whiten: 0.25 });
              }
            }}
          />
        ))}
    </group>
  );
};

export type ClashPlumeProps = {
  /** 两浪相撞那条线的中点 */
  at: V3;
  /** 撞上后几秒 */
  sec: number;
  width?: number;
  height?: number;
  /** 往哪边歪（正 = +x） */
  lean?: number;
  seed?: number;
  palette?: readonly number[];
  material?: THREE.Material;
  id?: number;
};
/** 撞上那一下冲上去的碎块墙：沿着相撞的线一柱一柱往上喷，越高越散，悬一下再塌 */
export const ClashPlume: React.FC<ClashPlumeProps> = ({ at, sec, width = 90, height = 70, lean = 0, seed = 2, palette = [tiles.snow, tiles.packed, tiles.ice, tiles.snow, tiles.blue], material, id = 29 }) => {
  const pieces = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: 620 }, (_, i) => {
      const jet = Math.floor(r() * 13), y = ((jet + 0.5) / 13 - 0.5) * width + (r() - 0.5) * 5, up = r() ** 0.8;
      const power = 0.45 + 0.55 * hash2(jet, 3, seed);
      return { i, y, up: up * power, side: (r() - 0.5) * (0.25 + 0.75 * up), drift: (r() - 0.5) * up, size: (1 - up * 0.72) * (1.4 + 4.6 * r() ** 2), late: up * 0.05 + r() * 0.04, axis: [r() - 0.5, r() - 0.5, r() - 0.5] as V3, turn: r() * 6, tile: palette[Math.floor(r() * palette.length)]! };
    });
  }, [width, seed, palette]);
  if (sec < 0) return null;
  return (
    <>
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={shape}
          max={210}
          geometry={chunkGeometry(shape + 1)}
          {...(material ? { material } : {})}
          id={id}
          weight={0.85}
          draw={(pen) => {
            for (const p of pieces) {
              if (p.i % 3 !== shape) continue;
              const t = sec - p.late;
              if (t <= 0) continue;
              const k = 1 - Math.exp(-5.2 * t);
              const z = p.up * height * k - 13 * Math.max(0, t - 0.18) ** 2 * (1.2 - p.up) * 2;
              if (z < -2) continue;
              pen.spun([at[0] + (p.side * 0.30 * height + lean * p.up * height * 0.4) * k, at[1] + p.y + p.drift * 14 * k, at[2] + z], p.size * smoothstep(0, 0.05, t), p.axis, p.turn + 2.2 * k + t, { tile: p.tile, glow: 0.2 });
            }
          }}
        />
      ))}
    </>
  );
};
