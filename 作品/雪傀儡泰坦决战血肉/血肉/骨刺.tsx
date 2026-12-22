// 骨刺：一排从地里斜着刺出来的大骨刺，顺着 from → to 一根接一根顶出来，越往前越长，都朝 to 那边捅；根部把血肉方块拱成一堆，出土那一下碎块往外蹦。
// progress 0～1 是整排出土的进度（每根自己错开，冲过头一点再回来），时间放在镜头里算。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';
import { greyTint } from './料.ts';

/** 骨头泡过血：根上暗红，往上骨黄，尖是白的 */
const spikeRamp = [[0, '#4a0a18'], [0.18, '#8e3a3c'], [0.34, '#cfae8c'], [0.66, '#eee0c4'], [1, '#fffaf0']] as const;
const shape = { width: 0.2, bend: 16 };
const spike = bakeBoxes([
  ...fangBoxes({ length: 1, ...shape, steps: 10, tip: 0.1, ramp: spikeRamp }),
  // 背上几个倒钩，剪影才像骨头不像冰锥
  ...[0.3, 0.46, 0.6].flatMap((t, i) =>
    fangBoxes({ length: 0.13 - i * 0.022, width: 0.062, bend: 30, steps: 4, tip: 0.2, ramp: spikeRamp }).map((box) => {
      const a = rad(shape.bend) * t;
      return { ...box, frame: new THREE.Matrix4().makeTranslation(0, (0.095 - 0.05 * t) - Math.sin(a) * t * 0.5, t).multiply(new THREE.Matrix4().makeRotationX(rad(-58))).multiply(box.frame) };
    }),
  ),
]);
const tones = { night: greyTint('#1a0616'), plum: greyTint('#360d2c'), wine: greyTint('#56102a'), crimson: greyTint('#86152f'), gum: greyTint('#b8607c') };

type One = { root: THREE.Vector3; dir: THREE.Vector3; long: number; u: number; seed: number };
export type BoneSpikesProps = {
  from: V3;
  to: V3;
  /** 0～1 */
  progress: number;
  count?: number;
  /** 最长那根多长（米） */
  size?: number;
  /** 从竖直往前倒几度 */
  lean?: number;
  /** 往两边散开多宽（米） */
  spread?: number;
  seed?: number;
  frost?: number;
  /** 一块肉多大（米） */
  cell?: number;
};

/** 出土：猛地顶上来，冲过头一成多再落回 */
const punch = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);

export const BoneSpikes: React.FC<BoneSpikesProps> = ({ from, to, progress, count = 7, size = 26, lean = 46, spread = 5, seed = 0, frost = 0, cell = 1 }) => {
  const key = [...from, ...to, count, size, lean, spread, seed].join();
  const all = useMemo(() => {
    const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), ahead = way.clone().setZ(0).normalize(), across = new THREE.Vector3(-ahead.y, ahead.x, 0);
    const out: One[] = [];
    const add = (u: number, off: number, long: number, tilt: number, side: number, h: number) => {
      const dir = new THREE.Vector3(0, 0, Math.cos(rad(tilt))).addScaledVector(ahead, Math.sin(rad(tilt))).addScaledVector(across, side).normalize();
      out.push({ root: a.clone().addScaledVector(way, u).addScaledVector(across, off), dir, long, u, seed: h });
    };
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 1 : i / (count - 1), h = hash2(i, 1, seed), side = (i % 2 ? 1 : -1) * (0.4 + 0.6 * h);
      const long = size * lerp(0.5, 1, u ** 0.8) * (0.86 + 0.22 * h);
      add(u, side * spread * 0.5, long, lean * (0.82 + 0.3 * h), side * 0.16, h);
      // 每根大的脚边陪两根小的，大小才拉得开
      for (const s of [-1, 1]) {
        const g = hash2(i, 3 + s, seed);
        add(u + 0.04 * s, side * spread * 0.5 + s * long * (0.1 + 0.06 * g), long * (0.24 + 0.2 * g), lean * (0.5 + 0.6 * g), s * (0.35 + 0.3 * g), g);
      }
    }
    return out;
  }, [key]);
  const local = (one: One) => clamp01((progress * 1.55 - one.u * 0.55 - 0.06 * one.seed) / 0.42);
  const spikes = (put: PutProp) => {
    const m = new THREE.Matrix4();
    for (const one of all) {
      const p = punch(local(one));
      if (p <= 0) continue;
      const z = one.dir, y = new THREE.Vector3(0, 0, 1).addScaledVector(z, -z.z).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      m.makeBasis(x, y, z).setPosition(one.root.clone().addScaledVector(z, -one.long * (1.02 - p) - one.long * 0.06));
      put(m.scale(new THREE.Vector3(one.long, one.long, one.long)), { seed: one.seed, frost: clamp01(frost * 1.4 - 0.4 * one.seed) });
    }
  };
  const mound = (put: PutBlock) => {
    const m = new THREE.Matrix4();
    all.forEach((one, i) => {
      const t = local(one), p = punch(t);
      if (p <= 0) return;
      const wide = one.long * shape.width, n = Math.ceil((wide * 1.5) / cell);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
        const h = hash2(a * 17 + i, b, seed + 5), r = Math.hypot(a, b) * cell / wide;
        const high = wide * (1.15 - r * 0.85 + 0.5 * (h - 0.5)) * p;
        if (r > 1.45 || high < cell * 0.15) continue;
        const tint = r > 1 ? (h > 0.5 ? tones.night : tones.plum) : h > 0.86 ? tones.gum : h > 0.5 ? tones.crimson : tones.wine;
        put(m.makeTranslation(one.root.x + a * cell, one.root.y + b * cell, one.root.z + high / 2 - cell * 0.5), [cell, cell, high + cell], { tile: h > 0.86 ? 'fibreGrey' : 'grainGrey', tint, seed: h, tileM: cell, frost: clamp01(frost * 1.3 - 0.3 * h) });
      }
      // 蹦出去的碎肉：只在出土那一下
      if (t <= 0 || t >= 1) return;
      for (let q = 0; q < 9; q++) {
        const [g, k] = [hash2(q, i, seed + 7), hash2(q, i, seed + 8)], turn = q * 0.7 + g * 6, fly = wide * (1 + 3.4 * g) * t, big = cell * (0.4 + 0.7 * k) * (1 - smoothstep(0.7, 1, t));
        m.makeRotationFromEuler(new THREE.Euler(t * 9 * g, t * 7 * k, turn)).setPosition(one.root.x + Math.cos(turn) * fly, one.root.y + Math.sin(turn) * fly, one.root.z + wide * (4.2 * t - 4.4 * t * t) * (0.6 + k));
        put(m, [big, big, big], { tile: 'grainGrey', tint: k > 0.6 ? tones.gum : tones.crimson, seed: g });
      }
    });
  };
  const room = all.reduce((sum, one) => sum + (2 * Math.ceil((one.long * shape.width * 1.5) / cell) + 1) ** 2 + 9, 0);
  return (
    <>
      <Ink id={24} weight={1} reach={8} unit={size * 0.12}>
        <PropCloud geometry={spike} capacity={all.length} write={spikes} />
      </Ink>
      <Ink id={25} weight={0.9} reach={6} unit={cell * 1.4}>
        <BlockCloud capacity={room} write={mound} />
      </Ink>
    </>
  );
};
