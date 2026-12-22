// 方块雪崩：几十米高、上百米宽的一道浪。背上是雪坡，迎面凹进去、顶上往前卷，凹面有顺着浪往上走的冰纹，浪尖伸着雪爪、往下掉块，后面拖一团团雪烟。
// 整道浪是十来段并排的体素块，每段是硬的，推进、前倾、随拍起伏各差一点，所以看着是活的又不逐帧换格子。
// 组件只管从 −x 往 +x 推，heading 转方向；浪唇推到 at 那条线上算 progress = 1，再往前压由调用方挪 at。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { sway } from '../演出/摆动.ts';
import { Blocks, chunkGeometry } from './散块.tsx';
import { tiles } from './体素.ts';
import { claw, lip, slab, waveGeometry, type WavePalette } from './浪形.ts';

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
  /** 浪头往前扣下去多少 0～1：整道浪绕脚下再往前倒二十来度，前檐盖到前面那东西的头上 */
  fold?: number;
  /** 不要雪烟、雪爪 */
  bare?: boolean;
  /** 从脚到顶分几格。上百米的浪格子跟着放大，嫌粗就多给 */
  steps?: number;
};
export const Avalanche: React.FC<AvalancheProps> = ({ at, heading = 0, width = 120, height = 46, progress, film, travel = 90, fold = 0, seed = 1, id = 27, palette, material, bare = false, steps = 38 }) => {
  // 一格 1.3 米：比地上的方块略大，远看台阶还读得出，面数也省四成
  const cell = Math.max(1.3, height / steps);
  const shapes = useMemo(() => [0, 1, 2].map((i) => waveGeometry(seed * 40 + i * 7 + 1, Math.round(height / cell), palette)), [seed, height, cell, palette]);
  const lobes = useMemo(() => {
    const r = mulberry32(seed + 90), step = 13 * cell, n = Math.max(1, Math.round(width / step));
    return Array.from({ length: n }, (_, i) => {
      // 两头一段比一段矮、比一段靠后，侧面看过去是一层层的浪头，不是一刀切平的断面
      const y = (i + 0.5 - n / 2) * step, end = smoothstep(0.42, 1, Math.abs(y) / (width / 2));
      return { y: y + (r() - 0.5) * 2, shape: i % 3, size: (0.88 + 0.22 * r()) * (1 - 0.24 * end), late: r() * 0.12, ahead: (r() - 0.5) * 8 - 9 * end, flip: r() > 0.5 };
    });
  }, [width, cell, seed]);
  const poseOf = (l: (typeof lobes)[number]) => {
    const k = clamp01((progress - l.late * (1 - progress)) / 1), bob = sway(film, { delay: l.late * 0.6, flip: l.flip });
    // 越到跟前卷得越厉害：整段绕脚下往前倾
    return { x: -travel * (1 - k) + l.ahead - lip[0] * height * l.size, tilt: rad(-7 + 11 * smoothstep(0.3, 1, k) + 24 * fold + bob * 0.9), size: l.size * (1 + 0.012 * bob) };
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
            for (const l of lobes) if (l.shape === shape) pen.placed(place(l, 0, 0, 0, poseOf(l).size * cell), look);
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
                  const m = place(l, top ? 0.05 + 0.2 * back : lip[0] - 0.09, (c - 2) * 4 + (h - 0.5) * 3, top ? 0.93 : 0.72, (cell / 1.21) * (0.55 + 0.5 * h));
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
            max={70}
            geometry={slab(shape)}
            id={id + 1}
            weight={0.45}
            unit={1}
            shadow={false}
            draw={(pen) => {
              const m = new THREE.Matrix4(), turn = new THREE.Matrix4(), grow = new THREE.Matrix4();
              for (let i = shape; i < 210; i += 3) {
                const [h1, h2, h3, h4] = [hash2(i, 5, seed), hash2(i, 6, seed), hash2(i, 7, seed), hash2(i, 8, seed)];
                const l = lobes[Math.floor(h1 * lobes.length)]!, p = poseOf(l), t = (film / (1.8 + h2 * 1.4) + h3) % 1;
                // 贴着背坡被风往后扯，越往后越长越淡越薄；浪尖那里不放，免得糊住轮廓
                const from = -0.36 - 0.5 * h4, slope = Math.max(0.02, 0.92 + from * 0.78);
                const x = p.x + (from - 0.55 * t) * height * l.size, z = (slope + 0.03 + 0.26 * t * h2) * height * l.size;
                const size = (height / 46) * (0.35 + 0.55 * h2) * smoothstep(0, 0.1, t) * (1 - smoothstep(0.7, 1, t));
                if (size < 0.05) continue;
                m.makeRotationZ(Math.PI / 2 + (h3 - 0.5) * 0.35).multiply(turn.makeRotationX(0.30 + 0.2 * h1)).multiply(grow.makeScale(size, size * (0.8 + 1.5 * t), size * 0.8));
                m.setPosition(x, l.y + (h3 - 0.5) * 20, z);
                pen.placed(m, { tile: tiles.snow, glow: 0.55 + 0.3 * h1, whiten: 3.35 + 0.4 * h4 });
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
      return { i, y, up: up * power, side: (r() - 0.5) * (0.25 + 0.75 * up), drift: (r() - 0.5) * up, size: (1 - up * 0.62) * (1.8 + 6.2 * r() ** 2), late: up * 0.05 + r() * 0.04, axis: [r() - 0.5, r() - 0.5, r() - 0.5] as V3, turn: r() * 6, tile: palette[Math.floor(r() * palette.length)]! };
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
