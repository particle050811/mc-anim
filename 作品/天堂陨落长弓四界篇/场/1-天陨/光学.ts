// 先在原始 HDR 和多重采样深度上做镜头处理，最后才交给泛光压高光。装配台的像素字独立叠在镜头外面。
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as T from 'three';

export type Optics={
  focus?:number; iris?:number; shutter?:number; falloff?:number;
  centre?:[number,number];
};
const vertex=/* glsl */`
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const film=/* glsl */`
uniform sampler2D tDiffuse,zBuffer;
uniform vec2 clipRange,origin;
uniform float focus,iris,shutter,falloff;
varying vec2 vUv;
float depthAt(vec2 p){
  float z=texture2D(zBuffer,p).r;
  return clipRange.x/(1.-z+z*clipRange.x/clipRange.y);
}
vec3 filmAt(vec2 p){
  vec3 c=texture2D(tDiffuse,p).rgb;
  if(iris>0.){
    float z=depthAt(p);
    // 眼睛、手背、发梢、上下两端共用焦内范围。只对明显靠后的草地和远树林化开树叶的细碎亮斑。
    float farBlur=smoothstep(.62,4.9,z-focus);
    float radius=iris*farBlur;
    if(radius>.00005){
      vec2 axis=vec2(.997,.076);
      vec3 sum=c*1.75;
      float weight=1.75;
      for(int i=0;i<18;i++){
        float t=(float(i)+.42)/18.;
        vec2 uv=p+axis*sqrt(t)*vec2(.5625,1.)*radius;
        float d=depthAt(uv);
        float w=smoothstep(.54,1.36,d-focus)*(1.-.38*t);
        sum+=texture2D(tDiffuse,uv).rgb*w;
        weight+=w;
        axis=mat2(-.737368,.67549,-.67549,-.737368)*axis;
      }
      float clearLight=smoothstep(.69,1.92,max(max(c.r,c.g),c.b));
      c=mix(sum/weight,c,clearLight*.6);
    }
  }
  return c;
}
void main(){
  vec2 uv=vUv;
  vec2 e=uv-.5;
  vec3 c=filmAt(uv);
  // 在撞击和极速变焦的一瞬拉开离轴运动，中心的眼睛、箭尖和断面仍然锐利。
  vec2 d=(uv-origin)*shutter;
  if(abs(shutter)>.0003){
    vec3 sum=c*2.4;
    float w=2.4;
    for(int i=1;i<9;i++){
      float t=float(i)/8.;
      vec2 p=uv+d*t;
      float k=(1.07-t)*.77;
      sum+=texture2D(tDiffuse,p).rgb*k;
      w+=k;
    }
    c=sum/w;
  }
  float v=dot(e*vec2(1.16,1.),e*vec2(1.16,1.));
  float edge=1.-falloff*smoothstep(.021,.67,v);
  gl_FragColor=vec4(c*edge,1.);
}`;

export function createOptics(){
  const pass=new ShaderPass({
    vertexShader:vertex,fragmentShader:film,
    uniforms:{
      tDiffuse:{value:null},zBuffer:{value:null},clipRange:{value:new T.Vector2()},
      focus:{value:0},iris:{value:0},shutter:{value:0},falloff:{value:0},origin:{value:new T.Vector2()},
    },
  });
  const u=pass.uniforms;
  const prepare=(target:T.WebGLRenderTarget,camera:T.PerspectiveCamera,settings:Optics)=>{
    u.zBuffer.value=target.depthTexture;
    u.clipRange.value.set(camera.near,camera.far);
    u.focus.value=settings.focus??0;
    u.iris.value=settings.iris??0;
    u.shutter.value=settings.shutter??0;
    u.falloff.value=settings.falloff??.45;
    u.origin.value.set(...(settings.centre??[.5,.5]));
  };
  return {pass,prepare};
}
