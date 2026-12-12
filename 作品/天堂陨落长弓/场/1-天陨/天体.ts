// 地面与太空共用同一套角尺度。视线起点在 +Z，血月位于原点，太阳始终在它后方。
// 普通月球沿同半径的弧线移到左上，接近母体时靠真实透视自然离开画幅。
import type { V3 } from '@engine/core/坐标.ts';
import * as T from 'three';
import { rad, clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import timeline from './时间线.ts';

export const spaceCut=.88;
export const rupture = timeline.events.rupture.sec - timeline.events.escape.sec;
export const contact = rupture - .37;
export const moonSide=1.64;
export const satelliteTilt:V3=[.184,.184,-.029];
export const viewTilt=new T.Quaternion().setFromEuler(new T.Euler(.238,-.395,-.031,'YXZ'));
export const groundScale=43;
export const orbitRadius=1520/groundScale;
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

// 命中点取中线最前一格的表面，包含这一下心跳的收缩量。
export const halfSide=moonSide*.5;
export const spacing=halfSide/30;
export const atCore: V3 = new T.Vector3(0,0,25.5*spacing*(1+.007*Math.sin(contact*7.38))).applyQuaternion(viewTilt).toArray();

export const incoming=new T.Vector3(-1.07,-.68,2.66);
export const target=new T.Vector3(...atCore);
export const forward=target.clone().sub(incoming).normalize();
// 环形网格在局部 XY 面。两次压缩波沿同一条入射轴出发，随摄影机绕行自然产生透视缩短。
const normalTurn=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),forward));
export const shockTurn:V3=[normalTurn.x,normalTurn.y,normalTurn.z];
export const coreAxis=target.clone().addScaledVector(forward,-target.dot(forward));

// 首波掠过近景才退开，给破壳留出一段快速扩张的行程。转向后贴着中间一束加速跟入箭群。
export function strikeLens(sec:number) {
  const far=1-clamp01((sec-spaceCut)/(contact-spaceCut));
  const u=smoothstep(contact-1.41,rupture+.2,sec);
  const passage=(orbitRadius-6.39)*(1-(1-far)**1.46)**1.94;
  const t=sec-rupture;
  const shock=t<0 ? 0 : Math.sin(t*61)*Math.exp(-t*8);
  const open=smoothstep(.025,.71,t);
  const dive=smoothstep(.92,2.53,t);
  const pull=smoothstep(.039,.82,t)*(1-smoothstep(1.054,2.01,t));
  const orbit=smoothstep(.03,1.58,t);
  const eye:V3=[
    lerp(-.57+.68*u-.24*open+.57*far**3,1.12+1.82*orbit,pull),
    lerp(.25-.29*u-2.19*dive-.25*far**3,.26+.14*orbit,pull),
    lerp(6.39+passage-2.81*u+2.19*open-1.94*dive,13.61+1.05*(orbit-.66),pull),
  ];
  const target:V3=[
    (-.55*(1-u)-.15*u*(1-open)-.47*dive+.55*far**3)*(1-pull),
    (-.31*(1-u)-.08*u*(1-open)-3.77*dive+.31*far**3)*(1-pull)+.023*shock,
    (.09+.29*dive)*(1-pull),
  ];
  const fov=lerp(38.2+13*far-1.9*u+4.35*open+2.2*dive,44,pull)+1.53*shock;
  const roll=.078*(1-u)-.061*open-.134*dive+.065*pull*orbit;
  return {eye,target,fov,roll};
}
