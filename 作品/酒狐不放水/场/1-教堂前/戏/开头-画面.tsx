// 开头三镜自己的画面：两棵只在这里有的樱花树、花瓣雨，和从骨骼上长出来的几点光（门外那双眼睛、推开镡口那一闪、她的杖尖）。骨骼在纯数据那边拿不到，所以放在这儿。
import React from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32, rad, smoothstep01 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { vAdd, vMad, vScale } from '@库/特效/向量.ts';
import { GateTrees } from '../../../地点/教堂外/院口樱花.tsx';
import { foxBones, foxStance } from '../../../角色/酒狐骨骼.ts';
import { DoorLane } from '../../../特效/门光.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { PetalRain, type PetalRainPlan } from '../../../特效/花瓣雨.tsx';
import { Band } from '../../../特效/逐帧件.ts';
import type { Hue } from '../../../特效/颜色.ts';
import { foxBoneMatrix } from '../../../物品/双刀/握刀.tsx';
import { actionSec, foxStateAt } from '../全场.ts';
import { wandAt } from '../她的演出.ts';
import { charge, front } from './开头.ts';
import { airSpot, cue, foxSpot, inHall, shots } from './开头-走位.ts';
import { foxTake } from './开头-酒狐.ts';
import { laneOf, type FoxTake } from './开头-酒狐-共用.ts';
import { hallCut } from './殿内.ts';
import type { HallCut } from './殿内-共用.ts';
import { groundY, row } from './小工具.ts';

/** 雨下在酒狐站的那一片，一直下到能从教堂里看见的地方；第一镜里镜头到她脸上那几条线让开（哪几条由选中的那版定） */
const face: V3 = [foxSpot[0], foxSpot[1], foxSpot[2] + 1.4];
export const rainFor = (take: FoxTake): PetalRainPlan => ({
  x: [37.5, 53.5], y: [-112.5, -83], top: groundY + 8, floor: groundY, count: 1150, seed: 4021,
  clear: [...take.clear, { from: shots[1].cam(cue.open).pos, to: face, wide: 0.3 }],
  blast: { sec: cue.open, at: airSpot, front, dir: [0.12, -0.99, 0.02], speed: 24 },
});
const rain = rainFor(foxTake);

/** 她头上、上身上的一点（模型像素，原点是骨骼自己的轴）在场景里哪儿 */
const onFox = (t: number, bone: string, points: readonly V3[], seat = new THREE.Matrix4()): V3[] => {
  const s = foxStateAt(actionSec(t)), m = foxBoneMatrix(foxStance(s.loc, s.yaw, s.pose), foxBones(s.pose), bone).multiply(seat);
  return points.map((p) => new THREE.Vector3(...p).applyMatrix4(m).toArray() as V3);
};
/** 一颗小星：中心一点、横竖各一道细芒 */
const star = (at: V3, size: number, color: Rgb, alpha: number, across: V3): GlowItem[] => [
  new Glow(at, undefined, 0.34 * size, color, 0.5 * alpha, 0.2, 0.3), new Glow(at, undefined, 0.12 * size, color, alpha, 0.9, 0.3),
  new Glow(vMad(at, across, -size), vMad(at, across, size), 0.022 * size, color, alpha, 0.8, 0.3), new Glow(vMad(at, [0, 0, 1], -0.7 * size), vMad(at, [0, 0, 1], 0.7 * size), 0.022 * size, color, alpha, 0.8, 0.3),
];

/** 从教堂里望出去，树底下亮起两点：啪地亮，再稳住；亚波伦转过来对上的时候又亮一下 */
const amber: Rgb = [1, 0.62, 0.24], ember: Rgb = [1, 0.3, 0.12];
const eyes = (t: number, met: number): GlowItem[] => {
  const s = t - cue.lit;
  if (s <= 0 || t >= cue.yard) return [];
  const flare = Math.exp(-s * 9) + (t > met ? 0.6 * Math.exp(-(t - met) * 8) : 0), k = smoothstep01(clamp01(s / 0.05));
  // 两点比真眼睛分得开一点，不然隔着九十格糊成一颗
  return onFox(t, 'Head', [[2.7, 2, -3.7], [-2.7, 2, -3.7]]).flatMap((p) => { const wide = 0.12 + 0.6 * flare; return [new Glow(p, undefined, 0.062 * (1 + 0.8 * flare), amber, k, 0.9, 0.2), new Glow(p, undefined, 0.16 * (1 + 1.6 * flare), ember, 0.6 * k, 0, 0.2), new Glow(vMad(p, [1, 0, 0], -wide), vMad(p, [1, 0, 0], wide), 0.018 * (1 + flare), ember, 0.7 * k, 0.25, 0.2)]; });
};
/** 左胯那把鞘的鞘口，坐标同 酒狐.tsx 的 sheathAt */
const sheathSeat = new THREE.Matrix4().makeTranslation(-4.3, -2.7, -1.6).multiply(new THREE.Matrix4().makeRotationY(rad(-14))).multiply(new THREE.Matrix4().makeRotationX(rad(28))).multiply(new THREE.Matrix4().makeScale(1.15, 1.15, 1.15));
const click = (t: number): GlowItem[] => {
  const u = (t - cue.thumb) / 0.2;
  if (u <= 0 || u >= 1) return [];
  return star(onFox(t, 'UpperBody', [[0, 0, -1.4]], sheathSeat)[0]!, 0.42 * Math.sin(Math.PI * u ** 0.6), [0.62, 0.86, 1], 1 - u ** 2, [1, 0, 0]);
};
/** 杖尖：火星往尖上收 */
const tip = (t: number): GlowItem[] => {
  const k = charge(t);
  if (k <= 0) return [];
  const { tip: at, axis } = wandAt(t), beat = 1 + 0.12 * Math.sin(t * 74), w = (0.1 + 0.3 * k) * beat;
  const sparks = row(18, (i): GlowItem | null => {
    const r = mulberry32(9300 + i * 13), born = cue.point + 0.42 * r(), life = 0.16 + 0.12 * r(), u = (t - born) / life;
    if (u <= 0 || u >= 1) return null;
    const a = r() * Math.PI * 2, h = r() * 2 - 1, far = (0.7 + 0.8 * r()) * (1 - u) ** 1.4, d: V3 = [Math.cos(a) * Math.sqrt(1 - h * h), Math.sin(a) * Math.sqrt(1 - h * h), h];
    return new Glow(vMad(at, d, far), vMad(at, d, far + 0.16 * (1 - u) + 0.03), 0.02, ember, Math.sin(Math.PI * u), 0.4, 0.2);
  }).filter((x): x is GlowItem => x !== null);
  return [new Glow(at, undefined, w * 2.6, [1, 0.16, 0.08], 0.5 * k, 0, 0.3), new Glow(at, undefined, w, [1, 0.42, 0.14], 0.95 * k, 0.75, 0.3), new Glow(vAdd(at, vScale(axis, -0.5 * k)), at, 0.05 * k, ember, 0.7 * k, 0.4, 0.1), ...sparks];
};
/** 现身那一下杖横着抡过来，杖头划过的地方留一道暗红 */
const crimson: Hue = { core: [1, 0.86, 0.8], body: [1, 0.2, 0.2], edge: [0.55, 0, 0.1] };
const swept = { from: cue.open + 0.005, to: cue.open + 0.13 } as const;
const sweep = (t: number): Ribbon[] => {
  if (t <= swept.from + 0.01 || t >= swept.to + 0.22) return [];
  const burn = clamp01((t - swept.to) / 0.22), poses = row(15, (i) => wandAt(lerp(swept.from, Math.min(t, swept.to), i / 14)));
  return [new Band(poses.map((w) => lerpV(w.tail, w.tip, 0.86)), poses.map((_, i) => 0.3 * (i / 14) ** 0.6), 'blade', crimson, 1 - burn ** 2, 921, 1.2, undefined)];
};
/** hall 教堂里那一镜用哪一版（核对段换着放） */
export const Extra: React.FC<{ t: number; hall?: HallCut }> = ({ t, hall = hallCut }) => {
  if (t >= cue.end) return null;
  const glow = [...eyes(t, hall.met), ...click(t), ...tip(t)], bands = sweep(t), lane = t < cue.hall && !inHall(t) ? laneOf(foxTake, t) : undefined;
  return (
    <>
      <GateTrees />
      {lane && <DoorLane light={lane} />}
      {/* 教堂里望出去，雨压到比眼光暗；门外那一镜贴着镜头过的先缩没，不糊脸 */}
      <PetalRain plan={rain} sec={t} light={inHall(t) ? hall.rain ?? 0.3 : 1} near={t < cue.yard ? [0.8, 1.7] : [2, 4.4]} />
      {glow.length > 0 && <GlowQuads items={glow} />}
      {bands.length > 0 && <StreamRibbons items={bands} sec={t} />}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
