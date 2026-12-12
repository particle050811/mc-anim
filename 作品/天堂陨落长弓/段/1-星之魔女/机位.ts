// 局部 Y 朝上。脚点取主世界原始 3×3 草地正中，弓、肩后和追拍一直用同一条世界方向。
import { gameToScene, type Origin, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lensToFov, rigSpline, type SplineKey } from '@engine/core/机位.ts';
import { deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { releaseSec, poseOrigin } from '../../场/1-天陨/时间线.ts';

import { clearing, stageYaw, skyAngle, bearing, moonDir } from '../../场/1-天陨/起弓点.ts';
export { clearing, stageYaw, moonDir };

const c = Math.cos(stageYaw), s = Math.sin(stageYaw);
export const toWorld = ([x,y,z]: V3): V3 =>
  [clearing[0]+c*x+s*z, clearing[1]+y, clearing[2]-s*x+c*z];

const openingBow: V3 = [.87,1.755,-2.52];
const artScale = 1.035;
export const apertureDistance = 2.56;
export const castProps = {skyAngle,bearing,openingBow,artScale};
export const flight = (age:number) => Math.max(0,age)*389;
const release = releaseSec-poseOrigin;
const lens = (eye: V3,target: V3,fov:number,roll=0) => ({eye,target,fov,roll});

const mark=(t:number,pos:V3,tgt:V3,fov:number,roll:number):SplineKey=>
  [t,{pos,tgt,lens:fovToLens(fov,16/9),roll}];
// 交到手里之前和之后沿同一条摄影轨。弓转腕时镜头快半步从弦侧绕开，弦不会钉在眼前。
const receive:SplineKey[]=[
  mark(-2.75,[openingBow[0]+apertureDistance,openingBow[1],openingBow[2]],openingBow,36,0),
  mark(-1.48,[3.41,1.74,-2.56],openingBow,36,.004),
  mark(-.5,[3.12,1.57,-2.77],[.831,1.717,-2.5],36,.028),
  mark(-.06,[3.,1.42,-2.69],[.752,1.606,-2.07],37,.019),
  mark(.27,[3.05,1.33,-2.04],[.518,1.411,-1.344],41,-.008),
  mark(.62,[2.81,1.14,-1.06],[.357,1.204,-.524],39,-.049),
  mark(.884,[2.54,1.012,-.49],[.178,1.034,-.182],35,-.034),
  mark(1.31,[2.768,.89,-.32],[.078,.932,.13],39,-.018),
  mark(1.85,[2.84,.837,-.312],[.059,1.01,.232],39,-.006),
  mark(2.25,[2.12,1.113,-.278],[.029,1.302,.326],31,-.041),
  mark(2.92,[1.83,1.147,.052],[.016,1.304,.339],31.2,-.054),
  mark(3.45,[2.31,1.039,.295],[0,1.219,.132],35.2,-.045),
  mark(3.74,[2.38,.998,.382],[0,1.228,.072],35.9,-.035),
];

export function cameraAt(sec: number) {
  if(sec<3.73){
    const rig=rigSpline(receive,sec,{头:'停',endMode:'带速'});
    return lens(rig.pos,rig.tgt,lensToFov(rig.lens,16/9),rig.roll);
  }
  if (sec<4.62) {
    const rise = smoothstep(3.61,4.90,sec);
    return lens([2.75-.39*rise,1.06+.08*rise,-1.57+.20*rise],[.02,.976+.192*rise,-.012],40-2*rise,-.033-.018*rise);
  }
  if (sec<5.93) {
    // 低机位从草面后退，脚下和远月同框。方块树留在月亮下方标尺度。
    const pan = smoothstep(4.42,6.15,sec);
    const eye: V3 = [2.74-.43*pan,.48+.065*pan,1.59+.8*pan];
    const yaw = lerp(.735,.611,pan);
    return lens(eye,[eye[0]-Math.sin(yaw),eye[1]+.323,eye[2]-Math.cos(yaw)],65-.85*pan,-.019);
  }
  const age = sec-release;
  if (age<.05) {
    const push = smoothstep(5.8,6.63,sec);
    const eye: V3 = [1.83-.39*push,.726-.147*push,1.51-.32*push];
    const kick = smoothstep(0,.047,age);
    return lens(eye,[eye[0]-.514,eye[1]+.409+.06*kick,eye[2]-.836],53-3.2*push+5*kick,-.066);
  }
  // 三帧后切到树梢外，保持原速，逐渐追近到下一镜的贴箭景别。
  const chase = smoothstep(.073,.387,age);
  const run = flight(age)+.48;
  const x = .27+moonDir[0]*run, y = 1.26+moonDir[1]*run, z = -.15+moonDir[2]*run;
  return lens([x+lerp(7.4,1.71,chase),y+lerp(-1.8,.06,chase),z+lerp(7.1,.58,chase)],
    [x-.11,y-lerp(1.16,.172,chase),z+lerp(2.03,.285,chase)],lerp(59,41,chase),-.035+.055*chase);
}

export const castRig = (sec:number, origin: Origin) => {
  const {eye,target,fov,roll} = cameraAt(sec);
  return {
    pos: gameToScene(toWorld(eye),origin), tgt: gameToScene(toWorld(target),origin),
    lens:fovToLens(fov,16/9), roll:deg(roll),
  };
};
