// 爆心先闪，受压的断层再喷发。所有大、小喷口共用一批三维烟团，只有主箭近景的火核走体积步进。
// 烟团逐颗沿斜轴舒展，厚度从视线和椭球的交弦估计。远处还能透过柱间的缺口看到岩层落进虚空。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { Realm } from './地形包.ts';
import { HotCloud } from './热云.tsx';
import { scars } from './地壳.ts';
import { vents } from './喷发.ts';

type Palette = [V3,V3,V3];
const fire:Record<Realm,Palette>={
  nether:[[.075,.009,.005],[1.94,.118,.009],[4.92,1.96,.14]],
  earth:[[.076,.028,.017],[1.07,.27,.034],[3.72,2.06,.71]],
  sky:[[.065,.139,.29],[.14,.67,1.36],[2.16,3.28,3.67]],
  end:[[.058,.012,.12],[.54,.046,.88],[2.96,1.29,3.94]],
};
const smoke:Record<Realm,Palette>={
  nether:[[.023,.006,.009],[.172,.052,.029],[.67,.27,.093]],
  earth:[[.061,.031,.024],[.212,.125,.083],[.76,.55,.37]],
  sky:[[.072,.13,.24],[.32,.52,.75],[1.04,1.34,1.42]],
  end:[[.038,.009,.092],[.184,.097,.28],[.702,.55,.87]],
};

function plumes(realm:Realm) {
  const buffers={pBase:[] as number[],pAxis:[] as number[],pShape:[] as number[],pHeat:[] as number[]};
  const random=mulberry32(84137);
  const puff=(p:V3,at:number,d:V3,life:number,width:number,height:number,spin:number,cap:boolean,
    heat:number,weight:number,delay:number)=>{
    buffers.pBase.push(...p,at);
    buffers.pAxis.push(...d,life);
    buffers.pShape.push(width,height,spin,cap?1:0);
    buffers.pHeat.push(heat,weight,delay,random()*29.1);
  };
  // 卫星落点从着地点拔起短火舌；地表断裂喷口随后接力。主箭的近景火核由 HotCloud 负责。
  for(const [i,s] of scars(realm).entries()){
    if(!i)continue;
    const r=s.r*(realm==='nether'?.075:.085);
    const azimuth=random()*Math.PI*2;
    for(let j=0;j<4;j++){
      const a=azimuth+j*1.57+random()*.29;
      const distance=r*(.86+1.42*random());
      const height=r*(realm==='nether'?2.13:2.9)*(.69+random()*.73);
      const axis:V3=[Math.cos(a)*distance,height,Math.sin(a)*distance];
      puff([s.x,s.y,s.z],s.at+.02*random(),axis,.81+.32*random(),r*.83,r*1.89,
        .42,false,1.23,.83,.03);
      puff([s.x,s.y,s.z],s.at+.054,axis,1.16,r*1.12,r*.92,-.27,true,.76,.82,.16);
    }
  }
  for(const vent of vents(realm)){
    const {base,at,axis:[dx,dy,dz],life,width:w,kind,close}=vent;
    const cloud=kind==='mist',melt=kind==='melt';
    const reach=Math.hypot(dx,dy,dz);
    const heat=cloud?0:melt?1.26:realm==='sky'?.48:realm==='earth'?.79:.97;
    const density=close?.76:cloud?.73:.86;
    // 柱脚紧，顶部宽。两处中段比冠部先破碎，掀开尘幕即可看见沿惯性继续翻滚的地层。
    for(let i=0;i<3;i++){
      const f=.17+.30*i;
      const size=w*(.4+.25*i);
      const drift=(random()-.5)*w*.36;
      puff(base,at+life*.021*i,[dx*f+drift,dy*f,dz*f],life*(.63+.11*i),
        size,Math.max(size,reach*.233),.27+random()*.54,false,heat*(1.15-f*.36),density,.03+.029*i);
    }
    const sign=vent.phase<.5?-1:1;
    const count=close?3:cloud?4:5;
    for(let i=0;i<count;i++){
      const a=vent.phase*6.28+i*2.4;
      const radius=i===0?0:w*(.56+.72*random());
      const size=i===0?w*1.19:w*(.54+random()*.43);
      const axis:V3=[dx+Math.cos(a)*radius,dy+w*(random()-.46),dz+Math.sin(a)*radius];
      puff(base,at+life*(.064+random()*.054),axis,life*(.79+.23*random()),size,
        size*(.65+random()*.31),sign*(.52+.9*random()),true,heat*(.49+.38*random()),density,.27);
    }
  }
  return buffers;
}

const vertex=/* glsl */ `
attribute vec4 pBase, pAxis, pShape, pHeat;
uniform float blastTime;
varying vec3 local, eye;
varying vec4 state;
varying vec2 drift;
void main(){
  float age=blastTime-pBase.w, life=pAxis.w;
  if(age<=0. || age>=life) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float t=age/life;
  float cap=pShape.w;
  vec3 travel=pAxis.xyz;
  float u=1.-exp(-t*4.1);
  vec3 center=pBase.xyz+travel*(u*(.64+.36*cap));
  center.y+=t*pShape.x*(.58+cap*.41);
  float expand=(1.-exp(-t*6.4))*(.79+.64*t);
  vec3 size=vec3(pShape.x,pShape.y,pShape.x)*expand;
  float depth=-(modelViewMatrix*vec4(center,1.)).z;
  float screen=max(size.x,size.y)/max(.001,depth);
  float opacity=smoothstep(.0,.105,t)*(1.-smoothstep(.46,1.,t))*pHeat.y;
  opacity*=smoothstep(.8,3.2,depth-size.y*.48)*(1.-smoothstep(.095,.241,screen));
  if(opacity<.004) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 axis=normalize(travel);
  vec3 side=normalize(vec3(-axis.z,0.,axis.x));
  vec3 vertical=mix(axis,vec3(0.,1.,0.),cap);
  mat3 turn=mat3(side,vertical,cross(side,vertical));
  local=position;
  vec3 cameraLocal=transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
  eye=transpose(turn)*(cameraLocal-center)/size;
  float fire=pHeat.x*(1.-smoothstep(.02,.59,t));
  state=vec4(opacity,fire,pHeat.w,pHeat.z);
  drift=vec2(pShape.z*t*2.14,t);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+turn*(position*size),1.);
}`;
const gas=/* glsl */ `
precision highp sampler3D;
uniform sampler3D grains;
uniform vec3 shadow, dust, sunlit, red, hot;
varying vec3 local, eye;
varying vec4 state;
varying vec2 drift;
void main(){
  vec3 ray=normalize(local-eye);
  float chord=clamp(-dot(normalize(local),ray),0.,1.);
  vec3 p=local+ray*chord*.64;
  float roll=drift.x*(.57+.83*length(p.xz));
  p.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p.xy;
  p.y-=drift.y*.74;
  // 同一团烟的噪声随气体平移、翻卷与膨胀。用采样的绿蓝通道扯散火核和冷壳的边缘。
  vec3 uv=p*.092+vec3(.36,.13,.22)*state.z;
  vec4 coarse=textureLod(grains,uv,0.);
  vec4 mid=textureLod(grains,uv*2.47+coarse.gba*.068,0.);
  float detail=textureLod(grains,uv*7.52+mid.gba*.124,0.).b;
  float density=coarse.r*.49+mid.r*.36+detail*.15;
  float volume=chord+density*.95-.69;
  float alpha=smoothstep(.04,.75,volume)*state.x;
  if(alpha<.006)discard;
  float edge=smoothstep(.06,.57,1.-chord);
  float shadowing=clamp(.52+.44*local.y+.39*(mid.g-.5)+.14*local.x,.0,1.);
  vec3 ash=mix(shadow,dust,shadowing);
  ash=mix(ash,sunlit,edge*(.17+.69*shadowing)+.11*shadowing*shadowing);
  float flame=state.y*(.17+.68*density+.43*mid.b+.17*chord-.19*local.y-state.w);
  vec3 lit=mix(ash,red,smoothstep(.07,.67,flame));
  lit=mix(lit,hot,smoothstep(.62,1.18,flame));
  lit+=red*state.y*edge*mid.g*mid.g*.42;
  gl_FragColor=vec4(lit,alpha);
}`;

function makeWall(realm:Realm){
  const buffers=plumes(realm);
  const globe=new T.SphereGeometry(1,13,9);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(globe.getIndex());
  geometry.setAttribute('position',globe.getAttribute('position'));
  for(const [key,data] of Object.entries(buffers))
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(data),4));
  geometry.instanceCount=buffers.pBase.length/4;
  const random=mulberry32(2901);
  const bytes=new Uint8Array(32*32*32*4);
  for(let i=0;i<bytes.length;i++) bytes[i]=random()*256;
  const noise=new T.Data3DTexture(bytes,32,32,32);
  noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
  noise.minFilter=noise.magFilter=T.LinearFilter;
  noise.needsUpdate=true;
  const clock={value:0};
  const [shadow,dust,sunlit]=smoke[realm];
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:gas,
    transparent:true,depthWrite:false,depthTest:true,
    uniforms:{blastTime:clock,grains:{value:noise},shadow:{value:shadow},dust:{value:dust},
      sunlit:{value:sunlit},red:{value:fire[realm][1]},hot:{value:fire[realm][2]}},
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  return {mesh,clock,dispose:()=>{noise.dispose();geometry.dispose();globe.dispose();material.dispose();}};
}

// 焰星只在峰值附近出现，细亮芯留不满半秒。尘柱越过峰值后，贯穿口不再有持续的光圈。
function flashes(realm:Realm,sec:number):GlowItem[]{
  const items:GlowItem[]=[];
  const [,color,peak]=fire[realm];
  for(const [index,s] of scars(realm).entries()){
    const t=sec-s.at;
    if(t<0||t>.39)continue;
    const r=index===0?1.33:s.r*.078;
    const flash=Math.exp(-t*11.3)*(1-smoothstep(index?.28:.14,index?.39:.24,t));
    if(!index&&t>.24)continue;
    const p:V3=[s.x,s.y+r*.47,s.z];
    items.push({a:p,w:r*(1.66+t*3.8),color:peak,alpha:flash*(index?2.06:1.07),hot:.59});
    if(!index)continue;
    const random=mulberry32(3671+index*53);
    for(let j=0;j<22;j++){
      const a=random()*Math.PI*2;
      const q=t-random()*.088;
      const v=r*(12+random()*29),vy=r*(5+random()*22);
      const w=r*(.024+.067*random());
      if(q<=0||q>.3)continue;
      const point=(age:number):V3=>{
        const reach=(1-Math.exp(-age*3.49))/3.49;
        return [s.x+Math.cos(a)*v*reach,s.y+vy*reach-age*age*16,s.z+Math.sin(a)*v*reach];
      };
      items.push({a:point(q),b:point(Math.max(0,q-.043)),w,color:j%3?color:peak,
        alpha:1.83*smoothstep(0,.032,q)*(1-smoothstep(.073,.3,q)),hot:.36});
    }
  }
  for(const {at,base:p,axis:d,kind,width:w} of vents(realm)){
    const age=sec-at;
    if(age<0||age>.32||kind==='mist')continue;
    const point=(t:number):V3=>[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t];
    const t=1-Math.exp(-age*4.6);
    items.push({a:point(t),b:point(Math.max(0,t-.27)),w:w*.113,color:peak,
      alpha:.96*smoothstep(0,.035,age)*(1-smoothstep(.09,.32,age)),hot:.31});
  }
  return items;
}

export function Tremors({realm,sec}:{realm:Realm;sec:number}){
  const wall=useMemo(()=>makeWall(realm),[realm]);
  useEffect(()=>()=>wall.dispose(),[wall]);
  const [first]=scars(realm);
  const age=sec-first.at;
  if(age<0)return null;
  wall.clock.value=sec;
  const scale=.44+3.41*(1-Math.exp(-age*9));
  const strength=.87*smoothstep(0,.055,age)*(1-smoothstep(.26,.74,age));
  return <>
    {strength>.003&&<HotCloud at={[first.x,first.y+scale*.52,first.z]}
      size={[scale*.87,scale*1.32,scale*.93]} opacity={strength} mass={.91}
      time={age*1.17} colors={fire[realm]} seed={.673} steps={22} up={1}/>}
    <primitive object={wall.mesh}/>
    <GlowQuads items={flashes(realm,sec)} nearFade={[1.6,3.6]} renderOrder={7}/>
  </>;
}
