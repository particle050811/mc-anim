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
  // 枝条：烂成暗褐色，隔几节缠一圈肉
  for (let y = 0; y < 4; y++) for (let x = 32; x < 60; x++) {
    const i = (y * source.w + x) * 4;
    if (px[i + 3]! < 128) continue;
    const wrapped = hash2(x >> 1, seed, 7) > 0.62;
    const c = wrapped ? texelHex(flesh, x, y)! : scaleHex((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!, 0.55);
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
  const shell = makeVoxels(), core = makeVoxels();
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) {
    const depth = Math.min(x, y, z, n - 1 - x, n - 1 - y, n - 1 - z);
    if (gone(x, y, z)) continue;
    if (depth < 2) {
      // 刻孔打穿整层壳
      if (y < 2 && depth >= 0 && isCarved(texelHex(faceImage, x, n - 1 - z)!) && x > 1 && x < n - 2 && z > 1) continue;
      shell.set(x, y, z, 0x7a3d0e);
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
  return { shell: shell.geometry(pumpkinCell, origin, paint), core: core.geometry(pumpkinCell, origin) };
};

/** 一块瘤子：圆角的肉疙瘩，有的上面裂着一道缝，里头发红 */
const tumor = (size: number, seed: number) => {
  const flesh = png(malignantFlesh);
  const v = makeVoxels(), lumpy = noise3(seed * 7 + 2);
  const r = size / 2;
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) {
    const [dx, dy, dz] = [(x + 0.5 - r) / r, (y + 0.5 - r) / r, (z + 0.5 - r) / r];
    if (dx ** 4 + dy ** 4 + dz ** 4 > 0.95 + 0.5 * lumpy(x / 3, y / 3, z / 3)) continue;
    const slit = seed % 3 === 0 && Math.abs(x + 0.5 - r) < 0.9 && Math.abs(dz) < 0.55 && dy < -0.5;
    v.set(x, y, z, slit ? 0xff3326 : scaleHex(texelHex(flesh, x + seed * 5, z + y * 2)!, dz > 0.4 ? 1.1 : dz < -0.4 ? 0.7 : 0.95), slit ? 0.9 : 0);
  }
  return v.geometry(m, [-r * m, -r * m, -r * m]);
};

type Hung = { at: V3; size: number; turn: number; seed: number };
type Strand = { at: V3; length: number; seed: number };
type Victim = { skin: THREE.MeshStandardMaterial; shell: THREE.BufferGeometry; core: THREE.BufferGeometry; lowerLumps: (Hung & { geometry: THREE.BufferGeometry })[]; upperLumps: (Hung & { geometry: THREE.BufferGeometry })[]; strands: Strand[]; missing: { left: boolean; right: boolean } };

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

type Limb = { raise: number; swing: number };
type BodyProps = {
  at: V3;
  yaw: number;
  scale: number;
  skin: THREE.Material;
  /** 度，意思同主角的姿势：下身、上身、头各自再歪多少 */
  roll: V3;
  pitch: V3;
  headYaw: number;
  squash: number;
  left: Limb | null;
  right: Limb | null;
  onLower: React.ReactNode;
  onUpper: React.ReactNode;
  children: React.ReactNode;
};
const Body: React.FC<BodyProps> = ({ at, yaw, scale, skin, roll, pitch, headYaw, squash, left, right, onLower, onUpper, children }) => {
  const g = bodyBoxes();
  const tall = 1 + squash, wide = 1 / Math.sqrt(tall);
  const side = Math.tan(rad(roll[0])), ahead = Math.tan(rad(pitch[0])), top = 11.4 * m;
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group scale={[wide, wide, tall]}>
        <group matrixAutoUpdate={false} matrix={new THREE.Matrix4().set(1, 0, side, 0, 0, 1, -ahead, 0, 0, 0, 1, 0, 0, 0, 0, 1)}>
          <mesh geometry={g.lower} material={skin} castShadow receiveShadow />
          {onLower}
        </group>
        <group position={[side * top, -ahead * top, top]} rotation={[rad(pitch[0] + pitch[1]), rad(roll[0] + roll[1]), 0]}>
          <mesh geometry={g.upper} material={skin} castShadow receiveShadow />
          {onUpper}
          {left && (
            <group position={[4.2 * m, 0, 7.4 * m]} rotation={[0, 0, rad(-left.swing)]}>
              <mesh geometry={g.arm} material={skin} rotation={[0, rad(-left.raise), 0]} castShadow receiveShadow />
            </group>
          )}
          {right && (
            <group position={[-4.2 * m, 0, 7.4 * m]} rotation={[0, 0, Math.PI + rad(right.swing)]}>
              <mesh geometry={g.arm} material={skin} rotation={[0, rad(-right.raise), 0]} castShadow receiveShadow />
            </group>
          )}
          <group position={[0, 0, 9 * m]} rotation={[rad(pitch[2]), rad(roll[2]), rad(headYaw), 'ZXY']}>
            {children}
          </group>
        </group>
      </group>
    </group>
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
  /** 头往一边歪几度（S07 前两拍一起歪头），加在摆动上面 */
  tilt?: number;
  headYaw?: number;
  /** 刻孔里的红光，1 = 平常，2 = 很亮 */
  eyes?: number;
  ink?: number;
};

export const CorruptedGolem: React.FC<VictimProps> = ({ at, yaw = 0, scale = 1, film, seed = 0, groove = 1, flip = false, tilt = 0, headYaw = 0, eyes = 1, ink = 6 }) => {
  const victim = useMemo(() => victimOf(seed), [seed]);
  const glow = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => glow.material.dispose(), [glow]);
  const delay = 0.04 * hash2(seed, 21), own = groove * lerp(0.85, 1.2, hash2(seed, 22));
  glow.glow.value = eyes * (0.62 + 0.4 * beatPulse(film - delay, 3));
  const a = sway(film, { delay, flip }) * own, h = sway(film, { delay: delay + 0.08, flip, overshoot: 0.3 }) * own;
  // 骨头架子塌了似的：站着就歪，头耷拉着，胳膊一高一低
  const slump = (hash2(seed, 23) - 0.5) * 8, droop = 4 + 9 * hash2(seed, 24);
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
        roll={[a * 4.5, a * 4 + slump * 0.5, h * 6 + slump + tilt]}
        pitch={[2, 3, droop + 7 * beatPulse(film - delay, 4)]}
        headYaw={headYaw}
        squash={beatSquash(film, 0.06 * own, delay)}
        left={victim.missing.left ? null : { raise: -52 + 26 * hash2(seed, 25) + a * 8, swing: 18 + 26 * hash2(seed, 26) }}
        right={victim.missing.right ? null : { raise: -52 + 26 * hash2(seed, 27) - a * 8, swing: -18 - 26 * hash2(seed, 28) }}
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
        <mesh geometry={victim.shell} material={plainGlowMaterial()} castShadow receiveShadow />
        <mesh geometry={victim.core} material={glow.material} />
      </Body>
    </Ink>
  );
};
