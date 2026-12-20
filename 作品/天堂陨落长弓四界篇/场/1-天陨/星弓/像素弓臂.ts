// 三款同用无尽贪婪 1.12.2 版的对角轴。x、y 是 64 格原图坐标，s 是到握点的格差，d 指向弓背。
// 待机图以纯黑纹素表示无尽暗芯。原图遮罩只覆盖那十格弦，握把的青色保留。
import { lerp } from '@engine/core/数学.ts';
import type { Png } from '@engine/model/贴图.ts';
import { inlay,silverCells,silverEdgeAt,type LimbCell } from '../星银弓臂.ts';

export function classicCells(raw:Png,mask:Png){
  const cells:(LimbCell|undefined)[]=new Array(64*64);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const i=4*((x>>2)+16*(y>>2));
    if(!raw.px[i+3]||mask.px[i])continue;
    const colour=raw.px[i]*65536+raw.px[i+1]*256+raw.px[i+2];
    cells[y*64+x]={colour,depth:(colour ? 1 : .81)/32,core:colour?0:inlay.sky};
  }
  return cells;
}

const steel=[0x0a0c16,0x171b27,0x29323f,0x404958,0x5b6877,0x7e8c9e,0xa3b0c1,0xcedbe6,0xf2fbff];
const armour=(level:number):LimbCell=>({depth:(level<1 ? .67 : level<4 ? .91 : 1.06)/32,colour:steel[level]});
const channel:LimbCell={depth:.65/32,colour:0,core:inlay.channel};
const river:LimbCell={depth:.65/32,colour:0,core:inlay.river};
// 回弹时弦会掠过主梢靠内的第二个拐角，沿该格所在行补齐到弦口。
const stringSeat=(s:number,d:number)=>s>=42&&s<=49&&d>=-10&&d<=-7&&s+d>=35;

// 从已落格的暗芯向外数一格做银棱。若直接按连续曲线的距离上色，斜边换阶处容易断一格。
function inlayEdge(cells:(LimbCell|undefined)[]){
  const hasSky=(x:number,y:number)=>x>=0&&y>=0&&x<64&&y<64&&(cells[64*y+x]?.core??0)>0;
  cells.forEach((cell,i)=>{
    if(!cell||cell.core)return;
    const x=i%64,y=Math.floor(i/64),s=Math.abs(x-y);
    if(s<15)return;
    const inner=hasSky(x-1,y)||hasSky(x,y-1);
    const outer=hasSky(x+1,y)||hasSky(x,y+1);
    const corner=hasSky(x-1,y-1)||hasSky(x+1,y+1)||hasSky(x+1,y-1)||hasSky(x-1,y+1);
    if(!inner&&!outer&&!corner)return;
    const level=s<19?3:s<25?4:s<34?5:s<40?6:7;
    const shine=(s>=27&&s<=30)||(s>=42&&s<=46);
    const tint=outer?level+1:inner?level:level-2;
    cells[i]=armour(Math.min(8,tint+(shine?1:0)));
  });
  return cells;
}

// 细阶弓身顺着星银弓的原轮廓。两肩各向外多一格钢边，空出完整的星空暗槽。
export function marrowCells(){
  const cells:(LimbCell|undefined)[]=silverCells();
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const s=Math.abs(x-y),d=63-x-y;
    const edge=silverEdgeAt(s);
    if(!edge||s<14)continue;
    const offset=d-edge.mid;
    const width=edge.half+(s<20 ? .64 : s<40 ? 1.51 : s<48 ? 1.24 : .56);
    const rim=width+.72-Math.abs(offset);
    const i=y*64+x;
    if(rim<0&&!stringSeat(s,d))continue;
    const inset=Math.abs(offset+.17);
    const inside=s<50&&inset<Math.min(3.07,width-2.96);
    cells[i]=inside?river:armour(rim<1.55?0:s<22?1:s<40?2:s<50?3:5);
  }
  return inlayEdge(cells);
}

type Rib=readonly [s:number,inner:number,outer:number];
const main:readonly Rib[]=[
  [11,10,20],[14,11,18],[17,11,16],[22,9,14],[25,7,15],[29,4,15],
  [35,-.8,12],[40,-4.6,8.5],[44,-7.65,4.2],[48,-10.54,1.3],
  [53,-10.1,-.59],[56,-7.4,.25],[59,-4,.05],[61,-2,.15],[62,-1,-.5],
];
const spur:readonly Rib[]=[[36,9,9.9],[39,5.7,10.3],[43,5.4,9.5],[47,7.4,8.3]];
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
  const e=d-edge.mid,across=Math.abs(e);
  const rim=Math.max(edge.half+.73-across,stringSeat(s,d) ? .57 : -1);
  const side=section(spur,s);
  if(side&&rim<1.5){
    const crest=side.half+.61-Math.abs(d-side.mid);
    if(crest>0)return armour(crest<.88?0:d>=side.mid?6:3);
  }
  if(rim<0)return;
  if(s<=26){
    if(s<=14&&rim<1.22)return armour(0);
    if(s>=24&&rim<1.63)return armour(1);
    const weight=across<1.09 ? 1 : across<2.02 ? .58 : .21;
    return {depth:(.36+.38*weight)/32,colour:0x147579,core:-weight};
  }
  if(s<53&&across<Math.min(3.06,edge.half-2.22)){
    if(s<=31&&across<1.52)return {depth:.64/32,colour:0,core:-(32-s)*.153};
    return channel;
  }
  if(s>=54)return armour(rim<.67?0:rim<1.4?3:e<0?6:8);
  return armour(rim<1.46?0:s>=47?4:s>=35?3:2);
}
// 最后的转折逐格收成银钩。表从右边缘对齐，数字为黑银色阶，X 让星野伸入梢内。
const hook=[
  '00',
  '060',
  '0860',
  '08640',
  '086X40',
  '086XX40',
  '0467XX530',
  '02467XXX530',
  '7777XXXX650',
  'XXXXXXXXX63',
  'XXXXXXXXX60',
];
export function splitCells(){
  const cells:(LimbCell|undefined)[]=silverCells();
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const s=Math.abs(x-y),d=63-x-y;
    if(s>=11)cells[y*64+x]=splitAt(s,d);
  }
  inlayEdge(cells);
  hook.forEach((row,y)=>{
    for(let i=0;i<row.length;i++){
      const x=64-row.length+i;
      const cell=row[i]==='X'?channel:armour(Number(row[i]));
      cells[y*64+x]=cells[x*64+y]=cell;
    }
  });
  // 主梢两格、副梢一格。光点掠过时提亮银面，保持原有的方形剪影。
  for(const [x,y,mark] of [[62,1,inlay.tip],[61,2,inlay.tip],[50,5,inlay.spur]]){
    const cell=cells[y*64+x]!;
    cells[y*64+x]=cells[x*64+y]={...cell,core:mark};
  }
  return cells;
}
