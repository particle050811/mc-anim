// 用户 12-13 指定主箭贯穿月体。入射前取原轨道，速度和切线连续接入月壳的贯通孔。
// 月心坐标下 1.64 单位为 3474 千米。光头只在穿出背壳后受侧向推力，沿途余光留在经过的位置。
import * as T from 'three';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { contact, escapeAge, forward, groundScale, impactSeconds, impactSpeed, lightScale, storyClock,
  physicalOrbit, target, worldDistance } from './轨道.ts';
import { novaLens } from './月爆机位.ts';

const glow=lightScale(contact+escapeAge)/groundScale;
const entrySpeed=impactSpeed/groundScale;
const thrust=7.301;
const transit=.337;
const coastSpeed=entrySpeed+2*thrust*transit;
const wakeTurn=new T.Vector3(17,7,-3.2);
const steer=.020;
const distanceAtExit=transit*(entrySpeed+thrust*transit);
const rim=target.clone().addScaledVector(forward,distanceAtExit);

export function piercePose(sec:number){
  const t=sec-contact;
  if(t<0)return physicalOrbit(impactSeconds+t);
  if(t<=transit)return {tip:target.clone().addScaledVector(forward,t*(entrySpeed+thrust*t)),dir:forward.clone()};
  const u=t-transit;
  const gain=-Math.expm1(-u/steer);
  return {
    tip:rim.clone().addScaledVector(forward,u*coastSpeed).addScaledVector(wakeTurn,u-steer*gain),
    dir:forward.clone().multiplyScalar(coastSpeed).addScaledVector(wakeTurn,gain).normalize(),
  };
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

// 按发光时间回采。月背的小半径转弯加密，主光芯和两侧淡光共用同一条连续的三维带。
export function boreTrail(sec:number){
  const lens=novaLens(sec),eye=new T.Vector3(...lens.eye);
  const aim=new T.Vector3(...lens.target).sub(eye).normalize();
  const path:Section[]=[];
  const t=sec-contact;
  const settle=smoothstep(0,.23,t);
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
    const width=lerp(start,.083+.025*exit-.032*smoothstep(.16,1.28,delay),settle);
    const edge=smoothstep(.12,.26,depth)*(1-smoothstep(1.88,2.70,delay));
    const fade=1-smoothstep(.19,.85,t);
    const energy=lerp(.87+.22*exit,.33+.67*fade,inlet);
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
    {a,w:.228,color:[.05,.47,1.18],alpha:.45*gain},
    {a,w:.109,color:[.115,1.08,1.97],alpha:1.48*gain},
    {a,w:.041,color:[1.52,1.71,1.92],alpha:4.25*gain,hot:.69},
  ];
  const bloom=smoothstep(transit,transit+.067,t);
  if(bloom>0)for(let i=0;i<4;i++){
    const angle=sec*2.55+i*Math.PI/2;
    const side=right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle));
    const wing=tip.clone().addScaledVector(dir,-.19*bloom).addScaledVector(side,.071*bloom);
    const root=tip.clone().addScaledVector(dir,-.122*bloom);
    items.push({a,b:wing.toArray(),w:.013,color:[.61,1.14,1.86],alpha:gain*bloom*1.7},
      {a:root.toArray(),b:wing.toArray(),w:.008,color:[.11,.84,1.81],alpha:gain*bloom*.83});
  }
  return items;
}
