// 獠牙冠：血肉泰坦的头，就是放大到 30 米宽的本源温床（Biomancy 2 primordial_cradle）。山顶、近景、特写用同一个。
// 做法：拿温床的原模型和原贴图，一个贴图像素换成一块 1.9 米的血肉方块，浅色像素（筋、边沿）鼓出来，远看还是那颗温床，近看是一块块肉堆的；
// 再补上放大后缺的东西：立体的獠牙、牙龈、眼眶、往下淌的肉筋、挂着的肉丝。正中间那颗品红的核换成 巨眼.tsx。
// 本地坐标：底面中心在原点，脸朝 −y，+z 朝上，身子 30×30×30 米，獠牙再高出十来米。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInQuad, lerp, mulberry32, rad, smoothstep, srgbToLinear } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { boneGeometry, type BedrockBone } from '@engine/model/基岩骨骼.ts';
import { png } from '@engine/model/贴图.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type BlockLook, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';
import { crackAt, flingFang, GiantEye, lidToothCount, splitFrame, type EyeState } from './巨眼.tsx';
import { greyTint, shadeTint, type Rgb } from './料.ts';

import cradleModel from 'asset:模型/血肉重铸/本源温床';
import cradleTex from 'asset:贴图/血肉重铸/本源温床';

/** 一个贴图像素放大成几米：16 像素 = 30 米 */
const px = 30 / 16;
/** 眼睛开口中心（冠的本地坐标） */
export const crownEye: V3 = [0, -15.4, 18.4];

type Piece = { frame: THREE.Matrix4; size: V3; look: BlockLook; at: THREE.Vector3; side: 1 | -1; order: number };
const piece = (at: THREE.Vector3, turn: THREE.Euler, size: V3, look: BlockLook, seed: number): Piece => ({
  frame: new THREE.Matrix4().makeRotationFromEuler(turn).setPosition(at),
  size,
  look: { ...look, seed },
  at,
  side: at.x > crackAt(at.z - crownEye[2]) ? 1 : -1,
  order: seed,
});

const inSocket = (x: number, z: number, grow = 1) => (x / (8.9 * grow)) ** 2 + ((z - crownEye[2]) / (7.4 * grow)) ** 2 < 1;

/** 温床外壳：原模型每个面每个像素一块 */
const shellPieces = () => {
  const model = cradleModel as unknown as { texW: number; texH: number; bones: BedrockBone[] };
  const image = png(cradleTex);
  const out: Piece[] = [], taken = new Set<string>();
  const wanted = new Set(['walls', 'bone2', 'bone3', 'bone4', 'bone5', 'bone6']);
  for (const bone of model.bones) {
    if (!wanted.has(bone.name)) continue;
    const g = boneGeometry(bone, model.texW, model.texH)!;
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
    // 几何以骨骼轴心为原点（x 已取负），换成场景：正面 −Z → −y
    const scene = (i: number) => new THREE.Vector3(-(pos.getX(i) - bone.pivot[0]) * px, (pos.getZ(i) + bone.pivot[2]) * px, (pos.getY(i) + bone.pivot[1]) * px);
    for (let q = 0; q < pos.count; q += 4) {
      const [a, b, d] = [scene(q), scene(q + 1), scene(q + 3)];
      const n = new THREE.Vector3(-nor.getX(q), nor.getZ(q), nor.getY(q));
      const texel = (i: number, c: 0 | 1) => (c ? uv.getY(i) * model.texH : uv.getX(i) * model.texW);
      const wide = Math.round(Math.abs(texel(q + 1, 0) - texel(q, 0))), high = Math.round(Math.abs(texel(q + 3, 1) - texel(q, 1)));
      for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
        const s = (i + 0.5) / wide, t = (j + 0.5) / high;
        const tx = Math.floor(lerp(texel(q, 0), texel(q + 1, 0), s)), ty = Math.floor(lerp(texel(q, 1), texel(q + 3, 1), t));
        const o = (ty * image.w + tx) * 4;
        if (image.px[o + 3]! < 128) continue;
        const rgb: Rgb = [srgbToLinear(image.px[o]! / 255), srgbToLinear(image.px[o + 1]! / 255), srgbToLinear(image.px[o + 2]! / 255)];
        const bright = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
        const at = a.clone().addScaledVector(b.clone().sub(a), s).addScaledVector(d.clone().sub(a), t);
        const seed = hash2(tx, ty, q);
        // 浅色的筋鼓出来，深色的凹进去
        at.addScaledVector(n, -px / 2 + 0.55 * seed + Math.min(0.9, bright * 3.2) - 0.3);
        if (n.y < -0.5 && inSocket(at.x, at.z)) continue;
        const key = [at.x, at.y, at.z].map((v) => Math.round(v / px)).join();
        if (taken.has(key)) continue;
        taken.add(key);
        const size = px * (1.02 + 0.1 * hash2(ty, tx, 5));
        out.push(piece(at, new THREE.Euler(0, 0, 0), [size, size, size], { tile: bright > 0.12 ? 'fibreGrey' : 'grainGrey', tint: [rgb[0] * 2.5, rgb[1] * 2.1, rgb[2] * 2.3] }, seed));
      }
    }
  }
  return out;
};

/** 眼眶：一股股筋从眼睛往四周放射，拱起来再扎进身子，长短粗细不一；上面压一道拧着的厚眉骨 */
const socketPieces = () => {
  const out: Piece[] = [];
  const cords = 27;
  for (let i = 0; i < cords; i++) {
    const r = (k: number) => hash2(i, k, 21);
    const a = ((i + 0.5 + 0.5 * (r(0) - 0.5)) / cords) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const links = 3 + Math.floor(r(1) * 3.4), wide = 1.45 + 0.95 * r(2), dark = i % 3 === 0;
    for (let j = 0; j < links; j++) {
      const t = j / (links - 1), seed = hash2(i, j, 22);
      const reach = 7.9 + (j + 0.3) * wide * 0.92, squeeze = s > 0 ? 0.76 : 0.88;
      const at = new THREE.Vector3(c * reach, crownEye[1] - 0.2 - (1.9 + r(3)) * Math.sin(Math.PI * (0.25 + 0.7 * t)) - 0.4 * seed, crownEye[2] + s * reach * squeeze);
      const w = wide * (1.12 - 0.35 * Math.abs(t - 0.35)) * (0.9 + 0.25 * seed);
      out.push(piece(at, new THREE.Euler((t - 0.4) * 0.9 * -s, -a + 0.22 * (seed - 0.5), 0), [wide * 1.12, w, w], dark ? { tile: 'primal', tint: shadeTint(0.55, 0.36, 0.58) } : j === 0 ? { tile: 'flesh', tint: shadeTint(1.3, 0.86, 1) } : { tile: r(4) > 0.5 ? 'fibrous' : 'smooth', tint: shadeTint(0.98 - 0.12 * j, 0.6, 0.74) }, seed));
    }
  }
  // 眉骨：中间低、两头高，往前探
  for (let i = 0; i < 11; i++) for (let layer = 0; layer < 2; layer++) {
    const x = (i - 5) * 1.95, seed = hash2(i, layer, 24), side = Math.abs(x) / 9.8;
    const at = new THREE.Vector3(x, crownEye[1] - 3.3 + 2.4 * side ** 2 + layer * 0.9 - 0.5 * seed, crownEye[2] + 5.3 + 2.6 * side + layer * 1.9);
    const size = 2.35 + 0.7 * seed - 0.5 * side;
    out.push(piece(at, new THREE.Euler(0.2 + 0.2 * seed, -Math.sign(x) * 0.26 + 0.2 * (seed - 0.5), 0), [size * 1.05, size, size * 0.95], layer ? { tile: 'primal', tint: shadeTint(0.6, 0.38, 0.6) } : { tile: 'malignant', tint: shadeTint(0.86, 0.58, 0.74) }, seed));
  }
  return out;
};

/** 顶沿的牙龈：一圈鼓包，比身子亮，托着獠牙 */
const gumPieces = () => {
  const out: Piece[] = [];
  const n = 60;
  for (let i = 0; i < n; i++) for (let layer = 0; layer < 2; layer++) {
    const seed = hash2(i, layer, 31), k = (i + 0.5 * layer) / n;
    // 沿正方形走一圈
    const u = (k * 4) % 1, edge = Math.floor(k * 4), r = 12.4 + layer * 1.3 + seed * 0.6;
    const along = (u * 2 - 1) * r;
    const [x, y] = edge === 0 ? [along, -r] : edge === 1 ? [r, along] : edge === 2 ? [-along, r] : [-r, -along];
    const size = 1.7 + 1.1 * hash2(i, layer, 32);
    const pale = hash2(i, layer, 33) > 0.45;
    out.push(piece(new THREE.Vector3(x, y, 30.2 - layer * 1.7 + seed * 1.1), new THREE.Euler(0.4 * (seed - 0.5), 0.3 * (hash2(i, layer, 34) - 0.5), seed * 3), [size, size, size * 1.1], pale ? { tile: 'flesh', tint: shadeTint(1.35, 0.95, 1.1) } : { tile: 'malignant', tint: shadeTint(1.05, 0.8, 0.95) }, seed));
  }
  return out;
};

/** 从肩上淌到山体上的肉筋：把方方的身子和山连成一块 */
const cordPieces = () => {
  const out: Piece[] = [];
  const cords = 18;
  for (let i = 0; i < cords; i++) {
    const a = ((i + 0.5) / cords) * Math.PI * 2 + (hash2(i, 0, 41) - 0.5) * 0.12;
    const box = 15.4 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const front = Math.sin(a) < -0.75 && Math.abs(Math.cos(a)) < 0.6;
    const top = front ? 9.5 : 20 + 5 * hash2(i, 1, 41), wide = 1.7 + 1.2 * hash2(i, 2, 41);
    const curve = new THREE.CatmullRomCurve3([[box - 1.2, top], [box + 0.7, top * 0.55], [box + 0.4, 2], [box + 3 + 3 * hash2(i, 3, 41), -5], [box + 6 + 5 * hash2(i, 4, 41), -14]].map(([r, z]) => new THREE.Vector3(Math.cos(a) * r!, Math.sin(a) * r!, z!)));
    const n = Math.round(curve.getLength() / (wide * 0.72));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, at = curve.getPointAt(t), dir = curve.getTangentAt(t), seed = hash2(i, j, 42);
      const w = wide * (0.8 + 0.75 * t) * (j % 3 === 0 ? 1.16 : 1);
      const frame = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir)).multiply(new THREE.Matrix4().makeRotationZ(a + seed * 0.5)).setPosition(at);
      out.push({ ...piece(at, new THREE.Euler(), [w, w, wide * 0.95], j % 3 === 0 ? { tile: 'primal', tint: shadeTint(0.62, 0.4, 0.62) } : { tile: hash2(i, 5, 41) > 0.5 ? 'fibrous' : 'smooth', tint: shadeTint(0.95, 0.55, 0.68) }, seed), frame });
    }
  }
  return out;
};

/** 塌掉半边：这一点没了几成（0 还在，1 全没了）。切口从头顶中间斜着往下到肩 */
const lostness = (x: number, z: number, seed: number, ruin: number, ruinSide: number) => {
  const over = x * ruinSide - (0.6 + Math.max(0, 31 - z) * 0.62) - (hash2(Math.floor(x / 2.4), Math.floor(z / 2.4), 51) - 0.5) * 4;
  return over > 0 ? clamp01((ruin - 0.55 * seed) / 0.45) : 0;
};
/** 切口上的生肉：贴着切口那一层，粉的、湿的，夹着发品红光的筋 */
const rawPieces = (ruinSide: number) => {
  const out: Piece[] = [], step = 1.9;
  for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) for (let k = 0; k < 17; k++) {
    const at = new THREE.Vector3((i + 0.5) * step, (j + 0.5) * step, (k + 0.5) * step);
    const eye = at.clone().sub(new THREE.Vector3(0, crownEye[1] + 5, crownEye[2]));
    if (eye.length() < 9.8 || at.z > 29) continue;
    const depth = 0.6 + Math.max(0, 31 - at.z) * 0.62 - at.x * ruinSide + (hash2(Math.floor(at.x / 2.4), Math.floor(at.z / 2.4), 51) - 0.5) * 4;
    if (depth < 0 || depth > 3.4) continue;
    const seed = hash2(i * 31 + j, k, 52), vein = hash2(i * 7 + k, j, 53) > 0.86;
    const size = step * (0.95 + 0.4 * seed);
    out.push(piece(at.addScalar((seed - 0.5) * 0.8), new THREE.Euler(seed * 0.5, seed * 0.4, 0), [size, size, size], vein ? { tile: 'plainGrey', tint: greyTint('#ff3be6'), glow: 1.6 } : { tile: seed > 0.5 ? 'fibrous' : 'flesh', tint: shadeTint(1.25, 0.8, 0.9) }, seed));
  }
  return out;
};

type Fang = { base: V3; turn: number; lean: number; long: number; wide: number; kind: 'top' | 'spike'; seed: number };
/** 头顶一圈獠牙（四面各两颗、四角各一颗最长的，中间夹小的）和腰上几根平着的刺；眼睛四周的牙长在眼皮上（巨眼.tsx） */
const fangs: readonly Fang[] = (() => {
  const out: Fang[] = [];
  const toward = (x: number, y: number) => Math.atan2(-x, y);
  const top = (x: number, y: number, long: number, wide: number, seed: number) => out.push({ base: [x, y, 29.4], turn: toward(x, y), lean: -20 + 10 * seed, long, wide, kind: 'top', seed });
  const r = 11.6;
  // 前面两颗短一点，别挡住后面；后面和四角最长
  for (const s of [-1, 1]) {
    top(s * 4.2, -r, 9.5 + s, 3.2, 0.2 + 0.3 * (s + 1));
    top(s * r, -3.6, 11.5, 3.3, 0.35);
    top(s * r, 4.4, 12.5, 3.4, 0.7);
    top(s * 4, r, 13.5 - s, 3.5, 0.5);
    top(s * 10.8, -10.8, 13 - s * 1.4, 3.9, 0.9);
    top(s * 10.8, 10.8, 14.5, 3.8, 0.1);
    top(s * 8, -r - 0.8, 5.2, 2, 0.6);
    top(s * (r + 0.8), 0.4, 5.6, 2.1, 0.8);
  }
  top(0.2, -r - 0.9, 4.6, 1.9, 0.4);
  for (const [x, y] of [[-15, -5.6], [-15, 5.6], [15, -5.6], [15, 5.6], [-10.4, -15], [10.4, -15], [-6, 15], [6, 15]] as const) {
    out.push({ base: [x, y, 19.5 + hash2(Math.round(x), Math.round(y), 62) * 2 - (y === -15 ? 9 : 0)], turn: Math.atan2(x, -y), lean: 96, long: 7, wide: 2, kind: 'spike', seed: hash2(Math.round(x), Math.round(y), 63) });
  }
  return out;
})();
export const fangCount = fangs.length + lidToothCount;
/** 掉牙的先后：头顶的和眼皮上的混着来，离裂缝近的先掉。下标接在 fangs 后面的是眼皮上的牙 */
const fallOrder = (() => {
  const keys = [...fangs.map((f) => Math.abs(f.base[0]) * 0.6 + f.seed * 9), ...Array.from({ length: lidToothCount }, (_, i) => 1 + hash2(i, 0, 64) * 12)];
  const rank: number[] = [];
  keys.map((key, i) => ({ i, key })).sort((a, b) => a.key - b.key).forEach(({ i }, k) => (rank[i] = k));
  return rank;
})();
const fangShape = { width: 0.29, bend: 74 };
const bigFang = bakeBoxes(fangBoxes({ length: 1, ...fangShape, steps: 8, tip: 0.12 }));

type Strand = { anchor: V3; links: number; wide: number; phase: number; drip: boolean };
/** 挂着的肉丝：肩沿、眼眶下沿、牙龈下面 */
const strands: readonly Strand[] = (() => {
  const r = mulberry32(77);
  const out: Strand[] = [];
  for (let i = 0; i < 34; i++) {
    const front = i < 14;
    const a = front ? lerp(-2.5, -0.64, r()) : r() * Math.PI * 2;
    const box = (front && i < 6 ? 16.6 : 15.8) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    out.push({ anchor: [Math.cos(a) * box, Math.sin(a) * box, i < 6 ? 11.2 + r() : i % 3 === 0 ? 28.4 : 21.5 + 2 * r()], links: 4 + Math.floor(r() * 7), wide: 0.55 + 0.5 * r(), phase: r(), drip: r() > 0.5 });
  }
  return out;
})();

let staticPieces: { body: Piece[]; raw: Record<number, Piece[]> } | null = null;
const pieces = () => (staticPieces ??= { body: [...shellPieces(), ...socketPieces(), ...gumPieces(), ...cordPieces()], raw: { [-1]: rawPieces(-1), 1: rawPieces(1) } });

export type FangCrownProps = Omit<EyeState, 'lostAt' | 'toothGone'> & {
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
  /** 獠牙张开多少（度）：0 平常，正 = 往外张（吼、受击），负 = 往里收 */
  flare?: number;
  /** 掉了几颗獠牙（可带小数，小数是正在飞出去的那颗），最多 fangCount */
  fangsLost?: number;
  /** 塌掉半边头 0～1，塌自己的哪边（1 = 本地 +x） */
  ruin?: number;
  ruinSide?: 1 | -1;
  /** 腰上的刺伸出来多少 0～1 */
  bristle?: number;
  /** 不要往下淌的肉筋（近景单独用时） */
  cords?: boolean;
};

export const FangCrown: React.FC<FangCrownProps> = ({
  film, at = [0, 0, 0], yaw = 0, bow = 0, roll = 0, scale = 1, flare = 0, fangsLost = 0, ruin = 0, ruinSide = 1, bristle = 0.25,
  open = 1, gaze = [0, 0], pupil = 1, glow = 1, split = 0, surge = 0, frost = 0, frostFrom = [-1, 0, 0],
}) => {
  const all = useMemo(pieces, []);
  const halves = { [-1]: splitFrame(-1, split, -1.6), 1: splitFrame(1, split, -1.6) } as Record<number, THREE.Matrix4>;
  const from = new THREE.Vector3(...frostFrom).normalize();
  const frostOf = (p: { x: number; y: number; z: number }, seed: number) => {
    if (frost <= 0) return 0;
    const d = (p.x * from.x + p.y * from.y + (p.z - 17) * from.z) / 21;
    return clamp01((frost * 1.6 - 0.3 - (0.5 - 0.5 * d) - 0.22 * seed) * 4);
  };
  const m = new THREE.Matrix4(), drop = new THREE.Vector3();
  const writePiece = (put: PutBlock, p: Piece, lost: number) => {
    m.multiplyMatrices(halves[p.side]!, p.frame);
    let size = p.size;
    if (lost > 0) {
      drop.set(ruinSide * (6 + 14 * p.order), (p.order - 0.6) * 12, 9 * p.order).multiplyScalar(lost);
      m.elements[12] = m.elements[12]! + drop.x;
      m.elements[13] = m.elements[13]! + drop.y;
      m.elements[14] = m.elements[14]! + drop.z - 34 * easeInQuad(lost);
      const s = 1 - smoothstep(0.7, 1, lost);
      size = [size[0] * s, size[1] * s, size[2] * s];
    }
    put(m, size, { ...p.look, frost: frostOf(p.at, p.order) });
  };
  const bodyBlocks = (put: PutBlock) => {
    for (const p of all.body) {
      const lost = ruin > 0 ? lostness(p.at.x, p.at.z, p.order, ruin, ruinSide) : 0;
      if (lost < 1) writePiece(put, p, lost);
    }
    if (ruin > 0) for (const p of all.raw[ruinSide]!) writePiece(put, p, 0);
  };
  const beat = sway(film, { delay: 0.04 });
  const gone = (index: number) => clamp01(fangsLost - fallOrder[index]!);
  const fangFrames = (put: PutProp) => {
    fangs.forEach((f, i) => {
      const [x, y, z] = f.base, away = gone(i);
      const long = f.long * (f.kind === 'spike' ? bristle : 1);
      if (away >= 1 || long < 0.05 || (ruin > 0 && lostness(x, z, f.seed, ruin, ruinSide) > 0)) return;
      const lean = f.kind === 'top' ? f.lean - flare - beat * 4 * (f.seed - 0.3) : f.lean;
      m.makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(f.turn)).multiply(new THREE.Matrix4().makeRotationX(rad(lean)));
      m.premultiply(halves[x > crackAt(z - crownEye[2]) ? 1 : -1]!);
      if (away > 0) flingFang(m, new THREE.Vector3(x, y - 10, 12), away, f.seed);
      const thick = f.wide / fangShape.width;
      put(m.scale(new THREE.Vector3(thick, thick, long)), { frost: frostOf({ x, y, z: z + long * 0.4 }, f.seed), seed: f.seed });
    });
  };
  const strandBlocks = (put: PutBlock) => {
    strands.forEach((s, i) => {
      if (ruin > 0 && lostness(s.anchor[0], s.anchor[2], s.phase, ruin, ruinSide) > 0) return;
      const at = new THREE.Vector3(...s.anchor), half = halves[at.x > crackAt(at.z - crownEye[2]) ? 1 : -1]!;
      const long = s.wide * 1.5;
      for (let j = 0; j < s.links; j++) {
        const swing = rad(sway(film, { delay: 0.05 + j * 0.045 + s.phase * 0.1 }) * (3 + j * 2.6));
        const frame = new THREE.Matrix4().makeRotationY(swing).multiply(new THREE.Matrix4().makeRotationZ(s.phase * 6 + j * 0.7));
        at.x -= Math.sin(swing) * long * 0.5;
        at.z -= Math.cos(swing) * long * 0.5;
        const last = j === s.links - 1, w = s.wide * (last && s.drip ? 1.35 : 1 - 0.45 * (j / s.links)) * (j % 2 ? 0.86 : 1);
        put(m.multiplyMatrices(half, frame.setPosition(at)), [w, w, long * 1.08], {
          ...(last && s.drip ? { tile: 'smooth', tint: shadeTint(0.7, 0.3, 0.35) } : { tile: j % 2 ? 'flesh' : 'fibrous', tint: shadeTint(0.95, 0.6, 0.7) }),
          seed: hash2(i, j, 71),
          frost: frostOf(at, s.phase),
        });
        at.x -= Math.sin(swing) * long * 0.5;
        at.z -= Math.cos(swing) * long * 0.5;
      }
    });
  };
  const squash = 1 + beatSquash(film, 0.03);
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group rotation={[rad(bow), rad(roll), 0]} scale={[1 / Math.sqrt(squash), 1 / Math.sqrt(squash), squash]}>
        <Ink id={11} weight={1} reach={8} unit={2.6}>
          <BlockCloud capacity={4200} write={bodyBlocks} />
          <BlockCloud capacity={420} write={strandBlocks} />
        </Ink>
        <Ink id={12} weight={1} reach={10} unit={6}>
          <PropCloud geometry={bigFang} capacity={fangs.length} write={fangFrames} />
        </Ink>
        <Ink id={13} weight={0.9} reach={8} unit={3}>
          <group position={crownEye}>
            <GiantEye open={open} gaze={gaze} pupil={pupil} glow={glow} split={split} surge={surge} frost={frost} frostFrom={frostFrom} film={film} lostAt={(x, z) => (ruin > 0 ? lostness(x, z + crownEye[2], 0, ruin, ruinSide) : 0)} toothGone={(i) => gone(fangs.length + i)} />
          </group>
        </Ink>
      </group>
    </group>
  );
};
