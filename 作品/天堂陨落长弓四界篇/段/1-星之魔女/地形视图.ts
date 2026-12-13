import { smoothstep } from '@engine/core/数学.ts';
import { gameToScene, sceneToGame } from '@engine/core/坐标.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { locations, terrainIds } from '../../场/1-天陨/地形.ts';
import { poseOrigin, exhibitClock, handoverSec, receiveSec, castingTime } from '../../场/1-天陨/时间线.ts';
import { castRig, clearing } from './机位.ts';

const {origin,farM:base,heightRange} = locations.earth;
export const castPack = terrainIds('earth')[0];
export const anchor = sceneToGame(gameToScene(clearing,origin));
export const castView = (sec:number): TerrainCanvasView => {
  const rig = castRig(sec,origin);
  const farM=base+388*smoothstep(6.58,6.885,sec);
  return {
    canvas:'主', world:importedPlanWorld(castPack), farM, heightRange, pixel:LevelParams.视频.pixel,
    place(camera,ratio) {
      placeCamera(camera,rig,ratio,{near:.055,far:2200});
      return rig.pos;
    },
  };
};

// 接弓前没有体素画布，实际绘制与选区段只共用林地部分。
export default defineTerrainView({width:1280,height:720,at:sec=>{
  const sceneSec=exhibitClock(sec+handoverSec);
  return sceneSec<receiveSec?[]:[castView(castingTime(sceneSec)-poseOrigin)];
}});
