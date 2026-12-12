import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { Realm } from './地形包.ts';
import { HotCloud, ShockFront } from './热云.tsx';
import { scars, waveRadius, type Scar } from './地壳.ts';

type Palette = [V3,V3,V3];
const palette:Record<Realm,Palette>={
  nether:[[.064,.009,.006],[1.65,.099,.007],[4.58,1.38,.068]],
  earth:[[.047,.027,.023],[.84,.19,.028],[4.1,2.24,.95]],
  sky:[[.051,.068,.15],[.117,.537,1.36],[2.2,3.49,3.72]],
  end:[[.038,.009,.093],[.65,.041,.81],[3.82,1.31,4.93]],
};
const smoke:Record<Realm,Palette>={
  nether:[[.023,.006,.004],[.15,.025,.008],[1.12,.25,.025]],
  earth:[[.045,.027,.017],[.13,.084,.064],[.46,.285,.18]],
  sky:[[.027,.078,.13],[.156,.32,.51],[.46,.81,.95]],
  end:[[.03,.007,.084],[.16,.041,.32],[.45,.19,.57]],
};
const rand=mulberry32(4996);
const spray=Array.from({length:580},()=>{
  const a=rand()*Math.PI*2;
  return {x:Math.cos(a),z:Math.sin(a),width:.24+rand()*.96,offset:rand()*.67,height:rand()**2,speed:rand()*.79+.21};
});

type Plunge={realm:Realm;sec:number;site:Scar;index:number};
function flares({realm,sec,site,index}:Plunge):GlowItem[]{
  const age=sec-site.at,r=site.r;
  const {x,y,z}=site;
  const [ , fire, peak]=palette[realm];
  const points:GlowItem[]=[];
  if(age<-.56||age>1.96)return points;
  const main=index===0;
  const width=Math.max(1,r*.024);
  const upward=realm==='nether'?22:.87*r;
  // 晚落的主束各自有独立落点。相应的冲击面和飞石只从真实地形的这个脚点起算。
  if(!main&&age<.17){
    const h=Math.max(0,-age/.56)*upward;
    const glow=smoothstep(-.56,-.18,age)*(1-smoothstep(0,.17,age));
    const start:V3=[x+h*.09,y+h,z-h*.07];
    const end:V3=[x+upward*.11,y+upward*1.21,z-upward*.085];
    points.push({a:start,b:end,color:[1,.37,.04],w:width*1.3,alpha:1.62*glow},
      {a:start,b:end,color:[1,.84,.45],w:width*.46,alpha:6.2*glow,hot:.75},
      {a:start,w:width*2.1,color:peak,alpha:glow*1.8,hot:.84});
  }
  if(age<0)return points;
  const flash=Math.exp(-age*8);
  points.push({a:[x,y+1,z],w:(main?3.9:width*3.5)*(1+age*2),color:peak,alpha:2.2*flash,hot:.62});
  const wave=waveRadius(realm,site,sec);
  const reach=realm==='nether'?20:r*.49;
  for(let i=0;i<(main?460:107);i++){
    const p=spray[(i+index*29)%spray.length];
    const t=age-p.offset*(main?1.2:.61);
    if(t<0||t>.98)continue;
    const m=main?1:.71;
    const d=.48*wave*(.8+.38*p.speed), radius=d+t*r*.47*p.speed;
    const h=reach*(p.height+.16)*m;
    const base=y+(realm==='nether'?-10:-2)*smoothstep(.0,.47,age);
    const point=(u:number):V3=>[x+p.x*radius*(1-.084*u),base+h*(2.31*(t-.078*u)-1.36*(t-.078*u)**2),z+p.z*radius*(1-.084*u)];
    const w=(.048+.0028*Math.abs(d))*p.width;
    points.push({a:point(0),b:point(1),w,color:i%3?fire:peak,alpha:1.33*(1-t)*smoothstep(.04,.15,t),hot:.52});
  }
  return points;
}

function Blast({site,index,realm,sec}:Plunge){
  const t=sec-site.at;
  if(t<=0||t>2.09)return null;
  const main=index===0;
  const {x,y,z,r}=site;
  const wave=waveRadius(realm,site,sec);
  const size=.25+wave;
  const sky=realm==='sky', underground=realm==='nether';
  const heat=palette[realm], ash=smoke[realm];
  const opacity=smoothstep(.01,.111,t)*(1-smoothstep(.88,1.63,t));
  const rise=Math.min(underground?14:190,size*.64);
  const delta=sky?-1:1;
  const base=underground?-13*smoothstep(.14,.66,t):sky?-2:-.034*size;
  const scale=size*(main?.63:.48);
  const burn=sky?.68:main&&realm==='end'?.46:main&&realm==='earth'?.29:main?.56:.52;
  const radius=size*1.16;
  const crown=main?6:2;
  const distant=realm==='earth'&&!main;
  const clear=distant?1-smoothstep(.37,1.09,t):1;
  return <>
    <HotCloud at={[x,y+base+delta*rise*.31,z]} size={[scale,rise,scale]}
      opacity={opacity*burn*clear} time={t*.67} colors={heat} seed={index*.146+.614} steps={main?28:16} up={delta}/>
    <ShockFront at={[x,y+base+size*.055,z]} size={[radius,radius,radius]} turn={[Math.PI*.5+.036,.05,0]}
      color={heat[2]} phase={t} opacity={.94*smoothstep(.051,.23,t)*(1-smoothstep(.6,1,wave/r))}/>
    {Array.from({length:crown},(_,i)=>{
      const a=2*Math.PI*i/crown+site.at*2.35;
      const q=rise*(.61+.32*Math.sin(i*31+index));
      const w=size*(.26+.077*Math.cos(i*33+index));
      const hot=underground||i%3===0;
      const shade=smoothstep(.07,.31,t)*(1-smoothstep(1.03,1.98,t));
      const reach=size*(.54+.13*Math.sin(i*91));
      return <HotCloud key={i} at={[x+reach*Math.cos(a),y+base+q*.56*delta,z+reach*Math.sin(a)]} size={[w,q,w]}
        turn={[.25*Math.sin(a),0,-.25*Math.cos(a)]} colors={hot?heat:ash}
        time={t*.69} opacity={shade*clear*(main&&realm==='earth'?.38:main?.62:.5)} seed={index*31+i*.15+7.1} up={delta} steps={16}/>;
    })}
  </>;
}

export function Tremors({realm,sec}:{realm:Realm;sec:number}){
  const hits=scars(realm);
  return <>
    {hits.map((site,index)=><Blast key={index} site={site} index={index} realm={realm} sec={sec}/>)}
    <GlowQuads items={hits.flatMap((site,index)=>flares({site,index,realm,sec}))} nearFade={[1.5,3.4]}/>
  </>;
}
