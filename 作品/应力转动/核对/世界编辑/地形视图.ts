// 世界编辑核对的地形视图（engine/voxel/地形视图.ts）：一块画布、一个定机位；包没登记，按 地形.ts 的版本直接读（不走段声明的版本表）
import { LevelParams } from '@engine/core/渲染级别.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainWorld } from '@engine/voxel/地形视图.ts';
import { flightTerrainView } from '../../地点/主世界/飞行机位.ts';
import { cameraRig, editNear, editPack, editTerrainDir, editFarM } from './地形.ts';
import seg from './段.ts';

const packWorld = importedPlanWorld(editPack);
const world: TerrainWorld = { key: `${packWorld.key}@${editTerrainDir}`, open: (src) => packWorld.open(src, () => editTerrainDir) };

export default defineTerrainView({
  width: seg.width,
  height: seg.height,
  at: (_sec, clock) => [flightTerrainView({ canvas: '主', world, cam: cameraRig, near: editNear, aspect: seg.width / seg.height, clock, farM: editFarM, pixel: LevelParams.视频.pixel })],
});
