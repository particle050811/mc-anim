// 悬浮在寄巢层上方的暗红尘埃。斜看月缘时光程更长，正视时仍能辨认分级地形和裸岩。
// 贯入时从近端掀开，主裂前后退散，余下物质由已有的抛射尘幕接续。
import * as T from 'three';
import { contact, halfSide, rupture } from '../轨道.ts';
import { incident, seat } from './造型.ts';

const vertex=/* glsl */`
varying vec3 eye,ray;
varying vec4 clipZ,clipW;
void main(){
  mat4 clip=projectionMatrix*modelViewMatrix;
  eye=inverse(modelViewMatrix)[3].xyz;
  ray=position-eye;
  clipZ=vec4(clip[0].z,clip[1].z,clip[2].z,clip[3].z);
  clipW=vec4(clip[0].w,clip[1].w,clip[2].w,clip[3].w);
  gl_Position=clip*vec4(position,1.);
}`;

const fragment=/* glsl */`
precision highp sampler3D;
uniform sampler3D vapour;
uniform float hit,age,sec;
uniform vec3 entry,axis;
varying vec3 eye,ray;
varying vec4 clipZ,clipW;
float enter(vec3 inv,float width){
  vec3 a=-eye*inv-abs(inv)*width;
  return max(max(a.x,a.y),a.z);
}
float leave(vec3 inv,float width){
  vec3 a=-eye*inv+abs(inv)*width;
  return min(min(a.x,a.y),a.z);
}
vec4 sampleField(vec3 p){return textureLod(vapour,p/64.,0.);}
void main(){
  vec3 d=normalize(ray),inv=1./d;
  float lo=length(ray),hi=leave(inv,.991);
  float rock=enter(inv,.814);
  if(rock<leave(inv,.814))hi=min(hi,rock);
  if(hi<=lo)discard;
  float stride=(hi-lo)/20.;
  float alpha=0.,mass=0.;
  vec3 scattering=vec3(0.);
  vec3 sun=normalize(vec3(-.89,.71,-.07));
  for(int i=0;i<20;i++){
    float dist=lo+(float(i)+.5)*stride;
    vec3 p=eye+d*dist;
    vec3 r=abs(p);
    float h=max(max(r.x,r.y),r.z)-${halfSide};
    vec3 diff=p-entry;
    float delay=hit-.08*dot(diff,axis)-length(diff-axis*dot(diff,axis))*.242;
    float blown=smoothstep(.0,.182,delay);
    h-=.082*blown;
    if(h<.006||h>.163)continue;
    vec3 q=p+vec3(.009,-.003,.0038)*sec;
    vec4 ridge=sampleField(q*4.7+vec3(2.7,8.,1.6));
    vec4 wind=sampleField(q*vec3(11.,21.,14.)+2.16*(ridge.xyz-.5));
    vec4 fine=sampleField(floor(q*380.)*.126+2.17*wind.gba);
    float base=.021+.047*ridge.y+.012*(wind.w-.5);
    float band=exp(-abs(h-base)*69.);
    float roll=.38*ridge.w+.39*wind.y+.23*fine.x;
    float layer=smoothstep(.443,.767,roll)*band;
    float thin=exp(-max(0.,h-.017)*41.)*smoothstep(.005,.02,h);
    float lit=smoothstep(-.42,.91,dot(normalize(p),sun));
    float opacity=(8.3*layer+.92*thin)*stride*(1.-.95*blown);
    vec3 c=mix(vec3(.049,.028,.093),vec3(.48,.072,.024),lit);
    c+=vec3(.82,.225,.082)*lit*lit*layer*roll;
    c+=vec3(.24,.12,.047)*fine.z*layer;
    c+=vec3(.34,.091,.012)*blown;
    float k=(1.-alpha)*(1.-exp(-opacity));
    scattering+=k*c;
    mass+=k*dist;
    alpha+=k;
  }
  if(alpha<.001)discard;
  vec4 p=vec4(eye+d*(mass/alpha),1.);
  gl_FragDepth=.5+.5*dot(clipZ,p)/dot(clipW,p);
  gl_FragColor=vec4(scattering/alpha,alpha*(1.-smoothstep(-.059,.098,age)));
}`;

export function Exosphere({attitude,sec,vapour}:{attitude:T.Quaternion;sec:number;vapour:T.Data3DTexture}) {
  return <mesh quaternion={attitude} renderOrder={1} frustumCulled={false}>
    <boxGeometry args={[1.982,1.982,1.982]}/>
    <shaderMaterial vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false}
      uniforms={{hit:{value:sec-contact},age:{value:sec-rupture},sec:{value:sec},
        vapour:{value:vapour},entry:{value:seat},axis:{value:incident}}}/>
  </mesh>;
}
