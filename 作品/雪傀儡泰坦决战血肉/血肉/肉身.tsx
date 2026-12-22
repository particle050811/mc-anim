// 肉身：血肉泰坦的身子，和獠牙冠、触手一个画法。一束束肌肉从山脚的根拧着收到脖子（走向在 地点/肌理.ts），挨着的两束各描各的边；胸口一副肋骨罩着跳动的心，
// 肩上、脖子上长着骨刺，和头上那圈獠牙连成一气；孔洞、小嘴、小眼睛散在身上。山本身还是游戏里长出来的那座，肌束照它的外形贴着长，根和根之间露出原来的肉。
// 身子在全片只有这一份，朝向固定（胸口朝 S09 和决战的镜头），换镜头不变样。跟着拍子的整体摆动在着色器里（布光的 heave），这里管身上各处自己的动作：
// 每拍一股劲从根往上蹿，肌束依次鼓起；脉络的光跟着往上跑；心一跳一跳；肋骨一张一合；小嘴各嚼各的，眼睛各看各的。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, mod, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { mountainOn, type StageName } from '../地点/巨山.ts';
import { bellyAt, bodyTall, chest, clearOf, crestAt, eyes, flow, maws, roundOff, skinBase, strandAt, strandCount, strandFill, strandSpan, vents } from '../地点/肌理.ts';
import { stages } from '../地点/舞台表.ts';
import { Ink } from '../手书/画布.tsx';
import { beatPulse, beatsAt } from '../手书/节拍.ts';
import { stageDir } from '../手书/舞台.ts';
import { BlockCloud, PropCloud, type BlockLook, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, boneRamp, fangBoxes, rampTint, standFrame } from './盒子.ts';
import { GiantEye } from './巨眼.tsx';
import { greyTint, mixRgb, type Rgb } from './料.ts';
import { lump } from './体块.ts';
import { SporeVents, type Vent } from './喷孢.tsx';

const tones = {
  night: greyTint('#1b0614'), plum: greyTint('#390d2b'), deep: greyTint('#4d102b'), wine: greyTint('#66132f'), crimson: greyTint('#921936'), blood: greyTint('#b8253f'),
  gum: greyTint('#c56a84'), pale: greyTint('#e9b6bf'), hot: greyTint('#ff3fc8'), core: greyTint('#ff8ae2'), vein: greyTint('#7c0f56'),
} satisfies Record<string, Rgb>;

// ---------- 山面上的架子 ----------
const spotAt = (turn: number, height: number, out = 0) => {
  const r = skinBase(turn, height) + out, a = rad(turn);
  return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, height);
};
const normalAt = (turn: number, height: number) => spotAt(turn + 1.6, height).sub(spotAt(turn - 1.6, height)).cross(spotAt(turn, height + 1.6).sub(spotAt(turn, height - 1.6))).normalize();
/** 等值线 v 在这个高度上的方位 */
const turnOf = (v: number, height: number) => {
  const guess = deg((v - 0.3 * height) / 34);
  let lo = guess - 27, hi = guess + 27;
  for (let i = 0; i < 13; i++) {
    const mid = (lo + hi) / 2;
    if (flow(mid, height) < v) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
/** 实例的架子：横、朝外、顺着长的方向；tilt 是绕长轴往一边歪几度 */
const basisOf = (outward: THREE.Vector3, along: THREE.Vector3, tilt = 0) => {
  const z = along.clone().normalize(), n = outward.clone().addScaledVector(z, -outward.dot(z)).normalize(), x = new THREE.Vector3().crossVectors(n, z);
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(c).addScaledVector(n, s), n.clone().multiplyScalar(c).addScaledVector(x, -s), z);
};

/** 身上的一块：架子、大小、模样固定，每帧只沿 out 往外挪 */
type Piece = { frame: THREE.Matrix4; out: THREE.Vector3; size: V3; look: BlockLook; height: number; /** 这一拍的劲早到晚到（拍） */ late: number; /** 劲到时鼓起几米 */ swell: number };
const placed = (frame: THREE.Matrix4, at: THREE.Vector3) => frame.setPosition(at);

// ---------- 肌束 ----------
const rowLong = 2.7;
const toneOf = (level: number): Rgb => (level < 0.3 ? tones.night : level < 0.85 ? tones.plum : level < 1.35 ? tones.deep : level < 2 ? tones.wine : level < 2.75 ? tones.crimson : level < 3.35 ? tones.blood : tones.gum);
const buildStrands = () => {
  const parity: Piece[][] = [[], []];
  for (let i = 0; i < strandCount; i++) {
    const { from, to } = strandSpan(i), middle = (from + to) / 2, half = (to - from) / 2, dark = hash2(i, 8, 91) < 0.36, late = 0.16 * hash2(i, 9, 91);
    let height = -5, row = 0;
    while (height < bodyTall + 3) {
      const turn = turnOf(middle, height), climb = spotAt(turnOf(middle, height + 0.6), height + 0.6).distanceTo(spotAt(turn, height)) / 0.6, step = rowLong / Math.max(climb, 1);
      const fill = strandFill(height), wide = (2 * half * fill * skinBase(turn, height)) / 34, n = clamp(Math.round(wide / 1.95), 2, 8);
      for (let c = 0; c < n; c++) {
        const s = ((c + 0.5) / n) * 2 - 1, h = height + (c % 2 ? step / 2 : 0), v = middle + s * half * fill, t = turnOf(v, h);
        if (clearOf(t, h) < 1.02) continue;
        const seed = hash2(i * 41 + c, row, 92), belly = bellyAt(i, h), sinew = smoothstep(0.17, 0.05, belly) * smoothstep(122, 110, h);
        const at = spotAt(t, h), along = spotAt(turnOf(v, h + 0.8), h + 0.8).sub(spotAt(turnOf(v, h - 0.8), h - 0.8)), out = normalAt(t, h);
        const lift = crestAt(i, t, h) * roundOff(s) - 1.1 + 0.55 * (seed - 0.5);
        const level = 3.3 * (1 - Math.abs(s)) ** 0.8 + 1.15 * (seed - 0.5) + 0.7 * (hash2(i, c, 93) - 0.5) + 0.7 * (belly - 0.5) - (dark ? 0.95 : 0) - 0.9 * smoothstep(120, 156, h);
        const look: BlockLook = sinew > 0.5 && Math.abs(s) < 0.86 ? { tile: 'fibreGrey', tint: seed > 0.45 ? tones.pale : tones.gum, seed } : { tile: level > 2.75 ? 'fibreGrey' : 'grainGrey', tint: toneOf(level), seed };
        parity[i % 2]!.push({ frame: placed(basisOf(out, along, rad(50) * s), at.addScaledVector(out, lift)), out, size: [(wide / n) * 1.17, 2.7, rowLong * 1.2], look: { ...look, tileM: 1.6 }, height: h, late, swell: 0.95 * roundOff(s) });
      }
      height += step;
      row++;
    }
  }
  return parity as [Piece[], Piece[]];
};

/** 里子：肌束底下垫一层暗肉，沟才是黑的，不是地形的麻点。山脚不垫，根和根之间露出真长出来的肉 */
const buildLining = () => {
  const out: Piece[] = [], cell = 3.3;
  for (let height = 25, k = 0; height < bodyTall - 1; height += cell, k++) {
    const n = Math.ceil((Math.PI * 2 * skinBase(0, height) * 1.25) / cell);
    for (let i = 0; i < n; i++) {
      const turn = ((i + (k % 2 ? 0.5 : 0)) / n) * 360, seed = hash2(i, k, 90), normal = normalAt(turn, height), wide = ((Math.PI * 2 * skinBase(turn, height)) / n) * 1.2;
      out.push({ frame: placed(basisOf(normal, new THREE.Vector3(0, 0, 1)), spotAt(turn, height, 0.1)), out: normal, size: [wide, 1.7, cell * 1.35], look: { tile: 'grainGrey', tint: seed > 0.6 ? tones.plum : tones.night, seed, tileM: 1.6 }, height, late: 0, swell: 0 });
    }
  }
  return out;
};

// ---------- 脉络：几条沟里透出来的光 ----------
const buildVeins = () => {
  const out: Piece[] = [];
  for (let i = 0; i < strandCount; i++) {
    if (hash2(i, 12, 91) > 0.3) continue;
    const { from } = strandSpan(i), low = 6 + 30 * hash2(i, 13, 91);
    for (let height = low, row = 0; height < 152; row++) {
      const turn = turnOf(from, height), at = spotAt(turn, height), ahead = spotAt(turnOf(from, height + 1.2), height + 1.2).sub(at), normal = normalAt(turn, height), long = 2.4;
      // 脖子离镜头近，粗的、连着的看着像灯管：越往上越细，断断续续
      const seed = hash2(i, row, 94), thin = lerp(1, 0.52, smoothstep(96, 128, height));
      if (clearOf(turn, height) > 1.06 && seed > 0.5 * smoothstep(104, 130, height)) {
        out.push({ frame: placed(basisOf(normal, ahead), at.addScaledVector(normal, 0.5 + 0.5 * seed)), out: normal, size: [(0.85 + 0.5 * seed) * thin, 1.3, long * lerp(0.8, 1.15, thin)], look: { tile: 'plainGrey', tint: tones.hot, glow: thin, seed }, height, late: 0.12 * hash2(i, 14, 91), swell: 0.4 });
      }
      height += long / Math.max(ahead.length() / 1.2, 1);
    }
  }
  return out;
};

// ---------- 胸口 ----------
/** 胸口摊平的坐标（横几米、竖几米）→ 方位、高 */
const onChest = (across: number, rise: number) => ({ turn: chest.turn + deg(across / skinBase(chest.turn, chest.height + rise)), height: chest.height + rise });
/** 心：竖着一道裂口，烧白的；血管从裂口往两边爬；别处是一瓣瓣鼓起来的暗肉。ember 是离光有多远（米），跳的时候光往外漫 */
type Lobe = Piece & { ember: number };
const buildHeart = () => {
  const out: Lobe[] = [], cell = 1.2, [wide, tall] = [chest.wide * 1.12, chest.tall * 1.03];
  const slit = (rise: number) => 0.9 * Math.sin(rise / 4.4) + 0.5 * Math.sin(rise / 1.9);
  const high = (across: number, rise: number) => {
    const r = Math.hypot(across / wide, rise / tall), gap = Math.abs(across - slit(rise));
    return 0.2 + 4.4 * Math.sqrt(Math.max(0, 1 - r * r)) * (1 - 0.55 * Math.exp(-((gap / 1.5) ** 2))) + 1.1 * lump(across / 3.4, rise / 4.6, 0, 33) * (1 - r);
  };
  for (let k = -Math.ceil(tall / cell); k <= tall / cell; k++) for (let i = -Math.ceil(wide / cell); i <= wide / cell; i++) {
    const across = (i + (k % 2 ? 0.5 : 0)) * cell, rise = k * cell, r = Math.hypot(across / wide, rise / tall);
    if (r > 1) continue;
    const { turn, height } = onChest(across, rise), normal = normalAt(turn, height), seed = hash2(i, k, 95), lift = high(across, rise), gap = Math.abs(across - slit(rise)), side = across > slit(rise) ? 1 : -1;
    // 血管隔七米一根，左右错开，越往外越往上翘、越细
    const branch = mod(rise - 0.055 * across * across + (side > 0 ? 3.4 : 0) + 0.7 * Math.sin(across * 1.3 + k * 0.01), 7) - 3.5;
    const ember = Math.min(Math.max(0, gap - 0.75 * (1 - r * r)), 0.9 + Math.max(0, Math.abs(branch) - 0.5) * 1.6 + gap * 0.12);
    // 鼓包上坡、下坡的面朝向不一样，三档明暗才显出体积
    const [dx, dz] = [high(across + 0.7, rise) - high(across - 0.7, rise), high(across, rise + 0.7) - high(across, rise - 0.7)], aside = new THREE.Vector3(0, 0, 1).cross(normal).normalize();
    const facing = normal.clone().addScaledVector(aside, -dx / 1.4).addScaledVector(new THREE.Vector3(0, 0, 1), -dz / 1.4).normalize();
    const tint = r > 0.9 ? tones.night : seed > 0.72 ? tones.crimson : seed > 0.36 ? tones.wine : tones.deep;
    out.push({ frame: placed(basisOf(facing, new THREE.Vector3(0, 0, 1)), spotAt(turn, height).addScaledVector(normal, lift)), out: normal, size: [cell * 1.12, 2, cell * 1.12], look: { tile: 'fibreGrey', tint, seed, tileM: 1.2 }, height, late: 0, swell: 1.7 * Math.sqrt(1 - r * r), ember });
  }
  return out;
};
type Bone = { frame: THREE.Matrix4; out: THREE.Vector3; aside: THREE.Vector3; size: V3; tint: Rgb; /** 0 在根上、1 在尖上 */ u: number; order: number; seed: number };
const ribsPerSide = 6;
/** 肋骨：从两胁的肉里钻出来，斜着往下收到胸口正中，左右错开半根，像两只手扣着 */
const buildRibs = () => {
  const out: Bone[] = [], joints = 17;
  for (const side of [-1, 1]) for (let k = 0; k < ribsPerSide; k++) {
    const h0 = chest.height + lerp(-21, 19, k / (ribsPerSide - 1)) + (side > 0 ? 3.4 : 0), stub = side > 0 && k === 1 ? 0.62 : 1, thick = lerp(3.5, 2.9, Math.abs(k - 2.5) / 2.5);
    const along = (u: number) => {
      const w = u * stub, turn = chest.turn + side * lerp(64, 3.4 + 1.6 * hash2(k, side + 2, 96), w ** 0.86), height = h0 + 13 * (1 - w) ** 1.7 - 2.6 * Math.sin(w * Math.PI) + 1.5 * (hash2(k, side + 5, 96) - 0.5);
      const lift = lerp(-3, 6.4, smoothstep(0, 0.3, w)) - 1.5 * smoothstep(0.74, 1, w);
      return { turn, height, at: spotAt(turn, height, lift) };
    };
    for (let j = 0; j < joints; j++) {
      const u = (j + 0.5) / joints, { turn, height, at } = along(u), ahead = along(u + 0.5 / joints).at.clone().sub(along(u - 0.5 / joints).at), normal = normalAt(turn, height);
      const big = thick * (stub < 1 ? 1 : 1 - 0.74 * smoothstep(0.7, 1, u)) * (j % 3 === 1 ? 1.1 : 1), aside = normal.clone().cross(new THREE.Vector3(0, 0, 1)).normalize().multiplyScalar(-side);
      out.push({ frame: placed(basisOf(normal, ahead, (j % 2 ? 1 : -1) * 0.06), at), out: normal, aside, size: [big, big * 0.92, ahead.length() * 1.2], tint: rampTint(boneRamp, 0.02 + 0.98 * u ** 0.8), u, order: k + (side > 0 ? 0.5 : 0), seed: hash2(j, k * 2 + (side > 0 ? 1 : 0), 97) });
    }
  }
  return out;
};

// ---------- 骨刺 ----------
/** 弯的、一节节匀着收：直的、分档收的像方尖碑 */
const barb = bakeBoxes(fangBoxes({ length: 1, width: 0.25, bend: 66, steps: 10, tip: 0.1, ramp: boneRamp, taper: 'even' }));
type Barb = { at: THREE.Vector3; dir: THREE.Vector3; back: THREE.Vector3; long: number; wide: number; height: number; late: number; seed: number };
/** 哪几束背上长刺：给一个它经过的点，和刺从多高长到多高 */
const spined = [[112, 112, 58, 150], [150, 108, 40, 150], [-10, 100, 34, 152], [-46, 84, 30, 146], [204, 100, 40, 150], [262, 100, 40, 150], [72, 122, 116, 152], [22, 124, 118, 152]] as const;
const buildBarbs = () => {
  const out: Barb[] = [], up = new THREE.Vector3(0, 0, 1);
  const add = (turn: number, height: number, out0: number, long: number, rise: number, seed: number, late: number) => {
    // 肋骨那一片让出来
    if (Math.abs(mod(turn - chest.turn + 180, 360) - 180) < 50 && Math.abs(height - chest.height - 4) < 33) return;
    const normal = normalAt(turn, height).setZ(0).normalize(), dir = normal.clone().addScaledVector(up, rise).normalize();
    out.push({ at: spotAt(turn, height, out0), dir, back: normal.clone().multiplyScalar(-0.4).addScaledVector(up, 1), long, wide: long * (0.92 + 0.3 * seed), height, late, seed });
  };
  for (const [turn, height, low, high] of spined) {
    const { i } = strandAt(turn, height), { from, to } = strandSpan(i), middle = (from + to) / 2;
    for (let h = low, k = 0; h < high; k++) {
      const seed = hash2(i, k, 98), t = turnOf(middle, h), a = spotAt(t, h), climb = spotAt(turnOf(middle, h + 1), h + 1).distanceTo(a);
      // 中间几根最长，两头收小
      if (clearOf(t, h) > 1.12) add(t, h, crestAt(i, t, h) - 1.2, lerp(5.2, 10.5, Math.sin(Math.PI * clamp01((h - low + 6) / (high - low + 12)))) * (0.8 + 0.4 * seed), 0.1 + 0.3 * seed, seed, 0.1 * seed);
      h += (6.6 + 2.6 * seed) / Math.max(climb, 1);
    }
  }
  // 脖子上一圈：和头顶那圈獠牙上下呼应
  for (let k = 0; k < 13; k++) {
    const seed = hash2(k, 1, 99), t = (k + 0.6 * (seed - 0.5)) * (360 / 13) + 11, h = 139 + 8 * hash2(k, 2, 99), { i } = strandAt(t, h);
    add(t, h, crestAt(i, t, h) - 1.6, 5.6 + 4.2 * seed, 0.12 + 0.3 * hash2(k, 4, 99), seed, 0.1 * seed);
  }
  return out;
};

// ---------- 小嘴、小眼睛、孔洞 ----------
const tooth = bakeBoxes(fangBoxes({ length: 1, width: 0.32, bend: 50, steps: 8, tip: 0.12 }));
type Face = { frame: THREE.Matrix4; inverse: THREE.Matrix4; size: number; seed: number; turn: number; height: number };
/** 贴在山面上、脸朝外的架子：局部 −y 朝外、+z 朝上 */
const faceOf = ({ turn, height, size }: { turn: number; height: number; size: number }, i: number, out: number): Face => {
  const normal = normalAt(turn, height).multiply(new THREE.Vector3(1, 1, 0.55)).normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(normal, -normal.z).normalize(), y = normal.clone().negate();
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(spotAt(turn, height, out));
  return { frame, inverse: frame.clone().invert(), size, seed: hash2(i, 3, 101), turn, height };
};
/** 一口一口地嚼：慢慢张开，猛地合上，每张嘴快慢、先后都不一样 */
const chew = (film: number, i: number) => {
  const f = mod(beatsAt(film) * [1, 0.5, 1, 0.75, 1, 0.5][i % 6]! + i * 0.37, 1);
  return f < 0.72 ? smoothstep(0.08, 0.6, f) : 1 - clamp01((f - 0.72) / 0.12) ** 2;
};

const build = () => {
  const strands = buildStrands();
  return { strands, lining: buildLining(), veins: buildVeins(), heart: buildHeart(), ribs: buildRibs(), barbs: buildBarbs(), maws: maws.map((m, i) => faceOf(m, i, 1.4)), eyes: eyes.map((e, i) => faceOf(e, i + 20, 2)), vents: vents.map((v): Vent => ({ at: spotAt(v.turn, v.height, 1.6).toArray(), out: normalAt(v.turn, v.height).setZ(0.4).normalize().toArray(), size: v.size })) };
};
let cached: ReturnType<typeof build> | null = null;
/** 只算一次，哪一镜都用这一份 */
const bodyParts = () => (cached ??= build());

export type FleshBodyProps = {
  film: number;
  stage: StageName;
  /** 心、脉络还有多亮：1 平常，受了重伤往下掉，0 灭了 */
  pulse?: number;
  /** 肋骨往外撑开多少 0～1 */
  ribs?: number;
  /** 从脖子往下结霜 0～1 */
  frost?: number;
  /** 骨刺再支棱起来多少度 */
  bristle?: number;
  /** 四个孔洞各在哪一刻喷孢子（全片秒，顺序同 肌理.ts 的 vents），不给的只透光 */
  bursts?: readonly (number | undefined)[];
  /** 小眼睛盯着谁（舞台坐标） */
  watch?: V3;
  /** 描边粗细的倍数：埋进雪里以后给小些。镜头里别变着给，一个数一份材质 */
  line?: number;
};

/** 一股劲从根往上蹿：每拍出发一次，一拍多一点到脖子。返回这一处这一刻鼓着几成 */
const surgeAt = (film: number, height: number, late: number) => {
  const b = beatsAt(film) - late, at = height / bodyTall;
  let most = 0;
  for (const back of [0, 1]) {
    const gone = b - Math.floor(b) + back, d = gone * 0.92 - 0.12 - at;
    most = Math.max(most, d > 0 ? Math.exp(-((d / 0.2) ** 2)) : Math.exp(-((d / 0.07) ** 2)));
  }
  return most;
};

export const FleshBody: React.FC<FleshBodyProps> = ({ film, stage, pulse = 1, ribs = 0, frost = 0, bristle = 0, bursts, watch, line = 1 }) => {
  const parts = bodyParts(), { base } = mountainOn(stage), { heading } = stages[stage];
  const beat = beatPulse(film, 4.5), m = new THREE.Matrix4(), size = new THREE.Vector3();
  const frostAt = (height: number, seed: number) => (frost <= 0 ? 0 : clamp01((frost * 1.35 - (1 - height / bodyTall) - 0.22 * seed) * 5));
  const nudge = (p: { frame: THREE.Matrix4; out: THREE.Vector3 }, by: number) => {
    const e = m.copy(p.frame).elements;
    e[12] = e[12]! + p.out.x * by;
    e[13] = e[13]! + p.out.y * by;
    e[14] = e[14]! + p.out.z * by;
    return m;
  };
  const flesh = (pieces: readonly Piece[]) => (put: PutBlock) => {
    for (const p of pieces) put(nudge(p, p.swell * surgeAt(film, p.height, p.late)), p.size, frost > 0 ? { ...p.look, frost: frostAt(p.height, p.look.seed!) } : p.look);
  };
  const veins = (put: PutBlock) => {
    for (const p of parts.veins) {
      const wave = surgeAt(film, p.height, p.late);
      put(nudge(p, p.swell * wave), p.size, { ...p.look, tint: mixRgb(tones.vein, wave > 0.8 ? tones.core : tones.hot, clamp01(1.2 * wave * pulse)), glow: p.look.glow! * pulse * (0.1 + 0.9 * wave), frost: frostAt(p.height, p.look.seed!) });
    }
  };
  const heart = (put: PutBlock) => {
    for (const p of parts.heart) {
      const lit = pulse * clamp01(1.2 * Math.exp(-p.ember / (0.8 + 1.7 * beat)) - 0.14), hot = p.ember < 0.35 ? tones.core : tones.hot;
      put(nudge(p, p.swell * (beat - 0.25) * pulse), p.size, { ...p.look, tile: lit > 0.45 ? 'plainGrey' : p.look.tile, tint: mixRgb(p.look.tint, hot, lit), glow: 1.05 * lit, frost: frostAt(p.height, p.look.seed!) });
    }
  };
  const bones = (put: PutBlock) => {
    for (const b of parts.ribs) {
      // 拍点上往外一撑再收回来，上面的先动；尖上动得最多
      const breath = 0.32 * beatPulse(film - 0.03 * (5 - b.order), 4) + ribs, by = b.u * b.u * breath;
      nudge(b, 4.6 * by);
      const e = m.elements;
      e[12] = e[12]! + b.aside.x * 5 * by;
      e[13] = e[13]! + b.aside.y * 5 * by;
      put(m, b.size, { tile: 'boneGrey', tint: b.tint, glow: 0.12 * b.u, seed: b.seed, tileM: 2, frost: frostAt(chest.height, b.seed) });
    }
  };
  const barbs = (put: PutProp) => {
    for (const b of parts.barbs) {
      const wave = surgeAt(film, b.height, b.late), lean = rad(9 * wave + bristle), dir = b.dir.clone().multiplyScalar(Math.cos(lean)).addScaledVector(b.back, Math.sin(lean));
      put(standFrame(b.at.clone().addScaledVector(b.dir, 0.8 * wave), dir, b.back, m).scale(size.set(b.wide, b.wide, b.long)), { seed: b.seed, frost: frostAt(b.height, b.seed) });
    }
  };
  const local = new THREE.Matrix4(), rim = 12, teeth = 9;
  const lips = (put: PutBlock) => {
    parts.maws.forEach((f, i) => {
      const gape = chew(film, i), hole = f.size * (0.5 + 0.3 * gape), cold = frostAt(f.height, f.seed);
      put(m.multiplyMatrices(f.frame, local.makeTranslation(0, 0.2, 0)), [hole * 1.9, 1.6, hole * 1.9], { tile: 'plainGrey', tint: tones.night, frost: cold });
      for (let q = 0; q < rim; q++) {
        const a = ((q + 0.5) / rim) * Math.PI * 2, r = hole + f.size * 0.24;
        put(m.multiplyMatrices(f.frame, local.makeRotationY(a).setPosition(Math.cos(a) * r, -0.7 - 0.5 * (1 - gape), -Math.sin(a) * r)), [f.size * 0.5, 2.6, f.size * 0.56], { tile: 'fibreGrey', tint: q % 3 ? tones.gum : tones.crimson, seed: hash2(q, i, 102), tileM: 1.6, frost: cold });
      }
    });
  };
  const bites = (put: PutProp) => {
    parts.maws.forEach((f, i) => {
      const gape = chew(film, i), hole = f.size * (0.5 + 0.3 * gape);
      for (let q = 0; q < teeth; q++) {
        const a = (q / teeth) * Math.PI * 2, long = f.size * (0.72 + 0.3 * hash2(q, i, 103)), c = Math.cos(a), s = Math.sin(a), l = rad(lerp(8, 74, gape));
        // 合上时牙往中间扣，张开时朝外支棱
        const dir = new THREE.Vector3(-c * Math.cos(l), -Math.sin(l), -s * Math.cos(l)), inward = new THREE.Vector3(-c, 0.7, -s);
        put(m.multiplyMatrices(f.frame, standFrame(new THREE.Vector3(c * hole * 1.12, -1.7, s * hole * 1.12), dir, inward, local)).scale(size.set(long, long, long)), { seed: hash2(q, i, 104), frost: frostAt(f.height, f.seed) });
      }
    });
  };
  const eyeLook = (f: Face, i: number) => {
    // 隔几拍眨一下，每只错开；没盯人时各看各的，一拍半换一处
    const blink = Math.abs(mod(beatsAt(film) * 0.5 + f.seed * 4, 4) - 2), drift = Math.floor(beatsAt(film) / 1.5 + f.seed * 7), glance: [number, number] = [lerp(-32, 32, hash2(i, drift, 105)), lerp(-26, 16, hash2(i, drift, 106))];
    if (!watch) return { open: lerp(0.04, 0.72 + 0.3 * f.seed, smoothstep(0.02, 0.16, blink)), gaze: glance };
    const [x, y, z] = stageDir({ at: [0, 0, 0], heading }, [watch[0] - base[0], watch[1] - base[1], watch[2] - base[2]]), to = new THREE.Vector3(x, y, z).applyMatrix4(f.inverse);
    return { open: lerp(0.04, 1, smoothstep(0.02, 0.16, blink)), gaze: [clamp(deg(Math.atan2(to.x, -to.y)), -44, 44), clamp(deg(Math.atan2(to.z, Math.hypot(to.x, to.y))), -34, 34)] as [number, number] };
  };
  const [A, B] = parts.strands;
  /** 雪埋到这个份上，孔洞、小嘴、小眼睛都盖住了 */
  const buried = frost > 0.7;
  return (
    // 部件按场景方位摆，套在舞台里要把舞台的转向转回去
    <group position={base} rotation={[0, 0, -rad(heading)]}>
      <Ink id={2} weight={line} reach={8} unit={4.5}>
        <BlockCloud capacity={A.length} write={flesh(A)} />
      </Ink>
      <Ink id={3} weight={line} reach={8} unit={4.5}>
        <BlockCloud capacity={B.length} write={flesh(B)} />
      </Ink>
      <Ink id={8} weight={0.5 * line} reach={8} unit={2}>
        <BlockCloud capacity={parts.lining.length} write={flesh(parts.lining)} />
      </Ink>
      <Ink id={4} weight={0.8 * line} reach={8} unit={2.4}>
        <BlockCloud capacity={parts.veins.length} write={veins} castShadow={false} />
        <BlockCloud capacity={parts.heart.length} write={heart} />
        {!buried && <BlockCloud capacity={maws.length * (rim + 1)} write={lips} />}
      </Ink>
      <Ink id={7} weight={line} reach={10} unit={6}>
        <BlockCloud capacity={parts.ribs.length} write={bones} />
        <PropCloud geometry={barb} capacity={parts.barbs.length} write={barbs} />
        {!buried && <PropCloud geometry={tooth} capacity={maws.length * teeth} write={bites} />}
      </Ink>
      <Ink id={13} weight={0.9 * line} reach={8} unit={2}>
        {!buried && parts.eyes.map((f, i) => (
          <group key={i} matrixAutoUpdate={false} matrix={f.frame}>
            <group scale={f.size / 8.2}>
              <GiantEye film={film + f.seed * 3} glow={0.9 * pulse} pupil={watch ? 0.5 : 1.1} frost={frostAt(f.height, f.seed)} {...eyeLook(f, i)} />
            </group>
          </group>
        ))}
      </Ink>
      {!buried && <SporeVents film={film} vents={bursts ? parts.vents.map((v, i) => ({ ...v, ...(bursts[i] === undefined ? {} : { burst: bursts[i] }) })) : parts.vents} />}
    </group>
  );
};
