import type { V3 } from '@engine/core/坐标.ts';
import { mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem,Rgb } from '@库/特效/命中火花状态.ts';
import { catalystAt } from './长弓.tsx';

// 流星的起点、速度和明暗在换场前后都用锻造台的坐标。换到林间后换算成手持物的尺度。
const tau=Math.PI*2;
const seed=mulberry32(29101);
const silver:Rgb=[.52,1.07,1.54], amber:Rgb=[1.4,.66,.18], lilac:Rgb=[.54,.21,1.35];
const motes=Array.from({length:1470},(_,i)=>{
  const phi=tau*seed(),z=2*seed()-1;
  const cross=Math.sqrt(1-z*z);
  return {x:cross*Math.cos(phi),y:cross*Math.sin(phi),z,
    speed:1.1+seed()**2*12,shade:i%7===0?amber:i%3===0?lilac:silver,size:.004+.018*seed()**3,
    ttl:.58+seed()*2.55,delay:.043*seed()+.179*seed()**4,phase:seed()};
});
const pulse=(x:number,w:number)=>Math.exp(-(x*x)/(w*w));

function trails(sec:number,ratio:number) {
  const g:GlowItem[]=[];
  const light=(a:V3,b:V3|undefined,w:number,color:Rgb,alpha:number,hot=0)=>{
    if(alpha>.001)g.push({a,b,w:w*ratio,color,alpha,hot});
  };
  const t=sec-5.39, implosion=smoothstep(-.54,-.14,t)*(1-smoothstep(-.1,.03,t));
  const flash=pulse(t,.082);
  // 小部分星屑向中心坠落，其余碎光先在弓背上下两端喷出，减速后只剩细小的浮尘。
  for(const p of motes) {
    const age=t-p.delay;
    if(age<0){
      if(implosion<.002)continue;
      const r=.19+Math.abs(age)*p.speed;
      const a:V3=[p.x*r,p.y*r,p.z*r];
      light(a,[a[0]*1.09,a[1]*1.09,a[2]*1.09],p.size*.64,p.shade,.48*implosion);
      continue;
    }
    if(age>p.ttl)continue;
    const f=(d:number):V3=>{
      const r=.03+p.speed*(.36*(1-Math.exp(-6*d))+.22*d);
      const u=r*p.x+.19*p.y*Math.sin(d*2.4);
      return [u,r*(p.y*.85+.17*p.x)+d*.16,r*p.z*.92];
    };
    const shine=Math.sin((age*2+p.phase)*tau);
    const a=(1-smoothstep(.04,p.ttl,age))*(.41+.59*shine*shine);
    light(f(age),f(Math.max(0,age-.021-.04*flash)),p.size,p.shade,a*(2.9-2.26*smoothstep(.01,.42,age)),.34);
  }
  // 从单点到双翼。光线在三维空间里有前有后，近侧的光走得更快。
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const strength=smoothstep(-.12,.04,t)*(1-smoothstep(.25,.88,t));
      if(strength<=0)continue;
      const front=smoothstep(-.04+j*.033,.45+j*.08,t);
      const fn=(u:number):V3=>{
        const a=u*4.6+3.6*t+j*.15, h=Math.sin(u*3.14);
        const s=u*(2.54+.31*j);
        return [side*s-.64*h,side*s+.84*h+.26*h*Math.sin(a),.57*h*Math.cos(a)+.25*side*j-.3];
      };
      for(let k=0;k<65;k++){
        const u=k/65;
        const a=strength*pulse(front-u,.119)*smoothstep(0,.15,u);
        light(fn(u),fn(u+1/65),.028-j*.005,j===0?silver:j===3?amber:lilac,a*(j===0?2.8:1.27),.22);
      }
    }
  }
  for(let i=0;i<6;i++){
    const phi=i*tau/6+sec*.71,r=.17+i*.043;
    const tail:V3=[Math.cos(phi)*r,Math.sin(phi)*r,.23];
    light(tail,[0,0,.17],.035,silver,.57*implosion,.26);
  }
  light([0,0,.24],undefined,2.67,silver,.31*flash+.12*implosion);
  light([0,0,.27],undefined,.62,silver,3.6*flash+.36*implosion,.81);
  light([-4.75,-.26,.38],[4.75,.26,.38],.029,silver,1.9*flash,.79);
  light([-3.6,-.19,.38],[3.6,.19,.38],.17,amber,.18*flash);
  return g;
}

export function Kindling({time,ratio=1,showCore=true}:{time:number;ratio?:number;showCore?:boolean}){
  const dissolve=1-smoothstep(5.21,5.414,time);
  const size=1.42*dissolve;
  return <group scale={ratio}>
    {showCore&&size>.01&&<group rotation={[.12*dissolve,.72*(1-dissolve),.32*(1-dissolve)]} scale={size}>
      <ItemSprite layers={[{tex:catalystAt(time)}]} emissive={1.32+5.1*(1-dissolve)}/>
    </group>}
    <GlowQuads items={trails(time,ratio)} nearFade={[.05,.19]}/>
  </group>;
}

// 贴图坐标只用于取得金属嵌线和弓弦的位置。扫光一直跟着弓转，到握持时收回，避免遮眼。
export function EdgeSweep({time,scale}:{time:number;scale:number}){
  const points:V3[]=[[-.344,-.43,.041],[-.332,-.213,.045],[-.274,-.021,.045],[-.128,.148,.045],
    [.045,.274,.045],[.254,.331,.045],[.409,.376,.045]];
  const g:GlowItem[]=[];
  const scan=(q:number)=>Math.exp(-q*q*94);
  for(let i=0;i<2;i++){
    const u=mod((time-5.43)*.92+.37*i,1.66);
    const row:V3[]=i===0?points:[[.344,.219,.04],[.156,.031,.04],[-.032,-.157,.04],[-.219,-.344,.04]];
    for(let j=0;j<row.length-1;j++){
      const p=row[j], q=row[j+1];
      const at=(x:number):V3=>[p[0]+(q[0]-p[0])*x,p[1]+(q[1]-p[1])*x,.043];
      for(let k=0;k<11;k++){
        const x=(j+k/11)/(row.length-1);
        const w=scan(u-x);
        if(w<.004)continue;
        const hot=w*(.75+.85*smoothstep(7.15,7.86,time))*(1-smoothstep(8.08,8.83,time));
        const a=at(k/11);
        g.push({a,b:at((k+1)/11),color:i?silver:[.24,.59,1],w:scale*.009,alpha:hot*.73,hot:.6});
        if(k===4&&j%2===1)g.push({a,w:scale*.055,color:silver,alpha:hot*.84,hot:.63});
      }
    }
  }
  return <GlowQuads items={g}/>;
}
