// 以地壳实际切除区的格顶为发射点。近处一格一格剥开，远处成片的断层共用质心、速度和转轴。
// 从起飞到下坠的位移及转动在顶点着色器按秒算，单帧只更新时钟。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, mulberry32, pick, smoothstep, type Rng } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { png } from '@engine/model/贴图.ts';
import { blockAtlas, blockAtlasGlsl, buildMips } from '@engine/voxel/真实方块图集.ts';
import { textureNames } from '@engine/voxel/真实方块表.ts';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import fibrous from 'asset:贴图/天陨/fibrous_flesh';
import { forestHeight } from './贯通时序.ts';
import { shots, surface, type Realm } from './地形.ts';
import { cutTime, ejectaSites, scars, frontRadius, waveRadius } from './地壳.ts';
import { vents } from './喷发.ts';
import { faultRidges } from './岩层剥离.ts';

type Scar = ReturnType<typeof scars>[number];
type Skin = readonly [side: number, top: number, bottom: number];

const tile = (name: string) => {
  const index = textureNames.indexOf('minecraft:block/' + name);
  if (index < 0) throw new Error('地层碎块找不到方块贴图 ' + name);
  return index;
};
const stone = (name: string, top = name): Skin => [tile(name), tile(top), tile(top)];
const infected: Skin[] = [[-1,-1,-1],[-2,-2,-2],stone('nether_wart_block'),stone('blackstone','blackstone_top')];
const endStone = stone('end_stone'), rock = stone('stone'), soil = stone('dirt');
const magma = stone('magma'), lava = stone('lava_still');
const netherrack = stone('netherrack'), blackstone = stone('blackstone','blackstone_top');
const layers: Record<Realm, { cap: Skin[]; deep: Skin[]; seed: number }> = {
  nether: { cap: [netherrack,netherrack,netherrack,magma,blackstone],
    deep: [stone('basalt_side','basalt_top'),blackstone,netherrack,magma,netherrack,netherrack], seed: 856 },
  end: { cap: [endStone], deep: [endStone], seed: 2461 },
  sky: { cap: [infected[0],infected[1],rock,soil], deep: [rock,rock,rock,rock,stone('diorite'),soil], seed: 5513 },
  earth: { cap: [infected[0],infected[1],rock,soil,infected[0]], deep: [rock,rock,rock,rock,stone('andesite'),rock,soil,stone('coal_ore')], seed: 379 },
};

type Motion = {
  center: V3; start: number; velocity: V3; drag: number; axis: V3; spin: number;
  span: number; life: number; pry: number; gravity: number; heat: number;
};

// 主世界的长追镜会穿过随后翻起的层岩。只在生成岩板初速度时选一次偏转角，
// 保留速度大小和重力，不能在某个镜头中把挡光的石块逐帧隐掉。
function faultLaunch(){
  const track=[] as {sec:number; eye:V3; lines:[number,number,number,number][]}[];
  for(let i=106;i<=225;i+=2){
    const sec=i/60, {eye}=shots('earth',sec);
    const top=forestHeight(Math.max(1.4,sec-.43)),tip=forestHeight(sec);
    const lines=[] as [number,number,number,number][];
    for(let k=0;k<=6;k++){
      const dx=-eye[0],dy=tip+(top-tip)*k/6-eye[1],dz=-eye[2];
      lines.push([dx,dy,dz,1/(dx*dx+dy*dy+dz*dz)]);
    }
    track.push({eye,sec,lines});
  }
  return (m:Motion)=>{
    if(m.start<1.4||m.span<4)return;
    const [x,y,z]=m.center;
    const [vx,vy,vz]=m.velocity;
    const w=m.span*.74+.76;
    let best=-1, choice=m.velocity;
    for(const turn of [0,.19,-.19,.39,-.39,.64,-.64,.84,-.84]){
      const sx=vx*Math.cos(turn)-vz*Math.sin(turn);
      const sz=vz*Math.cos(turn)+vx*Math.sin(turn);
      let clear=Infinity;
      for(const {sec,eye,lines} of track){
        const dt=sec-m.start;
        if(dt<0||dt>m.life-.11)continue;
        const d=(1-Math.exp(-m.drag*dt))/m.drag;
        const px=x+sx*d-eye[0],pz=z+sz*d-eye[2];
        const py=y+vy*d-m.gravity*(dt-d)/m.drag+m.pry*(1-Math.exp(-13*dt))-eye[1];
        const dd=px*px+py*py+pz*pz;
        const buffer=w+Math.sqrt(dd)*.009;
        for(const [rx,ry,rz,inv] of lines){
          const projection=px*rx+py*ry+pz*rz;
          if(projection<=0||projection*inv>1.02)continue;
          clear=Math.min(clear,(dd-projection*projection*inv)/(buffer*buffer));
        }
      }
      if(clear>best){choice=[sx,vy,sz];best=clear;}
      if(clear>=1)break;
    }
    m.velocity=choice;
  };
}

function fragments(realm: Realm) {
  const chooseLaunch=realm==='earth'?faultLaunch():null;
  const {cap,deep,seed}=layers[realm];
  const end=realm==='end', sky=realm==='sky', cave=realm==='nether';
  const buffers={eFrom:[] as number[], eSpeed:[] as number[],eSpin:[] as number[],
    eOffset:[] as number[],eBox:[] as number[],eFace:[] as number[],eForce:[] as number[]};
  const box=(m:Motion,offset:V3,size:V3,tex:Skin,shade:number)=>{
    buffers.eFrom.push(...m.center,m.start);
    buffers.eSpeed.push(...m.velocity,m.drag);
    buffers.eSpin.push(...m.axis,m.spin);
    buffers.eOffset.push(...offset,m.life);
    buffers.eBox.push(...size,m.span);
    buffers.eFace.push(...tex,shade);
    buffers.eForce.push(m.gravity,m.pry,m.heat,tex===lava?2:tex===magma?1:0);
  };

  function motion(random:Rng,p:V3,start:number,angle:number,width:number,push:number,lift:number,kind:'plate'|'rock'|'grit'|'lava'):Motion{
    const plate=kind==='plate', grit=kind==='grit', falling=lift<0;
    const nx=Math.cos(angle), nz=Math.sin(angle);
    const ax=nz+random()*.33-.165, ay=(random()-.5)*.61, az=-nx+random()*.33-.165;
    const distance=Math.hypot(p[0],p[2]), near=distance<10;
    const len=Math.hypot(ax,ay,az);
    const roll=(random()>.22?1:-1)*(plate?(1.05+2*random())/(1+width*.045):grit?12+random()*20:2.2+random()*7.7);
    const drag=grit?1.07+random()*1.2:plate?.13+random()*.18:.28+random()*.44;
    const gravity=end&&!near?23:sky&&falling?49:32;
    const life=near?.76+random()*.73:plate?2.37+random()*1.12:
      grit?.57+random()*.77:1.29+random()*.88+(end?.59:0);
    return {
      center:p,start,velocity:[nx*push,lift,nz*push],drag,axis:[ax/len,ay/len,az/len],
      spin:roll,span:width,gravity,life,pry:plate&&!falling?Math.min(5,width*.32):0,
      heat:(cave?.79:sky?.45:.61)*(.58+.77*random()),
    };
  }
  // 上表面保留草皮或寄染，底部留出参差的断齿。先按柱体体积求质心，再绕质心共同翻转。
  const plate=(p:V3,at:number,angle:number,step:number,push:number,lift:number,random:Rng)=>{
    const narrow=step===1&&Math.hypot(p[0],p[2])<12;
    const skin=pick(random,cap);
    const size=narrow?2:3;
    const sections:{x:number;z:number;h:number;top:number}[]=[];
    let cx=0,cy=0,cz=0,mass=0,release=at;
    for(let i=0;i<size;i++)for(let j=0;j<size;j++){
      const corner=i!==1&&j!==1;
      if(corner&&random()<.6)continue;
      const x=(i-1)*step,z=(j-1)*step;
      const top=corner&&step>1?-Math.ceil(step*.42):0;
      const h=narrow?(i===1&&j===1?2:1):1+Math.floor(step*(i===1&&j===1?2.74:1.74*random()+.3));
      // 不能把相邻尚未开裂的格柱提前整块拔起，最晚抵达的格心决定离地时刻。
      const cut=cutTime(realm,p[0]+x,p[2]+z);
      if(!Number.isFinite(cut)||cut>at+.12)continue;
      release=Math.max(release,cut);
      sections.push({x,z,h,top});
      cx+=x*h;cy+=(top-h*.5)*h;cz+=z*h;mass+=h;
    }
    if(mass===0)return;
    cx/=mass;cy/=mass;cz/=mass;
    const center:V3=[p[0]+cx,p[1]+cy,p[2]+cz];
    const m=motion(random,center,release,angle,step*size*1.12,push,lift,'plate');
    chooseLaunch?.(m);
    const shaded=(!cave&&random()<(end?.23:.14))||narrow&&random()<.31;
    for(const {x,z,h,top} of sections){
      const crest=shaded&&random()>.27?pick(random,infected):skin;
      const under=pick(random,deep);
      // 让露岩、薄土和仍连在表面的菌皮跨越几根相邻格柱，断齿不会处处顶着相同的红盖。
      const seam=realm==='earth'?Math.sin((p[0]+x)*.173+(p[2]+z)*.133)+.42*Math.cos((p[0]-p[2])*.39):0;
      const color=realm==='earth' ? (seam<-.31?under:seam<.11?soil:crest) : crest;
      box(m,[x-cx,top-.5-cy,z-cz],[step,1,step],color,.82+random()*.21);
      if(h>1)box(m,[x-cx,top-.5-h*.5-cy,z-cz],[step,h-1,step],under,.83+.092*seam);
    }
  };

  const used=new Set<number>();
  const key=(x:number,z:number)=>x*8192+z;
  for(const vent of vents(realm)){
    if(vent.kind==='mist')continue;
    const {base:p,at,width:w,axis:[vx,up,vz],close}=vent;
    const random=mulberry32(seed+Math.floor(vent.phase*1e6));
    const a=Math.atan2(vz,vx), horizontal=Math.hypot(vx,vz);
    const [x,y,z]=p;
    used.add(key(x,z));
    if(vent.kind==='melt'){
      // 熔柱在喷出后分段，速度和直径沿同一股流体逐段变化，尾端冷成暗色火山弹。
      for(let k=0;k<4;k++){
        const angle=a+(random()-.5)*1.33;
        const scale=.5+random()*.68;
        for(let i=0;i<17;i++){
          const t=i/16;
          const width=w*(.08+.27*t)*scale;
          const m=motion(random,[x,y,z],at+t*.28,angle+random()*.09,width,
            horizontal*scale*(1.84-t*.48),up*(1.34-.33*t)*scale,'lava');
          m.drag=.36;
          m.spin*=.3;
          box(m,[0,0,0],[width,width*(1.7-t*.73),width],t<.78?lava:magma,.99);
        }
      }
      continue;
    }
    const step=close?1:Math.max(1,Math.round(w*(.22+random()*.14)));
    const lift=close?14+random()*6:Math.max(19,up*1.36);
    const push=close?6+random()*4:Math.max(12,horizontal*.99);
    // 这块林地岩板的抛物线顶点恰好跟上了再入机位。只转低它的出射仰角，保留初速大小和周围碎屑。
    if(realm==='earth'&&x===109&&y===-17&&z===-99){
      const c=Math.cos(.21),s=Math.sin(.21);
      plate(p,at,a,step,push*c+lift*s,lift*c-push*s,random);
    }else plate(p,at,a,step,push,lift,random);
    // 先剥落的碎屑沿同一股力前冲；断层下部的一组土石顺着重力掉进贯穿口。
    for(let i=0;i<(close?4:18);i++){
      const down=!close&&i<5;
      const width=(.17+random()**2*.64)*Math.max(1,step);
      const offset=(random()-.5)*step*1.64;
      const point:V3=[x-Math.sin(a)*offset,y-width*.39,z+Math.cos(a)*offset];
      const m=motion(random,point,at+random()*.05,a+(random()-.5)*.98,width,
        down?push*.22:push*(.72+random()),down?-(sky?64:18)*(.5+random()):lift*(.65+random()),i%3?'grit':'rock');
      box(m,[0,0,0],[width,width*(.56+.55*random()),width],pick(random,i%3?deep:cap),.92);
    }
  }

  // 同一条撕裂带中的大小碎石有共同的初速度。细砾受阻快，在岩板后形成收尖的尾迹。
  for(const {point,at,yaw,width,lift,sweep,seed:patchSeed} of faultRidges(realm)){
    const random=mulberry32(patchSeed);
    const [x,y,z]=point;
    const arc=random()<.27?-1:1;
    plate(point,at,yaw,width,sweep*.72,lift,random);
    const shards=end?24:cave?14:21;
    const first=pick(random,deep),second=pick(random,cap);
    for(let k=0;k<shards;k++){
      const u=k/shards;
      const yawK=yaw+arc*(.036+.4*u)*(random()-.35);
      const spread=width*(.16+u*1.42)*(random()-.5);
      const sx=x-Math.sin(yawK)*spread,sz=z+Math.cos(yawK)*spread;
      const liftAt=cutTime(realm,sx,sz);
      if(!Number.isFinite(liftAt)||liftAt>at+.21)continue;
      const size=width*(.091+(.8*random()+.18)*(1-u)**2*.74);
      const distance=1.1-.72*u;
      const kick=sweep*distance*(.72+random()*.84);
      const up=lift*(.61+random()*.68)*(1.25-.72*u);
      const start=Math.max(liftAt,at)+random()*.053;
      const buried=u<.35;
      const m=motion(random,[sx,y-size*(buried?1.25:.51),sz],start,yawK,size,kick,up,buried?'rock':'grit');
      m.heat*=buried?1.6:.75;
      m.gravity*=cave?1.9:1.28;
      if(buried)m.life+=.33;
      box(m,[0,0,0],[size*(.73+.62*random()),size*(.51+.36*random()),size],buried?first:second,.86+.17*random());
    }
  }

  const scatter=(p:V3,site:Scar,random:Rng,at=cutTime(realm,p[0],p[2]))=>{
    const [x,y,z]=p;
    if(used.has(key(x,z)))return;
    used.add(key(x,z));
    if(!Number.isFinite(at))return;
    const dx=x-site.x,dz=z-site.z,r=Math.hypot(dx,dz);
    const near=Math.hypot(x,z)<10;
    // 近景只剥出几组有间隙的石群，低机位需要留出能看见冲击半径继续扩大的空隙。
    const density=(cave?.31:.57)+.73*smoothstep(7,38,r);
    if(r>1.3&&density<1&&mulberry32(seed+key(x,z))()>density)return;
    const wide=smoothstep(14,end?151:79,r);
    const a=r===0?random()*Math.PI*2:Math.atan2(dz,dx);
    const ridge=.55*Math.sin(7*a+site.at*13)+.45*Math.sin(5*a+r*.04);
    const crest=clamp01(.46+ridge*.66);
    const fall=!near&&random()<(sky?.62:end?.39:.19)*(1.21-crest*.8);
    const speed=(.54+random()*.66)*(1.23-clamp01(r/site.r)*.44);
    const push=near?11:18+wide*(end?96:sky?37:cave?51:88);
    const lift=near?17:cave?26+wide*32:29+wide*(end?119:sky?71:93);
    const launch=fall?-(sky?74:end?54:26):lift*(.67+crest*.68);
    const capSkin=pick(random,random()<(near?.37:end?.15:.09)?infected:cap);
    const step=1+Math.round(wide*(.32+random()*.68)*(end?6:sky?3:cave?2.75:4.1));
    if(!near&&random()<(end?.073:.056)*(.38+1.34*crest)*smoothstep(10,26,r)){
      plate(p,at,a+ridge*.32,step,push*speed*(fall?.32:.78),launch*speed,random);
    }else if(!near||random()<.21||r<2){
      const width=near?.55+random()*.45:(.68+random()*.4)*(1+wide*(end?3.87:1.19));
      const m=motion(random,[x,y-width*.5,z],at,a+ridge*.31,width,push*speed*(fall?.31:1),launch*speed,'rock');
      box(m,[0,0,0],[width,width,width],capSkin,.88+random()*.12);
    }
    const count=r<.5?28:near?(r<3?3:1):random()<.56?1:2;
    for(let k=0;k<count;k++){
      const width=(.13+.42*random()**2)*(1+wide*(end?4:1.3));
      const m=motion(random,[x+random()*.68-.34,y-.25*width,z+random()*.68-.34],at+random()*.036,
        r<.5?random()*Math.PI*2:a+(random()-.5)*1.32,width,
        push*(.72+random())*(fall?.47:1),launch*(.56+.95*random()),'grit');
      box(m,[0,0,0],[width,width*(.46+random()*.66),width],k%3?capSkin:pick(random,deep),.95);
    }
  };
  const sites=scars(realm);
  for(const [i,source] of sites.entries()){
    const random=mulberry32(seed+617*i);
    if(i===0)for(const point of surface(realm))scatter(point,source,random);
    for(const point of ejectaSites(realm,source)){
      const [x,,z]=point;
      const at=cutTime(realm,x,z);
      const owner=sites.find(s=>frontRadius(realm,s,at)>=Math.hypot(x-s.x,z-s.z)-1e-6);
      scatter(point,owner??source,random,at);
    }
  }
  return buffers;
}

const sharedVertex = /* glsl */ `
uniform float sceneSec;
attribute vec4 eFrom;
attribute vec4 eSpeed;
attribute vec4 eSpin;
attribute vec4 eOffset;
attribute vec4 eBox;
attribute vec4 eFace;
attribute vec4 eForce;
varying vec4 eSurface;
centroid varying vec4 eEmission;
vec3 turnRock(vec3 p, vec3 axis, float c, float s) {
  return p*c + cross(axis,p)*s + axis*dot(axis,p)*(1.-c);
}
`;

// 速度按线性阻力衰减，各界给定不同升力和坠落加速度。只在出射最初几十毫秒贴着断面掀起，此后绕质心翻滚。
const motionVertex = /* glsl */ `
float age = sceneSec - eFrom.w;
if (age < 0. || age >= eOffset.w) {
  gl_Position = vec4(2.,2.,2.,1.);
  return;
}
float drag = eSpeed.w;
float travel = (1.-exp(-drag*age))/drag;
vec3 center = eFrom.xyz + eSpeed.xyz*travel;
center.y -= eForce.x*(age-travel)/drag;
float pry = 1.-exp(-age*13.);
center.y += eForce.y*pry;
float depth = -(modelViewMatrix*vec4(center,1.)).z;
// 用约 60 度的竖直视角衡量近镜遮挡，望远核查不能改变岩板大小。
float coverage = .86*eBox.w/max(.001,depth);
float strength = smoothstep(1.,3.6,depth-.57*eBox.w) * (1.-smoothstep(.128,.275,coverage));
strength *= smoothstep(0.,.34,eOffset.w-age);
if (strength < .002) {
  gl_Position = vec4(2.,2.,2.,1.);
  return;
}
// 断面受压，向外翻起后再沿原转轴缓转。大断层的所有格柱同步。
float slab = smoothstep(.0,.55,eForce.y);
float roll = eSpin.w*(age-.024*(1.-exp(-age*42.))) + sign(eSpin.w)*slab*.43*pry;
float rc = cos(roll), rs = sin(roll);
vec3 objectNormal = turnRock(normal,eSpin.xyz,rc,rs);
vec3 local = (eOffset.xyz + position*eBox.xyz)*strength;
vec3 displaced = center + turnRock(local,eSpin.xyz,rc,rs);
float layer = normal.y>.5 ? eFace.y : (normal.y<-.5?eFace.z:eFace.x);
vec2 scaleUv = abs(normal.y)>.5 ? eBox.xz : (abs(normal.x)>.5 ? eBox.zy : eBox.xy);
float shade = mix(.77,.995,max(0.,objectNormal.y)) - .18*max(0.,-objectNormal.y) + .045*objectNormal.z;
eSurface = vec4(vec2(uv.x,1.-uv.y)*scaleUv,layer,shade*eFace.w);
vec3 viewRay = normalize(-(modelViewMatrix*vec4(displaced,1.)).xyz);
float rim = 1.-max(0.,dot(mat3(modelViewMatrix)*objectNormal,viewRay));
float back = .18+.62*max(0.,dot(objectNormal,normalize(-eSpeed.xyz)))+.31*rim*rim;
// 扬起的整片岩层只有翻出底面后才接住火核反光。沿格边亮，顶面仍能读出原石纹理。
float litSlab=slab*max(0.,-objectNormal.y)*(.48+.52*rim)*smoothstep(.014,.117,age)*(1.-smoothstep(.25,.69,age));
eEmission = vec4(back*eForce.z*exp(-age*2.57), eForce.w, exp(-age*.94),litSlab);
`;

const sharedPixel = /* glsl */ `
uniform sampler2D debrisAtlas;
uniform sampler2D malignantTissue;
uniform sampler2D fibrousTissue;
uniform float debrisCell;
uniform vec3 heatColor;
varying vec4 eSurface;
centroid varying vec4 eEmission;
`;

const surfacePixel = /* glsl */ `
vec2 raw = eSurface.xy;
vec2 sampleUv = fract(raw);
float index = floor(eSurface.z+.5);
float footprint = max(length(dFdx(raw)),length(dFdy(raw)));
vec3 rockColor;
if (index < -.5) {
  float lod = clamp(log2(max(.001,footprint*16.)),0.,4.);
  rockColor = index < -1.5 ? textureLod(fibrousTissue,sampleUv,lod).rgb : textureLod(malignantTissue,sampleUv,lod).rgb;
  rockColor *= vec3(.77,.32,.34);
} else {
  float lod = clamp(log2(max(.001,footprint*debrisCell)),0.,log2(debrisCell));
  rockColor = textureLod(debrisAtlas, atlasUv(index, sampleUv), lod).rgb;
}
diffuseColor.rgb *= rockColor * eSurface.w;
totalEmissiveRadiance += (.06+.94*rockColor)*heatColor*eEmission.x;
vec2 edge=min(sampleUv,1.-sampleUv);
float edgeGlint=1.-smoothstep(.0,.091,min(edge.x,edge.y));
totalEmissiveRadiance += heatColor*eEmission.w*(.106+.15*edgeGlint/(1.+19.*footprint)+.155*rockColor);
if(eEmission.y>.5) {
  float molten=eEmission.y>1.5?1.:smoothstep(.21,.61,rockColor.r);
  totalEmissiveRadiance += molten*rockColor*vec3(3.9,2.8,.93)*eEmission.z;
}
`;

// 原岩直接读世界图集；寄染块也降级采样，免得机位升高后暗红纹理逐帧闪烁。
function tissueMap(uri: string) {
  const image = png(uri);
  const tex = new T.DataTexture(image.px,image.w,image.h,T.RGBAFormat);
  tex.mipmaps = buildMips(image.px,false,image.w).map((data,k) => ({
    data, width: image.w >> k, height: image.h >> k,
  })) as unknown as T.DataTexture['mipmaps'];
  tex.generateMipmaps = false;
  tex.magFilter = T.NearestFilter;
  tex.minFilter = T.NearestMipmapLinearFilter;
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDebris(realm: Realm) {
  const buffers = fragments(realm);
  const cube = new T.BoxGeometry();
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(cube.getIndex());
  for (const key of ['position','normal','uv']) geometry.setAttribute(key,cube.getAttribute(key));
  for (const [key,values] of Object.entries(buffers))
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(values),4));
  geometry.instanceCount = buffers.eFrom.length/4;
  const clock = {value:0}, atlas = blockAtlas();
  const red = tissueMap(malignant), dark = tissueMap(fibrous);
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{
      sceneSec:clock, debrisAtlas:{value:atlas.original}, debrisCell:{value:atlas.cell},
      heatColor:{value:new T.Color().fromArray({nether:[3.2,.52,.052],end:[1.6,.58,2.2],sky:[.38,1.42,1.77],earth:[2.1,.88,.29]}[realm])},
      malignantTissue:{value:red}, fibrousTissue:{value:dark},
    });
    shader.vertexShader = sharedVertex + shader.vertexShader
      .replace('#include <beginnormal_vertex>',motionVertex)
      .replace('#include <begin_vertex>','vec3 transformed = displaced;');
    shader.fragmentShader = sharedPixel + blockAtlasGlsl() + '\n' + shader.fragmentShader
      .replace('#include <map_fragment>',surfacePixel);
  };
  material.customProgramCacheKey = () => 'heaven-falling-uplift';
  const mesh = new T.Mesh(geometry,material);
  mesh.frustumCulled = false;
  return { mesh, clock, dispose: () => {
    geometry.dispose(); cube.dispose(); material.dispose(); red.dispose(); dark.dispose();
  } };
}

export function Ejecta({realm, sec}: {realm:Realm; sec:number}) {
  const fx = useMemo(() => makeDebris(realm),[realm]);
  useEffect(() => () => fx.dispose(), [fx]);
  fx.clock.value = sec;
  fx.mesh.visible = scars(realm).some(scar => waveRadius(realm,scar,sec)>0);
  return <primitive object={fx.mesh}/>;
}
