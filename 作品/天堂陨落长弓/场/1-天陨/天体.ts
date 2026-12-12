// 双月在发射点等距。追拍时相机和亮点已经离地，月心始终固定，距离随实际进度缩短。
import type { V3 } from '@engine/core/坐标.ts';
import * as T from 'three';
import { rad, clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { chase, contact, escapeAge, forward, groundScale, orbitAt, orbitRadius, rupture, spaceCut, target } from './轨道.ts';
export { atCore, contact, forward, groundScale, halfSide, incoming, moonSide, orbitRadius, rupture, spaceCut, spacing, target, viewTilt } from './轨道.ts';

export const satelliteTilt:V3=[.184,.184,-.029];
export const solarDistance=1.16;
export const sunHalf=.289;
export const sunX=-.048, sunY=.036;
export const sunPerspective=1.06;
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

export function strikeLens(sec:number){
  const base=impactLens(sec);
  if(sec>=contact)return base;
  const {tip}=orbitAt(sec+escapeAge);
  const u=clamp01((sec-spaceCut)/(contact-spaceCut));
  const approach=smoothstep(contact-.225,contact-.009,sec);
  // 出云后加速，镜头一度落后。横越到外侧时追上，近月再放开，让主体冲出取景中心。
  const lag=smoothstep(spaceCut,1.354,sec)*(1-smoothstep(1.354,2.069,sec));
  const overtake=smoothstep(1.306,1.962,sec)*(1-smoothstep(1.962,2.55,sec));
  const release=smoothstep(2.039,2.69,sec)*(1-smoothstep(2.69,3.098,sec));
  const right=tip.x+chase.right/groundScale-.018*lag+.012*overtake-.024*release;
  const up=tip.y+chase.up/groundScale-.014*lag+.013*overtake+.01*release;
  const back=chase.back/groundScale+.148*lag-.025*overtake+.11*release;
  // 镜头跟随亮点接近，最后放它独自冲进月壳。用平滑的最大值接上爆裂前的固定观察距离。
  const z=tip.z+back-base.eye[2];
  const stop=1.42;
  const gap=z>stop?z:z< -stop?0:(z+stop)**2/(4*stop);
  const eye:V3=[lerp(right,base.eye[0],approach),lerp(up,base.eye[1],approach),base.eye[2]+gap];
  const focus=smoothstep(0,.88,u);
  const aim:V3=[lerp(right,base.target[0],focus),lerp(up,base.target[1],focus),.09];
  return {eye,target:aim,fov:lerp(chase.fov,base.fov,smoothstep(0,.962,u)),roll:lerp(chase.roll,base.roll,focus)-.075*lag+.037*overtake};
}
