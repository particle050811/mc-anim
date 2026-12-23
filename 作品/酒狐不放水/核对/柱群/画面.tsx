// 柱群核对的画面：天、灯、泛光和教堂前那一场同一套，地上换成一块素基岩色，酒狐站在旁边当比例尺。
import { ThreeCanvas } from '@remotion/three';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { V3 } from '@engine/core/坐标.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxPoses } from '../../角色/酒狐姿势.ts';
import { Pillars } from '../../特效/柱群.tsx';
import { pillarLights, pillarPuffs, type Pillar, type PillarBreak } from '../../特效/柱群项.ts';

const styles: readonly PillarBreak[] = ['slice', 'burst', 'pierce', 'topple', 'split', 'dice'];
const items: readonly Pillar[] = styles.map((style, i) => ({ at: [(i - 2.5) * 4.6, 0, 0], riseAt: 0, chips: [0.7], breakAt: 1, breakDir: [0.86, 0.5, 0], style, seed: i + 1 }));
const puffs = pillarPuffs(items);
const Rig: React.FC = () => {
  const { camera, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = fieldExposure;
  placeCamera(camera as THREE.PerspectiveCamera, { pos: [1.5, -19, 5.2], tgt: [0.6, 0, 1.2], lens: fovToLens(44, 16 / 9), roll: 0 }, 16 / 9, { near: 0.05, far: 4000 });
  return null;
};
export default () => {
  const t = useCurrentSec(), herAt: V3 = [0, 9, 4];
  return (
    <AbsoluteFill>
      <ThreeCanvas width={1280} height={720} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
        <FieldSky sec={t} ember={0.5} />
        <Rig />
        <NightfallBloom />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <mesh receiveShadow position={[0, 0, -0.01]}><planeGeometry args={[400, 400]} /><meshStandardMaterial color="#4b4b4b" roughness={1} /></mesh>
          <Pillars items={items} sec={t} to={herAt} />
          <DustPuffs puffs={puffs} sec={t} />
          <FightingFox loc={[13.6, 0, 0]} yaw={90} pose={foxPoses.guard} />
          <FxLightPool lights={pillarLights(items, t)} />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
