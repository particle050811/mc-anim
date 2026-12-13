// 用实地岛体每片的体积重心追踪入云位置。燃烧方向沿断片刚刚走过的轨迹，接到林地反拍的烟尾。
import * as T from 'three';
import { useMemo } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { FireTrails,type Wake } from './气焰.tsx';
import type { islandBatch } from './天境断面.ts';

type Sheet={center:T.Vector3;born:number;seed:number;mass:number;weighted:T.Vector3};
type Source=ReturnType<typeof islandBatch>;
function sheets({site,extent,slab,burst}:Source){
  const chunks=new Map<number,Sheet>();
  for(let n=0;n<site.length;n+=4){
    if(burst[n+3]>.5||extent[n+3]===4||extent[n+3]===5)continue;
    const seed=burst[n];
    let piece=chunks.get(seed);
    if(!piece){
      piece={center:new T.Vector3(slab[n],slab[n+1],slab[n+2]),born:slab[n+3],seed,mass:0,weighted:new T.Vector3()};
      chunks.set(seed,piece);
    }
    const weight=extent[n]*extent[n+1]*extent[n+2];
    piece.mass+=weight;
    piece.weighted.x+=site[n]*weight;
    piece.weighted.y+=site[n+1]*weight;
    piece.weighted.z+=site[n+2]*weight;
  }
  return [...chunks.values()].filter(s=>s.mass>85).map(s=>{
    const {seed,center}=s;
    const relative=s.weighted.divideScalar(s.mass).sub(center);
    const axis=new T.Vector3(Math.sin(seed*63.11),.1+.37*seed,Math.cos(21.91*seed)).normalize();
    const speed=new T.Vector3(22*Math.sin(51*seed),-9-seed*19,22*Math.cos(17*seed));
    function at(sec:number){
      const age=Math.max(0,sec-s.born);
      const p=relative.clone().applyAxisAngle(axis,age*(.13+.58*seed)).add(center).addScaledVector(speed,age);
      p.y-=(32+seed*48)*age*age;
      return p;
    }
    return {at,seed,width:Math.min(43,Math.pow(s.mass,1/3)*.95)};
  });
}

export function AirBreak({source,sec}:{source:Source;sec:number}){
  const fleet=useMemo(()=>sheets(source),[source]);
  const items:GlowItem[]=[],wakes:Wake[]=[];
  for(const {at,seed,width} of fleet){
    const p=at(sec),heat=smoothstep(3.49,4.96,sec)*smoothstep(32,195,-p.y+seed*71);
    if(heat<.002)continue;
    const a=p.toArray(),b=at(sec-.52-seed*.23).toArray();
    wakes.push({head:a,end:b,width:width*(1.14+.78*seed),seed,opacity:heat*(.58+.27*seed),heat:.41+seed*.78});
    items.push({a:[p.x,p.y-width*.34,p.z],w:width*1.37,alpha:heat*.48,color:[2.44,.238,.038]});
    for(let n=0;n<4;n++){
      const t=n*.1+.15*seed;
      const d=at(sec-t),o=width*(1.17+t);
      d.x+=Math.cos(seed*431+n)*o;
      d.z+=Math.sin(seed*431+n)*o;
      const c=d.clone().addScaledVector(at(sec-t-.09).sub(at(sec-t)),.27+.91*seed);
      c.x+=seed*4.1-1.7;
      items.push({a:d.toArray(),b:c.toArray(),w:.64+1.04*seed,alpha:heat*(.71-t),color:[2.94,.79,.088]});
    }
  }
  return <>
    <FireTrails sec={sec} wakes={wakes} limit={fleet.length}/>
    <GlowQuads items={items} renderOrder={7}/>
  </>;
}
