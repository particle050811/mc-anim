import { space } from '../../场/1-天陨/星幕.tsx';

// 在成弓前保留炉台的黑场。最后一个星空帧用完整弓身压住下一个画面。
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
uniform float sec;
void main(){
  vec2 a=p+vec2(.017,-.04), drift=vec2(sec*.039,.017*sec);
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
  gl_FragColor=vec4(mix(vec3(.00091,.00030,.00304),nebula,smoothstep(5.25,5.69,sec)),1.);
}`;

export function Stardust({time}:{time:number}){
  return <mesh frustumCulled={false} renderOrder={-50}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial depthWrite={false} vertexShader={vertex} fragmentShader={fragment}
      uniforms={{depth:{value:4.5},sec:{value:time}}}/>
  </mesh>;
}
