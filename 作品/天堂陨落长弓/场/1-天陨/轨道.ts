// 用户 12-12 指定方月边长 3474 km，发射点到两个月心均为 384400 km。世界一格一米。
// 轨道以月心为原点，模型边长 1.64。实时时钟从离弦算起，只有星爆露白前后的剪辑会省略时间。
import * as T from 'three';
import { clamp01, hermite, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import timeline from './时间线.ts';
import { skyAngle } from './起弓点.ts';

export const escapeAge=timeline.events.escape.sec-timeline.events.loose.sec;
export const rupture=timeline.events.rupture.sec-timeline.events.escape.sec;
export const contact=rupture-.37;
export const hitAge=escapeAge+contact;
export const cloudEnd=.88;
export const spaceCut=29/30;
export const cutAge=escapeAge+spaceCut;
export const moonMeters=3_474_000;
export const range=384_400_000;
export const moonSide=1.64;
export const groundScale=moonMeters/moonSide;
export const orbitRadius=range/groundScale;
export const halfSide=moonSide*.5;
export const spacing=halfSide/30;
export const viewTilt=new T.Quaternion().setFromEuler(new T.Euler(.238,-.395,-.031,'YXZ'));
export const atCore:V3=new T.Vector3(0,0,25.5*spacing*(1+.007*Math.sin(contact*7.38))).applyQuaternion(viewTilt).toArray();
export const target=new T.Vector3(...atCore);
export const incoming=new T.Vector3(-1.07,-.68,2.66);
export const forward=target.clone().sub(incoming).normalize();

// 离弦末态由草地段的人物姿态实测。机位加载计划不引入带材质的人物渲染。
export const handAtRelease:V3=[.2732316918004103,1.2821116349677317,-.1321088575718705];
export const headOffset=.48;
export const launchScale=(headOffset+Math.SQRT2*6/16*1.035)/.90;
export const chase={back:71.796,right:24.645,up:13.9221,fov:51.2,roll:.078};
export const cloudTime=(sec:number)=>Math.min(sec,cloudEnd);
export const nearGlow=(phase:number)=>lerp(launchScale,6.231,smoothstep(0,.128,phase));
const plumeMeters=17.019;

// 闪前和闪后相机相对于光团的朝向、张角不变。20° 取同距离正对镜头的一条边所张的角。
export const arrivalRadius=halfSide/Math.tan(rad(10));
export const orbitFollow=new T.Vector3(chase.right,chase.up,chase.back).multiplyScalar(.01);
const entryOffset=new T.Vector3(incoming.x,incoming.y,0);
export const entryEye=entryOffset.clone().add(orbitFollow);
entryEye.z=Math.sqrt(arrivalRadius**2-entryEye.x**2-entryEye.y**2);
export const turnStart=entryEye.z-orbitFollow.z;
const entryTip=entryOffset.clone().setZ(turnStart);
const bend=new T.CubicBezierCurve3(entryTip,entryTip.clone().setZ(turnStart-1.18),
  target.clone().addScaledVector(forward,-.98),target);
bend.arcLengthDivisions=4096;
export const approachMeters=bend.getLength()*groundScale;


// 离弦前 0.4 秒沿用已看过的匀速。穿云时速度随时间平方增长，竖直高度以草地上方 100 km 为参照。
const initialSpeed=389;
const gain=300;
export const airLimit=(100_000-handAtRelease[1])/Math.sin(skyAngle)-headOffset;
const airTravel=(t:number)=>initialSpeed*Math.max(0,t)+gain/3*Math.max(0,t-escapeAge)**3;
const airSpeed=(t:number)=>initialSpeed+gain*Math.max(0,t-escapeAge)**2;
function airExit(){
  let lo=escapeAge,hi=60;
  for(let i=0;i<64;i++){
    const mid=(lo+hi)*.5;
    if(airTravel(mid)<airLimit)lo=mid;else hi=mid;
  }
  return (lo+hi)*.5;
}
export const airSeconds=airExit();
export const exitSpeed=airSpeed(airSeconds);

// 被省略的航程中缓慢绕至月缘之外。两端切线都沿原方向，闪前闪后不折向，近月一段只向裂口转。
const exitZ=orbitRadius-(airLimit+headOffset)/groundScale;
const third=(exitZ-turnStart)/3;
const transfer=new T.CubicBezierCurve3(new T.Vector3(0,0,exitZ),new T.Vector3(0,0,exitZ-third),
  entryTip.clone().setZ(turnStart+third),entryTip);
transfer.arcLengthDivisions=4096;
export const transferEnd=airLimit+transfer.getLength()*groundScale;
export const pathLength=transferEnd+approachMeters;

// 近月特写按真实时间走完弯段。由总弧长和特写时长反推两端速度，中间省略的航段按等加速接上。
export const approachSeconds=contact-spaceCut;
const average=approachMeters/approachSeconds;
export const arrivalSpeed=.7*average;
export const impactSpeed=1.3*average;
export const omittedSeconds=2*(transferEnd-airLimit)/(exitSpeed+arrivalSpeed);
export const arrivalSeconds=airSeconds+omittedSeconds;
export const impactSeconds=arrivalSeconds+approachSeconds;
const transferAcceleration=(arrivalSpeed-exitSpeed)/omittedSeconds;
const finalAcceleration=(impactSpeed-arrivalSpeed)/approachSeconds;
export function worldSpeed(t:number){
  if(t<airSeconds)return airSpeed(t);
  if(t<arrivalSeconds)return exitSpeed+transferAcceleration*(t-airSeconds);
  if(t<impactSeconds)return arrivalSpeed+finalAcceleration*(t-arrivalSeconds);
  return .34*groundScale+(impactSpeed-.34*groundScale)*Math.exp(-46*(t-impactSeconds));
}
export function worldDistance(t:number){
  if(t<airSeconds)return airTravel(t);
  if(t<arrivalSeconds){
    const dt=t-airSeconds;
    return airLimit+dt*(exitSpeed+.5*transferAcceleration*dt);
  }
  if(t<impactSeconds){
    const dt=t-arrivalSeconds;
    return transferEnd+dt*(arrivalSpeed+.5*finalAcceleration*dt);
  }
  const dt=t-impactSeconds;
  return pathLength+.34*groundScale*dt+(impactSpeed-.34*groundScale)*(-Math.expm1(-46*dt))/46;
}

// 大气侧含全白时刻的左极限。云口运动保持原秒数，最后 0.0867 秒的加速剪辑两端都以正常速率接入。
export function airClock(age:number){
  const t=Math.min(age,cutAge);
  return t+(airSeconds-cutAge)*smoothstep(escapeAge+cloudEnd,cutAge,t);
}
export const storyClock=(age:number)=>age<cutAge?airClock(age):arrivalSeconds+age-cutAge;
export const flight=(age:number)=>worldDistance(storyClock(age));
export const speedAt=(age:number)=>worldSpeed(storyClock(age));
export const airScale=(sec:number)=>lerp(nearGlow(sec),plumeMeters,smoothstep(.063,.366,sec));
// 跳时中扩张的是发光区，实体仍保持离弦时的尺寸。前后景别同步换算，投影面积相同。
export function worldPlume(t:number){
  if(t<airSeconds)return airScale(t-escapeAge);
  return lerp(plumeMeters,plumeMeters*.01*groundScale,smoothstep(airSeconds,arrivalSeconds,t));
}
export const lightScale=(age:number)=>worldPlume(storyClock(age));

const derivative=(bend:T.CubicBezierCurve3,t:number)=>bend.v1.clone().sub(bend.v0).multiplyScalar(3*(1-t)**2)
  .addScaledVector(bend.v2.clone().sub(bend.v1),6*t*(1-t))
  .addScaledVector(bend.v3.clone().sub(bend.v2),3*t*t);
function arcParameter(bend:T.CubicBezierCurve3,u:number){
  const n=bend.arcLengthDivisions;
  const lengths=bend.getLengths();
  const cell=bend.getUtoTmapping(u,0)*n;
  const i=Math.min(n-1,Math.floor(cell));
  const a=i/n,b=(i+1)/n,ds=lengths[i+1]-lengths[i];
  return hermite(a,ds/derivative(bend,a).length(),b,ds/derivative(bend,b).length(),cell-i);
}

// 物理时钟包含被剪掉的航段，沿切线进入月体后再衰减，冲击时刻不提前。
export function physicalOrbit(t:number){
  if(t<airSeconds){
    const z=orbitRadius-(worldDistance(t)+headOffset)/groundScale;
    return {tip:new T.Vector3(0,0,z),dir:new T.Vector3(0,0,-1)};
  }
  if(t<arrivalSeconds){
    const u=arcParameter(transfer,clamp01((worldDistance(t)-airLimit)/(transferEnd-airLimit)));
    return {tip:transfer.getPoint(u),dir:derivative(transfer,u).normalize()};
  }
  if(t>=impactSeconds){
    const inside=(worldDistance(t)-pathLength)/groundScale;
    return {tip:target.clone().addScaledVector(forward,inside),dir:forward.clone()};
  }
  const u=arcParameter(bend,clamp01((worldDistance(t)-transferEnd)/approachMeters));
  return {tip:bend.getPoint(u),dir:derivative(bend,u).normalize()};
}
export function orbitAt(age:number){
  return {...physicalOrbit(storyClock(age)),scale:lightScale(age)/groundScale};
}
