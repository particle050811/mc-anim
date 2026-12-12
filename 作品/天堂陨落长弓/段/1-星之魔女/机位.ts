// 局部 Y 朝上。脚点取主世界原始 3×3 草地正中，弓、肩后和追拍一直用同一条世界方向。
import { gameToScene, type Origin, type V3 } from '@engine/core/坐标.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { deg, lerp, lerpV, rad, smoothstep } from '@engine/core/数学.ts';
import { releaseSec } from '../../场/1-天陨/时间线.ts';

export const clearing: V3 = [7952.5,110,-5505.5];
export const stageYaw = rad(135);
const c = Math.cos(stageYaw), s = Math.sin(stageYaw);
export const toWorld = ([x,y,z]: V3): V3 =>
  [clearing[0]+c*x+s*z, clearing[1]+y, clearing[2]-s*x+c*z];

const skyAngle = rad(37), bearing = rad(-11);
const openingBow: V3 = [.87,1.087,-2.82];
const artScale = 1.035;
export const castProps = {skyAngle,bearing,openingBow,artScale};
export const moonDir: V3 = [Math.sin(bearing)*Math.cos(skyAngle), Math.sin(skyAngle), -Math.cos(bearing)*Math.cos(skyAngle)];
export const flight = (age:number) => Math.max(0,age)*389;
const release = releaseSec-8;
const lens = (eye: V3,target: V3,fov:number,roll=0) => ({eye,target,fov,roll});

export function cameraAt(sec: number) {
  if (sec<2.12) {
    const open = smoothstep(.11,1.23,sec), turn = smoothstep(.87,2.58,sec);
    // 原物品第一行透明，用其余 15 行可见像素的投影对齐上一镜。
    const center: V3 = [openingBow[0],openingBow[1]-artScale/32,openingBow[2]];
    const distance = artScale*(1/32+15/32/.72/Math.tan(rad(18)));
    const eye = lerpV([center[0]+distance,center[1],center[2]], [3.05-.41*turn,.91-.05*turn,-1.12-.41*turn],open);
    return lens(eye,lerpV(center,[0,.936+.08*turn,.19],open),36+5*open-2*turn,-.026*open);
  }
  if (sec<3.73) {
    const slide = smoothstep(2.08,3.46,sec);
    return lens([2.18+.14*slide,1.15-.09*slide,-.77+1.11*slide],[0,1.36-.12*slide,.49-.29*slide],32+4*slide,-.04);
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
