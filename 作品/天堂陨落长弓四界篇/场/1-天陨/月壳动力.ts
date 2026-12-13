// 三个机位共用月心坐标，方壳边长 1.64，正面向 +Z。每次由年龄解析求解，不以渲染顺序积分。
// 爆发时钟在时间线，正面用段内秒减 rupture，异地机位由全片帧号换算。
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import { ruptureSec } from './时间线.ts';
import { viewTilt } from './天体.ts';
import { shellModel } from './月壳格.ts';

export const moonAge=(fullFrame:number)=>fullFrame/60-ruptureSec;
export type MoonFragment={
  id:number; pivot:T.Vector3; center:T.Vector3; spin:T.Quaternion;
  heat:number; arrival:number; mass:number; reverse:number;
};
const {sin,cos,exp}=Math;

// 激波先穿过密度较低的正面破口。背面的出射孔和棱角有不同的柱密度。
// 在喷口附近横向分流，六瓣壳板能掀起，未受冲刷的四角仍维持方形剪影。
function bodyPlan(){
  return shellModel().plates.map(({id,pivot,volume,direction,seed})=>{
    const mass=smoothstep(.03,.166,volume);
    const front=Math.max(0,direction.z);
    const pocket=id<6;
    const path=pivot.length()-.56*direction.z;
    const arrival=.017+.087*path+.039*mass+.022*seed;
    const skew=new T.Vector3(sin(51*seed),cos(seed*31),sin(seed*13+.84)).normalize();
    const tangent=direction.clone().cross(skew).normalize();
    const outward=direction.clone().setZ(direction.z*(pocket?.32:.83))
      .addScaledVector(tangent,.041+.084*seed).normalize();
    const axis=pocket ? new T.Vector3(-direction.y,direction.x,0).normalize().addScaledVector(skew,.32).normalize()
      : tangent.clone().addScaledVector(outward,.4*seed-.2).normalize();
    const rapid=2.06+.68*seed-.61*mass+.44*front;
    const torque=(pocket?2.42:1.05)+1.41*(1-mass)+.59*seed;
    const shockBack=.44+.28*(1-seed)+.13*mass-.083*front;
    return {id,pivot,mass,seed,arrival,outward,axis,rapid,torque,shockBack,tangent,pocket};
  });
}

let plan: ReturnType<typeof bodyPlan> | undefined;
type Plate=ReturnType<typeof bodyPlan>[number];

// 将快速破壳和慢速余骸接到同一条单调时间曲线上。弹出段有有限上升时间，避免一帧跳距。
// 外层先遇回压，内层稍后被追上而再亮。反向的是相对抛出物的激波，碎块仍向外走。
function state(body:Plate,age:number,layer:number):MoonFragment{
  const {id,pivot,mass,seed,arrival,outward,axis,rapid,torque,shockBack,tangent,pocket}=body;
  const t=Math.max(0,age-arrival);
  const impulse=1-exp(-t*23);
  const travel=Math.log1p(1.42*(t-impulse/23))/1.42;
  const peel=Math.max(0,age-arrival-(layer===1?.124+.08*mass:.057+.06*seed));
  const detach=layer===0?0:Math.log1p(2.1*(peel-(1-exp(-peel*19))/19))/2.1;
  const rebound=(pocket?.257:.112)*(1-.35*mass)*impulse*impulse;
  const drift=rapid*travel+rebound+(layer===1?-.31:.72)*detach;
  const curl=(layer===1?-.39:.65)*detach;
  const spin=new T.Quaternion().setFromAxisAngle(axis,torque*travel+.71*rebound+curl)
    .multiply(new T.Quaternion().setFromAxisAngle(tangent,1.74*curl));
  const center=pivot.clone().addScaledVector(outward,drift).addScaledVector(tangent,curl*.51);
  const reverseAt=shockBack+(layer===1?.11:layer===2?-.07:0);
  const reverse=Math.exp(-(((age-reverseAt)/(.066+.042*seed))**2));
  const heat=(.81+.39*seed)*smoothstep(0,.046,t)*(.89*exp(-1.13*t)+.11*exp(-.038*t))
    +reverse*(.34+.25*(1-mass));
  return {id,pivot:pivot.clone(),center:center.applyQuaternion(viewTilt),
    spin:spin.premultiply(viewTilt),mass,arrival,heat,reverse};
}

/** 板块的静止格 p 先减 pivot，再绕 spin 转动并平移到 center。返回结果已经应用初始倾角。 */
export function moonFragments(age:number,layer:0|1|2=0):MoonFragment[]{
  plan??=bodyPlan();
  return plan.map(body=>state(body,age,layer));
}

/** 喷口、飞屑和所在的表皮共享同一次破壳。 */
export function plateRelease(id:number){
  plan??=bodyPlan();
  return plan[id].arrival;
}
