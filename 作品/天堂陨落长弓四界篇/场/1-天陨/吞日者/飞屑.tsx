// 细屑取自真实孔壁和撕裂边。入射反溅、背壳顺向喷射和主裂剥落共用同一次逐粒采样。
// 每块有独立转轴，明暗由转动后的切面决定。亮尾沿本粒最近一次快门内的路径绘制。
import * as T from 'three';
import { useEffect, useMemo } from 'react';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { contact, rupture, viewTilt } from '../轨道.ts';
import { penetrationTime, piercePose, transit } from '../贯月航迹.ts';
import type { fracturePlan } from './解体.ts';
import { burstLight, burstUniforms } from '../星爆.tsx';
import { HotCloud } from '../热云.tsx';
import { incident, seat, type Piece } from './造型.ts';

const first = contact-rupture;
const inverse = viewTilt.clone().invert();
const exit = piercePose(contact+transit).tip.applyQuaternion(inverse);
const vent = piercePose(contact+transit+.062).dir.applyQuaternion(inverse);
const across = vent.clone().cross(new T.Vector3(0,1,0)).normalize();
const up = across.clone().cross(vent);
const { sin,cos } = Math;
type Flare = { at: T.Vector3; velocity: T.Vector3; start: number; life: number; energy: number; cold: boolean };

type Tracks=ReturnType<typeof fracturePlan>;
function debris(pieces:Piece[],tracks:Tracks) {
  const random = mulberry32(360241);
  const birth:number[]=[],speed:number[]=[],mineral:number[]=[];
  const glints: Flare[] = [];
  function emit(at:T.Vector3,velocity:T.Vector3,start:number,size:number,jet:number,temperature:number) {
    const seed=random(),roll=(random()>.5?1:-1)*(4+19*random());
    birth.push(at.x,at.y,at.z,start);
    speed.push(velocity.x,velocity.y,velocity.z,roll);
    mineral.push(size,seed,temperature,jet);
    if(temperature>.67 && random()<(jet?.79:.137)){
      glints.push({at,velocity,start,life:(jet?.084:.12)+.257*random(),energy:random()**2*temperature,
        cold:jet!==0&&random()<.29});
    }
  }

  // 飞砂与母块继承同一股冲量。细粒在离开断面后继续沿局部剪切方向飞行。
  for(const [index,piece] of pieces.entries()){
    if(piece.channel) continue;
    const {begins,velocity,axis,power}=tracks[index];
    for(let i=0;i<7;i++) {
      const shear=axis.clone().multiplyScalar((random()-.5)*1.9);
      const v=velocity.clone().multiplyScalar(.96+1.27*random()).add(shear);
      const p=piece.center.clone().addScaledVector(shear,.043);
      emit(p,v,begins+.022*random(),.0013+.0117*random()**3,0,(.41+.44*random())*Math.min(1,power));
    }
  }
  // 在实体栓块之间剥下细粒。前端沿不同锥角反溅，后端由穿出的主光带走，不能早于箭尖透出。
  for(const piece of pieces) {
    if(!piece.channel) continue;
    const at=piece.center;
    const delta=at.clone().sub(seat);
    const d=delta.dot(incident);
    const rear=d>1.36;
    if(!rear && d>.103) continue;
    const normal=delta.addScaledVector(incident,-d).normalize();
    const start=first+(rear ? Math.max(transit,penetrationTime(d)) : penetrationTime(d));
    for(let j=0;j<(rear?17:24);j++){
      const a=2*Math.PI*random(),size=random()**4;
      const fan=new T.Vector3(cos(a),sin(a),0).lerp(normal,.37);
      const v=rear ? vent.clone().addScaledVector(across,cos(a)*(.16+.39*random()))
        .addScaledVector(up,sin(a)*(.16+.35*random())) :
        incident.clone().negate().addScaledVector(fan,.32+1.82*random());
      const surge=rear ? 7.9+8.3*random() : 3.65+6.3*random();
      v.normalize().multiplyScalar(surge*(1-.45*size));
      emit(at,v,start+random()**2*(rear?.118:.065),.0012+.0082*size,rear?1:-1,.24+.82*random());
    }
  }
  const base=new T.BoxGeometry(1.42,1.42,1.42);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(base.index);
  geometry.setAttribute('position',base.getAttribute('position'));
  geometry.setAttribute('normal',base.getAttribute('normal'));
  for(const [name,values] of [['birth',birth],['speed',speed],['mineral',mineral]] as const) {
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
  }
  geometry.instanceCount=birth.length/4;
  return {geometry,glints};
}

function sparks(glints: Flare[],age:number) {
  const items:GlowItem[]=[];
  for (const {at,velocity,start,life,energy,cold} of glints) {
    const t=age-start;
    if (t<=0 || t>life) continue;
    const gain=smoothstep(0,.022,t)*(1-smoothstep(.14,1,t/life));
    const now=at.clone().addScaledVector(velocity,t);
    const prev=now.clone().addScaledVector(velocity,-Math.min(t,.003+.006*energy));
    items.push({a:now.toArray(),b:prev.toArray(),w:.0012+.0034*energy,
      color:cold?[.31,.7,1.53]:[1.78,.35+.44*gain,.062],alpha:energy*gain*1.46});
  }
  return items;
}

const vertex = burstLight + /* glsl */ `
attribute vec4 birth,speed,mineral;
uniform float age;
varying vec3 tint;
vec3 rotate(vec3 p,vec3 axis,float s,float c){
  return p*c+cross(axis,p)*s+axis*dot(p,axis)*(1.-c);
}
void main(){
  float t=age-birth.w;
  if(t<=0. || t>=2.1){gl_Position=vec4(2.,2.,2.,1.);return;}
  float seed=mineral.y;
  float rush=abs(mineral.w);
  vec3 center=birth.xyz+speed.xyz*t;
  vec3 axis=normalize(vec3(sin(seed*47.),cos(seed*29.+.33),sin(seed*76.+2.3)));
  float theta=seed*18.+speed.w*t;
  float s=sin(theta),c=cos(theta);
  vec3 scale=vec3(.54+seed,.42+.24*seed,1.71-.72*seed);
  vec3 n=normalize(rotate(normal/scale,axis,s,c));
  float depth=-(modelViewMatrix*vec4(center,1.)).z;
  float show=smoothstep(.0,.016,t)*smoothstep(.42,1.41,depth)*(1.-smoothstep(1.46,2.1,t));
  vec3 offset=rotate(position*scale,axis,s,c);
  vec3 p=center+offset*show*mineral.x;
  float front=max(0.,dot(n,-normalize(center)));
  float glint=pow(max(0.,dot(n,normalize(vec3(-.53,.31,.81)))),3.);
  float temp=mineral.z*exp(-t*(1.72+3.04*rush));
  vec3 carbon=vec3(.006,.003,.005)+vec3(.052,.044,.063)*glint;
  vec3 ember=mix(vec3(.074,.006,.003),vec3(1.69,.29,.037),mineral.z*mineral.z);
  tint=carbon+ember*temp*(.073+.89*front+.17*glint);
  tint+=scatteredLight(p,n,age)*(.39+.49*seed);
  tint+=vec3(.25,.69,1.56)*rush*temp*front*exp(-t*9.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const hot: [T.Vector3Tuple,T.Vector3Tuple,T.Vector3Tuple] = [[.016,.012,.022],[.76,.14,.035],[2.14,.82,.29]];
const cool: typeof hot = [[.012,.016,.028],[.19,.29,.56],[.81,1.37,1.83]];
const along = (axis:T.Vector3) => {
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis);
  const e=new T.Euler().setFromQuaternion(q);
  return [e.x,e.y,e.z] as T.Vector3Tuple;
};
const plumes = [
  {p:seat,axis:incident.clone().negate(),seed:1.65,at:0,speed:2.98,wide:.77,colors:cool},
  {p:seat,axis:new T.Vector3(-.51,.22,.84).normalize(),seed:37,at:.067,speed:3.49,wide:1.04,colors:hot},
  {p:exit,axis:vent,seed:9.21,at:transit,speed:11.6,wide:1.07,colors:cool},
  {p:exit,axis:vent.clone().addScaledVector(up,.22).normalize(),seed:17.65,at:transit+.017,speed:9.73,wide:1.29,colors:hot},
  {p:exit,axis:vent.clone().addScaledVector(up,-.17).normalize(),seed:32.8,at:transit+.043,speed:8.14,wide:1.26,colors:hot},
];
export function Ejecta({age,pieces,tracks}:{age:number;pieces:Piece[];tracks:Tracks}) {
  const {geometry,glints}=useMemo(()=>debris(pieces,tracks),[pieces,tracks]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <group quaternion={viewTilt}>
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial vertexShader={vertex} uniforms={{age:{value:age},...burstUniforms(age)}}
        fragmentShader="varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}"/>
    </mesh>
    <GlowQuads items={sparks(glints,age)} nearFade={[.36,1.17]}/>
    {plumes.map(({p,axis,seed,at,speed,wide,colors})=>{
      const t=age-first-at;
      if(t<=0 || t>=.51) return null;
      const opacity=smoothstep(0,.05,t)*(1-smoothstep(.084,.49,t));
      const span=.035+wide*t;
      const distance=speed*t;
      return <HotCloud key={seed} at={p.clone().addScaledVector(axis,.72*distance).toArray()}
        turn={along(axis)} time={t*2.97} opacity={.47*opacity} steps={18} seed={seed} colors={colors}
        size={[span,span*.76,.033+.57*distance]}/>;
    })}
  </group>;
}
