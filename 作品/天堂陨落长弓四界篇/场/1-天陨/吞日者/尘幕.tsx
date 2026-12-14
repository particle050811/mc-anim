// 穿出后由同一锥面上不同方向、不同速度的尘团形成放射状纹理。最外侧先到，较慢的粗粒滞留在出口附近。
// 用三维点的位置和快门行程定投影，近处岩块可挡住尘幕，避免把整个爆心盖在前景上。
import * as T from 'three';
import { useEffect, useMemo } from 'react';
import { gaussian, mulberry32 } from '@engine/core/数学.ts';
import { contact, forward, rupture, target, viewTilt } from '../轨道.ts';
import { piercePose, transit } from '../贯月航迹.ts';
import type { fracturePlan } from './解体.ts';

const { sin,cos } = Math;
const right = forward.clone().cross(new T.Vector3(0,1,0)).normalize();
const up = right.clone().cross(forward);
const exit = piercePose(contact+transit).tip;
const first = contact-rupture;

type Tracks=ReturnType<typeof fracturePlan>;
function dustSheet(tracks:Tracks) {
  const random=mulberry32(447229);
  const dust:number[]=[],path:number[]=[],tint:number[]=[];
  for (const rear of [true,false]) {
    const mouth=rear?exit:target;
    const streams=rear?297:92;
    for(let i=0;i<streams;i++) {
      const a=i*2.399963+.16*random();
      const opening=(rear?.24:.67)+.12*sin(3*a)+.077*cos(a*7)+.17*random();
      const lead=(rear?8.33:3.31)*(1+.14*sin(5*a+1.34)+.51*random());
      const release=first+(rear?transit:0)+.095*random()**1.81;
      const spread=.011+.098*random()**1.6;
      const strength=(.31+random()**1.74)*(rear?1:.57);
      for(let j=0;j<146;j++) {
        const parcel=random();
        const angle=a+spread*gaussian(random)+.14*parcel;
        const lateral=right.clone().multiplyScalar(cos(angle)).addScaledVector(up,sin(angle));
        const speed=lead*(.273+.727*parcel);
        const slope=opening*(.54+.58*(1-parcel))+.29*spread*gaussian(random);
        const sign=rear?1:-1;
        const velocity=forward.clone().multiplyScalar(sign*speed).addScaledVector(lateral,speed*slope);
        const radius=(.024+.12*random())*(rear?1:.63);
        const at=mouth.clone().addScaledVector(lateral,radius);
        const start=release+random()**2*(rear?.153:.083);
        const scale=random()**3;
        const size=(.004+.043*scale)*(rear?1:.65);
        dust.push(at.x,at.y,at.z,start);
        path.push(velocity.x,velocity.y,velocity.z,size);
        tint.push(strength*(.42+.58*random()),.51+.7*random(),random(),rear?1:0);
      }
    }
  }
  // 次级尘带在断片实际脱落的位置出生。每簇仍带着母岩的平动和自转切速，随剪切逐渐拉细。
  for(const {carrier,begins,power,bulk} of tracks) {
    if(!carrier || carrier.wait>.83) continue;
    const {body,point,spread,tangent,wait}=carrier;
    const velocity=body.velocity.clone().add(tangent).add(spread);
    const turn=body.axis.clone().cross(spread).normalize();
    const base=point.clone().applyQuaternion(viewTilt);
    const drift=velocity.clone().applyQuaternion(viewTilt);
    const count=Math.floor(15+64*bulk);
    for(let i=0;i<count;i++){
      const drag=.12+.79*random()**1.64;
      const v=velocity.clone().multiplyScalar(1-drag*.72)
        .addScaledVector(turn,gaussian(random)*.28).addScaledVector(spread,gaussian(random)*.27)
        .applyQuaternion(viewTilt);
      const size=.008+.106*random()**2;
      const start=begins+wait+.057*random();
      const at=base.clone().addScaledVector(drift,start-begins-wait);
      dust.push(at.x,at.y,at.z,start);
      path.push(v.x,v.y,v.z,size);
      tint.push((.74+.59*random())*power,.66+.56*random(),random(),-1);
    }
  }
  const base=new T.PlaneGeometry(2,2);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(base.index);
  geometry.setAttribute('position',base.getAttribute('position'));
  for(const [name,values] of [['birth',dust],['flight',path],['flux',tint]] as const){
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
  }
  geometry.instanceCount=dust.length/4;
  return geometry;
}

const vertex=/* glsl */`
uniform float age;
attribute vec4 birth,flight,flux;
varying vec2 point;
varying vec4 cloud;
void main(){
  float ageLocal=age-birth.w;
  if(ageLocal<=0.||ageLocal>1.51){gl_Position=vec4(2.,2.,2.,1.);return;}
  float t=ageLocal;
  vec3 p=birth.xyz+flight.xyz*t;
  vec4 at=modelViewMatrix*vec4(p,1.);
  vec3 flow=mat3(modelViewMatrix)*flight.xyz;
  vec2 along=flow.xy-flow.z*at.xy/min(-.01,at.z);
  float speed=length(along);
  vec2 axis=along/max(speed,.001);
  float radius=flight.w*(.76+1.48*t);
  float span=radius+.005*speed;
  at.xy+=position.x*span*axis+position.y*radius*vec2(-axis.y,axis.x);
  point=position.xy;
  float weight=flux.x*smoothstep(.0,.052,t)*exp(-2.07*t)*smoothstep(.2,1.3,-at.z);
  weight*=1.-smoothstep(.83,1.49,t);
  float glow=flux.y*exp(-2.58*t);
  vec3 fire=mix(vec3(.172,.038,.018),vec3(2.3,.79,.254),glow*glow);
  vec3 ash=mix(vec3(.046,.037,.057),vec3(.33,.128,.063),glow);
  vec3 color=mix(ash,fire,smoothstep(.12,.82,flux.z));
  color+=vec3(.114,.32,.69)*max(0.,flux.w)*pow(glow,4.);
  if(flux.w<0.){
    float heat=exp(-2.54*max(.0,age-.28));
    color=mix(vec3(.038,.024,.047),vec3(1.56,.24,.039),heat*flux.z)*(.33+.67*glow);
    weight*=.61*heat+.29;
  }
  cloud=vec4(color,weight*(.22+.77*radius/span));
  gl_Position=projectionMatrix*at;
}`;
const pixel=/* glsl */`
varying vec2 point;
varying vec4 cloud;
void main(){
  float radius=dot(point,point);
  if(radius>1.)discard;
  float mass=exp(-3.62*radius)*(1.-smoothstep(.67,1.,radius));
  gl_FragColor=vec4(cloud.rgb,.23*mass*cloud.w);
}`;

export function DustSheet({age,tracks}:{age:number;tracks:Tracks}){
  const geometry=useMemo(()=>dustSheet(tracks),[tracks]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  if(age<first||age>1.58)return null;
  return <mesh geometry={geometry} frustumCulled={false} renderOrder={5}>
    <shaderMaterial vertexShader={vertex} fragmentShader={pixel} transparent depthWrite={false}
      uniforms={{age:{value:age}}}/>
  </mesh>;
}
