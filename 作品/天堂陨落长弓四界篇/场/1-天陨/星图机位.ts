import * as T from 'three';
import { gameToScene,sceneToGame,type V3 } from '@engine/core/坐标.ts';
import { fovToLens,lensToFov,rigSpline,type SplineKey } from '@engine/core/机位.ts';
import { clamp,deg,rad,smoothstep,smootherstep } from '@engine/core/数学.ts';
type LensPose={ eye:V3; target:V3; fov:number; roll:number };
const ratio=16/9;
export const join=2.4;

export const terrainScale=(sec:number)=>1+1.08*(1-smootherstep(1.08,1.475,sec));
export const scanOpacity=(sec:number)=>1-smoothstep(2.02,join,sec);

// 以对数距离、方位角和俯角做样条，穿过不同高度时绕行角与视场角互不牵制。
const key=(sec:number,range:number,azimuth:number,pitch:number,tgt:V3,fov:number,roll:number):SplineKey=>
  [sec,{pos:[Math.log(range),rad(azimuth),rad(pitch)],tgt,lens:fovToLens(fov,ratio),roll}];
function firstShot(sec:number):LensPose{
  const v=rigSpline([
    [0,{pos:gameToScene([12,4,-5]),tgt:gameToScene([1,3.86,-1]),lens:fovToLens(54,ratio),roll:-4}],
    [.6,{pos:gameToScene([9.6,2.9,-6]),tgt:gameToScene([.55,4.18,0]),lens:fovToLens(54,ratio),roll:-3}],
    [1.06,{pos:gameToScene([8.2,2.3,-5.2]),tgt:gameToScene([0,4.32,0]),lens:fovToLens(57,ratio),roll:-1}],
  ],sec,{endMode:'停'});
  return {eye:sceneToGame(v.pos),target:sceneToGame(v.tgt),fov:lensToFov(v.lens,ratio),roll:rad(v.roll??0)};
}
function fromShot(sec:number):SplineKey{
  const {eye,target,fov,roll}=firstShot(sec-join);
  const delta=new T.Vector3(...eye).sub(new T.Vector3(...target));
  return key(sec,delta.length(),deg(Math.atan2(delta.x,delta.z)),deg(Math.asin(delta.y/delta.length())),target,fov,deg(roll));
}
const path:readonly SplineKey[]=[
  // 高空横移看过地平线后俯冲。主世界落区进视野中央时，横距和视角已回到实地机位。
  key(0,4510,141,11,[-135,258,84],53,-5.8),
  key(.41,4430,134,13,[-99,223,91],55,-4.1),
  key(.89,4090,119,15,[-65,177,97],56,-.4),
  key(1.13,3530,110,18,[-37,149,73],57,2.5),
  key(1.30,2550,100,24,[-24,134,49],56,4.9),
  // 东侧两处落区最靠画幅下沿，先让十道外围光束都落下，再收窄视角追主星。
  key(1.48,1410,90,36,[-14,125,31],56,6.5),
  key(1.64,1070,83,43,[-8,101,27],60,7.8),
  key(1.88,615,76,51,[3,82,11],61,8.7),
  key(2.02,246,82,53,[2,51,4],57,5.6),
  key(2.15,99,93,46,[2,20,1],58,.5),
  key(2.27,33,103,28,[1,7.1,-.2],56,-3.1),
  key(2.35,13.8,109,6,[1,4.2,-1],54.2,-4.1),
  fromShot(join),fromShot(join+.001),
];
export function scanLens(sec:number):LensPose{
  if(sec>=join)return firstShot(sec-join);
  const {pos:[logR,a,p],tgt,lens,roll}=rigSpline(path,sec);
  const r=Math.exp(logR),flat=r*Math.cos(p);
  return {eye:[tgt[0]+Math.sin(a)*flat,tgt[1]+r*Math.sin(p),tgt[2]+Math.cos(a)*flat],
    target:tgt,fov:lensToFov(lens,ratio),roll:rad(roll??0)};
}

export const pillarDuration=3.15;
const original=2.4;
const open=1.3;
const close=.38;
/** 延长段落只拉开高空显影。前 1.3 秒和末 0.38 秒保留星图时间的一阶速度。 */
export function pillarClock(sec:number,duration=pillarDuration){
  const end=clamp(duration,original,3.6);
  return sec-(end-original)*smoothstep(open,end-close,sec);
}
export const pillarLens=(sec:number,duration=pillarDuration)=>scanLens(pillarClock(sec,duration));
