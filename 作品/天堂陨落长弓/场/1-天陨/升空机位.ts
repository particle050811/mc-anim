import * as T from 'three';
import { deg, lerp, smoothstep } from '@engine/core/数学.ts';
import { gameToScene, sceneToGame, threeToScene, type V3 } from '@engine/core/坐标.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { clearing, stageYaw, moonDir, skyAngle, cloudBase, cloudDepth } from './起弓点.ts';
import { locations } from './地形.ts';
import { flightPack } from './地形包.ts';

export const spaceCut=1.4;
export const overland=(sec:number)=>sec<.88;
// 延续离弦时的 37° 仰角。破云时换到侧后方，随后回到箭羽旁，整段都朝飞行方向取景。
const elevation=skyAngle;
export const path=new T.Vector3(Math.cos(elevation)*Math.cos(.365),Math.sin(elevation),-Math.cos(elevation)*Math.sin(.365)).normalize();
const side=path.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=side.clone().cross(path);
export const view=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,up,path.clone().negate()));
export const thickness=10;
export const vent=new T.Vector3(0,.82*thickness,0);
export const point=(p:T.Vector3,f:number,h:number,v:number)=>p.clone().addScaledVector(path,f).addScaledVector(side,h).addScaledVector(up,v);

export function trajectory(sec:number){
  const y=-.048+.13*Math.exp(-13*sec)+1.94*sec+.86*sec**2+9*Math.max(0,sec-.72)**2+26*Math.max(0,sec-1)**3;
  const tip=vent.clone().addScaledVector(path,thickness*(y-.82)/path.y);
  if(sec<.20){
    const eye=point(tip,-2.8,1.51,.97);
    const target=point(tip,.04,-.75,-.39);
    return {tip,eye,target,scale:1.73,fov:45,roll:-.025,wide:false};
  }
  if(overland(sec)){
    const u=(sec-.2)/.68;
    const eye=new T.Vector3(7.37+5.36*u,17.81+20.21*u,26.6-2.98*u);
    const target=new T.Vector3(1.61+4.61*u,9.16+.38*u,0);
    return {tip,eye,target,scale:1.83,fov:50.1+6.62*u,roll:-.028+.027*u,wide:true};
  }
  const near=smoothstep(.88,spaceCut,sec);
  const eye=point(tip,-3.12,lerp(1.32,.52,near),lerp(.37,.58,near));
  const target=point(eye,24,-.35-.17*near,.13+.08*near);
  return {tip,eye,target,scale:lerp(1.25,.74,near),fov:lerp(57,48.2,near),roll:lerp(-.111,.078,near),wide:false};
}


// 局部穿云坐标只用于摆镜头。转回起弓点所在的地形包，原点落在云层底面，正对箭轨穿出云顶的位置。
const yAxis=new T.Vector3(0,1,0);
const ray=new T.Vector3(...moonDir).applyAxisAngle(yAxis,stageYaw);
export const cloudRotation=new T.Quaternion().setFromAxisAngle(yAxis,Math.atan2(ray.x,ray.z)-Math.atan2(path.x,path.z));
export const cloudScale=cloudDepth/thickness;
const lift=new T.Vector3(...sceneToGame(gameToScene(clearing,locations.earth.origin)));
const ground=lift.clone().addScaledVector(ray,(cloudBase+.82*cloudDepth-1.26)/ray.y);
export const cloudOrigin:V3=[ground.x,lift.y+cloudBase,ground.z];
const absolute=(v:T.Vector3)=>threeToScene(v.clone().applyQuaternion(cloudRotation)
  .multiplyScalar(cloudScale).add(new T.Vector3(...cloudOrigin)));
export function cloudView(sec:number):TerrainCanvasView{
  const {eye,target,roll,fov}=trajectory(sec);
  const pos=absolute(eye);
  const rig={pos,tgt:absolute(target),lens:fovToLens(fov,16/9),roll:deg(roll)};
  return {canvas:'主',world:importedPlanWorld(flightPack),pixel:LevelParams.视频.pixel,
    heightRange:locations.earth.heightRange,farM:2240,
    place(camera,aspect){
      placeCamera(camera,rig,aspect,{near:.14,far:2980});
      return pos;
    },
  };
}

export const ascentView=defineTerrainView({
  width:1280, height:720, at:sec=>overland(sec)?[cloudView(sec)]:[],
});
