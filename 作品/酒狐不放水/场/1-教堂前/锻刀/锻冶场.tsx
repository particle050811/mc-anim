// 基地崖顶的锻冶场，夜里，冶炼炉烧着，正中一座神匠锻铸之砧，金属面是无尽块，和四界篇锻长弓的是同一座（库/物品/匠魂工坊构件.tsx）。
// 合成段最后一小节半切到这里，刚合成好的锻造台先落地，四个锭再砸在砧面上（落锭.ts）；界面打开以后只当背景，压暗、虚掉，每落一件部件炉火跟着亮一下。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Machine } from '@库/物品/匠魂工坊构件.tsx';
import { animated } from '@库/物品/无尽动图.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import infinityBlock from 'asset:贴图/天陨/无尽块';
import { BaseSky } from '../../../地点/基地/光景.tsx';
import { BaseScene } from '../../../地点/基地/场景.tsx';
import { floor, ingotPose, ingotThick, landing, landingGlows, rigAt, table, tablePose } from './落锭.ts';
import { ingotSprite } from './部件图.ts';
import { openAt } from './时刻.ts';
import { strikeAtTable } from './工具台.tsx';

const infinityBlockAt = animated(infinityBlock);

/** 炉口、锻铸之砧上飘起来的火星 */
const embers = (t: number, heat: number): GlowItem[] => {
  const rand = mulberry32(5261), out: GlowItem[] = [];
  for (let i = 0; i < 220; i++) {
    const near = i < 70, x = near ? table[0] + (rand() - 0.5) * 1.5 : 18 + rand() * 7.5, y = near ? table[1] + (rand() - 0.5) * 1.5 : 8 + rand() * 6, rise = 0.3 + 0.75 * rand(), u = mod(rand() + t * rise * 0.42, 1), z = floor + (near ? 1 : 0.1) + u * (near ? 1.6 : 3.6), sway = 0.16 * Math.sin(u * 7 + i), size = 0.006 + 0.014 * rand() ** 3;
    out.push({ a: [x + sway, y, z], b: [x + sway + 0.004, y, z + 0.012 + 0.02 * rand()], w: size, color: i % 5 === 0 ? [0.5, 0.86, 1] : [1, 0.42 + 0.3 * rand(), 0.12], alpha: Math.sin(Math.PI * u) * (0.55 + 0.6 * Math.min(1, heat)), hot: 0.4 });
  }
  return out;
};

const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  placeCamera(useThree().camera as THREE.PerspectiveCamera, rig, 16 / 9, { near: 0.05, far: 4000 });
  return null;
};
const ingots = [0, 1, 2, 3] as const;
const Smithy: React.FC<{ t: number }> = ({ t }) => {
  const hit = landing(t), heat = strikeAtTable(t) + 0.9 * hit, flicker = 1 + 0.08 * Math.sin(t * 23) + 0.06 * Math.sin(t * 13.7 + 1), lit = 0.5 + 0.5 * smoothstep(openAt - 0.4, openAt + 0.1, t), rig = rigAt(t), bench = tablePose(t);
  return (
    <AbsoluteFill>
      <ThreeCanvas width={1280} height={720} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
        <BaseSky mood="night" eye={rig.pos} exposure={1.15} />
        <Rig rig={rig} />
        <ScreenAo />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <BaseScene sec={t} light={{ block: 2.1, glow: 1.7, floor: 0.02 }} />
          <pointLight position={[table[0], table[1], floor + 1.7]} color="#8fe6ff" intensity={2.4 * lit + 5 * heat} distance={6} decay={1.6} />
          <pointLight position={[23.4, 8.7, floor + 1.5]} color="#ff7a2a" intensity={(9 + 10 * heat) * flicker} distance={8} decay={1.5} />
          <pointLight position={[21.4, 11.2, floor + 2.6]} color="#ff9b4a" intensity={(4 + 6 * heat) * flicker} distance={7} decay={1.5} />
          {ingots.map((i) => {
            const pose = ingotPose(i, t);
            return pose && <group key={i} position={pose.at} quaternion={pose.turn} scale={[pose.size, pose.size, pose.size * ingotThick]}><ItemSprite layers={[{ tex: ingotSprite() }]} emissive={0.42} /></group>;
          })}
          <GlowQuads items={[...embers(t, heat), ...landingGlows(t)]} nearFade={[0.15, 0.5]} />
        </group>
        <group position={[table[0], table[2] + bench.up - 0.016 * hit, -table[1]]} rotation={[0, bench.turn, 0]} scale={[1 + 0.5 * bench.squash, 1 - bench.squash, 1 + 0.5 * bench.squash]}>
          <Machine kind="toolforge" at={[0, 0.5, 0]} metal={infinityBlockAt(t)} />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
/** 连四角压暗一起：合成段收尾和锻刀段开头画的是同一镜 */
export const SmithyShot: React.FC<{ t: number }> = ({ t }) => (
  <>
    <Smithy t={t} />
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse 78% 78% at 50% 54%, transparent 52%, rgba(4,2,10,0.86) 100%)' }} />
  </>
);
