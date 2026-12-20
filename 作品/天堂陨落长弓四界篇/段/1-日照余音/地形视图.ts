// 与前一个日出镜头共用侵染破口、近岸和月壳方向，镜头跟着空中的酒狐掠过山谷。
import * as T from 'three';
import {gameToScene, type V3} from '@engine/core/坐标.ts';
import {LevelParams} from '@engine/core/渲染级别.ts';
import {rad,smoothstep} from '@engine/core/数学.ts';
import {placeCamera} from '@engine/core/three换算.ts';
import {fovToLens} from '@engine/core/机位.ts';
import {importedPlanWorld} from '@engine/voxel/加载计划.ts';
import {defineTerrainView,type TerrainCanvasView} from '@engine/voxel/地形视图.ts';
import {anchor,locations,terrainIds} from '../../场/1-天陨/地形.ts';
import {stageYaw} from '../../场/1-天陨/起弓点.ts';

const stage=anchor('earth');
const {heightRange}=locations.earth;
const pack=terrainIds('earth')[0];
export function drift(sec:number):V3{
  const s=1-(1-Math.min(1,sec/3.84))**2;
  return [-401-18*s,55-2.7*s,-339+24*s];
}

export function restView(sec:number):TerrainCanvasView{
  const move=1-(1-Math.min(1,sec/3.75))**2;
  const yaw=rad(45+4*move),pan=rad(27+3*move);
  const d=2.08+1.07*move;
  const axis=new T.Vector3(0,1,0);
  const eye=new T.Vector3(Math.sin(yaw)*d,.54-.22*move,Math.cos(yaw)*d)
    .applyAxisAngle(axis,stageYaw).add(new T.Vector3(...stage)).add(new T.Vector3(...drift(sec)));
  const sight=new T.Vector3(-Math.sin(pan),.303-.088*move,-Math.cos(pan)).applyAxisAngle(axis,stageYaw);
  const rig={pos:gameToScene(eye.toArray()),tgt:gameToScene(sight.add(eye).toArray()),lens:fovToLens(63+8*move,16/9),roll:.36*(1-move)};
  return {canvas:'主',world:importedPlanWorld(pack),farM:1920,heightRange,pixel:LevelParams.视频.pixel*.73,
    place(camera,ratio){
      placeCamera(camera,rig,ratio,{near:.22,far:4200});
      return rig.pos;
    },
  };
}
export default defineTerrainView({width:1280,height:720,at:sec=>[restView(sec)]});
