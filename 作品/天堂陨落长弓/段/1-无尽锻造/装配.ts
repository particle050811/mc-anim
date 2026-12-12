import { mod, lerp, smoothstep, rad } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { catalystAt, infinityBlockAt } from '../../场/1-天陨/长弓.tsx';
import limb from 'asset:贴图/天陨/弓臂底图';
import cord from 'asset:贴图/天陨/弓弦';
import shined from 'asset:贴图/天陨/闪耀多彩合金';

// 对照用户的原配方截图：每一枚无尽锭各换一枚弓臂，弦材占原羊毛列，左侧正中只放一颗催化剂。
export const limbTypes = ['渐消物质','万魂','苍星','无尽','末晶石'] as const;
export const pattern = [
  '...01',
  '..2.S',
  '.3..S',
  '4...S',
  'C...S',
  '4...S',
  '.3..S',
  '..2.S',
  '...01',
] as const;
export const parts=pattern.flatMap((row,y)=>Array.from(row,(id,x)=>({id,x,y}))).filter(p=>p.id!=='.');
export type Part=typeof parts[number];
export const armLabelColors=['#ffd4f9','#d3d0e8','#cd9bfe','#fff4cb','#54ffff'];
export const guiWidth=305,guiHeight=191,guiScale=3;
export const detach=2.87;

// 匠魂 2 独立弓臂的 bow_limb.tmat.json 取 shortbow/limb_bottom，物品偏移 (4,-2)。
// 先把偏移写进本次渲染用的 16×16 部件，离槽后仍绕同一物品中心转。
const base=png(limb);
const stringBase=png(cord);
const iridescence=png(shined);
const tones=[0,63,102,140,178,216,255];
const ramps=[
  [0x321039,0x65244b,0x96426e,0xc27197,0xf6a9d9,0xfeebfa,0xfffcff],
  [0x1a0d0b,0x422a1f,0x6b4932,0x8b6145,0x9c7a6b,0xaaa5bf,0xd3d0e8],
  [0xffffff,0xebd5fc,0xe1c0ff,0xcd9bfe,0xc972ff,0xbb35ff,0xaf35e9],
  [0x160332,0x583587,0x6278d7,0x9d9eff,0xb8ffff,0xfffbd6,0xffffff],
  [0x030c2a,0x0e2064,0x0057c2,0x008fdf,0x00b5ed,0x54ffff,0xe3ffff],
];
function mapped(ramp:number[],grey:number,channel:number){
  const upper=Math.max(1,tones.findIndex(n=>n>=grey));
  const shift=(2-channel)*8;
  return lerp((ramp[upper-1]>>shift)&255,(ramp[upper]>>shift)&255,
    (grey-tones[upper-1])/(tones[upper]-tones[upper-1]));
}
const bank=new Map<string,Png>();
export function partSprite(id:string,sec:number):Png {
  if(id==='C')return catalystAt(sec);
  const strand=id==='S';
  const source=strand?stringBase:base;
  const t=strand?mod(Math.floor(sec*2),iridescence.h/16):0;
  const moving=id==='3'?infinityBlockAt(sec):null;
  const key=id+':'+(moving?moving.px.byteOffset:t);
  const cached=bank.get(key);
  if(cached)return cached;
  const px=new Uint8Array(16*16*4);
  for(let i=0;i<16*16;i++){
    const a=source.px[i*4+3];
    if(!a)continue;
    const target=strand?i:i+4-32;
    const g=source.px[i*4];
    px[target*4+3]=a;
    for(let ch=0;ch<3;ch++){
      const sample=strand?iridescence.px[(256*t+i)*4+ch]:moving?.px[target*4+ch];
      const light=sample===undefined?mapped(ramps[Number(id)],g,ch):sample*(.27+g/255*.91);
      px[target*4+ch]=Math.min(255,Math.round(light));
    }
  }
  const tex={w:16,h:16,px};
  bank.set(key,tex);
  return tex;
}

// 锻造时的凹槽仍在原格。偏的是零件的重心，掩掉阶梯转弯的尖角，让两侧拼成一条弧。
export const cell=({x,y}:Part)=>({x:17+18*x,y:31+18*y});
const bend=[
  [1.3,-.6,3], [-2.25,-.31,19], [-1.24,-1.77,29], [.95,2.74,43], [.14,-.47,78],
];
export function slot(part:Part){
  const {x,y}=cell(part);
  const limb=part.id!=='C' && part.id!=='S';
  const [dx,dy,degrees]=limb?bend[part.x]:[0,0,0];
  const flip=limb&&part.y>4?-1:1;
  return {x:x+dx,y:y+dy*flip,angle:rad(degrees),flip,size:limb?18:16};
}

// 槽中图标、组件计数与合成成品共享一条入槽时间线。下臂略迟于上臂，弓弦按顺序绷紧。
export function latch(part: Part) {
  if(part.id==='C')return 2.17;
  if(part.id==='S')return 1.57+(part.y-1)*.081;
  const order=[1,0,2,3,4][Number(part.id)];
  return .9+order*.134+(part.y>4?.068:0);
}
export function placed(part:Part,sec:number){
  return smoothstep(-.068,.087,sec-latch(part));
}
export const materials=[...limbTypes.map((n,i)=>({id:String(i),name:n+'弓臂',color:armLabelColors[i]})),
  {id:'S',name:'闪耀多彩合金弓弦',color:'#84ffe2'},
  {id:'C',name:'无尽催化剂',color:'#aafcff'}];
export function installed(sec:number){
  return materials.map(entry=>{
    const batch=parts.filter(p=>p.id===entry.id && sec>=latch(p));
    const times=batch.map(latch);
    return {...entry,count:batch.length,arrived:Math.min(...times),changed:Math.max(...times)};
  }).filter(line=>line.count>0).sort((a,b)=>a.arrived-b.arrived);
}
