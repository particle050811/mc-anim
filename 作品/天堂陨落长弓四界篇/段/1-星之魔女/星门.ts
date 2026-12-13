// 12-13，用户要求离弦有贯穿天地的声势。林地到云底的几道光环在世界里隔开，
// 近处看见星芒聚合，远处看见云隙逐层亮起。环心只留给主箭和远月。
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { releaseSec } from '../../场/1-天陨/时间线.ts';
import { flight } from '../../场/1-天陨/轨道.ts';
import { moonDir } from '../../场/1-天陨/起弓点.ts';

const turn=2*Math.PI;
const ice:Rgb=[.12,1.24,1.88], violet:Rgb=[.54,.21,1.64];
const white:Rgb=[1.25,1.6,1.87], gold:Rgb=[1.56,.81,.26];
const axis=new T.Vector3(...moonDir);
const side=axis.clone().cross(new T.Vector3(0,1,0)).normalize();
const rise=side.clone().cross(axis);
const seed=mulberry32(332211);
const dust=Array.from({length:484},(_,i)=>({
  t:seed(),angle:turn*seed(),speed:.59+.81*seed(),width:.005+.013*seed()**2,
  band:seed(),color:i%11===0?gold:i%3?ice:violet,
}));

// 以内圈为基准，向上每层的角直径不同，避免肩后机位里几笔合成一个实心圆。
export const gates=[
  {depth:3.55,radius:2.42,start:611/60,spin:.33,ink:ice},
  {depth:8.8,radius:6.38,start:628/60,spin:-.19,ink:violet},
  {depth:23,radius:7.91,start:646/60,spin:.13,ink:gold},
  {depth:68,radius:12.50,start:665/60,spin:-.10,ink:ice},
] as const;

export function gateLight(sceneSec:number){
  const age=sceneSec-releaseSec;
  const ground=smoothstep(592/60,650/60,sceneSec)*(1-smoothstep(.008,.115,age));
  const field=smoothstep(625/60,702/60,sceneSec)*(1-smoothstep(.022,.19,age));
  const flash=smoothstep(-.012,.018,age)*(1-smoothstep(.037,.184,age));
  const sky=field*.135+flash*.23;
  const lights:FxLight[]=[
    {at:[.22,1.91,-2.1],color:'#65ecff',distance:9,intensity:ground*4.5+flash*11},
    {at:[-3.3,3.65,-5.3],color:'#717bff',distance:17,intensity:field*34+flash*78},
    {at:[2.7,5.34,-6.8],color:'#78dfff',distance:16,intensity:field*26+flash*61},
  ];
  return {ground,field,flash,sky,lights};
}

export function gateItems(sceneSec:number,origin:T.Vector3){
  const {ground,field,flash}=gateLight(sceneSec);
  const items:GlowItem[]=[];
  if(ground+field+flash<.001)return items;
  const age=sceneSec-releaseSec;
  const line=(a:T.Vector3,b:T.Vector3|undefined,w:number,color:Rgb,alpha:number,hot=0)=>{
    if(alpha>.002)items.push({a:a.toArray(),b:b?.toArray(),w,color,alpha,hot});
  };
  const orbit=(z:number,r:number,a:number)=>origin.clone().addScaledVector(axis,z)
    .addScaledVector(side,r*Math.cos(a)).addScaledVector(rise,r*Math.sin(a));
  const earth=(r:number,a:number,y=.034)=>new T.Vector3(r*Math.cos(a),y,r*Math.sin(a));

  // 脚边先卷起星尘。两圈薄光从实地铺开，深度测试保留草丛和鞋底前后的遮挡。
  for(const sign of [-1,1]){
    const radius=(sign<0?1.43:2.23)*(.43+.57*ground)+Math.max(0,age)*13;
    for(let i=0;i<144;i++){
      if(i%18<2)continue;
      const a=turn*i/144+sign*.43*age;
      const c=sign<0?ice:violet;
      line(earth(radius,a),earth(radius,a+turn/144),.012,c,ground*.74);
      if(i%6===2)line(earth(radius,a),earth(radius-(i%18===2?.25:.09),a),.016,white,ground*.92);
    }
  }
  for(const [i,p] of dust.entries()){
    const t=mod(p.t+age*p.speed,1);
    const strength=ground*Math.sin(Math.PI*t);
    if(i<136){
      const a=p.angle+t*.78, r=(.83+2.1*p.band)*(1-.47*t);
      const y=.043+t*t*(1.71+2.8*p.speed);
      const pulse=.4+Math.max(0,age)*8;
      line(earth(r,a,y),earth(r+.032,a-.024,y+.27*t*p.speed*pulse),p.width,p.color,.74*strength);
    }else{
      const z=.99+19*p.band;
      const phase=p.angle+t*.93;
      const radius=(.29+.5*(1-t))*z+1.16;
      const depth=z*(1-.39*t);
      const a=orbit(depth,radius,phase);
      const b=orbit(depth+z*.027,radius+.19,phase-.027);
      line(a,b,p.width*(1+.048*z),p.color,strength*(.18+.79*field));
    }
  }

  // 紫色流光沿腰侧收束，绕到背后再抬升，靠近镜头的半圈压在袖口下方。
  const winding=ground*smoothstep(606/60,677/60,sceneSec)*(1-smoothstep(-.018,.062,age));
  if(winding>.002)for(let i=0;i<2;i++){
    const path=(u:number)=>{
      const a=i*Math.PI+turn*(u*1.18-age*.81);
      const r=.75-.20*u+.02*Math.sin(8*a+age);
      const back=smoothstep(-.03,.58,-Math.cos(a));
      return earth(r,a,.17+u*(.58+.72*back)).add(new T.Vector3(0,0,.16));
    };
    for(let j=0;j<72;j++){
      const u=j/72;
      const alpha=winding*Math.sin(Math.PI*u)**2;
      const a=path(u),b=path((j+1)/72);
      const glint=mod(u-.88*age+.37*i,1);
      const hot=Math.exp(-(((glint-.41)/.086)**2));
      line(a,b,.008,violet,alpha*(.29+.71*hot),.12);
      line(a,b,.042,violet,.057*alpha);
      if(j%3===0)line(a,undefined,.016,j%9?ice:gold,1.27*hot*alpha);
    }
  }

  for(const [index,g] of gates.entries()){
    const awake=smoothstep(g.start,g.start+.51,sceneSec);
    if(awake<=0)continue;
    // 释放前各层旋向相反，随后亮边沿同一方向卷走。用分段光片让近裁面外的部分独立淡出。
    const passed=Math.max(0,flight(Math.max(0,age))-g.depth);
    const pulse=(1-smoothstep(4,46,passed))*(1-smoothstep(.042,.148,age));
    const depth=g.depth;
    const radius=g.radius*(.18+.82*awake)*(1+passed*.009);
    const spin=g.spin*age+index*.27;
    const weight=awake*(.61+.39*field)*pulse*(1+flash*1.13);
    const point=(a:number,r=1)=>orbit(depth,radius*r,a);
    const width=radius*(index<2?.007:.009);
    const accent=index===0?gold:index===2?ice:white;
    const main=weight*(index===0?1.19:index===1?.98:.78);
    const segments=160;
    for(let j=0;j<segments;j++){
      const a=turn*j/segments+spin, b=a+turn/segments;
      const n=j%20;
      const strength=main*(.66+.34*Math.cos(8*a+3*age));
      if(n>1&&n<19){
        const u=point(a),v=point(b);
        line(u,v,width,g.ink,strength,.14);
        line(u,v,width*5.1,g.ink,.061*strength);
      }
      if(index<3&&n<11)
        line(point(a,.92),point(b,.92),width*.48,accent,.79*strength);
      if(n%4===0)
        line(point(a,1.03),point(a,n===0?1.185:1.067),width*.71,accent,.91*main);
      if(n!==0)continue;
      // 八角各自有一枚方芒。内层连出星图，外层只留刻度与深处的连线。
      const head=point(a,1.032);
      const next=point(a+turn/8,.95);

      line(head,undefined,width*3.2,white,1.92*main,.56);
      line(head,undefined,width*11,g.ink,.29*main);
      const corners=[point(a,.88),point(a-.056,1.032),point(a,1.20),point(a+.056,1.032)];
      for(let k=0;k<4;k++)line(corners[k],corners[(k+1)%4],width*.74,g.ink,main);
      if(index===0){
        line(head,next,width*.53,accent,.28*main);
        if(j%40===0)line(point(a,.89),point(a+turn*3/8,.89),width*.53,g.ink,.18*main);
      }
      if(index===1&&j%40===20)line(point(a,.91),point(a+turn/4,.91),width*.5,ice,.12*main);
    }
  }

  // 天上流过的八股星河各自弯向林梢。不同深度取不同倾角，不在中轴提前画出飞行轨迹。
  if(field>.001)for(let i=0;i<8;i++){
    const phi=turn*i/8;
    const curve=(t:number)=>{
      const z=lerp(2.1,82,t*t);
      const r=1.27+Math.sqrt(z)*1.26+z*.20;
      return orbit(z,r,phi+.91*t+.16*age);
    };
    for(let j=0;j<46;j++){
      const t=j/46;
      const drift=mod(t+age*.72+i*.213,1);
      const opacity=field*Math.sin(Math.PI*t)*(.19+1.21*Math.exp(-(((drift-.36)/.057)**2)));
      const w=.014+.18*t*t;
      const a=curve(t),b=curve(t+1/46);
      line(a,b,w,i%2?ice:violet,opacity,.18);
      line(a,b,5.2*w,i%2?ice:violet,.065*opacity);
    }
  }
  return items;
}
