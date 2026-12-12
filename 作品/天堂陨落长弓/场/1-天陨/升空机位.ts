import * as T from 'three';
import { deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { gameToScene, sceneToGame, threeToScene, type V3 } from '@engine/core/坐标.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { LevelParams } from '@engine/core/渲染级别.ts';
import { importedPlanWorld } from '@engine/voxel/加载计划.ts';
import { defineTerrainView, type TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { clearing, stageYaw, moonDir, skyAngle, cloudBase, cloudDepth } from './起弓点.ts';
import { locations } from './地形.ts';
import { flightPack } from './地形包.ts';
import { airClock, airScale, chase, cloudEnd, cloudTime, escapeAge, handAtRelease, headOffset, launchScale, nearGlow, range, worldDistance } from './轨道.ts';

export const overland=(sec:number)=>sec<cloudEnd;
// 延续离弦时的 37° 仰角。破云时换到侧后方，随后回到箭羽旁，整段都朝飞行方向取景。
const elevation=skyAngle;
export const path=new T.Vector3(Math.cos(elevation)*Math.cos(.365),Math.sin(elevation),-Math.cos(elevation)*Math.sin(.365)).normalize();
const side=path.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=side.clone().cross(path);
const thickness=10;
export const vent=new T.Vector3(0,.82*thickness,0);
export const point=(p:T.Vector3,f:number,h:number,v:number)=>p.clone().addScaledVector(path,f).addScaledVector(side,h).addScaledVector(up,v);

// 指定箭尖在画幅中的落点，反解相机横摇、俯仰。卷转后仍能用同一条亮线接两侧镜头。
function frameTip(eye:T.Vector3,tip:T.Vector3,fov:number,roll:number,x:number,y:number){
  const ray=tip.clone().sub(eye).normalize();
  const half=Math.tan(rad(fov)*.5);
  const h=(2*x-1)*half*16/9, v=(1-2*y)*half;
  const right=h*Math.cos(roll)-v*Math.sin(roll), top=v*Math.cos(roll)+h*Math.sin(roll);
  const pitch=Math.asin(ray.y*Math.hypot(1,right,top)/Math.hypot(1,top))-Math.atan(top);
  const yaw=Math.atan2(ray.x,-ray.z)-Math.atan2(right,Math.cos(pitch)-top*Math.sin(pitch));
  return eye.clone().add(new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)));
}

// 主世界内的发射点、破云点和月心全部固定。只在这一层把格换算成片场单位。
const yAxis=new T.Vector3(0,1,0);
const ray=new T.Vector3(...moonDir).applyAxisAngle(yAxis,stageYaw);
export const cloudRotation=new T.Quaternion().setFromAxisAngle(yAxis,Math.atan2(ray.x,ray.z)-Math.atan2(path.x,path.z));
export const cloudScale=cloudDepth/thickness;
const lift=new T.Vector3(...sceneToGame(gameToScene(clearing,locations.earth.origin)));
export const launchOrigin=lift.toArray();
const hand=new T.Vector3(...handAtRelease).applyAxisAngle(yAxis,stageYaw);
const ventDistance=(cloudBase+.82*cloudDepth-hand.y)/ray.y;
const ground=lift.clone().add(hand).addScaledVector(ray,ventDistance);
export const cloudOrigin:V3=[ground.x,lift.y+cloudBase,ground.z];
export const lunarCenter=vent.clone().multiplyScalar(cloudScale).applyQuaternion(cloudRotation).addScaledVector(ray,range-ventDistance);
export function tipAt(sec:number){
  return vent.clone().addScaledVector(path,(headOffset+worldDistance(airClock(sec+escapeAge))-ventDistance)/cloudScale);
}

// 出云时镜头的真实偏移决定亮点落在画面哪里，转成太空坐标也用这组格数。
const halfFrame=2*chase.back*Math.tan(rad(chase.fov)*.5);
const endX=.5-(chase.right*Math.cos(chase.roll)+chase.up*Math.sin(chase.roll))/(halfFrame*16/9);
const endY=.5+(chase.up*Math.cos(chase.roll)-chase.right*Math.sin(chase.roll))/halfFrame;
export function trajectory(sec:number){
  const tip=tipAt(sec);
  const phase=cloudTime(sec);
  const crane=smoothstep(.063,.366,phase);
  const breakOut=smoothstep(.216,.646,phase);
  // 保留完整的穿云时间。先看压开的云，再沿斜线抬升，提早露出向下退的地平线。
  const pursuit=smoothstep(.253,cloudEnd,sec);
  const bank=smoothstep(.274,.746,sec)*(1-smoothstep(.746,cloudEnd,sec));
  const u=(phase-.2)/.68;
  const wide=new T.Vector3(6.84+5.16*u,16.76+19.38*u,22.54-2.68*u);
  // 入口精确对齐离弦追拍的相机距离。先向侧后方拉开，再俯看正在张开的云口，最后沿轨道追上。
  const gap=nearGlow(phase)*lerp(1/launchScale,1.84/.67,smoothstep(0,.128,phase))/cloudScale;
  const close=point(tip,-.6779594083*gap,1.5681547408*gap,.5583204308*gap);
  const follow=point(tip,-chase.back/cloudScale,chase.right/cloudScale,chase.up/cloudScale);
  const eye=close.lerp(wide,crane);
  const height=lerp(eye.y,follow.y,pursuit);
  eye.lerp(follow,smoothstep(.274,.765,sec));
  eye.y=lerp(height,tip.y-.90,.48*bank);
  eye.addScaledVector(path,1.82*smoothstep(.312,.513,sec)*(1-smoothstep(.534,.801,sec)));
  const scale=airScale(sec)/cloudScale;
  const roll=lerp(.02-.175*crane+.211*breakOut,chase.roll,pursuit);
  const fov=lerp(41+18.9*crane+4.86*breakOut,chase.fov,smoothstep(.643,cloudEnd,sec));
  const x=lerp(.6216-.1806*crane+.16*breakOut,endX,pursuit);
  const screenY=lerp(.36495+.20605*crane-.204*breakOut,endY,pursuit);
  const target=frameTip(eye,tip,fov,roll,x,screenY);
  return {tip,eye,target,scale,fov,roll};
}

const absolute=(v:T.Vector3)=>threeToScene(v.clone().applyQuaternion(cloudRotation)
  .multiplyScalar(cloudScale).add(new T.Vector3(...cloudOrigin)));
export function cloudView(sec:number):TerrainCanvasView{
  const {eye,target,roll,fov}=trajectory(sec);
  const pos=absolute(eye);
  // 林地追拍末端只取到 660 格，切换到同一存档的大包时让远山沿视深平滑露出。
  // 用倒数插值保持轮廓在画面里的移动连续。升空转向后即恢复完整视距。
  const nearRange=locations.earth.farM+388;
  const farM=sec<1/6?1/lerp(1/nearRange,1/2240,smoothstep(0,1/6,sec)):2240;
  const rig={pos,tgt:absolute(target),lens:fovToLens(fov,16/9),roll:deg(roll)};
  return {canvas:'主',world:importedPlanWorld(flightPack),pixel:LevelParams.视频.pixel,
    heightRange:locations.earth.heightRange,farM,
    place(camera,aspect){
      placeCamera(camera,rig,aspect,{near:.055,far:2980});
      return pos;
    },
  };
}

export const ascentView=defineTerrainView({
  width:1280, height:720, at:sec=>overland(sec)?[cloudView(sec)]:[],
});
