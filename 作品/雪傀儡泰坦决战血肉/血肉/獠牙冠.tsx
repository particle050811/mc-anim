// 獠牙冠：血肉泰坦的头，就是放大到 30 米宽的本源温床（Biomancy 2 primordial_cradle），开口朝前，一圈大獠牙把眼睛围在中间。山顶、近景、特写用同一个。
// 身子用和山体一样大的 1 米血肉方块、轴对齐着堆：收腰的方体，前沿和四角往外翻。每一块的颜色从温床的原贴图上取（深红底、一道粉筋、紫黑的下摆），远看是那颗温床，近看是一块块肉。
// 只有獠牙、肉丝、几根垂条是歪的。正中间的眼睛是 巨眼.tsx。
// 本地坐标：底面中心在原点，脸朝 −y，+z 朝上；身子约 32×28×31 米，下面再长 8 米的脖子插进山顶。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, deg, easeInQuad, lerp, mulberry32, rad, smoothstep, srgbToLinear } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import { beatSquash, sway } from '../演出/摆动.ts';
import { Ink } from '../演出/画布.tsx';
import { BlockCloud, PropCloud, type BlockLook, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';
import { crackAt, eyeball, fangFlySec, flingFang, flungTint, GiantEye, lidToothCount, splitFrame, wideSplit, type EyeState } from './巨眼.tsx';
import { greyTint, type Rgb } from './料.ts';
import { lump, surfaceCells } from './体块.ts';

import cradleTex from 'asset:贴图/血肉重铸/本源温床';

/** 眼睛开口中心（冠的本地坐标）和它比 巨眼.tsx 放大几倍 */
export const crownEye: V3 = [0, -8, 15.5];
export const crownEyeScale = 1.2;
/** 前沿的平面、背面 */
const front = -14, back = 13;
const middle = crownEye[2];

// ---------- 身子的形 ----------
/** 方里带圆的距离：1 在边上 */
const squircle = (x: number, z: number, half: number, power: number) => ((Math.abs(x) / half) ** power + (Math.abs(z) / half) ** power) ** (1 / power);
/** 塌掉半边：这一点在不在要掉的那块里。切口从头顶中间斜着往下到肩 */
const beyondCut = (x: number, z: number, ruinSide: number) => x * ruinSide > 0.6 + Math.max(0, 31 - z) * 0.62 + lump(x / 3, z / 3, 0, 51) * 2.2;
const eyeCave = (x: number, y: number, z: number, grow = 0.7) => Math.hypot(x, y - crownEye[1] - eyeball.depth * crownEyeScale, z - crownEye[2]) < (eyeball.radius + grow) * crownEyeScale;

const fleshAt = (x: number, y: number, z: number) => {
  const dz = z - middle;
  const flare = smoothstep(front + 9, front, y);
  const corner = smoothstep(0.62, 1, Math.min(Math.abs(x), Math.abs(dz)) / 13);
  const bump = lump(x / 4.2, y / 4.2, z / 4.2, 7) * 1.1;
  // 侧面几道竖着、横着鼓起来的筋，不是一张平板
  const along = Math.abs(x) > Math.abs(dz) ? y : x;
  const rib = Math.max(0, Math.cos(along * 0.92 + 0.6 * lump(z / 5, along / 9, 0, 17))) ** 2 * 1.2;
  const half = 13.2 + 2.4 * flare ** 1.3 + rib * (1 - flare) + 2.6 * corner * flare + bump;
  const lip = front - 2.4 * corner - 0.9 * lump(x / 2.8, z / 2.8, 3, 9);
  // 脖子：底下收成一根圆柱插进山顶，外面鼓着一道道根
  if (z < 3) {
    const root = Math.max(0, Math.cos(Math.atan2(y, x) * 9)) * 1.6;
    if (Math.hypot(x, y) < 13.4 + (3 - z) * 0.32 + root + bump) return true;
  }
  if (z < 0 || y < lip || y > back + bump) return false;
  if (squircle(x, dz, half, 7) > 1) return false;
  // 前面的开口：越往里越小，尽头是眼球
  const open = lerp(11.6, 9.4, smoothstep(front, front + 8, y)) + lump(x / 2.5, y / 2.5, z / 2.5, 13) * 0.5;
  if (y < front + 13 && squircle(x, dz * 1.12, open, 3.2) < 1) return false;
  return !eyeCave(x, y, z);
};

// ---------- 颜色 ----------
type Skin = { tint: Rgb; pale: number };
/** 温床侧面的贴图（16×16）：深红底上一道粉白的筋，往下淌成紫黑 */
const cradleSide = (() => {
  const image = png(cradleTex);
  return (u: number, v: number): Skin => {
    const x = 17 + Math.min(13, Math.max(0, Math.floor(u * 14))), y = 2 + Math.min(15, Math.max(0, Math.floor(v * 16)));
    const o = (y * image.w + x) * 4;
    const rgb = [0, 1, 2].map((c) => srgbToLinear(image.px[o + c]! / 255)) as [number, number, number];
    return { tint: [rgb[0] * 1.5, rgb[1] * 1.35, rgb[2] * 1.4], pale: smoothstep(0.1, 0.3, rgb[1]) };
  };
})();
const palette = {
  gum: greyTint('#b8607c'),
  gumDark: greyTint('#6e1c38'),
  crimson: greyTint('#5e0c25'),
  wine: greyTint('#3c0920'),
  plum: greyTint('#260a23'),
  night: greyTint('#120410'),
  raw: greyTint('#c94a6c'),
  glow: greyTint('#ff3be6'),
} satisfies Record<string, Rgb>;

const lookOf = (x: number, y: number, z: number, seed: number): BlockLook => {
  const dz = z - middle, ring = squircle(x, dz * 1.06, 1, 4), depth = y - front;
  const shade = (c: Rgb): Rgb => {
    const k = 0.82 + 0.36 * seed;
    return [c[0] * k, c[1] * k, c[2] * k];
  };
  // 开口里面：越深越黑，衬着眼睛
  if (depth < 13 && ring < 12.2 && z > 2) return { tile: 'fibreGrey', tint: shade(depth < 2.5 ? palette.gumDark : depth < 5 ? palette.wine : palette.night) };
  // 牙龈：前沿靠里一圈是粉的，獠牙从这里长出来
  if (depth < 1.6 && ring < 13.4) return { tile: 'fibreGrey', tint: shade(lump(x / 2.2, z / 2.2, 1, 27) > 0.1 ? palette.gum : palette.gumDark) };
  if (depth < 2.4) return { tile: 'grainGrey', tint: shade(lump(x / 3, z / 3, y / 3, 29) > 0.25 ? palette.crimson : seed > 0.5 ? palette.wine : palette.plum) };
  if (z < 2) return { tile: 'grainGrey', tint: shade(lump(x / 4, y / 4, z / 9, 23) > 0.05 ? palette.wine : palette.plum) };
  const [u, v] = Math.abs(x) > Math.abs(dz) ? [(y + 15) / 30, (31 - z) / 31] : [(x + 15) / 30, dz > 0 ? (y + 15) / 60 : 0.95];
  const skin = cradleSide(u, v);
  return { tile: skin.pale > 0.4 ? 'fibreGrey' : 'grainGrey', tint: shade(skin.tint) };
};

type Piece = { at: V3; look: BlockLook; side: 1 | -1; seed: number; /** 塌右边、塌左边时会掉 */ falls: Record<1 | -1, boolean> };
const sideOf = (x: number, z: number): 1 | -1 => (x > crackAt((z - crownEye[2]) / crownEyeScale) * crownEyeScale ? 1 : -1);
const bounds = [-21, -19, -8, 20, 15, 34] as const;
const cellPieces = (solid: (x: number, y: number, z: number) => boolean, look: (x: number, y: number, z: number, seed: number) => BlockLook): Piece[] =>
  surfaceCells((i, j, k) => solid(i + 0.5, j + 0.5, k + 0.5), bounds).map(({ i, j, k }) => {
    const at: V3 = [i + 0.5, j + 0.5, k + 0.5], seed = hash2(i * 53 + j, k, 3);
    return { at, look: { ...look(...at, seed), seed }, side: sideOf(at[0], at[2]), seed, falls: { 1: beyondCut(at[0], at[2], 1), [-1]: beyondCut(at[0], at[2], -1) } as Piece['falls'] };
  });
const rawLook = (x: number, y: number, z: number, seed: number): BlockLook =>
  hash2(Math.floor(x / 2) * 7 + Math.floor(y / 3), Math.floor(z / 2), 53) > 0.88 ? { tile: 'plainGrey', tint: palette.glow, glow: 0.9 } : { tile: 'fibreGrey', tint: seed > 0.4 ? palette.raw : palette.gumDark };
let cached: { whole: Piece[]; cut: Partial<Record<1 | -1, Piece[]>>; torn?: Piece[] } | null = null;
const wholePieces = () => (cached ??= { whole: cellPieces(fleshAt, lookOf), cut: {} });
/** 切口上露出来的生肉：完整时埋在里面的那些 */
const cutPieces = (side: 1 | -1) => {
  const store = wholePieces();
  return (store.cut[side] ??= (() => {
    const shown = new Set(store.whole.map((p) => p.at.join()));
    return cellPieces((x, y, z) => fleshAt(x, y, z) && !beyondCut(x, z, side), rawLook).filter((p) => !shown.has(p.at.join()));
  })());
};
/** 劈成两半时断面上露出来的生肉，两半各一片 */
const tornPieces = () => {
  const store = wholePieces();
  return (store.torn ??= (() => {
    const shown = new Set(store.whole.map((p) => p.at.join()));
    return ([-1, 1] as const).flatMap((side) => cellPieces((x, y, z) => sideOf(x, z) === side && fleshAt(x, y, z), rawLook)).filter((p) => !shown.has(p.at.join()));
  })());
};

// ---------- 獠牙 ----------
type Fang = { root: V3; frame: THREE.Matrix4; out: THREE.Vector3; long: number; wide: number; shape: 0 | 1; seed: number };
const fangShapes = [{ width: 0.32, bend: 96 }, { width: 0.3, bend: 104 }] as const;
const fangGeometry = fangShapes.map((shape, i) => bakeBoxes(fangBoxes({ length: 1, ...shape, steps: 11, tip: 0.13, seed: i * 0.3 })));
/** 前沿一圈獠牙。lean 是牙根从正前方往外倒几度，之后往里弯；flare 是这一刻再往外张几度 */
const fangFrame = (f: Fang, flare: number) => {
  const a = rad(flare);
  // 绕「前 × 外」那根轴再往外倒
  return new THREE.Matrix4().makeTranslation(...f.root).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, -1, 0).cross(f.out).normalize(), a)).multiply(f.frame);
};
/** 牙根松了 since 秒：绕着牙根歪下去、晃两下挂住，过一会儿整颗掉下去 */
const droopFang = (m: THREE.Matrix4, since: number, seed: number) => {
  if (since <= 0) return;
  const root = new THREE.Vector3().setFromMatrixPosition(m), point = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
  const axis = new THREE.Vector3(-point.y, point.x, 0);
  // 牙正好朝上或朝下时没有「往哪边歪」，随手挑一边
  if (axis.lengthSq() < 0.02) axis.set(1, 0, 0);
  const drop = Math.max(0, since - 0.17 - 0.2 * seed), hang = rad(34 + 46 * seed) * (1 - Math.exp(-since / 0.07) * Math.cos(since * 24));
  m.setPosition(0, 0, 0).premultiply(new THREE.Matrix4().makeRotationAxis(axis.normalize(), hang + drop * (3 + 4 * seed)));
  m.setPosition(root.x + point.x * 6 * drop, root.y + point.y * 6 * drop, root.z - 60 * drop * drop - Math.min(1, since / 0.1) * 0.7);
};
const fangs: readonly Fang[] = (() => {
  const out: Fang[] = [];
  const add = (angle: number, reach: number, lean: number, long: number, wide: number, shape: 0 | 1, seed: number) => {
    const c = Math.cos(angle), s = Math.sin(angle), radial = new THREE.Vector3(c, 0, s);
    const r = reach / (Math.abs(c) ** 7 + Math.abs(s) ** 7) ** (1 / 7);
    const forward = new THREE.Vector3(0, -1, 0), l = rad(lean);
    const z = forward.clone().multiplyScalar(Math.cos(l)).addScaledVector(radial, Math.sin(l));
    // 局部 −y 是弯过去的方向：往里扣
    const y = forward.clone().multiplyScalar(-Math.sin(l)).addScaledVector(radial, Math.cos(l));
    const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z);
    out.push({ root: [c * r, front + 1.4, middle + s * r], frame, out: radial, long, wide, shape, seed });
  };
  // 围着眼睛往里扣的一圈：从前沿外边长出来，牙尖搭在眼睛边上，正面看是一圈朝里的大尖牙
  const ring = 12;
  for (let i = 0; i < ring; i++) {
    const a = ((i + 0.5) / ring) * Math.PI * 2, s = Math.sin(a), seed = hash2(i, 0, 61);
    add(a + (seed - 0.5) * 0.12, 14.1, 6 + 10 * seed, lerp(9.6, 12.4, (s + 1) / 2) + 1.6 * (seed - 0.5), 3.4 + 0.7 * seed, 0, seed);
  }
  // 头顶和两肩的几根最长：先往外翘出轮廓，再朝前勾，山的全景里靠它们认出这颗头
  for (const [turn, lean, long, wide] of [[90, 80, 13.4, 4.1], [62, 78, 14, 4.2], [118, 78, 14, 4.2], [36, 72, 12.6, 3.9], [144, 72, 12.6, 3.9], [8, 62, 10, 3.2], [172, 62, 10, 3.2]] as const) add(rad(turn), 14.6, lean, long, wide, 1, hash2(turn, 2, 61));
  return out;
})();
export const fangCount = fangs.length + lidToothCount;
/** 掉牙的先后：前沿的和眼皮上的混着来。下标接在 fangs 后面的是眼皮上的牙 */
const fallOrder = (() => {
  const keys = [...fangs.map((f) => Math.abs(f.root[0]) * 0.5 + f.seed * 10), ...Array.from({ length: lidToothCount }, (_, i) => 1 + hash2(i, 0, 64) * 14)];
  const rank: number[] = [];
  keys.map((key, i) => ({ i, key })).sort((a, b) => a.key - b.key).forEach(({ i }, k) => (rank[i] = k));
  return rank;
})();

// ---------- 肉丝 ----------
type Strand = { anchor: V3; links: number; wide: number; phase: number; drip: boolean };
/** 从开口上沿、前沿下边、侧面的筋上挂下来，逐拍甩 */
const strands: readonly Strand[] = (() => {
  const r = mulberry32(77);
  return Array.from({ length: 30 }, (_, i): Strand => {
    const spot: V3 = i < 9 ? [lerp(-13, 13, r()), front - 0.6 + r(), 1.6 + r()] : i < 15 ? [lerp(-8, 8, r()), front + 1.2, middle + 10.2] : i < 23 ? [(r() > 0.5 ? 1 : -1) * 16.6, lerp(-14, 2, r()), lerp(16, 29, r())] : [lerp(-12, 12, r()), back + 0.8, lerp(16, 28, r())];
    return { anchor: spot, links: (i >= 9 && i < 15 ? 2 : 4) + Math.floor(r() * 6), wide: 0.45 + 0.45 * r(), phase: r(), drip: r() > 0.45 };
  });
})();

export type FangCrownProps = Omit<EyeState, 'lostAt' | 'toothGone' | 'toothTint'> & {
  /** 全片秒：心跳、獠牙开合、肉丝都按拍走 */
  film: number;
  at?: V3;
  /** 脸朝哪（度）：0 = 朝 −y，90 = 朝 +x，−90 = 朝 −x */
  yaw?: number;
  /** 低头（度，正 = 往前低，俯视山脚） */
  bow?: number;
  /** 往自己左右歪（度） */
  roll?: number;
  scale?: number;
  /** 獠牙张开多少（度）：0 平常，正 = 往外张（吼、受击），负 = 往里收。给函数就一颗颗各张各的：turn 是这颗牙在圈上的方位（度，0 = 自己的 +x 那边，90 = 头顶） */
  flare?: number | ((turn: number) => number);
  /** 掉了几颗獠牙，最多 fangCount。要看着它们一颗颗飞出去就给函数：order 是第几颗掉（从 0 数），返回这颗崩飞了几秒，负的 = 还长着 */
  fangsLost?: number | ((order: number) => number);
  /** 一颗颗松掉：这颗松了几秒，负的 = 还牢着。松了先歪下去挂着晃，再掉。turn 同 flare，seed 是这颗牙固定的 0～1 */
  slack?: (turn: number, seed: number) => number;
  /** 塌掉半边头 0～1，塌自己的哪边（1 = 本地 +x） */
  ruin?: number;
  ruinSide?: 1 | -1;
};

export const FangCrown: React.FC<FangCrownProps> = ({
  film, at = [0, 0, 0], yaw = 0, bow = 0, roll = 0, scale = 1, flare = 0, fangsLost = 0, slack, ruin = 0, ruinSide = 1,
  open = 1, gaze = [0, 0], pupil = 1, glow = 1, split = 0, surge = 0, frost = 0, frostFrom = [-1, 0, 0],
}) => {
  const all = useMemo(wholePieces, []);
  const pivot = crownEye[2] - 20 * crownEyeScale;
  const halves = { [-1]: splitFrame(-1, split, pivot, crownEyeScale), 1: splitFrame(1, split, pivot, crownEyeScale) } as Record<number, THREE.Matrix4>;
  const from = new THREE.Vector3(...frostFrom).normalize();
  const frostOf = (x: number, y: number, z: number, seed: number) => {
    if (frost <= 0) return 0;
    const d = (x * from.x + y * from.y + (z - middle) * from.z) / 20;
    return clamp01((frost * 1.6 - 0.3 - (0.5 - 0.5 * d) - 0.22 * seed) * 4);
  };
  const m = new THREE.Matrix4(), rest = new THREE.Matrix4();
  const writePiece = (put: PutBlock, p: Piece, lost: number) => {
    m.multiplyMatrices(halves[p.side]!, rest.makeTranslation(...p.at));
    let size = 1;
    if (lost > 0) {
      const e = m.elements;
      e[12] = e[12]! + ruinSide * (6 + 14 * p.seed) * lost;
      e[13] = e[13]! + (p.seed - 0.6) * 12 * lost;
      e[14] = e[14]! + 9 * p.seed * lost - 34 * easeInQuad(lost);
      size = 1 - smoothstep(0.7, 1, lost);
    }
    put(m, [size, size, size], { ...p.look, frost: frostOf(...p.at, p.seed) });
  };
  const bodyBlocks = (put: PutBlock) => {
    for (const p of all.whole) {
      const lost = ruin > 0 && p.falls[ruinSide] ? clamp01((ruin - 0.55 * p.seed) / 0.45) : 0;
      if (lost < 1) writePiece(put, p, lost);
    }
    if (ruin > 0) for (const p of cutPieces(ruinSide)) writePiece(put, p, 0);
    if (split > wideSplit) for (const p of tornPieces()) writePiece(put, p, 0);
  };
  const beat = sway(film, { delay: 0.04 });
  const gone = (index: number) => clamp01(typeof fangsLost === 'number' ? fangsLost - fallOrder[index]! : fangsLost(fallOrder[index]!) / fangFlySec);
  // 过载时獠牙挡在光前面，压成剪影
  const dim = 1 - 0.9 * smoothstep(0.05, 0.5, surge);
  const fangTint: Rgb = [dim, dim * lerp(0.55, 1, dim), dim * lerp(0.9, 1, dim)];
  const fangFrames = (shape: 0 | 1) => (put: PutProp) => {
    fangs.forEach((f, i) => {
      if (f.shape !== shape) return;
      const away = gone(i), [x, y, z] = f.root;
      if (away >= 1 || (ruin > 0 && beyondCut(x, z, ruinSide))) return;
      const turn = (deg(Math.atan2(z - middle, x)) + 360) % 360, wide = typeof flare === 'number' ? flare : flare(turn);
      m.multiplyMatrices(halves[sideOf(x, z)]!, fangFrame(f, wide + beat * 2.5 * (0.5 + f.seed)));
      if (slack) droopFang(m, slack(turn, f.seed), f.seed);
      if (away > 0) flingFang(m, new THREE.Vector3(x, -9, z - middle + 6), away, f.seed);
      const thick = f.wide / fangShapes[shape].width;
      put(m.scale(new THREE.Vector3(thick, thick, f.long)), { frost: frostOf(x, y - 4, z, f.seed), seed: f.seed, tint: flungTint(fangTint, away) });
    });
  };
  const strandBlocks = (put: PutBlock) => {
    strands.forEach((s, i) => {
      if (ruin > 0 && beyondCut(s.anchor[0], s.anchor[2], ruinSide)) return;
      const spot = new THREE.Vector3(...s.anchor), half = halves[sideOf(spot.x, spot.z)]!, long = s.wide * 1.6;
      for (let j = 0; j < s.links; j++) {
        const swing = rad(sway(film, { delay: 0.05 + j * 0.045 + s.phase * 0.1 }) * (3 + j * 2.6));
        const step = new THREE.Vector3(-Math.sin(swing), 0, -Math.cos(swing)).multiplyScalar(long * 0.5);
        spot.add(step);
        const last = j === s.links - 1, w = s.wide * (last && s.drip ? 1.4 : 1 - 0.45 * (j / s.links)) * (j % 2 ? 0.84 : 1);
        rest.makeRotationY(swing).multiply(new THREE.Matrix4().makeRotationZ(s.phase * 6 + j * 0.7)).setPosition(spot);
        put(m.multiplyMatrices(half, rest), [w, w, long * 1.08], { tile: last && s.drip ? 'grainGrey' : 'fibreGrey', tint: last && s.drip ? palette.wine : j % 2 ? palette.gum : palette.gumDark, seed: hash2(i, j, 71), frost: frostOf(spot.x, spot.y, spot.z, s.phase) });
        spot.add(step);
      }
    });
  };
  const squash = 1 + beatSquash(film, 0.03);
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group rotation={[rad(bow), rad(roll), 0]} scale={[1 / Math.sqrt(squash), 1 / Math.sqrt(squash), squash]}>
        <Ink id={11} weight={0.9} reach={8} unit={1.6}>
          <BlockCloud capacity={16000} write={bodyBlocks} />
          <BlockCloud capacity={300} write={strandBlocks} />
        </Ink>
        <Ink id={12} weight={1} reach={10} unit={6}>
          <PropCloud geometry={fangGeometry[0]!} capacity={fangs.length} write={fangFrames(0)} />
          <PropCloud geometry={fangGeometry[1]!} capacity={fangs.length} write={fangFrames(1)} />
        </Ink>
        <Ink id={13} weight={0.9} reach={8} unit={3}>
          <group position={crownEye} scale={crownEyeScale}>
            <GiantEye
              {...{ open, gaze, pupil, glow, split, surge, frost, frostFrom, film }}
              lostAt={(x, z) => (ruin > 0 && beyondCut(x * crownEyeScale, z * crownEyeScale + crownEye[2], ruinSide) ? 1 : 0)}
              toothGone={(i) => gone(fangs.length + i)}
              toothTint={fangTint}
            />
          </group>
        </Ink>
      </group>
    </group>
  );
};
