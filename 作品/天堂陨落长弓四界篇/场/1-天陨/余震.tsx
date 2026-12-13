// 火核只在主箭着地的一瞬做体积步进。沿实测断面撕开的岩粉、火舌和返流共用一批三维烟体。
// 爆点的惯性、横风剪切和湍流各用自己的时标。烟薄的地方能看见岩层旋转和后方的断口。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32, smoothstep, type Rng } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { shots, type Realm } from './地形.ts';
import { HotCloud } from './热云.tsx';
import { cutTime, ejectaSites, scars } from './地壳.ts';
import { vents } from './喷发.ts';

type Palette = [V3,V3,V3];
const fire:Record<Realm,Palette>={
  nether:[[.075,.009,.005],[2.32,.124,.009],[5.12,1.96,.14]],
  earth:[[.076,.028,.017],[1.36,.22,.024],[4.19,1.96,.52]],
  sky:[[.065,.139,.29],[.14,.67,1.36],[2.16,3.28,3.67]],
  end:[[.058,.012,.12],[.68,.055,1.02],[3.11,1.52,4.19]],
};
const smoke:Record<Realm,Palette>={
  nether:[[.014,.004,.009],[.087,.027,.031],[.61,.19,.052]],
  earth:[[.031,.015,.022],[.144,.078,.061],[.73,.43,.25]],
  sky:[[.052,.089,.17],[.246,.415,.67],[.92,1.22,1.38]],
  end:[[.027,.008,.062],[.148,.074,.193],[.59,.40,.75]],
};
const wind:Record<Realm,V3>={
  nether:[-.72,.12,.48], earth:[-.82,.28,-.57], sky:[.92,.39,-.43], end:[.57,.23,.81],
};
const light:Record<Realm,V3>={
  nether:[-6,5,-3], earth:[-.68,.34,.66], sky:[.44,.31,-.85], end:[4,5,7],
};

type Grain={base:V3; at:number; velocity:V3; life:number; width:number; drag:number; glow:number};
type Gas={
  base:V3; at:number; flow:V3; axis:V3; life:number; size:V3;
  opacity:number; heat:number; shear:number; flame?:boolean; grit?:boolean;
};
const along=([x,y,z]:V3,k:number):V3=>[x*k,y*k,z*k];

// 增加切向偏转，横向喷口能沿岩壁展开。与正中的近箭、地层抛射共用同一套局部坐标和断裂时刻。
function plumes(realm:Realm) {
  const buffers={pBase:[] as number[],pFlow:[] as number[],pAxis:[] as number[],
    pSize:[] as number[],pHeat:[] as number[]};
  const grains:Grain[]=[];
  const random=mulberry32({earth:17333,nether:7513,end:91751,sky:4281}[realm]);
  const sea=realm==='sky', outer=realm==='end', cave=realm==='nether';
  const puff=({base,at,flow,axis,size,opacity,heat,shear,flame,grit,life}:Gas)=>{
    buffers.pBase.push(...base,at);
    buffers.pFlow.push(...flow,life);
    buffers.pAxis.push(...axis,shear);
    buffers.pSize.push(...size,opacity);
    buffers.pHeat.push(heat,random()*24,random()<.5?-1:1,grit?2:flame?1:0);
  };
  function powder(p:V3,at:number,d:V3,width:number,count:number,rng:Rng){
    const range=Math.hypot(d[0],d[1],d[2]);
    const bias=.33+rng()*.36;
    for(let i=0;i<count;i++){
      const launch=1.3+rng()*2.15;
      const spread=(rng()-.5)*range*bias;
      const speed:V3=[(d[0]-spread)*launch,(d[1]*.73+range*(rng()-.22)*.42)*launch,(d[2]+spread*.73)*launch];
      grains.push({base:p,at:at+rng()**2*.24,velocity:speed,life:.32+rng()*.69,drag:1.64+rng()*.92,
        width:width*(.012+.039*rng()**2),glow:.38+rng()*.87});
    }
  }
  // 同一口子只让一边冲得最高，另一边被风剪成斜岔，绝不把每道裂缝都画成一根蘑菇柱。
  function blow(p:V3,at:number,d:V3,width:number,life:number,heat:number,mass:number,hot:boolean){
    const [x,y,z]=d;
    const k=random()<.5?-1:1;
    const len=Math.hypot(x,y,z);
    const drift:V3=[x*.58,y*.61,z*.58];
    const turn:V3=[x*.72-z*.37*k,y*.66,z*.72+x*.37*k];
    const w=width;
    puff({base:p,at,flow:drift,axis:d,size:[w*1.02,len*.64,w*.72],life:life*.97,
      opacity:mass*.8,heat:heat*.88,shear:w*1.6});
    puff({base:p,at:at+life*.082,flow:along(turn,.81),axis:turn,size:[w*.52,len*.54,w*.49],
      life:life*(.76+.28*random()),opacity:mass*.67,heat:heat*.82,shear:w*2.84});
    if(!hot)return;
    const spear:V3=[x+z*k*.21,y*(.87+.49*random()),z-x*k*.21];
    puff({base:p,at:at+.017,flow:along(spear,.48),axis:spear,size:[w*.52,len*.47,w*.39],
      life:life*.72,opacity:mass*.95,heat:heat*1.37,shear:w*.62,flame:true});
    const crack:V3=[x*.51+z*k*.68,y*.53,z*.51-x*k*.68];
    puff({base:p,at:at+life*(.13+.12*random()),flow:along(crack,.56),axis:crack,size:[w*.34,len*.33,w*.21],
      life:life*.59,opacity:mass*.86,heat:heat*1.29,shear:w*.86,flame:true});
  }

  for(const [i,s] of scars(realm).entries()){
    const rng=mulberry32(11291+37*i+s.r);
    const base:V3=[s.x,s.y,s.z];
    if(i!==0){
      const w=s.r*(outer?.076:.089);
      const angle=6.283*rng();
      const d:V3=[Math.cos(angle)*w*2.1,w*(cave?2.63:3.97),Math.sin(angle)*w*2.1];
      blow(base,s.at,d,w*1.61,1.31,1.28,.98,true);
      powder(base,s.at,d,w,24,rng);
      const side:V3=[-d[2]*1.06,d[1]*.31,d[0]*1.06];
      blow(base,s.at+.058,side,w*.87,.93,1.07,.78,false);
    }
    // 从实际被切开的岩壁取高程。每簇沿断面横向卷走一段，长短、俯仰、疏密均有差异。
    const samples=ejectaSites(realm,s);
    const reach=s.r;
    const bands=i===0?(outer?5:4):2;
    const phase=rng()*6.283;
    const marked=new Set<V3>();
    for(let b=0;b<bands;b++){
      const direction=phase+b*2.39+rng()*.69;
      const extent=.35+rng()*.77;
      const count=i===0?4+Math.floor(4*rng()):3;
      const radius=reach*(.66+.22*rng());
      const sign=rng()>.53?1:-1;
      for(let j=0;j<count;j++){
        const angle=direction+extent*(j/count-.5);
        const dx=Math.cos(angle),dz=Math.sin(angle);
        const r=radius*(.94+rng()*.11);
        const x=s.x+dx*r,z=s.z+dz*r;
        let point:V3|undefined,best=(.144*reach)**2;
        for(const q of samples){
          const distance=(q[0]-x)**2+(q[2]-z)**2;
          if(distance>=best||marked.has(q))continue;
          point=q;
          best=distance;
        }
        if(!point)continue;
        const at=cutTime(realm,point[0],point[2]);
        if(!Number.isFinite(at)||at<s.at)continue;
        marked.add(point);
        const width=reach*(.052+rng()*.057);
        const side=sign*(.43+rng()*.67);
        const axis:V3=[-dz*sign+dx*.21,(rng()-.48)*.52,dx*sign+dz*.21];
        const flow:V3=[(dx*.73-dz*side)*width,(rng()-.31)*width*1.14,(dz*.73+dx*side)*width];
        const hot=rng()>.62;
        const life=(i===0?1.01:.76)+rng()*.63;
        puff({base:point,at,axis,flow,size:[width*(outer?1.21:.97),reach*(.14+.086*rng()),width*(outer?.85:.73)],
          life,opacity:sea?.46:.67,heat:hot?.95:.56,shear:width*1.15});
        if(!hot)continue;
        const up:V3=[flow[0]*.78,width*(1.36+rng()*2.26),flow[2]*.76];
        puff({base:point,at:at+.055,axis:up,flow:along(up,.54),size:[width*.45,up[1]*.64,width*.31],
          life:life*.72,opacity:.86,heat:1.52,shear:width*.92,flame:true});
        powder(point,at+.058,up,width,8,rng);
      }
    }
  }

  for(const {base,at,axis:d,life,width:w,kind,close,phase} of vents(realm)){
    const cloud=kind==='mist',melt=kind==='melt';
    const [x,y,z]=d;
    // 返云从下往上，碰到热气后贴着岛底横向逸出，留出下方的暗口。
    if(cloud){
      const sweep:V3=[x+1.1*w,y*.33,z-w*.61];
      puff({base,at,axis:sweep,flow:sweep,size:[w*.95,w*2.15,w*.69],life:life*1.04,
        opacity:.58,heat:0,shear:w*2.42});
      continue;
    }
    const high=phase>.58||melt||close;
    const heat=sea?.91:melt?1.23:outer?1.02:1.11;
    const length=Math.hypot(x,y,z);
    // 岩粉最初与岩板同向。低压区只留一束带惯性的薄尘，离地后骤然拉长，沿上风缘撕碎。
    if(!high){
      const bend=(phase-.28)*1.36;
      const drift:V3=[x-z*bend,y*(.37+phase*.55),z+x*bend];
      puff({base,at,axis:drift,flow:along(drift,.75),size:[w*(outer?.96:.73),length*.59,w*(outer?.79:.62)],
        life:life*.84,opacity:.64,heat:heat*.91,shear:w*1.86});
    }else{
      const slope=close?.95:.88+random()*.69;
      const plume:V3=[x*slope,y*(.64+.42*random()),z*slope];
      blow(base,at,plume,w*(outer&&!close?1.42:1.24),life*(close?1.17:1.09),heat,close?.72:.95,
        !close||phase>.45);
    }
    if(!close||phase>.51)powder(base,at,d,w,close?8:melt?17:12,random);
  }
  // 近处岩层裂开时，干粉从板底斜射。沿用喷口的格心和贯穿时间，孔心留空。
  // 放在主喷发之后取样，保留原有火舌和焰星的随机序列。岛下的返云和熔岩不带这层石粉。
  for(const {base,at,axis:[x,y,z],life,width:w,kind,close,phase} of vents(realm)){
    if(kind!=='block'||w>5||Math.hypot(base[0],base[2])>32||base[1]<-10)continue;
    const k=phase>.5?1:-1;
    const reach=(close?3.35:5.6)+w*(outer&&!close?1.48:.91);
    const scale=reach/Math.max(.01,Math.hypot(x,z));
    const up=Math.min(y*.58,w*2.12);
    const axis:V3=[(x-z*k*.62)*scale,up,(z+x*k*.62)*scale];
    const flow:V3=[x*scale*.76,up*.93,z*scale*.76];
    puff({base,at,axis,flow,size:[w*(outer&&close?1.04:1.34),.68*reach,.69*w],life:life*(close?1.12:outer?1.05:.91),
      opacity:sea?.23:outer?.38:cave?.37:.44,heat:.86,shear:1.19*w,grit:true});
  }
  grains.sort((a,b)=>a.at-b.at);
  let finish=grains.reduce((end,g)=>Math.max(end,g.at+g.life),0);
  for(let i=3;i<buffers.pBase.length;i+=4)finish=Math.max(finish,buffers.pBase[i]+buffers.pFlow[i]);
  return {buffers,grains,finish};
}

const vertex=/* glsl */ `
attribute vec4 pBase,pFlow,pAxis,pSize,pHeat;
uniform vec3 wind,keyDir;
uniform float blastTime;
varying vec3 local,eye,sideLight;
varying vec4 state,weather;
void main(){
  float age=blastTime-pBase.w;
  float t=age/pFlow.w;
  if(t<=0. || t>=1.) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float flame=pHeat.w>1.5?0.:pHeat.w, shear=pAxis.w;
  float rise=1.-exp(-4.6*t);
  vec3 drift=wind*shear*t*(.34+.76*t);
  vec3 center=pBase.xyz+pFlow.xyz*rise+drift;
  center.y+=pSize.x*t*t*.67;
  float inflate=(1.-exp(-6.9*t))*(.65+.74*t);
  vec3 size=pSize.xyz*vec3(inflate,rise*(.97+.24*t),inflate);
  float depth=-(modelViewMatrix*vec4(center,1.)).z;
  float cover=max(max(size.x,size.z),size.y*.49)/max(.001,depth);
  float dissolve=mix(.44,.29,flame);
  float alpha=pSize.w*smoothstep(.0,.096,t)*(1.-smoothstep(dissolve,1.,t));
  alpha*=smoothstep(1.2,4.1,depth-size.y*.59)*(1.-smoothstep(.094,.265,cover));
  if(pHeat.w>1.5)alpha*=smoothstep(.014,.076,alpha);
  if(alpha<.004) {
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 axis=normalize(normalize(pAxis.xyz)+drift/max(.01,pSize.y)*.81);
  vec3 side=normalize(vec3(-axis.z,0.,axis.x)+vec3(.0001,0.,0.));
  mat3 turn=mat3(side,axis,cross(side,axis));
  vec3 cameraLocal=transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
  local=position;
  eye=transpose(turn)*(cameraLocal-center)/size;
  sideLight=transpose(turn)*normalize(keyDir);
  float heat=pHeat.x*(1.-smoothstep(mix(.07,.36,flame),1.,t));
  state=vec4(alpha,heat,pHeat.y,pHeat.w);
  weather=vec4(t,pHeat.z,age,clamp(size.y/max(.01,size.x),1.,5.));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+turn*(position*size),1.);
}`;
const gas=/* glsl */ `
precision highp sampler3D;
uniform sampler3D grains;
uniform vec3 shadow,dust,sunlit,red,hot;
varying vec3 local,eye,sideLight;
varying vec4 state,weather;
void main(){
  vec3 ray=normalize(local-eye);
  float chord=clamp(-dot(normalize(local),ray),0.,1.);
  vec3 p=local+ray*chord*.77;
  float t=weather.x,signRoll=weather.y,age=weather.z,stretch=weather.w;
  float seed=state.z,flame=state.w>1.5?0.:state.w;
  // 逆着位移找回卷起的物质，顶端先被风扯偏。按粒子年龄转动，跳帧和倒放不会换一团噪声。
  vec3 curl=p;
  curl.y*=mix(.72,1.13,smoothstep(1.,4.,stretch));
  float roll=signRoll*(age*1.69+.91*curl.y+.61*length(curl.xz));
  curl.xz=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*curl.xz;
  curl.y-=t*(.68+.41*flame);
  vec3 uv=curl*vec3(.086,.138,.095)+vec3(.39,.19,.21)*seed;
  vec4 coarse=textureLod(grains,uv,0.);
  vec4 mid=textureLod(grains,uv*2.42+coarse.bga*.106,0.);
  vec4 fine=textureLod(grains,uv*6.91+mid.gba*.087,0.);
  float n=.45*coarse.r+.35*mid.r+.2*fine.b;
  p.xz+=(coarse.gb-.5)*.73+(mid.ba-.5)*.25;
  p.x+=signRoll*(.39*p.y*p.y-.13);
  float radius=mix(.92,.69-.22*p.y,flame);
  p.xz/=max(.32,radius);
  // 密度决定轮廓和破口，椭球只包围活动范围。背光从稀薄褶缝穿过，轮廓不加整圈白边。
  float density=.80-length(p)+(n-.5)*1.58-.29*t*t;
  float alpha=state.x*smoothstep(-.085,.36,density)*smoothstep(.025,.46,chord);
  if(alpha<.006)discard;
  vec3 gradient=normalize(local+vec3(mid.b-.5,(coarse.g-.5)*.51,mid.g-.5)*1.54);
  float incident=dot(gradient,sideLight);
  float key=clamp(.42+incident*.51+(coarse.a-.5)*.45-.23*max(0.,density),0.,1.);
  float rim=(1.-smoothstep(.03,.55,density))*max(incident,0.);
  vec3 ash=mix(shadow,dust,.21+.74*key);
  ash=mix(ash,sunlit,.56*key*key+.34*rim);
  float veins=smoothstep(.19,.78,coarse.g*.42+mid.a*.36+fine.g*.22);
  // 岩粉只有朝向喷口的一侧接到火光，外缘吃环境光。透过破口能看到岩板和后面的断壁。
  if(state.w>1.5){
    float bounce=(1.-smoothstep(-.85,.67,p.y))*(.24+.76*veins)*state.y;
    vec3 stone=ash+(.26*red+.13*hot)*bounce;
    gl_FragColor=vec4(stone,alpha*(.44+.56*veins));
    return;
  }
  float heat=state.y*(.39+.75*veins+.39*n-.14*p.y+.18*flame);
  vec3 color=mix(ash,red,smoothstep(.26,.99,heat));
  color=mix(color,hot,smoothstep(.91,1.82,heat));
  color+=red*state.y*(.19+.29*flame)*veins*veins*mid.r;
  gl_FragColor=vec4(color,alpha);
}`;

function makeWall(realm:Realm){
  const {buffers,grains,finish}=plumes(realm);
  const globe=new T.SphereGeometry(1,13,9);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setIndex(globe.getIndex());
  geometry.setAttribute('position',globe.getAttribute('position'));
  for(const [key,data] of Object.entries(buffers))
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(data),4));
  geometry.instanceCount=buffers.pBase.length/4;
  const random=mulberry32(2901);
  const bytes=new Uint8Array(32*32*32*4);
  for(let i=0;i<bytes.length;i++)bytes[i]=random()*256;
  const noise=new T.Data3DTexture(bytes,32,32,32);
  noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
  noise.minFilter=noise.magFilter=T.LinearFilter;
  noise.needsUpdate=true;
  const clock={value:0};
  const [shadow,dust,sunlit]=smoke[realm];
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:gas,
    transparent:true,depthWrite:false,depthTest:true,
    uniforms:{blastTime:clock,grains:{value:noise},shadow:{value:shadow},dust:{value:dust},
      keyDir:{value:light[realm]},wind:{value:wind[realm]},
      sunlit:{value:sunlit},red:{value:fire[realm][1]},hot:{value:fire[realm][2]}},
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  return {mesh,clock,grains,finish,dispose:()=>{noise.dispose();geometry.dispose();globe.dispose();material.dispose();}};
}

function flashes(realm:Realm,sec:number,grains:Grain[]):GlowItem[]{
  const items:GlowItem[]=[];
  const [,color,peak]=fire[realm];
  for(const [index,s] of scars(realm).entries()){
    const t=sec-s.at;
    // 主落点的白核和光晕归落地计划。保留热云、岩粉和副落点的局部光。
    if(index===0||t<0||t>.46)continue;
    const r=s.r*.076;
    const flash=Math.exp(-t*10.8)*(1-smoothstep(.27,.46,t));
    if(flash<.002)continue;
    const p:V3=[s.x,s.y+r*.47,s.z];
    items.push({a:p,w:r*(1.66+t*3.8),color:peak,alpha:flash*1.86,hot:.59});
  }
  // 热岩粉头重尾轻，按同一条含阻力的抛物线求短曝光长度。不能给每个烟柱再插一根笔直发光杆。
  const {eye,target}=shots(realm,sec);
  const x=target[0]-eye[0],y=target[1]-eye[1],z=target[2]-eye[2];
  const distance=Math.hypot(x,y,z);
  // 每粒的寿命小于 1.02 秒，跳到可能仍在发光的第一粒。透视上限只管近景飞向镜头的细粉。
  let start=0,end=grains.length;
  while(start<end){
    const next=(start+end)>>>1;
    if(grains[next].at<sec-1.02)start=next+1;
    else end=next;
  }
  for(let i=start;i<grains.length;i++){
    const g=grains[i];
    if(g.at>=sec)break;
    const t=sec-g.at;
    if(t<=0||t>=g.life)continue;
    const q=t/g.life;
    const strength=smoothstep(0,.058,t)*(1-smoothstep(.23,1,q))*g.glow;
    if(strength<.005)continue;
    const {base,velocity,drag}=g;
    const point=(age:number):V3=>{
      const step=(1-Math.exp(-drag*age))/drag;
      return [base[0]+velocity[0]*step,base[1]+velocity[1]*step-32*(age-step)/drag,base[2]+velocity[2]*step];
    };
    const a=point(t);
    const depth=((a[0]-eye[0])*x+(a[1]-eye[1])*y+(a[2]-eye[2])*z)/distance;
    if(depth<1.6)continue;
    const width=g.width*(1-.38*q);
    const w=width/Math.hypot(1,width/(.0042*depth));
    const speed=Math.hypot(...velocity)*Math.exp(-drag*t);
    const span=Math.min(.015+.01*g.glow,.042*depth/Math.max(1,speed));
    const b=point(Math.max(0,t-span));
    items.push({a,b,w,color:g.glow>.82?peak:color,alpha:strength*1.27,hot:.19});
  }
  return items;
}

export function Tremors({realm,sec}:{realm:Realm;sec:number}){
  const wall=useMemo(()=>makeWall(realm),[realm]);
  useEffect(()=>()=>wall.dispose(),[wall]);
  const [first]=scars(realm);
  const age=sec-first.at;
  if((age<0&&realm!=='earth')||sec>=wall.finish)return null;
  wall.clock.value=sec;
  const scale=.44+3.41*(1-Math.exp(-Math.max(0,age)*9));
  const strength=.87*smoothstep(0,.055,age)*(1-smoothstep(.29,.81,age));
  return <>
    {strength>.003&&<HotCloud at={[first.x,first.y+scale*.52,first.z]}
      size={[scale*.87,scale*1.32,scale*.93]} opacity={strength} mass={.91}
      time={age*1.04} colors={fire[realm]} seed={.673} steps={22} up={1}/>}
    <primitive object={wall.mesh}/>
    <GlowQuads items={flashes(realm,sec,wall.grains)} nearFade={[1.6,3.6]} renderOrder={7}/>
  </>;
}
