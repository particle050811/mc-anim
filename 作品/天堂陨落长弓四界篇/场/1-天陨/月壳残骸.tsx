// 方壳本身始终写深度。三层共用一张 3×144 的姿态表，每帧只更新板块位置、转角与热量。
// 余晖机位用同一份壳格，保留筋膜和断须轮廓。日面、天色、摄影机由各机位另画。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { moonFragments } from './月壳动力.ts';
import { plateCount, shellModel } from './月壳格.ts';
import { viewTilt } from './天体.ts';

function shellBatch(){
  const {count,attributes}=shellModel();
  const base=new T.BoxGeometry();
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(base.index);
  for(const [name,attr] of Object.entries(base.attributes))geometry.setAttribute(name,attr);
  for(const [name,{array,width}] of Object.entries(attributes)){
    geometry.setAttribute(name,new T.InstancedBufferAttribute(array,width));
  }
  geometry.instanceCount=count;
  const buffer=new Float32Array(plateCount*3*12);
  const poses=new T.DataTexture(buffer,3,plateCount*3,T.RGBAFormat,T.FloatType);
  const inverse=viewTilt.clone().invert();
  const update=(age:number)=>{
    // 旋转由父组统一施加，先还原板块在方壳局部坐标里的姿态。
    for(const layer of [0,1,2] as const)for(const part of moonFragments(age,layer)){
      const at=12*(part.id+plateCount*layer);
      part.pivot.toArray(buffer,at);
      buffer[at+3]=part.arrival;
      part.center.applyQuaternion(inverse).toArray(buffer,at+4);
      buffer[at+7]=part.heat;
      part.spin.premultiply(inverse).toArray(buffer,at+8);
    }
    poses.needsUpdate=true;
  };
  return {geometry,poses,update,dispose:()=>{geometry.dispose();poses.dispose();base.dispose();}};
}

export function useShell(age:number){
  const batch=useMemo(shellBatch,[]);
  useEffect(()=>()=>batch.dispose(),[batch]);
  batch.update(age);
  return batch;
}

export const shellTransform=/* glsl */`
uniform highp sampler2D poses;
attribute vec2 plate;
attribute vec4 rest,orientation,tissue;
attribute vec3 extent,strata;
vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void readShell(out vec4 initial,out vec4 moving,out vec4 spin){
  int row=int(plate.x+.5);
  initial=texelFetch(poses,ivec2(0,row),0);
  moving=texelFetch(poses,ivec2(1,row),0);
  spin=texelFetch(poses,ivec2(2,row),0);
}`;

// 日光方向和眼位都换到壳格局部坐标。掠射光只擦亮断沿，背阴面靠冷天光和裂缝反照。
const sunAxis=new T.Vector3(0,0,-1).applyQuaternion(viewTilt.clone().invert());
const remnantVertex=shellTransform+/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 motion;
attribute vec4 relief;
uniform vec3 sunlight;
uniform vec3 weather;
varying vec3 colour;
varying vec2 st;
void main(){
  vec4 initial,moving,rotation;
  readShell(initial,moving,rotation);
  vec3 n=turn(rotation,turn(orientation,normal));
  vec3 local=turn(rotation,rest.xyz-initial.xyz);
  vec3 p=moving.xyz+local+turn(rotation,turn(orientation,extent*position));
  vec4 cameraPoint=modelViewMatrix*vec4(p,1.);
  vec3 eye=normalize(-cameraPoint.xyz*mat3(modelViewMatrix));
  vec3 mantle=normalize(local+turn(rotation,rest.xyz)*.081);
  vec3 folded=normalize(mantle*.77+n*.63);
  float lit=max(0.,dot(n,sunlight));
  float ridge=smoothstep(-.41,.61,dot(mantle,sunlight));
  float facing=clamp(dot(folded,eye),0.,1.);
  float glancing=(1.-facing)*(1.-facing);
  float penumbra=.065+.935*ridge;
  float pore=.57+.43*rest.w;
  float shade=1.-.73*relief.z;
  float crust=clamp(strata.x+.35*strata.y,0.,1.);
  float seam=smoothstep(.26,1.1,motion.x+.57*strata.z+.39*relief.w);
  float exposed=clamp(.5-.5*dot(n,turn(rotation,normalize(rest.xyz))),0.,1.);
  float fracture=clamp(seam*.82+crust*exposed*.57+1.31*tissue.w,0.,1.);
  float temp=clamp(moving.w*17.,0.,1.);
  float vein=fracture*fracture*temp*temp*pore;
  float band=sin(dot(rest.xyz,vec3(9.,14.,-5.))+plate.y*41.);
  float iron=clamp(.23+plate.y*.67+.15*band-.27*crust,0.,1.);
  vec3 rock=mix(vec3(.029,.018,.044),vec3(.092,.024,.031),iron)+tissue.rgb*.53;
  vec3 shadow=vec3(.005,.005,.014)+rock*(.12+.16*pore);
  vec3 sunTint=mix(vec3(1.15,.39,.102),vec3(1.39,.87,.46),.23+.67*plate.y);
  float direct=lit*penumbra;
  vec3 inward=normalize(-p);
  float bounced=max(0.,dot(folded,inward));
  vec3 fill=vec3(.045,.092,.18)*bounced*bounced*(1.-.53*weather.x);
  vec3 light=shadow+rock*sunTint*direct*(1.35+.87*pore)+fill;
  light*=shade;
  light+=sunTint*(glancing*penumbra*.38+direct*direct*.21)*(.38+.62*relief.w);
  light+=mix(vec3(.88,.061,.008),vec3(1.74,.52,.096),vein)*vein;
  // 对远月只保留向日一边的亮边。光学厚度随壳片前后位置变化，日缘雾色随地面一起亮起。
  if(weather.x>.5){
    float day=weather.y,beam=weather.z;
    float depth=dot(moving.xyz,sunlight);
    float foreground=smoothstep(-4.3,4.9,-depth);
    float lift=.5+.5*dot(sunlight,eye);
    float off=length(cross(sunlight,eye));
    float forward=exp(-5.8*off);
    float nearSun=exp(-23.*off);
    float edge=smoothstep(.07,.92,dot(folded,inward));
    light+=sunTint*edge*glancing*(.12+.63*day+.37*beam)*(.27+.73*ridge);
    vec3 air=mix(vec3(.113,.031,.074),vec3(.061,.185,.467),day);
    air+=vec3(.205,.129,.062)*beam+vec3(.245,.167,.084)*forward*(.45+day);
    air+=vec3(.51,.356,.21)*nearSun*(.3+.62*beam);
    float haze=.17+.32*day+.076*beam+.39*(1.-foreground);
    haze+=.085*plate.y+.08*lift;
    light=mix(light,air,clamp(haze,.22,.92));
  }else{
    float distant=smoothstep(25.,88.,-cameraPoint.z);
    float blue=pow(max(0.,dot(mantle,inward)),2.)*(1.-direct);
    light+=vec3(.033,.097,.185)*blue;
    light=mix(light,vec3(.011,.013,.039)+vec3(.039,.003,.009)*temp,.51*distant);
  }
  colour=clamp(light,vec3(.0),vec3(2.1,1.09,.64));
  st=uv;
  gl_Position=projectionMatrix*cameraPoint;
  #include <logdepthbuf_vertex>
}`;
const remnantPixel=/* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 colour;
varying vec2 st;
void main(){
  #include <logdepthbuf_fragment>
  vec2 d=min(st,1.-st);
  float edge=1.-smoothstep(0.,.085,min(d.x,d.y));
  float gain=1.-.09*edge*(1.-smoothstep(.16,.6,fwidth(st.x)+fwidth(st.y)));
  gl_FragColor=vec4(clamp(gain*colour,vec3(.0),vec3(2.1,1.09,.64)),1.);
}`;

export function MoonRemnant({age,weather}:{age:number;weather:T.Vector3}){
  const {geometry,poses}=useShell(age);
  return <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
    <shaderMaterial vertexShader={remnantVertex} fragmentShader={remnantPixel}
      uniforms={{poses:{value:poses},sunlight:{value:sunAxis},weather:{value:weather}}} depthWrite depthTest fog={false}/>
  </mesh>;
}
