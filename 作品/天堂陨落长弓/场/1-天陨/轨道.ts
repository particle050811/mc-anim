// 距离从离弦那一刻的亮点起算。地面用格，太空以一百格为一个单位，两边通过同一月心互相换算。
// 最后沿原入射方向抵达表面，贝塞尔弯段按弧长取点，速度只由离弦后的时间决定。
import * as T from 'three';
import { clamp01, hermite, lerp, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import timeline from './时间线.ts';

export const escapeAge=timeline.events.escape.sec-timeline.events.loose.sec;
export const rupture=timeline.events.rupture.sec-timeline.events.escape.sec;
export const contact=rupture-.37;
export const hitAge=escapeAge+contact;
export const spaceCut=.70;
export const groundScale=100;
export const orbitRadius=1520/43;
export const range=groundScale*orbitRadius;
export const moonSide=1.64;
export const halfSide=moonSide*.5;
export const spacing=halfSide/30;
export const viewTilt=new T.Quaternion().setFromEuler(new T.Euler(.238,-.395,-.031,'YXZ'));
export const atCore:V3=new T.Vector3(0,0,25.5*spacing*(1+.007*Math.sin(contact*7.38))).applyQuaternion(viewTilt).toArray();
export const target=new T.Vector3(...atCore);
export const incoming=new T.Vector3(-1.07,-.68,2.66);
export const forward=target.clone().sub(incoming).normalize();

// 机位加载计划不能依赖人物渲染。这里记录离弦时的手部局部坐标，并由施法段核对实际姿态。
export const handAtRelease:V3=[.2732316918004103,1.2821116349677317,-.1321088575718705];
export const headOffset=.48;
export const launchScale=(headOffset+Math.SQRT2*6/16*1.035)/.90;
const turnStart=12.2;
const bend=new T.CubicBezierCurve3(new T.Vector3(0,0,turnStart),new T.Vector3(0,0,6.25),incoming,target);
bend.arcLengthDivisions=4096;
const straight=range-turnStart*groundScale-headOffset;
const curved=bend.getLength()*groundScale;
export const pathLength=straight+curved;

// 离弦到林地末帧维持原速，云底开始加速。对平滑速度积分，用到达时间反解巡航速度。
const initialSpeed=389;
const rampTime=1.35;
const gain=(pathLength-initialSpeed*hitAge)/(hitAge-escapeAge-rampTime*.5);
export const speedAt=(age:number)=>initialSpeed+gain*smoothstep(escapeAge,escapeAge+rampTime,age);
export function flight(age:number){
  const t=Math.max(0,age-escapeAge);
  const u=clamp01(t/rampTime);
  return initialSpeed*Math.max(0,age)+gain*(rampTime*u**3*(1-.5*u)+Math.max(0,t-rampTime));
}

// 薄气层里的跟拍距离以格计，转换到太空坐标时相机、光尾和速度同时换单位。
export const chase={back:71.796,right:24.645,up:13.9221,fov:51.2,roll:.078};
export const cloudTime=(sec:number)=>sec*.88/spaceCut;
export function nearGlow(phase:number){
  return lerp(launchScale,6.231,smoothstep(0,.128,phase));
}
export function lightScale(age:number){
  const sec=cloudTime(Math.max(0,age-escapeAge));
  const close=nearGlow(sec);
  return lerp(close,17.019,smoothstep(.063,.366,sec));
}

const derivative=(t:number)=>bend.v1.clone().sub(bend.v0).multiplyScalar(3*(1-t)**2)
  .addScaledVector(bend.v2.clone().sub(bend.v1),6*t*(1-t))
  .addScaledVector(bend.v3.clone().sub(bend.v2),3*t*t);

function arcParameter(u:number){
  // three 的弧长表在线段之间作线性插值。用两端真实切线补足一阶连续性，避免沿途微小的速度阶梯。
  const n=bend.arcLengthDivisions;
  const lengths=bend.getLengths();
  const cell=bend.getUtoTmapping(u,0)*n;
  const i=Math.min(n-1,Math.floor(cell));
  const a=i/n,b=(i+1)/n,ds=lengths[i+1]-lengths[i];
  return hermite(a,ds/derivative(a).length(),b,ds/derivative(b).length(),cell-i);
}

export function orbitAt(age:number){
  const distance=flight(age);
  const scale=lightScale(age)/groundScale;
  if(distance<straight){
    return {tip:new T.Vector3(0,0,orbitRadius-(distance+headOffset)/groundScale),dir:new T.Vector3(0,0,-1),scale};
  }
  if(age>=hitAge){
    // 穿入后仍从接触点沿同一个切线进入暗面。壳内迅速损失动量，接触瞬间的速度连续。
    const dt=age-hitAge;
    const speed=speedAt(hitAge)/groundScale;
    const inside=2.77*dt+(speed-2.77)*(-Math.expm1(-46*dt))/46;
    return {tip:target.clone().addScaledVector(forward,inside),dir:forward.clone(),scale};
  }
  const t=arcParameter(clamp01((distance-straight)/curved));
  return {tip:bend.getPoint(t),dir:derivative(t).normalize(),scale};
}
