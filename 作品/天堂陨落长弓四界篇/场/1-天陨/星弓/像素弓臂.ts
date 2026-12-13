// 三款同用无尽贪婪 1.12.2 版的对角轴。x、y 是 64 格原图坐标，s 是到握点的格差，d 指向弓背。
// 待机图以纯黑纹素表示无尽暗芯。原图遮罩只覆盖那十格弦，握把的青色保留。
import { lerp } from '@engine/core/数学.ts';
import type { Png } from '@engine/model/贴图.ts';
import { silverCells,silverEdgeAt,type LimbCell } from '../星银弓臂.ts';

export function classicCells(raw:Png,mask:Png){
  const cells:(LimbCell|undefined)[]=new Array(64*64);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const i=4*((x>>2)+16*(y>>2));
    if(!raw.px[i+3]||mask.px[i])continue;
    const colour=raw.px[i]*65536+raw.px[i+1]*256+raw.px[i+2];
    cells[y*64+x]={colour,depth:(colour ? 1 : .81)/32,core:colour?0:1};
  }
  return cells;
}

const steel=[0x0a0c16,0x171b27,0x29323f,0x404958,0x5b6877,0x7e8c9e,0xa3b0c1,0xcedbe6,0xf2fbff];
const armour=(level:number):LimbCell=>({depth:(level<1 ? .67 : level<4 ? .91 : 1.06)/32,colour:steel[level]});
const dark:LimbCell={depth:.65/32,colour:0,core:1};

// 细阶弓身顺着星银弓的原轮廓。两肩各向外多一格钢边，空出完整的星空暗槽。
export function marrowCells(){
  const cells:(LimbCell|undefined)[]=silverCells();
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const s=Math.abs(x-y),d=63-x-y;
    const edge=silverEdgeAt(s);
    if(!edge||s<14)continue;
    const offset=d-edge.mid,outer=offset>0;
    const width=edge.half+(s<20?.64:s<40?1.34:s<48?1:.43);
    const rim=width+.72-Math.abs(offset);
    const i=y*64+x;
    if(rim<0)continue;
    const inset=Math.abs(offset+.17);
    if(s<50&&inset<Math.min(3.33,width-2.46)){
      cells[i]=dark;
      continue;
    }
    if(s>=50&&cells[i])continue;
    const glint=(s>=26&&s<30)||(s>=41&&s<46);
    const level=(s<20?1:s<26?2:s<35?3:s<41?4:5)+(outer?1:0)+(glint?1:0);
    cells[i]=armour(rim<1.49?0:rim<2.31?Math.max(1,level-2):Math.min(8,level+1));
  }
  return cells;
}

type Rib=readonly [s:number,inner:number,outer:number];
const main:readonly Rib[]=[
  [11,10,20],[14,11,18],[17,11,16],[22,9,14],[25,7,15],[29,4,15],
  [35,-.8,12],[40,-5,8.5],[44,-8,4.5],[48,-11,.3],
  [53,-10,-2.9],[56,-7.6,-2.8],[60,-3.3,-1.1],[62,-1,0],
];
const spur:readonly Rib[]=[[33,11,12],[36,7,13],[41,6,13],[45,8,13],[49,12,13]];
function section(rows:readonly Rib[],s:number){
  if(s<rows[0][0])return;
  const index=rows.findIndex(row=>row[0]>=s);
  if(index<0)return;
  const a=rows[Math.max(0,index-1)],b=rows[index],t=index===0?0:(s-a[0])/(b[0]-a[0]);
  const lo=lerp(a[1],b[1],t),hi=lerp(a[2],b[2],t);
  return {mid:(hi+lo)/2,half:(hi-lo)/2};
}

// 方梢内侧从弦端向外收钩，短刺在弓背上留出凹阶。发光层穿过窄腰，进到暗芯里逐格隐去。
function splitAt(s:number,d:number){
  const edge=section(main,s);
  if(!edge)return;
  const e=d-edge.mid,across=Math.abs(e),rim=edge.half+.73-across;
  const side=section(spur,s);
  if(side&&rim<1.5){
    const crest=side.half+.61-Math.abs(d-side.mid);
    if(crest>0)return armour(crest<1.25?0:d>side.mid?6:3);
  }
  if(rim<0)return;
  if(s<=26){
    if(s<=14&&rim<1.22)return armour(0);
    if(s>=24&&rim<1.63)return armour(1);
    const weight=across<.93?1:across<1.94?.53:.15;
    return {depth:(.36+.38*weight)/32,colour:0x147579,core:-weight};
  }
  if(s<52&&across<Math.min(3.44,edge.half-2.09)){
    if(s<=31&&across<1.34)return {depth:.64/32,colour:0,core:-(32-s)*.13};
    return dark;
  }
  const high=s>=46?6:s>=39?5:s>=34?4:3;
  if(rim<1.48)return armour(0);
  if(rim<2.5)return armour(Math.max(1,high-2));
  return armour(Math.min(8,high+(e>0?1:0)+(s>=43&&s<=49?1:0)));
}
export function splitCells(){
  const cells:(LimbCell|undefined)[]=silverCells();
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const s=Math.abs(x-y),d=63-x-y;
    if(s>=11)cells[y*64+x]=splitAt(s,d);
  }
  return cells;
}
