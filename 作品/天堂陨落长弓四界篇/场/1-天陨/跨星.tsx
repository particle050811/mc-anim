// 血月最后一支前锋从镜头右下掠过，尾光的远端分出一缕金尘，接入主世界星图。
// 只挂在主世界局部原点内。sec=0 对应血月原时间 6 秒，沿原来的运动继续走一帧。
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { strikeLens } from './天体.ts';
import { StarShower, lastGleam } from './散星.tsx';
import { pillarLens } from './星图机位.ts';
import { scanLight } from './主界星图.tsx';

const handover=6;
type Lens=ReturnType<typeof pillarLens>;
function basis({eye,target,roll}:Lens){
  const from=new T.Vector3(...eye);
  return new T.Matrix4().lookAt(from,new T.Vector3(...target),new T.Vector3(0,1,0))
    .multiply(new T.Matrix4().makeRotationZ(roll)).setPosition(from);
}

// 两支镜头用不同的焦距和世界单位。保留旧相机里的横纵投影和角宽，深度换到星图的裁剪范围。
export function showerFrame(sec:number){
  const former=strikeLens(handover+sec),current=pillarLens(sec);
  const depth=16;
  const transverse=depth*Math.tan(rad(current.fov)*.5)/Math.tan(rad(former.fov)*.5);
  const scale=new T.Vector3(transverse,transverse,depth);
  const matrix=basis(current).scale(scale).multiply(basis(former).invert());
  return {matrix,relay:{eye:new T.Vector3(...former.eye),scale}};
}

// 从原来尾迹的远侧取样，放在对应视线上不同的深度。相机一动，金尘与远处的星群分出视差。
const initial=basis(pillarLens(0)),inverse=initial.clone().invert();
const passage=showerFrame(0).matrix;
function seed(u:number,depth:number){
  const p=lastGleam(handover,u).applyMatrix4(passage).applyMatrix4(inverse);
  return p.multiplyScalar(-depth/p.z).applyMatrix4(initial);
}
const root=seed(.785,1320),bend=seed(.541,1385);
const lead=(sec:number)=>new T.Vector3(...scanLight(Math.max(0,sec)));
const meet=.18;
// 粒子轨迹在相遇时位置和一阶速度都等于原星图的主光点，交替亮度的几帧不会产生第二个光心。
export function thread(sec:number){
  const u=clamp01(sec/meet),v=1-u;
  return root.clone().multiplyScalar(v*v*v).addScaledVector(bend,3*u*v*v)
    .addScaledVector(lead(sec),u*u*(3-2*u));
}
export const starMix=(sec:number)=>smoothstep(meet,.289,sec);
export const skyMix=(sec:number)=>smoothstep(0,.145,sec);
export const groupMix=(sec:number)=>smoothstep(.014,.193,sec);

const amber:Rgb=[1.72,.77,.095];
const colors:Rgb[]=[[1.4,.56,.18],[1.51,.88,.35],[.15,.78,1.23],[.76,.38,1.39],[1.33,.84,.48]];
function dust(){
  const random=mulberry32(621763);
  const right=new T.Vector3().setFromMatrixColumn(initial,0);
  const up=new T.Vector3().setFromMatrixColumn(initial,1);
  return Array.from({length:134},(_,i)=>{
    const u=.126+.795*Math.pow(random(),.73);
    const at=seed(u,1020+615*random());
    const tint=colors[i%colors.length]!;
    const drift=right.clone().multiplyScalar(44+211*random()).addScaledVector(up,-151+205*random());
    const wait=.006+.033*random();
    return {at,drift,tint,wait,stop:.148+.165*random(),size:.86+2.12*random(),intensity:.42+.86*random()};
  });
}
const grains=dust();
export function sparks(sec:number,primary=true){
  const items:GlowItem[]=[];
  for(const q of grains){
    const life=sec-q.wait;
    if(life<=0||sec>=q.stop)continue;
    const light=smoothstep(0,.038,life)*(1-smoothstep(.066,q.stop,sec));
    const a=q.at.clone().addScaledVector(q.drift,life);
    const b=a.clone().addScaledVector(q.drift,-.013*(1-smoothstep(.03,.19,sec)));
    items.push({a:a.toArray(),b:b.toArray(),w:q.size,color:q.tint,alpha:light*q.intensity});
  }
  if(!primary||sec<=0||sec>=.313)return items;
  const eye=new T.Vector3(...pillarLens(sec).eye);
  const tip=thread(sec),a:V3=tip.toArray();
  const size=eye.distanceTo(tip)*(.00155+.00188*1.62);
  const gain=smoothstep(0,.093,sec)*(1-starMix(sec));
  if(gain>0){
    items.push({a,color:amber,alpha:gain*1.21,w:size*2.8},
      {a,color:amber,alpha:gain*.26,w:size*7.1},
      {a,color:[1.7,1.62,1.58],w:size,alpha:gain*3.48,hot:.22});
  }
  const tail=smoothstep(.003,.064,sec)*(1-smoothstep(.146,.258,sec));
  if(tail<=0)return items;
  const random=mulberry32(9164);
  const span=Math.min(.085,sec);
  for(let i=0;i<16;i++){
    const u=i/16;
    const h=sec-span*u;
    const p=thread(h),q=thread(h-span/16);
    const ds=p.distanceTo(q);
    if(ds<.45)continue;
    items.push({a:p.toArray(),b:q.toArray(),color:[1.3,.68,.16],
      w:lerp(.32,2.03,1-u),alpha:tail*(1-u)*Math.min(.79,ds*.085)});
  }
  for(let i=0;i<55;i++){
    const u=random(),h=sec-span*u;
    const p=thread(h),r=(1+17*u)*random();
    p.addScaledVector(new T.Vector3(random()-.5,random()-.5,random()-.5),r);
    items.push({a:p.toArray(),color:amber,w:.69+1.71*random(),alpha:tail*(1-u)*1.46});
  }
  return items;
}

/** 前锋在前四帧完全出画。极少数远星持续到 0.214 秒，保留至它们原有的生命期结束。 */
export function CrossingStars({sec,primary=true}:{sec:number;primary?:boolean}){
  if(sec<-.00001||sec>=1/3)return null;
  const {matrix,relay}=showerFrame(sec);
  return <>
    {sec<.225&&<group matrix={matrix} matrixAutoUpdate={false}>
      <StarShower sec={handover+sec} relay={relay}/>
    </group>}
    {sec>0&&<GlowQuads items={sparks(sec,primary)} nearFade={[.8,2.6]} renderOrder={13}/>}
  </>;
}
