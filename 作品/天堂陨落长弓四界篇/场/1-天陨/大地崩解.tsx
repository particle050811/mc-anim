// 完整地表与实际挖开后的地形使用各自的区段网格。两者在同一个世界坐标判定
// 冲击抵达时刻，保留侧壁、彻底移除洞底。倒放、跳帧时不会把渲染顺序当作物理状态。
import canopyData from 'asset:数据/天陨/林冠遮光';
import { base64Bytes } from '@engine/core/base64.ts';
import { reentries } from './再入航迹.ts';
import { novaBearing, returnLight } from './耀变.ts';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { voxelMaterial } from '@engine/voxel/材质.ts';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import type { TerrainCanvasView } from '@engine/voxel/地形视图.ts';
import { terrainInRegions } from '@engine/voxel/局部地形.ts';
import type { VoxelSource } from '@engine/voxel/生成.ts';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import crack from 'asset:贴图/镜头/6-3-2/方块/裂纹9';
import { landings } from './落地计划.ts';
import malignant from 'asset:贴图/天陨/malignant_flesh';
import tendon from 'asset:贴图/天陨/fibrous_flesh';
import { anchor, locations, terrainIds, type Realm } from './地形.ts';
import { cuts, firstDrill, faultBins, faultScale, frontRadius, scarCapacity, scars, waveRadius } from './地壳.ts';
import { colors } from './林地落点.ts';
import { roofHit } from './穹顶轨道.ts';
import { roofCuts } from './穹顶岩层.ts';
import { endMask, coastNormal } from './末地菌落.ts';
import { infectionPattern } from './菌床.ts';
import { plantCover } from './寄染植被.ts';
import { scorchedWallGLSL } from './焚痕.tsx';

const canopy=canopyData as unknown as {width:number;heights:string};
const none: LandmarkCutout[]=[];
type WorldProps={
  realm: Exclude<Realm,'sky'>; sec:number; center:number[]; view:TerrainCanvasView; clearPlants?:number[][];
};
const surfaceGLSL=/* glsl */ `
varying vec3 localHit;
uniform sampler2D faultAtlas;
uniform vec4 wounds[${scarCapacity}];
uniform float woundLevels[${scarCapacity}];
uniform vec3 boundaryColor;
uniform float groundTime, cave, allClear, homeland;
uniform sampler2D infectionTex, tendonTex;
#ifdef END_GROUND
${coastNormal}
#endif
#ifndef POST_IMPACT
uniform sampler2D breakTex;
uniform vec2 breakWindow;
#endif
#ifdef FOREST
uniform sampler2D summit;
uniform vec3 lightRay;
uniform float skyFlash;
uniform vec4 firefalls[4];
uniform vec4 glintColors[${scarCapacity}];
#endif
${infectionPattern}
`;
// CPU 裁去整片必被丢弃的断面和着色器的落点判断共用同一外界。保留原浮点字面量。
const reachFactor = 1.56;
const reachMargin = 11;
const fracture=/* glsl */ `
  vec2 bed=floor(localHit.xz+.5);
  vec3 side=abs(normalize(cross(dFdx(localHit),dFdy(localHit))));
  vec3 glancing=vec3(0.);
  float wallReveal=0., movingFront=1.e6, faultMark=0., surfaceBuckling=0.;
  float front=1.e6, spread=1.e6, waveHot=0., falloff=1.;
  for(int i=0;i<${scarCapacity};i++){
    vec4 point=wounds[i];
    if(point.w<1.)continue;
    float d=length(bed-point.xy);
    spread=min(spread,d/point.w);
    if(point.z>0. && d<point.w*${reachFactor}+${reachMargin}.){
      // 易碎坡向和残留的岩舌由贯穿网格给定。每块 4×4 顶面、侧壁与开口取同一个方位。
      vec2 cell=floor(bed*.25)*4.+1.5-point.xy;
      float heading=atan(cell.y,cell.x)*.15915494309+.5;
      int slot=int(floor(fract(heading)*${faultBins}.));
      float shoulder=texelFetch(faultAtlas,ivec2(slot,i),0).r;
      float k=d-point.z*shoulder;
      #ifdef FOREST
        if(i>0 && groundTime<0.){
          vec4 light=glintColors[i];
          float dt=groundTime-light.w;
          float vertical=localHit.y-woundLevels[i];
          if(dt>=-.000001 && dt<.42){
            float reach2=d*d+vertical*vertical;
            float strength=exp(-max(dt,0.)*8.5);
            glancing+=light.xyz*strength*(.34*exp(-reach2/3400.)+2.5*exp(-reach2/665.)+4.*exp(-reach2/104.));
          }
        }
      #endif
      float band=clamp(.014*point.w,.63,7.);
      float reach=point.z/point.w;
      float endPulse=1.-smoothstep(.84,1.,reach);
      float veinHeight=7.*(colonyValue(bed*.043)-.5);
      float warmth=exp(-abs(localHit.y-woundLevels[i]-veinHeight)/10.);
      waveHot=max(waveHot,exp(-abs(k)/band)*endPulse*mix(.19*warmth,1.,side.y));
      // 切面表层留一圈受压翻折的暗沿和斜向破碎线，放射缝在波前过后才烧亮。
      if((homeland>.5 || cave>.5)&&k>-9. && k<.51*point.w && d>point.w*.18){
        float grain=colonyValue(bed*.064);
        float stone=colonyValue(.024*bed+grain*.07);
        float radial=heading*12.+stone*.32+grain*.091+1.83*log(1.+.0022*d);
        float narrow=abs(fract(radial)-.5);
        float weak=1.-smoothstep(.008,.035+.021*grain,narrow);
        float cutline=abs(k-.078*point.w-15.*(stone-.5)-3.*(grain-.5));
        float lateral=1.-smoothstep(.45,1.8,cutline);
        float strain=(1.-smoothstep(1.,.485*point.w,max(.0,k)))*smoothstep(.045,.64,reach);
        float nearTop=mix(warmth*warmth,1.,side.y);
        faultMark=max(faultMark,max(weak,.72*lateral)*strain*nearTop);
        surfaceBuckling=max(surfaceBuckling,(.23+.77*stone)*exp(-abs(k-6.)*.052)*nearTop*strain);
      }
      if(endPulse>.01)movingFront=min(movingFront,k);
      if(d>point.w*.59 && d<point.w+9.)wallReveal=max(wallReveal,reach);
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

// 下界岩顶在 Y=128，局部高度 78。拉远后一格只剩几个像素，体素图集已混到平均色。
// 仍用原基岩贴图的纹理起伏调制受光。焦边只跟着已到达附近的断裂前沿，和剖面共用炭化层理。
const netherCap=/* glsl */ `
  if(localHit.y>77.4&&side.y>.95&&wounds[0].z>.01){
    float stratum=colonyValue(bed*.028+vec2(12.5,-1.2));
    float grain=colonyValue(bed*.123+stratum);
    float tileId=vTex.x-4096.*floor(vTex.x/4096.+.001);
    vec2 offset=vec2(stratum,grain)*vec2(11.,4.);
    vec2 tileUV=fract((bed+.5+floor(offset))/16.);
    float grainLight=textureLod(blockAtlas,atlasUv(tileId,tileUV),.5).g;
    float meanLight=textureLod(blockAtlas,atlasUv(tileId,vec2(.5)),4.).g;
    float stone=clamp(grainLight/max(meanLight,.01),.4,1.8);
    float shade=(.39+.47*stratum+.28*grain)*(.67+.33*stone);
    float exposed=smoothstep(.1,.65,wounds[0].z/wounds[0].w);
    vec3 baseRock=outgoingLight*mix(1.,shade,exposed);
    float approach=1.-smoothstep(0.,24.+27.*stratum,front);
    if(approach>0.){
      ${scorchedWallGLSL}
    }
    outgoingLight=mix(baseRock,outgoingLight,approach);
  }
`;

const pigment=/* glsl */ `
  #ifndef POST_IMPACT
    vec2 uv=side.y>.5?localHit.xz:(side.z>.5?localHit.xy:localHit.zy);
    vec2 wallBed=bed+(1.-side.y)*floor(localHit.y)*vec2(.52,.83);
    float footprint=max(.1,max(length(dFdx(localHit)),length(dFdy(localHit))));
    vec3 bloom=mycelium(wallBed,spread,footprint);
    // 两处草地的低侧留暗红细脉，离开主丘后恢复原有菌床分布；高处悬岛与裸崖仍按原空间分布。
    float mask=bloom.x*falloff, vein=bloom.y;
    if(homeland>.5 && dot(bed,bed)<400. && abs(localHit.y)<8.5){
      float nerve=colonyBand(bed+vec2(38.,-27.),.088,footprint);
      float low=1.-smoothstep(2.5,8.5,abs(localHit.y));
      float apron=1.-smoothstep(10.,18.,length(bed)+(nerve-.5)*4.);
      mask=max(mask,low*apron*(.62+.28*smoothstep(.19,.70,nerve)));
    }
    // 避免整块菌膜盖住模组树皮和菌叶的纹理。
    mask*=1.-.88*blightPlant;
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
    if(cave<.5&&homeland<.5){
      // 沿用全环三成多的寄染掩码。把天然岛石起伏保留在红色外皮下，断裂内侧才露出浅色原岩。
      float fold=colonyBand(wallBed+vec2(7.,23.),.017,footprint);
      vec3 dermis=mix(vec3(.115,.005,.021),vec3(.342,.022,.045),smoothstep(.18,.86,.62*fold+.38*tone));
      dermis=mix(dermis,infected,.37)+vec3(.037,.001,.008)*vein;
      dermis*=mix(vec3(.73,.63,.71),scattered,.46);
      #ifdef END_GROUND
      float contaminated=landInfection(bed);
      outgoingLight=mix(outgoingLight,mix(dermis,infected,.89*mask),contaminated*(1.-.85*blightPlant));
      #endif
    }else outgoingLight=mix(outgoingLight,infected,.965*mask);
  #else
    if(max(cave,homeland)<.5){
      float fieldValue=colonyValue(bed*.035);
      vec3 stain=mix(vec3(.074,.002,.016),vec3(.225,.012,.032),fieldValue);
      #ifdef END_GROUND
      outgoingLight=mix(outgoingLight,stain,.96*landInfection(bed)*side.y*smoothstep(-20.,-3.,localHit.y)*(1.-.85*blightPlant));
      #endif
    }
    ${scorchedWallGLSL}
    #ifdef FOREST
    if(groundTime>4.59){
      vec3 lightTint=vec3(1.45,.262,.014);
      for(int i=0;i<4;i++){
        vec4 crash=firefalls[i];
        float t=groundTime-crash.w;
        float range=length(localHit-crash.xyz);
        float lead=step(-.000001,t);
        float flash=lead*exp(-max(.0,t)*3.55);
        float cloud=exp(-range*.013);
        float wave=exp(-abs(range-242.*t)*.086)*lead*(1.-smoothstep(.15,.75,t));
        outgoingLight+=lightTint*(flash*cloud*3.16+.72*wave);
        if(t>.01){
          float mark=1.-smoothstep(27.,68.,range);
          outgoingLight*=1.-mark*.73*smoothstep(.09,.52,t);
          outgoingLight+=lightTint*mark*.43*exp(-1.66*t);
        }
      }
    }
    if(skyFlash>.0001){
      // 在实际取自老林的树冠高度图中沿入射方向查遮挡。贯穿列高度为零，背光的真实断壁保留长影。
      vec3 n=normalize(cross(dFdx(localHit),dFdy(localHit)));
      float facing=max(0.,dot(n,lightRay));
      float shade=0.;
      for(int j=0;j<18;j++){
        float travel=2.8+float(j)*(1.65+.337*float(j));
        vec3 test=localHit+travel*lightRay;
        vec2 st=((test.xz-vec2(-798.,-648.))*.5+.5)/768.;
        float top=255.*textureLod(summit,clamp(st,0.,1.),0.).r;
        shade=max(shade,smoothstep(-.1,2.6+.017*travel,top-110.-test.y));
      }
      float direct=(.12+.88*facing)*(1.-.985*shade);
      float glow=smoothstep(-117.,-24.,localHit.y);
      vec3 diffuse=max(outgoingLight,vec3(.021,.016,.014));
      vec3 amber=vec3(1.,.52,.138);
      outgoingLight*=1.-.45*shade*skyFlash;
      outgoingLight+=skyFlash*amber*(.027+.84*direct+5.8*sqrt(diffuse)*direct)*(.17+.83*glow);
    }
    #endif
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
  if(homeland>.5&&groundTime<0.)outgoingLight*=smoothstep(-1.81,-1.2073,groundTime);
  #ifdef FOREST
    outgoingLight+=glancing*(.25+sqrt(max(outgoingLight,vec3(0.)))*1.32);
  #endif
  // 灰烬底下仍能看见起伏的暗红热带。按岩顶实际表面取样，避免光片与地面相交。
  if(cave>.5 && localHit.y>77.4 && groundTime<-.72){
    vec2 grain=localHit.xz;
    float fade=1.-smoothstep(-.955,-.72,groundTime);
    float bedrock=colonyValue(grain*.069+.73);
    float shadow=colonyValue(grain*.11+.6*bedrock);
    float crack=colonyValue(floor(grain)*.097+1.34*bedrock);
    float flicker=colonyValue(grain*.76+1.97*crack);
    float ember=exp(-abs(crack-.63)*23.)*smoothstep(.55,.8,flicker);
    float haze=exp(-abs(.31*grain.x+grain.y+9.*shadow)*.52);
    vec3 low=vec3(.012,.004,.007)+outgoingLight*vec3(.45,.39,.42);
    low*=.47+.73*bedrock+.41*shadow;
    low+=vec3(.38,.043,.004)*(.19*haze+.61*ember)*smoothstep(.2,.76,bedrock)*step(${roofHit},groundTime);
    outgoingLight=mix(outgoingLight,low,fade);
  }
  // 正面开裂先传出一道不规则亮缝。细密的热斑只贴住断口，留下岩层厚度和飞石轮廓。
  float branch=colonyValue(.112*bed)+.32*colonyValue(.47*bed);
  float seam=1.-smoothstep(.019,.074,abs(branch-.637));
  float advance=step(0.,movingFront)*(1.-smoothstep(0.,11.+5.*seam,movingFront))*side.y;
  #ifdef POST_IMPACT
    // 断壁先见冷暗的岩层，随冲击前沿经过逐步受光。正面始终不重复绘制裂缝。
    if(allClear<.5) outgoingLight*=mix(.18,1.,1.-smoothstep(-1.,43.,front));
    advance=0.;
  #else
    // 原版挖掘裂纹只在将被抛起的完整格上。纹理随格心转向，切掉的列和断口下方都不画裂纹。
    float strainAge=groundTime-breakWindow.x;
    float limit=breakWindow.y;
    float ahead=length(bed-wounds[0].xy)-wounds[0].z;
    float reach=8.;
    if(limit>0. && strainAge>=0. && strainAge<limit && dot(normal,viewMatrix[1].xyz)>.92 && ahead>=0. && ahead<reach){
      vec2 blockUv=fract(localHit.xz+.5);
      if(mod(bed.x+bed.y,2.)>.5)blockUv=vec2(1.-blockUv.y,blockUv.x);
      vec4 mark=texture2D(breakTex,blockUv);
      float split=(1.-smoothstep(.5,reach,ahead))*(1.-smoothstep(.63*limit,limit,strainAge));
      split*=1.-smoothstep(4.,14.,abs(localHit.y-woundLevels[0]));
      // 裂纹9的两个明度字节为 61 和 155。采样已从 sRGB 转成线性颜色。
      if(mark.a>.5){
        vec3 edge=mark.r<.17 ? vec3(.007,.004,.009) : boundaryColor*(.66+.41*branch);
        outgoingLight=mix(outgoingLight,edge,.84*split);
        advance*=1.-.67*split;
        waveHot*=1.-.73*split;
      }
    }
  #endif
  // 边缘裂隙先暗后熄，避免贯穿后整座地面发光。
  outgoingLight*=1.-falloff*(.76*faultMark+.19*surfaceBuckling);
  outgoingLight+=boundaryColor*falloff*min(1.,faultMark)*(.11+.52*branch)*(.19+surfaceBuckling);
  outgoingLight+=boundaryColor*falloff*(waveHot*(.41+1.23*branch*branch)+seam*advance*1.24)
    ;
`;

// 下界最后一道波前在 3.45 秒展开完。原岩表皮和贯穿剖面保留到切镜，避免整片岩顶与熔岩同时换材质。
// 两层仍按 front 逐列让出洞口，贯穿后由 cuts 里的真实断壁承接。
const cutSurfaceOnly=(realm:Realm,sec:number)=>
  realm!=='nether'&&scars(realm).every(s=>waveRadius(realm,s,sec)>=s.r);

// 只给本片实例的材质副本加寄染和冲击判定。三维引擎与其他作品继续共用原始图集。
// 同一机位切换地形包时可能重挂已经换过材质的网格，始终从未着色的底材出发。
const rawMaterial=new WeakMap<T.Material,T.Material>();
function Skin({realm,sec,after,children}:{realm:Realm;sec:number;after:boolean;children:ReactNode}){
  const ref=useRef<T.Group>(null);
  const fx=useMemo(()=>{
    const plants=plantCover(realm);
    const sources=new Map<T.Material,T.Material>();
    const originals=new Map<T.Material,T.Material>();
    const wounds=Array.from({length:scarCapacity},()=>new T.Vector4());
    const levels=Float32Array.from(wounds,(_,i)=>scars(realm)[i]?.y??0);
    const clock={value:0}, done={value:0};
    const crackPlan=landings[realm].cracks;
    const extent=realm==='end'?endMask():null;
    const bins=new Uint8Array(faultBins*scarCapacity).fill(255);
    scars(realm).forEach((site,i)=>bins.set(faultScale(realm,site),faultBins*i));
    const atlas=new T.DataTexture(bins,faultBins,scarCapacity,T.RedFormat);
    atlas.needsUpdate=true;
    const summit=realm==='earth'?new T.DataTexture(base64Bytes(canopy.heights),canopy.width,canopy.width,T.RedFormat):null;
    const skyFlash={value:0};
    const glintColors={value:scars('earth').map((s,k)=>new T.Vector4(...colors[k],s.at))};
    const firefalls={value:reentries.flatMap(t=>t.hit?[new T.Vector4(...t.hit,t.at)]:[])};
    if(summit){summit.needsUpdate=true;summit.magFilter=T.LinearFilter;}
    const palette={nether:[1,.19,.021],sky:[.38,.91,1],end:[.86,.32,1],earth:[1,.47,.085]};
    const color=new T.Color().fromArray(palette[realm]);
    const origin=new T.Vector3(...anchor(realm));
    const water=voxelMaterial('水');
    const material=(base:T.Material)=>{
      if(originals.has(base))return base;
      base=rawMaterial.get(base)??base;
      if(!(base instanceof T.MeshStandardMaterial))return base;
      const prev=sources.get(base);
      if(prev)return prev;
      const patch=base.clone();
      // 原岩与切面在未贯穿的区域共面，原表皮优先，避免两种材质交替闪烁。
      if(after){patch.polygonOffset=true;patch.polygonOffsetUnits=1;}
      const lava=realm==='nether'&&base===water;
      const cap=realm==='nether'&&!after&&base===voxelMaterial('实心');
      if(lava){
        patch.roughness=.96;
        patch.transparent=false;
        patch.depthWrite=true;
      }
      patch.onBeforeCompile=(sh,renderer)=>{
        base.onBeforeCompile(sh,renderer);
        plants.attach(sh,base);
        if(lava)sh.uniforms.waterReflMax={value:0};
        if(!after){
          sh.uniforms.breakTex={value:entityTexture(png(crack))};
          sh.uniforms.breakWindow={value:new T.Vector2(crackPlan?.sec??0,crackPlan?.durationSec??0)};
        }
        if(extent)sh.uniforms.infectionExtent={value:extent};
        if(summit)Object.assign(sh.uniforms,{summit:{value:summit},lightRay:{value:new T.Vector3(...novaBearing)},skyFlash,firefalls,glintColors});
        Object.assign(sh.uniforms,{
          faultAtlas:{value:atlas},wounds:{value:wounds},woundLevels:{value:levels},groundTime:clock,allClear:done,blockOrigin:{value:origin},boundaryColor:{value:color},
          infectionTex:{value:entityTexture(png(malignant))},tendonTex:{value:entityTexture(png(tendon))},
          homeland:{value:realm==='earth'?1:0}, cave:{value:realm==='nether'?1:0},
        });
        sh.vertexShader='varying vec3 localHit; uniform vec3 blockOrigin;\n'+sh.vertexShader
          .replace('#include <project_vertex>', 'localHit=(modelMatrix*vec4(transformed,1.)).xyz-blockOrigin;\n#include <project_vertex>');
        sh.fragmentShader=(extent?'#define END_GROUND\n':'')+(summit?'#define FOREST\n':'')+(after?'#define POST_IMPACT\n':'')+surfaceGLSL+sh.fragmentShader
          .replace('#include <clipping_planes_fragment>',fracture+'\n#include <clipping_planes_fragment>')
          .replace('#include <opaque_fragment>',(cap?netherCap:'')+pigment+'\n#include <opaque_fragment>');
      };
      patch.customProgramCacheKey=()=>base.customProgramCacheKey()+'|天陨植被|'+after+'|'+lava+'|'+Boolean(summit)+'|'+Boolean(extent)+(cap?'|下界岩顶':'');
      sources.set(base,patch);
      originals.set(patch,base);
      rawMaterial.set(patch,base);
      return patch;
    };
    const update=(obj:T.Object3D,reset=false)=>{
      const mesh=obj as T.Mesh;
      if(!mesh.isMesh)return;
      const swap=reset?(m:T.Material)=>originals.get(m)??m:material;
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(swap):swap(mesh.material);
    };
    return { wounds,clock,done,update,skyFlash,dispose:()=>{plants.dispose();summit?.dispose();extent?.dispose();atlas.dispose();sources.forEach(m=>m.dispose());} };
  },[realm,after]);
  useEffect(()=>{
    const root=ref.current;
    return ()=>{root?.traverse(node=>fx.update(node,true));fx.dispose();};
  },[fx]);
  useFrame(()=>{
    fx.clock.value=sec;
    fx.skyFlash.value=realm==='earth'?returnLight(sec):0;
    fx.done.value=cutSurfaceOnly(realm,sec)?1:0;
    scars(realm).forEach((site,i)=>{
      fx.wounds[i].set(site.x,site.z,sec<site.at-1e-6?0:Math.max(.01,frontRadius(realm,site,sec)),site.r);
    });
    ref.current?.traverse(node=>fx.update(node));
  },-.1);
  return <group ref={ref}>{children}</group>;
}

// 主世界断面在落点范围以外恒被 POST_IMPACT 丢弃。区段的场景 Y 轴朝北，着色器取世界 Z，符号相反。
// 包围盒向外多留两格，覆盖边缘的拼缝、植被偏移和 bed 取整；原地表和已经全部贯穿的远景仍照常画。
function exposedTerrain(source: VoxelSource, sec: number): VoxelSource {
  const [ox, , oz] = anchor('earth');
  const active = scars('earth').filter((site) => sec >= site.at - 1e-6);
  return terrainInRegions(source, active.map((site) => ({
    x: ox + site.x, y: -oz - site.z, radius: site.r * reachFactor + reachMargin,
  })));
}

function Ground({realm,sec,center,view,clearPlants,after}:WorldProps&{after:boolean}){
  const opening=realm==='nether' && sec>=roofHit;
  const data=useImportedTerrain(terrainIds(realm)[0],after?cuts(realm):opening?roofCuts:none);
  if(!data)return null;
  if(data.origin.some((v,i)=>v!==locations[realm].origin[i]))
    throw new Error('地形包原点变化，须重测落点 '+realm);
  const source = after && realm === 'earth' && !cutSurfaceOnly(realm, sec) ? exposedTerrain(data.source, sec) : data.source;
  return <Skin realm={realm} sec={sec} after={after}>
    <group rotation={[-Math.PI/2,0,0]}>
      <VoxelWorld worldKey={data.key+(after?'|断面':opening?'|穹顶':'|入侵')} source={source} center={center}
        far={view.farM} pixel={view.pixel} heightRange={view.heightRange} clearPlants={clearPlants}/>
    </group>
  </Skin>;
}

export function BreakableWorld(props:WorldProps){
  const points=scars(props.realm);
  const showAfter=props.realm==='earth'?props.sec>=firstDrill-1e-6:props.sec>=points[0].at-1e-6;
  const showBefore=!cutSurfaceOnly(props.realm,props.sec);
  return <>
    {showBefore&&<Ground key={props.realm==='nether'&&props.sec>=roofHit?'穹顶':'原景'} {...props} after={false}/>}
    {showAfter&&<Ground {...props} after/>}
  </>;
}
