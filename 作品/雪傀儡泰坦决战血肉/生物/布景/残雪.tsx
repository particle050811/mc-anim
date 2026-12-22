// S14 微距：烂肉当中巴掌大的一片残雪，长着怡人花和阴郁果，一根枝条手从画面右边伸进来。
// 地面三十二分之一米一格，和两株的像素差不多大；离得近的东西才有东西可看。舞台坐标，机位、灯见 镜头/S14-双果/镜头.ts（绿灯在左、紫灯在右）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import { pixelBoxes, pixelTexture } from '../../角色/像素箱.ts';
import { beatSec, hitPulse } from '../../手书/节拍.ts';
import { strain } from '../../角色/姿势.ts';
import { ownSway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import { FruitPlant, JuiceBurst, LightMotes } from '../神果.tsx';
import { beatIn, perform, type Cue } from '../戏.ts';
import { Sprouts, type Sprout } from '../血肉植被.tsx';
import { makeVoxels, noise3, plainGlowMaterial, scaleHex, texelHex } from '../像素体.ts';

import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';
import snowGolem from 'asset:贴图/雪原方块/snow_golem';

const cell = 1 / 32;
/** 两株的根，画面左绿右紫 */
export const plantSpots: Record<'pleasant' | 'malgrum', V3> = { pleasant: [-0.25, 0.03, 0.08], malgrum: [0.2, 0, 0.08] };
const patchGround = () => {
  const v = makeVoxels(), image = png(malignantFlesh);
  const edge = noise3(31), bump = noise3(37), big = noise3(43);
  const at = (i: number, j: number) => {
    const [x, y] = [(i + 0.5) * cell, (j + 0.5) * cell];
    const inside = 1 - Math.hypot((x + 0.02) / 0.66, (y - 0.02) / 0.46) + 0.26 * edge(x / 0.16, y / 0.16, 0);
    if (inside > 0.06) return { snow: true, h: inside > 0.5 + 0.2 * bump(x / 0.1, y / 0.1, 5) ? 3 : inside > 0.22 ? 2 : 1 };
    // 雪边上的肉矮，往外一圈圈鼓起来；镜头两角、远处的更高，把残雪围在当中
    const away = Math.max(0, -inside);
    const ring = 0.1 * smoothstep(0, 0.5, away) + 0.55 * smoothstep(0.75, 2.2, y) + 0.2 * smoothstep(0.55, 1.1, Math.abs(x)) * smoothstep(0.1, -0.7, y);
    const lump = Math.max(0, 0.1 * bump(x / 0.14, y / 0.14, 1) + 0.16 * big(x / 0.42, y / 0.42, 2)) * (0.5 + smoothstep(0, 0.6, away));
    // 镜头和残雪之间压低，别挡着雪
    const low = 1 - 0.85 * smoothstep(-0.12, -0.34, y) * smoothstep(0.75, 0.5, Math.abs(x));
    return { snow: false, h: Math.max(0, Math.round(((ring + lump) * low) / cell)) };
  };
  for (let i = -58; i < 58; i++) for (let j = -26; j < 78; j++) {
    const { h, snow } = at(i, j);
    const low = Math.min(h - 1, at(i + 1, j).h - 1, at(i - 1, j).h - 1, at(i, j - 1).h - 1, at(i, j + 1).h - 1);
    for (let k = low; k <= h; k++) {
      const grain = hash2(i, j, k + 9);
      const red = texelHex(image, i + k, j + k * 2)!;
      // 烂肉表面湿的：零星几格发亮
      const wet = !snow && k === h && grain > 0.975;
      v.set(i, j, k, snow ? (grain > 0.82 ? 0xdcecf8 : 0xffffff) : wet ? 0xffb6c4 : scaleHex(red, k === h ? 0.92 : 0.6), wet ? 0.12 : 0);
    }
  }
  return v.geometry(cell, [0, 0, -cell]);
};
let ground: THREE.BufferGeometry | null = null;

const m = 1 / 16;
let armParts: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;
/** 单独一根枝条手（同 角色/雪傀儡.tsx 的那根，贴图、粗细一样），从 from 指向 to，手尖停在 to。身子在画外时用 */
export const BranchHand: React.FC<{ from: V3; to: V3; scale?: number; ink?: number }> = ({ from, to, scale = 1, ink = 5 }) => {
  const parts = (armParts ??= { geometry: pixelBoxes([{ at: [-5.5 * m, 0, 0], size: [11 * m, m, m], px: [12, 2, 2], uv: [32, 0] }], [64, 64]), material: new THREE.MeshStandardMaterial({ map: pixelTexture(png(snowGolem)), roughness: 1, alphaTest: 0.5 }) });
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
  // 手尖分两根短杈，微距里才像手
  return (
    <Ink id={ink} weight={1} reach={2}>
      <group position={to} quaternion={turn} scale={scale}>
        <mesh geometry={parts.geometry} material={parts.material} castShadow receiveShadow />
        {[[0.4, 26], [-0.4, -34]].map(([side, bend]) => (
          <group key={side} position={[-1.6 * m, 0, side! * m * 0.5]} rotation={[0, (-bend! * Math.PI) / 180, 0]}>
            <mesh geometry={parts.geometry} material={parts.material} position={[4.4 * m, 0, 0]} scale={[0.42, 0.6, 0.6]} castShadow receiveShadow />
          </group>
        ))}
      </group>
    </Ink>
  );
};

const around: readonly Sprout[] = [
  { at: [-0.86, 0.6, 0.12], kind: 'polyp', shape: 2, scale: 0.42 },
  { at: [0.72, 0.62, 0.14], kind: 'polyp', shape: 1, scale: 0.45 },
  { at: [-0.75, 1.3, 0.25], kind: 'spikes', shape: 0, scale: 0.6 },
  { at: [1.05, 1.1, 0.25], kind: 'spikes', shape: 2, scale: 0.6 },
];
/** x、z 是手尖在哪（舞台坐标）；bend 是紫的那株被碰歪多少，shy 是绿的那株往旁边躲多少 */
type PickPose = { x: number; z: number; bend: number; shy: number };
/** 手一路探过来，第 3 拍碰到阴郁果，把它顶歪，再顺势一扯，果子跟着手离了枝 */
const picking: readonly Cue<PickPose>[] = [
  [1, { x: 0.92, z: 0.34 }],
  [3.05, { x: 0.375, z: 0.425 }, { lead: 2.2, wind: 0.02, over: 0.03 }],
  [3.15, { bend: -0.3 }, { lead: 0.5, wind: 0 }],
  [3.5, { shy: -0.16 }, { lead: 0.9, soft: true }],
  [3.65, { x: 0.36, z: 0.415, bend: -0.24 }, { soft: true }],
  [4.15, { x: 0.5, z: 0.49, bend: 0.3 }, { lead: 0.62, wind: 0.04 }],
  [4.55, { bend: -0.1 }, { lead: 0.55, soft: true }],
  [4.95, { x: 0.56, z: 0.53, bend: 0.03 }, { soft: true }],
];
const gripped = 0.375, plucked = 3.84;
/** start 是这一镜第 1 拍（全片秒）：两株在那一下亮起来，手从那以后往里伸 */
export const FruitPatch: React.FC<{ film: number; start: number }> = ({ film, start }) => {
  const geometry = useMemo(() => (ground ??= patchGround()), []);
  const t = film - start, beat = beatIn(film, start), at = (b: number) => start + (b - 1) * beatSec;
  const lit = smoothstep(-0.04, 0.24, t) * (1 + 0.6 * Math.exp(-Math.max(0, t) / 0.4));
  const hand = perform<PickPose>({ x: 1.2, z: 0.36, bend: 0, shy: 0 }, picking, beat);
  // 够的时候手一直在抖
  const shake = 0.004 * strain(film, 1) * smoothstep(1.2, 2.4, beat) + 0.008 * ownSway(film, 5, 1.9);
  const tip: V3 = [hand.x - shake, -0.1, hand.z + shake];
  const off = smoothstep(plucked, plucked + 0.16, beat), pull: V3 = [off * (hand.x - gripped - hand.bend * 0.26), -0.03 * off, off * (hand.z - 0.425)];
  const berry: V3 = [plantSpots.malgrum[0] + 0.02, plantSpots.malgrum[1], plantSpots.malgrum[2] + 0.36];
  const touch = 0.9 * hitPulse(film, at(3.05), 0.45, 0.2) + 1.1 * hitPulse(film, at(4), 0.5, 0.2);
  return (
    <>
      <mesh geometry={geometry} material={plainGlowMaterial()} receiveShadow castShadow />
      <Ink id={4} weight={0.8} reach={2}>
        <Sprouts list={around} film={film} groove={0.7} />
      </Ink>
      <FruitPlant kind="pleasant" at={plantSpots.pleasant} yaw={24} scale={0.46} film={film} glow={0.5 * lit} groove={0.7} bend={hand.shy} />
      <FruitPlant kind="malgrum" at={plantSpots.malgrum} yaw={-18} scale={0.46} film={film} glow={0.5 * lit * (1 + 0.5 * touch)} groove={0.55} ink={21} bend={hand.bend} pull={pull} />
      <JuiceBurst kind="malgrum" at={[berry[0] + 0.12, berry[1] - 0.08, berry[2]]} dir={[0.5, -0.7, 0.7]} wide={0.9} hit={at(3)} film={film} scale={0.24} count={22} seed={5} />
      <JuiceBurst kind="malgrum" at={[berry[0], berry[1] - 0.05, berry[2] - 0.12]} dir={[0.2, -0.5, 1]} wide={1} hit={at(4)} film={film} scale={0.36} count={44} seed={6} />
      <LightMotes kind="pleasant" at={plantSpots.pleasant} radius={0.24} height={0.75} film={film} count={30} grain={[0.006, 0.016]} strength={clamp01(t / 0.3)} />
      <LightMotes kind="malgrum" at={plantSpots.malgrum} radius={0.22} height={0.75} film={film} count={30} grain={[0.006, 0.016]} strength={clamp01(t / 0.3)} seed={2} />
      <BranchHand from={[tip[0] + 1.15, -0.36, tip[2] + 0.2]} to={tip} />
    </>
  );
};
