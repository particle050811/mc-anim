// 只在下界入场试镜的负秒调用。机位和地形选区共用，局部 Y 向上，末段延用正式第一段的切线。
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lerpRig, rigSpline, type SplineKey } from '@engine/core/机位.ts';
import { smoothstep } from '@engine/core/数学.ts';

export const roofLead=1.25;
export const roofHit=-.8;
const shot=(sec:number,eye:V3,aim:V3,fov:number,roll:number):SplineKey=>
  [sec,{pos:gameToScene(eye),tgt:gameToScene(aim),lens:fovToLens(fov,16/9),roll}];

const approach:SplineKey[]=[
  shot(-1.25,[22.4,88.7,8.8],[-1.65,78,-2.8],49,-6),
  shot(-1.08,[15.32,89.04,7.75],[-.9,78,-1.66],51,-9),
  shot(-.914,[9.17,90.38,5.34],[-.34,77.65,-.91],54,-11),
  shot(-.80,[5.47,90.15,3.39],[-.14,76.66,-.38],58,-9),
  shot(-.705,[3.34,87.37,2.05],[-1.28,71.63,-.31],61,-6),
  shot(-.608,[1.85,80.32,.96],[-2.84,58.26,-.97],67,-1),
  shot(-.50,[.63,65.1,.03],[-5.41,29.55,-3.04],72,4),
  shot(-.422,[1.7,53.51,-.53],[-5.72,11.06,-4.13],74,5),
  shot(-.322,[10.47,42.17,-1.23],[-3.93,5.2,-4.63],70,.7),
  shot(-.202,[27.95,30.45,-2.19],[-2.8,4.22,-6.8],64,-6.7),
  shot(-.096,[37.97,25.44,.08],[-3.58,3.56,-6.63],60,-11.7),
  shot(0,[36.6,23,1.32],[-3.6,3.4,-6],59,-13),
];

export function roofRig(sec:number,ground:readonly SplineKey[]){
  const [begin,next]=ground;
  const incoming=rigSpline(approach,sec);
  if(sec<=-.096)return incoming;
  const handoff=lerpRig(begin[1],next[1],(sec-begin[0])/(next[0]-begin[0]),{lensMode:'对数'});
  return lerpRig(incoming,handoff,smoothstep(-.096,-.013,sec),{lensMode:'对数'});
}
