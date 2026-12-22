// S15 侧面大特写：两条枝条手把怡人花和阴郁果举到南瓜嘴边，第 1、3 拍各咬一口，绿光紫光从刻孔里漏出来，一口比一口亮。
// 主角用 角色/雪傀儡.tsx。这一镜刻孔要整个亮起来：洞里浮一层发光的像素，形状照刻孔，藏在外皮以下，不是贴在外面。
// 光柱照刻孔的轮廓往外拉，三个孔各朝一边散（左眼往上、右眼斜上、嘴往下），不从别的孔前面过，脸上的形状才看得清。
// 机位见 镜头/S15-吃下/镜头.ts；glow 用那里的 innerGlow。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { carvingAt } from '../../角色/南瓜.ts';
import { SnowGolem, type PumpkinGlow } from '../../角色/雪傀儡.tsx';
import { beatPulse, hitPulse } from '../../手书/节拍.ts';
import { sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import { Fruit, JuiceBurst, LightMotes } from '../神果.tsx';
import { beatIn, perform, type Cue } from '../戏.ts';
import { fleshSkin, tileCount, tileOf } from '../肉皮.ts';
import { makeVoxels, noise3 } from '../像素体.ts';

const m = 1 / 16, n = 16, px = (10 * m) / n;
type Tint = readonly [number, number, number];
const green: Tint = [0.05, 1, 0.3], violet: Tint = [0.62, 0.08, 1];
const carved = (x: number, y: number) => carvingAt(x, y) !== null;
/** 左半边漏绿光，右半边漏紫光，嘴当中混起来 */
const mixAt = (x: number, y: number) => (y > 8 ? clamp01((x - 7.5 + (hash2(x, y, 3) - 0.5) * 3) / 5 + 0.5) : x < 8 ? 0 : 1);
const tinted = (t: number, white: number, k: number): Tint => [0, 1, 2].map((c) => lerp(lerp(green[c]!, violet[c]!, t), 1, white) * k) as unknown as Tint;
/** 三个孔的光各往哪边散：每往前 1 米，往旁边、往上走几米 */
const aimOf = (x: number, y: number): readonly [number, number] => (y > 8 ? [0, -0.42] : x < 8 ? [-0.1, 0.95] : [0.12, 0.4]);

const resources = () => {
  // 孔里那层光：外皮往里一个像素，靠边的像素是纯色，当中发白
  const core = { pos: [] as number[], col: [] as number[], idx: [] as number[] };
  const beam = { pos: [] as number[], col: [] as number[], idx: [] as number[] };
  const quad = (to: typeof core, corners: readonly V3[], colors: readonly Tint[]) => {
    const base = to.pos.length / 3;
    corners.forEach((p, i) => (to.pos.push(...p), to.col.push(...colors[i]!)));
    to.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const foot = 0.1 * m;
  const steps = 6, long = 1.1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!carved(x, y)) continue;
    const z = n - y, tint = mixAt(x, y);
    const shut = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([i, j]) => !carved(x + i!, y + j!)).length;
    const c = tinted(tint, shut === 0 ? 0.8 : shut === 1 ? 0.3 : 0.04, shut === 0 ? 1.5 : 1);
    const deep = -5 * m + 0.9 * px;
    quad(core, [[(x - n / 2) * px, deep, foot + (z - 1) * px], [(x + 1 - n / 2) * px, deep, foot + (z - 1) * px], [(x + 1 - n / 2) * px, deep, foot + z * px], [(x - n / 2) * px, deep, foot + z * px]], [c, c, c, c]);
    const [aside, rise] = aimOf(x, y), middle = y > 8 ? [8, 5] : [x < 8 ? 4 : 12, 11];
    const at = (px0: number, z0: number, t: number): V3 => [(px0 - n / 2 + (px0 - middle[0]!) * 0.35 * t) * px + aside * long * t, -5 * m - 0.004 - long * t, foot + (z0 + (z0 - middle[1]!) * 0.35 * t) * px + rise * long * t];
    const sheet = (x0: number, z0: number, x1: number, z1: number) => {
      for (let s = 0; s < steps; s++) {
        // 出洞口的一小段淡，先看清孔；再往外一档档散掉
        const k = 0.17 * (s === 0 ? 0.35 : (1 - s / steps) ** 1.5), tone = tinted(tint, 0, k);
        quad(beam, [at(x0, z0, s / steps), at(x1, z1, s / steps), at(x1, z1, (s + 1) / steps), at(x0, z0, (s + 1) / steps)], [tone, tone, tone, tone]);
      }
    };
    if (!carved(x - 1, y)) sheet(x, z, x, z - 1);
    if (!carved(x + 1, y)) sheet(x + 1, z, x + 1, z - 1);
    if (!carved(x, y - 1)) sheet(x, z, x + 1, z);
    if (!carved(x, y + 1)) sheet(x, z - 1, x + 1, z - 1);
  }
  const built = ({ pos, col, idx }: typeof core) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  };

  // 身后虚掉的地缝：几堆肉和一道冷光
  const wall = makeVoxels(), rough = noise3(17);
  for (let i = -16; i < 18; i++) for (let k = 0; k < 18; k++) {
    const [x, z] = [i * 0.25, k * 0.25];
    const deep = 1.9 + 0.9 * rough(x / 1.1, z / 1.1, 0) + 0.25 * Math.abs(x);
    for (let j = Math.floor(deep / 0.25); j < Math.floor(deep / 0.25) + 3; j++) wall.set(i, j, k, rough(x, z * 2, 7) > 0.2 ? tileOf.malignant : rough(x * 2, z, 3) > 0.25 ? tileOf.smooth : tileOf.primal);
  }
  return {
    core: built(core),
    beams: built(beam),
    lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }),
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
/** near 是果子离嘴多近（负的是举远），nod 低头几度，tilt 往左歪几度 */
type EatPose = { near: number; nod: number; tilt: number; squash: number; spread: number };
const chomp = { lead: 0.14, wind: 0, over: 0.12 }, loose = { lead: 0.14, soft: true };
/** 第 1 拍咬一口，扯开，一下一下地嚼（和 镜头.ts 的 chews 对着），往后一仰蓄足了，第 3 拍整个头砸上去咬第二口，第 4 拍光从里头冲出来，头往后仰、手撒开 */
const eating: readonly Cue<EatPose>[] = [
  [1, { near: 0.8, nod: 7 }, { lead: 0.3, wind: 0.3, over: 0 }],
  [1.45, { near: -0.1, nod: -7, tilt: -4 }, { lead: 0.32, soft: true }],
  [1.7, { nod: 6, tilt: 5, squash: -0.05 }, chomp],
  [1.84, { nod: -1, squash: 0.015 }, loose],
  [2, { nod: 7, tilt: -5, squash: -0.06 }, chomp],
  [2.18, { nod: -1, squash: 0.015 }, loose],
  [2.35, { nod: 6, tilt: 4, squash: -0.05 }, chomp],
  [2.74, { near: -0.55, nod: -16, tilt: 0, squash: 0.03 }, { lead: 0.32, soft: true }],
  [3, { near: 1.2, nod: 12, squash: -0.04 }, { lead: 0.16, wind: 0, over: 0 }],
  [3.4, { near: 0.35, nod: -2, squash: 0 }, { lead: 0.28, soft: true }],
  [3.6, { nod: 6, tilt: -5, squash: -0.05 }, chomp],
  [4, { near: -0.5, nod: -17, tilt: 3, squash: 0.04, spread: 1 }, { lead: 0.3, wind: 0.2, over: 0.1 }],
];
/** start 是第 1 拍；first、second 是两口落下的全片秒；glow 是南瓜里的光 0～1 */
export const EatingSet: React.FC<{ film: number; start: number; first: number; second: number; glow: number }> = ({ film, start, first, second, glow }) => {
  const r = useMemo(() => (shared ??= resources()), []);
  const flicker = glow * (0.85 + 0.3 * beatPulse(film, 3));
  r.beam.color.setScalar(1.2 * flicker);
  r.lit.color.setScalar(0.03 + 1.9 * flicker);
  const { near, nod, tilt, squash, spread } = perform<EatPose>({ near: 0.2, nod: 0, tilt: 0, squash: 0, spread: 0 }, eating, beatIn(film, start));
  // 第二口比第一口猛一倍多：头砸下去更深，汁溅得更多更远
  const hits = 0.7 * hitPulse(film, first, 0.13) + 1.8 * hitPulse(film, second, 0.15);
  const bites = film >= second ? 2 : film >= first ? 1 : 0;
  const a = sway(film), gap = lerp(0.36, 0.17, near), up = lerp(1.41, 1.45, near);
  const pose: React.ComponentProps<typeof SnowGolem>['pose'] = { roll: [a * 0.6, a * 0.6 + tilt * 0.3, a + tilt], pitch: [2, 2 + 0.2 * nod, 3 + nod - 3 * hits], left: { raise: 13 + 9 * near, swing: 103 + 6 * near - 16 * spread }, right: { raise: 13 + 9 * near, swing: 103 + 6 * near - 16 * spread }, squash: squash - 0.015 * hits };
  const berry = out([-0.14, -0.3125 - gap, up + 0.012 * a]), flower = out([0.15, -0.3125 - gap - 0.01, up + 0.02 - 0.012 * a]);
  const mouthward = out([0, 1, 0.15]);
  // 画面左边那只眼绿、右边紫：迎面看，画面左边是它的右眼
  const lit = 0.05 + 0.5 * flicker;
  const light: PumpkinGlow = { right: { k: lit, color: '#4dff8e' }, left: { k: lit, color: '#b45cff' }, mouth: { k: lit * 0.9, color: '#e6ffd8' }, crack: { k: 0.12 * flicker, color: '#c98bff' } };
  return (
    <>
      <mesh geometry={r.wall} material={fleshSkin()} position={[0.4, 0, -0.6]} receiveShadow />
      <Ink id={5} weight={1} reach={2}>
        <SnowGolem at={[0, 0, 0]} yaw={yaw} pose={pose} hurt={{ crack: true, bite: true }} gain={0.95} hold={0.85} glow={light}>
          <mesh geometry={r.core} material={r.lit} />
          <mesh geometry={r.beams} material={r.beam} />
        </SnowGolem>
      </Ink>
      <Fruit kind="malgrum" at={berry} turn={[0, 6 * a, 0]} scale={0.29} bites={bites} glow={0.5 + 0.5 * hits} />
      <Fruit kind="pleasant" at={flower} turn={[14, -6 * a, 0]} scale={0.32} bites={bites} glow={0.5 + 0.5 * hits} ink={23} />
      {[first, second].map((hit, i) => (
        <React.Fragment key={i}>
          <JuiceBurst kind="malgrum" at={berry} dir={[-mouthward[0] + 0.25, -mouthward[1], -0.1]} wide={0.75} hit={hit} film={film} scale={0.36 + 0.34 * i} count={30 + i * 70} seed={i * 2 + 1} />
          <JuiceBurst kind="pleasant" at={flower} dir={[-mouthward[0] + 0.7, -mouthward[1], 0.2]} wide={0.75} hit={hit} film={film} scale={0.36 + 0.34 * i} count={26 + i * 60} seed={i * 2 + 2} />
        </React.Fragment>
      ))}
      <LightMotes kind="malgrum" at={[berry[0], berry[1], berry[2] - 0.12]} radius={0.2} height={0.6} film={film} count={18} grain={[0.006, 0.015]} strength={0.4 + glow} />
      <LightMotes kind="pleasant" at={[flower[0], flower[1], flower[2] - 0.12]} radius={0.2} height={0.6} film={film} count={18} grain={[0.006, 0.015]} strength={0.4 + glow} seed={3} />
    </>
  );
};
