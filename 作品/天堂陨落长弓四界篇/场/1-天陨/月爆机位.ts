// 从原来的斜侧切面移到裂口前，跟住最先掀开的六块。前锋过镜、实体细节和摄影机取同一条眼线。
// 当散星飞向主世界时，镜头已经回到星图拿来接续的原轨道。
import { smoothstep, smootherstep } from '@engine/core/数学.ts';
import { rupture, strikeLens } from './天体.ts';

export function novaLens(sec:number):ReturnType<typeof strikeLens>{
  const shot=strikeLens(sec);
  const t=sec-rupture;
  if(t<=0||t>=1.94)return shot;
  const follow=smoothstep(.055,.82,t)*(1-smootherstep(1.12,1.94,t));
  const arch=smootherstep(.004,.316,t)*(1-smootherstep(.367,.99,t));
  const {eye,target}=shot;
  const reach=1-.431*follow;
  return {...shot,eye:[
    target[0]+reach*(eye[0]-target[0])-1.98*arch,
    target[1]+reach*(eye[1]-target[1])-.93*arch,
    target[2]+reach*(eye[2]-target[2]),
  ]};
}
