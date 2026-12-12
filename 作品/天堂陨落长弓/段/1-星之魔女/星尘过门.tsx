import { space } from '../../场/1-天陨/星幕.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { apertureDistance } from './机位.ts';

// 沿视锥在弓背后隔开一层星尘。弓身、手和前景可以穿过它，弓弦扫过处先透出真实林地。
const vertex=/* glsl */ `
varying vec2 p;
uniform float depth;
void main(){
  p=position.xy*vec2(1.77777778,1.);
  vec4 clip=projectionMatrix*vec4(0.,0.,-depth,1.);
  gl_Position=vec4(position.xy,clip.z/clip.w,1.);
}`;
const fragment=space+/* glsl */ `
varying vec2 p;
uniform float sec,reveal;
void main(){
  vec2 a=p+vec2(.485,-.04), drift=vec2(sec*.039,.017*sec);
  vec2 v=mat2(.772,-.636,.636,.772)*a;
  float eddy=dust(v*1.7+drift+4.99)-.48;
  float film=dust(v*vec2(1.44,3.7)-drift+3.72*eddy);
  float chasm=v.y+.21*v.x*v.x+eddy*.65;
  float feather=exp(-abs(chasm-.063)*3.4);
  float rim=exp(-length(a-vec2(.0,-.09))*1.67);
  float strip=pow(max(.0,film),2.34);
  vec3 hue=mix(vec3(.17,.021,.29),vec3(.007,.248,.43),smoothstep(-.46,.29,v.x+film-.5));
  vec3 nebula=vec3(.0016,.0009,.0053)+hue*(strip*feather*1.17+rim*.128);
  nebula+=vec3(.42,.092,.034)*strip*exp(-abs(.39+chasm+.39*v.x)*6.4);
  nebula+=vec3(.021,.095,.117)*rim*rim;
  nebula+=vec3(.41,.64,1.)*(stars(v*36.+drift,.043)+.58*stars(v*114.+drift*2.,.051));
  float front=dot(p,vec2(.381,.384))+.32+.22*eddy+.218*film;
  float opening=smoothstep(front-1.27,front+.27,-.78+2.4*reveal);
  float edge=4.*opening*(1.-opening);
  nebula=mix(vec3(.00091,.00030,.00304),nebula,smoothstep(5.25,5.91,sec));
  nebula+=vec3(.18,.037,.059)*edge*(.29+.71*film)*smoothstep(6.2,7.92,sec);
  gl_FragColor=vec4(nebula,1.-opening*smoothstep(6.65,8.6,sec));
}`;

export function Stardust({time}:{time:number}){
  const reveal=smoothstep(6.74,8.58,time);
  if(time>8.7)return null;
  return <mesh frustumCulled={false} renderOrder={11}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial transparent depthWrite={false} vertexShader={vertex} fragmentShader={fragment}
      uniforms={{depth:{value:apertureDistance+.51},reveal:{value:reveal},sec:{value:time}}}/>
  </mesh>;
}
