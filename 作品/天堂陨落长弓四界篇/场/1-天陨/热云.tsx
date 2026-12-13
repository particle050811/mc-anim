import * as T from 'three';
import { useEffect, useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';

// 燃烧区共享一团可重复取样的三维噪声。随膨胀反向追溯局部坐标，喷发时卷起的纹路会留在原来的气团上。
function makeTurbulence(){
  const n=64, random=mulberry32(721942);
  const bytes=new Uint8Array(n*n*n*4);
  for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(random()*256);
  const tex=new T.Data3DTexture(bytes,n,n,n);
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.needsUpdate=true;
  return tex;
}
let turbulence: T.Data3DTexture | undefined;
let consumers=0;
export function useTurbulence(){
  const tex=turbulence??=makeTurbulence();
  useEffect(()=>{
    consumers++;
    return ()=>{if(--consumers===0){tex.dispose();turbulence=undefined;}};
  },[tex]);
  return tex;
}

const vertex=/* glsl */ `
varying vec3 eye,vector;
varying vec4 zRow,wRow;
void main(){
  mat4 clip=projectionMatrix*modelViewMatrix;
  vec4 p=clip*vec4(position,1.);
  zRow=vec4(clip[0].z,clip[1].z,clip[2].z,clip[3].z);
  wRow=vec4(clip[0].w,clip[1].w,clip[2].w,clip[3].w);
  eye=inverse(modelViewMatrix)[3].xyz;
  vector=position-eye;
  gl_Position=p;
}`;

const gas=/* glsl */ `
precision highp sampler3D;
varying vec3 eye,vector;
varying vec4 zRow,wRow;
uniform sampler3D vapour;
uniform float t, phase, density, mass, ignition;
uniform vec3 coal, fire, plasma;
uniform vec4 incident;
vec4 curl(vec3 p){return textureLod(vapour,p,0.);}
float plume(vec3 p, float r) {
  vec3 q=p;
  q.z+=.088*t;
  q.y-=.33*t*ignition;
  vec3 wind=vec3(.17,-.27,.21)*t;
  vec4 displacement=curl((q*2.78+wind+phase)/64.);
  vec3 warp=(displacement.gba-.5)*.27;
  vec3 coord=(q+warp)*.073;
  vec4 strata=curl(coord-vec3(t*.003,t*.008,-.19));
  float fine=curl(coord*4.53+warp*.21+.2).b;
  float f=.46*displacement.r+.32*strata.r+.14*fine+.08*curl(coord*11.9+.43*warp).g;
  // 由爆心出发的喷流沿低密度的方向窜出，前方形成翻卷、镂空的焰冠。
  float channel=curl(p/max(r,.05)*.064+vec3(phase*.3,.209,.03)).a;
  float jets=.36*smoothstep(.5,.93,channel);
  return f+.42*jets+(1.-r)*.83-.52+.055*sin(strata.b*9.+t*4.);
}
void main(){
  vec3 ray=normalize(vector);
  float a=dot(eye,ray);
  float b=1.0-dot(eye,eye)+a*a;
  if(b<=0.)discard;
  float halfSpan=sqrt(b);
  float start=max(.0,-a-halfSpan), finish=-a+halfSpan;
  if(finish<=start)discard;
  float stride=(finish-start)/float(STEPS);
  // 固定像素抖动只打散步进带，不能按帧变成胶片噪点。
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 light=vec3(0.);
  float opacity=0., weight=0.;
  float hot=1.-smoothstep(.11,.77,t);
  float shock=smoothstep(.04,.44,t);
  for(int i=0;i<STEPS;i++){
    float u=start+stride*(float(i)+.32+jitter*.36);
    vec3 q=eye+u*ray;
    float r=length(q);
    float field=plume(q,r);
    float shell=field-.29-.20*smoothstep(.53,.99,t);
    float fuel=smoothstep(-.075,.23,shell)*(1.-smoothstep(.79,.998,r));
    if(fuel<.002)continue;
    float thread=curl(q*.49+vec3(.2,t*.031,.88)).a;
    float temp=(field+.085*thread)*1.47+.38*hot-.46*t-.19;
    vec3 tint=mix(coal,fire,smoothstep(.067,.61,temp));
    tint=mix(tint,plasma,smoothstep(.61,1.13,temp));
    float lip=exp(-abs(shell-.041)*12.);
    tint+=fire*(.15+1.8*hot)*lip*thread*thread;
    tint*=mix(.76,1.13,thread)*(.49+.99*hot);
    if(incident.w>0.){
      // 悬在树冠上的尘烟从向日侧透光，厚芯仍压住后方天空。仅地面再入段传入光强。
      float depthToSun=dot(q,incident.xyz);
      float rim=exp(-8.*max(0.,shell-.111));
      float glare=(.24+.76*smoothstep(-.26,.76,depthToSun))*(.28+1.26*rim);
      tint+=vec3(2.17,1.03,.29)*incident.w*glare;
    }
    float sampleWeight=(1.-opacity)*(1.-exp(-fuel*stride*mass*(2.35+shock*2.9)));
    light+=sampleWeight*tint;
    opacity+=sampleWeight;
    weight+=u*sampleWeight;
    if(opacity>.988)break;
  }
  if(opacity<.007)discard;
  // 用有密度的那一截，而不是外包盒的背面写出深度。冷壳能越过焰心，近处碎岩不会被整团火覆盖。
  vec4 at=vec4(eye+ray*(weight/opacity),1.);
  gl_FragDepth=.5+.5*dot(zRow,at)/max(.0001,dot(wRow,at));
  gl_FragColor=vec4(light/opacity,clamp(opacity*density,.0,1.));
}`;

const sphere = new T.SphereGeometry(1.012,32,20);
export function HotCloud({at,size,turn=[0,0,0],time,opacity,seed,colors,up=0,steps=28,mass=1,sun,exposure=0}:{
  at:V3;size:V3;turn?:V3;time:number;opacity:number;seed:number;colors:readonly [V3,V3,V3];up?:number;steps?:number;mass?:number;sun?:V3;exposure?:number;
}){
  const tex=useTurbulence();
  const shader=useMemo(()=>new T.ShaderMaterial({
    vertexShader:vertex, fragmentShader:gas, transparent:true, depthTest:true, depthWrite:false,
    side:T.BackSide,defines:{STEPS:steps},
    uniforms:{vapour:{value:tex},phase:{value:seed},ignition:{value:up},t:{value:0},mass:{value:mass},
      incident:{value:new T.Vector4(0,0,0,0)},density:{value:0},coal:{value:colors[0]},fire:{value:colors[1]},plasma:{value:colors[2]}},
  }),[tex,seed,up,colors,mass,steps]);
  useEffect(()=>()=>shader.dispose(),[shader]);
  shader.uniforms.t.value=time;
  shader.uniforms.density.value=opacity;
  shader.uniforms.incident.value.set(sun?.[0]??0,sun?.[1]??0,sun?.[2]??0,exposure);
  if(opacity<.003)return null;
  return <mesh geometry={sphere} material={shader} position={at} scale={size} rotation={turn}
    frustumCulled={false} renderOrder={4} dispose={null}/>;
}

// 圆盘上只保留被压缩的薄层，不把整圈涂成实体。相机越过盘面时两侧仍能互相遮挡。
export function ShockFront({at,size,turn,color,opacity,phase}:{
  at:V3;size:V3;turn:V3;color:V3;opacity:number;phase:number;
}){
  const tex=useTurbulence();
  const shader=useMemo(()=>new T.ShaderMaterial({
    vertexShader:`
      varying vec3 p;
      void main(){
        p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      precision highp sampler3D;
      varying vec3 p;
      uniform sampler3D vapour;
      uniform vec3 tint;
      uniform float alpha, clock;
      void main(){
        float radius=length(p.xy);
        vec3 samplePt=vec3(p.xy/max(radius,.001),clock*.061);
        vec3 cells=textureLod(vapour,samplePt*.22+.314,0.).rgb;
        float split=textureLod(vapour,samplePt*1.23+.58,0.).r;
        float teeth=textureLod(vapour,samplePt*5.6,0.).r;
        float n=cells.r*.74+split*.20+teeth*.06;
        float delta=.849+.056*n-radius;
        float band=abs(delta);
        float lens=max(.002,fwidth(delta));
        float white=exp(-band/max(.003,lens));
        float trail=smoothstep(-.06,.005,delta)*(1.-smoothstep(.01,.225,delta));
        float dust=textureLod(vapour,p*2.1+cells*.23,0.).b;
        float pulse=exp(-band*36.)+trail*dust*4.*smoothstep(.41,.86,n);
        gl_FragColor=vec4(tint*(.29*pulse+white)+vec3(1.94,1.77,1.51)*white,alpha*(.065+n*n));
      }`, transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
      uniforms:{vapour:{value:tex},tint:{value:new T.Vector3()},clock:{value:0},alpha:{value:0}},
  }),[tex]);
  useEffect(()=>()=>shader.dispose(),[shader]);
  shader.uniforms.tint.value.set(...color);
  shader.uniforms.clock.value=phase;
  shader.uniforms.alpha.value=opacity;
  return <mesh position={at} rotation={turn} scale={size} material={shader} renderOrder={8}>
    <ringGeometry args={[.56,1,160]}/>
  </mesh>;
}
