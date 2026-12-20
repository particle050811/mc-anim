// 用户 12-13 指定主箭贯穿月体。入射前取原轨道，速度和切线连续接入月壳的贯通孔。
// 月心坐标下 1.64 单位为 3474 千米。穿出前后保持同一条入射轴，沿途余光留在经过的位置。
import * as T from 'three';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { contact, escapeAge, forward, groundScale, impactSeconds, impactSpeed, lightScale, storyClock,
  physicalOrbit, target, worldDistance } from './轨道.ts';
import { novaLens } from './月爆机位.ts';
import { coreAxis } from './天体.ts';

const glow=lightScale(contact+escapeAge)/groundScale;
const entrySpeed=impactSpeed/groundScale;
// 方月被击穿只占主爆前的九帧，余下时间留给背壳抛射。出射以后按相同切速继续飞行。
export const transit=.15;
const distanceAtExit=1.548;
const thrust=(distanceAtExit/transit-entrySpeed)/transit;
const coastSpeed=entrySpeed+2*thrust*transit;

// 最热的熔层从通道中心顺向漂移。可见光核、断面的受光距离和透孔检查使用同一速度。
export const plasmaDrift=1.91;
export const plasmaAt=(age:number)=>coreAxis.clone().addScaledVector(forward,plasmaDrift*Math.max(0,age));

// 沿月内弧长反解光头抵达时间。背壳外的薄层继承穿出时的切速。
export function penetrationTime(depth:number){
  if(depth<=0)return 0;
  if(depth>distanceAtExit)return transit+(depth-distanceAtExit)/coastSpeed;
  return 2*depth/(entrySpeed+Math.sqrt(entrySpeed**2+4*thrust*depth));
}

export function piercePose(sec:number){
  const t=sec-contact;
  if(t<0)return physicalOrbit(impactSeconds+t);
  const d=t<=transit?t*(entrySpeed+thrust*t):distanceAtExit+(t-transit)*coastSpeed;
  return {tip:target.clone().addScaledVector(forward,d),dir:forward.clone()};
}

type Section={tip:T.Vector3; normal:T.Vector3; d:number; width:number; energy:number};

// 旧轨道前段的宽度、投影与光丝保持原样。可见尾流只在后方有视深时延长，不能伸过近裁面。
export function approachTrail(sec:number,source:ReadonlyArray<Section&{delay:number}>){
  const lens=novaLens(sec),eye=new T.Vector3(...lens.eye);
  const aim=new T.Vector3(...lens.target).sub(eye).normalize();
  const now=storyClock(sec+escapeAge);
  const tail=source.at(-1);
  if(!tail||tail.delay<1.66)return source;
  const path:Section[]=source.map(q=>{
    if(q.delay<1.20)return q;
    const depth=q.tip.clone().sub(eye).dot(aim);
    const gain=smoothstep(1.20,1.63,q.delay);
    return {...q,energy:lerp(q.energy,.42*smoothstep(.12,.26,depth),gain)};
  });
  const distance=worldDistance(now);
  for(let delay=tail.delay+.012;delay<2.72;delay+=.012){
    const {tip,dir}=physicalOrbit(now-delay);
    const ray=tip.clone().sub(eye),depth=ray.dot(aim);
    if(depth<.115)break;
    const d=(distance-worldDistance(now-delay))/groundScale;
    const energy=.42*(1-smoothstep(1.68,2.70,delay))*smoothstep(.12,.26,depth);
    const width=Math.min(.115*depth,tail.width*(1-.65*smoothstep(1.68,2.70,delay)));
    path.push({tip,normal:dir.clone().cross(ray).normalize(),d,width,energy});
  }
  return path;
}

// 按发光时间回采。月背的出射段加密，主光芯和两侧淡光共用同一条连续的三维带。
export function boreTrail(sec:number){
  const lens=novaLens(sec),eye=new T.Vector3(...lens.eye);
  const aim=new T.Vector3(...lens.target).sub(eye).normalize();
  const path:Section[]=[];
  const t=sec-contact;
  const settle=smoothstep(0,.23,t);
  // 压缩段先抽细入射光芯，让口壁上的反光和破口露出。穿出后沿用原本的长光迹。
  const pinch=smoothstep(.014,.139,t)*(1-smoothstep(.284,.432,t));
  const hush=1-smoothstep(.69,1.13,t);
  const old=worldDistance(impactSeconds);
  let d=0;
  for(let delay=0;delay<2.72;){
    const sample=sec-delay,age=sample-contact;
    const {tip,dir}=piercePose(sample);
    const ray=tip.clone().sub(eye),depth=ray.dot(aim);
    if(depth<.115)break;
    const previous=path[path.length-1];
    if(previous)d+=tip.distanceTo(previous.tip);
    const normal=dir.clone().cross(ray).normalize();
    if(previous&&previous.normal.dot(normal)<0)normal.negate();
    const inlet=1-smoothstep(-.04,.065,age);
    const exit=smoothstep(transit-.049,transit+.063,age);
    const distance=age<0?(old-worldDistance(impactSeconds+age))/groundScale:0;
    const wide=glow*(.94+.16*Math.min(1,distance));
    const start=wide*(.52+.48*smoothstep(0,.14,distance));
    const taper=1-.43*exit*(1-smoothstep(.018,.24,d));
    const width=lerp(start,.083+.025*exit-.032*smoothstep(.16,1.28,delay),settle)*(1-.42*pinch*inlet)*taper;
    const edge=smoothstep(.12,.26,depth)*(1-smoothstep(1.88,2.70,delay));
    const fade=1-smoothstep(.19,.85,t);
    const energy=lerp(.87+.22*exit,.33+.67*fade,inlet)*(1-.33*pinch*inlet);
    path.push({tip,normal,d,width:Math.min(.115*depth,width),energy:edge*hush*energy});
    delay+=age>transit-.05 ? .0045 : .012;
  }
  return path;
}

// 冷色激波围绕实际箭尖。在壳内由洞壁遮挡，前后两端都保留深度测试。
export function boreSparks(sec:number):GlowItem[]{
  const t=sec-contact;
  const gain=smoothstep(.03,.101,t)*(1-smoothstep(.769,.92,t));
  if(gain<=0)return [];
  const {tip,dir}=piercePose(sec);
  const right=dir.clone().cross(new T.Vector3(0,1,0)).normalize();
  const up=right.clone().cross(dir);
  const a=tip.toArray();
  const items:GlowItem[]=[
    {a,w:.195,color:[.05,.47,1.18],alpha:.32*gain},
    {a,w:.081,color:[.115,1.08,1.97],alpha:1.13*gain},
    {a,w:.031,color:[1.52,1.71,1.92],alpha:3.6*gain,hot:.69},
  ];
  const bloom=smoothstep(transit,transit+.067,t);
  if(bloom>0)for(let i=0;i<4;i++){
    const angle=sec*2.55+i*Math.PI/2;
    const side=right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle));
    const wing=tip.clone().addScaledVector(dir,-.238*bloom).addScaledVector(side,.119*bloom);
    const root=tip.clone().addScaledVector(dir,-.156*bloom);
    items.push({a,b:wing.toArray(),w:.016,color:[.72,1.14,1.78],alpha:gain*bloom*2.3},
      {a:root.toArray(),b:wing.toArray(),w:.008,color:[.11,.84,1.81],alpha:gain*bloom*.92});
  }
  return items;
}
