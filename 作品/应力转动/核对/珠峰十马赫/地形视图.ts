// 核对-珠峰十马赫 的地形视图（engine/voxel/地形视图.ts）：一块画布，飞行镜头沿航线飞，画面.tsx 照同样的参数摆
import { LevelParams } from '@engine/core/渲染级别.ts';
import { trialFarM } from '@engine/light/高度雾.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView } from '@engine/voxel/地形视图.ts';
import { flightTerrainView } from '../../地点/主世界/飞行机位.ts';
import { SUN_OW_DIR } from '../../地点/主世界/主世界日向.ts';
import { cameraAt, flightSpan, packName, terrainFarM } from './航线.ts';
import seg from './段.ts';

export const everestNear = 0.02;
const world = importedPlanWorld(packName);

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (sec, clock) => [
    flightTerrainView({ canvas: '主', world, cam: cameraAt(sec), near: everestNear, ahead: { sec, at: cameraAt, range: flightSpan }, aspect: seg.width / seg.height, clock, farM: trialFarM(terrainFarM), pixel: LevelParams.视频.pixel, shadowLightDir: SUN_OW_DIR }),
  ],
});
