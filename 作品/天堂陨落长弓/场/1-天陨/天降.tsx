import { useMemo } from 'react';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { FxLightPool, type FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { anchor, islandArrowHeight, type Realm } from './地形.ts';
import { scars } from './地壳.ts';

// 两个短脉冲分别落在冠顶和根部。根部的抛射、岩板和烟柱按实地格子另算。
const heat:Record<Realm,Rgb>={
  nether:[1.81,.34,.052],end:[.72,.37,1.25],sky:[.20,.82,1.66],earth:[1.45,.75,.28],
};
const white:Rgb=[1.94,2.05,2.35],blue:Rgb=[.12,.87,1.73];
const top=8.91;
const flashAge=top/340;
const random=mulberry32(8399);
const fragments=Array.from({length:425},(_,i)=>{
  const a=random()*2*Math.PI,scale=.3+.7*random();
  const r=scale*(20+78*random());
  return {x:Math.cos(a)*r,y:(random()-.29)*63,z:Math.sin(a)*r,
    width:.018+.085*random()**4,life:.094+.316*random(),delay:.038*random(),high:i<138};
});

function crown(time:number,tone:Rgb){
  const items:GlowItem[]=[];
  const lead=time+flashAge;
  if(lead<-.18||time>.49)return items;
  // 母体的细刺先被冷光照透，穿过的瞬间只剩一道窄炽线。
  const hover=smoothstep(-.18,-.006,lead)*(1-smoothstep(.012,.05,lead));
  const crack=smoothstep(-.018,.002,lead)*(1-smoothstep(.002,.165,lead));
  const blow=smoothstep(-.014,.01,time)*(1-smoothstep(.044,.26,time));
  items.push({a:[0,top,0],w:3.6,color:blue,alpha:hover*.32},
    {a:[0,top,0],w:1.12,color:white,alpha:crack*2.61,hot:.9},
    {a:[0,Math.max(0,islandArrowHeight(time+1.4)),0],b:[0,12.4,0],w:.225,color:blue,alpha:crack*2.89,hot:.64},
    {a:[0,.39,0],w:4.8,color:tone,alpha:blow*2.5},
    {a:[0,1.13,0],w:1.83,color:white,alpha:blow*2.05,hot:.6});
  for(let i=0;i<fragments.length;i++){
    const f=fragments[i];
    const age=(f.high?lead:time)-f.delay;
    if(age<0||age>=f.life)continue;
    const travel=(u:number):V3=>{
      const d=(1-Math.exp(-u*3.4))/3.4;
      return [d*f.x,(f.high?top-.85:1.4)+d*(f.y+(f.high?-17:12))-27*u*u,d*f.z];
    };
    const a=travel(age),b=travel(Math.max(0,age-.013));
    if(a[1]<-.8)continue;
    items.push({a,b,w:f.width,color:i%5===0?white:i%7===2?blue:tone,
      alpha:2.11*(1-age/f.life),hot:.37});
  }
  return items;
}

const lightColor={nether:'#ff772b',end:'#cfa2ff',sky:'#8ee2ff',earth:'#ffb77d'};
function lights(t:number,tint:string):FxLight[]{
  const charging=smoothstep(-.28,-.057,t);
  const lights:FxLight[]=[{
    at:[0,Math.min(14,Math.max(1.7,islandArrowHeight(t+1.4)+.27)),0],distance:24,
    color:t<0?'#a8e3ff':'#ffe4b4',intensity:t<0?98*charging:235*Math.exp(-t*9.8),
  }];
  const intensity=72*smoothstep(-.006,.059,t)*(1-smoothstep(.095,.42,t));
  for(let i=0;i<3;i++){
    const theta=i*Math.PI*2/3+.71, r=Math.max(0,Math.min(18,t*63));
    lights.push({at:[Math.cos(theta)*r,1.7,Math.sin(theta)*r],color:tint,intensity,distance:13});
  }
  return lights;
}
export function Fallout({realm,sec}:{realm:Realm;sec:number}){
  const site=scars(realm)[0];
  const theme=heat[realm],t=sec-site.at;
  // 折射按实际镜头取世界点，其他组件继承各维度的局部平移。
  const shocks=useMemo(()=>{
    const [x,y,z]=anchor(realm);
    const hitAt=(dy:number)=>gameToScene([x,y+dy,z]);
    const list:Shock[]=[
      {at:hitAt(top),sec:site.at-flashAge,radius:3.4,strength:.34,ringSec:.097,rim:.069,maxScreen:.28},
      {at:hitAt(.43),sec:site.at,radius:11.4,strength:.81,ringSec:.23,blur:.041,
        sphereFrac:.23,ringFrac:.12,rim:.097,rimColor:theme,maxScreen:.66},
    ];
    return list;
  },[realm,site,theme]);
  return <>
    <GlowQuads items={crown(t,theme)} nearFade={[.89,2.97]}/>
    <FxLightPool lights={lights(t,lightColor[realm])} size={4}/>
    <ShockDistortion sec={sec} shocks={shocks} drawsScene={false}/>
  </>;
}
