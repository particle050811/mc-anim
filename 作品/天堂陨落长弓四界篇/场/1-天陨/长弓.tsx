import { createContext,useContext } from 'react';
import { mod, lerp } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { Relic } from './神弓.tsx';
import { splitCells } from './星弓/像素弓臂.ts';
import type { V3 } from '@engine/core/坐标.ts';
import idle from 'asset:贴图/天陨/待机';
import early from 'asset:贴图/天陨/蓄力初';
import mid from 'asset:贴图/天陨/蓄力中';
import full from 'asset:贴图/天陨/蓄力满';
import idleMask from 'asset:贴图/天陨/待机遮罩';
import earlyMask from 'asset:贴图/天陨/蓄力初遮罩';
import midMask from 'asset:贴图/天陨/蓄力中遮罩';
import fullMask from 'asset:贴图/天陨/蓄力满遮罩';
import catalyst from 'asset:贴图/天陨/无尽催化剂';
import block from 'asset:贴图/天陨/无尽块';

// 1.12.2-3.3.0.37 的 idle.png.mcmeta 和 pull_*.png.mcmeta 共用同一条 20Hz 动图帧序。
const frames = [0,0,0,1,1,1,2,2,2,3,3,4,4,5,6,7,8,7,6,5,4,4,3,3,2,2,2,1,1,1];
const strips = (asset:string) => {
  const {w,h,px} = png(asset);
  return Array.from({length:h/w},(_,i):Png=>({w,h:w,px:px.subarray(4*i*w*w,4*(i+1)*w*w)}));
};
const animated = (asset:string) => {
  const sprites=strips(asset);
  return (sec:number)=>sprites[frames[mod(Math.floor(sec*20),frames.length)]];
};
export const catalystAt=animated(catalyst);
export const infinityBlockAt=animated(block);
const bows=[idle,early,mid,full].map(animated);
const masks=[idleMask,earlyMask,midMask,fullMask].map(animated);

export const bowMaskAt = (sec:number,phase=0) => masks[phase](sec);
export const bowAt = (sec:number, phase=0) => bows[phase](sec);

// 八道彩芒沿弦交替流动。白闪取自催化剂自身的动画，弦亮度沿用原遮罩的明度脉冲。
const rays=[[8,0],[13,2],[15,8],[13,13],[7,15],[2,13],[0,7],[2,2]];
const toneMap=new WeakMap<Png,V3[]>();
function colors(frame:Png){
  const saved=toneMap.get(frame);
  if(saved)return saved;
  const palette=rays.map(([x,y]):V3=>{
    const i=4*(x+y*frame.w);
    const channel=(n:number)=>(frame.px[i+n]/255)**2.55;
    return [channel(0),channel(1),channel(2)];
  });
  toneMap.set(frame,palette);
  return palette;
}
const pulse=new WeakMap<Png,number>();
function luminance(mask:Png):number{
  const saved=pulse.get(mask);
  if(saved!==undefined)return saved;
  let sum=0,alpha=0;
  for(let i=0;i<mask.px.length;i+=4){
    sum+=Math.max(mask.px[i],mask.px[i+1],mask.px[i+2])*mask.px[i+3];
    alpha+=mask.px[i+3];
  }
  const value=alpha?sum/(255*alpha):0;
  pulse.set(mask,value);
  return value;
}
export function bowLightAt(sec:number,phase=0){
  const a=colors(catalystAt(sec)),b=colors(catalystAt(sec+.05));
  const f=mod(sec*20,1);
  const tones=a.map((v,i):V3=>[lerp(v[0],b[i][0],f),lerp(v[1],b[i][1],f),lerp(v[2],b[i][2],f)]);
  return {tones,breath:luminance(bowMaskAt(sec,phase))};
}
// 2026-12-13 用户选定试镜 3 号断星。正片、片尾和封面默认共用该格面，试镜仍可切回星银。
export const BowLimbs=createContext(splitCells);
export function HeavenBow({sec,phase=0,charge=0,draw=0}:{
  sec:number;phase?:number;charge?:number;draw?:number;
}){
  const limbs=useContext(BowLimbs);
  return <Relic limbs={limbs} time={sec} charge={charge} draw={draw} {...bowLightAt(sec,phase)}/>;
}
