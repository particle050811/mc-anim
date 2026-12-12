// 完整地表与实际挖开后的地形使用各自的区段网格。两者在同一个世界坐标判定
// 冲击抵达时刻，保留侧壁、彻底移除洞底。倒放、跳帧时不会把渲染顺序当作物理状态。
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { voxelMaterial } from '@engine/voxel/材质.ts';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import type { TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import tendon from 'asset:贴图/天陨/fibrous_flesh';
import { anchor, locations, terrainIds, type Realm } from './地形.ts';
import { cuts, frontRadius, scarCapacity, scars, waveRadius } from './地壳.ts';
import { infectionPattern } from './菌床.ts';
import { scorchedWallGLSL } from './焚痕.tsx';

const none: LandmarkCutout[]=[];
type WorldProps={
  realm: Realm; sec:number; center:number[]; view:TerrainCanvasView; clearPlants?:number[][];
};
const surfaceGLSL=/* glsl */ `
varying vec3 localHit;
uniform vec4 wounds[${scarCapacity}];
uniform float woundLevels[${scarCapacity}];
uniform vec3 boundaryColor;
uniform float groundTime, cave, allClear, cloudIsland, homeland;
uniform sampler2D infectionTex, tendonTex;
${infectionPattern}
`;
const fracture=/* glsl */ `
  vec2 bed=floor(localHit.xz+.5);
  vec3 side=abs(normalize(cross(dFdx(localHit),dFdy(localHit))));
  float wallReveal=0., movingFront=1.e6;
  float front=1.e6, spread=1.e6, waveHot=0., falloff=1.;
  for(int i=0;i<${scarCapacity};i++){
    vec4 point=wounds[i];
    if(point.w<1.)continue;
    float d=length(bed-point.xy);
    spread=min(spread,d/point.w);
    if(point.z>0.){
      float k=d-point.z;
      float band=clamp(.012*point.w,.55,6.);
      float endPulse=1.-smoothstep(.84,1.,point.z/point.w);
      // 挖除按整列推进；辐光只沿断面的表层熔脉流动，不跟着同一列一路照到基岩。
      float veinHeight=7.*(colonyValue(bed*.043)-.5);
      float warmth=exp(-abs(localHit.y-woundLevels[i]-veinHeight)/10.);
      waveHot=max(waveHot,exp(-abs(k)/band)*endPulse*mix(.19*warmth,1.,side.y));
      if(endPulse>.01) movingFront=min(movingFront,k);
      if(d>point.w*.76 && d<point.w+9.) wallReveal=max(wallReveal,point.z/point.w);
      front=min(front,k);
    }
  }
  // 寄染和热光局限在熔岩海附近。挖除则不受高度限制，连下界岩顶一起贯穿。
  if(cave>.5) falloff=smoothstep(-18.,-16.,localHit.y)*(1.-smoothstep(15.,23.,localHit.y));
  #ifdef POST_IMPACT
    // 斜看时开口会先露出背壁。用最终体素剖面衬在还没塌落的原地表下，让深度测试决定可见部分。
    if(front>0. && allClear<.5 && (side.y>.5 || wallReveal<.025)) discard;
  #else
    if(front<=0.) discard;
  #endif
`;

const pigment=/* glsl */ `
  #ifndef POST_IMPACT
    vec2 uv=side.y>.5?localHit.xz:(side.z>.5?localHit.xy:localHit.zy);
    vec2 wallBed=bed+(1.-side.y)*floor(localHit.y)*vec2(.52,.83);
    float footprint=max(.1,max(length(dFdx(localHit)),length(dFdy(localHit))));
    vec3 bloom=mycelium(wallBed,spread,footprint);
    // 两处草地的低侧留暗红细脉，离开主丘后恢复原有菌床分布；高处悬岛与裸崖仍按原空间分布。
    float mask=bloom.x*falloff, vein=bloom.y;
    if(max(cloudIsland,homeland)>.5 && dot(bed,bed)<400. && abs(localHit.y)<8.5){
      float nerve=colonyBand(bed+vec2(38.,-27.),.088,footprint);
      float low=1.-smoothstep(2.5,8.5,abs(localHit.y));
      float apron=1.-smoothstep(10.,18.,length(bed)+(nerve-.5)*4.);
      mask=max(mask,low*apron*(.62+.28*smoothstep(.19,.70,nerve)));
    }
    float tone=bloom.z;
    vec2 tile=fract(uv+vec2(.5,side.y>.5?.5:0.));
    vec3 skin=mix(texture2D(infectionTex,tile).rgb,texture2D(tendonTex,tile).rgb,
        smoothstep(.47,.84,vein*.5+.55*tone));
    float distanceMix=smoothstep(44.,139.,length(vViewPosition));
    skin=mix(skin*vec3(.76,.52,1.04),vec3(.121,.014,.029),distanceMix);
    vec3 flesh=skin*mix(vec3(.23,.32,.74),vec3(1.12,.81,.84),smoothstep(.26,.85,tone));
    vec3 scattered=clamp(outgoingLight/max(diffuseColor.rgb,vec3(.043)),vec3(.14,.096,.24),vec3(1.94));
    float pulse=.68+.32*sin(groundTime*7.38-length(bed)*.12+tone*2.9);
    float wet=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),.0,1.),4.);
    vec3 infected=flesh*mix(vec3(.64,.55,.72),scattered,.72)*(.63+.32*side.y);
    infected+=vec3(.043,.005,.012)*vein*(.45+.84*pulse)*smoothstep(.31,.68,tone);
    infected+=vec3(.071,.069,.092)*wet*(.2+.8*vein)*smoothstep(.25,.72,tone);
    outgoingLight=mix(outgoingLight,infected,.965*mask);
  #else
    ${scorchedWallGLSL}
    if(homeland>.5&&groundTime>5.2){
      // 远山先接光，林地再变暖。明暗交界在真实世界坐标中推进，视角拉远时不会跟着屏幕走。
      float ground=dot(localHit.xz,vec2(-.715,.699))+.79*localHit.y;
      float line=mix(1320.,-720.,smoothstep(5.43,8.64,groundTime));
      float warming=smoothstep(5.2,6.76,groundTime);
      float lit=smoothstep(line-268.,line+244.,ground);
      outgoingLight*=mix(vec3(1.),vec3(.21,.139,.29),warming*(1.-lit));
      outgoingLight+=vec3(.26,.104,.021)*lit*(1.-lit)*warming*side.y;
    }
  #endif
  // 正面开裂先传出一道不规则亮缝。细密的热斑只贴住断口，留下岩层厚度和飞石轮廓。
  float branch=colonyValue(.112*bed)+.32*colonyValue(.47*bed);
  float seam=1.-smoothstep(.019,.074,abs(branch-.637));
  float advance=step(0.,movingFront)*(1.-smoothstep(0.,11.+5.*seam,movingFront))*side.y;
  #ifdef POST_IMPACT
    // 断壁先见冷暗的岩层，随冲击前沿经过逐步受光。正面始终不重复绘制裂缝。
    if(allClear<.5) outgoingLight*=mix(.18,1.,1.-smoothstep(-1.,43.,front));
    advance=0.;
  #endif
  outgoingLight+=boundaryColor*falloff*(waveHot*(.41+1.23*branch*branch)+seam*advance*1.24)
    *mix(1.,.28+.72*side.y,cloudIsland);
`;

// 只给本片实例的材质副本加寄染和冲击判定。三维引擎与其他作品继续共用原始图集。
function Skin({realm,sec,after,children}:{realm:Realm;sec:number;after:boolean;children:ReactNode}){
  const ref=useRef<T.Group>(null);
  const fx=useMemo(()=>{
    const sources=new Map<T.Material,T.Material>();
    const originals=new Map<T.Material,T.Material>();
    const wounds=Array.from({length:scarCapacity},()=>new T.Vector4());
    const levels=Float32Array.from(wounds,(_,i)=>scars(realm)[i]?.y??0);
    const clock={value:0}, done={value:0};
    const palette={nether:[1,.19,.021],sky:[.38,.91,1],end:[.86,.32,1],earth:[1,.47,.085]};
    const color=new T.Color().fromArray(palette[realm]);
    const origin=new T.Vector3(...anchor(realm));
    const water=voxelMaterial('水');
    const material=(base:T.Material)=>{
      if(originals.has(base)||!(base instanceof T.MeshStandardMaterial))return base;
      const prev=sources.get(base);
      if(prev)return prev;
      const patch=base.clone();
      // 原岩与切面在未贯穿的区域共面，原表皮优先，避免两种材质交替闪烁。
      if(after){patch.polygonOffset=true;patch.polygonOffsetUnits=1;}
      const lava=realm==='nether'&&base===water;
      if(lava){
        patch.roughness=.96;
        patch.transparent=false;
        patch.depthWrite=true;
      }
      patch.onBeforeCompile=(sh,renderer)=>{
        base.onBeforeCompile(sh,renderer);
        if(lava)sh.uniforms.waterReflMax={value:0};
        Object.assign(sh.uniforms,{
          wounds:{value:wounds},woundLevels:{value:levels},groundTime:clock,allClear:done,blockOrigin:{value:origin},boundaryColor:{value:color},
          infectionTex:{value:entityTexture(png(malignant))},tendonTex:{value:entityTexture(png(tendon))},
          homeland:{value:realm==='earth'?1:0}, cave:{value:realm==='nether'?1:0}, cloudIsland:{value:realm==='sky'?1:0},
        });
        sh.vertexShader='varying vec3 localHit; uniform vec3 blockOrigin;\n'+sh.vertexShader
          .replace('#include <project_vertex>', 'localHit=(modelMatrix*vec4(transformed,1.)).xyz-blockOrigin;\n#include <project_vertex>');
        sh.fragmentShader=(after?'#define POST_IMPACT\n':'')+surfaceGLSL+sh.fragmentShader
          .replace('#include <clipping_planes_fragment>',fracture+'\n#include <clipping_planes_fragment>')
          .replace('#include <opaque_fragment>',pigment+'\n#include <opaque_fragment>');
      };
      patch.customProgramCacheKey=()=>base.customProgramCacheKey()+'|天陨|'+after+'|'+lava;
      sources.set(base,patch);
      originals.set(patch,base);
      return patch;
    };
    const update=(obj:T.Object3D,reset=false)=>{
      const mesh=obj as T.Mesh;
      if(!mesh.isMesh)return;
      const swap=reset?(m:T.Material)=>originals.get(m)??m:material;
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(swap):swap(mesh.material);
    };
    return { wounds,clock,done,update,dispose:()=>sources.forEach(m=>m.dispose()) };
  },[realm,after]);
  useEffect(()=>{
    const root=ref.current;
    return ()=>{root?.traverse(node=>fx.update(node,true));fx.dispose();};
  },[fx]);
  useFrame(()=>{
    fx.clock.value=sec;
    fx.done.value=scars(realm).every(s=>waveRadius(realm,s,sec)>=s.r)?1:0;
    scars(realm).forEach((site,i)=>{
      fx.wounds[i].set(site.x,site.z,frontRadius(realm,site,sec),site.r);
    });
    ref.current?.traverse(node=>fx.update(node));
  },-.1);
  return <group ref={ref}>{children}</group>;
}

function Ground({realm,sec,center,view,clearPlants,after}:WorldProps&{after:boolean}){
  const data=useImportedTerrain(terrainIds(realm)[0],after?cuts(realm):none);
  if(!data)return null;
  if(data.origin.some((v,i)=>v!==locations[realm].origin[i]))
    throw new Error('地形包原点变化，须重测落点 '+realm);
  return <Skin realm={realm} sec={sec} after={after}>
    <group rotation={[-Math.PI/2,0,0]}>
      <VoxelWorld worldKey={data.key+(after?'|断面':'|入侵')} source={data.source} center={center}
        far={view.farM} pixel={view.pixel} heightRange={view.heightRange} clearPlants={clearPlants}/>
    </group>
  </Skin>;
}

export function BreakableWorld(props:WorldProps){
  const points=scars(props.realm);
  const showAfter=props.sec>points[0].at;
  const showBefore=points.some(site=>waveRadius(props.realm,site,props.sec)<site.r);
  return <>
    {showBefore&&<Ground {...props} after={false}/>}
    {showAfter&&<Ground {...props} after/>}
  </>;
}
