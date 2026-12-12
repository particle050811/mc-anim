// 沿用项目的 Photon 积云密度函数、云底高度和两套三维沃利纹理。以一层云厚为单位做局部光路积分，
// 在采样之前反推气团的位置。箭穿过后云壁会向外翻起，能从上面、侧面和云内部看同一道缺口。
import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { cancelRender, continueRender, delayRender } from 'remotion';
import * as T from 'three';
import { CloudNoise, getCloudNoise } from '@engine/light/天/Photon天.ts';
import { cloudSpaceMult } from '@engine/light/云/配置.ts';
import { expandCloud, layerValues } from '@engine/light/云/展开.ts';
import { cloudField } from '@engine/light/云/着色器.ts';
import { cumulusHeightMap } from '@engine/light/云/高度图.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { frontRadius, scars } from './地壳.ts';

type Region = 'launch' | 'flight' | 'sky' | 'earth';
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
uniform vec3 observer,tip,path,sun;
uniform vec4 bores[5];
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
    vec3 dif=p-tip;
    float behind=-dot(dif,path);
    vec3 ortho=dif+path*behind;
    float radius=length(ortho);
    float ramp=smoothstep(-.062,.085,behind);
    float reach=1.49*(1.-exp(-1.04*max(0.,behind+.074)));
    vec3 wind=vec3(.067,-.24,-.13)*clockSec;
    float grit=billow(q*4.1+wind+1.62)-.45;
    float warp=billow(q*1.59+wind)-.46;
    float shred=textureLod(pcNoise,q.xz*.024+q.y*.006+wind.xz*.009,0.).w-.5;
    float r=reach*(.97+.27*warp+.11*shred+.087*grit);
    float ridge=(radius-r)/(.084+.155*r);
    float roll=exp(-ridge*ridge);
    float spin=roll*ramp;
    float front=sin(2.15*ridge+behind*1.9);
    q-=ortho/max(.0001,radius)*r*(.32+.15*front)*spin;
    q.y-=(.046+.096*r+.047*front+.51*warp+.215*grit+.118*shred)*spin;
    hold=mix(1.,smoothstep(.77*r,.997*r+.009,radius),ramp);
    edge.x=spin;
    edge.y=(.44*spin+exp(-2.9*radius))*ramp*exp(-.72*max(0.,behind));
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
    hold*=mix(1.,smoothstep(.73,2.82,off),daylight);
  #endif
  #ifdef ISLANDS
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
    // 只有飞行路线穿过的这一团保持厚实。外围沿山脊散开，云隙直接透出主世界地形。
    vec2 fore=normalize(path.xz);
    vec2 local=vec2(dot(q.xz,fore),dot(q.xz,vec2(-fore.y,fore.x)));
    float bankWarp=billow(vec3(q.x*.35,.28,q.z*.35))-.55;
    float swirl=billow(vec3(q.x*.84,.59,q.z*.84))-.44;
    float island=length(local*vec2(.67,1.14)+vec2(.07,.09));
    float bank=1.-smoothstep(.38,1.18,island+bankWarp*.94+swirl*.52);
    float pattern=textureLod(pcNoise,q.xz*.0038+vec2(.12,.567),0.).a;
    float gaps=smoothstep(.61,.765,pattern+.24*swirl+.55*bankWarp);
    float mass=max(bank,gaps);
    mass*=1.-.57*smoothstep(1.12,1.89,island);
    float warpTop=billow(q*.76)*.58+billow(q*2.48)*.182;
    float top=.298+warpTop+swirl*.23+.087*shred;
    float base=smoothstep(.025,.23,q.y)*(1.-smoothstep(top-.13,top+.036,q.y));
    density=max(density,base*(.84*bank+.46*gaps))*mass;
    density*=max(.1,.96-.56*shred+.33*edge.x+.33*grit);
    density*=1.-smoothstep(.55,.875,clockSec)*edge.x*.44;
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
  if(b<=a){ result=vec4(0.); return; }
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
    vec3 p=observer+u*rd;
    vec2 edge;
    float mass=fogAt(p,true,edge);
    if(mass<.004)continue;
    float shadow=shadeAt(p,.046)*.083+shadeAt(p,.16)*.15+shadeAt(p,.405)*.35;
    #ifdef SURGE
      shadow+=shadeAt(p,.74)*.38;
    #endif
    float lit=.68*exp(-shadow*13.2)+.32*exp(-shadow*3.5);
    float height=smoothstep(.02,1.22,p.y);
    float cavity=.42+.58*height;
    vec3 tint=mix(vec3(.094,.012,.041),vec3(.44,.077,.044),lit);
    tint+=vec3(.021,.014,.078)*cavity+vec3(.27,.017,.007)*pow(forward,9.)*lit;
    vec3 sky=vec3(.165,.27,.47)*cavity+vec3(.10,.11,.16)*height;
    sky+=vec3(1.12,1.035,.93)*lit*(.79+.68*pow(forward,7.));
    vec3 c=mix(tint,sky,daylight);
    #ifdef SURGE
      c+=vec3(.006,.072,.23)*edge.y*.54+vec3(.15,.27,.42)*edge.x*(.23+.57*lit);
      c+=vec3(.008,.047,.091)*.61/(.115+7.3*dot(p-tip,p-tip));
    #endif
    #ifdef SURGE
      c*=mix(.26,.48,smoothstep(.01,.49,p.y));
      c=mix(c,vec3(.011,.038,.098),.43*(1.-smoothstep(.245,.66,p.y)));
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
  cloud=mix(cloud,mist*alpha,1.-exp(-.063*max(.0,distance-3.)));
  #ifdef SURGE
    cloud*=.68+.32*smoothstep(.0,.165,clockSec);
  #endif
  result=vec4(cloud,alpha)*(1.-smoothstep(19.,44.,distance));
}`;

const composite = /* glsl */ `
varying vec2 coord;
uniform sampler2D fieldTex;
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
  if(inside>0.)z=max(z,inside);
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
    const w=Math.min(awake?2016:1536,Math.ceil(page.x*(awake?.72:.5))),h=Math.round(w*page.y/page.x);
    const texture=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false});
    const u=Object.fromEntries(Object.entries(layerValues(config,.62,0,()=>[1,1,1])).map(([k,value])=>[k,{value}]));
    const wave={
      tip:{value:new T.Vector3()},path:{value:new T.Vector3()},sun:{value:new T.Vector3()},
      clockSec:{value:0},altitude:{value:0},daylight:{value:1},observer:{value:new T.Vector3()},
      projectionInv:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},
      bores:{value:scars('sky').map(()=>new T.Vector4())},
    };
    const paint=new T.ShaderMaterial({
      glslVersion:T.GLSL3,vertexShader:plane,fragmentShader:cloudField(config.layers,cloudSpaceMult)+integrate,
      defines:{STEPS:awake?70:36,...(awake?{SURGE:1}:mode==='sky'?{ISLANDS:1}:mode==='launch'?{LAUNCH:1}:{EARTH:1})},
      uniforms:{...u,...wave,pcNoise:{value:data.noise},pcCuHeight:{value:nearest},pcCuHeightS:{value:smooth},
        pcWorleyB:{value:data.worleyBubbly},pcWorleyS:{value:data.worleySwirley},
        pcNear:{value:[0,1]},pcClear:{value:[0,0,0,0]},pcCamR:{value:6471000},pcCamXZ:{value:[7615,3328]}},
      depthWrite:false,depthTest:false,
    });
    const mix={fieldTex:{value:texture.texture},px:{value:[1/w,1/h]},gain:{value:1},nearM:{value:0},farM:{value:0},
      base:{value:0},thickness:{value:0},inside:{value:0},inv:wave.projectionInv,cam:wave.camWorld};
    const view=new T.ShaderMaterial({
      uniforms:mix,vertexShader:plane,fragmentShader:composite,transparent:true,premultipliedAlpha:true,depthWrite:false,
    });
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),paint);
    quad.frustumCulled=false;
    scene.add(quad);
    return {texture,scene,camera,view,wave,mix,dispose:()=>{
      quad.geometry.dispose();paint.dispose();view.dispose();texture.dispose();
    }};
  },[gl,mode,data]);
  useEffect(()=>()=>pass.dispose(),[pass]);
  useFrame(({camera,gl})=>{
    const {wave,mix}=pass;
    const eye=camera as T.PerspectiveCamera;
    wave.projectionInv.value.copy(eye.projectionMatrixInverse);
    wave.camWorld.value.copy(eye.matrixWorld);
    wave.clockSec.value=sec;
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
    mix.inside.value=mode==='flight'&&sec<.2?thickness*.422:0;
    mix.nearM.value=eye.near; mix.farM.value=eye.far;
    mix.base.value=origin[1]+bottom; mix.thickness.value=thickness; mix.gain.value=alpha;
    const prev=gl.getRenderTarget();
    gl.setRenderTarget(pass.texture);
    gl.render(pass.scene,pass.camera);
    gl.setRenderTarget(prev);
  },-.03);
  return <mesh frustumCulled={false} material={pass.view} renderOrder={2}>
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
