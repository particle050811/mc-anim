// 基地两场共用的画布：天、基地整座、机位、屏幕 AO，孩子放在场景坐标里（x 东、y 北、z 上）。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { BaseSky, moods, type Mood } from '../../地点/基地/光景.tsx';
import { BaseScene, type BaseLight } from '../../地点/基地/场景.tsx';

export const page = { width: 1280, height: 720 } as const;
const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  placeCamera(useThree().camera as THREE.PerspectiveCamera, rig, page.width / page.height, { near: 0.05, far: 4000 });
  return null;
};
export const BaseCanvas: React.FC<{ rig: Cam; mood: Mood; sec: number; light?: BaseLight; exposure?: number; fusion?: number; mirror?: boolean; /** 换掉这种天色现成的天和太阳 */ sky?: React.ReactNode; children?: React.ReactNode }> = ({ rig, mood, sec, light, exposure, fusion, mirror = false, sky, children }) => (
  <AbsoluteFill>
    <ThreeCanvas width={page.width} height={page.height} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
      {sky ?? <BaseSky mood={mood} eye={rig.pos} exposure={exposure} />}
      <Rig rig={rig} />
      <ScreenAo />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <BaseScene sec={sec} light={light ?? moods[mood].light} mirror={mirror} fusion={fusion} />
        {children}
      </group>
    </ThreeCanvas>
  </AbsoluteFill>
);
