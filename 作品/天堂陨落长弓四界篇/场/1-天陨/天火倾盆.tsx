// 近中景烧蚀、山脊外的远陨各用自己的视距。只有量过地表的四片大岛留下触地反应。
import { mulberry32,smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem,Rgb } from '@库/特效/命中火花状态.ts';
import { FireTrails,type Wake } from './气焰.tsx';
import { novaBearing,returnLight } from './耀变.ts';
import { shots } from './地形.ts';
import { ridgeWakes } from './远山陨火.ts';
import { LostIsles } from './天境落石.tsx';
import { HotCloud,ShockFront } from './热云.tsx';
import { reentries,reentryPose,type Reentry } from './再入航迹.ts';

const ash=[.041,.009,.016] as V3;
const core:Rgb=[4.7,1.56,.31],flame:Rgb=[1.6,.123,.017],sun:Rgb=[4.,2.26,.87];
const fire:[V3,V3,V3]=[ash,[2.53,.25,.018],[6.85,3.01,.72]];
const smoke:[V3,V3,V3]=[[.024,.007,.02],[.167,.045,.033],[.82,.28,.077]];
const streaks=(()=>{
  const rnd=mulberry32(821215),out:{p:V3;v:V3;at:number;width:number;life:number;seed:number}[]=[];
  for(let i=0;i<530;i++){
    const far=i>132,d=far?875+940*rnd():232+820*rnd();
    const spread=(rnd()-.5)*d*3.03;
    const y=127+d*(.076+rnd()**1.51*1.51);
    const p:V3=[190-.6*d-.8*spread,y,-280+.8*d-.6*spread];
    const v:V3=[(rnd()-.43)*364,-(264+411*rnd()),(rnd()-.48)*327];
    out.push({p,v,at:4.43+3.47*rnd(),width:far?1.08+rnd()**4*4.8:1.31+8.27*rnd()**3,life:.075+.19*rnd(),seed:rnd()});
  }
  return out;
})();

function fragments(time:number,trails:Wake[],rays:GlowItem[]){
  for(const {p,v,width,life,seed,at} of streaks){
    const t=time-at;
    if(t<-.94||t>1.08)continue;
    const h=p[1]+v[1]*t;
    const opacity=smoothstep(-.94,-.55,t)*(1-smoothstep(.38,1.08,t))*smoothstep(61,158+seed*79,h)
      *(1-smoothstep(6.67+.47*seed,7.65+.51*seed,time));
    if(opacity<.012)continue;
    const head:V3=[p[0]+v[0]*t,h,p[2]+v[2]*t];
    const tail=(delta:number):V3=>[head[0]-v[0]*delta,h-v[1]*delta,head[2]-v[2]*delta];
    const a=opacity*(.64+.36*Math.sin(28*time+seed*172.)**2);
    trails.push({head,end:tail(life),width:width*2.56,heat:1.3,opacity:a*.85,seed});
    rays.push({a:head,b:tail(life*.32),w:width*.31,color:flame,alpha:a*1.79,hot:.2},
      {a:head,w:width*.94,color:core,alpha:a*2.17,hot:.5});
  }
}

const vanes=(()=>{
  const r=mulberry32(32813);
  return Array.from({length:42},()=>({x:r()-.5,z:r()-.5,y:r()-.5,w:r(),lag:r(),seed:r()}));
})();

function exhaust(track:Reentry,index:number,sec:number,trails:Wake[],rays:GlowItem[]){
  const pose=reentryPose(track,sec),[x,y,z]=pose.position,[vx,vy,vz]=pose.velocity;
  const age=pose.age;
  if(track.hit?age>.61:Math.abs(age)>1.73)return;
  if(y<-90&&!track.hit)return;
  const cool=track.hit?1-smoothstep(.03,.55,age):1;
  const blaze=track.id==='colonnade'?.43:track.hit?1:.73;
  const size=track.id==='oak'?11:17;
  // 芯亮、边暗的粗烟，与擦过不同棱角的窄焰，沿过去真实走过的弧线分流。
  for(let j=0;j<5;j++){
    const drift=vanes[index*3+j];
    const span=.3+.18*drift.lag;
    const when=sec-Math.max(0,track.hit?age:0)-span;
    const tail=reentryPose(track,when).position;
    const dx=drift.x*size*1.36,dz=drift.z*size*1.36;
    trails.push({head:[x+dx,y-size*.5+drift.y*size,z+dz],end:[tail[0]+dx*2,tail[1],tail[2]+dz*2],width:size*(1.23+drift.w),
      seed:drift.seed,heat:blaze*(.52+drift.w*.65),opacity:cool*(.68-.084*j),});
  }
  for(const piece of vanes){
    const w=.4+.69*piece.w;
    const d=piece.lag*.26+.014;
    const a:V3=[x+piece.x*size*2.18-vx*d,y+piece.y*size-vy*d,z+piece.z*size*2.18-vz*d];
    const b:V3=[a[0]-.026*vx,a[1]-.026*vy,a[2]-.026*vz];
    rays.push({a,b,w,color:piece.w>.62?core:flame,alpha:blaze*(1-piece.lag)*cool*1.62,hot:.42});
  }
  rays.push({a:[x,y-size*.81,z],w:size*2.3,color:flame,alpha:.6*blaze*cool});
}

const eject=(()=>{
  const r=mulberry32(2978);
  return Array.from({length:344},()=>{
    const a=6.283*r(),v=25+r()**2*255;
    return {v:[Math.sin(a)*v,r()**2*201+23,Math.cos(a)*v] as V3,span:r()*.8+.28,delay:r()*.14,width:.36+.91*r()};
  });
})();

function burst(at:V3,t:number,rays:GlowItem[]){
  if(t<0||t>=1.68)return;
  const [x,y,z]=at;
  for(const {v,span,delay,width} of eject){
    const a=t-delay;
    if(a<=0||a>span)continue;
    const tip=(q:number):V3=>{
      const d=(1-Math.exp(-1.08*q))/1.08;
      return [x+v[0]*d,y+v[1]*d-89*q*q,z+v[2]*d];
    };
    rays.push({a:tip(a),b:tip(Math.max(0,a-.033)),w:width,color:width>.9?core:flame,alpha:1.65*(1-a/span)});
  }
  const size=16+27*(1-Math.exp(-7*t));
  rays.push({a:[x,y+7,z],w:size*2,color:sun,hot:.93,alpha:3.7*Math.exp(-7.16*t)},
    {a:[x,y+15,z],w:size*6.76,color:flame,alpha:1.18*Math.exp(-t*3.15)});
}

function Geyser({at,t,id,sun}:{at:V3;t:number;id:number;sun:number}){
  if(t<0||t>1.92)return null;
  const [x,y,z]=at;
  const s=14+41*(1-Math.exp(-t*5.7)),r=12+t*242;
  const cooling=1-smoothstep(.21,1.18,t);
  return <>
    <HotCloud at={[x,y+7+54*t,z]} size={[s*1.2,s*(1.4+t*.4),s]} steps={27} time={t*.68} opacity={cooling} up={1.07} colors={fire} seed={id*7.18+6.9}/>
    <HotCloud at={[x+9,y+7+49*t,z+1]} size={[s*(1.6+t*.35),s*(.89+.65*t),s*1.47]} steps={21} time={t*.4+.3}
      sun={novaBearing} exposure={sun} opacity={.88*smoothstep(.09,.42,t)*(1-smoothstep(.89,1.92,t))*(1-.37*sun)} colors={smoke} seed={11+id*3.3}/>
    <ShockFront at={[x,y+10,z]} turn={[0,0,0]} size={[r,.22*r,r]} color={[1.81,.53,.12]} phase={t} opacity={.9*(1-smoothstep(.04,.59,t))}/>
  </>;
}

export function Firestorm({sec}:{sec:number}){
  const trails:Wake[]=[],rays:GlowItem[]=[];
  const horizon=ridgeWakes(sec,shots('earth',sec).eye,trails,rays);
  fragments(sec,trails,rays);
  for(const [i,track] of reentries.entries()){
    exhaust(track,i,sec,trails,rays);
    if(track.hit)burst(track.hit,sec-track.at,rays);
  }
  return <>
    <LostIsles sec={sec}/>
    <FireTrails sec={sec} wakes={trails} limit={horizon+streaks.length+reentries.length*5}/>
    {reentries.map((track,i)=>track.hit?<Geyser at={track.hit} t={sec-track.at} key={i} id={i} sun={returnLight(sec)}/>:null)}
    <GlowQuads items={rays} nearFade={[6,26]} renderOrder={8}/>
  </>;
}
