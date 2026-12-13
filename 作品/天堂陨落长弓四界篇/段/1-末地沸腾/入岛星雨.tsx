// 当环带细成群岛，按原采样图逐束解开中心区。近岛六道主光从同一批贯穿口取位置和时差。
// 核心箭的高度、机位和每支同行箭都使用同一个摄影时钟；远区只负责穿云高度，不另设实景命中。
import { useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32,smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem,Rgb } from '@库/特效/命中火花状态.ts';
import { png } from '@engine/model/贴图.ts';
import farField from 'asset:贴图/天陨/末地分布外圈';
import nearField from 'asset:贴图/天陨/末地分布内圈';
import { locations,islandArrowHeight,shots } from '../../场/1-天陨/地形.ts';
import { scars } from '../../场/1-天陨/地壳.ts';
import { endPopulation } from '../../场/1-天陨/末地规模.ts';
import { ringColonies } from '../../场/1-天陨/末地菌落.ts';

type Thread={x:number;z:number;lag:number;level:number;dx:number;dz:number;shade:Rgb;calibre:number};
const tone:Rgb[]=[[.19,.81,2.68],[1.89,.72,.169],[.66,.27,1.79],[.12,1.17,2.31],[2.24,1.55,.72]];
function subfield(){
  const initial:Thread[]=[];
  const [cx,,cz]=locations.end.center;
  const random=mulberry32(90324);
  const {bytes,w,portion}=ringColonies(),far=png(farField).px,near=png(nearField).px;
  const population=endPopulation(far,portion);
  // 内、外两张生成器实测图分别每 8、32 格一像素。采样按在该像素内的陆地面积接受。
  const amount=Math.round(131072**2*population.perBelt);
  const texel=(x:number)=>Math.floor(((x/49600+.716)%1+1)%1*w);
  const severe=scars('end');
  for(let i=1;i<severe.length;i++){
    const s=severe[i];
    initial.push({x:s.x,z:s.z,lag:(s.at-severe[0].at)*.12,level:.39+.095*i,dx:.028*i,dz:-.025*i,shade:tone[i%5],calibre:.94});
  }
  for(let i=0;i<amount*28&&initial.length<amount;i++){
    const x=Math.floor(random()*131072)-65536,z=Math.floor(random()*131072)-65536;
    if(Math.hypot(x-cx,z-cz)<1640||bytes[texel(x)+w*texel(z)]<128)continue;
    const fine=Math.max(Math.abs(x),Math.abs(z))<14336,step=fine?8:32;
    const at=Math.floor(x/step)+2048+(Math.floor(z/step)+2048)*4096;
    if((fine?near:far)[at]<=random()*255)continue;
    const lag=severe[i%6].at-1.4;
    initial.push({x:x+.5-cx,z:z+.5-cz,lag:lag*.39+.051*random(),level:.141+random()**1.7*.71,
      dx:(random()-.53)*.49,dz:(random()-.5)*.52,shade:tone[i%5],calibre:.31+.6*random()**3});
  }
  return initial;
}
export function Inbound({sec}:{sec:number}){
  const field=useMemo(subfield,[]);
  const {eye}=shots('end',sec);
  const gain=smoothstep(-2.28,-1.64,sec)*(1-smoothstep(-.72,-.19,sec));
  const rays:GlowItem[]=[];
  for(const [i,s] of field.entries()){
    const a=sec-s.lag;
    const h=islandArrowHeight(a)*s.level;
    const position=(y:number):V3=>[s.x+s.dx*y,y,s.z+s.dz*y];
    const tip=position(h);
    const distance=Math.hypot(eye[0]-tip[0],eye[1]-h,eye[2]-tip[2]);
    if(h>1.25*eye[1]||distance>3.3*eye[1]||distance<1)continue;
    const width=distance*(i<5?.00213:.00104)*s.calibre;
    const growth=smoothstep(-1.63,-1.04,sec);
    const alpha=gain*(i<5?1.54:.18+.52*growth)*smoothstep(.002,.26,distance/eye[1]);
    const delta=Math.min(distance*(i<5?.28:.117+.083*growth),(islandArrowHeight(a-.079)-islandArrowHeight(a))*s.level);
    const tail=position(h+delta),mid=position(h+.37*delta);
    rays.push({a:tip,b:tail,w:width,color:s.shade,alpha:alpha*.82},
      {a:tip,b:mid,w:width*.59,color:s.shade,alpha:alpha*1.41,hot:.42},
      {a:tip,w:width*1.95,color:s.shade,alpha:alpha*1.62,hot:.64});
  }
  return <GlowQuads items={rays} renderOrder={9}/>;
}
