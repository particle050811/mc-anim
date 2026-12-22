// 地上长出来的血肉：贴着方块表面爬的脉络和肉皮（一像素一格，凸出一两个像素，会翻过台坎往下淌）、成丛的触须草、肉芽和骨刺，还有踩出来的雪脚印。
// 都落在 ground(i, j) 给的整数地面上：那一格 [i, i+1]×[j, j+1] 顶面的高度，给 null 就不长。density 是 0～1 的疏密，可以是常数，也可以按位置给。
// 触须、肉芽每一株自己动自己的，快慢、方向、动法都不一样，不跟拍子（用户 12-22「每朵花、每棵草都有自己的动画动作」）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import { ownSway } from '../演出/摆动.ts';
import { realSec } from '../演出/节拍.ts';
import { Ink } from '../演出/画布.tsx';
import { Swarm, type Area } from './方块群.tsx';
import { blendHex, makeGlowMaterial, makeVoxels, noise3, plainGlowMaterial, pushQuad, scaleHex, solidBuffer, solidGeometry, texelHex } from './像素体.ts';

import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';

export type Ground = (i: number, j: number) => number | null;
export type Density = number | ((x: number, y: number) => number);
const densityAt = (d: Density, x: number, y: number) => (typeof d === 'number' ? d : d(x, y));
const px = 1 / 16;

// ---------- 贴着方块表面的一层像素 ----------
type Grain = { rise: number; color: number; glow: number } | null;
/** 沿露在外面的方块面走一遍：u、v 是面内的两个方向，n 朝外。grain 按世界位置给这个像素画什么 */
const surfaceTexels = (area: Area, ground: Ground, sides: boolean, grain: (at: V3, n: V3) => Grain) => {
  const out = solidBuffer();
  const cover = (origin: V3, u: V3, v: V3, n: V3, joined: (du: number, dv: number) => boolean) => {
    const point = (a: number, b: number, rise: number): V3 => [origin[0] + (u[0] * a + v[0] * b + n[0] * rise) * px, origin[1] + (u[1] * a + v[1] * b + n[1] * rise) * px, origin[2] + (u[2] * a + v[2] * b + n[2] * rise) * px];
    const at = (a: number, b: number) => grain(point(a + 0.5, b + 0.5, 0), n);
    const cells: Grain[] = [];
    for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) cells.push(at(a, b));
    if (cells.every((c) => !c)) return;
    const riseOf = (a: number, b: number) => {
      const [du, dv] = [a < 0 ? -1 : a > 15 ? 1 : 0, b < 0 ? -1 : b > 15 ? 1 : 0];
      if (!du && !dv) return cells[b * 16 + a]?.rise ?? 0;
      return joined(du, dv) ? (at(a, b)?.rise ?? 0) : 0;
    };
    const flip = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0;
    const quad = (corners: V3[], normal: readonly number[], color: number, glow: number) => pushQuad(out, flip ? [...corners].reverse() : corners, normal, color, glow);
    for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) {
      const c = cells[b * 16 + a];
      if (!c) continue;
      quad([point(a, b, c.rise), point(a + 1, b, c.rise), point(a + 1, b + 1, c.rise), point(a, b + 1, c.rise)], n, c.color, c.glow);
      const wall = (na: number, nb: number, a0: number, b0: number, a1: number, b1: number, normal: V3) => {
        const beside = riseOf(na, nb);
        if (c.rise > beside + 1e-4) quad([point(a0, b0, beside), point(a1, b1, beside), point(a1, b1, c.rise), point(a0, b0, c.rise)], normal, scaleHex(c.color, 0.72), c.glow * 0.5);
      };
      const minus = (p: V3): V3 => [-p[0], -p[1], -p[2]];
      wall(a, b - 1, a, b, a + 1, b, minus(v));
      wall(a + 1, b, a + 1, b, a + 1, b + 1, u);
      wall(a, b + 1, a + 1, b + 1, a, b + 1, v);
      wall(a - 1, b, a, b + 1, a, b, minus(u));
    }
  };
  for (let i = area[0]; i < area[2]; i++) for (let j = area[1]; j < area[3]; j++) {
    const h = ground(i, j);
    if (h === null) continue;
    cover([i, j, h], [1, 0, 0], [0, 1, 0], [0, 0, 1], (du, dv) => ground(i + du, j + dv) === h);
    if (!sides) continue;
    const walls = [
      [0, -1, [i, j], [1, 0, 0], [0, -1, 0]],
      [1, 0, [i + 1, j], [0, 1, 0], [1, 0, 0]],
      [-1, 0, [i, j + 1], [0, -1, 0], [-1, 0, 0]],
      [0, 1, [i + 1, j + 1], [-1, 0, 0], [0, 1, 0]],
    ] as const;
    for (const [di, dj, corner, u, n] of walls) {
      const beside = ground(i + di, j + dj);
      if (beside === null) continue;
      for (let k = beside; k < h; k++) {
        cover([corner[0], corner[1], k], [...u], [0, 0, 1], [...n], (du, dv) => {
          const [ni, nj] = [i + u[0] * du, j + u[1] * du];
          const [top, foot] = [ground(ni, nj), ground(ni + di, nj + dj)];
          return top !== null && foot !== null && k + dv < top && k + dv >= foot;
        });
      }
    }
  }
  return solidGeometry(out);
};

export type FleshCoatProps = {
  area: Area;
  ground: Ground;
  density: Density;
  /** 全片秒，发亮用 */
  film: number;
  seed?: number;
  /** 台坎的侧面也爬 */
  sides?: boolean;
  /** 慢慢一明一暗，最亮多少，0 = 不亮 */
  throb?: number;
};
/** 脉络和肉皮。密度低时是细细的分叉脉络，高了连成片。一格 256 个像素，area 控制在 20×20 格以内，远处用血肉方块 */
export const FleshCoat: React.FC<FleshCoatProps> = ({ area, ground, density, film, seed = 1, sides = true, throb = 0.35 }) => {
  const geometry = useMemo(() => {
    const flesh = png(malignantFlesh);
    const mass = noise3(seed * 5 + 1), line = noise3(seed * 5 + 2), warp = noise3(seed * 5 + 3), fine = noise3(seed * 5 + 4);
    return surfaceTexels(area, ground, sides, (p, n) => {
      const d = densityAt(density, p[0], p[1]);
      if (d <= 0) return null;
      const bend = warp(p[0] / 1.7, p[1] / 1.7, p[2] / 1.7) * 0.55;
      const [x, y, z] = [p[0] + bend, p[1] - bend * 0.7, p[2] * 0.8 + bend * 0.4];
      const body = mass(x / 1.5, y / 1.5, z / 1.5) * 0.7 + fine(x / 0.45, y / 0.45, z / 0.45) * 0.3;
      const patch = d * 1.3 - 0.78 + 0.55 * body;
      // 粗脉、细脉：噪声过零的线，除以坡度换成离线几个像素远，线才粗细均匀、不断开
      const pixelsOff = (scale: number, shift: number) => {
        const f = (a: number, b: number, c: number) => line(a / scale + shift, b / scale, c / scale);
        const v = f(x, y, z), e = 0.05;
        return Math.abs(v) / Math.max(Math.hypot(f(x + e, y, z) - v, f(x, y + e, z) - v, f(x, y, z + e) - v) / e, 0.12) / px;
      };
      const thick = pixelsOff(2.3, 0), thin = pixelsOff(1.05, 20);
      const [u, v] = n[2] ? [p[0], p[1]] : [n[0] ? p[1] : p[0], -p[2]];
      const [tx, ty] = [Math.floor(u * 16), Math.floor(v * 16)];
      const grainHash = hash2(tx, ty, seed);
      if (patch > 0) {
        const color = texelHex(flesh, tx, ty)!;
        const edge = patch < 0.06;
        return { rise: edge ? 1 : patch > 0.24 ? 2.6 : 1.9, color: edge ? scaleHex(color, 0.6) : color, glow: 0 };
      }
      if (thick < 0.7 + 1.5 * d && patch > -1.05 + 0.5 * d) return { rise: 1.6, color: grainHash > 0.86 ? 0xd05577 : grainHash > 0.45 ? 0x8a2240 : 0x651530, glow: 1 };
      if (thin < 0.62 + 0.4 * d && patch > -0.62) return { rise: 0.9, color: grainHash > 0.8 ? 0xa93a5a : 0x6d1a33, glow: 0.8 };
      return null;
    });
  }, [area.join(), ground, density, seed, sides]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const glow = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => glow.material.dispose(), [glow]);
  glow.glow.value = throb * (0.5 + 0.35 * ownSway(film, seed, 4.6));
  return <mesh geometry={geometry} material={glow.material} castShadow receiveShadow />;
};

// ---------- 触须草 ----------
/** sway 随风来回；curl 慢慢卷起来又松开；probe 梢头画着圈往四周探；twitch 平时不动，隔几秒抽一下 */
type Habit = 'sway' | 'curl' | 'probe' | 'twitch';
type Tendril = { base: V3; around: number; lean: number; curl: number; joints: number; long: number; thick: number; swing: number; tone: number; tip: 'pink' | 'bone' | 'acid'; habit: Habit; /** 自己的编号：快慢、先后都从它来 */ own: number; /** 往哪个方位晃（弧度） */ toward: number };
export type TendrilGrassProps = {
  area: Area;
  ground: Ground;
  density: Density;
  film: number;
  seed?: number;
  /** 高矮倍数，1 时 0.45～0.9 米 */
  height?: number;
  /** 动得多大 */
  groove?: number;
  /** 多少根的尖上挂着发绿光的酸珠 0～1 */
  acid?: number;
};
const tendrilTones = [
  ['#2c0813', '#5a1329', '#952a4a', '#d9607f'],
  ['#33101f', '#6c1a35', '#b23a5c', '#f0879b'],
  ['#25061a', '#4f1236', '#8b2560', '#cf5c9c'],
].map((tones) => tones.map((c) => new THREE.Color(c)));
const boneTip = new THREE.Color('#f3dfc0'), acidTip = new THREE.Color('#b8f53a');
const upward = new THREE.Vector3(0, 0, 1);
/** 四种动法：往自己那个方位倒多少、往旁边偏多少、每一节多卷多少（弧度） */
const habits: Record<Habit, (sec: number, own: number) => { push: number; side: number; curl: number }> = {
  sway: (sec, own) => ({ push: 0.42 * ownSway(sec, own, 2.4), side: 0.12 * ownSway(sec, own + 0.5, 3.1), curl: 0 }),
  curl: (sec, own) => ({ push: 0.14 * ownSway(sec, own, 3.4), side: 0, curl: 0.2 + 0.24 * ownSway(sec, own + 0.5, 4.4) }),
  probe: (sec, own) => {
    const a = 6.28 * (realSec(sec) / lerp(2.2, 4.2, hash2(own, 1, 43)) + hash2(own, 2, 43)) * (hash2(own, 3, 43) > 0.5 ? 1 : -1), far = 0.26 + 0.1 * ownSway(sec, own, 3);
    return { push: far * Math.cos(a), side: far * Math.sin(a), curl: 0 };
  },
  twitch: (sec, own) => {
    const every = lerp(1.9, 4.3, hash2(own, 1, 43)), t = (((realSec(sec) / every + hash2(own, 2, 43)) % 1) + 1) % 1 * every;
    return { push: 0.05 * ownSway(sec, own, 3) + 0.5 * clamp01(t / 0.12) * Math.exp(-t / 0.28) * Math.cos(t * 9), side: 0, curl: 0.16 * Math.exp(-t / 0.5) };
  },
};

export const TendrilGrass: React.FC<TendrilGrassProps> = ({ area, ground, density, film, seed = 1, height = 1, groove = 1, acid = 0.08 }) => {
  const tendrils = useMemo(() => {
    const out: Tendril[] = [];
    for (let i = area[0]; i < area[2]; i++) for (let j = area[1]; j < area[3]; j++) {
      const h = ground(i, j);
      if (h === null) continue;
      const d = densityAt(density, i + 0.5, j + 0.5);
      // 一格最多两丛
      for (let c = 0; c < 2; c++) {
        const r = (k: number) => hash2(i * 3 + c, j, seed * 61 + k);
        if (r(1) > d * (c ? 0.5 : 0.95)) continue;
        const [cx, cy] = [i + 0.2 + 0.6 * r(2), j + 0.2 + 0.6 * r(3)];
        const tall = lerp(0.55, 1.1, r(4)) * height, tone = Math.floor(r(5) * 3);
        const many = 3 + Math.floor(r(6) * 4);
        for (let k = 0; k < many; k++) {
          const q = (n: number) => hash2(i * 3 + c, j * 7 + k, seed * 97 + n);
          const around = (k / many) * Math.PI * 2 + q(1), spread = (0.06 + 0.12 * q(2)) * (k ? 1 : 0.2);
          const joints = 4 + Math.floor(q(3) * 3);
          out.push({
            base: [cx + Math.cos(around) * spread, cy + Math.sin(around) * spread, h],
            around,
            lean: 0.1 + 0.4 * q(4),
            curl: lerp(-0.1, 0.32, q(5)),
            joints,
            long: ((0.62 + 0.3 * q(6)) * tall) / joints,
            thick: lerp(1.5, 2.6, q(7)) * px * Math.min(1.4, height),
            swing: lerp(0.6, 1.35, q(9)),
            habit: q(8) < 0.42 ? 'sway' : q(8) < 0.66 ? 'curl' : q(8) < 0.86 ? 'probe' : 'twitch',
            own: out.length + seed * 1000,
            // 一丛里大致朝一个方位，丛和丛之间不一样
            toward: r(7) * Math.PI * 2 + (q(12) - 0.5) * 1.4,
            tone,
            tip: q(10) < acid ? 'acid' : q(11) < 0.25 ? 'bone' : 'pink',
          });
        }
      }
    }
    return out;
  }, [area.join(), ground, density, seed, height, acid]);
  const turn = new THREE.Quaternion(), along = new THREE.Vector3(), p = new THREE.Vector3();
  return (
    <Swarm
      max={Math.max(1, tendrils.length * 8)}
      shadow
      write={(put) => {
        for (const t of tendrils) {
          p.set(...t.base);
          const move = habits[t.habit], [tx, ty] = [Math.cos(t.toward), Math.sin(t.toward)];
          for (let k = 0; k < t.joints; k++) {
            const f = (k + 1) / t.joints;
            // 根不动，越往上动得越多、到得越晚
            const { push, side, curl } = move(film - 0.07 * k, t.own), much = groove * t.swing * f;
            const angle = t.lean + (t.curl + groove * curl) * k;
            along.set(Math.sin(angle) * Math.cos(t.around) + much * (push * tx - side * ty), Math.sin(angle) * Math.sin(t.around) + much * (push * ty + side * tx), Math.max(0.25, Math.cos(angle))).normalize();
            const thick = t.thick * lerp(1, 0.42, k / Math.max(1, t.joints - 1));
            turn.setFromUnitVectors(upward, along);
            const last = k === t.joints - 1;
            const tones = tendrilTones[t.tone]!;
            const color = last ? (t.tip === 'bone' ? boneTip : t.tip === 'acid' ? acidTip : tones[3]!) : tones[Math.min(2, Math.floor((k / t.joints) * 3.2))]!;
            const size = last && t.tip === 'acid' ? thick * 2.1 : thick;
            put([p.x + (along.x * t.long) / 2, p.y + (along.y * t.long) / 2, p.z + (along.z * t.long) / 2], [size, size, last && t.tip === 'acid' ? size : t.long * 1.12], color, turn, last && t.tip === 'acid' ? 1.2 : 0);
            p.addScaledVector(along, t.long);
          }
        }
      }}
    />
  );
};

// ---------- 肉芽、骨刺 ----------
type SproutKind = 'bud' | 'polyp' | 'spikes';
const sproutGeometry = (kind: SproutKind, seed: number) => {
  const flesh = png(malignantFlesh);
  const v = makeVoxels();
  const skin = (x: number, y: number, z: number, k = 1) => scaleHex(texelHex(flesh, x * 3 + z + seed, y + z * 2)!, k);
  if (kind === 'bud') {
    // 肉苞：底下一圈摊开的肉，上面一个竖着裂开的苞，缝里透品红
    for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (Math.hypot(x, y) < 3 + 2 * hash2(x, y, seed)) v.set(x, y, 0, skin(x, y, 0, 0.7));
    for (let z = 0; z < 10; z++) {
      const r = z < 2 ? 2 : [3.4, 4, 4.2, 4.1, 3.6, 2.9, 2, 1.1][z - 2]!;
      for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
        if (Math.hypot(x, y) > r) continue;
        const slit = Math.min(Math.abs(x), Math.abs(y)) === 0 && z > 3 && Math.hypot(x, y) > r - 1.6;
        const ridge = (Math.round(Math.atan2(y, x) * 2.55) & 1) === 0;
        v.set(x, y, z + 1, slit ? 0xff4be0 : skin(x, y, z, ridge ? 1.15 : 0.8), slit ? 1.1 : 0);
      }
    }
  } else if (kind === 'polyp') {
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = [Math.round((hash2(k, seed, 1) - 0.5) * 7), Math.round((hash2(k, seed, 2) - 0.5) * 7)];
      const tall = 2 + Math.floor(hash2(k, seed, 3) * 6);
      for (let z = 0; z < tall; z++) v.set(cx, cy, z, scaleHex(0x7a2440, 0.8 + 0.06 * z));
      const r = 1.3 + hash2(k, seed, 4);
      for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (Math.hypot(x, y, z) <= r) v.set(cx + x, cy + y, tall + z + 1, z > 0 ? 0xf0889c : blendHex(0xc44466, 0x8a2444, hash2(x + 3, y + z * 5, k)));
    }
  } else {
    for (let x = -4; x <= 4; x++) for (let y = -3; y <= 3; y++) if (Math.hypot(x, y * 1.2) < 2.6 + 2 * hash2(x, y, seed + 5)) v.set(x, y, 0, skin(x, y, 1, 0.75));
    for (let k = 0; k < 5; k++) {
      const [cx, cy] = [Math.round((k - 2) * 1.8), Math.round((hash2(k, seed, 6) - 0.5) * 4)];
      const tall = 5 + Math.floor(hash2(k, seed, 7) * 8), tip = (k - 2) * 0.42;
      for (let z = 0; z < tall; z++) {
        const t = z / tall, shift = Math.round(tip * z * 0.45);
        const w = t < 0.4 ? 2 : 1;
        for (let x = 0; x < w; x++) for (let y = 0; y < w; y++) v.set(cx + shift + x, cy + y, z + 1, blendHex(0x9a6a52, 0xffefd6, clamp01(t * 1.3 + 0.12 * hash2(x + z, y, k))));
      }
    }
  }
  return v.geometry(px, [-px / 2, -px / 2, 0]);
};
const sproutCache = new Map<string, THREE.BufferGeometry>();
const sproutOf = (kind: SproutKind, seed: number) => {
  const key = `${kind}${seed}`;
  let g = sproutCache.get(key);
  if (!g) sproutCache.set(key, (g = sproutGeometry(kind, seed)));
  return g;
};
export type Sprout = { at: V3; kind: SproutKind; shape?: number; scale?: number; yaw?: number };
/** 摆好位置的一批肉芽。只斜、只涨，根不离地 */
export const Sprouts: React.FC<{ list: readonly Sprout[]; film: number; groove?: number }> = ({ list, film, groove = 1 }) => (
  <>
    {list.map((one, i) => {
      // 肉苞一鼓一瘪地喘，珊瑚似的那种左右晃，骨刺几乎不动
      const own = i + 7 * Math.round(one.at[0] * 16) + 3 * Math.round(one.at[1] * 16), stiff = one.kind === 'spikes' ? 0.2 : one.kind === 'bud' ? 0.55 : 1;
      const lean = [ownSway(film, own, 2.9), ownSway(film, own + 0.5, 3.6)].map((a) => a * 0.17 * groove * stiff), puff = 1 + (one.kind === 'bud' ? 0.13 : 0.05 * stiff) * ownSway(film, own + 0.25, one.kind === 'bud' ? 2.2 : 3.4);
      const s = one.scale ?? 1, a = ((one.yaw ?? hash2(i, 9) * 360) * Math.PI) / 180;
      const [c, d] = [Math.cos(a) * s * puff, Math.sin(a) * s * puff];
      const matrix = new THREE.Matrix4().set(c, -d, lean[0]! * s, one.at[0], d, c, lean[1]! * s, one.at[1], 0, 0, s * (2 - puff) * (one.kind === 'spikes' ? 1 : puff * puff), one.at[2], 0, 0, 0, 1);
      return <mesh key={i} geometry={sproutOf(one.kind, one.shape ?? i % 3)} material={plainGlowMaterial()} matrixAutoUpdate={false} matrix={matrix} castShadow receiveShadow />;
    })}
  </>
);

export type FleshGrowthProps = Omit<TendrilGrassProps, 'acid'> & {
  acid?: number;
  /** 各样各占多少，1 = 平常，0 = 不要 */
  veins?: number;
  grass?: number;
  sprouts?: number;
  ink?: number;
  /** 描边远近的倍数（见 演出/受光.ts）。站在虚焦里的给 0.3～0.4，就不描边 */
  inkReach?: number;
};
/** 一片地上的全套：脉络、触须草、肉芽。脉络算在地面里（描边号 1），草和芽是 ink 号 */
export const FleshGrowth: React.FC<FleshGrowthProps> = ({ area, ground, density, film, seed = 1, veins = 1, grass = 1, sprouts = 1, height, groove, acid, ink = 3, inkReach = 1 }) => {
  const [coat, blades] = useMemo(() => {
    const times = (k: number) => (x: number, y: number) => densityAt(density, x, y) * k;
    return [times(veins), times(grass * 0.55)];
  }, [density, veins, grass]);
  const list = useMemo(() => {
    const out: Sprout[] = [];
    for (let i = area[0]; i < area[2]; i++) for (let j = area[1]; j < area[3]; j++) {
      const h = ground(i, j);
      if (h === null || hash2(i, j, seed * 41) > densityAt(density, i + 0.5, j + 0.5) * 0.16 * sprouts) continue;
      const kind = (['bud', 'polyp', 'spikes'] as const)[Math.floor(hash2(i, j, seed * 43) * 3)]!;
      out.push({ at: [i + 0.3 + 0.4 * hash2(i, j, 3), j + 0.3 + 0.4 * hash2(i, j, 4), h], kind, shape: Math.floor(hash2(i, j, 5) * 3), scale: lerp(0.7, 1.25, hash2(i, j, 6)), yaw: Math.floor(hash2(i, j, 7) * 8) * 45 });
    }
    return out;
  }, [area.join(), ground, density, seed, sprouts]);
  return (
    <>
      {/* 脉络只高出地面一两个像素，斜着看全是小断崖，描边要收得早 */}
      {veins > 0 && (
        <Ink id={1} weight={0.6} reach={inkReach * 0.6}>
          <FleshCoat area={area} ground={ground} density={coat} film={film} seed={seed} />
        </Ink>
      )}
      <Ink id={ink} weight={0.8} reach={inkReach}>
        {grass > 0 && <TendrilGrass area={area} ground={ground} density={blades} film={film} seed={seed} {...(height === undefined ? {} : { height })} {...(groove === undefined ? {} : { groove })} {...(acid === undefined ? {} : { acid })} />}
        <Sprouts list={list} film={film} {...(groove === undefined ? {} : { groove })} />
      </Ink>
    </>
  );
};

// ---------- 雪脚印 ----------
export type Footprint = { x: number; y: number; /** 落脚的全片秒，之前不出现 */ at: number };
/** 走过的地方留下的一块块干净的雪：贴地两个像素高，边上不齐，自己带一点亮，天光再橙也还是白的。刚落脚时比别的高一点，再塌下去 */
export const SnowPrints: React.FC<{ prints: readonly Footprint[]; z: number; film: number; /** 直径（像素） */ size?: number }> = ({ prints, z, film, size = 13 }) => {
  const shapes = useMemo(
    () =>
      [0, 1, 2].map((seed) => {
        const v = makeVoxels(), edge = noise3(seed * 9 + 71);
        const r = size / 2;
        for (let x = -size; x < size; x++) for (let y = -size; y < size; y++) {
          const d = Math.hypot((x + 0.5) / r, (y + 0.5) / (r * 0.86)) + 0.34 * edge(x / 4, y / 4, seed);
          if (d > 1) continue;
          const layers = d < 0.55 ? 2 : 1;
          for (let k = 0; k < layers; k++) v.set(x, y, k, hash2(x, y, seed) > 0.8 ? 0xdff3f7 : 0xffffff, 0.4);
        }
        return v.geometry(px);
      }),
    [size],
  );
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  return (
    <>
      {prints.map((one, i) => {
        const age = film - one.at;
        if (age < 0) return null;
        return <mesh key={i} geometry={shapes[i % 3]} material={plainGlowMaterial()} position={[one.x, one.y, z]} rotation={[0, 0, ((i * 5) % 4) * (Math.PI / 2)]} scale={[1, 1, 1 + 1.4 * Math.exp(-age / 0.1)]} receiveShadow />;
      })}
    </>
  );
};
