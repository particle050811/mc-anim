// 同一批受染岩面决定来光、接触和随后焰流的根部。坐标、抽样顺序均与机位无关。
// 落点和碎块分开。以五处贯穿掩模的平均面积给浮岛派箭，失去支撑的断板可连锁起火。
import { scars,scarContains,skyStrikeAreas } from './地壳.ts';
import { useEffect,useMemo } from 'react';
import * as T from 'three';
import { mulberry32,smoothstep } from '@engine/core/数学.ts';
import { area,center,plateAt,type islandBatch } from './天境断面.ts';
import { cloudArrowHeight,placeHeaven } from './地形.ts';

type Source=ReturnType<typeof islandBatch>;
type Cap={n:number;x:number;y:number;z:number;area:number};
type Trace={x:number;y:number;z:number;at:number;dx:number;dz:number;speed:number;
  span:number;tone:number;light:number;chase:boolean;n:number;cap:Cap};
export type Peaks=Map<number,Cap>;
const {width,height}=area;
const areas=skyStrikeAreas();
export const skyFootprint=areas.reduce((a,b)=>a+b,0)/areas.length;
export const skyDemand=(infected:number)=>Math.ceil(infected/skyFootprint);

// 用户要求隔空的岛不能漏打，但同一爆风内的小岛不重复派箭。
// 先扣除五口的真实边界，剩余菌床按每两区块汇总在一根真实顶柱，优先覆盖成片陆地。
// 只以视锥统计核对面积，绝不因镜头移动让一支已经在飞的箭重新分配。
export const skyReach=Math.sqrt(skyFootprint/Math.PI);
export function islandTargets(caps:Iterable<Cap>){
  const grid=new Map<number,Cap>();
  const step=32;
  const key=(p:Cap)=>Math.floor(p.x/step)*2048+Math.floor(p.z/step);
  const near=scars('sky');
  for(const p of caps){
    if(!p.area||Math.abs(p.x)<600&&Math.abs(p.z)<600&&near.some(s=>scarContains('sky',s,p.x,p.z)))continue;
    const k=key(p),last=grid.get(k);
    if(!last){grid.set(k,{...p});continue;}
    const total=last.area+p.area;
    if(p.y>last.y)Object.assign(last,p);
    last.area=total;
  }
  const offsets:number[]=[];
  const n=Math.ceil(skyReach/step);
  for(let x=-n;x<=n;x++)for(let z=-n;z<=n;z++)offsets.push(x*2048+z);
  const reachSq=skyReach*skyReach;
  const around=(p:Cap,remove:boolean)=>{
    let sum=0;
    const k=key(p);
    for(const d of offsets){
      const q=grid.get(k+d);
      if(q&&(p.x-q.x)**2+(p.z-q.z)**2<=reachSq){
        sum+=q.area;
        if(remove)grid.delete(k+d);
      }
    }
    return sum;
  };
  const ranked=Array.from(grid.values(),p=>({p,score:around(p,false)})).sort((a,b)=>b.score-a.score);
  const chosen:Cap[]=[];
  for(const {p} of ranked)if(grid.has(key(p))){
    p.area=around(p,true);
    chosen.push(p);
  }
  return chosen;
}
type Patch={x:number;y:number;z:number;w:number;h:number};
// 菌床格顶心落在画面以内才计入。整块落在内外的合列只评估四条边，擦过视锥边界的逐格数。
function projected(land:Patch[],m:number[]){
  let total=0;
  for(const {x,y,z,w,h} of land){
    const d=m[3]*x+m[7]*y+m[11]*z+m[15];
    const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13];
    const r=(w-1)*.5,s=(h-1)*.5;
    const ex=(Math.abs(m[0])+Math.abs(m[3]))*r+(Math.abs(m[8])+Math.abs(m[11]))*s;
    const ey=(Math.abs(m[1])+Math.abs(m[3]))*r+(Math.abs(m[9])+Math.abs(m[11]))*s;
    if(Math.abs(u)>=d+ex||Math.abs(v)>=d+ey)continue;
    if(Math.abs(u)<d-ex&&Math.abs(v)<d-ey){total+=w*h;continue;}
    for(let i=-r;i<=r;i++)for(let k=-s;k<=s;k++){
      const depth=d+m[3]*i+m[11]*k;
      if(Math.abs(u+m[0]*i+m[8]*k)<depth&&Math.abs(v+m[1]*i+m[9]*k)<depth)total++;
    }
  }
  return total;
}
const ox=Math.floor(center[0])-area.x,oz=Math.floor(center[2])-area.z;
const keyOf=(x:number,z:number)=>x*32768+z;

// 贴地的补击瞄准落下中的岩板。这里与天境崩解的非直击分支、焰流使用同一角速度及重力。
export function slabPoint(origin:T.Vector3,pivot:T.Vector3,seed:number,age:number){
  const axis=new T.Vector3(Math.sin(seed*63.11),.1+.37*seed,Math.cos(21.91*seed)).normalize();
  const p=origin.clone().sub(pivot).applyAxisAngle(axis,age*(.13+.58*seed)).add(pivot);
  p.x+=22*Math.sin(51*seed)*age;
  p.y-=(9+seed*19+(32+seed*48)*age)*age;
  p.z+=22*Math.cos(17*seed)*age;
  return p;
}

export function summitRain(source:Source,mask:Uint8Array,distant:boolean){
  const {site,slab,skin,burst,extent}=source;
  const rng=mulberry32(distant?1235007:812847);
  const land:Patch[]=[];
  // 近岛的五支由密雨按破口原位绘制。远岛批次合并整幅地表统计，只补外海的一份。
  const local:Cap[]=[];
  if(distant)for(let z=0;z<height;z++)for(let x=0;x<width;){
    const i=4*(x+z*width);
    if(!mask[i+1]){x++;continue;}
    const start=x++;
    while(x<width&&mask[4*(x+z*width)]===mask[i]&&mask[4*(x+z*width)+1])x++;
    // 原始自然顶面连续行。分配落点时按 32 格切开，保留亚区块小岛。
    for(let i=start;i<x;){
      const gx=i+area.x+.5-center[0];
      const w=Math.min(x-i,Math.ceil(32+32*Math.floor(gx/32)-gx));
      local.push({x:gx+Math.floor(w/2),y:mask[4*(i+width*z)]-center[1],z:area.z+z+.5-center[2],area:w,n:-1});
      i+=w;
    }
    land.push({x:area.x+(start+x)*.5-center[0],y:mask[i]-center[1],z:area.z+z+.5-center[2],w:x-start,h:1});
  }
  const peaks:Peaks=new Map(),cells=new Map<number,Cap>(),roofs:Peaks=new Map();
  for(let n=0;n<site.length;n+=4){
    const y=site[n+1]+.5*extent[n+1],top=y+center[1];
    // 地牢、冠层或未受染小片独占的断板也带尾焰。只给这些板补一个屋脊落点，不计入菌床面积。
    if(!burst[n+3]&&extent[n+3]!==4&&extent[n+3]!==5&&(!distant||extent[n+3]===2)){
      const id=distant?slab[n]*16384+slab[n+2]:burst[n];
      if((roofs.get(id)?.y??-Infinity)<y)roofs.set(id,{x:site[n],y,z:site[n+2],n,area:0});
    }
    if(site[n+3]||!(extent[n+3]===1||extent[n+3]===2))continue;
    const put=(x:number,z:number,i:number,weight:number)=>{
      // 最高真土列。空洞、悬云和未受染格不生光，近岛也不穿过屋顶或高树。
      if(!mask[i+1]||mask[i]!==top||!distant&&(mask[i+2]>top||mask[i+3]>top))return;
      const id=distant?keyOf(x,z):keyOf(x+ox,Math.floor((z+oz)/2));
      const last=cells.get(id);
      if(last){
        last.area+=weight;
        if(y<last.y||y===last.y&&rng()*last.area>weight)return;
        last.x=x;last.y=y;last.z=z;last.n=n;
      }else cells.set(id,{x,y,z,n,area:weight});
    };
    if(distant){
      const i=4*(Math.floor(width*skin[n+2])+width*Math.floor(height*skin[n+3]));
      if(mask[i+1]&&mask[i]===top)land.push({x:site[n],y,z:site[n+2],w:extent[n],h:extent[n+2]});
      put(site[n],site[n+2],i,extent[n]*extent[n+2]);
    }else{
      const left=site[n]-.5*extent[n]+.5,back=site[n+2]-.5*extent[n+2]+.5;
      for(let z=back;z<back+extent[n+2];z++)for(let x=left;x<left+extent[n];x++)
        put(x,z,4*(x+ox+(z+oz)*width),1);
    }
  }
  for(const cap of cells.values()){
    const n=cap.n;
    if(burst[n+3])continue;
    const id=distant?slab[n]*16384+slab[n+2]:burst[n];
    const last=peaks.get(id);
    if(!last||cap.y>last.y)peaks.set(id,cap);
  }
  for(const [id,roof] of roofs)if(!peaks.has(id)){
    peaks.set(id,roof);
  }
  const affected=Array.from(cells.values()).reduce((s,c)=>s+c.area,0);
  const targets=distant?islandTargets([...cells.values(),...local]):[];
  const arrows:Trace[]=[];
  for(const cap of targets){
    const {n,x,y,z}=cap;
    const leader=cap.area>=skyFootprint*.45;
    const born=n<0?plateAt(x,y,z,0)[3]:slab[n+3],seed=burst[n];
    const direct=n<0||burst[n+3]>.5;
    const radius=Math.hypot(x,z);
    const far=smoothstep(550,2600,radius);
    // 直接命中的岛屿先闪光，余下岩板会连锁崩解。晚到的箭继续追踪原来的翻落点。
    const second=!direct&&!leader&&rng()<.08;
    const at=second?Math.max(born+.016,3.5+.48*rng()):Math.max(1.402,born-.025-rng()*(leader?.055:.33));
    const p=second?slabPoint(new T.Vector3(x,y,z),new T.Vector3(slab[n],slab[n+1],slab[n+2]),seed,at-born):cap;
    const slope=.00039/(1+radius*.00055);
    const speed=(22+14*rng()+45*far)*(second?3.7:1);
    arrows.push({x:p.x,y:p.y,z:p.z,at,dx:.174+x*slope+.31*(rng()-.5),
      dz:-.058+z*slope+.32*(rng()-.5),speed,span:3.8+1.3*rng()+1.2*far,n,cap,
      tone:rng(),light:leader?2.8:1.7+.85*rng(),chase:second});
  }
  return {arrows,peaks,infected:affected,land,source};
}

type Rain=ReturnType<typeof summitRain>;
const stride=9;
// 尖端进入视锥才纳入当帧计数。远近都保持世界坐标，亮度、透视缩短和主箭避让连续变化。
export function rainFrame(field:Rain,sec:number,data=new Float32Array(stride*field.arrows.length)){
  const camera=new T.PerspectiveCamera();
  placeHeaven(camera,16/9,sec);
  const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    .multiply(new T.Matrix4().makeTranslation(...center)).elements;
  const h=cloudArrowHeight(sec);
  const bend=.22*h*smoothstep(7,51,h);
  const focus=new T.Vector3(bend*Math.cos(-.28),h,bend*Math.sin(-.28)).add(new T.Vector3(...center)).project(camera);
  const after=smoothstep(1.95,2.51,sec);
  let count=0,outer=0,contact=0;
  const infected=projected(field.land,m),expected=skyDemand(infected);
  // 面积商为无空隙时的下限。此处按固定覆盖点投影，箭头飞出取景范围后不补发。
  const reserved=scars('sky').filter(s=>sec<=s.at+.106).length;
  const {slab,burst}=field.source;
  for(const a of field.arrows){
    const left=a.at-sec;
    if(left<-.082||a.chase&&after<=0)continue;
    const rise=Math.max(0,left)*a.speed;
    const n=a.n;
    const hit=n>=0&&left<=0&&sec>slab[n+3]&&!burst[n+3]?
      slabPoint(new T.Vector3(a.cap.x,a.cap.y,a.cap.z),new T.Vector3(slab[n],slab[n+1],slab[n+2]),burst[n],sec-slab[n+3]):a;
    const x=hit.x+rise*a.dx,y=hit.y+rise,z=hit.z+rise*a.dz;
    const d=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(d<5||d>10200)continue;
    const px=(m[0]*x+m[4]*y+m[8]*z+m[12])/d;
    if(Math.abs(px)>1)continue;
    const py=(m[1]*x+m[5]*y+m[9]*z+m[13])/d;
    if(Math.abs(py)>1)continue;
    const gap=Math.sqrt(((px-focus.x)*16/9)**2+(py-focus.y)**2);
    const clearance=sec>=1.45?1:.06+.94*smoothstep(.053,.22,gap);
    const scale=smoothstep(5,18,d)*(1-smoothstep(6100,10200,d));
    const fade=scale*clearance*(a.chase?after:1)*(1-smoothstep(.012,.082,-left));
    if(fade<.001)continue;
    if(Math.max(Math.abs(px),Math.abs(py))>.75)outer++;
    const flash=left<=0?1-smoothstep(0,.082,-left):0;
    if(flash>0)contact++;
    const trail=Math.min(a.speed*a.span,(d-2)*.34,d*.22);
    const len=trail*(1-smoothstep(0,.061,-left));
    const j=count++*stride;
    data[j]=x;data[j+1]=y;data[j+2]=z;
    data[j+3]=x+a.dx*len;data[j+4]=y+len;data[j+5]=z+a.dz*len;
    data[j+6]=a.tone;data[j+7]=a.light*fade;data[j+8]=flash;
  }
  return {count,expected,infected,outer,contact,reserved,data};
}

const vertex=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 tipPoint,trailPoint,rayStyle;
uniform float gain;
varying vec2 uvRay;
varying vec4 paint;
varying float flash;
void main(){
  vec3 a=(modelViewMatrix*vec4(tipPoint,1.)).xyz;
  vec3 b=(modelViewMatrix*vec4(trailPoint,1.)).xyz;
  float depth=-a.z;
  vec2 segment=a.xy*b.z-b.xy*a.z;
  vec2 tangent=length(segment)>.00001?normalize(segment):vec2(0.,1.);
  vec2 side=vec2(tangent.y,-tangent.x);
  flash=rayStyle.z;
  float u=position.y;
  float hue=rayStyle.x;
  float dim=smoothstep(950.,4600.,depth);
  float close=1.-smoothstep(29.,234.,depth);
  float rare=smoothstep(.75,1.32,rayStyle.y);
  float r=(2.95+1.24*rare+.71*close-.55*dim)*(1.+1.3*flash);
  vec3 p=mix(a,b,u);
  // 以固定画角定亮核，极远压深和远岛一致。沿视线增加少量深度偏移，保护贴在坡面的第一瞬亮点。
  p.xy+=(side*position.x+tangent*(u*2.-1.))*r*(-p.z)/(540.*projectionMatrix[1][1]);
  float z=-p.z;
  float packedDepth=z>2440.?2440.+1350.*(z-2440.)/(z-1090.):z;
  p*=(packedDepth-.04)/z;
  gl_Position=projectionMatrix*vec4(p,1.);
  uvRay=position.xy;
  vec3 ice=vec3(.24,1.34,2.23);
  vec3 hueColor=hue<.18?vec3(2.33,1.27,.38):hue<.28?vec3(1.14,.72,2.23):
    mix(ice,vec3(.76,1.82,1.73),smoothstep(.31,.97,hue));
  vec3 shade=mix(hueColor,vec3(2.8,1.11,.36),flash);
  paint=vec4(shade,rayStyle.y*gain*(1.-.56*dim)*(1.+.66*flash));
  #include <logdepthbuf_vertex>
}`;
const fragment=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 uvRay;
varying vec4 paint;
varying float flash;
void main(){
  #include <logdepthbuf_fragment>
  float t=uvRay.y,x=uvRay.x;
  float tip=exp(-17.*t);
  float core=exp(-x*x*(6.7+18.*t));
  float veil=exp(-x*x*3.9);
  float impact=exp(-3.4*(x*x+4.*(t-.5)*(t-.5)));
  vec3 c=(paint.rgb*(.98*core+.17*veil)+vec3(1.62,1.75,1.97)*tip*veil)*(1.-t)*(1.-t);
  c=mix(c,vec3(2.5,1.38,.57)*impact,flash);
  gl_FragColor=vec4(c*paint.a,0.);
}`;

function streams(capacity:number){
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  const data=new Float32Array(capacity*stride);
  const stream=new T.InstancedInterleavedBuffer(data,stride).setUsage(T.DynamicDrawUsage);
  for(const [i,name] of ['tipPoint','trailPoint','rayStyle'].entries())
    geometry.setAttribute(name,new T.InterleavedBufferAttribute(stream,3,i*3));
  const gain={value:1};
  const material=new T.ShaderMaterial({uniforms:{gain},vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor});
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=6;
  return {mesh,stream,data,gain,dispose(){geometry.dispose();material.dispose();}};
}

export function AetherRain({field,sec}:{field:Rain;sec:number}){
  const batch=useMemo(()=>streams(field.arrows.length),[field]);
  useEffect(()=>()=>batch.dispose(),[batch]);
  const {count}=rainFrame(field,sec,batch.data);
  batch.mesh.geometry.instanceCount=count;
  batch.stream.clearUpdateRanges();
  if(count)batch.stream.addUpdateRange(0,count*stride);
  batch.stream.needsUpdate=true;
  batch.gain.value=1.25;
  return count?<primitive object={batch.mesh} dispose={null}/>:null;
}
