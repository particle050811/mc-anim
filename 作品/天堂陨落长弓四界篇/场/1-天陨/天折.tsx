// 穿出后的短回望，过场结束直接切天境实地。月壳按全片时钟继续漂移。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { lerp, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { Stage, Lens, space } from './星幕.tsx';
import { CelestialField } from './天空星图.tsx';
import { reverseShot } from './回望机位.ts';
import { RemnantField } from './余辉.tsx';
import { catalystAt } from './无尽动图.ts';
import { CrownArrow, crownLength, heavenArrowGeometry, heavenArrowMaterial, heavenLength } from './星冠箭.tsx';
import { branches, branchPoint, leadClearance, trailStyle } from './天折分流.ts';
import { arcDirection, arcPoint, away, distanceAt, turnClock, turnDuration } from './天折轨迹.ts';

const axis=new T.Vector3(0,1,0);
const gold:Rgb=[2.1,.84,.14], ice:Rgb=[.085,1.19,2.71], pearl:Rgb=[2.59,2.95,3.26];

// 副箭沿用无尽催化剂的八道星芒。这里只取实体周围的光色，主副箭表面都不改。
function rayColors():Rgb[]{
  const frame=catalystAt(0);
  return [[8,0],[13,2],[15,8],[13,13],[7,15],[2,13],[0,7],[2,2]].map(([x,y])=>{
    const i=(x+y*frame.w)*4;
    const channel=(c:number)=>.034+2.04*(frame.px[i+c]/255)**2.55;
    return [channel(0),channel(1),channel(2)];
  });
}

const skyPlane=/* glsl */ `
varying vec3 ray;
varying vec2 aperture;
void main(){
  aperture=position.xy;
  vec2 xy=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
  ray=vec3(xy,-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
}`;

// 让地平弧先从暗处划出，倾转之后才显出云海下方的蓝影。日向接天堂段的原天光。
const limb=space+/* glsl */ `
varying vec3 ray;
uniform float passage;
void main(){
  vec3 d=normalize(ray);
  float approach=smoothstep(.36,1.49,passage);
  float air=smoothstep(1.32,1.79,passage);
  float reveal=smoothstep(.38,1.5,passage);
  vec3 sun=normalize(vec3(.44,.31,-.85));
  float facing=max(0.,dot(d,sun));
  float side=dot(d,normalize(vec3(.85,0.,.44)));
  float h=d.y+.56-.58*approach+.105*side*side*(1.-air);
  float edge=.011+.10*approach;
  float water=1.-smoothstep(-edge,edge,h);
  float ring=exp(-abs(h)*mix(52.,6.,approach));
  float halo=pow(facing,16.);
  float airlight=exp(-max(0.,h)*mix(15.,2.7,approach));
  float glow=ring*(.32+1.6*halo);
  vec2 q=d.xz/(.14+abs(h));
  float mist=dust(q*2.83+.03*passage);
  float current=field(q*9.82+.26*passage+mist);
  vec3 dark=mix(vec3(.002,.007,.024),vec3(.016,.063,.174),approach);
  vec3 sea=dark+vec3(.13,.104,.084)*smoothstep(.2,.8,mist)*(.37+.63*approach);
  sea+=vec3(.33,.125,.018)*smoothstep(.41,.82,mist+.23*current)*approach;
  vec3 blue=mix(vec3(.55,.74,.94),vec3(.053,.52,.81),sqrt(smoothstep(-.08,.8,d.y)));
  blue=mix(blue,vec3(.017,.18,.49),smoothstep(.03,.88,-d.y));
  vec3 c=mix(vec3(.015,.052,.13)*airlight,sea,water);
  c+=vec3(1.12,.458,.084)*glow+vec3(.11,.39,.94)*exp(-abs(h-.035)*33.)*.36;
  c+=halo*vec3(.75,.42,.15)*airlight;
  c=mix(c,blue+vec3(.32,.177,.057)*halo,air);
  float opacity=max(air,clamp(water+.93*ring+.72*airlight*approach,0.,1.)*reveal);
  gl_FragColor=vec4(c,opacity);
}`;

// 云层保留真实的体积密度，近侧积云挡住暖色天光，开口由主箭前锋在云顶的真实投影推进。
// 只衰减没有写深度的远景和云。前景箭身、月壳、辉光均不经过这层透射。
function Horizon({time}:{time:number}) {
  return <>
    <CelestialField sec={time} gain={.35} returning/>
    <mesh frustumCulled={false} renderOrder={-98}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial vertexShader={skyPlane} fragmentShader={limb} uniforms={{passage:{value:time}}}
        depthTest={false} depthWrite={false} blending={T.CustomBlending}
        blendSrc={T.SrcAlphaFactor} blendDst={T.OneMinusSrcAlphaFactor}
        blendSrcAlpha={T.ZeroFactor} blendDstAlpha={T.OneFactor}/>
    </mesh>
  </>;
}

// 主光的芯从尾羽而非箭尖伸出。交错的流火按先前实际走过的弧长铺开。
function Lead({time,eye}:{time:number;eye:T.Vector3}) {
  const s=distanceAt(time), tip=arcPoint(s), travel=arcDirection(s);
  const backward=travel.clone().negate();
  const rotation=new T.Quaternion().setFromUnitVectors(axis,backward);
  const d=eye.distanceTo(tip);
  const spin=(time-turnDuration)*7.48;
  const rays:GlowItem[]=[];
  const flare=1-smoothstep(.026,.21,time);
  const near=1-smoothstep(19,56,d);
  const dive=smoothstep(.75,1.045,time);
  const size=(.047+.00226*d)*(1-.16*dive);
  const reach=Math.min(s+19,36+176*smoothstep(.15,.84,time)+73*smoothstep(1.04,1.43,time));
  const bend=smoothstep(.43,.78,time)*(1-smoothstep(1.03,1.37,time));
  const rim=(p:T.Vector3,w:number,color:Rgb,alpha:number,hot=0)=>rays.push({a:p.toArray(),w,color,alpha,hot});
  let p=tip.clone().addScaledVector(backward,crownLength*.925);
  for(let j=1;j<=82;j++){
    const f=j/82;
    const length=lerp(crownLength*.96,reach,f*(.73+.27*f));
    const q=arcPoint(s-length);
    const w=size*(1.7-.8*f), light=(1-f*f)*(1-.42*f);
    const a=p.toArray(),b=q.toArray();
    rays.push({a,b,w:w*1.32,color:ice,alpha:light*(1.38-.49*dive),hot:.36-.23*dive},
      {a,b,w:w*.51,color:pearl,alpha:light*(2.14-1.48*dive),hot:.42-.27*dive},
      {a,b,w:w*4.25,color:ice,alpha:light*(.145+.097*bend)*(1-.45*dive)});
    p=q;
  }
  for(const sign of [-1,1]){
    const strand=(f:number)=>{
      const lag=lerp(crownLength*.87,reach*.85,f);
      const tangent=arcDirection(s-lag), side=new T.Vector3().crossVectors(away,tangent).normalize();
      const a=spin*.76-lag*.19;
      const width=sign*(.212+f*(.51+1.29*bend))*(.8+.2*Math.cos(lag*.31));
      return arcPoint(s-lag).addScaledVector(side,width*Math.cos(a))
        .addScaledVector(away,width*Math.sin(a)).toArray();
    };
    let a=strand(0);
    for(let j=1;j<=54;j++){
      const b=strand(j/54);
      rays.push({a,b,w:size*.63,color:sign<0?ice:gold,alpha:(1.36-.36*dive)*(1-j/54)});
      a=b;
    }
  }
  // 近看时两侧的着色只贴着羽缘和尖端亮格，保留原箭身的白色与像素缺口。
  if(dive>0&&near>0){
    const width=crownLength/16;
    const angle=spin+Math.PI*.25;
    const radial=new T.Vector3(Math.cos(angle),0,-Math.sin(angle)).applyQuaternion(rotation);
    for(const sign of [-1,1]){
      const col=sign<0?gold:ice;
      const root=tip.clone().addScaledVector(backward,width*1.55).addScaledVector(radial,sign*width*.83);
      const shaft=tip.clone().addScaledVector(backward,width*2.87).addScaledVector(radial,sign*width*.43);
      const feather=tip.clone().addScaledVector(backward,crownLength*.84).addScaledVector(radial,sign*width*1.75);
      const smoke=tip.clone().addScaledVector(backward,crownLength*1.39).addScaledVector(radial,sign*width*2.54);
      rays.push({a:root.toArray(),b:shaft.toArray(),w:.048,color:col,alpha:dive*near*1.27},
        {a:feather.toArray(),b:smoke.toArray(),w:.061,color:col,alpha:dive*near*.98});
    }
  }
  rim(tip,size*(2.65+flare),pearl,(.96+1.7*(1-near))*(1-.18*dive),.6);
  rim(tip,size*(10.2-3.4*dive),ice,(.241+.33*(1-near))*(1-.31*dive));
  rim(tip.clone().addScaledVector(backward,crownLength*.94),size*(3.9-.7*dive),ice,.69-.26*dive);
  const through=1-smoothstep(1.568,1.616,time);
  if(through<1)for(const ray of rays)ray.alpha*=through;
  return <>
    <group position={tip} quaternion={rotation}>
      <CrownArrow main sec={time} length={crownLength*through} spin={spin}/>
    </group>
    <GlowQuads items={rays} nearFade={[.53,1.87]}/>
  </>;
}

function makeFleet(){
  const mesh=new T.InstancedMesh(heavenArrowGeometry(),heavenArrowMaterial(),branches.length);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  return mesh;
}

function Flight({time,eye,look}:{time:number;eye:T.Vector3;look:T.Vector3}) {
  const bodies=useMemo(makeFleet,[]), colors=useMemo(rayColors,[]);
  useEffect(()=>()=>bodies.dispose(),[bodies]);
  const rays:GlowItem[]=[];
  const turn=new T.Quaternion(),twist=new T.Quaternion(),scale=new T.Vector3(),matrix=new T.Matrix4();
  const fade=1-smoothstep(1.539,1.681,time);
  const clearance=leadClearance(time,eye,look,crownLength);
  let count=0;
  for(const q of branches){
    const age=time-q.birth;
    if(age<=0)continue;
    const tip=branchPoint(q,time);
    const rel=tip.clone().sub(eye), dist=rel.length(), depth=rel.dot(look);
    if(depth<1||depth>578||depth<dist*.34)continue;
    const close=q.family==='escort';
    const visible=fade*clearance(rel,depth)*smoothstep(0,.085,age)*smoothstep(1,close?3:7,dist)*(1-smoothstep(373,573,depth));
    if(visible<.002)continue;
    const style=trailStyle(q,time,dist,depth);
    const length=Math.min(q.length,.064*depth)*visible*style.scale;
    const previous=branchPoint(q,time-.001).sub(tip).normalize();
    const {width,dive,accent}=style;
    const color=colors[q.tone];
    const power=style.power*visible;
    if(length>depth*.002){
      turn.setFromUnitVectors(axis,previous).multiply(twist.setFromAxisAngle(axis,q.phase+time*7.48));
      bodies.setMatrixAt(count++,matrix.compose(tip,turn,scale.setScalar(length/heavenLength)));
    }
    const start=tip.clone().addScaledVector(previous,.91*length);
    let a=start.toArray();
    const n=close?10:accent>.36?6:4;
    const span=Math.min(age,style.span);
    for(let j=1;j<=n;j++){
      const f=j/n;
      const b=branchPoint(q,time-span*f).toArray();
      const relative=new T.Vector3(...b).sub(eye);
      const lightPath=clearance(relative,relative.dot(look));
      const alpha=power*(1-.84*f)*lerp(1,.13+.87*lightPath,dive);
      rays.push({a,b,w:width*(1.58-.85*f),color,alpha:alpha*1.65,hot:.13-.108*dive});
      if(close||q.light>.84)rays.push({a,b,w:width*(4.65-2.1*f),color,alpha:(.14-.09*dive)*alpha});
      a=b;
    }
    rays.push({a:tip.toArray(),w:width*1.76,color,alpha:power*(2.32+.52*dive),hot:.55-.33*dive});
  }
  bodies.count=count;
  bodies.instanceMatrix.clearUpdateRanges();
  if(count)bodies.instanceMatrix.addUpdateRange(0,count*16);
  bodies.instanceMatrix.needsUpdate=true;
  return <>
    <primitive object={bodies} dispose={null}/>
    <GlowQuads items={rays} nearFade={[.74,2.83]} renderOrder={16}/>
  </>;
}

// 背面只保留冷却中的实体、脱落内层与拖尾。月心没有新的热源。
function MoonWake({moon}:{moon:ReturnType<typeof reverseShot>['moon']}){
  return <RemnantField {...moon}/>;
}

export function HeavenTurn({sec,duration=turnDuration}:{sec:number;duration?:number}){
  const time=turnClock(sec,duration);
  const {lens,moon}=reverseShot(sec,time),eye=new T.Vector3(...lens.eye);
  const look=new T.Vector3(...lens.target).sub(eye).normalize();
  const drop=smoothstep(1.09,1.43,time)*(1-smoothstep(1.58,1.77,time));
  const sweep=Math.exp(-(((time-.41)/.133)**2));
  const night=smoothstep(.75,1.07,time)*(1-smoothstep(1.59,1.8,time));
  return <Stage strength={.41-.19*smoothstep(1.47,1.79,time)-.173*night}
    exposure={.91-.1*smoothstep(1.06,1.8,time)-.093*night}
    optics={{shutter:-.012*sweep-.015*drop,falloff:.46,centre:[.49,.455]}}>
    <Lens {...lens}/>
    <Horizon time={time}/>
    <MoonWake moon={moon}/>
    {time<1.682&&<Flight time={time} eye={eye} look={look}/>}
    {time<1.616&&<Lead time={time} eye={eye}/>}
  </Stage>;
}
