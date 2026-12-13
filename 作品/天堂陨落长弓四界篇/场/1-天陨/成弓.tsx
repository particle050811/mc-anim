import * as T from 'three';
import { loreStart, loreEnd, receiveSec, handoverSec } from './时间线.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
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

// 读面板时只让弓身绕竖弦方向转过一小段。弓臂、弦和握点共用同一个模型，
// 退场时连续插值到角色第一帧的世界姿态，切景前一帧直接使用交接样本。
type Exhibit={center:T.Vector3; bowRotation:T.Quaternion; artScale:number};
export function exhibitAt<S extends Exhibit>(sec:number,rest:S,view:T.PerspectiveCamera):S{
  if(sec>=receiveSec-1/60-1e-8)return rest;
  const open=smoothstep(handoverSec+.12,loreStart+.025,sec);
  const read=smoothstep(loreStart,loreEnd,sec);
  const dock=smoothstep(loreEnd,receiveSec-1/60,sec);
  const distance=2.46;
  const halfHeight=distance/view.projectionMatrix.elements[5];
  const center=new T.Vector3(-.831*open*halfHeight,.015*Math.sin(read*tau)*halfHeight,-distance)
    .applyMatrix4(view.matrixWorld).lerp(rest.center,dock);
  const bowRotation=view.quaternion.clone()
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),lerp(-.39,.18,read)))
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-3*Math.PI/4))
    .slerp(rest.bowRotation,dock);
  const artScale=lerp(halfHeight*(1.25+.087*read),rest.artScale,dock);
  return {...rest,center,bowRotation,artScale};
}
