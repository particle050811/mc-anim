// 一次提交固定世界落点的光束。计数、视锥与世界轨迹由场提供，颜色只决定远近冷暖。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { endRainFrame, rainStride } from '../../场/1-天陨/末地视场.ts';

function makeRain(sec:number){
  const frame=endRainFrame(sec);
  const mesh=new T.InstancedBufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  mesh.setIndex([0,1,2,0,2,3]);
  const stream=new T.InstancedInterleavedBuffer(frame.data,rainStride,1);
  mesh.setAttribute('site',new T.InterleavedBufferAttribute(stream,4,0));
  mesh.setAttribute('style',new T.InterleavedBufferAttribute(stream,4,4));
  mesh.setAttribute('wind',new T.InterleavedBufferAttribute(stream,2,8));
  mesh.instanceCount=frame.count;
  mesh.userData={required:frame.required,represented:frame.represented,lead:frame.lead};
  return {mesh,halfView:frame.halfView,distant:frame.distant};
}

const vertex=/* glsl */ `
attribute vec4 site,style;
attribute vec2 wind;
uniform float halfView,distant;
varying vec2 uvRay;
varying vec3 hue;
varying float power,spanPx;
void main(){
  vec3 direction=vec3(wind.x,1.,wind.y);
  vec3 source=vec3(site.x,0.,site.y);
  vec4 a=modelViewMatrix*vec4(source+direction*site.z,1.);
  vec4 b=modelViewMatrix*vec4(source+direction*site.w,1.);
  vec2 delta=b.xy*(-a.z)-a.xy*(-b.z);
  float span=length(delta);
  vec2 tangent=span>.001?delta/span:vec2(0.,1.);
  vec2 normal=vec2(-tangent.y,tangent.x);
  // 以 720 行为基准，实际宽度跟投影矩阵。轴向接近正俯视时保留一个亮头而非退化为零宽三角形。
  float reach=span*360./(halfView*a.z*b.z);
  float width=style.y;
  float lengthPx=max(reach,1.36*width);
  spanPx=lengthPx;
  // 原亮头与主光段的像素长度不变。只延长末梢，群箭投影越密，附尾就越短越淡。
  float extra=mix(.64,.13,distant);
  float u=position.y*(lengthPx*(1.+extra)+width)-width;
  vec4 p=mix(a,b,clamp(u/max(.0001,reach),0.,1.));
  float offset=u-clamp(u,0.,reach);
  p.xy+=(normal*position.x*width+tangent*offset)*(-p.z)*halfView/360.;
  gl_Position=projectionMatrix*p;
  uvRay=vec2(position.x,u/lengthPx);
  // 长光束按笔迹长度分摊总光通量。远方长尾保留轮廓，高权重光束不会整片过曝。
  float energy=sqrt(style.w/(style.w+15.));
  float trail=1./sqrt(1.+.018*lengthPx);
  power=style.z*(.94+.38*energy)*trail;
  float shade=floor(style.x);
  float sweep=fract(style.x)*4.;
  hue=shade<.5?vec3(.23,1.12,2.24):shade<1.5?vec3(2.24,1.09,.34):vec3(.79,.55,2.11);
  vec3 sky=mix(vec3(.072,1.39,1.83),vec3(.24,.62,2.04),smoothstep(.03,.49,sweep));
  sky=mix(sky,vec3(1.88,.19,1.24),smoothstep(.49,.97,sweep));
  sky=mix(sky,vec3(2.28,1.06,.23),smoothstep(1.01,1.72,sweep));
  hue=mix(hue,sky,distant);
}`;

const fragment=/* glsl */ `
uniform float distant;
varying vec2 uvRay;
varying vec3 hue;
varying float power,spanPx;
void main(){
  float y=uvRay.y;
  float x=uvRay.x;
  float head=exp(-8.*x*x-510.*y*y);
  float filament=exp(-6.7*x*x);
  float aura=exp(-3.2*x*x);
  float fade=pow(clamp(1.-y,0.,1.),2.25)*smoothstep(-.045,.0,y);
  vec3 light=hue*(.71*filament+.18*aura)*fade+vec3(1.22,1.18,1.28)*head*(1.-.48*distant);
  // 高空短迹按绝对像素长保留圆头和渐宽柔光，避免把每束压成同样粗细的白针。
  float along=y*spanPx;
  float bead=exp(-4.6*x*x-1.25*along*along);
  float haze=exp(-2.9*x*x-.42*along*along);
  vec3 streak=hue*(.43*filament+.19*aura)*fade;
  streak+=hue*(.53*bead+.19*haze)+vec3(.46,.57,.63)*bead;
  float extra=mix(.64,.13,distant);
  float plume=smoothstep(.22,.65,y)*(1.-smoothstep(.69,1.+extra,y));
  vec3 tip=hue*exp(-12.*x*x)*mix(.21,.043,distant)*plume;
  gl_FragColor=vec4((mix(light,streak,distant)+tip)*power,1.);
}`;

export function Inbound({sec}:{sec:number}){
  const {mesh,halfView,distant}=useMemo(()=>makeRain(sec),[sec]);
  useEffect(()=>()=>mesh.dispose(),[mesh]);
  if(mesh.instanceCount===0)return null;
  return <mesh geometry={mesh} frustumCulled={false} renderOrder={8}>
    <shaderMaterial transparent depthWrite={false} blending={T.AdditiveBlending} side={T.DoubleSide} forceSinglePass
      uniforms={{halfView:{value:halfView},distant:{value:distant}}} vertexShader={vertex} fragmentShader={fragment}/>
  </mesh>;
}
