// 样条、地表、星雨和落区都以林地中央格顶为原点，Y 朝上。高空雷达和实景共用一台相机。
// 中央十一处保留原始菌床，远域按林地破口的实测面积折算，在屏幕上按投影尺寸合束。
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { gameToScene, type V3 } from '@engine/core/坐标.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { clamp01, deg, lerp, smoothstep, smootherstep } from '@engine/core/数学.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import type { CoarseHeightMap } from '@engine/voxel/区段包.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { scars } from './地壳.ts';
import { localSpan, localSurvey, localWidth } from './雷达近区.ts';
import { infectionPattern } from './菌床.ts';
import { CelestialField } from './天空星图.tsx';
import { scanLens, scanOpacity, join, terrainScale } from './星图机位.ts';
import { startHeight, incoming } from './星图出画.ts';
import { radarSurface } from './雷达地貌.ts';
import { beltWidth, basePitch, distantBelts, shapeNorm, horizon } from './远域星雨.ts';
import { AerialRain } from './雷达星雨.tsx';

const fields=scars('earth');
const chartColors=[0,1,3,2,4,1,2,3,4,2,1];
const zones=fields.map((s,i)=>new T.Vector4(s.x,s.z,s.r,chartColors[i]));
type Belts=ReturnType<typeof distantBelts>;

function ScanCamera({sec}:{sec:number}){
  useFrame(({camera,size})=>{
    const {eye,target,fov,roll}=scanLens(sec);
    placeCamera(camera as T.PerspectiveCamera,{pos:gameToScene(eye),tgt:gameToScene(target),
      lens:fovToLens(fov,16/9),roll:deg(roll)},size.width/size.height,{near:.25,far:5200});
  },-2);
  return null;
}

type Surface=ReturnType<typeof radarSurface>;
function landscape(belts:Belts,surface:Surface){
  const {position,measured,indices}=surface;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(position,3));
  geo.setAttribute('measured',new T.BufferAttribute(measured,1));
  geo.setIndex(new T.BufferAttribute(indices,1));
  const layers=new T.DataTexture(belts.samples,beltWidth,beltWidth*4,T.RGBAFormat,T.FloatType);
  const hits=new T.DataTexture(localSurvey(),localWidth,localWidth,T.RedFormat,T.UnsignedByteType);
  layers.needsUpdate=hits.needsUpdate=true;
  return {geo,layers,hits,dispose:()=>{geo.dispose();layers.dispose();hits.dispose();}};
}

const surfaceVertex=/* glsl */`
attribute float measured;
uniform float relief;
varying vec3 location;
varying float known;
void main(){
  known=measured;
  location=position;
  vec3 p=vec3(position.x,position.y*relief,position.z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  // 线框没有深度写入。仅收住远平面，保留视线上的真实视差和相机偏心投影。
  gl_Position.z=min(gl_Position.z,.999999*gl_Position.w);
}`;
const surfacePixel=/* glsl */`
varying vec3 location;
varying float known;
uniform float clock,weight,reveal;
uniform sampler2D layers,footprints;
uniform vec4 regions[${fields.length}];
${infectionPattern}
float ink(float p,float width){
  float d=max(.0001,fwidth(p));
  float v=abs(fract(p+.5)-.5);
  return (1.-smoothstep(d*width,d*(width+1.),v))*(1.-smoothstep(.17,.58,d));
}
float grid(vec2 p,float spacing,float width){
  return max(ink(p.x/spacing,width),ink(p.y/spacing,width));
}
vec3 palette(float k){
  if(k<.5)return vec3(.61,.021,.064);
  if(k<1.5)return vec3(.35,.044,.77);
  if(k<2.5)return vec3(.018,.38,.32);
  if(k<3.5)return vec3(.76,.207,.029);
  return vec3(.068,.23,.85);
}
float meander(float v,float phase){
  float d=abs(v);
  float k=smoothstep(1030.,2110.,d)*(1.-smoothstep(10300.,12550.,d));
  return k*(357.*sin(v*.00156+phase)+161.*sin(v*.00461-phase)+41.*sin(v*.0129));
}
vec4 chartSite(vec2 p){
  float bound=max(abs(p.x),abs(p.y));
  float level=clamp(floor(log(max(1.,bound/${(basePitch*beltWidth/2).toFixed(1)}))/log(3.))+1.,1.,3.);
  if(bound<${(basePitch*beltWidth/2).toFixed(1)})level=0.;
  float pitch=${basePitch.toFixed(1)}*pow(3.,level);
  vec2 index=floor(p/pitch)+${(beltWidth/2).toFixed(1)};
  index.y+=${beltWidth.toFixed(1)}*level;
  vec4 zone=texture2D(layers,(index+.5)/vec2(${beltWidth.toFixed(1)},${(4*beltWidth).toFixed(1)}));
  if(bound>=${horizon.toFixed(1)})zone.z=0.;
  return zone;
}
void main(){
  vec2 p=location.xz;
  float range=length(p);
  float footprint=max(.6,max(length(dFdx(p)),length(dFdy(p))));
  float plane=smoothstep(960.,1660.,range);
  float visible=mix(1.-reveal,1.-smoothstep(1.43,1.87,clock),plane);
  float wake=smoothstep(.0,.43,clock);
  float wave=log2(1.+range/540.)/9.32;
  float fade=weight*visible*(1.-smoothstep(.10+1.18*wake,.31+1.18*wake,wave));
  fade*=1.-smoothstep(.78,1.,range/${horizon.toFixed(1)});
  vec3 normal=normalize(cross(dFdx(location),dFdy(location)));
  if(normal.y<0.)normal=-normal;
  float ridge=max(0.,dot(normal,normalize(vec3(.52,.46,-.78))));
  float minor=grid(p,12.,.028);
  float major=grid(p,60.,.067);
  float survey=grid(p,300.,.102);
  float sector=grid(p,1500.,.185);
  float continent=grid(p,7500.,.19);
  float contour=ink(location.y/9.,.094)*smoothstep(.028,.36,length(normal.xz));
  if(fade<.001)discard;

  // 内区与实地共用菌床算法。远区采用相同的脉理，色块的外边界与统计面积共用一组半径。
  vec2 cell=(floor(p/12.)+.5)*12.;
  float metric=2.,kind=0.;
  // 四格采样与实际切面共用形状函数。格心编号直接还原到对应的光柱，外轮廓之外留出地势。
  vec2 uv=(p+.5+${localSpan.toFixed(1)})/${(2*localSpan).toFixed(1)};
  float id=floor(255.*texture2D(footprints,clamp(uv,0.,1.)).r+.5);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))id=0.;
  if(id>.5){
    vec4 local=regions[int(id)-1];
    metric=length(cell-local.xy)/local.z;
    kind=local.w;
  }else if(range>=1000.){
    vec2 habitat=p;
    habitat.x-=meander(habitat.y,.18);
    habitat.y-=meander(habitat.x,1.71);
    vec4 zone=chartSite(habitat);
    if(zone.z>.0){
      vec2 rel=(habitat-zone.xy)/zone.z;
      float angle=atan(rel.y,rel.x+.00001);
      float contourRadius=(1.+.093*sin(3.*angle+zone.w)+.056*cos(7.*angle-zone.w))/${shapeNorm.toFixed(9)};
      metric=length(rel)/contourRadius;
      kind=zone.w;
      float scale=max(1.,zone.z/180.);
      cell=(floor(p/(12.*scale))+.5)*12.;
      footprint/=scale;
    }
  }
  vec3 bloom=mycelium(cell,metric,max(footprint,5.));
  float coverage=id>.5?.39+.61*bloom.x:max(bloom.x,.45*(1.-smoothstep(.91,1.,metric)));
  float haze=smoothstep(2900.,21500.,range);
  float detail=1.-smoothstep(4600.,36000.,range);
  float seed=colonyHash(cell/12.);
  vec3 accent=palette(kind);
  vec3 bed=mix(vec3(.002,.009,.027),vec3(.01,.068,.087),smoothstep(-48.,26.,location.y));
  vec3 base=bed*(.56+1.09*ridge)*(.85+.21*seed);
  float chartNoise=.76+.24*known;
  float tint=coverage*(.65+.31*bloom.z);
  base=mix(base,accent*(.28+.20*ridge+.23*bloom.y),tint);
  base+=accent*(.067+.31*bloom.y)*coverage*(.49+.51*seed);
  if(id>.5)base+=vec3(.29,.009,.032)*coverage*(.56+.44*seed);
  vec3 line=mix(vec3(.028,.227,.291),accent*.71,coverage);
  float fault=smoothstep(.25,.77,colonyBand(p,.0019,footprint));
  base+=line*(.27*minor+.58*major+.46*survey+.28*sector+.23*continent)*(.63+.41*fault);
  base+=vec3(.071,.018,.047)*coverage*seed*seed;
  base+=vec3(.047,.29,.43)*contour*(.52+.35*ridge)*detail;
  base*=chartNoise;
  float edge=exp(-abs(wave-(.21+1.18*wake))*41.);
  base+=vec3(.15,.75,.95)*edge*(.21+.54*major+.21*survey);
  base=mix(base,vec3(.017,.054,.109)+vec3(.008,.07,.11)*continent,.81*haze);
  fade*=1.-.85*smoothstep(68000.,270000.,range);
  gl_FragColor=vec4(base,fade);
}`;

type SkyProps={sec:number;chart?:number;trails?:number;leader?:number;coarse?:CoarseHeightMap;beat?:number;reveal?:number};
function Chart({belts,surface,sec,beat,chart,reveal}:{belts:Belts;surface:Surface;sec:number;beat:number;chart:number;reveal:number}){
  const map=useMemo(()=>landscape(belts,surface),[belts,surface]);
  useEffect(()=>map.dispose,[map]);
  return <mesh geometry={map.geo} frustumCulled={false} renderOrder={1}>
    <shaderMaterial vertexShader={surfaceVertex} fragmentShader={surfacePixel} transparent depthTest={false} depthWrite={false}
      uniforms={{clock:{value:beat},weight:{value:chart},relief:{value:terrainScale(sec)},reveal:{value:reveal},
        regions:{value:zones},layers:{value:map.layers},footprints:{value:map.hits}}}/>
  </mesh>;
}

// 金色主星沿原来的切线接到林地。仅在远景抬高入射弧线，接近之前附加位移与速度均归零。
const intercept=(h:number)=>new T.Vector3(h*incoming.x,h,h*incoming.z);
const lead=new T.CubicBezierCurve3(new T.Vector3(138,618,227),new T.Vector3(272,510,38),
  intercept(startHeight+incoming.rise),intercept(startHeight));
export function scanLight(sec:number):V3{
  const t=clamp01((sec+.12)/(join+.12));
  const p=lead.getPoint(.055+.945*t*(.62+.38*t));
  const lift=1-smootherstep(.25,1.61,sec);
  const entry=1-smoothstep(0,.81,sec);
  return [p.x+159*lift+177*entry,p.y+745*lift+310*entry,p.z+342*lift+420*entry];
}
const amber:Rgb=[1.72,.77,.095],white:Rgb=[1.7,1.62,1.58];
function MainStar({sec,leader}:{sec:number;leader:number}){
  const tip=scanLight(sec),eye=scanLens(sec).eye;
  const distance=Math.hypot(eye[0]-tip[0],eye[1]-tip[1],eye[2]-tip[2]);
  // 同一束主光从星幕中接出。与外围一同进入实景时，保持与落地光头相近的宽度。
  const joinGround=smootherstep(1.24,1.59,sec)*(1-smootherstep(1.84,2.04,sec));
  const size=lerp(distance*.0045956,Math.min(8.98,distance*.0087),joinGround);
  const k=scanOpacity(sec)*leader;
  const dots:GlowItem[]=[
    {a:tip,color:amber,w:size*2.8,alpha:k*1.21},
    {a:tip,color:amber,w:size*7.1,alpha:k*.26},
    {a:tip,color:white,w:size,alpha:k*3.48,hot:.22},
  ];
  // 沿一条中心线把高空弧迹拉直，光头只取 scanLight。同一点叠两根不同方向的光带会使转折处短暂分叉。
  const down=smootherstep(1.685,1.99,sec);
  const strength=k*(1-smoothstep(2.12,2.31,sec));
  const span=Math.min(sec,1.66);
  const length=1.1*distance+280;
  let a=tip;
  for(let i=1;i<=54&&strength>0;i++){
    const t=i/54;
    const arc=scanLight(sec-span*t);
    const b:V3=[lerp(arc[0],tip[0],down),lerp(arc[1],tip[1]+t*length,down),lerp(arc[2],tip[2],down)];
    const glow=strength*(1-t*t)*(1-.72*smoothstep(.13,.85,t));
    dots.push({a,b,color:amber,w:size*lerp(.98-.7*t,1.34,down),alpha:glow*lerp(.49,.59,down)},
      {a,b,color:white,w:size*lerp(.41-.31*t,.38,down),alpha:glow*lerp(1.73,1.24,down),hot:.4});
    if(down>.001)dots.push({a,b,w:size*(2.43+2.42*t),color:[.062,.86,1.81],alpha:.12*glow*down});
    a=b;
  }
  return <GlowQuads items={dots} nearFade={[.8,2.6]} renderOrder={17}/>;
}

export function ScanFigures({sec,chart=1,trails=1,leader=1,coarse,beat=sec,reveal=0}:SkyProps){
  const belts=useMemo(distantBelts,[]);
  const surface=useMemo(()=>radarSurface(coarse),[coarse]);
  // 高空段没有体素世界代为补画。旁路粗图异步到达后，先画出地形与星雨，再由父层放行截图。
  const advance=useThree(s=>s.advance);
  useEffect(()=>{if(coarse)advance(performance.now());},[advance,coarse]);
  if(sec>=join)return null;
  return <>
    {beat<1.87&&chart>0&&<Chart belts={belts} surface={surface} sec={sec} beat={beat} chart={chart} reveal={reveal}/>}
    {beat<2.5&&trails>0&&<AerialRain belts={belts} heightAt={surface.heightAt} reveal={reveal} sec={sec} beat={beat} gain={trails} focus={scanLight(sec)}/>}
    {leader>0&&<MainStar sec={sec} leader={leader}/>}
  </>;
}
export function WorldScan({sec}:{sec:number}){
  return <>
    <ScanCamera sec={sec}/>
    <CelestialField sec={0} gain={.125}/>
    <ScanFigures sec={sec}/>
  </>;
}
