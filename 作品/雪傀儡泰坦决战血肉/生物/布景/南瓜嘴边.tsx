// S15 侧面大特写：两条枝条手把怡人花和阴郁果举到南瓜嘴边，第 1、3 拍各咬一口，绿光紫光从刻孔里漏出来，一口比一口亮。
// 主角用 角色/雪傀儡.tsx，南瓜换一张刻孔会发光的材质；漏出来的光柱照刻孔的像素轮廓往外拉，边是硬的台阶，挂在头上跟着动。
// 机位见 镜头/S15-吃下/镜头.ts；glow 用那里的 innerGlow。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { joinTextures, pixelTexture } from '../../角色/像素箱.ts';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { beatPulse, hitPulse } from '../../手书/节拍.ts';
import { sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import { Fruit, JuiceBurst, LightMotes } from '../神果.tsx';
import { fleshSkin, tileCount, tileOf } from '../肉皮.ts';
import { blendHex, makeVoxels, noise3, texelHex } from '../像素体.ts';

import carvedPumpkin from 'asset:贴图/雪原方块/carved_pumpkin';
import pumpkinSide from 'asset:贴图/雪原方块/pumpkin_side';
import pumpkinTop from 'asset:贴图/雪原方块/pumpkin_top';

const m = 1 / 16, n = 16, px = (10 * m) / n;
const green: readonly [number, number, number] = [0.12, 1, 0.42], violet: readonly [number, number, number] = [0.72, 0.16, 1];
const carved = (image: Png, x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && ((texelHex(image, x, y)! >> 16) & 255) < 0x50;
/** 左半边漏绿光，右半边漏紫光，嘴当中混起来 */
const mixAt = (x: number, y: number) => clamp01((x - 7.5 + (hash2(x, y, 3) - 0.5) * 3) / 5 + 0.5);

const resources = () => {
  const face = png(carvedPumpkin), side = png(pumpkinSide), top = png(pumpkinTop);
  const light = new Uint8Array(48 * n * 4).fill(0);
  for (let y = 0; y < n; y++) for (let x = 0; x < 48; x++) {
    const i = (y * 48 + x) * 4;
    light[i + 3] = 255;
    if (x >= n || !carved(face, x, y)) continue;
    // 孔的边一格暗，当中近白
    const rim = !carved(face, x - 1, y) || !carved(face, x + 1, y) || !carved(face, x, y - 1) || !carved(face, x, y + 1);
    const c = blendHex(blendHex(0x2cff7a, 0xc040ff, mixAt(x, y)), 0xffffff, rim ? 0.08 : 0.55);
    light.set([c >> 16, (c >> 8) & 255, c & 255], i);
  }
  const pumpkin = new THREE.MeshStandardMaterial({ map: pixelTexture(joinTextures([face, side, top])), roughness: 1, emissive: '#ffffff', emissiveMap: pixelTexture({ w: 48, h: n, px: light }), emissiveIntensity: 0 });

  // 光柱：刻孔每条边往外拉成一片，离开脸越远越散越淡，分四截台阶
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const spread = (x: number, z: number, t: number): V3 => [(x - n / 2) * px * (1 + 0.5 * t), -5 * m - 0.004 - t * 1.25, 0.5 * m + (n / 2 + (z - n / 2) * (1 + 0.5 * t)) * px];
  const steps = 5;
  const sheet = (x0: number, z0: number, x1: number, z1: number, tint: number) => {
    for (let s = 0; s < steps; s++) {
      const base = pos.length / 3, k = 0.2 * (1 - s / steps) ** 1.7;
      for (const p of [spread(x0, z0, s / steps), spread(x1, z1, s / steps), spread(x1, z1, (s + 1) / steps), spread(x0, z0, (s + 1) / steps)]) {
        pos.push(...p);
        col.push(lerp(green[0], violet[0], tint) * k, lerp(green[1], violet[1], tint) * k, lerp(green[2], violet[2], tint) * k);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!carved(face, x, y)) continue;
    const z = n - y, tint = mixAt(x, y);
    if (!carved(face, x - 1, y)) sheet(x, z, x, z - 1, tint);
    if (!carved(face, x + 1, y)) sheet(x + 1, z, x + 1, z - 1, tint);
    if (!carved(face, x, y - 1)) sheet(x, z, x + 1, z, tint);
    if (!carved(face, x, y + 1)) sheet(x, z - 1, x + 1, z - 1, tint);
  }
  const beams = new THREE.BufferGeometry();
  beams.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  beams.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  beams.setIndex(idx);

  // 身后虚掉的地缝：几堆肉和一道冷光
  const wall = makeVoxels(), rough = noise3(17);
  for (let i = -16; i < 18; i++) for (let k = 0; k < 18; k++) {
    const [x, z] = [i * 0.25, k * 0.25];
    const deep = 1.9 + 0.9 * rough(x / 1.1, z / 1.1, 0) + 0.25 * Math.abs(x);
    for (let j = Math.floor(deep / 0.25); j < Math.floor(deep / 0.25) + 3; j++) wall.set(i, j, k, rough(x, z * 2, 7) > 0.2 ? tileOf.malignant : rough(x * 2, z, 3) > 0.25 ? tileOf.smooth : tileOf.primal);
  }
  return {
    pumpkin,
    beams,
    beam: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
    wall: wall.tileGeometry(0.25, [0, 0, 0], tileCount),
  };
};
let shared: ReturnType<typeof resources> | null = null;

const yaw = 52;
/** 主角自己的坐标（正面 −y，左手 +x）→ 舞台 */
const out = ([x, y, z]: V3): V3 => {
  const [c, s] = [Math.cos(rad(yaw)), Math.sin(rad(yaw))];
  return [x * c - y * s, x * s + y * c, z];
};
/** first、second 是两口落下的全片秒，glow 是南瓜里的光 0～1 */
export const EatingSet: React.FC<{ film: number; first: number; second: number; glow: number }> = ({ film, first, second, glow }) => {
  const r = useMemo(() => (shared ??= resources()), []);
  const flicker = glow * (0.85 + 0.3 * beatPulse(film, 3));
  r.pumpkin.emissiveIntensity = 2.6 * flicker;
  r.beam.color.setScalar(1.15 * flicker);
  // 咬：拍前送到嘴边、头往前一探，拍上合住，咬完退开一点
  const bite = (hit: number) => smoothstep(hit - 0.2, hit, film) * (film < hit ? 1 : Math.exp(-(film - hit) / 0.22));
  const near = Math.max(bite(first), bite(second)), hits = hitPulse(film, first, 0.13) + hitPulse(film, second, 0.13);
  const bites = film >= second ? 2 : film >= first ? 1 : 0;
  const a = sway(film), gap = lerp(0.36, 0.17, near), up = lerp(1.41, 1.45, near);
  const pose: React.ComponentProps<typeof SnowGolem>['pose'] = { roll: [a * 1.5, a * 1.5, a * 2], pitch: [2, 2, 3 + 9 * near - 5 * hits], left: { raise: 13 + 9 * near, swing: 103 + 6 * near }, right: { raise: 13 + 9 * near, swing: 103 + 6 * near }, squash: -0.015 * hits };
  const berry = out([-0.14, -0.3125 - gap, up + 0.012 * a]), flower = out([0.15, -0.3125 - gap - 0.01, up + 0.02 - 0.012 * a]);
  const mouthward = out([0, 1, 0.15]);
  return (
    <>
      <mesh geometry={r.wall} material={fleshSkin()} position={[0.4, 0, -0.6]} receiveShadow />
      <Ink id={5} weight={1} reach={2}>
        <SnowGolem at={[0, 0, 0]} yaw={yaw} pose={pose} materials={{ pumpkin: r.pumpkin }}>
          <mesh geometry={r.beams} material={r.beam} />
        </SnowGolem>
      </Ink>
      <Fruit kind="malgrum" at={berry} turn={[0, 6 * a, 0]} scale={0.29} bites={bites} glow={0.5 + 0.5 * hits} />
      <Fruit kind="pleasant" at={flower} turn={[14, -6 * a, 0]} scale={0.32} bites={bites} glow={0.5 + 0.5 * hits} ink={23} />
      {[first, second].map((hit, i) => (
        <React.Fragment key={i}>
          <JuiceBurst kind="malgrum" at={berry} dir={[-mouthward[0], -mouthward[1], 0.55]} hit={hit} film={film} scale={0.45} count={40 + i * 14} seed={i * 2 + 1} />
          <JuiceBurst kind="pleasant" at={flower} dir={[-mouthward[0] + 0.3, -mouthward[1], 0.8]} hit={hit} film={film} scale={0.45} count={34 + i * 14} seed={i * 2 + 2} />
        </React.Fragment>
      ))}
      <LightMotes kind="malgrum" at={[berry[0], berry[1], berry[2] - 0.12]} radius={0.2} height={0.6} film={film} count={18} grain={[0.006, 0.015]} strength={0.4 + glow} />
      <LightMotes kind="pleasant" at={[flower[0], flower[1], flower[2] - 0.12]} radius={0.2} height={0.6} film={film} count={18} grain={[0.006, 0.015]} strength={0.4 + glow} seed={3} />
    </>
  );
};
