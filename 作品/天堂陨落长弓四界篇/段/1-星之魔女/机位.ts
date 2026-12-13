// 局部 Y 朝上。脚点取主世界原始 3×3 草地正中，弓、肩后和追拍一直用同一条世界方向。
import { gameToScene, type Origin, type V3 } from '@engine/core/坐标.ts';
import { fovToLens, lensToFov, rigSpline, type SplineKey } from '@engine/core/机位.ts';
import { deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { flight, headOffset } from '../../场/1-天陨/轨道.ts';
import { releaseSec, poseOrigin, receivePose } from '../../场/1-天陨/时间线.ts';

import { clearing, stageYaw, skyAngle, bearing, moonDir } from '../../场/1-天陨/起弓点.ts';
export { clearing, stageYaw, moonDir };

const c = Math.cos(stageYaw), s = Math.sin(stageYaw);
export const toWorld = ([x,y,z]: V3): V3 =>
  [clearing[0]+c*x+s*z, clearing[1]+y, clearing[2]-s*x+c*z];

const artScale = 1.035;
export const castProps = {skyAngle,bearing,artScale};
export { flight };
const release = releaseSec-poseOrigin;
const lens = (eye: V3,target: V3,fov:number,roll=0) => ({eye,target,fov,roll});

const mark=(t:number,pos:V3,tgt:V3,fov:number,roll:number):SplineKey=>
  [t,{pos,tgt,lens:fovToLens(fov,16/9),roll}];
// 面板只在银河显示。首次切到人物时先容纳后撤的脚，转肩后推到侧脸。
const receive:SplineKey[]=[
  mark(receivePose,[2.78,.985,-.53],[.056,.988,.035],40,-.018),
  mark(2.70,[2.65,.972,-.36],[.052,1.057,.152],39,-.027),
  mark(3.10,[2.14,1.131,.07],[.016,1.229,.267],32.7,-.054),
  mark(3.53,[2.33,1.028,.321],[0,1.213,.106],35.7,-.041),
];

export function cameraAt(sec:number){
  // 尾尖扫过近景前切到全身。星空最后一帧与人物第一帧共用投影。
  if(sec<3.54){
    const rig=rigSpline(receive,Math.max(sec,receivePose),{头:'停',endMode:'带速'});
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
    // 主体偏左，连同树梢和近侧星门拍入画面。回拉时不跨过角色中轴。
    const eye: V3 = [2.66+.25*push,.41+.032*push,1.45+.24*push];
    const kick = smoothstep(0,.047,age);
    return lens(eye,[eye[0]-.591,eye[1]+.305+.065*push+.034*kick,eye[2]-.812],61.4+1.2*push+3*kick,-.044);
  }
  // 三帧后切到树梢外，保持原速，逐渐追近到下一镜的贴箭景别。
  const chase = smoothstep(.073,.387,age);
  const run = flight(age)+headOffset;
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
