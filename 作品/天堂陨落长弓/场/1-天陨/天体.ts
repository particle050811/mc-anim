// 世界中普通月、血月和太阳都固定。离开大气层后跳过漫长的直线加速，在近月特写里让主体冲出镜头。
import type { V3 } from '@engine/core/坐标.ts';
import * as T from 'three';
import { rad, clamp01, lerp, smoothstep, hermite } from '@engine/core/数学.ts';
import { arrivalRadius, chase, contact, entryEye, target, forward, groundScale, orbitRadius, rupture, spaceCut } from './轨道.ts';
export { atCore, contact, forward, groundScale, halfSide, incoming, moonSide, orbitRadius, rupture, spaceCut, spacing, target, viewTilt } from './轨道.ts';

export const satelliteTilt:V3=[.184,.184,-.029];
// NASA Sun Fact Sheet 的平均距离与视直径。太阳与发射点、月心共线，固定正方形日面。
export const solarMeters=149_600_000_000;
export const sunArcseconds=1919;
export const solarDistance=solarMeters/groundScale-orbitRadius;
export const sunHalf=solarMeters/groundScale*Math.tan(rad(sunArcseconds/7200));
export const sunX=0,sunY=0,sunPerspective=0;
export const eclipseScale=1.05;
const longitude=rad(18.5),latitude=rad(5.25);
export const satellite:V3=[
  -orbitRadius*Math.sin(longitude)*Math.cos(latitude),
  orbitRadius*Math.sin(latitude),
  orbitRadius*(1-Math.cos(longitude)*Math.cos(latitude)),
];

const normalTurn=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),forward));
export const shockTurn:V3=[normalTurn.x,normalTurn.y,normalTurn.z];
export const coreAxis=target.clone().addScaledVector(forward,-target.dot(forward));

// 接触以后仍走原来的爆裂相机，太阳投影和环的朝向不动。
function impactLens(sec:number){
  const u=smoothstep(contact-1.41,rupture+.2,sec);
  const t=sec-rupture;
  const shock=t<0 ? 0 : Math.sin(t*61)*Math.exp(-t*8);
  const open=smoothstep(.025,.71,t);
  const dive=smoothstep(.92,2.53,t);
  const pull=smoothstep(.039,.82,t)*(1-smoothstep(1.054,2.01,t));
  const orbit=smoothstep(.03,1.58,t);
  const eye:V3=[
    lerp(-.57+.68*u-.24*open,1.12+1.82*orbit,pull),
    lerp(.25-.29*u-2.19*dive,.26+.14*orbit,pull),
    lerp(6.39-2.81*u+2.19*open-1.94*dive,13.61+1.05*(orbit-.66),pull),
  ];
  const aim:V3=[
    (-.55*(1-u)-.15*u*(1-open)-.47*dive)*(1-pull),
    (-.31*(1-u)-.08*u*(1-open)-3.77*dive)*(1-pull)+.023*shock,
    (.09+.29*dive)*(1-pull),
  ];
  const fov=lerp(38.2-1.9*u+4.35*open+2.2*dive,44,pull)+1.53*shock;
  const roll=.078*(1-u)-.061*open-.134*dive+.065*pull*orbit;
  return {eye,target:aim,fov,roll};
}


// 近月机位只推进一段，摄影机降速，主体从左下角进入裂口。接触时位置和速度均接回爆裂镜头。
const end=impactLens(contact);
const duration=contact-spaceCut;
const endSlope=end.eye.map((v,i)=>(impactLens(contact+.0001).eye[i]-v)*duration/.0001);
const endRadius=Math.hypot(...end.eye);
const radialSlope=end.eye.reduce((sum,value,i)=>sum+value*endSlope[i],0)/endRadius;
export function strikeLens(sec:number){
  if(sec>=contact)return impactLens(sec);
  const u=clamp01((sec-spaceCut)/duration);
  const drift=Math.sin(Math.PI*u)**2;
  // 末端接爆裂镜头的前进速度。两端分别收放，中段仍保持正的推进量。
  const delta=arrivalRadius-endRadius;
  const begin=.18;
  const finish=(-radialSlope-delta+begin)/13;
  const middle=delta-begin-finish;
  const radius=arrivalRadius-begin*(1-(1-u)**4)-middle*u-finish*u**14;
  const x=hermite(entryEye.x,0.025,end.eye[0],endSlope[0],u)+0.12*drift;
  const y=hermite(entryEye.y,0.01,end.eye[1],endSlope[1],u)+0.039*drift;
  const eye:V3=[x,y,Math.sqrt(radius*radius-x*x-y*y)];
  const base=impactLens(sec);
  const ease=smoothstep(0,.945,u);
  const aim:V3=[lerp(entryEye.x,base.target[0],ease)+.046*drift,lerp(entryEye.y,base.target[1],ease)-.212*drift,.09];
  return {eye,target:aim,fov:lerp(chase.fov,base.fov,ease),roll:lerp(chase.roll,base.roll,ease)-.103*drift};
}
