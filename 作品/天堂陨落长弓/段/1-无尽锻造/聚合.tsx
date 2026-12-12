import * as T from 'three';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { lerp, mod, mulberry32, smoothstep, smootherstep } from '@engine/core/数学.ts';
import { Kindling } from '../../场/1-天陨/成弓.tsx';
import { Lens } from '../../场/1-天陨/星幕.tsx';
import { detach, guiHeight, guiScale, guiWidth, parts, partSprite, slot, type Part } from './装配.ts';

// 第一帧保持 GUI 的投影比例。随后沿深度拆层，最后五个波次依次把两端送回中心。
const distance=9;
const fov=36;
const viewHeight=distance*2*Math.tan(fov*Math.PI/360);
const grid=guiScale*viewHeight/720;
const hues:Rgb[]=[[1,.3,.61],[1,.58,.24],[.65,.28,1],[.16,.96,.88],[.07,.57,1]];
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
    lerp(item.size*grid,strand?.67:.98,spread)*(1-.62*merge)*(1-smoothstep(.93,1,merge));
  return { location, size, twist, angle, flip:item.flip, zRot:-item.angle*item.flip,
    color:core?[1,.83,.43] as Rgb:strand?[.46,1,.86] as Rgb:hues[Number(id)] };
};

function traces(t:number) {
  const list:GlowItem[]=[];
  const power=smoothstep(2.94,3.78,t)*(1-smoothstep(5.24,5.78,t));
  const gather=smoothstep(3.83,4.66,t)*(1-smoothstep(4.81,5.25,t));
  for(const p of parts){
    const item=movingPart(p,t);
    if(item.size<.015)continue;
    const core=p.id==='C';
    list.push({a:item.location,color:item.color,w:item.size*(core?1.1:.69),alpha:power*(core?.29:.18)*(1-smoothstep(5.1,5.25,t))});
    if(core)continue;
    // 弦材与弓臂走相反的轨道。光丝描出同一件物品早先的位置，尾部逐段收细。
    let last=item.location;
    for(let k=1;k<=24;k++){
      const prev=movingPart(p,t-k/(91-17*gather)).location;
      const weight=1-k/25;
      list.push({a:prev,b:last,color:item.color,w:.005+weight*.088,alpha:(.13+.28*gather)*weight*power},
        {a:prev,b:last,color:item.color,w:.003+weight*.014,alpha:(1.12+1.15*gather)*weight*power,hot:.4});
      last=prev;
    }
  }
  // 对应的上下弓臂在深度方向转开时，银线仍首尾相接。合拢前弦先拉直，反过来带走弓臂。
  const filaments=smoothstep(2.93,3.34,t)*(1-smoothstep(4.67,5.18,t));
  for(const strand of [true,false]){
    const chain=parts.filter(p=>(p.id==='S')===strand).sort((a,b)=>
      (10*a.y+(a.y===0?-a.x:a.x))-(10*b.y+(b.y===0?-b.x:b.x)));
    const knots=chain.map(p=>new T.Vector3(...movingPart(p,t).location));
    const spline=new T.CatmullRomCurve3(knots,false,'centripetal');
    const pts=spline.getPoints(142);
    for(let k=1;k<pts.length;k++){
      const u=k/142;
      const light=Math.exp(-(((u-mod((t-2.93)*.93,1.19))/.074)**2));
      const intensity=filaments*(.12+.48*gather+light);
      const color:Rgb=strand?[.49,1.16,.99]:u<.5?[.59,.74,1]:[.94,.38,.97];
      const a=pts[k-1].toArray(),b=pts[k].toArray();
      list.push({a,b,w:.011,color,alpha:.81*intensity,hot:.54},{a,b,w:.09,color,alpha:.129*intensity});
    }
  }
  const rand=mulberry32(44832);
  const change=smoothstep(3.18,5.1,t);
  for(let i=0;i<976;i++){
    const a=rand()*Math.PI*2;
    const altitude=rand()*2-1;
    const phase=mod(rand()+t*(.145+.31*rand()),1);
    const c:Rgb=i%4===0?[1,.77,.31]:i%3===0?[.73,.34,1]:[.25,.88,1];
    const r=.67+phase*6.91;
    const f=Math.sqrt(1-altitude*altitude);
    const spin=a+.39*t+change*1.13*f;
    const v:T.Vector3Tuple=[Math.cos(spin)*f*r,Math.sin(spin)*f*r,r*altitude*.7];
    const length=1+rand()*(.014+.042*change);
    const alpha=power*Math.sin(phase*Math.PI)*(1-smoothstep(4.88,5.25,t));
    list.push({a:v,b:[v[0]*length,v[1]*length,v[2]*length],w:.003+.019*rand()**2,alpha:alpha*.95,color:c});
  }
  return list;
}

export function Assembly({sec}:{sec:number}) {
  const orbit=smoothstep(detach,4.13,sec)*(1-smoothstep(4.27,5.245,sec));
  const yaw=orbit*.8;
  const reach=distance*(1+.11*orbit-.22*smoothstep(4.08,4.78,sec)*(1-smoothstep(4.78,5.24,sec)));
  return <>
    <Lens eye={[Math.sin(yaw)*reach,orbit*1.31,Math.cos(yaw)*reach]} target={[0,0,0]} fov={fov} roll={-.21*orbit}/>
    <color attach="background" args={['#03010a']}/>
    <hemisphereLight args={['#e6efff','#9891ce',1.4]}/>
    <directionalLight position={[1.4,2,4]} color="#fff3e5" intensity={1.68}/>
    <pointLight position={[0,.1,.15]} color="#75ebff" intensity={1.25*orbit} distance={5}/>
    {parts.map((p,i)=>{
      if(p.id==='C'&&sec>=5.21)return null;
      const {location,twist,angle,zRot,flip,size}=movingPart(p,sec);
      if(size<.005)return null;
      const factor=p.id==='C'?1-smoothstep(5.08,5.21,sec):1;
      return <group key={i} position={location} rotation={[twist*.37*factor+(1-factor)*.12,twist*.86*factor,zRot+angle*.63*factor,'YXZ']} scale={[size,size*flip,size*1.65]}>
        <ItemSprite layers={[{tex:partSprite(p.id,sec)}]} emissive={.52+1.27*(1-factor)} />
      </group>;
    })}
    {sec>=4.85&&<Kindling time={sec} showCore={sec>=5.21}/>}
    <GlowQuads items={traces(sec)}/>
  </>;
}
