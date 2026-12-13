// 保留横向视差，穿过较薄一侧的裂口。前锋过镜、实体细节和摄影机取同一条眼线。
// 当散星飞向主世界时，镜头已经回到星图拿来接续的原轨道。
import { smoothstep, smootherstep } from '@engine/core/数学.ts';
import * as T from 'three';
import { rupture, strikeLens, spaceCut, viewTilt } from './天体.ts';

// 方月转过一小段弧，箭轨、观察距离和白闪仍走原镜头。遮日膜随外壳一起转动。
// 余转在箭尖进入轮廓前结束。后续受击点、板块的支点和各机位仍用同一组初始姿态。
export function lunarAttitude(sec:number){
  const tilt=smootherstep(.52,spaceCut,sec)*(1-smootherstep(1.36,2.126,sec));
  return new T.Quaternion().setFromEuler(new T.Euler(.113*tilt,-.246*tilt,0,'YXZ')).multiply(viewTilt);
}

export function novaLens(sec:number):ReturnType<typeof strikeLens>{
  const shot=strikeLens(sec);
  const t=sec-rupture;
  if(t<=0||t>=1.94)return shot;
  const follow=smoothstep(.055,.82,t)*(1-smootherstep(1.12,1.94,t));
  const arch=smootherstep(.004,.316,t)*(1-smootherstep(.367,.99,t));
  const {eye,target}=shot;
  const reach=1-.431*follow;
  return {...shot,eye:[
    target[0]+reach*(eye[0]-target[0])-.62*arch,
    target[1]+reach*(eye[1]-target[1])-.20*arch,
    target[2]+reach*(eye[2]-target[2]),
  ]};
}
