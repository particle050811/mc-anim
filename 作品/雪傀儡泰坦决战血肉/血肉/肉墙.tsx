// 肉墙：S08 背后的一整面肉，一道道褶子从四面八方收向中间，像一块拧起来的肉幕；中间裂开一道缝，睁开一只十几米宽的眼睛（巨眼.tsx，和山顶那只同一只）。
// 1 米一格、轴对齐，和山体一样。睁眼时褶子缝里的脉络跟着亮起来。本地坐标：眼睛中心在原点，墙面朝 −y。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../手书/节拍.ts';
import { sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { eyeSlot, GiantEye, type EyeState } from './巨眼.tsx';
import { greyTint, type Rgb } from './料.ts';
import { lump, surfaceCells } from './体块.ts';

const tones = {
  night: greyTint('#12040f'), plum: greyTint('#2b0b28'), deep: greyTint('#3f0c26'), wine: greyTint('#5c0f2a'), crimson: greyTint('#861a36'), gum: greyTint('#c06a84'), glow: greyTint('#ff2fce'),
} satisfies Record<string, Rgb>;

/** 离眼眶边多远（0 = 眼眶边上，米） */
const beyond = (x: number, z: number, eye: number) => (Math.hypot(x / ((eyeSlot.half + 1.4) * eye), z / ((eyeSlot.bottom + 1.6) * eye)) - 1) * eyeSlot.bottom * eye;
/** 褶子：一圈放射的筋，离眼睛越远越宽；返回 −1（沟底）～1（筋顶） */
const fold = (x: number, z: number) => Math.cos(Math.atan2(z, x) * 13 + lump(x / 9, z / 9, 0, 3) * 2.2);

type WallCell = { at: V3; tint: Rgb; tile: 'grainGrey' | 'fibreGrey'; seed: number; vein: number };
const buildCells = (half: number, low: number, high: number, eye: number): WallCell[] => {
  /** 墙面在 y 上探出来多少（负 = 朝镜头） */
  const surface = (x: number, z: number) => {
    const far = beyond(x, z, eye);
    if (far < 0) return 7;
    const rim = 3.4 * Math.exp(-(((far - 2.2) / 2.1) ** 2));
    return 1.6 - rim - fold(x, z) * lerp(0.5, 2.6, clamp01(far / 14)) - lump(x / 5, z / 5, 1, 5) * 1.6 - 5.5 * smoothstep(half * 0.55, half, Math.hypot(x, z * 0.8));
  };
  return surfaceCells((i, j, k) => j + 0.5 > surface(i + 0.5, k + 0.5), [-half, -14, low, half - 1, 9, high])
    .filter(({ j }) => j < 9)
    .map(({ i, j, k, open }) => {
      const [x, z] = [i + 0.5, k + 0.5], seed = hash2(i * 61 + k, j, 7), f = fold(x, z), far = beyond(x, z, eye);
      const vein = f < -0.72 && far > 1 && far < 20 && hash2(Math.round(Math.atan2(z, x) * 6), 1, 9) > 0.35 ? 1 : 0;
      const tint = far < 1.2 ? (seed > 0.35 ? tones.gum : tones.crimson) : f > 0.55 ? (seed > 0.72 ? tones.gum : seed > 0.3 ? tones.crimson : tones.wine) : f > -0.2 ? (seed > 0.5 ? tones.wine : tones.deep) : seed > 0.6 ? tones.plum : tones.night;
      return { at: [x, j + 0.5, z] as V3, tint, tile: tint === tones.gum ? 'fibreGrey' as const : 'grainGrey' as const, seed, vein: open & 8 ? vein : 0 };
    });
};

export type FleshWallProps = EyeState & {
  film: number;
  at?: V3;
  /** 眼睛放大几倍：1 = 15 米宽 */
  eye?: number;
  /** 墙半宽、往下到哪、往上到哪（米，相对眼睛中心） */
  half?: number;
  low?: number;
  high?: number;
};

export const FleshWall: React.FC<FleshWallProps> = ({ film, at = [0, 0, 0], eye = 1, half = 34, low = -14, high = 22, open = 1, glow = 1, ...state }) => {
  const cells = useMemo(() => buildCells(half, low, high, eye), [half, low, high, eye]);
  const lit = clamp01(open * 1.2) * (0.55 + 0.45 * beatPulse(film, 3));
  const wall = (put: PutBlock) => {
    const m = new THREE.Matrix4(), heave = 0.35 * sway(film, { delay: 0.06 });
    for (const c of cells) {
      const [x, y, z] = c.at, r = Math.hypot(x, z);
      // 整面墙跟着拍子一鼓一缩，离眼睛近的先动
      m.makeTranslation(x, y - heave * smoothstep(half, 4, r), z);
      const veined = c.vein > 0 && lit > 0.02;
      put(m, [1, 1, 1], { tile: veined ? 'plainGrey' : c.tile, tint: veined ? tones.glow : c.tint, glow: veined ? lit * 0.9 * Math.exp(-r / 26) : 0, seed: c.seed });
    }
  };
  /** 眼皮刚裂开时还粘在一起的肉丝：越睁越细，睁到六成崩断 */
  const threads = (put: PutBlock) => {
    if (open <= 0.02 || open > 0.7) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.35 + (hash2(i, 1, 13) - 0.5), snap = 0.32 + 0.34 * hash2(i, 2, 13);
      const gap = (eyeSlot.top + eyeSlot.bottom) * open * Math.max(0, 1 - Math.abs(x / eyeSlot.half) ** 2.2) ** 0.7, wide = 0.55 * (1 - 0.55 * clamp01(open / snap));
      for (const s of open < snap ? [0] : [-1, 1]) {
        const long = s === 0 ? gap + 0.8 : 1.3;
        m.makeTranslation(x, -4.6 + 0.08 * x * x, -0.6 + 0.1 * open + (s * (gap - 1)) / 2);
        put(m, [wide, wide, long], { tile: 'fibreGrey', tint: tones.gum, seed: i / 9, tileM: 0.6 });
      }
    }
  };
  return (
    <group position={at}>
      <Ink id={9} weight={0.9} reach={4} unit={1.3}>
        <BlockCloud capacity={cells.length} write={wall} />
      </Ink>
      <Ink id={13} weight={0.9} reach={6} unit={2.4}>
        <group scale={eye} position={[0, 1.4 * eye, 0]}>
          <GiantEye film={film} open={open} glow={glow} {...state} />
          <BlockCloud capacity={18} write={threads} />
        </group>
      </Ink>
    </group>
  );
};
