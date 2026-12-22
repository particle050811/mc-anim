// 血浪：几十米高、上百米宽的血肉巨浪，长得像一张要合上的嘴。背坡鼓起来，浪头往前卷，浪尖挂一排獠牙当上颚，浪脚翘一排当下颚；
// 凹进去的浪面紫黑，一道道深红、粉白的筋顺着浪往上流，里面翻着眼睛、骨头、小嘴和往外伸的触手。
// 肉块顺着浪面从脚往浪尖走（film 推着），走到头藏进地里再从头来，所以一直在翻，方块不会凭空冒出来。
// 本地坐标：浪脚中心在原点，浪往 −y 扑，宽沿 x，+z 朝上；用 yaw 转方向。progress：0 是一道鼓起的坡，0.5 竖起来，1 浪头扣下来；bite 再往下合：上颚砸到地面、下颚往前伸出来，整张嘴咬死。
// 浪上每样东西各动各的：小嘴各咬各的，眼睛按 stare 一只只转过来盯住 watch，牙按 bare 一颗颗龇出来，触手由镜头用 limbs 往上挂。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, mod, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { sway } from '../手书/摆动.ts';
import { beatsAt } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, boneRamp, fangBoxes, standFrame } from './盒子.ts';
import { GiantEye } from './巨眼.tsx';
import { greyTint, type Rgb } from './料.ts';
import { lump } from './体块.ts';
import { Tentacle, type TentaclePath } from './触手.tsx';

// 浪的剖面（前进方向、高，都以浪高为 1）：背坡脚 → 浪顶 → 浪尖 → 浪底 → 凹面 → 浪脚
const poses = [
  [[-1.5, -0.06], [-1.0, 0.2], [-0.55, 0.38], [-0.1, 0.53], [0.1, 0.55], [0.18, 0.49], [0.12, 0.41], [0.06, 0.3], [0.06, 0.18], [0.16, 0.06], [0.4, -0.06]],
  [[-1.35, -0.06], [-0.85, 0.42], [-0.42, 0.82], [-0.02, 1.0], [0.32, 0.97], [0.5, 0.8], [0.32, 0.77], [0.08, 0.6], [0.0, 0.32], [0.1, 0.09], [0.42, -0.06]],
  [[-1.2, -0.06], [-0.76, 0.46], [-0.3, 0.88], [0.18, 1.03], [0.62, 0.92], [0.92, 0.56], [0.66, 0.68], [0.32, 0.66], [0.1, 0.4], [0.12, 0.12], [0.46, -0.06]],
] as const;
/** 咬死的样子：浪尖砸到低处，浪脚往前铲出去当下巴 */
const shutPose = [[-1.05, -0.06], [-0.66, 0.42], [-0.16, 0.84], [0.38, 0.98], [0.84, 0.76], [1.02, 0.25], [0.84, 0.42], [0.52, 0.52], [0.26, 0.36], [0.34, 0.1], [1.0, -0.06]] as const;
/** 浪尖在剖面全长的哪里（按点号） */
const tipIndex = 5;

type Column = { at: Float64Array; total: number; tip: number };
const segments = 60;
/** 一列（固定的 x）这一刻的剖面折线：每点 [前进, 高, 累计长] */
const columnAt = (x: number, width: number, height: number, progress: number, bite: number, film: number, seed: number): Column => {
  const across = x / width + 0.5;
  const taper = smoothstep(-0.02, 0.2, across) * smoothstep(1.02, 0.8, across);
  const h = height * lerp(0.34, 1, taper) * (1 + 0.13 * lump(x / 17, seed, 0, 3) + 0.03 * sway(film, { delay: 0.1 * across }));
  const p = clamp01(progress * (0.86 + 0.14 * taper) + 0.13 * lump(x / 21, seed, 9, 4)) * 2, k = Math.min(1, Math.floor(p)), f = p - k;
  const push = height * (0.14 * lump(x / 24, seed, 5, 6) + 0.1 * (taper - 1));
  const pts = poses[k]!.map((a, i) => {
    const b = poses[k + 1]![i]!;
    const shut = clamp01(bite * (1.12 - 0.24 * Math.abs(lump(x / 19, seed, 2, 8)))), end = shutPose[i]!;
    return [lerp(lerp(a[0], b[0], f), end[0], shut) * h + push, lerp(lerp(a[1], b[1], f), end[1], shut) * h] as const;
  });
  const at = new Float64Array((segments + 1) * 3), n = pts.length - 1;
  let total = 0, tip = 0;
  for (let i = 0; i <= segments; i++) {
    const s = (i / segments) * n, j = Math.min(n - 1, Math.floor(s)), t = s - j;
    const q = [pts[Math.max(0, j - 1)]!, pts[j]!, pts[j + 1]!, pts[Math.min(n, j + 2)]!];
    const spline = (c: 0 | 1) => 0.5 * (2 * q[1]![c] + (q[2]![c] - q[0]![c]) * t + (2 * q[0]![c] - 5 * q[1]![c] + 4 * q[2]![c] - q[3]![c]) * t * t + (3 * q[1]![c] - q[0]![c] - 3 * q[2]![c] + q[3]![c]) * t ** 3);
    at[i * 3] = spline(0);
    at[i * 3 + 1] = spline(1);
    if (i) total += Math.hypot(at[i * 3]! - at[i * 3 - 3]!, at[i * 3 + 1]! - at[i * 3 - 2]!);
    at[i * 3 + 2] = total;
    if (i === Math.round((tipIndex / n) * segments)) tip = total;
  }
  return { at, total, tip: tip / total };
};
/** 剖面上走到 v（0～1）处：位置、往前走的切线、朝外的法线 */
const along = ({ at, total }: Column, v: number) => {
  const want = clamp01(v) * total;
  let i = 1;
  while (i < segments && at[i * 3 + 2]! < want) i++;
  const [d0, z0, s0, d1, z1, s1] = at.subarray(i * 3 - 3, i * 3 + 3) as unknown as [number, number, number, number, number, number];
  const f = s1 > s0 ? (want - s0) / (s1 - s0) : 0, l = Math.hypot(d1 - d0, z1 - z0) || 1, td = (d1 - d0) / l, tz = (z1 - z0) / l;
  return { d: lerp(d0, d1, f), z: lerp(z0, z1, f), td, tz, nd: -tz, nz: td };
};

const tones = {
  night: greyTint('#0f030d'), plum: greyTint('#260a22'), deep: greyTint('#3a0b22'), wine: greyTint('#560e28'), crimson: greyTint('#8a1530'),
  blood: greyTint('#b3203c'), gum: greyTint('#c06a84'), pale: greyTint('#e7b3bd'), bone: greyTint('#efe0c6'),
} satisfies Record<string, Rgb>;

const jawFang = bakeBoxes(fangBoxes({ length: 1, width: 0.3, bend: 52, steps: 9, tip: 0.12 }));
const bone = bakeBoxes([
  ...fangBoxes({ length: 1, width: 0.11, bend: 40, steps: 8, tip: 0.6, ramp: boneRamp, gleam: 0.1 }),
  { frame: new THREE.Matrix4().makeTranslation(0.05, 0, 0.02), size: [0.13, 0.15, 0.14], tile: 'boneGrey', tint: tones.bone, tileM: 0.2 },
  { frame: new THREE.Matrix4().makeTranslation(-0.05, 0, 0.0), size: [0.12, 0.14, 0.12], tile: 'boneGrey', tint: tones.bone, tileM: 0.2 },
]);
export type FleshWaveProps = {
  film: number;
  at?: V3;
  /** 浪往哪扑（度）：0 = 往 −y，−90 = 往 −x（画面左边） */
  yaw?: number;
  width?: number;
  height?: number;
  progress: number;
  /** 咬合 0～1：上颚砸下来、下颚往前伸 */
  bite?: number;
  /** 牙有多密：1 是平常，凑近了看给 1.5 */
  crowd?: number;
  /** 第几颗牙龇出来多少 0～1：t 是这颗牙自己的随机数，先后照它错开。默认全龇着 */
  bare?: (t: number) => number;
  /** 眼睛盯着谁（浪的本地坐标），第 i 只转过来多少 0～1；没转过来时各看各的 */
  watch?: V3;
  stare?: (index: number) => number;
  /** 往浪上挂东西（触手）：on 给出浪面上的点，x 是沿浪宽的位置，face 0 是浪尖、1 是浪脚，lift 往外抬几米 */
  limbs?: (on: (x: number, face: number, lift?: number) => V3) => React.ReactNode;
  /** 一块肉多大（米） */
  cell?: number;
  /** 肉往上流多快（米/秒） */
  flow?: number;
  seed?: number;
  /** 伸出来的触手几根 */
  arms?: number;
};

const allBare = () => 1, noStare = () => 0;
/** 小嘴一口一口地咬：慢慢张开，猛地合上，张着的角度（度）。每张嘴快慢、先后都不一样 */
const chew = (film: number, i: number) => {
  const f = mod(beatsAt(film) * [1, 0.5, 1, 0.75, 1][i % 5]! + i * 0.37, 1);
  return f < 0.72 ? lerp(-26, 34, smoothstep(0.08, 0.6, f)) : lerp(34, -26, clamp01((f - 0.72) / 0.12) ** 2);
};
export const FleshWave: React.FC<FleshWaveProps> = ({ film, at = [0, 0, 0], yaw = 0, width = 120, height = 46, progress, bite = 0, crowd = 1, bare = allBare, watch, stare = noStare, limbs, cell = 2, flow = 9, seed = 0, arms = 6 }) => {
  const cols = Math.ceil(width / cell), rows = Math.ceil((height * 3.5) / cell);
  const columns = Array.from({ length: cols }, (_, i) => columnAt((i + 0.5 - cols / 2) * cell, width, height, progress, bite, film, seed));
  const columnNear = (x: number) => columns[Math.min(cols - 1, Math.max(0, Math.round(x / cell + cols / 2 - 0.5)))]!;
  const m = new THREE.Matrix4();
  /** 剖面点的架子：局部 −x 沿浪宽、−y 朝外、+z 顺着浪走（凹面上就是朝下）；lift 往外抬 */
  const frameAt = (x: number, v: number, lift: number, out: THREE.Matrix4) => {
    const s = along(columnNear(x), v);
    out.makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, s.nd, -s.nz), new THREE.Vector3(0, -s.td, s.tz));
    return out.setPosition(x, -(s.d + s.nd * lift), s.z + s.nz * lift);
  };
  const travel = (film * flow) / cell;
  const flesh = (put: PutBlock) => {
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5 - cols / 2) * cell, column = columns[i]!, stream = lump(i / 2.3, 0, 0, 40 + seed), shift = hash2(i, 1, 7 + seed);
      for (let j = 0; j < rows; j++) {
        // 从浪脚（v = 1）往浪尖走，背坡那边慢慢沉回地里
        const v = 1 - (j + mod(travel + shift, 1)) / rows;
        const h = hash2(i, mod(j - Math.floor(travel + shift), 4096), 11 + seed), face = v > column.tip;
        const knot = lump(i / 2.1, (j - travel) / 2.6, 0, 60 + seed);
        const lift = cell * (0.55 * knot + 0.5 * (h - 0.5) + 0.7 * Math.max(0, stream - 0.1));
        frameAt(x, v, lift, m);
        const step = (column.total / rows) * 1.3, wide = cell * (1.12 + 0.22 * h), far = Math.abs(v - column.tip) * column.total;
        const tint = far < cell * 1.6 ? (h > 0.42 ? tones.gum : tones.pale)
          : far < cell * 3.4 ? (h > 0.5 ? tones.blood : tones.crimson)
          : face ? (stream > 0.42 ? (h > 0.6 ? tones.gum : tones.blood) : stream > 0.12 ? (h > 0.4 ? tones.crimson : tones.wine) : stream < -0.35 ? tones.night : h > 0.62 ? tones.deep : tones.plum)
          : stream > 0.35 ? (h > 0.6 ? tones.blood : tones.crimson) : h > 0.55 ? tones.wine : tones.deep;
        put(m, [wide, cell * 1.5, step], { tile: stream > 0.42 || far < cell * 1.6 ? 'fibreGrey' : 'grainGrey', tint, seed: h, tileM: cell });
      }
    }
  };
  // 里子：一层紧贴着的暗肉，方块缝里透出来的是它，不是天。浪尖太薄，里子会从另一面戳出来，那一段不铺
  const lining = (put: PutBlock) => {
    for (let i = 0; i < cols; i += 2) for (let j = 0; j < 46; j++) {
      const x = (i + 1 - cols / 2) * cell, v = (j + 0.5) / 46;
      if (Math.abs(v - columns[i]!.tip) * columns[i]!.total < cell * 5) continue;
      frameAt(x, v, -cell * 1.5, m);
      put(m, [cell * 2.6, cell, (columns[i]!.total / 46) * 1.3], { tile: 'grainGrey', tint: tones.plum, seed: hash2(i, j, 13), tileM: cell });
    }
  };
  const fixed = useMemo(() => {
    const spread = (count: number, salt: number, v0: number, v1: number) =>
      Array.from({ length: count }, (_, i) => ({ x: ((i + 0.5 + 0.7 * (hash2(i, salt, seed) - 0.5)) / count - 0.5) * width * 0.9, v: lerp(v0, v1, hash2(i, salt + 1, seed)), h: hash2(i, salt + 2, seed), g: hash2(i, salt + 3, seed), i }));
    return { eyes: spread(9, 100, 0.1, 0.7), bones: spread(22, 110, 0, 1), arms: spread(arms, 120, 0.1, 0.62), mouths: spread(5, 130, 0.2, 0.62) };
  }, [width, seed, arms]);
  /** face 0～1 → 剖面上浪面那一段的 v */
  const onFace = (x: number, face: number) => {
    const { tip } = columnNear(x);
    return lerp(tip, 1, face);
  };
  const local = new THREE.Matrix4();
  const root = new THREE.Vector3(), dir = new THREE.Vector3(), inward = new THREE.Vector3(0, 1, 0);
  const jaws = (put: PutProp) => {
    // 上颚：浪尖一排往下扣；下颚：浪脚一排往上翘
    for (const [gap, row] of [[4.2, 0], [5.4, 1], [3.7, 2]] as const) {
      const count = Math.floor((width * 0.94 * crowd) / gap);
      for (let i = 0; i < count; i++) {
        const h = hash2(i, row, 140 + seed), g = hash2(i, row, 141 + seed), x = ((i + 0.5 + 0.5 * (h - 0.5)) / count - 0.5) * width * 0.94, column = columnNear(x);
        const grow = column.at[segments * 3 + 2]! / (height * 3.2);
        const long = (row === 0 ? 7 + 7.5 * g * g : row === 1 ? 4 + 3.4 * g : 2.6 + 9 * g * g) * clamp01(grow) * (height / 46) * lerp(0.3, 1, bare(row === 2 ? g : h)), wide = (long * (0.92 + 0.3 * h)) / crowd ** 0.5;
        const s = along(column, row === 0 ? column.tip : row === 1 ? column.tip + 0.05 : 0.93 + 0.035 * h);
        root.set(x, -(s.d + s.nd * cell * 0.3), s.z + s.nz * cell * 0.3);
        // 上颚往下扣、牙尖往浪面里勾；下颚往外撇着长，歪歪扭扭，不排成一排蜡烛
        if (row < 2) dir.set((h - 0.5) * 0.7, -0.34 + 0.3 * g, -1);
        else dir.set((h - 0.5) * 1.1, -0.75 + 0.7 * hash2(i, 9, seed), 1);
        put(standFrame(root, dir, inward, m).scale(new THREE.Vector3(wide, wide, long)), { seed: h });
      }
    }
    // 浪面上的小嘴：一圈牙朝里
    for (const mouth of fixed.mouths) {
      const v = onFace(mouth.x, mouth.v), size = 2.6 + 2.4 * mouth.h, gape = chew(film, mouth.i);
      for (let q = 0; q < 9; q++) {
        const a = (q / 9) * Math.PI * 2;
        frameAt(mouth.x + Math.cos(a) * size, v + (Math.sin(a) * size) / columnNear(mouth.x).total, cell * 1.1, m);
        local.makeRotationY(a + Math.PI / 2).multiply(new THREE.Matrix4().makeRotationX(rad(48 - gape))).multiply(new THREE.Matrix4().makeRotationZ(Math.PI));
        const long = size * (0.75 + 0.3 * hash2(q, mouth.i, 5));
        put(m.multiply(local).scale(new THREE.Vector3(long, long, long)), { seed: a / 7 });
      }
    }
  };
  const maws = (put: PutBlock) => {
    for (const mouth of fixed.mouths) {
      const size = 2.6 + 2.4 * mouth.h;
      frameAt(mouth.x, onFace(mouth.x, mouth.v), cell * 0.7, m);
      put(m, [size * 1.7, cell * 1.6, size * 1.7], { tile: 'plainGrey', tint: tones.night });
      for (let q = 0; q < 12; q++) {
        const a = ((q + 0.5) / 12) * Math.PI * 2;
        frameAt(mouth.x + Math.cos(a) * size * 1.12, onFace(mouth.x, mouth.v) + (Math.sin(a) * size * 1.12) / columnNear(mouth.x).total, cell * 1.0, m);
        put(m.multiply(local.makeRotationY(a)), [size * 0.5, cell * 1.4, size * 0.62], { tile: 'fibreGrey', tint: q % 3 ? tones.gum : tones.crimson, seed: q / 12, tileM: cell });
      }
    }
    // 浪尖甩出去的碎肉
    for (let i = 0; i < 70; i++) {
      const [h, g, k] = [hash2(i, 1, 150 + seed), hash2(i, 2, 150 + seed), hash2(i, 3, 150 + seed)], t = mod(film * (0.5 + 0.3 * g) + h, 1), x = (k - 0.5) * width * 0.9;
      const s = along(columnNear(x), columnNear(x).tip), big = cell * (0.25 + 0.55 * g) * (1 - smoothstep(0.7, 1, t));
      m.makeRotationFromEuler(new THREE.Euler(t * 7 * h, t * 6 * g, h * 6)).setPosition(x + (h - 0.5) * 12 * t, -(s.d + (6 + 16 * g) * t), s.z + (5 + 12 * k) * t - 26 * t * t);
      put(m, [big, big, big], { tile: 'grainGrey', tint: i % 5 === 0 ? tones.bone : i % 3 === 0 ? tones.gum : tones.blood, seed: h });
    }
  };
  /** 浪面上的眼睛：和山顶那只同一种，大小不一，都低头盯着浪脚前面，隔几拍眨一下 */
  const eyeAt = (e: (typeof fixed.eyes)[number]) => {
    const size = lerp(0.24, 0.62, e.h * e.h), v = onFace(e.x, e.v) + 0.01 * Math.sin(film * 1.7 + e.g * 6);
    frameAt(e.x, v, cell * 0.5, m);
    // 局部 +z 在凹面上朝下，翻过来让上眼皮在上
    const frame = m.clone().multiply(local.makeRotationY(Math.PI + (e.g - 0.5) * 0.6)).scale(new THREE.Vector3(size, size, size));
    const blink = Math.abs(mod(beatsAt(film) * 0.5 + e.g * 4, 4) - 2), k = stare(e.i);
    // 没盯上时各看各的，隔一阵换个方向；盯上了就准准地对着 watch
    const drift = Math.floor(film * 1.3 + e.g * 7), idle: [number, number] = [lerp(-34, 34, hash2(e.i, drift, 160)), lerp(-26, 18, hash2(e.i, drift, 161))];
    const to = watch ? new THREE.Vector3(...watch).applyMatrix4(frame.clone().invert()) : new THREE.Vector3(e.x * 0.5, -40, -18);
    const aim: [number, number] = [clamp(deg(Math.atan2(to.x, -to.y)), -46, 46), clamp(deg(Math.atan2(to.z, Math.hypot(to.x, to.y))), -36, 36)];
    return { frame, open: lerp(lerp(0.05, 0.62 + 0.2 * e.g, smoothstep(0.02, 0.16, blink)), 1.12, k), gaze: [lerp(idle[0], aim[0], k), lerp(idle[1], aim[1], k)] as const, pupil: lerp(1.1 + 0.4 * e.g, 0.4, k) };
  };
  const bones = (put: PutProp) => {
    for (const b of fixed.bones) {
      const v = 1 - mod((film * flow) / (height * 3.4) + b.h, 1);
      frameAt(b.x, v, cell * 0.5, m);
      const long = 7 + 9 * b.g;
      local.makeRotationZ((b.g - 0.5) * 2.6).multiply(new THREE.Matrix4().makeRotationX(rad(28 + 50 * b.h)));
      put(m.multiply(local).scale(new THREE.Vector3(long, long, long)), { seed: b.h });
    }
  };
  const armPath = (a: { x: number; v: number; h: number; g: number; i: number }): TentaclePath => {
    const base = new THREE.Vector3().setFromMatrixPosition(frameAt(a.x, onFace(a.x, a.v), -cell, m));
    const swing = sway(film, { delay: 0.08 * a.i, flip: a.i % 2 === 1 }), long = height * (0.46 + 0.3 * a.h) * smoothstep(0.1, 0.6, progress);
    const points = Array.from({ length: 6 }, (_, k): V3 => {
      const u = k / 5;
      return [base.x + long * (0.16 * swing * u ** 1.4 + 0.1 * Math.sin(u * 5 + a.g * 6) * u - (a.x / width) * 0.3 * u), base.y - long * u * (0.95 - 0.25 * u), base.z + long * (0.34 * Math.sin(u * 2.6) - 0.42 * u * u * a.g)];
    });
    return { points, links: Math.round((height * (0.46 + 0.3 * a.h)) / (cell * 0.56)) };
  };
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]}>
      <Ink id={16} weight={1} reach={6} unit={cell * 1.2}>
        <BlockCloud capacity={cols * rows} write={flesh} />
        <BlockCloud capacity={Math.ceil(cols / 2) * 46} write={lining} />
        <BlockCloud capacity={5 * 13 + 70} write={maws} />
      </Ink>
      <Ink id={17} weight={1} reach={8} unit={cell * 2}>
        <PropCloud geometry={jawFang} capacity={Math.ceil(width * 0.72 * crowd) + 60} write={jaws} />
        <PropCloud geometry={bone} capacity={22} write={bones} />
      </Ink>
      {fixed.eyes.map((e) => {
        const { frame, ...look } = eyeAt(e);
        return (
          <group key={e.i} matrixAutoUpdate={false} matrix={frame}>
            <GiantEye film={film + e.g * 3} glow={0.8} {...look} />
          </group>
        );
      })}
      {limbs?.((x, face, lift = 0) => {
        const spot = new THREE.Vector3().setFromMatrixPosition(frameAt(x, onFace(x, face), lift, m));
        return [spot.x, spot.y, spot.z];
      })}
      {progress > 0.12 && fixed.arms.map((a) => <Tentacle key={a.i} film={film} ink={18 + (a.i % 2)} seed={a.i + 40} radius={[2 + 1.1 * a.h, 0.55]} cell={cell * 0.6} path={armPath(a)} belly={[0, 0, -1]} />)}
    </group>
  );
};
