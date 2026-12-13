// 下界独立入场，sec 为正式下界首帧之前的秒数。先导光只打通岩顶，不提前触发地面事件。
// 与真实轨迹共用落点的竖轴，地上仍由 Purge 绘制原召唤柱、熔岩和生物。
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { HotCloud } from './热云.tsx';
import { Purge } from './清场.tsx';
import { Colony } from './寄染.tsx';
import { roofHit } from './穹顶轨道.ts';
import { roofHeight } from './穹顶岩层.ts';
import { FallingRoof } from './穹顶碎层.tsx';

const gold:Rgb=[1.83,.55,.075], ember:Rgb=[1.65,.14,.011];
const core:Rgb=[1.34,1.71,1.90],cold:Rgb=[.075,.49,1.72];
const fire:[V3,V3,V3]=[[.018,.007,.023],[.86,.106,.015],[2.37,.81,.18]];
const soot:[V3,V3,V3]=[[.019,.008,.016],[.142,.023,.014],[.573,.136,.024]];
const tau=Math.PI*2;

// 先沿方块边缘加热，再分岔到下一条缝。每段都固定在对应格边。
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
      paths.push({a,b:[x,a[1],z],at:next,off:.011+.017*reach,w,gain:(branch?.34:.65)+.27*rand()});
      if(i===4&&!branch)crack(x,z,angle+(rand()<.5?1:-1)*.93,3+Math.floor(4*rand()),true,next+.033);
      next+=.009+.011*rand();
    }
  };
  for(let i=0;i<10;i++){
    const a=(i+.37*rand())*tau/10;
    crack(.5*Math.sign(Math.cos(a)),.5*Math.sign(Math.sin(a)),a,8+Math.floor(9*rand()),false,-.351+.117*rand());
  }
  return paths;
})();

// 掠射的光头在碰到基岩前转成竖直，穿过岩层后耗散在空中，地面没有第二次落击。
function pulseAt(t:number):V3{
  if(t<0){
    const spread=(t/.15)**2;
    return [-4.8*spread,roofHeight+4.5*(1-Math.exp(t*23)),13.6*spread];
  }
  return [0,roofHeight-103.5*t-460*t*t,0];
}

const spray=(()=>{
  const rand=mulberry32(66302);
  return Array.from({length:640},(_,i)=>{
    const under=i>=165;
    const a=rand()*tau,r=under?2.1+3.3*rand():.09+.79*rand();
    const v=(under?4.5:9.5)+19*rand();
    return {x:r*Math.cos(a),z:r*Math.sin(a),vx:v*Math.cos(a),vz:v*Math.sin(a),
      y:under?56.3:roofHeight+.15,at:under?.110+.169*rand():.066*rand(),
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
  const list=sparks(t);
  if(t<.27)for(const p of faults){
    const fade=smoothstep(p.at,p.at+.048,t)*(1-smoothstep(p.off-.047,p.off,t));
    if(fade<.001)continue;
    const strength=fade*p.gain*(.45+1.52*smoothstep(-.16,0,t));
    list.push({a:p.a,b:p.b,w:p.w*4.3,color:ember,alpha:strength*.25},
      {a:p.a,b:p.b,w:p.w,color:gold,alpha:strength*1.25,hot:.16});
  }
  const on=smoothstep(-.23,-.09,t)*(1-smoothstep(.137,.203,t));
  if(on>0){
    const tip=pulseAt(t);
    list.push({a:tip,w:.256,alpha:on*4.38,color:core,hot:.81},
      {a:tip,w:1.18,alpha:on*.68,color:cold});
    for(let i=0;i<22;i++){
      const q=i/22,a=pulseAt(t-.143*q),b=pulseAt(t-.143*(q+1/22));
      const v=on*(1-q)**1.56;
      list.push({a,b,w:.32-.12*q,color:cold,alpha:v*.81},
        {a,b,w:.102-.061*q,color:core,alpha:v*2.7,hot:.88});
    }
  }
  if(t>=-.028&&t<.39){
    const hit=Math.exp(-(((t-.012)/.027)**2));
    const top:V3=[0,roofHeight+.16,0];
    list.push({a:top,w:2.34,alpha:hit*3.66,color:core,hot:.95},
      {a:top,w:8.7,alpha:hit*.61,color:gold});
    const after=smoothstep(.01,.072,t)*(1-smoothstep(.137,.357,t));
    const reach=Math.min(39,Math.max(0,roofHeight-pulseAt(t)[1]));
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

// 岩顶只有平坦的基岩面。低灰、悬碳和地面交错掠过，让穿入岩层前就能感觉到高度。
const ashField=(()=>{
  const rand=mulberry32(1300227);
  return Array.from({length:315},()=>({
    x:rand()*49-23, y:roofHeight+rand()**1.7*12.6, z:rand()*32-20, size:.009+.043*rand()**2,
    wind:rand()*3.6+1.5, energy:rand()**2, phase:rand()*tau,
  }));
})();
const skySmoke:[V3,V3,V3]=[[.014,.006,.016],[.175,.043,.011],[.33,.064,.031]];
const wisps:readonly [number,number,number,number,number][]=[
  [-19,-10,1.64,32,8],[-8,8,1.17,21,4],[6,-12,1.54,25,5],[11,7,.85,16,4],[17,-3,1.09,16,3],
];
function SurfaceWind({t}:{t:number}){
  const weight=1-smoothstep(-.17,.065,t);
  const items:GlowItem[]=[];
  for(const bit of ashField){
    const pos=(age:number):V3=>[bit.x+age*bit.wind,bit.y+age*.8+.21*Math.sin(bit.phase+3.5*age),bit.z-age*.69*bit.wind];
    items.push({a:pos(t+.46),b:pos(t+.44),color:bit.energy>.73?gold:ember,
      w:bit.size,alpha:weight*(.11+.7*bit.energy)*(.69+.31*Math.sin(13*t+bit.phase))});
  }
  return <>
    <GlowQuads items={items} nearFade={[.6,2.6]} renderOrder={3}/>
    {wisps.map(([x,z,height,length,width],i)=>
      <HotCloud key={i} at={[x+(t+.45)*6,roofHeight+height,z-2*t]} size={[length,height*2.28,width]}
        turn={[.01,-.43,.015]} time={.32+.34*(t+.45)} colors={skySmoke} steps={12} mass={.88}
        seed={.71+3.131*i} opacity={(i===0?.64:.51)*weight}/>)}
  </>;
}
function Breach({sec}:{sec:number}){
  const t=sec-roofHit;
  const [x,y,z]=pulseAt(t);
  const pass=smoothstep(-.235,-.071,t)*(1-smoothstep(.14,.212,t));
  const burst=Math.exp(-(((t-.012)/.042)**2));
  const heat=smoothstep(-.34,-.029,t)*(1-smoothstep(.16,.45,t));
  const lower=smoothstep(.093,.164,t)*(1-smoothstep(.261,.52,t));
  return <>
    {t<.065&&<SurfaceWind t={t}/>}
    {t>=0&&t<.794&&<FallingRoof age={t} sec={sec}/>}
    <GlowQuads items={light(t)} nearFade={[.63,1.95]}/>
    <FxLightPool size={3} lights={[
      {at:[x,y+.61,z],color:'#b3e5ff',distance:16,intensity:pass*134},
      {at:[0,roofHeight+2.43,0],color:'#ff7733',distance:19,intensity:142*heat+620*burst},
      {at:[.6,55,-.14],color:'#ff6d28',distance:23,intensity:lower*279},
    ]}/>
    {t>.01&&t<.52&&[-1,1].map(sign=>
      <HotCloud key={sign} at={[sign*(4.15+4.3*t),78+6*t,sign*2.32]} time={t*1.68}
        size={[1.4+4.1*t,1.76+4.9*t,1.6+4.7*t]} colors={soot} steps={15} seed={2.7+sign}
        opacity={.73*smoothstep(.011,.111,t)*(1-smoothstep(.16,.42,t))}/>)}
    {t>.103&&t<.713&&[-1,1,2].map((k,i)=>{
      const age=t-.095-i*.027;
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
  if(sec>=0)return <Purge realm="nether" sec={sec}/>;
  return <Purge realm="nether" sec={sec}>
    {sec<=-.45&&<Colony realm="nether" sec={sec}/>}
    <Breach sec={sec}/>
  </Purge>;
}
