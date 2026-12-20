// 沿用项目的 Photon 积云密度函数、云底高度和两套三维沃利纹理。以一层云厚为单位做局部光路积分，
// 在采样之前反推气团的位置。箭穿过后云壁会向外翻起，能从上面、侧面和云内部看同一道缺口。
import { useEffect, useMemo, useState } from 'react';
import { terrainPending } from '@engine/core/地形等待.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { cancelRender, continueRender, delayRender } from 'remotion';
import * as T from 'three';
import { CloudNoise, getCloudNoise } from '@engine/light/天/Photon天.ts';
import { cloudSpaceMult } from '@engine/light/云/配置.ts';
import { expandCloud, layerValues } from '@engine/light/云/展开.ts';
import { cloudField } from '@engine/light/云/着色器.ts';
import { cumulusHeightMap } from '@engine/light/云/高度图.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { slabMotion } from './天境崩解.ts';
import { returnLight } from './耀变.ts';
import { frontRadius, scars } from './地壳.ts';

// 只给从岛上落到云底的近云使用。石层和过场残柱同时保留主相机的默认图层。
export const shelfLayer=28;
type Region = 'launch' | 'flight' | 'sky' | 'earth' | 'below';
type Air = {
  mode: Region; sec: number; origin: V3; bottom: number; thickness: number;
  light: V3; day?: number; tip?: V3; direction?: V3; alpha?: number;
};

const options = (mode: Region) => {
  const dense=mode==='flight';
  const overcast=mode==='launch';
  const sky=mode==='sky';
  return expandCloud({quality:'快',weather:{humidity:.88,temperature:.53,wind:.24},layers:[{
    algorithm:'Photon积云', bottomHeight:0,thickness:140,heightDiff:dense?21:38,
    overrides:dense?[.58,.76]:sky?[.53,.74]:overcast?[.375,.573]:[.32,.52],
    shape:dense?.19:sky?.17:.08, 尺寸:dense?.26:sky?.32:.36, detail:dense?.77:1,
  }]},0);
};

const plane = /* glsl */ `
varying vec2 coord;
void main(){
  coord=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

const integrate = /* glsl */ `
uniform mat4 projectionInv,camWorld;
uniform float superheat;
uniform vec3 observer,tip,path,sun;
uniform vec4 bores[5];
#ifdef ISLANDS
  uniform highp sampler2D shelfDepth;
  uniform vec3 shelfClip;
#endif
uniform float clockSec,altitude,daylight;
in vec2 coord;
layout(location=0) out highp vec4 result;

float billow(vec3 q){
  float a=textureLod(pcWorleyB,q*.156+vec3(.53,.33,.27),0.).r;
  float b=textureLod(pcWorleyS,q*.47-.12*a,0.).r;
  return .68*a+.32*b;
}

float fogAt(vec3 p,bool fine,out vec2 edge){
  edge=vec2(0.);
  if(p.y<-.13 || p.y>1.67) return 0.;
  vec3 q=p;
  q.x+=clockSec*.043;
  q.z+=clockSec*.015;
  float hold=1.;
  #ifdef SURGE
    // 气流在斜贯的轴线上逐点到达。近侧先翻，背风面随后升起，缺口沿云脊撕开。
    vec2 fore=normalize(path.xz);
    vec3 across=vec3(-fore.y,0.,fore.x);
    vec3 lift=cross(across,path);
    vec3 dif=p-tip;
    float behind=-dot(dif,path);
    float side=dot(dif,across);
    float above=dot(dif,lift);
    float wing=smoothstep(-.27,.19,side);
    float age=behind+.064-.14*(1.-wing);
    float ramp=smoothstep(-.047,.129,age);
    float reach=1.19*(1.-exp(-1.21*max(0.,age)));
    vec3 wind=vec3(.083,-.32,-.14)*clockSec;
    float grit=billow(q*4.12+wind+1.62)-.521;
    float warp=billow(q*1.38+wind)-.52;
    float shred=textureLod(pcNoise,q.xz*.024+q.y*.006+wind.xz*.009,0.).w-.478;
    vec2 plane=vec2(side-.21*reach,above+.41*side-.085*reach);
    plane+=reach*vec2(.56*warp+.19*grit,.48*shred-.39*warp);
    vec2 axis=plane*vec2(.86+.14*wing,1.39-.31*wing);
    float radius=length(axis);
    float breakage=1.11*warp+.37*grit+.53*shred;
    float r=reach*(.97+breakage+.18*sin(3.7*side-1.9*above+1.31*behind));
    float ridge=(radius-r)/(.084+.164*reach);
    float spin=exp(-ridge*ridge)*ramp;
    float curl=2.23*ridge-3.48*age+1.7*warp+1.3*wing;
    vec3 normal=(across*axis.x+lift*axis.y)/max(.0001,radius);
    q-=normal*reach*(.37+.17*cos(curl))*spin;
    q+=path*(.12+.19*sin(curl))*spin;
    q.y-=(.054+.19*reach+.11*cos(curl)+.58*warp+.29*grit+.16*shred)*spin;
    hold=mix(1.,smoothstep(.55*r,1.012*r+.047,radius),ramp);
    edge.x=spin;
    // 尾迹最亮的一截扫过近侧的云底。背面接不到整束冷光，避免沿着缺口描成一圈。
    float underside=smoothstep(-.17,.26,.64*side-.87*above);
    float trailing=1.-smoothstep(.65,2.69,behind);
    edge.y=spin*(.12+.88*underside)*trailing;
  #endif
  #ifdef LAUNCH
    // 月面前留一条有限宽的薄云带，追拍机位抬起时，透过它能看到远处的日冕。
    float off=length(p.xz-(p.y+altitude)*sun.xz/sun.y);
    hold=smoothstep(.26,.79,off+.074*billow(p));
    hold=mix(hold,1.,smoothstep(6.73,7.,clockSec));
    hold*=.81;
  #endif
  #ifdef EARTH
    // 日轮周围的天空在冲击过后重新打开。
    float off=length(p.xz-observer.xz-(p.y-observer.y)*sun.xz/sun.y);
    // 长焦时让卷云进入原先留给大日面的空隙。只量光路横截面，沿太阳方向走的阴影采样共用一道缝。
    float focusSky=smoothstep(4.89,5.87,clockSec)*(1.-smoothstep(6.42,7.46,clockSec));
    vec3 sight=p-observer;
    vec3 transverse=sight-sun*dot(sight,sun);
    float aperture=length(transverse*vec3(.77,1.19,.77));
    float gap=mix(smoothstep(.73,2.82,off),smoothstep(.155,.492,aperture),focusSky);
    hold*=mix(1.,gap,smoothstep(3.82,4.75,clockSec));
  #endif
  #ifdef ISLANDS
    // 低云边缘在三维中缓慢起伏，减小横穿云底时形成一条直线的风险。
    if(clockSec>3.6){
      float ridge=textureLod(pcNoise,q.xz*.0051+vec2(.23,.053),0.).g;
      float puff=textureLod(pcNoise,q.xz*.0161+vec2(.15,.313),0.).r;
      float sweep=smoothstep(3.6,4.54,clockSec);
      q.y-=sweep*(.21*ridge+.13*puff-.082);
      hold*=mix(1.,smoothstep(0.,.196,q.y),sweep);
    }
    for(int j=0;j<5;j++){
      vec4 site=bores[j];
      float gap=distance(p.xz,site.xy)-site.z;
      hold*=mix(1.,smoothstep(-.18,.12,gap),site.w);
    }
  #endif
  if(hold<.002 || q.y<=0. || q.y>=1.28) return 0.;
  vec3 where=vec3(q.x*PC_CU0_T,PC_R+q.y*PC_CU0_T,q.z*PC_CU0_T);
  float density=pcCu0Density(where,fine);
  #ifdef SURGE
    // 两股错开的积云与远处断云。受压面仍从原气团取密度，只有一部分雾被抬过云顶。
    vec2 local=vec2(dot(q.xz,fore),dot(q,across));
    float bankWarp=billow(vec3(q.x*.35,.28,q.z*.35))-.55;
    float swirl=billow(vec3(q.x*.84,.59,q.z*.84))-.44;
    float lane=local.y+.32*sin(1.8*local.x+.47)+.28*local.x;
    float farRidge=length(vec2((local.x+.37)*.62,(lane+.36)*1.51));
    float nearRidge=length(vec2((local.x-.35)*1.12,(lane-.47)*1.62));
    float weather=1.38*bankWarp+.91*(swirl-.074);
    float bank=1.-smoothstep(.24,1.13,min(farRidge,nearRidge)+weather);
    float pattern=textureLod(pcNoise,q.xz*.0038+vec2(.12,.567),0.).a;
    float gaps=smoothstep(.605,.755,pattern+.35*swirl+.68*bankWarp);
    float mass=max(bank,.63*gaps);
    // 两张沃利场的混合均值约 .52、标准差约 .07。把起伏带进上下表面和内部消光，保留空气夹层。
    float crest=billow(q*.72)-.52;
    float eddy=billow(q*2.48)-.52;
    float top=.612+1.01*crest+.49*eddy+.31*(swirl-.08)+.24*shred+.068*edge.x;
    float floorY=.092+.48*warp-.27*shred+.17*grit;
    float base=smoothstep(floorY-.047,floorY+.138,q.y)*(1.-smoothstep(top-.22,top+.069,q.y));
    float clump=.56+2.26*warp+1.28*grit+1.79*shred+.89*eddy;
    if(fine)clump+=.54*(textureLod(pcWorleyS,q*vec3(2.8,3.7,2.8)+.39,0.).r-.5);
    float pockets=smoothstep(.16,.81,clump);
    density=max(density,.72*base*(bank+.43*gaps))*mass*(.083+.96*pockets);
    density*=1.+edge.x*(.64-.41*smoothstep(.59,.86,clockSec));
  #endif
  return max(0.,density*hold);
}

float shadeAt(vec3 p,float distanceToSun){
  vec2 edge;
  return fogAt(p+sun*distanceToSun,false,edge);
}

void main(){
  vec4 pos=projectionInv*vec4(coord*2.-1.,-1.,1.);
  vec3 rd=normalize(mat3(camWorld)*pos.xyz);
  float dy=abs(rd.y)>.00001?rd.y:.00001;
  float nearHit=(-.1-observer.y)/dy;
  float farHit=(1.64-observer.y)/dy;
  float a=max(.002,min(nearHit,farHit));
  float b=min(45.,max(nearHit,farHit));
  #ifdef ISLANDS
    if(shelfClip.z>0.){
      float z=textureLod(shelfDepth,coord,0.).r;
      float wall=shelfClip.x/(1.-z+z*shelfClip.x/shelfClip.y);
      // 深度沿相机轴量，积分沿归一化视线量，单位是一层云厚。
      b=min(b,wall/(-normalize(pos.xyz).z*shelfClip.z));
    }
  #endif
  if(b<=a){ result=vec4(0.); return; }
  #ifdef SURGE
    // 镜头在云里平看时，远交点可到四十多层云厚。沿视深等比取样，近处首步保持在一格左右。
    float openAir=smoothstep(.146,.288,clockSec);
    b=min(b,a+mix(6.6,45.,openAir));
    float focus=mix(.157,2.31,openAir);
    float span=log(1.+(b-a)/focus);
  #endif
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float forward=max(.0,dot(rd,sun));
  vec3 cloud=vec3(0.);
  float trans=1.;
  float distanceSum=0.;
  float h=(b-a)/float(STEPS);
  for(int i=0;i<STEPS;i++){
    float q=(float(i)+.12+.76*jitter)/float(STEPS);
    float delta=h*(.56+.88*q);
    float u=a+(b-a)*q*(.56+.44*q);
    #ifdef SURGE
      float depth=focus*exp(q*span);
      u=a+depth-focus;
      delta=depth*span/float(STEPS);
    #endif
    vec3 p=observer+u*rd;
    vec2 edge;
    float mass=fogAt(p,true,edge);
    #ifdef SURGE
      // 镜头穿过稀薄雾丝，压暗遮住它们的云底。不能连向日的光路也一并变薄。
      mass*=mix(.18*smoothstep(.035,.27,u),1.,openAir);
    #endif
    if(mass<.004)continue;
    #ifdef SURGE
      float sunward=shadeAt(p,.046);
      float shadow=sunward*.083+shadeAt(p,.16)*.15+shadeAt(p,.405)*.35+shadeAt(p,.74)*.38;
    #else
      float shadow=shadeAt(p,.046)*.083+shadeAt(p,.16)*.15+shadeAt(p,.405)*.35;
    #endif
    float lit=.68*exp(-shadow*13.2)+.32*exp(-shadow*3.5);
    float height=smoothstep(.02,1.22,p.y);
    float cavity=.42+.58*height;
    vec3 tint=mix(vec3(.094,.012,.041),vec3(.44,.077,.044),lit);
    tint+=vec3(.021,.014,.078)*cavity+vec3(.27,.017,.007)*pow(forward,9.)*lit;
    vec3 sky=vec3(.165,.27,.47)*cavity+vec3(.10,.11,.16)*height;
    sky+=vec3(1.12,1.035,.93)*lit*(.79+.68*pow(forward,7.));
    vec3 c=mix(tint,sky,daylight);
    #ifdef ISLANDS
      // 从亮云顶下落到主世界一侧，云底先接到暗红天光。
      float under=smoothstep(4.32,5.34,clockSec);
      c=mix(c,tint*vec3(.76,.87,1.08)+vec3(.018,.004,.028),under);
    #endif
    #ifdef BELOW
      vec3 cloudShade=vec3(.033,.021,.061)+vec3(.057,.047,.12)*height;
      c=mix(cloudShade,vec3(.465,.211,.121),lit*lit*(.28+.72*height));
      c+=vec3(.348,.154,.052)*pow(forward,6.)*lit;
    #endif
    #ifdef EARTH
      // 只让透光的薄云偏金，保留云底的紫灰。镜头落回山谷后，金边逐渐转成偏暖的日光。
      float sunrise=smoothstep(4.2,6.35,clockSec)*(1.-.41*smoothstep(7.43,9.1,clockSec));
      float sunward=smoothstep(.72,.995,forward)*lit;
      float skimming=sunward*lit*(1.-smoothstep(.09,.58,mass));
      c*=mix(vec3(1.),vec3(1.047,.947,.786),sunrise*sunward);
      c+=vec3(.181,.075,.013)*sunrise*skimming;
      float scatter=(.23+.72*lit+1.23*skimming)*(.29+1.21*pow(forward,4.));
      c+=superheat*vec3(3.15,1.34,.24)*scatter;
      c+=superheat*superheat*vec3(1.86,1.42,.702)*lit*pow(forward,13.);
    #endif
    #ifdef SURGE
      // 迎向月冕的表层向光走四格就出云，只有这种斜面留金边。深处由暗紫天光填充。
      float dusk=.11+.89*smoothstep(.1,.82,p.y);
      float direct=pow(lit,1.51)*(.25+.75*dusk);
      float normalLight=smoothstep(-.017,.126,mass-sunward);
      float skin=normalLight*exp(-2.62*max(.0,mass-.18));
      float rim=direct*lit*(.15+.85*skin)*(.33+.67*openAir);
      c=vec3(.019,.005,.049)+vec3(.057,.01,.071)*dusk*(1.-.76*lit);
      c+=vec3(.54,.047,.032)*direct;
      c+=vec3(1.16,.49,.091)*rim;
      c+=vec3(.11,.016,.033)*edge.x*(.23+.77*lit);
      float sweep=edge.y*(1.-.73*lit)*smoothstep(.131,.28,clockSec);
      c+=vec3(.046,.238,.63)*sweep;
      float halo=1./(1.+218.*dot(p-tip,p-tip));
      c+=vec3(.058,.32,.59)*halo*(.41+.59*openAir);
    #endif
    float energy=trans*(1.-exp(-mass*delta*13.4));
    distanceSum+=u*energy;
    cloud+=c*energy;
    trans-=energy;
    if(trans<.008)break;
  }
  float alpha=1.-trans;
  float distance=distanceSum/max(.0001,alpha);
  vec3 mist=mix(vec3(.172,.042,.089),vec3(.252,.337,.486),daylight);
  #ifdef SURGE
    mist=vec3(.126,.015,.059);
  #endif
  #ifdef ISLANDS
    mist=mix(mist,vec3(.14,.031,.109),smoothstep(4.31,5.31,clockSec));
  #endif
  #ifdef BELOW
    mist=mix(vec3(.194,.09,.122),vec3(.126,.039,.114),smoothstep(4.45,5.34,clockSec));
  #endif
  mist+=vec3(1.58,.55,.14)*superheat;
  cloud=mix(cloud,mist*alpha,1.-exp(-.063*max(.0,distance-3.)));
  result=vec4(cloud,alpha)*(1.-smoothstep(19.,44.,distance));
}`;

const composite = /* glsl */ `
varying vec2 coord;
uniform sampler2D fieldTex;
#ifdef ISLANDS
  uniform highp sampler2D shelfDepth;
  uniform vec3 shelfClip;
#endif
uniform vec2 px;
uniform float gain,nearM,farM,base,thickness,inside;
uniform mat4 inv,cam;
void main(){
  vec2 v=px*.69;
  vec4 color=texture2D(fieldTex,coord)*.42;
  color+=.145*(texture2D(fieldTex,coord+v)+texture2D(fieldTex,coord-v)
    +texture2D(fieldTex,coord+vec2(v.x,-v.y))+texture2D(fieldTex,coord+vec2(-v.x,v.y)));
  if(color.a<.002)discard;
  vec3 d=normalize((inv*vec4(coord*2.-1.,-1.,1.)).xyz);
  float dy=(mat3(cam)*d).y;
  float layer=dy>=0.?base:base+thickness*1.15;
  float z=clamp(-d.z*(layer-cameraPosition.y)/(abs(dy)>.00001?dy:.00001),nearM+.013,.999*farM);
  // 云内看地平线时 dy 可能是极小负数，被正的最小分母夹到远平面后会穿出一行底色。
  if(inside>0.)z=cameraPosition.y>=base?inside:max(z,inside);
  #ifdef ISLANDS
    if(shelfClip.z>0.){
      // 前方云量已按石层深度截短。贴着首个不透明表面合成，不能再按水平云底裁两次。
      float limit=texture2D(shelfDepth,coord).r;
      z=max(nearM+.013,.989*nearM/(1.-limit+limit*nearM/farM));
    }
  #endif
  gl_FragDepth=farM/(farM-nearM)*(1.-nearM/z);
  gl_FragColor=color*gain;
}`;

function Volume({data,mode,sec,origin,bottom,thickness,day=1,light,direction,tip,alpha=1}:Air&{data:CloudNoise}){
  const gl=useThree(s=>s.gl);
  const pass=useMemo(()=>{
    const config=options(mode);
    const awake=mode==='flight';
    const {nearest,smooth}=cumulusHeightMap(data.noise.image.data as Uint8Array);
    const page=gl.getDrawingBufferSize(new T.Vector2());
    const w=Math.min(awake?2016:mode==='below'?928:1536,Math.ceil(page.x*(awake?.72:.5))),h=Math.round(w*page.y/page.x);
    const texture=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false});
    const u=Object.fromEntries(Object.entries(layerValues(config,.62,0,()=>[1,1,1])).map(([k,value])=>[k,{value}]));
    const walls=mode==='sky'?new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h)}):null;
    const depthOnly=walls?new T.ShaderMaterial({
      uniforms:{skyTime:{value:0}},
      vertexShader:slabMotion+`
        void main(){
          vec3 face=normal;
          float heat;
          vec4 p=vec4(islandMotion(face,heat),1.);
          gl_Position=projectionMatrix*modelViewMatrix*p;
        }`,
      fragmentShader:'void main(){gl_FragColor=vec4(0.);}',colorWrite:false,
    }):null;
    const shelfClip={value:new T.Vector3()},shelfDepth={value:walls?.depthTexture??null};
    const wave={
      tip:{value:new T.Vector3()},path:{value:new T.Vector3()},sun:{value:new T.Vector3()},
      superheat:{value:0},clockSec:{value:0},altitude:{value:0},daylight:{value:1},observer:{value:new T.Vector3()},
      projectionInv:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},
      bores:{value:scars('sky').map(()=>new T.Vector4())},
    };
    const paint=new T.ShaderMaterial({
      glslVersion:T.GLSL3,vertexShader:plane,fragmentShader:cloudField(config.layers,cloudSpaceMult)+integrate,
      defines:{STEPS:awake?70:mode==='below'?23:36,...(awake?{SURGE:1}:mode==='sky'?{ISLANDS:1}:mode==='launch'?{LAUNCH:1}:mode==='below'?{BELOW:1}:{EARTH:1})},
      uniforms:{...u,...wave,shelfDepth,shelfClip,pcNoise:{value:data.noise},pcCuHeight:{value:nearest},pcCuHeightS:{value:smooth},
        pcWorleyB:{value:data.worleyBubbly},pcWorleyS:{value:data.worleySwirley},
        pcNear:{value:[0,1]},pcClear:{value:[0,0,0,0]},pcCamR:{value:6471000},pcCamXZ:{value:[7615,3328]}},
      depthWrite:false,depthTest:false,
    });
    const mix={shelfDepth,shelfClip,fieldTex:{value:texture.texture},px:{value:[1/w,1/h]},gain:{value:1},nearM:{value:0},farM:{value:0},
      base:{value:0},thickness:{value:0},inside:{value:0},inv:wave.projectionInv,cam:wave.camWorld};
    const view=new T.ShaderMaterial({
      uniforms:mix,defines:mode==='sky'?{ISLANDS:1}:{},vertexShader:plane,fragmentShader:composite,transparent:true,premultipliedAlpha:true,depthWrite:false,
    });
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),paint);
    quad.frustumCulled=false;
    scene.add(quad);
    return {texture,scene,camera,view,wave,mix,walls,depthOnly,dispose:()=>{
      walls?.dispose();depthOnly?.dispose();
      quad.geometry.dispose();paint.dispose();view.dispose();texture.dispose();
    }};
  },[gl,mode,data]);
  useEffect(()=>()=>pass.dispose(),[pass]);
  useFrame(({camera,gl,scene})=>{
    if (terrainPending(gl)) return;
    const {wave,mix}=pass;
    const eye=camera as T.PerspectiveCamera;
    wave.projectionInv.value.copy(eye.projectionMatrixInverse);
    wave.camWorld.value.copy(eye.matrixWorld);
    wave.clockSec.value=sec;
    wave.superheat.value=mode==='earth'?returnLight(sec):0;
    wave.observer.value.copy(eye.position).sub(new T.Vector3(...origin)).sub(new T.Vector3(0,bottom,0)).divideScalar(thickness);
    wave.sun.value.set(...light).normalize();
    wave.altitude.value=bottom/thickness;
    wave.daylight.value=day;
    if(tip&&direction){
      wave.tip.value.set(...tip).divideScalar(thickness);
      wave.path.value.set(...direction);
    }
    if(mode==='sky')scars('sky').forEach((site,i)=>{
      const r=frontRadius('sky',site,sec-.094);
      wave.bores.value[i].set(site.x/thickness,site.z/thickness,r/thickness,Math.min(1,r*.082));
    });
    mix.inside.value=mode==='flight'&&wave.observer.value.y<1.15?thickness*.422:0;
    mix.nearM.value=eye.near; mix.farM.value=eye.far;
    mix.base.value=origin[1]+bottom; mix.thickness.value=thickness; mix.gain.value=alpha;
    const prev=gl.getRenderTarget();
    mix.shelfClip.value.set(eye.near,eye.far,0);
    try{
      if(pass.walls&&pass.depthOnly&&sec>=2.37){
        pass.depthOnly.uniforms.skyTime.value=sec;
        const mask=camera.layers.mask,material=scene.overrideMaterial;
        try{
          camera.layers.set(shelfLayer);
          scene.overrideMaterial=pass.depthOnly;
          gl.setRenderTarget(pass.walls);
          gl.clearDepth();
          gl.render(scene,camera);
          mix.shelfClip.value.z=thickness;
        }finally{
          camera.layers.mask=mask;
          scene.overrideMaterial=material;
        }
      }
      gl.setRenderTarget(pass.texture);
      gl.render(pass.scene,pass.camera);
    }finally{
      gl.setRenderTarget(prev);
    }
  },-.03);
  return <mesh frustumCulled={false} material={pass.view} renderOrder={mode==='below'?1:2}>
    <planeGeometry args={[2,2]}/>
  </mesh>;
}

export function Clouds(props:Air){
  const [data,setData]=useState(CloudNoise);
  const advance=useThree(s=>s.advance);
  const [release]=useState(()=>{
    if(CloudNoise())return ()=>{};
    const handle=delayRender('穿云体积纹理');
    let ready=false;
    return ()=>{if(!ready)continueRender(handle);ready=true;};
  });
  useEffect(()=>{
    if(!data)getCloudNoise().then(setData,cancelRender);
  },[data]);
  useEffect(()=>{
    if(data){ advance(performance.now());release(); }
  },[advance,data,release]);
  return data?<Volume data={data} {...props}/>:null;
}
