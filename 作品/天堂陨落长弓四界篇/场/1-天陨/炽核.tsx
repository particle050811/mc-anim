// 月心只在张开的壳缝里可见。真实球面的白核写入深度，外层热气沿月心局部视线积分。
// 对面和地面只见已经冷却的月壳，不能用同一张高亮图案再演一次爆发。
import * as T from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { HotCloud } from './热云.tsx';

const vertex=/* glsl */`
uniform float clock;
varying float face,layer;
void main(){
  vec3 p=position;
  float shear=dot(p,vec3(4.3,6.1,1.4));
  float q=sin(13.*p.z+shear*.72+3.8*clock)*cos(6.*p.x+3.1*p.y-clock*2.);
  float roll=sin(shear-clock*3.8+q)*cos(p.x*9.1-.63*clock);
  vec4 v=modelViewMatrix*vec4(p*(1.+.113*roll+.078*q),1.);
  face=max(.0,dot(normalize(normalMatrix*normal),normalize(-v.xyz)));
  layer=.53+.26*roll+.21*q;
  gl_Position=projectionMatrix*v;
}`;
const pixel=/* glsl */`
uniform float charge;
varying float face,layer;
void main(){
  float rim=1.-smoothstep(.12,.73,face+.15*layer);
  vec3 fire=mix(vec3(7.8,6.42,3.96),vec3(2.56,.54,.086),rim);
  fire+=vec3(.97,1.28,2.16)*smoothstep(.36,.94,layer)*face;
  gl_FragColor=vec4(fire*charge,1.);
}`;

// 方壳越过眼前时只剩岩块断面。热核的大小由月体尺寸决定，和屏幕分辨率无关。
export function coreRadius(age:number){
  const rise=smoothstep(.019,.18,age);
  return (.017+.123*rise+.042*Math.exp(-(((age-.47)/.081)**2)))*(1-smoothstep(.58,1.38,age));
}

export function Plasma({view,age,center=[0,0,0]}:{view:'moon'|'reverse'|'ground';age:number;center?:V3}){
  if(view!=='moon'||age<0||age>=1.39)return null;
  const radius=coreRadius(age);
  const charge=smoothstep(.001,.053,age)*(1-smoothstep(.46,1.3,age));
  if(charge<=.001||radius<=.0001)return null;
  const glow=.088+.37*(1-Math.exp(-6.1*age));
  const thin=.24+.52*Math.exp(-(((age-.26)/.24)**2));
  return <>
    <mesh position={center} scale={radius} frustumCulled={false}>
      <sphereGeometry args={[1,44,28]}/>
      <shaderMaterial vertexShader={vertex} fragmentShader={pixel} depthTest depthWrite
        uniforms={{clock:{value:age},charge:{value:charge}}}/>
    </mesh>
    <HotCloud at={center} size={[glow,.83*glow,.91*glow]} turn={[.13,.2,.64]}
      seed={5.38} steps={16} time={age*.77} opacity={charge*thin} mass={.78}
      colors={[[.058,.006,.012],[2.81,.379,.045],[4.35,2.26,.65]]}/>
  </>;
}
