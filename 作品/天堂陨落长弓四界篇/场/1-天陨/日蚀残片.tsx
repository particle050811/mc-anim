// 同一组月壳始终留在日心附近。片尾相机面对原星体的 +Z 面，只换到地面的观测坐标。
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { rad } from '@engine/core/数学.ts';
import { orbitRadius,sunArcseconds } from './天体.ts';
import { novaBearing,afterDay,daybreakStart } from './耀变.ts';
import { moonAge } from './月壳动力.ts';
import { RemnantField } from './余辉.tsx';
import timeline from './时间线.ts';

export const eclipseDay=afterDay;
export const dawnSlope=Math.tan(rad(sunArcseconds/7200));
const sun=new T.Vector3(...novaBearing).normalize();
const right=sun.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=right.clone().cross(sun);
const orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,sun.clone().negate()));

// 广角下原月宽约八个 1080p 像素。对遗迹取固定等效长焦，方日本体、地形和灯位保持原视角。
// 缩进远裁面时连同空间深度一起等比变换，壳层仍能彼此遮挡，位于地面云和坠岛后方。
const distance=2470;
const scale=distance*5.8/orbitRadius;
export function twilightShot(sec:number,eye:T.Vector3){
  const elapsed=moonAge(timeline.events.daybreak.sec*60)+(sec-daybreakStart);
  return {center:eye.clone().addScaledVector(sun,distance),orientation,scale,elapsed,groundSec:sec};
}

export function EclipseRemnants({sec}:{sec:number}){
  const camera=useThree(s=>s.camera);
  return sec>=daybreakStart ? <RemnantField {...twilightShot(sec,camera.position)}/> : null;
}
