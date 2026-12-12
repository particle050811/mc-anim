import { mod } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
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

export const bowAt = (sec:number, phase=0) => bows[phase](sec);

export function HeavenBow({sec, phase=0, charge=0}: {sec:number; phase?:number; charge?:number}) {
  // 原物品沿左下到右上摆放。黑色遮罩是禁区，辉光只加在遮罩亮像素，弓的主体和外轮廓保留。
  const base=bowAt(sec,phase);
  const mask=masks[phase](sec);
  const glow={...mask,px:new Uint8Array(mask.px)};
  for(let i=0;i<glow.px.length;i+=4) {
    const opacity=Math.max(mask.px[i],mask.px[i+1],mask.px[i+2]);
    glow.px.set([112,245,255, Math.round(opacity*base.px[i+3]/255)],i);
  }
  return <group>
    <ItemSprite layers={[{tex:base}]} emissive={.66}/>
    {charge>0 && <group position={[0,0,.002]}><ItemSprite layers={[{tex:glow}]} emissive={1+charge*4} opacity={charge*.63}/></group>}
  </group>;
}
