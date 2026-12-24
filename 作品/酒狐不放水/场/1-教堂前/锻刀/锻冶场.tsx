// 界面后面的景：基地崖顶的锻冶场，夜里，冶炼炉烧着，正中一座神匠锻铸之砧，金属面是无尽块，和四界篇锻长弓的是同一座（库/物品/匠魂工坊构件.tsx）。
// 只当背景，界面开着的时候压暗、虚掉；每落一件部件炉火跟着亮一下。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { fovToLens, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, lerpV, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Machine } from '@库/物品/匠魂工坊构件.tsx';
import { animated } from '@库/物品/无尽动图.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import infinityBlock from 'asset:贴图/天陨/无尽块';
import { level } from '../../../地点/基地/布局.ts';
import { BaseSky } from '../../../地点/基地/光景.tsx';
import { BaseScene } from '../../../地点/基地/场景.tsx';
import { openAt } from './时刻.ts';
import { strikeAtTable } from './工具台.tsx';

const floor = level.court + 1;
/** 锻铸之砧占的那一格（场景坐标，x 东、y 北、z 上） */
const table: V3 = [19.5, 9.5, floor];
const infinityBlockAt = animated(infinityBlock);

const cam = (pos: V3, tgt: V3, fov: number, roll = 0): Cam => ({ pos, tgt, lens: fovToLens(fov, 16 / 9), roll });
/** 镜头从西南角的砂轮边往里推：前面是锻铸之砧，后面是烧着的冶炼炉和浇铸台 */
const rigAt = (t: number): Cam => {
  const k = easeInOutCubic((t - openAt + 0.5) / 1.1);
  return cam([...lerpV([16.9, 7, floor + 1.95] as V3, [17.55, 7.5, floor + 1.6] as V3, k)], [...lerpV([20, 9.5, floor + 1] as V3, [20.2, 9.6, floor + 1.05] as V3, k)], 48);
};

/** 炉口、锻铸之砧上飘起来的火星 */
const embers = (t: number, heat: number): GlowItem[] => {
  const rand = mulberry32(5261), out: GlowItem[] = [];
  for (let i = 0; i < 220; i++) {
    const near = i < 70, x = near ? table[0] + (rand() - 0.5) * 1.5 : 18 + rand() * 7.5, y = near ? table[1] + (rand() - 0.5) * 1.5 : 8 + rand() * 6, rise = 0.3 + 0.75 * rand(), u = mod(rand() + t * rise * 0.42, 1), z = floor + (near ? 1 : 0.1) + u * (near ? 1.6 : 3.6), sway = 0.16 * Math.sin(u * 7 + i), size = 0.006 + 0.014 * rand() ** 3;
    out.push({ a: [x + sway, y, z], b: [x + sway + 0.01, y, z + 0.05 + 0.05 * rand()], w: size, color: i % 5 === 0 ? [0.5, 0.86, 1] : [1, 0.42 + 0.3 * rand(), 0.12], alpha: Math.sin(Math.PI * u) * (0.7 + heat), hot: 0.4 });
  }
  return out;
};

const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  placeCamera(useThree().camera as THREE.PerspectiveCamera, rig, 16 / 9, { near: 0.05, far: 4000 });
  return null;
};
export const Smithy: React.FC<{ t: number }> = ({ t }) => {
  const heat = strikeAtTable(t), flicker = 1 + 0.08 * Math.sin(t * 23) + 0.06 * Math.sin(t * 13.7 + 1), lit = smoothstep(openAt - 0.4, openAt + 0.1, t), rig = rigAt(t);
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
          <GlowQuads items={embers(t, heat)} nearFade={[0.15, 0.5]} />
        </group>
        <Machine kind="toolforge" at={[table[0], table[2] + 0.5, -table[1]]} metal={infinityBlockAt(t)} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
