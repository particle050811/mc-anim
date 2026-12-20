import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { CheckCanvas, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { FlightFog, FlightRig, FlightSky, overworldShadowFar } from '../../地点/主世界/飞行镜头.tsx';
import { SUN_OW_DIR } from '../../地点/主世界/主世界日向.ts';
import { origin, viewAt } from './机位.ts';

const noCuts: LandmarkCutout[] = [];
const Landscape: React.FC<{ view: ReturnType<typeof viewAt> }> = ({ view }) => {
  const { width, height } = useVideoConfig();
  const { cam, far, pack } = view;
  const terrain = useImportedTerrain(pack, noCuts);
  if (!terrain) return null;
  if (terrain.origin.some((x, i) => x !== origin[i])) throw new Error(`${pack} 与核对机位的原点不符`);
  return (
    <CheckCanvas width={width} height={height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
      <FlightFog visibility={far} far={far} />
      <FlightRig c={cam} />
      <ScreenAo />
      <ZUp>
        <FlightSky camPos={cam.pos} shadow={{ shadowFar: overworldShadowFar(far), aboveGround: cam.pos[2]! - cam.tgt[2]! }} />
        <VoxelWorld worldKey={terrain.key} source={terrain.source} center={cam.pos} pixel={LevelParams.视频.pixel} far={far} heightRange={terrain.heightRange} shadowLightDir={SUN_OW_DIR} />
      </ZUp>
    </CheckCanvas>
  );
};

const Picture: React.FC = () => {
  const view = viewAt(useCurrentSec());
  return <AbsoluteFill>
    <Landscape key={view.pack} view={view} />
    <div style={{ position: 'absolute', left: 28, bottom: 26, fontFamily: 'sans-serif', color: 'white', background: 'rgba(9,22,28,0.78)',
      padding: '10px 16px', borderLeft: `4px solid ${view.source ? '#ffce7a' : '#8de2c6'}`, display: 'flex', alignItems: 'center', gap: 14 }}>
      <span style={{ fontSize: 16, fontWeight: 600 }}>{view.source ? '原存档' : 'Voxy SeedGen'}</span>
      <span style={{ fontSize: 16, opacity: 0.75 }}>0{view.index + 1}</span>
      <span style={{ fontSize: 19, fontWeight: 600 }}>{view.name}</span>
    </div>
  </AbsoluteFill>;
};
export default Picture;
