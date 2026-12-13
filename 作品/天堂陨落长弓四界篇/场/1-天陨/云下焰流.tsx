// 用实地岛体每片的体积重心追踪入云位置。燃烧方向沿断片刚刚走过的轨迹，接到林地反拍的烟尾。
import * as T from 'three';
import { useMemo } from 'react';
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { shots } from './地形.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { FireTrails,type Wake } from './气焰.tsx';
import type { islandBatch } from './天境断面.ts';

type Sheet={center:T.Vector3;born:number;seed:number;mass:number;weighted:T.Vector3;edge?:number};
type Source=ReturnType<typeof islandBatch>;
function sheets({site,extent,slab,burst}:Source,distant=false){
  const chunks=new Map<number,Sheet>();
  for(let n=0;n<site.length;n+=4){
    if(burst[n+3]>.5||extent[n+3]===4||extent[n+3]===5)continue;
    const seed=burst[n];
    if(distant){
      const range=Math.hypot(slab[n],slab[n+2]);
      // 远端一格已覆盖多块岩层，选少数亮脉长出尾焰，余下只画转动的热裂纹。
      const density=.53-.37*smoothstep(830,3540,range);
      if(extent[n+3]!==2||range>6950||(seed*31.71)%1<.47||(seed*409.31)%1>density)continue;
    }
    const key=distant?slab[n]*16384+slab[n+2]:seed;
    let piece=chunks.get(key);
    if(!piece){
      piece={center:new T.Vector3(slab[n],slab[n+1],slab[n+2]),born:slab[n+3],seed,mass:0,weighted:new T.Vector3()};
      chunks.set(key,piece);
    }
    const weight=extent[n]*extent[n+1]*extent[n+2];
    piece.mass+=weight;
    // 分离的上下两片岩层的重心可能悬在空处。远景改取同一板上朝外的真实岩柱顶角。
    if(distant){
      const previous=piece.edge;
      const side=seed>.5?1:-1;
      const rank=(k:number)=>site[k]+extent[k]*.5+.62*(site[k+1]+extent[k+1]*.5)+.47*(side*site[k+2]+extent[k+2]*.5);
      if(previous===undefined||rank(n)>rank(previous))piece.edge=n;
      continue;
    }
    piece.weighted.x+=site[n]*weight;
    piece.weighted.y+=site[n+1]*weight;
    piece.weighted.z+=site[n+2]*weight;
  }
  return [...chunks.values()].filter(s=>s.mass>(distant?3500:85)).map(s=>{
    const {seed,center}=s;
    const k=s.edge;
    const origin=k===undefined?s.weighted.divideScalar(s.mass):new T.Vector3(
      site[k]+extent[k]*.5,site[k+1]+extent[k+1]*.5,site[k+2]+(seed>.5?.5:-.5)*extent[k+2]);
    const relative=origin.sub(center);
    const axis=new T.Vector3(Math.sin(seed*63.11),.1+.37*seed,Math.cos(21.91*seed)).normalize();
    const speed=new T.Vector3(22*Math.sin(51*seed),-9-seed*19,22*Math.cos(17*seed));
    function at(sec:number){
      const age=Math.max(0,sec-s.born);
      const p=relative.clone().applyAxisAngle(axis,age*(.13+.58*seed)).add(center).addScaledVector(speed,age);
      p.y-=(32+seed*48)*age*age;
      return p;
    }
    return {at,seed,born:s.born,width:Math.min(43,Math.pow(s.mass,1/3)*.95)};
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

// 外圈只跟踪有足够岩量的断板。板的自转、重力和起落时钟与实景共用；再用热羽流补上早期的上升段。
function distantWakes(fleet:ReturnType<typeof sheets>,sec:number){
  const {eye,target}=shots('sky',sec);
  const observer=new T.Vector3(...eye),forward=new T.Vector3(...target).sub(observer).normalize();
  const items:GlowItem[]=[],wakes:Wake[]=[];
  for(const {at,seed,born,width} of fleet){
    const age=Math.min(sec-born-.06-.21*((seed*61.3)%1),sec-3.49);
    if(age<=0)continue;
    const p=at(sec),dir=p.clone().sub(observer),depth=dir.dot(forward);
    if(depth<130)continue;
    const distance=dir.length();
    const charge=smoothstep(.27,.95,(seed*31.71)%1);
    const flame=smoothstep(0,.19,age)*(1-.38*smoothstep(.71,1.63,age));
    const heat=charge*flame*Math.exp(-.00028*distance)*(1-smoothstep(4800,6650,distance));
    if(heat<.038)continue;
    // 与远岛着色器相同的视深收缩，亮边和烟根都留在板上，不越过近景。
    const scale=depth>2440?(2440+1350*(depth-2440)/(depth-1090))/depth:1;
    const pack=(point:T.Vector3):V3=>point.sub(observer).multiplyScalar(scale).add(observer).toArray();
    const lag=Math.min(age,.32+.32*seed);
    const end=at(sec-lag);
    end.x+=lag*(13+21*Math.sin(seed*63.11));
    end.z+=lag*(11*Math.cos(seed*41.6)-9);
    end.y+=lag*(75+72*seed);
    const span=width*scale;
    const head=pack(p),tail=pack(end);
    wakes.push({head,end:tail,seed,width:span*(.49+.36*seed),heat:.68+.44*charge,opacity:heat*.89});
    const [x,y,z]=head;
    items.push({a:[x,y-span*.15,z],w:span*1.05,alpha:.42*heat,color:[2.13,.291,.042]});
    if(heat<.14)continue;
    const fleck:V3=[x+span*.47*Math.cos(29*seed),y+span*.14,z+span*.46*Math.sin(31*seed)];
    const tip:V3=[fleck[0]+(tail[0]-x)*.32,fleck[1]+(tail[1]-y)*.36,fleck[2]+(tail[2]-z)*.32];
    items.push({a:fleck,b:tip,w:span*(.046+.044*seed),alpha:heat*1.27,color:[3.02,.771,.11]});
  }
  return {items,wakes};
}

export function OuterAirBreak({source,sec}:{source:Source;sec:number}){
  const fleet=useMemo(()=>sheets(source,true),[source]);
  const {items,wakes}=distantWakes(fleet,sec);
  return <>
    <FireTrails sec={sec} wakes={wakes} limit={fleet.length}/>
    <GlowQuads items={items} nearFade={[80,126]} renderOrder={7}/>
  </>;
}
