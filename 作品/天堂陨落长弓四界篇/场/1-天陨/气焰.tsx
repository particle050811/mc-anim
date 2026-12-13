// 取轨迹在这段快门内的两端，横向沿相机与速度的叉积展开。烟羽从碎块表面向外扩散，尾端比火头先冷却。
// 热噪声在喷流自己的空间中取样，移动相机时，亮斑仍附着在同一段航迹上。
import { useEffect,useMemo } from 'react';
import * as T from 'three';
import { useTurbulence } from './热云.tsx';
import type { V3 } from '@engine/core/坐标.ts';

export type Wake={head:V3;end:V3;width:number;heat:number;opacity:number;seed:number};
const vs=/* glsl */ `
attribute vec4 head,back,fuel;
varying vec4 offset;
varying vec2 factor;
void main(){
  vec3 a=(modelViewMatrix*vec4(head.xyz,1.)).xyz;
  vec3 b=(modelViewMatrix*vec4(back.xyz,1.)).xyz;
  vec3 v=b-a;
  vec3 axis=normalize(v);
  vec3 right=normalize(cross(b,a)+vec3(.0001,0.,0.));
  float across=position.x*2.;
  float u=position.y+.5;
  float w=head.w;
  vec3 p=mix(a,b,u)+right*across*w;
  p+=axis*w*(u-1.)*.42;
  offset=vec4(across,u,back.w,length(v)/w);
  factor=fuel.xy;
  gl_Position=projectionMatrix*vec4(p,1.);
}`;
const fs=/* glsl */ `
precision highp sampler3D;
uniform sampler3D vapour;
uniform float sec;
varying vec4 offset;
varying vec2 factor;
void main(){
  float u=offset.y,seed=offset.z;
  float w=.218+.62*sqrt(u)+.12*sin(6.1*u);
  vec3 p=vec3(seed+offset.x*.051,u*offset.w*.043-sec*.119,sec*.033+seed*.79);
  vec4 flow=textureLod(vapour,p*.72,0.);
  vec3 eddy=textureLod(vapour,1.91*p+.027*flow.bgr,0.).rgb;
  vec2 grain=textureLod(vapour,6.5*p+.074*eddy+.15*flow.rrb,0.).ra;
  float drift=(flow.r-.5)*.5+(.4-eddy.r)*.13;
  float v=abs(offset.x+drift*smoothstep(.0,.65,u))/w;
  float knots=flow.g*.4+eddy.g*.31+grain.y*.19+grain.x*.1;
  float crossSec=1.-smoothstep(.11,.59+knots*.53,v);
  float longSec=smoothstep(.0,.073,u)*(1.-smoothstep(.47,1.,u));
  float warm=1.-smoothstep(.072,.74,u);
  float t=clamp((.48*flow.a+.23*eddy.r+.22*grain.x+.07*grain.y)*1.22+.41*warm-.33*u-.32*v,.0,1.);
  float smoke=smoothstep(.18,.76,knots)*(1.-smoothstep(.51,.98,v));
  vec3 ember=mix(vec3(.036,.004,.006),vec3(1.61,.086,.009),smoothstep(.13,.61,t));
  ember=mix(ember,vec3(4.65,.79,.037),smoothstep(.51,.86,t));
  ember=mix(ember,vec3(6.39,3.24,.65),smoothstep(.81,1.,t));
  vec3 ash=mix(vec3(.017,.004,.009),vec3(.152,.042,.029),eddy.b*flow.b);
  vec3 ink=mix(ash,ember*factor.x,warm*crossSec);
  float alpha=longSec*factor.y*max(smoke*.81,crossSec*warm);
  gl_FragColor=vec4(ink,clamp(alpha,0.,.95));
}`;

function wakeBatch(steam:T.Data3DTexture,capacity:number){
  const plane=new T.PlaneGeometry(1,1);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',plane.getAttribute('position'));
  geometry.setIndex(plane.index);
  const make=(name:string)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,a);
    return a;
  };
  const start=make('head'),end=make('back'),fuel=make('fuel');
  const sec={value:0};
  const mat=new T.ShaderMaterial({
    uniforms:{sec,vapour:{value:steam}},vertexShader:vs,fragmentShader:fs,
    side:T.DoubleSide,depthWrite:false,transparent:true,
  });
  mat.forceSinglePass=true;
  function set(time:number,wakes:Wake[]){
    sec.value=time;
    let n=0;
    for(const item of wakes){
      if(item.opacity<.001)continue;
      start.setXYZW(n,...item.head,item.width);
      end.setXYZW(n,...item.end,item.seed);
      fuel.setXYZW(n,item.heat,item.opacity,0,0);
      n++;
    }
    start.needsUpdate=end.needsUpdate=fuel.needsUpdate=true;
    geometry.instanceCount=n;
  }
  return {geometry,mat,set,dispose:()=>{mat.dispose();geometry.dispose();}};
}
export function FireTrails({sec,wakes,limit}:{sec:number;wakes:Wake[];limit:number}){
  const steam=useTurbulence(),batch=useMemo(()=>wakeBatch(steam,limit),[steam,limit]);
  useEffect(()=>()=>batch.dispose(),[batch]);
  batch.set(sec,wakes);
  return <mesh geometry={batch.geometry} material={batch.mat} renderOrder={3} frustumCulled={false} dispose={null}/>;
}
