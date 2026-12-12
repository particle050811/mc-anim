import * as T from 'three';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { lerp, mod, mulberry32, smoothstep, smootherstep } from '@engine/core/数学.ts';
import { HeavenBow } from '../../场/1-天陨/长弓.tsx';
import { Lens } from '../../场/1-天陨/星幕.tsx';
import { detach, guiHeight, guiScale, guiWidth, parts, partSprite, slot, type Part } from './装配.ts';

// 第一帧保持 GUI 的投影比例。随后沿深度拆层，最后五个波次依次把两端送回中心。
const distance=9;
const fov=36;
const viewHeight=distance*2*Math.tan(fov*Math.PI/360);
const grid=guiScale*viewHeight/720;
const hues:Rgb[]=[[1,.3,.61],[1,.58,.24],[.65,.28,1],[.16,.96,.88],[.07,.57,1]];
const showBowX=(t:number)=>-1.99*smootherstep(5.34,5.93,t)*(1-smoothstep(7.39,8,t));
const glint=(t:number,at:number,width:number)=>Math.exp(-(((t-at)/width)**2));
const movingPart=(part:Part,t:number)=>{
  const {x,y,id}=part;
  const item=slot(part);
  const side=Math.sign(4-y);
  const strand=id==='S',core=id==='C';
  const spread=smootherstep(detach,3.75,t);
  const rotation=smootherstep(3.28,5.36,t);
  const delay=(4-Math.abs(y-4))*.091+(strand?.07:0);
  const merge=smootherstep(4.02+delay,5.03+delay*.65,t);
  const a=(1-merge)*Math.PI*.71;
  const radius=strand?.95:1.34;
  const cx=(item.x-guiWidth/2)*grid;
  const cy=(guiHeight/2-item.y)*grid;
  const pace=(strand?-1:1)*(side||1);
  const angle=pace*rotation*Math.PI*1.25;
  const drift=core?0:Math.sin(a)*rotation*1.17;
  const localX=(x-2)*.62;
  const localY=(4-y)*.446;
  const depth=core?.78:(strand?-1:1)*(.61+.19*Math.abs(y-4));
  const px=lerp(cx,core?0:localX,spread);
  const py=lerp(cy,localY,spread);
  const pz=spread*depth;
  const pathX=Math.cos(angle)*px+Math.sin(angle)*pz;
  const pathZ=Math.cos(angle)*pz-Math.sin(angle)*px;
  const location:T.Vector3Tuple=core?[px,py,pz*(1-rotation)]:[
    (1-merge)*pathX+drift*radius*Math.cos(angle+y*.75),
    (1-merge)*py+drift*side*.61,
    (1-merge)*pathZ+drift*Math.sin(angle+y*.75),
  ];
  const twist=spread*(1-merge)*Math.sin(3.1*t+x*.8+y);
  const size=core?lerp(16*grid,1.01,spread)*(1+.38*rotation)*(1-smoothstep(5.22,5.55,t)):
    lerp(16*grid,strand?.63:.94,spread)*(1-.62*merge)*(1-smoothstep(.93,1,merge));
  return { location, size, twist, angle, flip:item.flip, zRot:-item.angle*item.flip,
    color:core?[1,.83,.43] as Rgb:strand?[.46,1,.86] as Rgb:hues[Number(id)] };
};

function traces(t:number) {
  const list:GlowItem[]=[];
  const power=smoothstep(2.94,3.78,t)*(1-smoothstep(5.24,5.78,t));
  const burst=glint(t,5.42,.146);
  for(const p of parts) {
    const item=movingPart(p,t);
    if(item.size<.04)continue;
    list.push({a:item.location,color:item.color,w:item.size*.69,alpha:.22*power});
    if(p.id==='C')continue;
    let last=item.location;
    for(let k=1;k<14;k++){
      const prev=movingPart(p,t-k/80).location;
      const weight=1-k/14;
      list.push({a:prev,b:last,color:item.color,w:.018+weight*.034,alpha:.45*weight*power});
      last=prev;
    }
  }
  const rand=mulberry32(44832);
  const spray=smoothstep(5.27,6.73,t);
  const emerge=smoothstep(5.26,5.61,t);
  for(let i=0;i<720;i++){
    const a=rand()*Math.PI*2;
    const altitude=rand()*2-1;
    const phase=mod(rand()+t*.4,1);
    const c:Rgb=i%4===0?[1,.77,.31]:i%3===0?[.73,.34,1]:[.25,.88,1];
    const speed=1.57+rand()*7.63;
    const r=emerge>0?spray*speed:phase*5.85;
    const f=Math.sqrt(1-altitude*altitude);
    const spin=emerge>0?a:a+.65*t;
    const v:T.Vector3Tuple=[Math.cos(spin)*f*r,Math.sin(spin)*f*r,r*altitude*.59];
    const length=1+rand()*.11*(1-spray);
    const alpha=emerge>0?(1-spray)*Math.min(1,emerge*4):.39*power*Math.sin(phase*Math.PI)*(1-smoothstep(5.07,5.26,t));
    list.push({a:v,b:[v[0]*length,v[1]*length,v[2]*length],w:.005+.016*rand(),alpha:alpha*2.6,color:c});
  }
  for(let i=0;i<3;i++){
    const ripple=smoothstep(5.29+i*.06,6.12+i*.2,t);
    if(ripple>0&&ripple<1)list.push({a:[0,0,-.41],shape:'ring',w:6*ripple,alpha:1.16*(1-ripple)**2,color:hues[4-i]});
  }
  list.push({a:[showBowX(t),0,.02],w:1.18+burst*2.07,color:[.43,.77,1],alpha:burst*2.65+.11*emerge});
  list.push({a:[-4.2,0,.09],b:[4.2,0,.09],w:.061,color:[.57,.83,1],alpha:burst*2.32});
  return list;
}

export function Assembly({sec}:{sec:number}) {
  const orbit=smoothstep(detach,4.29,sec)*(1-smoothstep(4.27,5.63,sec));
  const lineUp=smoothstep(7.39,8,sec);
  const rise=smoothstep(5.31,5.93,sec);
  const burst=glint(sec,5.42,.146);
  const frameHeight=rise*viewHeight*lerp(.61,.72,lineUp)*16/15;
  const scale=frameHeight/(1+frameHeight/(32*distance));
  const yaw=orbit*.72;
  const reach=distance*(1+.195*orbit);
  return <>
    <Lens eye={[Math.sin(yaw)*reach,orbit*1.31,Math.cos(yaw)*reach]} target={[0,0,0]} fov={fov} roll={-.16*orbit}/>
    <color attach="background" args={['#03010a']}/>
    <hemisphereLight args={['#e6efff','#9891ce',1.4]}/>
    <directionalLight position={[1.4,2,4]} color="#fff3e5" intensity={1.68}/>
    <pointLight position={[0,.1,.15]} color="#75ebff" intensity={1.25*orbit+burst*8} distance={5}/>
    {sec<5.56&&parts.map((p,i)=>{
      const {location,twist,angle,zRot,flip,size}=movingPart(p,sec);
      if(size<.005)return null;
      return <group key={i} position={location} rotation={[twist*.37,twist*.86,zRot+angle*.63,'YXZ']} scale={[size,size*flip,size*1.65]}>
        <ItemSprite layers={[{tex:partSprite(p.id,sec)}]} emissive={.52} />
      </group>;
    })}
    {rise>0&&<group position={[showBowX(sec),scale*.03125,0]} scale={scale}
      rotation={[.19*(1-rise),1.58*(1-rise)+.21*Math.sin(4*sec)*(1-lineUp),-.21*(1-lineUp)]}>
      <HeavenBow sec={sec} charge={.54*burst} />
    </group>}
    <GlowQuads items={traces(sec)}/>
  </>;
}
