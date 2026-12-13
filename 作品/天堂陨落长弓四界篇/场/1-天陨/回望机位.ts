// 回望时，镜头先从运动轴后方看散开的月壳，随后偏向侧面让出天境俯冲的入画点。
// 摄影棚随主箭平移，月心相对于主箭的位置仍取自正面实距轨迹。
import * as T from 'three';
import { clamp01, lerp, rad } from '@engine/core/数学.ts';
import { moonAge } from './月壳动力.ts';
import { contact, forward, impactSeconds, physicalOrbit, rupture } from './轨道.ts';
import { arcPoint, distanceAt, lift, away } from './天折轨迹.ts';
import { islandStart } from './天折抵岸.ts';
import timeline from './时间线.ts';

const orientation=new T.Quaternion().setFromUnitVectors(forward,lift);
const scale=4.25;
const vertical=new T.Vector3(0,1,0);

export function reverseShot(sec:number,time:number){
  const elapsed=moonAge(timeline.events.turn.sec*60)+sec;
  const tip=arcPoint(distanceAt(time));
  const offset=physicalOrbit(impactSeconds+(rupture-contact)+elapsed).tip;
  const center=tip.clone().sub(offset.applyQuaternion(orientation).multiplyScalar(scale));
  const u=clamp01(time/islandStart);
  const angle=rad(17+22*u),fov=lerp(51,47,u),distance=lerp(30,21,u);
  const look=lift.clone().multiplyScalar(-Math.cos(angle)).addScaledVector(away,Math.sin(angle));
  const level=vertical.clone().cross(look).negate().normalize();
  const right=look.clone().cross(lift).normalize().applyAxisAngle(look,-rad(6-8*u));
  const roll=Math.atan2(look.clone().negate().dot(level.clone().cross(right)),level.dot(right));
  const up=right.clone().cross(look);
  const half=distance*Math.tan(rad(.5*fov));
  const target=tip.clone().addScaledVector(right,2*(.067-.051*u)*half*16/9)
    .addScaledVector(up,2*(-.052-.142*u)*half);
  const eye=target.clone().addScaledVector(look,-distance);
  return {lens:{eye:eye.toArray(),target:target.toArray(),roll,fov},moon:{center,orientation,scale,elapsed}};
}
