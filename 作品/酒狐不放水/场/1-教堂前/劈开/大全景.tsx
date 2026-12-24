// 从维度外面看：整块下界漂在星空里，被一刀切成两半，慢慢错开。这一镜的天、灯、地全是自己的，场景里只有地上的痕迹、断柱和碎渣跟过来，别的都不画。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { SelfLightLayer } from '@engine/light/环境部件.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { baseLight } from '../../../地点/基地/材质.ts';
import { WorldHalf } from '../../../地点/下界剖面/剖面.tsx';
import { carried, type HalfPose } from '../../../地点/下界剖面/姿态.ts';
import { slab } from '../../../地点/下界剖面/体素.ts';
import type { SlabLook } from '../../../地点/下界剖面/材质.ts';
import { buildUnderground } from '../地下洞.ts';
import { hellUniforms } from '../../../地点/教堂外/地狱天.ts';
import { GroundMarks } from '../../../特效/地痕.tsx';
import { Pillars } from '../../../特效/柱群.tsx';
import { marks, pillars } from '../全场.ts';
import { SkyShell, smallShell } from './天壳.tsx';
import { cosmicClock, galaxyAt, openAt, outsidePose, outsideSpan } from '../戏/世界斩.ts';
import { LavaFalls } from './岩浆瀑.tsx';
import { rubbleCarry, VoidDome } from './裂开的世界.tsx';
import { Shards, type Shard } from './碎块.tsx';

const cutY = -slab.cutZ;
/** 天壳上的颜色照站在场地里看出去的那样贴 */
const skyEye: V3 = [40, cutY, slab.y1 + 2];
/** 刀口的亮边：每半边断面的四条棱，刚切开最亮，慢慢凉下去 */
const rimLines = (pose: HalfPose, heat: number): GlowItem[] => {
  const [w, e, lo, hi] = [slab.x0, slab.x1, slab.y0, slab.y1], at = (x: number, z: number) => carried([x, cutY, z], pose);
  const line = (a: V3, b: V3, k: number): GlowItem[] => [{ a, b, w: 0.34, color: [0.62, 0.80, 1], alpha: 0.95 * k * heat, hot: 1 }, { a, b, w: 1.7, color: [0.22, 0.42, 1], alpha: 0.34 * k * heat, hot: 0 }];
  return [...line(at(w, lo), at(w, hi), 1), ...line(at(w, hi), at(e, hi), 0.8), ...line(at(w, lo), at(e, lo), 0.55)];
};
/** 从刀口崩出去的碎石，在两半之间和前面漂开 */
const shardStates = ['minecraft:netherrack', 'minecraft:netherrack', 'minecraft:netherrack', 'minecraft:blackstone', 'minecraft:bedrock', 'minecraft:magma_block', 'minecraft:nether_gold_ore'] as const;
const loose = Array.from({ length: 560 }, (_, i) => {
  const r = mulberry32(4000 + i * 13), s = r() < 0.5 ? 1 : -1, big = r() ** 7;
  return { state: shardStates[Math.floor(r() * shardStates.length)]!, from: [slab.x0 - 6 + r() ** 1.5 * 230, cutY + s * 1.5, slab.y0 + r() * 126] as V3, v: [-(2 + r() * 13), s * (r() * 13 - 2), (r() - 0.42) * 8] as V3, turn: [r() * 6, r() * 6, r() * 6] as V3, spin: [(r() - 0.5) * 1.6, (r() - 0.5) * 1.6, (r() - 0.5) * 1.6] as V3, size: 0.45 + 2.6 * big };
});
/** 镜头倒退着从旁边擦过去的几块大的：写它们那时在哪（东西、离中线、离镜头高低），多大 */
const passing = ([[-84, 13, 5, 4.4, 0], [-97, -11, -6, 3.2, 3], [-112, 9, -9, 5.4, 5], [-128, -16, 8, 6.5, 0], [-146, 21, 3, 4.2, 4], [-160, -12, -12, 3.4, 3], [-184, 17, 14, 5.2, 0], [-206, -23, -5, 6.2, 5], [-228, 12, -15, 3.0, 4]] as const).map(([x, y, z, size, kind], i) => ({ state: shardStates[kind]!, x, y, z, size, seed: i * 1.7 }));
const shardsAt = (t: number): Shard[] => {
  // 先冲出去，再越漂越慢
  const age = Math.max(0, t - openAt), go = 2.2 * (1 - Math.exp(-age / 2.2)), since = t - outsideSpan[0];
  return [
    ...loose.map((p) => ({ state: p.state, at: [p.from[0] + p.v[0] * go, p.from[1] + p.v[1] * go, p.from[2] + p.v[2] * go] as V3, turn: [p.turn[0] + p.spin[0] * age, p.turn[1] + p.spin[1] * age, p.turn[2] + p.spin[2] * age] as V3, size: p.size })),
    ...passing.map((p) => {
      // 高低跟着镜头路过那一刻的高度
      const near = lerp(-46, 34, clamp01((-64 - p.x) / 266) ** 1.6);
      return { state: p.state, at: [p.x - 5 * since, cutY + p.y + Math.sign(p.y) * 2.4 * since, near + p.z + 0.8 * since] as V3, turn: [p.seed + since * 0.5, p.seed * 2 + since * 0.35, p.seed * 3 - since * 0.4] as V3, size: p.size };
    }),
  ];
};

export const Outside: React.FC<{ t: number; church: React.ReactNode }> = ({ t, church }) => {
  const clock = cosmicClock(t), since = t - openAt, carry = rubbleCarry(t, true), poses = { north: outsidePose('north', t), south: outsidePose('south', t) }, heat = 0.30 + 0.9 * Math.exp(-since / 0.9);
  const look: SlabLook = { sec: t, cosmicSec: clock * 5, reveal: 0, bare: 1.6, cover: 1, sear: 0.06, exterior: 0.62, red: 1.7, haze: 0.0004 };
  // 这一镜不画 天光.tsx，地狱天的那几个数自己给：火光照着、沾一点星空的冷
  hellUniforms.hellMood.value.set(0, 0.75, 0.22, t);
  baseLight.block.value = 2;
  baseLight.glow.value = 1;
  baseLight.floor.value = 0.1;
  const key = useMemo(() => new THREE.Vector3(-0.62, 0.55, 0.56).multiplyScalar(420).add(new THREE.Vector3(60, 7, 120)), []);
  return (
    <>
      <SelfLightLayer k={0.08} />
      <VoidDome aim={galaxyAt(t)} />
      <directionalLight color="#fff0ec" intensity={3.4} position={key} castShadow shadow-mapSize={[4096, 4096]} shadow-camera-left={-300} shadow-camera-right={300} shadow-camera-top={220} shadow-camera-bottom={-220} shadow-camera-near={1} shadow-camera-far={900} shadow-normalBias={0.9} />
      <hemisphereLight args={['#a9a8ff', '#6a3038', 0.75]} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <WorldHalf side="north" wide pose={poses.north} look={look} cave={buildUnderground}>{church}<LavaFalls side="north" since={since} sec={t} /><SkyShell side="north" shape={smallShell} eye={skyEye} heat={heat} /></WorldHalf>
        <WorldHalf side="south" wide pose={poses.south} look={look} cave={buildUnderground}><LavaFalls side="south" since={since} sec={t} /><SkyShell side="south" shape={smallShell} eye={skyEye} heat={heat} /></WorldHalf>
        <GroundMarks items={marks} sec={t} carry={carry} />
        <Pillars items={pillars} sec={t} to={skyEye} link={0} carry={carry} />
        <Shards items={shardsAt(t)} />
        <GlowQuads items={[...rimLines(poses.north, heat), ...rimLines(poses.south, heat)]} />
      </group>
    </>
  );
};
