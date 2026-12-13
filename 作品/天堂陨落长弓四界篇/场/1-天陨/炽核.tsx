// 主镜、背视和地面仰望共用一团在三维空间膨胀的气体。每一条视线沿受压外壳积分辐射与消光，
// 炽热空腔在厚灰背后，岩屑从里面穿出。十字衍射和星芒在最后依据光源方位计算。
import { useTurbulence } from './热云.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { novaBearing, lightPeak, returnLight } from './耀变.ts';
import type { V3 } from '@engine/core/坐标.ts';
import * as T from 'three';
const vertex=/* glsl */`
uniform vec3 origin;
uniform float width;
varying vec3 ray;
varying vec3 toward;
varying float slope;
void main(){
  vec4 v=inverse(projectionMatrix)*vec4(position.xy,0.,1.);
  ray=v.xyz;
  #ifdef HORIZON_STAR
    toward=mat3(viewMatrix)*origin;
    slope=width;
    gl_Position=vec4(position.xy,.999999,1.);
  #else
    vec3 relative=(modelViewMatrix*vec4(origin,1.)).xyz;
    slope=width*length(modelMatrix[0].xyz)/max(.012,length(relative));
    toward=normalize(relative);
    gl_Position=vec4(position.xy,-.5,1.);
  #endif
}`;
const fragment=/* glsl */`
precision highp sampler3D;
uniform sampler3D plume;
uniform float age, intensity, burn, spin;
varying vec3 ray;
varying vec3 toward;
varying float slope;
const mat3 roll=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
vec4 billows(vec3 p){return textureLod(plume,p/64.+.51,0.);}
void main(){
  vec3 rd=normalize(ray), sun=normalize(toward);
  float face=dot(rd,sun);
  if(face<.095)discard;
  vec3 right=normalize(cross(vec3(0.,1.,0.),sun));
  vec3 up=cross(sun,right);
  vec2 uv=vec2(dot(rd,right),dot(rd,up))/max(.001,slope*face);
  float r=length(uv);
  if(r>3.1)discard;
  vec2 polar=uv/max(.0001,r);
  float a=spin*.16;
  vec2 zone=mat2(cos(a),-sin(a),sin(a),cos(a))*uv;
  vec3 beamDir=normalize(vec3(zone,1.83));
  // 屏幕外沿的漫射由太阳和尘幕提供。球内以由近及远的顺序采样，气团背后的冷空洞才能保留。
  float trans=1.;
  vec3 light=vec3(0.);
  if(r<1.31){
    vec3 mid=vec3(zone,0.);
    mid-=dot(mid,beamDir)*beamDir;
    float lengthZ=sqrt(max(.001,1.18-dot(mid,mid)));
    float stepSize=2.*lengthZ/float(CELLS);
    float jitter=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    vec3 p=mid-beamDir*(lengthZ-stepSize*(.33+.33*jitter));
    vec3 motion=vec3(.16,-.52,.21)*spin;
    float body=0.;
    for(int i=0;i<CELLS;i++){
      float s=length(p);
      float flareShape=billows(p/max(s,.02)*3.12+motion*.21).x-.5;
      vec3 u=p*(3.98+1.15*spin);
      vec3 q=roll*u+motion;
      vec4 wide=billows(u+motion*.53+11.73);
      vec3 broad=wide.xyz-.5;
      vec4 patchA=billows(q*1.79+broad*.97);
      vec3 fold=patchA.gba-.5;
      vec3 curls=(roll*q)*3.03+1.65*broad+.95*fold-motion;
      vec4 patchB=billows(curls);
      vec4 small=billows(roll*curls*2.21+.93*fold+.47*patchB.rga+motion*.43);
      float fine=billows(curls*5.64+2.*broad+.45*small.rgb).g;
      float f=.39*wide.r+.25*patchA.r+.195*patchB.b+.12*small.a+.045*fine;
      float wrinkle=abs(f-.487)*2.;
      float rim=1.-smoothstep(.015,.155,abs(.64*patchB.g+.36*small.b-.52));
      float rag=1.08*(f-.501)+.12*(patchA.b-.5);
      float radial=s+rag+.19*(wide.b-.5)+.44*flareShape;
      float shell=1.-smoothstep(.041,.287,abs(radial-(.684+.092*spin)));
      float tongues=smoothstep(.23,.91,patchA.r*.59+patchB.r*.34+.19*small.r);
      float matter=(shell*(.27+1.45*tongues)+.67*smoothstep(.48,.76,f))*(1.-smoothstep(.82,1.085,s));
      float heat=1.04-radial*.925+.24*rim+.43*(small.a-.5)+.52*(patchB.g-.5)+.11*wrinkle;
      heat=clamp(heat-.30*(1.-burn),0.,1.);
      vec3 fire=mix(vec3(.037,.00094,.00053),vec3(.36,.013,.0006),smoothstep(.02,.42,heat));
      fire=mix(fire,vec3(2.14,.203,.002),smoothstep(.357,.661,heat));
      fire=mix(fire,vec3(6.6,2.8,.047),smoothstep(.575,.832,heat));
      fire=mix(fire,vec3(9.,7.56,3.09),smoothstep(.84,.99,heat));
      float plumeOpacity=1.-exp(-matter*stepSize*(6.37+3.62*rim));
      float hot=pow(max(0.,.91-radial),3.)*.52;
      light+=trans*plumeOpacity*fire*(.51+.82*tongues+.11*fine+hot);
      trans*=1.-plumeOpacity;
      body+=matter*stepSize;
      p+=beamDir*stepSize;
      if(trans<.009)break;
    }
    light+=vec3(.42,.023,.0012)*trans*smoothstep(.01,.52,body);
  }
  float crossMask=exp(-abs(uv.x)*179.-abs(uv.y)*3.9)+exp(-abs(uv.y)*156.-abs(uv.x)*2.79);
  float diffraction=exp(-abs(uv.y)*421.-abs(uv.x)*1.24)+.69*exp(-abs(uv.x)*366.-abs(uv.y)*2.31);
  vec3 direction=vec3(polar,spin*.17);
  float veins=billows(direction*14.4).r*.62+billows(direction*40.).g*.32+.21*billows(direction*98.).b;
  float shafts=pow(clamp(veins,0.,1.),4.)*(1.14+.43*billows(vec3(zone*14.,age)).g);
  float rays=exp(-r*2.16)*(.84*shafts+.026)+exp(-r*1.56)*.031;
  float disk=exp(-57.*r*r)+.042*exp(-r*3.75);
  float glare=1./(.056+429.*r*r);
  float veil=exp(-max(0.,r-.37)*2.65);
  vec3 energy=light*burn;
  energy+=vec3(1.61,.678,.042)*(disk*1.67+(.079+shafts*.72)*veil*.24);
  energy+=vec3(2.28,1.32,.324)*rays;
  energy+=vec3(1.,.89,.64)*(.72*glare+3.85*crossMask+3.76*diffraction+.73*exp(-43.*r*r))*(.36+.64*burn);
  energy+=vec3(2.92,2.35,1.79)*exp(-112.*r*r);
  float opacity=(1.-trans)*.91+disk*.77;
  #ifdef HORIZON_STAR
    energy+=vec3(1.16,.34,.033)*(.105+1.03*shafts)*exp(-r*1.49);
    energy*=smoothstep(-.15,.11,rd.y+.45);
    opacity*=.88;
  #endif
  #ifdef REVERSE_STAR
    energy*=.73;
    opacity*=.68;
  #endif
  float strength=intensity*(1.-smoothstep(2.48,3.1,r));
  gl_FragColor=vec4(energy*strength,min(.964,opacity)*strength);
}`;

type Prop={view:'moon'|'reverse'|'ground';age:number;center?:V3};
export function Plasma({view,age,center}:Prop){
  const plume=useTurbulence();
  const sky=view==='ground';
  const t=sky?age-lightPeak:age;
  const intensity=sky?returnLight(age):smoothstep(.005,.095,t)*(1-smoothstep(.403,1.36,t));
  if(intensity<.001)return null;
  const u=sky?.48*smoothstep(-.93,.043,t)+.94*Math.max(0,t):Math.max(0,t);
  const width=sky?.024+.49*smoothstep(-.74,.078,t)+.29*smoothstep(.0,.67,t):
    .08+7.81*(1-Math.exp(-2.11*u));
  const burn=sky?.64+.36*intensity:1.-.76*smoothstep(.51,1.29,t);
  return <mesh frustumCulled={false} renderOrder={sky?-40:view==='reverse'?3:7}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial defines={{CELLS:sky?24:32,...(sky?{HORIZON_STAR:1}:view==='reverse'?{REVERSE_STAR:1}:{})}}
      transparent depthWrite={false} depthTest={sky} toneMapped={false}
      blending={T.CustomBlending} blendSrc={T.OneFactor} blendDst={T.OneMinusSrcAlphaFactor}
      uniforms={{plume:{value:plume},origin:{value:new T.Vector3(...(sky?novaBearing:center??[0,0,0]))},
        age:{value:u},intensity:{value:intensity},width:{value:width},burn:{value:burn},
        spin:{value:1.-Math.exp(-2.39*u)}}}
      vertexShader={vertex} fragmentShader={fragment}/>
  </mesh>;
}
