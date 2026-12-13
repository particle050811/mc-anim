// 2026-12-13 用户选择 C 过渡版。按原物品对角线排 64×64 格，保留黑芯、银梢、青色握部。
// 轮廓的三列是离握点的格差、中脊位置、投影半宽。两端的弦挂点都落在 (48,-8) 附近。
import { lerp } from '@engine/core/数学.ts';

// 正值区分几种嵌在格面的光效，负值给青色光脉的亮度。星银本身不带光效标记。
export const inlay={sky:1,river:2,channel:3,tip:4,spur:5} as const;
export type LimbCell = {colour:number; depth:number; core?:number};
const halfDepth=[.63/32,.85/32,1.02/32];
const silverOutline=[
  [0,16,7.4],[7,15.7,7.2],[11,15,6.4],[15,14.5,5.55],
  [21,12.5,5.35],[27,9.9,5.4],[34,5.9,5.1],[40,1.9,5.25],
  [45,-1.7,5.75],[48,-4.1,5.6],[51,-5.6,4.25],[53,-6.35,2.75],[54,-7,.85],
] as const;
export function silverEdgeAt(s:number){
  const j=silverOutline.findIndex(row=>row[0]>=s);
  if(j<0)return null;
  const b=silverOutline[j],a=silverOutline[Math.max(0,j-1)];
  const f=j===0?0:(s-a[0])/(b[0]-a[0]);
  return {mid:lerp(a[1],b[1],f),half:lerp(a[2],b[2],f)};
}
const steel=[0x111321,0x222533,0x313644,0x484d5b,0x646b7b,0x818898,0xa1adbc,0xbac6d5,0xd7e3f0,0xf0f7ff];
const glass=[0x092231,0x0c3847,0x0e535f,0x177880,0x27a6a6,0x59d5d1,0x93f5ec,0xd2fff9];
export function silverCells(){
  const cells:(LimbCell|undefined)[]=new Array(64*64);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const s=Math.abs(x-y),d=63-x-y,edge=silverEdgeAt(s);
    if(!edge)continue;
    // 凹阶内补一格暗色搭接，避免从侧面通过像素角缝看到第二段弦头。
    const pin=s>=46&&s<=50&&d>=-10&&d<=-7;
    const e=d-edge.mid, rim=Math.max(pin ? .56 : -1,edge.half+.74-Math.abs(e));
    if(rim<0)continue;
    // 两条银边夹一条暗脊，倒角随像素台阶转向，缝隙处显出底层黑钢。
    const top=e>0,shine=(s>=38?3:s>=29?2:s>=19?1:0);
    let colour=steel[0],relief=0;
    if(s<=10){
      const core=Math.abs(e),band=s+Math.floor(e*.42);
      if(rim>1.62){
        const rib=band>=5&&band<=6;
        colour=glass[rib?2:core>4.7?1:core>2.8?2:band<=2?4:3];
        relief=1;
      }
    }else if(s<=14){
      const k=s+Math.floor(e*.25);
      if(rim>1.7){
        colour=k===11||k===14?steel[1]:k<11?glass[3]:k<14?glass[4]:steel[top?5:3];
        relief=2;
      }
    }else if(s>=50){
      const k=s-Math.floor(e*.52);
      if(rim>1.72&&s<=53){
        colour=k>53?steel[3]:k>51?steel[6]:k===51?steel[9]:k>=49?steel[8]:steel[5];
        relief=1;
      }
    }else if(rim>1.72){
      const groove=Math.abs(e-.3);
      const brighten=s>=42?1:0;
      if(groove<1.86){
        colour=steel[0];
      }else{
        const gleam=(s>=28&&s<=32)||(s>=42&&s<=45);
        const level=1+shine+(top?1:0)+(rim>2.55&&rim<4.30?2:0)+brighten+(gleam?1:0);
        colour=steel[Math.min(9,level)];
        relief=2;
      }
    }
    cells[y*64+x]={colour,depth:halfDepth[relief]};
  }
  return cells;
}
