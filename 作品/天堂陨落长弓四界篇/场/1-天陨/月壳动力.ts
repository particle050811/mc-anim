// 三个机位共用月心坐标，方壳边长 1.64，正面向 +Z。每次由年龄解析求解，不以渲染顺序积分。
// 爆发时钟在时间线，正面用段内秒减 rupture，异地机位由全片帧号换算。
import * as T from 'three';
import { smoothstep, smootherstep } from '@engine/core/数学.ts';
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
// 入口沿左下到右上形成不均匀的剪切带。按方壳原有的接缝次序记录滞后、冲量差、翻转和热传递。
// 留在右侧的大块滞后并露出冷面，先动的薄层从左下破口和相邻卷须之间掀出。
const lips=[
  [.082,-.47,-.61,.24,-.37],
  [.017,.14,.35,.85,.31],
  [.043,-.23,-.31,.43,-.12],
  [.013,.29,.53,.58,.27],
  [.000,.46,.76,1.10,-.19],
  [.065,-.34,-.68,.31,.37],
] as const;
function bodyPlan(){
  return shellModel().plates.map(({id,pivot,volume,direction,seed})=>{
    const mass=smoothstep(.03,.166,volume);
    const front=Math.max(0,direction.z);
    const pocket=id<6;
    const path=pivot.length()-.56*direction.z;
    const sector=.46*sin(3.7*pivot.x+1.6*pivot.z)+.36*cos(4*pivot.y-2*pivot.x)+.18*sin(53*seed);
    const [lag,push,twist,conduct,slip]=lips[id]??[
      .032*(1-sector),.26*sector,.48*sector,.54+.28*sector+.13*seed,.18*sin(seed*39)];
    const arrival=.017+.087*path+.039*mass+.022*seed+lag;
    const skew=new T.Vector3(sin(51*seed),cos(seed*31),sin(seed*13+.84)).normalize();
    const tangent=direction.clone().cross(skew).normalize();
    const outward=direction.clone().setZ(direction.z*(pocket?.32:.83))
      .addScaledVector(tangent,.041+.084*seed).normalize();
    const axis=pocket ? new T.Vector3(-direction.y,direction.x,0).normalize().addScaledVector(skew,.32).normalize()
      : tangent.clone().addScaledVector(outward,.4*seed-.2).normalize();
    const rapid=2.06+.68*seed-.61*mass+.44*front;
    const torque=(pocket?2.42:1.05)+1.41*(1-mass)+.59*seed;
    const shockBack=.44+.28*(1-seed)+.13*mass-.083*front;
    return {id,pivot,mass,seed,arrival,outward,axis,rapid,torque,shockBack,tangent,pocket,lag,push,twist,conduct,slip};
  });
}

let plan: ReturnType<typeof bodyPlan> | undefined;
type Plate=ReturnType<typeof bodyPlan>[number];

// 将快速破壳和慢速余骸接到同一条单调时间曲线上。弹出段有有限上升时间，避免一帧跳距。
// 外层先遇回压，内层稍后被追上而再亮。反向的是相对抛出物的激波，碎块仍向外走。
function state(body:Plate,age:number,layer:number):MoonFragment{
  const {id,pivot,mass,seed,arrival,outward,axis,rapid,torque,shockBack,tangent,pocket}=body;
  // 突破时局部压差左右运动，外围气体把冲量摊开后进入共同膨胀段。所有机位都用同一条时间曲线。
  const {lag,push,twist,conduct,slip}=body;
  const settle=smootherstep(2.65,12.8,age);
  const early=1-settle;
  const since=age-arrival+lag*settle;
  const t=Math.max(0,since);
  const impulse=1-exp(-t*23);
  const travel=Math.log1p(1.42*(t-impulse/23))/1.42;
  const peel=Math.max(0,since-(layer===1?.124+.08*mass:.057+.06*seed));
  const detach=layer===0?0:Math.log1p(2.1*(peel-(1-exp(-peel*19))/19))/2.1;
  const rebound=(pocket?.257:.112)*(1-.35*mass)*impulse*impulse;
  const shear=early*(1-exp(-t*6.1))**2;
  const drift=rapid*travel+rebound+(layer===1?-.31:.72)*detach+push*shear*(pocket?1.22:1.07);
  const curl=(layer===1?-.39:.65)*detach;
  const spin=new T.Quaternion().setFromAxisAngle(axis,torque*travel+.71*rebound+curl+twist*shear*1.19)
    .multiply(new T.Quaternion().setFromAxisAngle(tangent,1.74*curl+slip*shear*2.06));
  const center=pivot.clone().addScaledVector(outward,drift).addScaledVector(tangent,curl*.51+slip*shear);
  const reverseAt=shockBack+lag*early+(layer===1?.11:layer===2?-.07:0);
  const reverse=Math.exp(-(((age-reverseAt)/(.066+.042*seed))**2));
  const temp=(.81+.39*seed)*smoothstep(0,.046,t)*(.89*exp(-1.13*t)+.11*exp(-.038*t))
    +reverse*(.34+.25*(1-mass));
  // 入口冲量塑造冷面与炽热断口的明暗差，内层仍能从星核得到二次加热。
  const heat=temp*(1-.61*(1-conduct)*(1-settle));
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
