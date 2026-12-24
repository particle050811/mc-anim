// 神匠锻铸之砧。18 个物品与格位一一对应，UI 和飞入三维空间的部件使用同一帧纹理。
import { lerp, mod, smoothstep, rad } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { animated } from '@库/物品/无尽动图.ts';
import { catalystAt } from '../../场/1-天陨/无尽动图.ts';
import block from 'asset:贴图/天陨/无尽块';
import limb from 'asset:贴图/天陨/弓臂底图';
import shined from 'asset:贴图/天陨/闪耀多彩合金';
import cord from 'asset:贴图/天陨/弓弦';
import { craftExtension } from '../../场/1-天陨/时间线.ts';
import { mergeTraits } from '../../场/1-天陨/匠魂词条.ts';
import { catalogue,greyStops,palettes } from '../../场/1-天陨/材料.ts';
export const infinityBlockAt = animated(block);
export const limbTypes=Array.from('0123456789',i=>catalogue[i].name);
export const pattern=['...01','..2.a','.3..b','4...c','C...d','5...e','.6..f','..7.g','...89'] as const;
export const parts=pattern.flatMap((row,y)=>Array.from(row,(id,x)=>({id,x,y}))).filter(p=>p.id!=='.');
export type Part=typeof parts[number];
const strands='gfedcba';
export const stringPart=(id:string)=>strands.includes(id);
export const offset=112,guiWidth=442,guiHeight=191,guiScale=8/3;
export const assemblyStart=2.87;
export const detach=assemblyStart+craftExtension;
// 让装配格和三维聚合用同一条局部动画时钟，避免换场时无尽和七根弦的贴图倒退。
export const assemblyTime=(sceneSec:number)=>sceneSec-craftExtension;
const base=png(limb),stringBase=png(cord),iridescence=png(shined);
const bank=new Map<string,Png>();
export const split=(s:string)=>{
  const n=Number.parseInt(s.slice(1),16);
  return [(n>>16)&255,(n>>8)&255,n&255] as [number,number,number];
};
export const rgb=(id:string):[number,number,number]=>{
  const m=catalogue[id], main=m.tint.at(-1)??m.ink;
  return split(main).map(x=>.06+1.15*(x/255)**1.3) as [number,number,number];
};
export function partSprite(id:string,sec:number):Png {
  if(id==='C')return catalystAt(sec);
  const strand=stringPart(id);
  const source=strand?stringBase:base;
  const t=catalogue[id],moving=t.material==='infinity_metal'?infinityBlockAt(sec):null;
  const frame=strand?mod(Math.floor(sec*2),iridescence.h/16):0;
  const key=id+':'+(moving?.px.byteOffset??frame);
  const cached=bank.get(key);
  if(cached)return cached;
  const ramp=(palettes[t.material]??t.tint).map(split);
  const px=new Uint8Array(16*16*4);
  const inside=(i:number)=>i>=0 && i<256 && source.px[i*4+3]>0;
  for(let i=0;i<256;i++){
    if(!inside(i))continue;
    const k=strand?i:i+4-32;
    if(k<0||k>255)continue;
    const g=source.px[4*i]/255;
    const shade=source.px[4*i];
    const high=Math.max(1,greyStops.findIndex(v=>v>=shade));
    const grade=(shade-greyStops[high-1])/(greyStops[high]-greyStops[high-1]);
    px[4*k+3]=source.px[4*i+3];
    for(let ch=0;ch<3;ch++){
      let v=0;
      if(strand)v=iridescence.px[(frame*256+i)*4+ch]*(.27+g*.91);
      else if(moving)v=moving.px[4*k+ch]*(.32+.8*g);
      else if(ramp.length===greyStops.length)v=lerp(ramp[high-1][ch],ramp[high][ch],grade);
      else v=g*ramp[0][ch];
      px[k*4+ch]=Math.min(255,Math.round(v));
    }
  }
  const tex={w:16,h:16,px};bank.set(key,tex);return tex;
}
export const cell=({x,y}:Part)=>({x:offset+17+18*x,y:31+18*y});
const bend=[[1.3,-.6,3],[-2.25,-.31,19],[-1.24,-1.77,29],[.95,2.74,43],[.14,-.47,78]];
export function slot(part:Part){
  const {x,y}=cell(part);
  const limb=part.id!=='C'&&!stringPart(part.id);
  const [dx,dy,degrees]=limb?bend[part.x]:[0,0,0];
  const flip=limb&&part.y>4?-1:1;
  return {x:x+dx,y:y+dy*flip,angle:rad(degrees),flip,size:limb?18:16};
}
// 用户 12 月 13 日定，从右上沿弓臂逆时针走到底，跨过催化剂空位，七弦从下往上依次入格，间隔和弹动时长均为单臂的三分之一。
// 直接从首弦起算分数帧，避免每次取整后第七根偏离第 149 帧。
export const placementRate=1.5;
const strandSpeed=3;
export const slotRate=(id:string)=>stringPart(id)?placementRate*strandSpeed:placementRate;
const arms='1023456789';
const armStep=12/placementRate;
const firstArm=53, firstStrand=firstArm+arms.length*armStep;
const strandStep=armStep/strandSpeed;
const lastStrand=firstStrand+(strands.length-1)*strandStep;
const materialAt=(id:string,frame:number)=>({
  id,...catalogue[id],arrived:frame/60,traits:mergeTraits(catalogue,[id]),
});
export const materials=[
  ...Array.from(arms,(id,i)=>materialAt(id,firstArm+i*armStep)),
  ...Array.from(strands,(id,i)=>materialAt(id,firstStrand+i*strandStep)),
  materialAt('C',lastStrand+armStep),
];
const arrivals=new Map(materials.map(({id,arrived})=>[id,arrived]));
export function latch(part:Part){return arrivals.get(part.id)!;}
export function placed(part:Part,sec:number){
  const elapsed=sec-latch(part);
  return elapsed<0?0:smoothstep(-.038,.074,elapsed*slotRate(part.id));
}

// 组件栏显示单件词条与件数。每种材料只滚动一行，成品词条另由匠魂逻辑汇总。
const rowEvents=materials.flatMap((part,i)=>i===materials.findIndex(v=>v.material===part.material)?[part.arrived]:[]);
export function installed(sec:number){
  const rows:Array<typeof materials[number]&{count:number}>=[];
  for(const entry of materials){
    if(entry.arrived>sec)break;
    const line=rows.find(v=>v.material===entry.material);
    if(line){line.count++;line.arrived=entry.arrived;}
    else rows.push({...entry,count:1});
  }
  return rows;
}
export const scrollAt=(sec:number)=>rowEvents.slice(7).reduce((v,t)=>v+smoothstep(t-.118/placementRate,t,sec),0);
