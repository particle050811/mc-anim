// 偏心轨道上残留一层有缺口的碎岩。箭先掠开一小段，余下的碎岩等到外激波抵达才向外翻飞。
// 轨道取月心坐标，和贯穿时飞出的物质共享遮光、波锋位置和日照方向。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { gaussian, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { contact, coreAxis, forward, halfSide, rupture, viewTilt } from '../天体.ts';
import { piercePose, transit } from '../贯月航迹.ts';
import { burstLight, burstUniforms, waveArrival } from '../星爆.tsx';

const inverse=viewTilt.clone().invert();
const horizontal=new T.Vector3(1,-.334,0).normalize().applyQuaternion(inverse);
const axis=forward.clone().applyQuaternion(inverse);
const normal=horizontal.clone().cross(axis).normalize();
const across=horizontal.clone().cross(normal);
const focus=coreAxis.clone().applyQuaternion(inverse);
const drift=.031;

// 出射速度比入射快。按两边的实际光头弧长求最近点，避免后侧的尘埃早于贯穿开始散开。
function approach(begin:number,end:number){
  const from=piercePose(contact+begin).tip.applyQuaternion(inverse);
  const to=piercePose(contact+end).tip.applyQuaternion(inverse);
  const dir=to.sub(from);
  const length=dir.length();
  dir.normalize();
  return {from,dir,length,age:contact-rupture+begin,duration:end-begin};
}
const near=approach(-.87,-.27),far=approach(transit,transit+.137);
const place=(r:number,angle:number,h:number)=>horizontal.clone().multiplyScalar(r*Math.cos(angle))
  .addScaledVector(across,r*Math.sin(angle)).addScaledVector(normal,h);

function passage(r:number,angle:number,h:number){
  const segment=Math.sin(angle)>0?near:far;
  const {from,dir,length,age,duration}=segment;
  const moment=age+.5*duration;
  const p=place(r,angle+drift*moment*(1.61/r)**1.5,h).sub(from);
  const along=Math.min(length,Math.max(0,p.dot(dir)));
  const delta=p.addScaledVector(dir,-along);
  const strength=(1-smoothstep(.046,.213,delta.length()))*(segment===near?.68:2.4);
  const push=delta.normalize().addScaledVector(dir,.46).multiplyScalar(strength);
  return [push.x,push.y,push.z,age+duration*along/length];
}

function ringGeometry() {
  const random=mulberry32(660619);
  const orbit:number[]=[],mass:number[]=[],wake:number[]=[];
  const {sin,cos}=Math;
  // 母岩裂成簇，同簇小粒沿着轨道拉开。保留两侧切线方向的叠积，让轨迹从分布中显现。
  for(let i=0;i<736;i++){
    const phase=i*2.399963;
    const band=i%7;
    const size=.52+.92*random();
    const radius=1.67+.157*(band<5?0:1)+.048*random()**1.9+.013*cos(phase*3.);
    const length=.038+.34*random()**1.53;
    const height=gaussian(random)*.012;
    const density=(.83+.4*sin(5*phase)+.32*cos(8*phase))*(.39+random());
    const count=2+Math.floor(34*density);
    for(let j=0;j<count;j++){
      const angle=phase+gaussian(random)*length;
      const r=radius+.067*cos(angle+.058)+gaussian(random)*(.017+.063*(band===6?1:.16));
      const h=height+gaussian(random)*(.007+.057*random()**5)+.012*cos(2*angle);
      const d=place(r,angle,h).sub(focus);
      const magnitude=(.0021+.0057*random()**5+(j===0?.018*random()**3:0))*size;
      orbit.push(r,angle,h,waveArrival(d,axis));
      mass.push(magnitude,random(),gaussian(random),.14+random()**2);
      wake.push(...passage(r,angle,h));
    }
  }
  const positions=new T.InstancedBufferAttribute(new Float32Array(orbit),4);
  const sizes=new T.InstancedBufferAttribute(new Float32Array(mass),4);
  const impulse=new T.InstancedBufferAttribute(new Float32Array(wake),4);
  function batch(source:T.BufferGeometry){
    const geometry=new T.InstancedBufferGeometry();
    geometry.setIndex(source.index);
    geometry.setAttribute('position',source.getAttribute('position'));
    geometry.setAttribute('normal',source.getAttribute('normal'));
    geometry.setAttribute('orbit',positions);
    geometry.setAttribute('mass',sizes);
    geometry.setAttribute('wake',impulse);
    geometry.instanceCount=mass.length/4;
    return geometry;
  }
  return {rock:batch(new T.BoxGeometry(1,1,1)),dust:batch(new T.PlaneGeometry(2,2))};
}

const vertex=burstLight+/* glsl */`
attribute vec4 orbit,mass,wake;
uniform vec3 along,across,pole;
uniform float age;
varying vec3 color,uvRock;
void main(){
  float t=max(0.,age-orbit.w);
  float a=orbit.y+${drift}*age*pow(1.61/orbit.x,1.5);
  vec3 radial=cos(a)*along+sin(a)*across;
  vec3 tangent=cos(a)*across-sin(a)*along;
  vec3 center=radial*orbit.x+pole*orbit.z;
  float seed=mass.y;
  float struck=max(0.,age-wake.w);
  center+=wake.xyz*(.29+.84*mass.w)*(struck-.024*(1.-exp(-struck/.024)));
  float cold=min(1.,length(wake.xyz))*exp(-12.*abs(age-wake.w));
  vec3 motion=radial*(1.56+1.2*seed)+waveAxis*1.45+pole*mass.z*1.77+tangent*(seed-.5);
  center+=mass.w*motion*(t-.023*(1.-exp(-t/.023)));
  float spin=mass.z+.18*age+7.*mass.z*mass.w*t;
  vec3 side=radial*cos(spin)+pole*sin(spin);
  vec3 up=pole*cos(spin)-radial*sin(spin);
  float roll=13.*seed+.21*age;
  mat3 basis=mat3(side,up*cos(roll)+tangent*sin(roll),tangent*cos(roll)-up*sin(roll));
  vec3 n=basis*normal;
  float depth=-(modelViewMatrix*vec4(center,1.)).z;
  float opacity=smoothstep(.43,1.37,depth)*(1.-smoothstep(.68,1.43,age));
  vec3 p=center+basis*(position*vec3(.84,.59,1.43))*mass.x*opacity;
  vec3 lightDir=normalize(vec3(-.86,.67,.29));
  vec3 span=vec3(${halfSide})/abs(lightDir);
  vec3 wall=-center/lightDir;
  vec3 entry=wall-span,leave=wall+span;
  float gap=max(0.,max(entry.x,max(entry.y,entry.z)))-min(leave.x,min(leave.y,leave.z));
  float shade=mix(smoothstep(-.02,.12,gap),1.,smoothstep(.0,.35,age));
#ifdef SILT
  vec4 at=modelViewMatrix*vec4(center,1.);
  vec3 flow=mat3(modelViewMatrix)*tangent;
  vec2 drift=flow.xy-flow.z*at.xy/min(-.01,at.z);
  vec2 line=drift/max(.001,length(drift));
  float angle=dot(radial,lightDir);
  vec3 scatter=mix(vec3(.049,.031,.074),vec3(.37,.148,.077),shade*(.63+.37*angle));
  color=mix(scatter,vec3(.071,.39,.63),cold)+vec3(.34,.11,.05)*exp(-18.*abs(age-orbit.w));
  float width=(.016+.039*seed)*(.65+2.*t);
  float lengthwise=.029+.083*length(drift)+.127*t;
  at.xy+=line*(lengthwise*position.x)+vec2(-line.y,line.x)*(width*position.y);
  float arc=.16+.84*smoothstep(-.73,.68,.72*sin(4.*a+.3)+.45*cos(7.*a-.36)+.41*sin(11.*a));
  float falloff=.475+.525*smoothstep(-1.,.28,cos(a));
  float layer=orbit.x>1.784?.38:1.;
  uvRock=vec3(position.xy,.014*arc*falloff*layer*opacity*(1.-smoothstep(.0,.21,t)));
  gl_Position=projectionMatrix*at;
#else
  float lit=max(0.,dot(n,lightDir))*shade;
  float blue=max(0.,dot(n,normalize(vec3(.94,.36,-.34))));
  color=vec3(.017,.012,.023)+vec3(.81,.465,.266)*lit*(.54+.91*seed)+vec3(.074,.065,.117)*blue;
  color+=scatteredLight(p,n,age);
  color+=vec3(.19,.72,1.34)*cold*(.24+.76*max(0.,dot(n,-normalize(wake.xyz+vec3(.0001)))));
  uvRock=position+.5+seed*16.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
#endif
}`;

const stonePixel=/* glsl */ `
varying vec3 color,uvRock;
void main(){
  vec3 pixel=fract(floor(uvRock*5.)*vec3(.1031,.1030,.0973));
  pixel+=dot(pixel,pixel.yzx+33.33);
  gl_FragColor=vec4(color*(.63+.68*fract((pixel.x+pixel.y)*pixel.z)),1.);
}`;
const dustPixel=/* glsl */ `
varying vec3 color,uvRock;
void main(){
  float r=dot(uvRock.xy,uvRock.xy);
  if(r>=1.)discard;
  gl_FragColor=vec4(color,uvRock.z*exp(-5.6*r));
}`;

export function OrbitingRock({age}:{age:number}) {
  const geometry=useMemo(ringGeometry,[]);
  useEffect(()=>()=>{geometry.rock.dispose();geometry.dust.dispose();},[geometry]);
  const uniforms={along:{value:horizontal},across:{value:across},pole:{value:normal},age:{value:age},...burstUniforms(age)};
  return <group quaternion={viewTilt}>
    <mesh geometry={geometry.rock} frustumCulled={false}>
      <shaderMaterial vertexShader={vertex} fragmentShader={stonePixel} uniforms={uniforms}/>
    </mesh>
    <mesh geometry={geometry.dust} frustumCulled={false} renderOrder={2}>
      <shaderMaterial vertexShader={vertex} defines={{SILT:1}} fragmentShader={dustPixel} uniforms={uniforms}
        transparent depthWrite={false}/>
    </mesh>
  </group>;
}
