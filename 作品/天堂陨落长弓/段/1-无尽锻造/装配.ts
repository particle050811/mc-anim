import { mod, lerp, smoothstep } from '@engine/core/数学.ts';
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
export const guiWidth=305,guiHeight=191,guiScale=3.28;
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

// 上半臂沿弧线由横至竖，下半臂按水平轴镜像。2D 和 3D 采用同一组格心与角度。
export function slot(part:Part){
  const {x,y,id}=part;
  const angle=id==='C'||id==='S'?0:[0,22,28,49,69][x];
  return {x:17+18*x,y:31+18*y,angle:angle*Math.PI/180,flip:id!=='S'&&y>4?-1:1};
}
export function placed(part:Part,sec:number){
  const row=Math.abs(part.y-4);
  const delay=part.id==='S'?.5+row*.08:part.id==='C'?1.01:(4-row)*.12;
  return smoothstep(1.02,1.29,sec-delay);
}
