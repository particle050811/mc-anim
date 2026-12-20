import {alignGround} from './星图出画.ts';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { CrownArrow, crownLength } from './星冠箭.tsx';
import { leadAt, longWake } from './主光长尾.ts';
import { scars, type Scar } from './地壳.ts';
import { shots, cloudArrowHeight, islandArrowHeight, type Realm } from './地形.ts';

const ice:Rgb=[.082,.91,1.9],silver:Rgb=[1.86,2.14,2.45],gold:Rgb=[1.48,.67,.13];
const axis=new T.Vector3(0,1,0);
const cloudBearing=-.28;

// 每个破口只分配一束。远处分流错开，让先抬起的地层后面露出下一道斜光。
// 前方最后一段逐渐切直，尾流沿之前走过的轨道画，拐弯时不穿过箭尖。
function trace(scar:Scar,index:number,sec:number){
  if(scar===scars('earth')[0])sec=alignGround(sec);
  // 三界主箭采用同一条高速摄影时间线。不同破口的远光另按其入画时刻抽取传播残影。
  // 天境追随主箭同一套高速摄影时钟。早在俯瞰时便能看见后面四个真实破口的来光。
  if(index>0&&scars('sky')[index]===scar){
    const h=cloudArrowHeight(1.4+sec-scar.at)*(.52-.041*index);
    return new T.Vector3(scar.x+.18*h,scar.y+h,scar.z+(.26*Math.sin(index*2.4)-.067)*h);
  }
  const distance=index===0 ? (scar===scars('sky')[0]?cloudArrowHeight:islandArrowHeight)(1.4+sec-scar.at) : (scar.at-sec)*(2140+91*index);
  const angle=scar===scars('sky')[0]?cloudBearing:index*2.398+.84;
  if(index===0){
    const [x,y,z]=leadAt(distance,angle);
    return new T.Vector3(scar.x+x,scar.y+y,scar.z+z);
  }
  const bend=.49*distance*smoothstep(7,640,distance);
  return new T.Vector3(scar.x+bend*Math.cos(angle),scar.y+distance,scar.z+bend*Math.sin(angle));
}

// 以 720 行的画幅为准，按 4:16 的原图面宽估算。小于 1 像素只留光片，至 4 像素恢复全长。
// 不读输出倍率，预览、视频和望远的切换时刻相同，光片与实体始终以同一尖端定位。
export function crownDetail(distance:number,fov:number){
  const width=crownLength*.25*360/(Math.max(.001,distance)*Math.tan(rad(fov)*.5));
  return smoothstep(1,4,width);
}

function Shaft({site,index,sec,eye,fov}:{site:Scar;index:number;sec:number;eye:V3;fov:number}){
  const t=sec-site.at;
  const tip=trace(site,index,sec);
  const prev=trace(site,index,sec-.0001);
  const aim=new T.Quaternion().setFromUnitVectors(axis,prev.sub(tip).normalize());
  const d=tip.distanceTo(new T.Vector3(...eye));
  const small=smoothstep(23,110,d);
  const halo=Math.hypot(index?.105:.159,d*.00188);
  const falling=site===scars('sky')[0];
  const fade=(scars('sky')[index]===site?1:smoothstep(-.31,-.21,t))*(1-smoothstep(.021,.104,t));
  const length=crownLength*crownDetail(d,fov)*fade;
  const ray:GlowItem[]=[];
  const first=tip.clone().addScaledVector(axis.clone().applyQuaternion(aim),length*.88*(1-small));
  let a=first.toArray();
  const trail=(u:number)=>trace(site,index,sec-u*(index?(scars('sky')[index]===site?1.91:.144):falling?.38:.19)-.012*(1-small)).toArray();
  for(let j=0;j<14;j++){
    const u=(j+1)/14;
    const b=trail(u);
    const strength=fade*(1-u*u);
    ray.push({a,b,w:halo*(1.2-u*.64),color:ice,alpha:strength*2.65,hot:.48},
      {a,b,w:halo*(4-u*2),color:index%3===1?gold:ice,alpha:strength*.45},
      {a,b,w:halo*(.48-.25*u),color:silver,alpha:strength*3.31,hot:.79});
    a=b;
  }
  if(falling)longWake(ray,{eye,height:tip.y,ground:site.y,bearing:cloudBearing,
    start:trail(.52)[1],full:trail(.87)[1],width:halo,fade});
  ray.push({a:tip.toArray(),w:halo*2.42,color:silver,alpha:fade*(1.65+1.1*small),hot:.9},
    {a:tip.toArray(),w:halo*8.3,color:ice,alpha:fade*.42});
  return <>
    {length>0&&<group position={tip} quaternion={aim}>
      <CrownArrow spin={sec*7.48+index} length={length} main={index===0} sec={sec}/>
    </group>}
    <GlowQuads items={ray} nearFade={[.3,1.4]}/>
  </>;
}

export function Curtain({realm,sec}:{realm:Realm;sec:number}){
  const {eye,fov}=shots(realm,sec);
  return <>{scars(realm).map((site,index)=>{
    // 主世界外圈的星图射线已命中。主箭另由林地、穹顶、下界接力，末地主箭从环带一路跟拍至地面。
    if(realm==='earth'||(index===0&&(realm==='end'||realm==='nether')))return null;
    const age=sec-site.at;
    if((age<-.31&&realm!=='sky')||age>.106)return null;
    return <Shaft key={index} site={site} index={index} sec={sec} eye={eye} fov={fov}/>;
  })}</>;
}
