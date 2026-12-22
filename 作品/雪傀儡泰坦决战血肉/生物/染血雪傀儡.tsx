// 被血肉吞掉的雪傀儡：身子的盒子、贴图和 角色/雪傀儡.tsx 的主角一样，贴图按像素画过血肉，再挂上几块立体的瘤子和垂下来的肉须；
// 身子在这里自己拼（瘤子要跟着下身、上身走，主角组件只有头上能挂东西）。下身斜着错开，脚底一直贴地。
// 南瓜换成一只空心的体素南瓜：发黑、长霉、塌了一角，刻孔是真的洞，里头透暗红。seed 不同，烂的地方、塌的角、缺的胳膊都不同。
// 画花纹用三维噪声，按像素在身上的位置取色，盒子转角处的脉络连得上。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { pixelBoxes, pixelTexture, type PixelBox } from '../角色/像素箱.ts';
import { beatPulse } from '../手书/节拍.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { blendHex, faceXn, faceXp, faceYn, faceYp, faceZn, faceZp, makeGlowMaterial, makeVoxels, noise3, plainGlowMaterial, scaleHex, texelHex } from './像素体.ts';

import carvedPumpkin from 'asset:贴图/雪原方块/carved_pumpkin';
import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';
import pumpkinSide from 'asset:贴图/雪原方块/pumpkin_side';
import pumpkinTop from 'asset:贴图/雪原方块/pumpkin_top';
import snowGolem from 'asset:贴图/雪原方块/snow_golem';

const m = 1 / 16;
// 和 角色/雪傀儡.tsx 的下身、上身同一组盒子（展开图位置、大小），照它们把像素换算到身上
const lower: PixelBox = { at: [0, 0, 6 * m], size: [11 * m, 11 * m, 11.6 * m], px: [12, 12, 12], uv: [0, 36] };
const upper: PixelBox = { at: [0, 0, 4.4 * m], size: [9 * m, 9 * m, 9.6 * m], px: [10, 10, 10], uv: [0, 16] };
/** 枝条：从肩往外长 11 像素，转轴在肩上 */
const arm: PixelBox = { at: [5 * m, 0, 0], size: [11 * m, m, m], px: [12, 2, 2], uv: [32, 0] };
let boxes: Record<'lower' | 'upper' | 'arm', THREE.BufferGeometry> | null = null;
const bodyBoxes = () => (boxes ??= { lower: pixelBoxes([lower], [64, 64]), upper: pixelBoxes([upper], [64, 64]), arm: pixelBoxes([arm], [64, 64]) });

/** 盒子展开图上每个像素在盒子上的位置（−1～1），六个面各走一遍；顺序同 像素箱.ts */
const eachTexel = (box: PixelBox, visit: (x: number, y: number, at: V3) => void) => {
  const [w, h, d] = box.px, [u, v] = box.uv;
  const across = (i: number, n: number) => ((i + 0.5) / n) * 2 - 1;
  for (let j = 0; j < h; j++) {
    const z = -across(j, h);
    for (let i = 0; i < d; i++) {
      visit(u + i, v + d + j, [-1, -across(i, d), z]);
      visit(u + d + w + i, v + d + j, [1, across(i, d), z]);
    }
    for (let i = 0; i < w; i++) {
      visit(u + d + i, v + d + j, [across(i, w), -1, z]);
      visit(u + d + w + d + i, v + d + j, [-across(i, w), 1, z]);
    }
  }
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    visit(u + d + i, v + j, [across(i, w), -across(j, d), 1]);
    visit(u + d + w + i, v + j, [across(i, w), across(j, d), -1]);
  }
};

const veinDark = 0x3a0a18, veinLight = 0xd2476a;
/** 雪身上的一个像素：cover 0～1 是这里烂到什么程度 */
const fleshOver = (snow: number, flesh: number, cover: number, vein: number, grain: number) => {
  if (cover > 0.62) return scaleHex(blendHex(flesh, veinLight, grain > 0.86 ? 0.55 : 0), grain < 0.2 ? 0.72 : 1);
  if (cover > 0.5) return blendHex(veinDark, flesh, 0.25);
  if (vein > 0.86) return blendHex(veinDark, veinLight, vein > 0.95 ? 0.35 : 0.1);
  if (vein > 0.74) return blendHex(snow, 0xb85a78, 0.6);
  // 没烂到的雪也不干净：发粉发灰
  return blendHex(snow, 0xe3b6c4, clamp01(0.08 + cover * 0.6));
};
const paintBody = (seed: number): Png => {
  const source = png(snowGolem), flesh = png(malignantFlesh);
  const px = new Uint8Array(source.px);
  const mass = noise3(seed * 17 + 5), line = noise3(seed * 29 + 11);
  const side = hash2(seed, 3) * Math.PI * 2;
  const paint = (box: PixelBox, base: number, tall: number, rot: number) =>
    eachTexel(box, (x, y, at) => {
      const i = (y * source.w + x) * 4;
      const [px3, py3] = [(at[0] * box.size[0]) / 2, (at[1] * box.size[1]) / 2];
      const z = base + ((at[2] + 1) / 2) * tall;
      // 从脚下往上爬，偏着一边爬得高
      const climb = 1 - smoothstep(0.02, 0.95, z);
      const lean = (Math.cos(side) * at[0] + Math.sin(side) * at[1]) * 0.16;
      const cover = clamp01(rot + climb * 0.4 + lean + 0.42 * mass(px3 * 3.4, py3 * 3.4, z * 3.4));
      const vein = 1 - Math.abs(line(px3 * 2.7 + 5, py3 * 2.7, z * 1.9)) * 1.6;
      const snow = texelHex(source, x, y);
      if (snow === null) return;
      const c = fleshOver(snow, texelHex(flesh, x + seed * 3, y)!, cover, vein, hash2(x, y, seed));
      px.set([c >> 16, (c >> 8) & 255, c & 255], i);
    });
  paint(lower, 0, 0.73, 0.16 + 0.1 * hash2(seed, 4));
  paint(upper, 0.7, 0.6, 0.12 + 0.16 * hash2(seed, 5));
  // 枝条：渗着血的木头，隔几节缠一圈肉。黑地里全靠它看出手在干什么，别压暗
  for (let y = 0; y < 4; y++) for (let x = 32; x < 60; x++) {
    const i = (y * source.w + x) * 4;
    if (px[i + 3]! < 128) continue;
    const wrapped = hash2(x >> 1, seed, 7) > 0.62;
    const c = wrapped ? texelHex(flesh, x, y)! : blendHex((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!, 0xd98a6a, 0.45);
    px.set([c >> 16, (c >> 8) & 255, c & 255], i);
  }
  return { ...source, px };
};

// 南瓜：每面 16 像素，一格 = 南瓜的一个像素，壳厚两格
const n = 16, pumpkinCell = (10 * m) / n;
const isCarved = (c: number) => ((c >> 16) & 255) < 0x50;
const rottenPumpkin = (seed: number) => {
  const faceImage = png(carvedPumpkin), side = png(pumpkinSide), top = png(pumpkinTop), flesh = png(malignantFlesh);
  const rot = noise3(seed * 13 + 3), mold = noise3(seed * 23 + 9), line = noise3(seed * 31 + 1);
  // 塌掉的角：上面四个角里挑一个，正面的两个多一些
  const cornerX = hash2(seed, 11) > 0.5 ? n - 1 : 0, cornerY = hash2(seed, 12) > 0.35 ? 0 : n - 1;
  const bite = 9.5 + 4.5 * hash2(seed, 13);
  const gone = (x: number, y: number, z: number) => Math.abs(x - cornerX) * 0.95 + Math.abs(y - cornerY) * 1.05 + (n - 1 - z) * 1.1 + 2.4 * rot(x / 4, y / 4, z / 4) < bite;
  const rind = makeVoxels(), core = makeVoxels();
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) {
    const depth = Math.min(x, y, z, n - 1 - x, n - 1 - y, n - 1 - z);
    if (gone(x, y, z)) continue;
    if (depth < 2) {
      // 刻孔打穿整层壳
      if (y < 2 && depth >= 0 && isCarved(texelHex(faceImage, x, n - 1 - z)!) && x > 1 && x < n - 2 && z > 1) continue;
      rind.set(x, y, z, 0x7a3d0e);
    } else if (depth === 3 || (depth > 3 && gone(x + (cornerX ? 1 : -1), y + (cornerY ? 1 : -1), z + 1))) {
      const k = hash2(x * 7 + y, z, seed);
      const near = clamp01(1 - Math.hypot(x - 7.5, z - 6) / 9);
      core.set(x, y, z, blendHex(0x33040c, 0xff2a1c, clamp01(0.25 + 0.7 * near + 0.35 * (k - 0.5))), 0.35 + 1.5 * near * (0.6 + 0.6 * k));
    }
  }
  const paint = (x: number, y: number, z: number, face: number) => {
    const row = n - 1 - z;
    const original =
      face === faceYn ? texelHex(faceImage, x, row)! : face === faceYp ? texelHex(side, n - 1 - x, row)! : face === faceXp ? texelHex(side, y, row)! : face === faceXn ? texelHex(side, n - 1 - y, row)! : face === faceZp ? texelHex(top, x, n - 1 - y)! : texelHex(top, x, y)!;
    // 壳的断面、洞壁
    const outer = (face === faceXp && x === n - 1) || (face === faceXn && x === 0) || (face === faceYp && y === n - 1) || (face === faceYn && y === 0) || (face === faceZp && z === n - 1) || (face === faceZn && z === 0);
    const grain = hash2(x * 31 + face, y * 17 + z, seed);
    if (!outer) return blendHex(0x2a0a0a, 0x7a2a16, grain * 0.8);
    const decay = clamp01(0.5 + 0.5 * rot(x / 7, y / 7, z / 7) + 0.3 * (1 - z / n));
    let c = scaleHex(blendHex(original, 0x3b2414, 0.35 + 0.5 * decay), 0.92 - 0.5 * decay);
    const fuzz = mold(x / 3.2, y / 3.2, z / 3.2);
    if (fuzz > 0.42) c = blendHex(0x5f7358, 0xc7d4bd, clamp01((fuzz - 0.42) * 3 + 0.4 * (grain - 0.5)));
    else if (fuzz > 0.34) c = scaleHex(0x46553f, 0.8 + 0.4 * grain);
    const vein = 1 - Math.abs(line(x / 5.5, y / 5.5, z / 7)) * 1.9 - (z / n) * 0.35;
    if (vein > 0.62) c = vein > 0.74 ? texelHex(flesh, x + face * 3, z + seed)! : veinDark;
    // 塌口边上发黑
    if (gone(x - (cornerX ? -1.6 : 1.6), y - (cornerY ? -1.6 : 1.6), z + 1.6)) c = scaleHex(c, 0.45);
    return c;
  };
  const origin: V3 = [-5 * m, -5 * m, 0.5 * m];
  return { rind: rind.geometry(pumpkinCell, origin, paint), core: core.geometry(pumpkinCell, origin) };
};

/** 一块瘤子：圆角的肉疙瘩，有的上面裂着一道缝，里头发红。fresh 是颜色提亮几倍 */
const tumor = (size: number, seed: number, fresh = 1) => {
  const flesh = png(malignantFlesh);
  const v = makeVoxels(), lumpy = noise3(seed * 7 + 2);
  const r = size / 2;
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) {
    const [dx, dy, dz] = [(x + 0.5 - r) / r, (y + 0.5 - r) / r, (z + 0.5 - r) / r];
    if (dx ** 4 + dy ** 4 + dz ** 4 > 0.95 + 0.5 * lumpy(x / 3, y / 3, z / 3)) continue;
    const slit = seed % 3 === 0 && Math.abs(x + 0.5 - r) < 0.9 && Math.abs(dz) < 0.55 && dy < -0.5;
    v.set(x, y, z, slit ? 0xff3326 : scaleHex(texelHex(flesh, x + seed * 5, z + y * 2)!, fresh * (dz > 0.4 ? 1.1 : dz < -0.4 ? 0.7 : 0.95)), slit ? 0.9 : 0);
  }
  return v.geometry(m, [-r * m, -r * m, -r * m]);
};

const lumpCache = new Map<string, THREE.BufferGeometry>();
/** 单独一团鲜肉：甩出去的血肉球，黑地里要看得见，比身上的瘤子亮。at 是中心，size 是直径几像素 */
export const FleshLump: React.FC<{ at: V3; turn: THREE.Quaternion; size?: number; seed?: number; scale?: number }> = ({ at, turn, size = 9, seed = 6, scale = 1 }) => {
  const key = `${size}|${seed}`;
  let geometry = lumpCache.get(key);
  if (!geometry) lumpCache.set(key, (geometry = tumor(size, seed, 1.9)));
  return <mesh geometry={geometry} material={plainGlowMaterial()} position={at} quaternion={turn} scale={scale} castShadow receiveShadow />;
};

type Hung = { at: V3; size: number; turn: number; seed: number };
type Strand = { at: V3; length: number; seed: number };
type Victim = { skin: THREE.MeshStandardMaterial; rind: THREE.BufferGeometry; core: THREE.BufferGeometry; lowerLumps: (Hung & { geometry: THREE.BufferGeometry })[]; upperLumps: (Hung & { geometry: THREE.BufferGeometry })[]; strands: Strand[]; missing: { left: boolean; right: boolean } };

const victims = new Map<number, Victim>();
const makeVictim = (seed: number): Victim => {
  const r = (k: number) => hash2(seed, k, 19);
  // 瘤子贴在盒子表面：先挑哪一面，再挑面上的位置。正面、两侧多给
  const lumps = (count: number, half: number, tall: number, big: number, from: number) =>
    Array.from({ length: count }, (_, i): Hung & { geometry: THREE.BufferGeometry } => {
      const side = Math.floor(r(from + i * 5) * 3.6);
      const along = (r(from + i * 5 + 1) - 0.5) * 1.7 * half, z = tall * (0.12 + 0.8 * r(from + i * 5 + 2));
      const size = Math.round(lerp(3, big, r(from + i * 5 + 3)));
      const out = half + size * 0.16;
      const at: V3 = side === 0 ? [along * m, -out * m, z * m] : side === 1 ? [out * m, along * m, z * m] : side === 2 ? [-out * m, along * m, z * m] : [along * m, out * m, z * m];
      return { at, size, turn: Math.round(r(from + i * 5 + 4) * 3) * 90, seed: seed * 11 + i + from, geometry: tumor(size, seed * 3 + i + from) };
    });
  const strands = Array.from({ length: 5 }, (_, i): Strand => {
    const side = r(80 + i) > 0.5 ? 1 : -1;
    return { at: i < 3 ? [((i - 1) * 3.2 + (r(90 + i) - 0.5) * 2) * m, -4.7 * m, (8.2 - r(70 + i) * 2) * m] : [side * 4.7 * m, (r(60 + i) - 0.5) * 6 * m, (8.4 - r(50 + i) * 2) * m], length: 3 + Math.floor(r(100 + i) * 4), seed: seed * 7 + i };
  });
  return {
    skin: new THREE.MeshStandardMaterial({ map: pixelTexture(paintBody(seed)), roughness: 1, alphaTest: 0.5 }),
    ...rottenPumpkin(seed),
    lowerLumps: lumps(2 + (seed % 2), 5.5, 11, 5, 1),
    upperLumps: lumps(1 + ((seed >> 1) % 2), 4.5, 9, 4, 40),
    strands,
    missing: { left: r(200) < 0.24, right: r(201) < 0.2 },
  };
};
const victimOf = (seed: number) => {
  let v = victims.get(seed);
  if (!v) victims.set(seed, (v = makeVictim(seed)));
  return v;
};

const strandBox = new THREE.BoxGeometry(1, 1, 1);
const strandMaterials = [0x4a0f20, 0x7b1d35, 0xb23a58].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
/** 一根垂下来的肉须，一节一节晚一点跟着甩 */
const FleshStrand: React.FC<{ strand: Strand; film: number; flip: boolean }> = ({ strand, film, flip }) => {
  const draw = (k: number): React.ReactNode => {
    if (k >= strand.length) return null;
    const thick = (k < strand.length - 1 ? 1.35 - 0.12 * k : 0.9) * m, long = 1.7 * m;
    const a = sway(film, { delay: 0.06 + 0.045 * k, flip }) * 9;
    return (
      <group position={[0, 0, k ? -long : 0]} rotation={[rad(k === 0 ? -9 : 2.5), rad(-a), 0]}>
        <mesh geometry={strandBox} material={strandMaterials[(k + strand.seed) % 3]} position={[0, 0, -long / 2]} scale={[thick, thick, long * 1.08]} castShadow receiveShadow />
        {draw(k + 1)}
      </group>
    );
  };
  return <group position={strand.at}>{draw(0)}</group>;
};

/** 一只的姿势，角度都是度，意思同主角的姿势（角色/姿势.ts）。胳膊：raise 从水平往上抬、swing 往前摆 */
export type VictimPose = {
  /** 摆动剩几成 */
  groove: number;
  /** 整只绕底边倒下去：往前、往自己左边 */
  fall: number;
  topple: number;
  /** 下身和上身各往左歪、往前弯，上身拧 */
  roll: number;
  pitch: number;
  twist: number;
  /** 头：往左歪、低头、往自己左边转 */
  headRoll: number;
  headPitch: number;
  headYaw: number;
  raiseL: number;
  swingL: number;
  raiseR: number;
  swingR: number;
  squash: number;
};
const victimRests = new Map<number, VictimPose>();
/** 没轮到演的时候：骨头架子塌了似的，站着就歪，头耷拉着，胳膊一高一低，每只不同 */
export const victimRest = (seed: number): VictimPose => {
  let rest = victimRests.get(seed);
  if (!rest) {
    const slump = (hash2(seed, 23) - 0.5) * 8;
    rest = { groove: 1, fall: 0, topple: 0, roll: slump * 0.5, pitch: 3, twist: 0, headRoll: slump, headPitch: 4 + 9 * hash2(seed, 24), headYaw: 0, raiseL: -52 + 26 * hash2(seed, 25), swingL: 18 + 26 * hash2(seed, 26), raiseR: -52 + 26 * hash2(seed, 27), swingR: 18 + 26 * hash2(seed, 28), squash: 0 };
    victimRests.set(seed, rest);
  }
  return rest;
};
/** 下身半宽：倒的时候绕这条底边翻 */
const foot = 5.5 * m;
type BodyProps = { at: V3; yaw: number; scale: number; skin: THREE.Material; pose: VictimPose; missing: { left: boolean; right: boolean }; onLower: React.ReactNode; onUpper: React.ReactNode; children: React.ReactNode };
const Body: React.FC<BodyProps> = ({ at, yaw, scale, skin, pose: p, missing, onLower, onUpper, children }) => {
  const g = bodyBoxes();
  const tall = 1 + p.squash, wide = 1 / Math.sqrt(tall);
  // 下身斜着错开，上身再接着歪
  const side = Math.tan(rad(p.roll * 0.5)), ahead = Math.tan(rad(p.pitch * 0.4)), top = 11.4 * m;
  const pivot: V3 = [Math.sign(p.topple) * foot, -Math.sign(p.fall) * foot, 0];
  const limb = (sign: 1 | -1, raise: number, swing: number) => (
    <group position={[sign * 4.2 * m, 0, 7.4 * m]} rotation={[0, 0, sign > 0 ? rad(-swing) : Math.PI + rad(swing)]}>
      <mesh geometry={g.arm} material={skin} rotation={[0, rad(-raise), 0]} castShadow receiveShadow />
    </group>
  );
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group position={pivot} rotation={[rad(p.fall), rad(p.topple), 0]}>
        <group position={[-pivot[0], -pivot[1], 0]} scale={[wide, wide, tall]}>
          <group matrixAutoUpdate={false} matrix={new THREE.Matrix4().set(1, 0, side, 0, 0, 1, -ahead, 0, 0, 0, 1, 0, 0, 0, 0, 1)}>
            <mesh geometry={g.lower} material={skin} castShadow receiveShadow />
            {onLower}
          </group>
          <group position={[side * top, -ahead * top, top]} rotation={[rad(p.pitch), rad(p.roll), rad(p.twist), 'ZXY']}>
            <mesh geometry={g.upper} material={skin} castShadow receiveShadow />
            {onUpper}
            {!missing.left && limb(1, p.raiseL, p.swingL)}
            {!missing.right && limb(-1, p.raiseR, p.swingR)}
            <group position={[0, 0, 9 * m]} rotation={[rad(p.headPitch), rad(p.headRoll), rad(p.headYaw), 'ZXY']}>
              {children}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};

/** 单独一颗烂南瓜头（掉下来滚到脚边的那颗）：at 是底面中心，turn 是绕自己中心转成什么样 */
export const RottenHead: React.FC<{ seed: number; at: V3; turn: THREE.Quaternion; scale?: number; glow?: number; ink?: number }> = ({ seed, at, turn, scale = 1, glow = 1, ink = 6 }) => {
  const victim = useMemo(() => victimOf(seed), [seed]);
  const light = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => light.material.dispose(), [light]);
  light.glow.value = glow;
  const half = 5 * m * scale;
  return (
    <Ink id={ink} weight={1} reach={2}>
      <group position={[at[0], at[1], at[2] + half]} quaternion={turn}>
        <group position={[0, 0, -half]} scale={scale}>
          <mesh geometry={victim.rind} material={plainGlowMaterial()} castShadow receiveShadow />
          <mesh geometry={victim.core} material={light.material} />
        </group>
      </group>
    </Ink>
  );
};

export type VictimProps = {
  /** 底面中心，z 就是地面高度 */
  at: V3;
  yaw?: number;
  scale?: number;
  /** 全片秒 */
  film: number;
  /** 0、1、2…：每个数一副烂法 */
  seed?: number;
  groove?: number;
  flip?: boolean;
  /** 演到哪个姿势（戏.ts 的 perform，底子用 victimRest）；不给就站着晃 */
  pose?: VictimPose;
  /** 哪条胳膊没了，默认照 seed */
  missing?: { left: boolean; right: boolean };
  /** 头还在不在脖子上 */
  headless?: boolean;
  /** 刻孔里的红光，1 = 平常，2 = 很亮 */
  eyes?: number;
  ink?: number;
};

export const CorruptedGolem: React.FC<VictimProps> = ({ at, yaw = 0, scale = 1, film, seed = 0, groove = 1, flip = false, pose = victimRest(seed), missing, headless = false, eyes = 1, ink = 6 }) => {
  const victim = useMemo(() => victimOf(seed), [seed]);
  const glow = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => glow.material.dispose(), [glow]);
  const delay = 0.04 * hash2(seed, 21), own = groove * pose.groove * lerp(0.85, 1.2, hash2(seed, 22));
  glow.glow.value = eyes * (0.62 + 0.4 * beatPulse(film - delay, 3));
  const a = sway(film, { delay, flip }) * own, h = sway(film, { delay: delay + 0.08, flip, overshoot: 0.3 }) * own;
  const now: VictimPose = {
    ...pose,
    roll: pose.roll + a * 8,
    headRoll: pose.headRoll + h * 6,
    headPitch: pose.headPitch + 7 * own * beatPulse(film - delay, 4),
    raiseL: pose.raiseL + a * 8,
    raiseR: pose.raiseR - a * 8,
    squash: pose.squash + beatSquash(film, 0.06 * own, delay),
  };
  const lump = (part: Hung & { geometry: THREE.BufferGeometry }, i: number) => (
    <mesh key={part.seed} geometry={part.geometry} material={plainGlowMaterial()} position={part.at} rotation={[0, 0, rad(part.turn)]} scale={1 + 0.16 * own * beatPulse(film - delay - 0.025 * (i % 4), 5)} castShadow receiveShadow />
  );
  return (
    <Ink id={ink} weight={1} reach={2}>
      <Body
        at={at}
        yaw={yaw}
        scale={scale}
        skin={victim.skin}
        pose={now}
        missing={missing ?? victim.missing}
        onLower={victim.lowerLumps.map(lump)}
        onUpper={
          <>
            {victim.upperLumps.map(lump)}
            {victim.strands.map((strand) => (
              <FleshStrand key={strand.seed} strand={strand} film={film - delay} flip={flip} />
            ))}
          </>
        }
      >
        {!headless && (
          <>
            <mesh geometry={victim.rind} material={plainGlowMaterial()} castShadow receiveShadow />
            <mesh geometry={victim.core} material={glow.material} />
          </>
        )}
      </Body>
    </Ink>
  );
};
