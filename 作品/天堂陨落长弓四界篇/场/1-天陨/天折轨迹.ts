// 天堂急转的试镜时钟。前三拍看主箭穿出、翻弯和分流，末拍使机位越过前锋，落回浮岛侧面。
// 轨迹使用天堂镜头的局部 three 坐标。速度是高速摄影中的展示速度，跨维度的路程由剪辑省略。
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, hermite, lerp, lerpV, rad, smootherstep } from '@engine/core/数学.ts';
import { islandArrowHeight, shots } from './地形.ts';

export const turnDuration=1.8;
const axis=new T.Vector3(.22*Math.cos(.84),1,.22*Math.sin(.84));
const landing=shots('sky',0), following=shots('sky',.0001);
const horizontal=new T.Vector3(...landing.target).sub(new T.Vector3(...landing.eye)).setY(0).normalize();
const up=new T.Vector3(0,1,0), right=new T.Vector3().crossVectors(horizontal,up);
export const lift=axis.clone().normalize();
export const across=right.clone().addScaledVector(lift,-right.dot(lift)).normalize();
export const away=new T.Vector3().crossVectors(lift,across);
const end=axis.clone().multiplyScalar(islandArrowHeight(0));
const speed=(islandArrowHeight(-.0001)-islandArrowHeight(.0001))*axis.length()/.0002;
const originSpeed=96, rise=189;
const late=speed-originSpeed-rise;

// 按局部秒积分速度，末端接密雨 trace 的主箭高度曲线。时长微调时保留出口的每秒速度。
export function turnClock(sec:number,duration=turnDuration) {
  const u=clamp01(sec/duration);
  return turnDuration*u+(duration-turnDuration)*u*u*(u-1);
}
export function distanceAt(sec:number) {
  if(sec<0)return originSpeed*sec;
  if(sec>turnDuration)return total+(islandArrowHeight(0)-islandArrowHeight(sec-turnDuration))*axis.length();
  const u=sec/turnDuration;
  return sec*(originSpeed+rise*.5*u+late*.25*u*u*u);
}
const total:number=distanceAt(turnDuration);
const first=distanceAt(.195), last=distanceAt(1.025);
const bendEnd=end.clone().addScaledVector(lift,total-last);
export const topOfDive=bendEnd.clone();

function heading(u:number) {
  const e=.16;
  const progress=(u<e ? u*u/(2*e) : u>1-e ? 1-e-(1-u)**2/(2*e) : u-e*.5)/(1-e);
  const a=Math.PI*progress;
  return lift.clone().multiplyScalar(Math.cos(a)).addScaledVector(across,Math.sin(a))
    .addScaledVector(away,.38*Math.sin(a)*Math.sin(1.47*a-.69)).normalize();
}

// 按弧长回积分，方向在直线和弯道两端都连续。支流和尾光也反采同一条路径。
const segments=512, step=(last-first)/segments;
const curve:T.Vector3[]=[];
curve[segments]=bendEnd;
for(let i=segments-1;i>=0;i--)curve[i]=curve[i+1].clone().addScaledVector(heading((i+.5)/segments),-step);
export function arcPoint(s:number) {
  if(s<=first)return curve[0].clone().addScaledVector(lift,s-first);
  if(s>=last)return bendEnd.clone().addScaledVector(lift,last-s);
  const x=(s-first)/step, i=Math.min(segments-1,Math.floor(x));
  return curve[i].clone().lerp(curve[i+1],x-i);
}
export function arcDirection(s:number) {
  return s<=first?lift.clone():s>=last?lift.clone().negate():heading((s-first)/(last-first));
}
export const breach=arcPoint(0);

// 分镜的眼距、方位、仰角、滚转、垂直视场和箭尖画幅坐标。镜头先贴羽端，后退容纳整条弧，再贴身俯冲。
type Marker=[number,number,number,number,number,number,number,number];
const marks:Marker[]=[
  [0,   23,  23,-19,   8,48, .437,.641],
  [.12, 13,  19,-11,   4,46, .446,.535],
  [.25, 18,   9, -3,  -3,49, .404,.452],
  [.45, 49, -16,  7, -14,55, .316,.347],
  [.62, 91, -22,  4, -19,58, .364,.266],
  [.75,113, -13, -4, -11,56, .492,.238],
  [.90,119,  -3, -3,  -5,58, .591,.497],
  [1.015,119, 7, -6,   4,59, .589,.618],
  [1.122,51, 21,-14,  12,57, .541,.601],
  [1.228,14, 10,-21,   9,58, .475,.622],
  [1.35,37,  -6,-32,   3,62, .482,.562],
  [1.48,76, -18,-47,  -5,66, .473,.563],
  [1.613,118,-14,-52, -9,68, .492,.590],
  [1.8,169,  -3,-36,  -7,58, .512,.585],
];
function readMarker(t:number) {
  let i=0;
  while(i<marks.length-2 && t>marks[i+1][0])i++;
  const a=marks[i], b=marks[i+1], dt=b[0]-a[0];
  const slope=(j:number,k:number)=>{
    const p=marks[j-1],q=marks[j],r=marks[j+1];
    const left=p?(q[k]-p[k])/(q[0]-p[0]):0;
    const right=r?(r[k]-q[k])/(r[0]-q[0]):0;
    if(!p||!r)return left+right;
    return left*right>0?2*left*right/(left+right):0;
  };
  return a.map((v,k)=>hermite(v,slope(i,k)*dt,b[k],slope(i+1,k)*dt,clamp01((t-a[0])/dt)));
}
export function turnLens(t:number) {
  if(t>=turnDuration)return shots('sky',t-turnDuration);
  const [,depth,yaw,pitch,bank,fov,x,y]=readMarker(t);
  const a=rad(yaw), p=rad(pitch), roll=rad(bank);
  const forward=horizontal.clone().multiplyScalar(Math.cos(a)*Math.cos(p))
    .addScaledVector(right,Math.sin(a)*Math.cos(p)).addScaledVector(up,Math.sin(p));
  const r=new T.Vector3().crossVectors(forward,up).normalize().applyAxisAngle(forward,-roll);
  const u=new T.Vector3().crossVectors(r,forward);
  const half=depth*Math.tan(rad(fov*.5));
  const target=arcPoint(distanceAt(t)).addScaledVector(r,-2*(x-.5)*half*16/9).addScaledVector(u,2*(y-.5)*half);
  const eye=target.clone().addScaledVector(forward,-depth);
  const handover=smootherstep(1.552,turnDuration,t);
  const extrapolate=(key:'eye'|'target'):V3=>lerpV(landing[key],following[key],(t-turnDuration)/.0001);
  const value=(key:'roll'|'fov')=>lerp(landing[key],following[key],(t-turnDuration)/.0001);
  return {eye:lerpV(eye.toArray(),extrapolate('eye'),handover),
    target:lerpV(target.toArray(),extrapolate('target'),handover),
    fov:lerp(fov,value('fov'),handover),roll:lerp(roll,value('roll'),handover)};
}
