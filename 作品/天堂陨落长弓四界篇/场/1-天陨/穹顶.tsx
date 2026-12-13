// 主光跟随林地的同一条轴线。岩顶、断层下表面分别在实际穿过时开始放光和脱落。
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { HotCloud } from './热云.tsx';
import { Purge } from './清场.tsx';
import { Colony } from './寄染.tsx';
import { netherHeight, roofHit, undersideDelay } from './贯通时序.ts';
import { ThroughLead } from './贯通主光.tsx';
import { roofHeight } from './穹顶岩层.ts';
import { FallingRoof } from './穹顶碎层.tsx';

const gold:Rgb=[1.83,.55,.075], ember:Rgb=[1.65,.14,.011];
const core:Rgb=[1.34,1.71,1.90],cold:Rgb=[.075,.49,1.72];
const fire:[V3,V3,V3]=[[.018,.007,.023],[.86,.106,.015],[2.37,.81,.18]];
const soot:[V3,V3,V3]=[[.019,.008,.016],[.142,.023,.014],[.573,.136,.024]];
const tau=Math.PI*2;

// 接触后从中心格向外加热，再分岔到下一条缝。每段都固定在对应格边。
const faults=(()=>{
  const rand=mulberry32(80137);
  const paths:{a:V3;b:V3;at:number;off:number;w:number;gain:number}[]=[];
  const crack=(x:number,z:number,angle:number,steps:number,branch:boolean,start:number)=>{
    let next=start;
    for(let i=0;i<steps;i++){
      const a:V3=[x,roofHeight+.019,z];
      const turn=angle+(rand()-.5)*.58;
      const dx=Math.cos(turn),dz=Math.sin(turn);
      if(rand()*(Math.abs(dx)+Math.abs(dz))<Math.abs(dx))x+=Math.sign(dx);
      else z+=Math.sign(dz);
      const reach=Math.hypot(x,z);
      const w=(branch?.022:.041)+rand()*.014;
      // 裂缝随岩板离开原位而熄灭。内圈先暗下去，外沿仍能看到热量向前传播。
      paths.push({a,b:[x,a[1],z],at:next,off:Math.max(next+.037,.071+.012*reach),w,gain:(branch?.34:.65)+.27*rand()});
      if(i===4&&!branch)crack(x,z,angle+(rand()<.5?1:-1)*.93,3+Math.floor(4*rand()),true,next+.012);
      next+=.004+.005*rand();
    }
  };
  for(let i=0;i<10;i++){
    const a=(i+.37*rand())*tau/10;
    crack(.5*Math.sign(Math.cos(a)),.5*Math.sign(Math.sin(a)),a,8+Math.floor(9*rand()),false,.006*rand());
  }
  return paths;
})();

const spray=(()=>{
  const rand=mulberry32(66302);
  return Array.from({length:640},(_,i)=>{
    const under=i>=165;
    const a=rand()*tau,r=under?2.1+3.3*rand():.09+.79*rand();
    const v=(under?4.5:9.5)+19*rand();
    return {x:r*Math.cos(a),z:r*Math.sin(a),vx:v*Math.cos(a),vz:v*Math.sin(a),
      y:under?56.3:roofHeight+.15,at:under?undersideDelay+.021+.143*rand():.066*rand(),
      vy:under?-26-60*rand():5+22*rand(),w:.013+.059*rand()**3,
      life:.134+.27*rand(),tail:.003+.012*rand(),bright:rand()};
  });
})();

function sparks(t:number){
  const list:GlowItem[]=[];
  for(const p of spray){
    const age=t-p.at;
    if(age<=0 || age>=p.life)continue;
    const position=(u:number):V3=>{
      const d=-Math.expm1(-1.73*u)/1.73;
      return [p.x+d*p.vx,p.y+p.vy*d-32*u*u,p.z+d*p.vz];
    };
    const alpha=(1-age/p.life)*(1.13+1.52*p.bright);
    list.push({a:position(age),b:position(Math.max(0,age-p.tail)),w:p.w,
      alpha,color:p.bright<.1?core:p.bright>.42?gold:ember,hot:.61});
  }
  return list;
}

function light(t:number){
  if(t<0)return [];
  const list=sparks(t);
  if(t<.27)for(const p of faults){
    const fade=smoothstep(p.at,p.at+.048,t)*(1-smoothstep(p.off-.047,p.off,t));
    if(fade<.001)continue;
    const strength=fade*p.gain*(1.82-.57*smoothstep(.024,.126,t));
    list.push({a:p.a,b:p.b,w:p.w*4.3,color:ember,alpha:strength*.25},
      {a:p.a,b:p.b,w:p.w,color:gold,alpha:strength*1.25,hot:.16});
  }
  if(t<.39){
    const hit=Math.exp(-(((t-.012)/.027)**2));
    const top:V3=[0,roofHeight+.32,0];
    list.push({a:top,w:1.38,alpha:hit*3.21,color:core,hot:.95,bias:1.19},
      {a:top,w:3.36,alpha:hit*.41,color:gold,bias:2.65},
      {a:top,w:6.8,alpha:hit*.37,color:gold,bias:5.2});
    const after=smoothstep(.01,.072,t)*(1-smoothstep(.137,.357,t));
    const reach=Math.min(39,Math.max(0,roofHeight-netherHeight(roofHit+t)));
    if(after>.001)for(let i=0;i<32;i++){
      const u=i/32,a:V3=[0,roofHeight+1-u*reach,0],b:V3=[0,a[1]-reach/32,0];
      const v=after*(.84-.57*u);
      list.push({a,b,w:.163,color:core,alpha:v*2.22,hot:.63},
        {a,b,w:.62+.38*u,color:cold,alpha:v*.51},
        {a,b,w:1.79+.45*u,color:gold,alpha:v*.15});
    }
  }
  return list;
}

// 低灰是常驻环境，命中前不在岩面撒火星。
const skySmoke:[V3,V3,V3]=[[.014,.006,.016],[.175,.043,.011],[.33,.064,.031]];
const wisps:readonly [number,number,number,number,number][]=[
  [-19,-10,1.64,32,8],[-8,8,1.17,21,4],[6,-12,1.54,25,5],[11,7,.85,16,4],[17,-3,1.09,16,3],
];
function SurfaceWind({t}:{t:number}){
  const weight=1-smoothstep(0,.065,t);
  return <>
    {wisps.map(([x,z,height,length,width],i)=>
      <HotCloud key={i} at={[x+(t+.45)*6,roofHeight+height,z-2*t]} size={[length,height*2.28,width]}
        turn={[.01,-.43,.015]} time={.32+.34*(t+.45)} colors={skySmoke} steps={12} mass={.88}
        seed={.71+3.131*i} opacity={(i===0?.60:.47)*weight}/>)
    }
    {wisps.slice(0,3).map(([x,z,h,length,w],i)=>
      <HotCloud key={10+i} at={[x*2.12-11*(t+.23),roofHeight+11+4.3*i,z*2.64+17*t]}
        size={[length*(1.02+.18*i),h*3.8,w*1.65]} turn={[.12,.37+.57*i,-.096]} steps={15}
        time={.62+.47*(t+.44)} colors={skySmoke} mass={.78} opacity={.16*weight} seed={6.1+i*7.5}/>)}
  </>;
}
function Breach({sec}:{sec:number}){
  const t=sec-roofHit;
  if(t<0)return <SurfaceWind t={t}/>;
  const burst=Math.exp(-(((t-.012)/.042)**2));
  const heat=1-smoothstep(.16,.45,t);
  const lower=smoothstep(undersideDelay,undersideDelay+.062,t)*(1-smoothstep(.41,.64,t));
  return <>
    {t<.065&&<SurfaceWind t={t}/>}
    {t<.94&&<FallingRoof age={t} sec={sec}/>}
    <GlowQuads items={light(t)} nearFade={[.63,1.95]}/>
    <FxLightPool size={2} lights={[
      {at:[0,roofHeight+2.43,0],color:'#ff7733',distance:19,intensity:142*heat+620*burst},
      {at:[.6,55,-.14],color:'#ff6d28',distance:23,intensity:lower*279},
    ]}/>
    {t>.01&&t<.52&&[-1,1].map(sign=>
      <HotCloud key={sign} at={[sign*(4.15+4.3*t),78+6*t,sign*2.32]} time={t*1.68}
        size={[1.4+4.1*t,1.76+4.9*t,1.6+4.7*t]} colors={soot} steps={15} seed={2.7+sign}
        opacity={.73*smoothstep(.011,.111,t)*(1-smoothstep(.16,.42,t))}/>)}
    {t>undersideDelay&&t<.85&&[-1,1,2].map((k,i)=>{
      const age=t-undersideDelay-.017-i*.027;
      if(age<=0)return null;
      const a=i*2.26+.63, r=5.42+age*13.2;
      return <HotCloud key={k} at={[r*Math.cos(a),56.12-33*age,r*Math.sin(a)]} time={age*1.68}
        size={[1.34+5.5*age,2.14+9.8*age,1.62+5.3*age]} colors={i===1?soot:fire}
        seed={5.41+i*.43} up={-1} steps={18}
        opacity={.63*smoothstep(0,.084,age)*(1-smoothstep(.22,.466,age))}/>;
    })}
  </>;
}

export function RoofPass({sec}:{sec:number}){
  return <Purge realm="nether" sec={sec}>
    {sec<=-.45&&<Colony realm="nether" sec={sec}/>}
    <ThroughLead realm="nether" sec={sec}/>
    {sec<.15&&<Breach sec={sec}/>}
  </Purge>;
}
