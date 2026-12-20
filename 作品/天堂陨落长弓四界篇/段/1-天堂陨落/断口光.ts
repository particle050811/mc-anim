// 只给被击穿的岩层换运动和断口光。原始材质仍从天境群岛的格坐标采样，纹理不会随石块的转动滑移。
import * as T from 'three';
import { faultGLSL, faultMask } from './裂隙.ts';
import { rockShadow, shadowGLSL } from './岩影.ts';
import { slabMotion } from '../../场/1-天陨/天境崩解.ts';

const motion = /* glsl */ `
attribute vec4 site,extent,parcel;
uniform highp sampler2D poses;
uniform float skyTime;
varying vec4 fracture;
varying vec3 rockPoint;
vec3 turnRock(vec4 q,vec3 p){
  return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
vec3 islandMotion(inout vec3 face,out float heat){
  int id=int(parcel.x+.5);
  ivec2 index=ivec2(3*(id%128),id/128);
  vec4 spin=texelFetch(poses,index,0);
  vec4 drift=texelFetch(poses,index+ivec2(1,0),0);
  vec2 clock=texelFetch(poses,index+ivec2(2,0),0).xy;
  vec3 local=position*extent.xyz;
  // 保留原来交叉草叶的两个平面，根部和所在岩块同转。
  if(extent.w==5.){
    if(abs(normal.y)>.5)local=vec3(0.);
    else if(abs(normal.z)>.5)local.z=-local.x;
    else local.x=local.z;
  }
  vec3 hit=turnRock(spin,site.xyz+local)*drift.w+drift.xyz;
  rockPoint=hit;
  face=turnRock(spin,face);
  heat=clock.y;
  fracture=vec4(hit.x-parcel.y,hit.y-parcel.w,hit.z-parcel.z,clock.x);
  return hit;
}`;

const light = /* glsl */ `
  vec2 split=vec2(0.);
  if(fracture.w>-.06&&fracture.w<.43&&kind<3.){
    split=splitAt(initial,localFace,f);
    float sweep=smoothstep(-.052,.015,fracture.w)*(1.-smoothstep(.027,.147,fracture.w));
    float vein=colonyValue(floor(initial.xz)*.273+floor(initial.y*.62));
    float bed=1.-smoothstep(17.,92.,length(initial.xz));
    c+=vec3(.34,1.09,1.92)*split.x*sweep*bed*(.081+1.09*vein)*(.5+.5*max(0.,n.y));
  }
  if(fracture.w>0.){
    vec3 hotRay=normalize(vec3(-fracture.x,clamp(-fracture.y-7.,-9.,13.),-fracture.z));
    float towards=max(dot(n,hotRay),0.);
    float depth=smoothstep(.1,2.6,dy);
    float bore=1.-smoothstep(6.,38.,length(fracture.xz));
    float open=smoothstep(0.,.077,fracture.w);
    float hot=exp(-10.1*fracture.w);
    float facing=pow(1.-max(0.,dot(n,eye)),4.);
    float seed=colonyValue(floor(initial.xz+.02)*.49+floor(initial.y*.71));
    float edge=1.-smoothstep(.04,.19,abs(seed-.53));
    float flash=smoothstep(0.,.033,fracture.w);
    float glint=hot*(.22+.78*bore)*(.39+.61*seed)*flash;
    vec3 blue=vec3(.19,.62,1.19);
    float scatter=.08+.76*towards+.19*facing;
    // 只给朝向贯穿通道的内壁冷反光，深处的石纹和原先背光的表皮保留下来。
    c*=1.-open*depth*(.35-.16*seed);
    c+=color*vec3(.064,.13,.24)*(.21+.8*hot+.46*bore)*(.06+.94*towards)*open;
    c+=blue*(glint*(.13+.87*towards)*(.16+.84*edge)+info.z*scatter*(.031+.26*depth)*flash)*.87;
    c+=blue*depth*(.08+.26*edge)*towards*open*exp(-5.*fracture.w)*(.17+.83*bore);
    float crack=smoothstep(.018,.08,fracture.w)*(1.-smoothstep(.14,.42,fracture.w));
    float leak=crack*depth*(.04+.96*towards)*(.16+.84*bore)*(.22+.78*edge);
    c+=vec3(.09,.53,.89)*leak*(split.x*.87+split.y*(color*.42+.06));
    c+=blue*facing*(.016+.066*towards)*open;
  }
`;

// 本段与俯冲镜头使用同一个岛面着色器。命中前不替换，着色器接口变化时显式报错。
function insert(shader: string, marker: string, replacement: string) {
  if (!shader.includes(marker)) throw Error('天境群岛的断面着色接口已变化，需同步核对贯穿口与云遮挡');
  return shader.replace(marker, replacement);
}

export function fractureMaterial(base: T.ShaderMaterial, poses: T.DataTexture, geometry: T.InstancedBufferGeometry, debris: Parameters<typeof faultMask>[0]) {
  const faults = faultMask(debris);
  const shadow = rockShadow(geometry, poses, motion);
  const vertexShader = insert(base.vertexShader, slabMotion, motion);
  const exposed = insert(base.fragmentShader, 'vec3 ambient=mix', `
    float lift=smoothstep(.012,.29,fracture.w);
    float sunlit=sunlight(n,lit);
    direct=mix(direct,.68,lift*.67)*(.15+.85*sunlit);
    occlusion*=1.-.56*lift;
    vec3 ambient=mix`);
  // 第一圈亮光受材质、朝向和距离约束。让能量沿裂缝穿出去，保留它扫过处的红色表皮。
  const reflection = insert(exposed, 'c+=(1.44*echo+', `
    float pulse=.09+.42*max(0.,n.y)+.43*(1.-smoothstep(1.1,7.,range));
    vec3 reflectance=vec3(.68,.56,.49)+.57*color;
    c+=reflectance*pulse*(1.44*echo+`);
  const fragmentShader = faultGLSL + shadowGLSL + 'varying vec4 fracture;\n'
    + insert(reflection, 'c+=info.z*vec3(.42,1.89,3.24);', light);
  const material = new T.ShaderMaterial({
    uniforms: { ...base.uniforms, ...shadow.uniforms, faults: { value: faults }, poses: { value: poses } }, vertexShader, fragmentShader,
  });
  // 下层云在独立深度通道重画岛体。让该通道使用同一个姿态和镂空裁切，避免旧列在云中留下鬼影。
  material.allowOverride = false;
  return { material, shadow, faults };
}
