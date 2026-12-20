// 清场后仍留在切口外的焦壳和烟柱。输入与清场同为段内秒、相对柱脚的 three 坐标。
// 原地表、冲击和贯穿都由地壳管理。此处不封洞，不改挖框，所有残骸脚点须是未切掉的 L0 实体。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import fibrous from 'asset:贴图/天陨/fibrous_flesh';
import { cutTime, firstDrill, frontRadius, scars } from './地壳.ts';
import { outerSites } from './扩散雨点.ts';
import { rainSites } from './雨点.ts';
import { daybreakStart,returnLight } from './耀变.ts';
import { ashVertex,ashFragment } from './风中余灰.ts';
import { eclipseDay } from './日蚀残片.tsx';
import type { Realm } from './地形包.ts';

// 嵌入大地崩解的 POST_IMPACT 分支，保留地表图集和受光。横向层理只在断壁出现，岩顶沿热脉龟裂。
export const scorchedWallGLSL=/* glsl */ `
  if(spread<1.18){
    float wall=1.-side.y;
    float roof=cave*smoothstep(54.,75.,localHit.y);
    float outer=1.-max(homeland,cave);
    float knot=colonyValue(bed*.034+vec2(2.7,6.3));
    float fissure=colonyValue(bed*.117+1.84*knot);
    float shelf=floor(localHit.y)+12.*knot+2.2*fissure;
    float band=colonyValue(vec2(dot(bed,vec2(.034,.027)),shelf*.17));
    float rind=1.-smoothstep(.919+.085*knot,1.015+.13*knot,spread);
    float face=mix(rind,1.-smoothstep(.994,1.03+.036*knot,spread),wall);
    float soot=face*clamp(.44+.42*wall+.21*roof+.33*knot+.29*fissure-.26*band,.0,1.);
    float flakes=colonyHash(bed+floor(localHit.y)*vec2(3.,7.));
    float lamina=mix(.23+.63*fissure,.085+.89*band,wall);
    float carbon=lamina*(.67+.32*flakes);
    vec3 coal=mix(vec3(.036,.019,.02),vec3(.44,.263,.187),carbon);
    coal=mix(coal,coal.bgr,outer*.54);
    outgoingLight=mix(outgoingLight,outgoingLight*coal+vec3(.009,.006,.009)*carbon,soot);

    // 上缘残火逐次熄灭，只有部分有厚度的夹层透光。下界岩顶不受洞内熔岩带的高度限制。
    float seamPath=mix(fissure,.72*band+.28*fissure,wall);
    float exposed=1.-smoothstep(.012,.077,abs(seamPath-.58));
    float pockets=smoothstep(.46,.79,knot+.15*band);
    float core=exposed*pockets*face*(.31+.69*flakes);
    float heat=(1.-.89*homeland*smoothstep(3.11,8.33,groundTime))*(.42+.45*wall+.4*roof);
    vec3 glow=mix(vec3(.873,.098,.015),vec3(.482,.065,.69),outer);
    outgoingLight+=glow*heat*(core+.062*band*soot*pockets);
  }
`;

type Bank={seed:number; wind:[number,number]; heat:V3; dark:V3; pale:V3; rise:number};
const atmosphere:Record<Realm,Bank>={
  earth:{seed:6327,wind:[-9.2,-4.9],heat:[1.15,.122,.019],dark:[.029,.021,.026],pale:[.264,.203,.16],rise:61},
  nether:{seed:973,wind:[7.7,-4.9],heat:[1.79,.27,.021],dark:[.013,.009,.015],pale:[.24,.081,.043],rise:34},
  end:{seed:3691,wind:[-2.9,10.1],heat:[.642,.089,.951],dark:[.036,.017,.067],pale:[.453,.282,.55],rise:53},
  sky:{seed:1849,wind:[9.7,4.9],heat:[.067,.484,.591],dark:[.093,.113,.158],pale:[.534,.598,.672],rise:42},
};
type Root={x:number;y:number;z:number;at:number;score:number;radius:number};

// 扩散雨点只取离原点 139 格外。下界中央的切口更小，补近景采样的列；顶层基岩格顶为 128，柱脚为 50。
function banks(realm:Realm){
  const sites=scars(realm), rng=mulberry32(atmosphere[realm].seed);
  const candidates:Root[]=[];
  const collectBurnSite=(x:number,y:number,z:number)=>{
    if(Number.isFinite(cutTime(realm,x,z)))return;
    let nearest=17, at=Infinity, radius=0;
    for(const site of sites){
      const dx=site.x-x,dz=site.z-z,d=Math.hypot(dx,dz);
      if(!d||d>site.r+nearest+4)continue;
      for(let i=1;i<nearest;i+=2){
        const px=Math.round(x+i*dx/d),pz=Math.round(z+i*dz/d);
        const t=cutTime(realm,px,pz);
        if(!Number.isFinite(t))continue;
        const owner=sites.find(s=>frontRadius(realm,s,t)+1.e-5>=Math.hypot(px-s.x,pz-s.z));
        if(!owner)continue;
        nearest=i;
        at=Math.max(t+.073,owner.at+1.);
        radius=owner.r;
        break;
      }
    }
    if(!radius)return;
    const patch=Math.sin(.057*x+.024*z)+.7*Math.cos(.081*z-.033*x);
    const score=.59*rng()+.24*patch-.017*nearest;
    if(score>.067)candidates.push({x,y:realm==='nether'?78:y,z,score,at,radius});
  };
  for(const [x,y,z] of outerSites(realm))collectBurnSite(x,y,z);
  if(realm==='nether')for(const [x,y,z] of rainSites(realm))collectBurnSite(x,y,z);
  const roots:Root[]=[];
  for(const p of candidates.sort((a,b)=>b.score-a.score)){
    const gap=(p.radius>320?26:12)*(1.4-.67*p.score);
    if(!roots.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<gap*gap))roots.push(p);
  }
  return roots;
}

// 中心柱嵌入原地表，折断的侧枝与主干相接。每个占用列都查实际挖框，不把断口补成零碎的平台。
function clinkers(realm:Realm,roots:Root[]){
  const rng=mulberry32(atmosphere[realm].seed+361);
  const anchor:number[]=[],shape:number[]=[],surface:number[]=[];
  for(const {x,y,z,score,at} of roots){
    let step=score>.36?3:1;
    const height=(1.1+score*4.1)*(1.07+rng()**2*1.37);
    const heat=.32+.68*rng();
    const column=(dx:number,dz:number,h:number,span:number)=>{
      const a=x+dx,b=z+dz,n=(span-1)/2;
      for(let i=a-n;i<=a+n;i++)for(let j=b-n;j<=b+n;j++)
        if(Number.isFinite(cutTime(realm,i,j)))return false;
      anchor.push(a,y,b,at);
      shape.push(span,h,span,height);
      surface.push(rng(),heat*(.36+.63*rng()));
      return true;
    };
    // 离挖框不足一格时，只留已验证的中心格，避免余烟离开炭堆。
    if(!column(0,0,height,step)){
      step=1;
      if(!column(0,0,height,step))continue;
    }
    const along=rng()<.5;
    for(const sign of [-1,1]){
      const length=1+Math.floor(rng()*3);
      for(let i=1;i<=length;i++){
        const span=i===length?1:step;
        const s=sign*(i*step-(step-span)/2);
        const h=height*(1-.71*i/length)*(.58+.59*rng());
        if(!column(along?s:0,along?0:s,h,span))break;
      }
      if(step===3 && rng()>.31)column(along?0:2*sign,along?2*sign:0,height*(.18+.46*rng()),1);
    }
  }
  return {charAt:anchor,charShape:shape,charShade:surface};
}

const charVertex=/* glsl */ `
attribute vec4 charAt, charShape;
attribute vec2 charShade;
uniform float ashTime;
varying vec2 pores;
varying vec3 heat;
`;
const charPose=/* glsl */ `
  float age=max(0.,ashTime-charAt.w);
  vec3 size=charShape.xyz;
  size.y+=1.4;
  vec3 transformed=charAt.xyz+(position+vec3(0.,.5,0.))*size;
  transformed.y-=1.4+(1.-smoothstep(0.,.123,age))*charShape.w;
  pores=uv;
  heat=vec3(charShade.x,charShade.y*exp(-age*.45),age);
`;
const charPixel=/* glsl */ `
uniform sampler2D burntFiber;
uniform vec3 ember;
varying vec2 pores;
varying vec3 heat;
`;
const charLight=/* glsl */ `
  if(heat.z<=0.)discard;
  float distant=smoothstep(.067,.25,fwidth(pores.x)+fwidth(pores.y));
  float fiber=mix(texture2D(burntFiber,pores).r,.17,distant);
  float crust=clamp(.28*fiber+.76*heat.x,.0,1.);
  outgoingLight*=mix(vec3(.014,.006,.008),vec3(.082,.036,.026),crust);
  vec2 edge=min(pores,1.-pores);
  float fold=(1.-smoothstep(.0,.12,min(edge.x,edge.y)))*(.41+.59*fiber);
  outgoingLight+=ember*heat.y*(.11+.72*fold+.44*fiber)*smoothstep(.34,.93,heat.x);
`;

// 烟柱留在几处聚集的余火上。不同高度的烟团被同一股风带走，贴地的一截始终连着炭堆。
function plumes(realm:Realm,roots:Root[],continuous:boolean){
  const bank=atmosphere[realm],rng=mulberry32(bank.seed+739);
  const sources:Root[]=[];
  const anchors:number[]=[],shapes:number[]=[],tones:number[]=[];
  for(const p of roots){
    if(p.score<.37)break;
    const gap=realm==='earth'?Math.min(158,p.radius*.72):Math.min(196,p.radius*.9);
    if(sources.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<gap*gap))continue;
    sources.push(p);
    const uHeight=rng();
    const height=bank.rise*(realm==='earth'?.37+1.21*uHeight**1.35:.67+.8*uHeight);
    const width=(.64+.64*rng())*height*(realm==='earth'?.29:.27);
    const phase=6.283*rng();
    for(let i=0;i<8;i++){
      const u=(i+.41)/8;
      const at=p.at+.08*rng(),tone=rng(),alpha=(.27+.19*rng())*(1-.58*u);
      // 保持每个实测烟源的随机序列，片尾把原先等距的八个球合到一条随风弯曲的烟带上。
      if(continuous&&i>0)continue;
      anchors.push(p.x,p.y,p.z,at);
      shapes.push(height,width,continuous?p.score:u,phase);
      tones.push(tone,alpha);
    }
  }
  return {smokeAt:anchors,smokeShape:shapes,smokeShade:tones};
}

const smokeVertex=/* glsl */ `
attribute vec4 smokeAt,smokeShape;
attribute vec2 smokeShade;
uniform vec2 wind;
uniform float ashTime,dawn,mainland;
varying vec3 start,eye;
varying vec4 soot;
#include <fog_pars_vertex>
void main(){
  float t=max(.0,ashTime-smokeAt.w);
  float u=smokeShape.z,phase=smokeShape.w;
  float open=1.-exp(-2.36*t);
  float lift=smokeShape.x*(open+.071*t);
  float span=smokeShape.y*(.29+1.05*u)*(.42+.68*open+.053*t);
  vec3 center=smokeAt.xyz;
  center.y+=u*lift;
  center.xz+=wind*u*u*(open*.42+t*.83)*(1.+mainland*(.27+.39*sin(phase)));
  center.xz+=span*u*.74*vec2(sin(phase+4.3*u-.72*t),cos(phase-3.6*u+.57*t));
  vec3 size=vec3(span,max(span*.9,lift*.143),span)*(.89+.26*smokeShade.x);
  vec4 mvPosition=modelViewMatrix*vec4(center+position*size,1.);
  float ratio=span/max(1.,-mvPosition.z);
  float opacity=smokeShade.y*smoothstep(.0,.34,t)*(1.-smoothstep(.092,.195,ratio));
  // 近地的浓烟被风带向远处，晨光照出外缘，保留坑壁的熔痕。
  float forest=mainland;
  opacity*=mix((1.-.51*dawn)*(1.-.46*smoothstep(1.12,6.4,t)),1.38-.33*dawn,forest);
  start=position;
  eye=(transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz)-center)/size;
  soot=vec4(opacity,u,phase+smokeShade.x,t);
  gl_Position=opacity<.001?vec4(2.,2.,2.,1.):projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const smokePixel=/* glsl */ `
precision highp sampler3D;
uniform sampler3D rolls;
uniform vec3 shade,lit,ember;
uniform float dawn,superheat;
varying vec3 start,eye;
varying vec4 soot;
#include <fog_pars_fragment>
void main(){
  vec3 viewRay=normalize(start-eye);
  float path=max(0.,-dot(normalize(start),viewRay));
  vec3 p=start+viewRay*path*.74;
  vec3 q=p*.104+vec3(.31*soot.z,-.061*soot.w,.107*soot.z);
  vec3 coarse=textureLod(rolls,q,0.).rgb;
  float fold=textureLod(rolls,q*2.81+coarse*.107,0.).a;
  float density=path+.51*coarse.r+.27*fold;
  float billow=textureLod(rolls,q*.53+vec3(.12*fold,.01*soot.w,.27),0.).r;
  float grain=textureLod(rolls,q*8.07+.143*coarse,0.).b;
  float alpha=soot.x*smoothstep(.53,1.42,density+.49*(billow-.55)+.12*(grain-.55))*smoothstep(0.,.71,path);
  if(alpha<.002)discard;
  float rim=(1.-path)*(.43+.57*coarse.g);
  float bounce=clamp(.07+.28*soot.y+.18*p.y+.21*coarse.b+rim*.51,.0,1.);
  vec3 ash=mix(shade,lit,bounce*bounce);
  ash+=ember*exp(-soot.w*1.94)*(1.-soot.y)*coarse.r*.18;
  ash=mix(ash,vec3(.56,.463,.383),dawn*(.17+.31*rim+.19*soot.y));
  ash+=vec3(.53,.309,.132)*dawn*rim*rim*max(0.,p.y+.25)*(fold+.58*billow);
  ash+=vec3(2.13,.781,.15)*superheat*(.14+rim*1.7+.39*fold+.26*bounce);
  gl_FragColor=vec4(ash,alpha);
  #include <fog_fragment>
}`;

function instances(base:T.BufferGeometry,attrs:Record<string,number[]>){
  const g=new T.InstancedBufferGeometry();
  g.setIndex(base.getIndex());
  for(const [name,attr] of Object.entries(base.attributes))g.setAttribute(name,attr);
  const [anchor,shape,shade]=Object.entries(attrs);
  for(const [name,values] of [anchor,shape])
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
  g.setAttribute(shade[0],new T.InstancedBufferAttribute(new Float32Array(shade[1]),2));
  g.instanceCount=anchor[1].length/4;
  return g;
}

function remnants(realm:Realm,continuous:boolean){
  const roots=banks(realm),bank=atmosphere[realm];
  const superheat={value:0},ashTime={value:0},dawn={value:0},ember={value:bank.heat};
  const rock=new T.MeshLambertMaterial();
  rock.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{ashTime,ember,burntFiber:{value:entityTexture(png(fibrous))}});
    shader.vertexShader=charVertex+shader.vertexShader.replace('#include <begin_vertex>',charPose);
    shader.fragmentShader=charPixel+shader.fragmentShader.replace('#include <opaque_fragment>',charLight+'\n#include <opaque_fragment>');
  };
  rock.customProgramCacheKey=()=>'heaven-charred-remains';
  const coal=new T.Mesh(instances(new T.BoxGeometry(),clinkers(realm,roots)),rock);
  coal.frustumCulled=false;
  const rng=mulberry32(4637);
  const rolls=new T.Data3DTexture(Uint8Array.from({length:24**3*4},()=>rng()*256),24,24,24);
  rolls.wrapR=rolls.wrapS=rolls.wrapT=T.RepeatWrapping;
  rolls.magFilter=rolls.minFilter=T.LinearFilter;
  rolls.needsUpdate=true;
  const haze=new T.ShaderMaterial({
    vertexShader:continuous?ashVertex:smokeVertex,fragmentShader:continuous?ashFragment:smokePixel,transparent:true,depthWrite:false,fog:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),rolls:{value:rolls},wind:{value:bank.wind},
      superheat,ashTime,dawn,mainland:{value:realm==='earth'?1:0},ember,shade:{value:bank.dark},lit:{value:bank.pale}},
  });
  const volume=continuous?new T.CylinderGeometry(1,1,1,12,16,true):new T.SphereGeometry(1,12,8);
  const smoke=new T.Mesh(instances(volume,plumes(realm,roots,continuous)),haze);
  smoke.renderOrder=4;
  smoke.frustumCulled=false;
  return {coal,smoke,superheat,ashTime,dawn,dispose:()=>{
    coal.geometry.dispose();smoke.geometry.dispose();rock.dispose();haze.dispose();rolls.dispose();
  }};
}

function Banks({realm,sec}:{realm:Realm;sec:number}){
  const continuous=realm==='earth'&&sec>=daybreakStart;
  const field=useMemo(()=>remnants(realm,continuous),[realm,continuous]);
  useEffect(()=>()=>field.dispose(),[field]);
  field.ashTime.value=sec;
  field.superheat.value=realm==='earth'?returnLight(sec):0;
  field.dawn.value=realm==='earth'?eclipseDay(sec):0;
  return <><primitive object={field.coal}/><primitive object={field.smoke}/></>;
}

export function ScorchedRim({realm,sec}:{realm:Realm;sec:number}){
  return sec>(realm==='earth'?firstDrill:scars(realm)[0].at)+1 ? <Banks realm={realm} sec={sec}/>:null;
}
