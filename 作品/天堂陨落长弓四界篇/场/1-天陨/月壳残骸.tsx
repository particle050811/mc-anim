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

const remnantVertex=shellTransform+/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 motion;
varying vec3 colour;
varying vec2 st;
void main(){
  vec4 initial,moving,rotation;
  readShell(initial,moving,rotation);
  vec3 n=turn(rotation,turn(orientation,normal));
  vec3 p=moving.xyz+turn(rotation,rest.xyz-initial.xyz+turn(orientation,extent*position));
  vec3 axis=normalize(turn(rotation,rest.xyz));
  float ledge=max(0.,-dot(axis,n));
  float seam=motion.x+.46*strata.z;
  float pore=.51+.49*rest.w;
  float mantle=strata.x*ledge;
  float ice=max(0.,dot(n,normalize(vec3(-.39,.54,.75))));
  float sun=max(0.,dot(n,normalize(vec3(.21,.38,-.91))));
  float heat=moving.w*(.74+.82*pore);
  vec3 rock=vec3(.025,.012,.021)+.31*tissue.rgb;
  colour=rock*(.37+.56*pore)+vec3(.057,.051,.076)*ice;
  colour+=vec3(.25,.083,.036)*sun*(.19+.81*pore);
  colour+=vec3(6.21,.77,.086)*heat*(.17+1.15*mantle+seam+.63*tissue.w);
  st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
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
  float gain=1.-.17*edge*(1.-smoothstep(.16,.6,fwidth(st.x)+fwidth(st.y)));
  gl_FragColor=vec4(gain*colour,1.);
}`;

export function MoonRemnant({age}:{age:number}){
  const {geometry,poses}=useShell(age);
  return <mesh geometry={geometry} quaternion={viewTilt} frustumCulled={false}>
    <shaderMaterial vertexShader={remnantVertex} fragmentShader={remnantPixel}
      uniforms={{poses:{value:poses}}} depthWrite depthTest fog={false}/>
  </mesh>;
}
