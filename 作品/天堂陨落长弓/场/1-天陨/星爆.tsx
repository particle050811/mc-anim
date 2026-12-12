import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { HotCloud, ShockFront } from './热云.tsx';

const furnace: [V3,V3,V3]=[[.027,.005,.011],[1.91,.171,.019],[3.92,1.36,.39]];
const mantle: [V3,V3,V3]=[[.021,.008,.022],[.95,.119,.021],[4.04,1.19,.16]];
const ash: [V3,V3,V3]=[[.012,.009,.021],[.13,.027,.038],[1.24,.18,.032]];
const tau=2*Math.PI;
const light:V3=[1,.55,.21];
const rand=mulberry32(743832);
const ridges=Array.from({length:16},(_,i)=>{
  const a=(i+rand()*.64)*tau/16+.41;
  return { x:Math.cos(a),y:Math.sin(a),z:rand()*.96-.54,at:.042+rand()*.14,
    extent:.31+rand()*.21, reach:2.94+rand()*2.72, seed:rand()*19 };
});

// 飞出裂口的亮点用热核和长尾各一层，保留同方向上的速度差；远大于行星的冲击面会先掠过它们。
const splinters=Array.from({length:2460},(_,i)=>{
  const arm=ridges[i%ridges.length];
  return {x:arm.x+rand()*.31-.155, y:arm.y+rand()*.31-.155,z:arm.z+.75*rand()-.26,
    at:arm.at+.006+rand()**3*.19, length:.039+.84*rand()**6, speed:5.5+15.7*rand()**2,
    life:.31+rand()*1.08, width:.0028+.0092*rand()**4};
});
function tongues(t:number){
  const list:GlowItem[]=[];
  for(const p of splinters){
    const age=t-p.at;
    if(age<=0||age>=p.life)continue;
    const r=.61+age*p.speed/(1+.26*age);
    const v=(d:number):V3=>[p.x*d,p.y*d,p.z*d+.071];
    const energy=smoothstep(.0,.022,age)*(1-age/p.life);
    list.push({a:v(r),b:v(r-p.length*energy),w:p.width,alpha:energy*1.74,color:light,hot:.75});
  }
  return list;
}

export function Supernova({age,turn,center}:{age:number;turn:V3;center:V3}){
  const u=Math.max(0,age-.029);
  const plume=.25+4.24*(1-Math.exp(-5.2*u));
  const shell=.08+15.64*(1-Math.exp(-1.72*u));
  const t=Math.max(0,age-.202);
  const pulse=Math.exp(-(((age-.208)/.102)**2));
  const clearing=smoothstep(.26,.88,age);
  // 最亮的一层被外壳挡住。热核从裂口向内退，再从相邻板块的间隙冲出。
  return <>
    <HotCloud at={center}
      size={[plume,plume*.91,plume*.82]} time={Math.max(0,age-.087)*1.32} seed={1.387} steps={40}
      opacity={smoothstep(0,.079,age)*(1-clearing)*.64} colors={furnace} mass={1.44}/>
    {ridges.map((j,i)=>{
      const delta=age-j.at;
      if(delta<=0||delta>1.28)return null;
      const r=.51+1.18*j.reach*(1-Math.exp(-5.53*delta));
      const w=j.extent*(.24+r*.34);
      const z=j.z*r;
      return <HotCloud key={i} at={[j.x*r*.81,j.y*r*.81,z]} size={[w*(2.36-.7*delta),w,w*.89]}
        turn={[0,-j.z,Math.atan2(j.y,j.x)]} time={delta*1.14} seed={j.seed} steps={22}
        colors={i%3?mantle:ash} opacity={.77*smoothstep(0,.064,delta)*(1-smoothstep(.33,1.14,delta))}/>;
    })}
    {u>0 && <ShockFront at={center} size={[shell,shell,shell]} turn={turn}
      color={[3.8,1.19,.13]} opacity={1.58*(1-smoothstep(.27,1.14,age))} phase={age}/>}
    {t>0 && t<.91 && <ShockFront at={center} size={[t*12.5,t*12.5,t*12.5]} turn={turn}
      color={[.11,.59,2.86]} opacity={.49*(1-smoothstep(.29,.89,t))} phase={age+1.14}/>}
    <GlowQuads items={[
      {a:[0,0,.48],color:[1,.73,.18],w:1.24,alpha:.37*pulse,hot:1},
      ...tongues(age),
    ]} nearFade={[.25,.82]}/>
  </>;
}
