// 外圈复用实地的岩层、岩底、层间空洞和云。范围外只做远景取样，不在主落区增删任何块。
// 取样格固定在世界里，镜头推拉不换级。每个格自己的断裂时间和轴心交给近岛的 plateAt。
import { useEffect,useMemo } from 'react';
import * as T from 'three';
import { area,center,plateAt } from './天境断面.ts';
import { faces,islandBoxes,tissueLayer } from './天境方块.ts';
import { slabMotion } from './天境崩解.ts';
import { shelfLayer } from './体积云.tsx';
import { AetherRain,summitRain } from './天境光雨.tsx';
import { OuterAirBreak } from './云下焰流.tsx';
import { infectionPattern } from './菌床.ts';

const {width,height}=area;
const stride=4;
const nx=width/stride, nz=height/stride;
type Layer={bottom:number;top:number;side:number;cap:number;kind:number};

// 取每四格中靠近 8 格断面的真列，那里从顶到底全保留，没有剔除任何包围柱。
const sample=(cell:number)=>cell*stride+(cell%2===0?0:stride-1);
function strata(){
  const src=islandBoxes();
  const columns:number[][]=Array.from({length:nx*nz},()=>[]);
  for(let i=0;i<src.length;i+=8){
    // 只在原位置画建筑，不把真地牢复制到天边。
    if(src[i+7])continue;
    const kind=faces[src[i+6]].kind;
    if(kind!==1&&kind!==2&&kind!==3&&kind!==4&&kind!==8)continue;
    const x=src[i]-area.x,z=src[i+2]-area.z;
    const endX=x+src[i+3],endZ=z+src[i+5];
    for(let j=Math.floor(z/stride);j*stride<endZ;j++){
      if(sample(j)<z||sample(j)>=endZ)continue;
      for(let k=Math.floor(x/stride);k*stride<endX;k++){
        if(sample(k)>=x&&sample(k)<endX)columns[j*nx+k].push(i);
      }
    }
  }
  return columns.map(column=>{
    column.sort((a,b)=>src[a+1]-src[b+1]);
    const layers:Layer[]=[];
    for(const i of column){
      const f=faces[src[i+6]];
      const kind=f.kind===1?2:f.kind;
      const bottom=src[i+1],top=bottom+src[i+4];
      const last=layers.at(-1);
      if(last&&last.kind===kind&&last.top===bottom){
        last.top=top;
        last.cap=f.top;
      }else layers.push({bottom,top,side:f.side,cap:f.top,kind});
    }
    return layers;
  });
}

// 取材边上延续原来的末列，越过断面后渐移采样位置，避免四面对称或整块平铺。
// 折回只决定从原图取哪一列，岩层的起讫和形状取自同一根原列。
const reflect=(p:number,n:number)=>{
  const t=Math.abs(p)%(2*n);
  return Math.min(n-1,Math.floor(Math.min(t,2*n-t)));
};

export function distantBatch(){
  const columns=strata();
  const site:number[]=[],extent:number[]=[],slab:number[]=[],burst:number[]=[],skin:number[]=[];
  function tile(left:number,back:number,size:number){
    const distance=Math.max(area.x-left-size,left-area.x-width,area.z-back-size,back-area.z-height);
    if(distance<0&&left>=area.x&&left+size<=area.x+width&&back>=area.z&&back+size<=area.z+height)return;
    const x=left+size*.5-center[0],z=back+size*.5-center[2];
    // 整条俯冲、回拉航线的视锥包络。近处两边都带上，天边留出最大滚转和下坠偏移量。
    if(x>1072||Math.abs(z)>2560+1.68*Math.max(0,-x)||Math.hypot(x,z)>12288)return;
    const spacing=distance<96?4:distance<448?8:distance<1664?16:distance<4352?32:64;
    if(size>spacing){
      const half=size/2;
      tile(left,back,half);tile(left+half,back,half);
      tile(left,back+half,half);tile(left+half,back+half,half);
      return;
    }
    const spread=Math.min(246,Math.max(0,distance-8)*.26);
    const u=reflect((x+center[0]-area.x+spread*(Math.sin(z*.0023)+.31*Math.sin(x*.0056+z*.0032)))/stride,nx);
    const v=reflect((z+center[2]-area.z+spread*(Math.cos(x*.0027)+.34*Math.cos(z*.0051-x*.0033)))/stride,nz);
    const layers=columns[u+v*nx];
    if(!layers.length)return;
    const [gx,gy,gz,born,seed,dx,dz,direct]=plateAt(x,-35,z,0);
    // 近岛以外加快破裂的传播，最远处仍分批失去支撑。相邻格共用同一片板的角速度与重力。
    const beyond=Math.max(0,Math.hypot(gx,gz)-842);
    const start=born-.00116*beyond+.32*(1-Math.exp(-beyond/276));
    for(const layer of layers){
      const tree=layer.kind===3||layer.kind===8;
      if(tree&&size>8)continue;
      const side=tree?Math.min(size,4):size;
      site.push(x,(layer.bottom+layer.top)/2-center[1],z,0);
      extent.push(side,layer.top-layer.bottom,side,layer.kind);
      slab.push(gx,gy,gz,start);
      burst.push(seed,dx,dz,direct);
      skin.push(layer.side,layer.cap,(sample(u)+.5)/width,(sample(v)+.5)/height);
    }
  }
  for(let x=-12544;x<=960;x+=64)for(let z=-12544;z<=12160;z+=64)tile(x,z,64);
  return {site:new Float32Array(site),extent:new Float32Array(extent),slab:new Float32Array(slab),
    burst:new Float32Array(burst),skin:new Float32Array(skin)};
}

const vertex=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${slabMotion}
attribute vec4 skin;
varying vec3 uvTile,face,ray,rest;
varying vec4 layer,breakup;
void main(){
  vec3 source=site.xyz+position*extent.xyz;
  vec2 uv=abs(normal.y)>.5?source.xz:(abs(normal.z)>.5?vec2(source.x,-source.y):vec2(source.z,-source.y));
  uvTile=vec3(uv+vec2(.5,abs(normal.y)>.5?.5:0.),normal.y>.5?skin.y:skin.x);
  vec3 n=normal;
  float heat;
  vec3 p=islandMotion(n,heat);
  vec4 world=modelMatrix*vec4(p,1.);
  face=n;
  ray=cameraPosition-world.xyz;
  rest=source;
  layer=vec4(skin.zw,extent.w,heat);
  breakup=vec4(source.xz-slab.xz,skyTime-slab.w,burst.x);
  vec4 view=viewMatrix*world;
  // 延续地平线上的透视。极远景按视线等比收在远裁面内，保持前后顺序与 X/Y 投影。
  float depth=-view.z;
  if(depth>2440.)view.xyz*=(2440.+1350.*(depth-2440.)/(depth-1090.))/depth;
  gl_Position=projectionMatrix*view;
  #include <logdepthbuf_vertex>
}`;

const fragment=/* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${infectionPattern}
uniform highp sampler2DArray tiles;
uniform sampler2D rock;
uniform float skyTime;
varying vec3 uvTile,face,ray,rest;
varying vec4 layer,breakup;
void main(){
  #include <logdepthbuf_fragment>
  vec4 texel=texture(tiles,uvTile);
  vec3 color=texel.rgb;
  vec3 normalW=normalize(face);
  float dist=length(ray);
  if(layer.z==3.||layer.z==8.){
    if(layer.z==3.&&texel.a<.32)discard;
    color/=max(.48,texel.a);
    color*=mix(vec3(.75,.55,.61),vec3(1.19,.78,.77),colonyBand(rest.xz+17.,.068,length(fwidth(uvTile.xy))));
  }else if(layer.z==4.){
    color=mix(color,vec3(.28,.53,.81),.48)*.62;
  }else{
    vec2 surface=textureLod(rock,layer.xy,0.).rg;
    float below=surface.x*255.-${center[1]}.0-rest.y;
    if(surface.y>.5&&below>=-.05&&below<2.65){
      vec3 colony=mycelium(rest.xz,.32,length(fwidth(uvTile.xy)));
      vec3 tissue=texture(tiles,vec3(uvTile.xy,${tissueLayer+2}.0)).rgb;
      vec3 outer=mix(vec3(.043,.004,.018),vec3(.24,.021,.03),smoothstep(.26,.82,colony.z));
      vec3 infection=mix(tissue*vec3(.8,.49,.85),outer,.63)+vec3(.137,.014,.005)*colony.y;
      color=mix(color,infection,(.96-.35*smoothstep(0.,.8,below))*(1.-smoothstep(.81,2.62,below)));
    }
  }
  float fold=smoothstep(2.67,5.15,skyTime);
  float direct=max(0.,dot(normalW,normalize(vec3(.44,.46,-.85))));
  vec3 ambient=mix(vec3(.095,.142,.225),vec3(.34,.43,.62),.49+.49*normalW.y);
  vec3 sunlight=mix(vec3(1.68,1.33,1.05),vec3(1.6,.384,.143),fold);
  vec3 c=color*(ambient+direct*sunlight)*(1.-fold*.57);
  float hot=smoothstep(3.53,5.27,skyTime)*max(0.,-normalW.y);
  c+=hot*hot*vec3(.55,.092,.014)+layer.w*vec3(.42,1.89,3.24);
  vec3 mist=mix(vec3(.13,.364,.74),vec3(.102,.022,.066),fold);
  float air=1.-exp(-.00000021*dist*dist);
  float horizon=exp(-abs(ray.y/dist-.015)*6.1);
  vec3 edge=mix(vec3(.27,.43,.69),vec3(.159,.076,.141)+vec3(.128,.054,.021)*horizon,fold);
  mist=mix(mist,edge,smoothstep(1960.,6100.,dist));
  vec3 viewColor=mix(c,mist,min(.83,air));
  // 俯拍看不到多数岩板的底面，先让开裂的矿层截面发热。云不发火，亮纹锁在断片原坐标上。
  if(layer.z==2.&&skyTime>3.49){
    float seed=breakup.w;
    float life=min(breakup.z-.06-.21*fract(seed*61.3),skyTime-3.49);
    float plume=smoothstep(0.,.19,life)*(1.-.38*smoothstep(.71,1.63,life));
    float charge=smoothstep(.27,.95,fract(seed*31.71));
    float footprint=length(fwidth(uvTile.xy));
    vec2 coord=rest.xz+rest.y*vec2(.71,-.36);
    float knot=colonyBand(coord,.045,footprint);
    float vein=colonyBand(coord.yx+8.5*knot,.092,footprint);
    float fissure=1.-smoothstep(.034,.155,abs(.64*vein+.36*knot-.46));
    float lip=smoothstep(18.,32.,max(abs(breakup.x),abs(breakup.y))+8.*(knot-.5));
    float exposed=max(lip,.85*(1.-abs(normalW.y)));
    float hotEdge=plume*charge*fissure*exposed*(.17+.83*smoothstep(.28,.63,knot));
    // 发射光随距离单独衰减，远端仍有细亮边，厚雾中的石体保持原亮度。
    float transmittance=exp(-.00028*dist);
    viewColor+=vec3(2.56,.434,.043)*hotEdge*transmittance;
    viewColor+=vec3(1.72,.82,.138)*hotEdge*hotEdge*transmittance;
  }
  gl_FragColor=vec4(viewColor,1.-smoothstep(5600.,11500.,dist));
}`;

type Factory=(data:Record<string,Float32Array>)=>T.InstancedBufferGeometry;
export function DistantIslands({surface,geometryOf,mask}:{mask:Uint8Array;surface:T.ShaderMaterial;geometryOf:Factory}){
  const field=useMemo(()=>{
    const source=distantBatch();
    const geometry=geometryOf(source);
    const material=new T.ShaderMaterial({uniforms:surface.uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true});
    const mesh=new T.Mesh(geometry,material);
    mesh.frustumCulled=false;
    mesh.layers.enable(shelfLayer);
    mesh.renderOrder=-4;
    const rain=summitRain(source,mask,true);
    return {mesh,source,rain,dispose(){geometry.dispose();material.dispose();}};
  },[surface,geometryOf,mask]);
  useEffect(()=>()=>field.dispose(),[field]);
  const sec=surface.uniforms.skyTime.value as number;
  return <>
    <primitive object={field.mesh} dispose={null}/>
    {sec<4.26&&<AetherRain field={field.rain} sec={sec}/>}
    {sec>3.49&&<OuterAirBreak peaks={field.rain.peaks} source={field.source} sec={sec}/>}
  </>;
}
