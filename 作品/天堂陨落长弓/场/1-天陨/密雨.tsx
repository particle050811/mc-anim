// 每束箭依次侧掠、转向、加速收进同一片冲击区。旧地表、空洞共用地壳的切除时间。
// 曲线按真实格顶在 Domain 的局部空间展开，末段保留每一支的箭尖，尾迹不从屏幕边缘起笔。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { Realm } from './地形包.ts';
import { scars, cutTime, ejectaSites } from './地壳.ts';
import { rainSites } from './雨点.ts';
import { endRainSites } from './末地远雨点.ts';
import { outerSites } from './扩散雨点.ts';

const styles = {
  nether: { seed: 1237, edge: [1,.126,.012], gain:.64, ceiling:115, out:3.6 },
  end: { seed:7703, edge:[.54,.14,1], gain:.64, ceiling:760, out:3.6 },
  sky: { seed:2219, edge:[.12,.68,1], gain:.62, ceiling:302, out:3.6 },
  earth: { seed:4879, edge:[1,.38,.075], gain:.76, ceiling:459, out:5.1 },
} as const;

const pieces = 5;
const vertex = /* glsl */ `
uniform float sec, aerial, gain, pieces;
uniform vec2 pixels;
attribute vec4 site;
attribute vec4 flight;
attribute vec4 sweep;
attribute vec4 style;
varying vec4 segment;
varying vec4 signal;
varying vec4 effect;
varying vec2 rangeT;

// t 是距到达格顶的时间。曲线在目标处切向朝下，打穿时从这里接入同速度的竖直尾段。
vec3 pathAt(float t, bool through) {
  float u = clamp(t/flight.y,0.,1.);
  float f = u*(1.88-.88*u);
  vec2 curve = f*f*(sweep.xy + sweep.zw*(1.-f)*3.75);
  float h = flight.x*f;
  if(through && t<0.) h=1.88*flight.x*t/flight.y;
  return site.xyz+vec3(curve.x,h,curve.y);
}
void main() {
  float elapsed = sec - site.w;
  float part = position.z;
  bool burst = part >= pieces;
  bool through = site.w >= flight.w-.0001;
  float age = elapsed / style.w;
  float outputGain = gain * style.z;
  float width = style.x;
  vec3 start, finish;
  rangeT = vec2(part,part+1.)/pieces;
  gl_Position = vec4(2.,2.,2.,1.);
  #ifdef ROOF_RAIN
    bool roof = site.y>77.9;
    if(roof) {
      if(sec<2.67) return;
      float clearing=smoothstep(3.14,3.57,sec)*(1.-smoothstep(63.,173.,length(site.xz)));
      outputGain *= smoothstep(2.67,2.98,sec)*(1.-.75*clearing);
    }
  #endif
  if(burst) {
    if(through || age<0. || age>=1. || sec>=flight.w) return;
    outputGain *= (1.-smoothstep(.02,1.,age))*smoothstep(-.07,.093,age);
    outputGain *= 1.-smoothstep(flight.w-.07,flight.w,sec);
    start = site.xyz + vec3(0.,.29,0.);
    finish = start + vec3(0.,(.86+2.95*style.y)*(1.-pow(1.-age,3.)),0.);
  } else {
    float first = -elapsed + rangeT.x*flight.z;
    float last = -elapsed + rangeT.y*flight.z;
    if(first >= flight.y || (!through && last<=0.)) return;
    if(through && elapsed>0.) {
      float limit = clamp(.46*flight.y,.19,.47);
      if(elapsed>=limit) return;
      outputGain *= 1.-smoothstep(limit*.38,limit,elapsed);
    }
    start = pathAt(first,through);
    finish = pathAt(last,through);
    outputGain *= 1.-smoothstep(.79,1.,first/flight.y);
  }

  vec4 a = modelViewMatrix*vec4(start,1.);
  vec4 b = modelViewMatrix*vec4(finish,1.);
  if(max(-a.z,-b.z) < 3.) return;
  if(-a.z < 3.) a=mix(b,a,(-b.z-3.)/(a.z-b.z));
  if(-b.z < 3.) b=mix(a,b,(-a.z-3.)/(b.z-a.z));
  vec4 ac = projectionMatrix*a;
  vec4 bc = projectionMatrix*b;
  vec2 p=(ac.xy/ac.w*.5+.5)*pixels;
  vec2 q=(bc.xy/bc.w*.5+.5)*pixels;
  vec2 delta=q-p;
  float lengthPx=length(delta);
  vec2 along=lengthPx>.01 ? delta/lengthPx : vec2(0.,1.);
  vec2 side=vec2(-along.y,along.x);
  vec4 hero=modelViewMatrix*vec4(0.,4.,0.,1.);
  float depth=max(0.,-hero.z);
  float closeUp=1.-smoothstep(74.,220.,depth);
  vec2 offset=(a.xy/(-a.z)-hero.xy/max(-hero.z,.25))*projectionMatrix[1][1];
  float central=1.-smoothstep(.12,.75,length(offset*vec2(1.05,.73)));
  float back=smoothstep(.37,1.03,a.z/min(-.1,hero.z));
  outputGain *= mix(1.,(1.-.8*central)*mix(.13,1.,back),closeUp);
  outputGain *= smoothstep(4.,18.,-a.z);
  outputGain *= mix(1.,.20,closeUp*smoothstep(132.,292.,-a.z));
  // 拉升后用外岛与远景的长束撑开画面，局部密集的细雨按面积收弱，俯冲前保留主岛的第一波箭尖。
  float distanceToCore=length(site.xz);
  float wide=smoothstep(130.,440.,depth);
  outputGain *= 1.-.87*wide*(1.-smoothstep(100.,245.,distanceToCore));
  outputGain *= 1.-.54*smoothstep(1.14,1.49,sec)*(1.-smoothstep(1.8,2.47,sec))*closeUp;
  outputGain *= mix(1.,.58,aerial*smoothstep(-1.,-.5,sec)*(1.-smoothstep(-.18,.21,sec)));
  float focal=projectionMatrix[1][1]*pixels.y*.5;
  float raw=focal*width/(-a.z);
  float pixelScale=max(.85,pixels.y/1280.);
  float radius=clamp(raw,.85*pixelScale,3.3*pixelScale);
  #ifdef ROOF_RAIN
    if(roof) {
      // 相机正穿出基岩时压低贴镜的大光斑。穿进洞内后只留细尾，让熔岩圈和深处仍可辨认。
      outputGain *= mix(.16,.91,smoothstep(20.,129.,-a.z));
      if(through) outputGain *= 1.-.52*smoothstep(0.,.17,elapsed);
      radius=min(radius,2.18*pixelScale);
    }
  #endif
  outputGain *= clamp(.27+raw/(.91*pixelScale),.28,1.);
  float flash=clamp(focal*(.55+style.y*1.14+width)/(-a.z),2.1*pixelScale,33.*pixelScale);
  float pad=burst ? flash*1.35 : radius*5.;
  bool tail=position.x>0.;
  vec4 clip=tail?bc:ac;
  vec2 xy=(tail?q:p)+(position.x*along + position.y*side)*pad;
  gl_Position=vec4((xy/pixels*2.-1.)*clip.w,clip.zw);
  segment=vec4(p,q);
  signal=vec4(radius,outputGain,style.y,elapsed);
  effect=vec4(burst?1.:0.,flash,age,through?1.:0.);
  #ifdef ROOF_RAIN
    if(!burst) effect.z=roof ? 1. : 0.;
  #endif
}`;

const fragment = /* glsl */ `
uniform vec3 fringe;
varying vec4 segment;
varying vec4 signal;
varying vec4 effect;
varying vec2 rangeT;
void main() {
  vec2 v=segment.zw-segment.xy;
  vec2 p=gl_FragCoord.xy-segment.xy;
  float projected=dot(p,v)/max(dot(v,v),.001);
  float t=clamp(projected,0.,1.);
  vec2 d=p-t*v;
  float r=signal.x;
  float k=signal.z;
  float head=dot(p,p);
  float dist=dot(d,d);
  vec3 gold=vec3(1.,.41+.27*k,.061+.09*k);
  vec3 white=vec3(1.,.895,.59);
  vec3 hue=mix(gold,fringe,k>.81 ? .74 : .17);
  vec3 c;
  if(effect.x>.5) {
    float u=effect.z;
    float size=effect.y*(.47+.65*smoothstep(0.,.56,u));
    float spot=head/(size*size);
    float flame=dist/(size*size);
    c=white*3.7*exp2(-spot*12.)+hue*.74*exp2(-spot*2.);
    c+=mix(hue,gold,.59)*1.65*exp2(-flame*(15.+t*35.))*(1.-t);
  } else {
    float u=1.-mix(rangeT.x,rangeT.y,t);
    float radius=r*(.46+.54*u);
    float core=dist/(radius*radius);
    float span=length(v)/radius;
    // 连续折线的接缝用相邻两段各一半亮度，俯视方向缩成一个点时只留最前端的光芯。
    float weight=rangeT.x<.01 ? 1. : smoothstep(-.4,.4,projected*span);
    weight *= 1.-smoothstep(-.4,.4,(projected-1.)*span);
    weight *= smoothstep(.04,.86,span);
    c=mix(hue,gold,u)*exp2(-core*1.75)*(u*u+u)*1.27;
    c+=hue*.22*exp2(-core*.195)*u*u;
    c*=weight;
    if(rangeT.x<.01) {
      float live=effect.w>.5 ? 1. : 1.-smoothstep(0.,.045,signal.w);
      #ifdef ROOF_RAIN
        if(effect.z>.5 && span>.5) {
          // 沿当前飞行方向摆出三阶翼刃，前端白热，金边和火尾分得开。
          vec2 axis=normalize(v);
          vec2 uv=vec2(dot(p,axis),abs(dot(p,vec2(-axis.y,axis.x))))/r;
          float stepWidth=.46+.58*floor(clamp(uv.x+1.5,0.,4.));
          float wing=(1.-smoothstep(stepWidth-.27,stepWidth+.27,uv.y))
            * smoothstep(-1.83,-1.34,uv.x)*(1.-smoothstep(2.36,2.94,uv.x-.74*uv.y));
          vec3 blade=mix(white*3.45,gold*2.69,smoothstep(.67,1.97,uv.y));
          c+=live*(blade*wing+gold*.49*exp2(-head/(r*r*8.)));
        } else
      #endif
      c+=live*((white*4.28+gold*.44)*exp2(-head/(r*r*2.7)) + gold*.32*exp2(-head/(r*r*13.)));
    }
  }
  gl_FragColor=vec4(c*signal.y,1.);
}`;

type Layer = 'near' | 'dive' | 'field' | 'fan';
type Scar = ReturnType<typeof scars>[number];
function rainBatch(realm: Realm) {
  const profile=styles[realm];
  const rand=mulberry32(profile.seed);
  const nether=realm==='nether', end=realm==='end', earth=realm==='earth';
  const holes=scars(realm);
  const site:number[]=[],flight:number[]=[],sweep:number[]=[],style:number[]=[];
  const target=(x:number,z:number)=>{
    let best=holes[0],score=Infinity;
    for (const hole of holes) {
      const d=((x-hole.x)**2+(z-hole.z)**2)/(hole.r*hole.r);
      if(d<score){score=d;best=hole;}
    }
    return best;
  };
  const emit=(x:number,y:number,z:number,hit:number,mode:Layer,hole:Scar,air=27)=>{
    const cut=cutTime(realm,x,z);
    const near=mode==='near', fan=mode==='fan', dive=mode==='dive';
    const close=Math.hypot(x,z), wide=smoothstep(75,end?365:218,close);
    const tier=rand(), heavy=fan||tier>.87;
    const entering=nether && hit>cut+.19;
    const underRoof=nether && !entering;
    const height=underRoof
      ? (air-.37)*(.75+.25*rand())
      : (near ? (end && hit<.22?338:66) : profile.ceiling)*(.68+.58*rand());
    const duration=(underRoof ? .48 : near ? .89 : dive ? 1.18 : .92)*(.73+.43*rand());
    const tail=duration*(heavy ? .127+.083*rand():.055+.076*rand())*(earth&&!near?.75:1);

    // 每个洞周围有几束共同侧向切入的箭。收束点分散在实际地块上，弯折方向随下一波改变。
    const radial=Math.atan2(z-hole.z,x-hole.x);
    const phase=Math.floor((hit-hole.at+.91)*2.17);
    const bend=Math.PI/4;
    const azimuth=Math.round(radial/bend)*bend + Math.sin(hole.at*8.4+phase)*.76+(rand()-.5)*.38;
    const alongX=Math.cos(azimuth), alongZ=Math.sin(azimuth);
    const flip=Math.sin(phase*3.37+azimuth*2.61+hole.at*4.8)>0?1:-1;
    const reach=height*(.48+.62*rand())*(underRoof ? .76:near ? .68:dive ? .61:1);
    const bow=height*flip*(.23+rand()*.39)*(near ? .76:1);
    const width=near
      ? (.022+.055*tier*tier)*(heavy?1.58:1)*(1+.66*smoothstep(0,145,close))*(hit<0?2.5:1)
      : (fan?1.46:1) * (nether ? .092:end ? .78:earth ? .39:.28) * (.48+tier*.97) * lerp(.42,1,wide);
    const power=(heavy?1.12:.47+.41*rand())*(fan?1.17:dive ? .51:near?1:.76);
    site.push(x,y+.035,z,hit);
    flight.push(height,duration,tail,Math.min(100,cut));
    sweep.push(alongX*reach,alongZ*reach,-alongZ*bow,alongX*bow);
    style.push(width,rand(),power,.135+.21*rand());
  };
  for (const [x,y,z] of rainSites(realm)) {
    const r=Math.hypot(x,z), hole=target(x,z);
    if(r<15) continue;
    const ripple=Math.sin(x*.081+z*.054)*.145;
    if(end) emit(x,y,z,-.76+rand()*.84+ripple,'near',hole);
    emit(x,y,z,.04+rand()*.97+ripple,'near',hole);
    emit(x,y,z,1.02+Math.min(1,r/145)*.36+rand()*.92+ripple,'near',hole);
    emit(x,y,z,2.03+rand()*1.09+ripple,'near',hole);
  }
  if(end) for (const [x,y,z] of endRainSites()) {
    const hole=target(x,z);
    const sweepTime=Math.min(.3,(x+1150)/5300);
    emit(x,y,z,-.93+rand()*.69+sweepTime,'dive',hole);
    emit(x,y,z,-.37+rand()*.69+sweepTime,'dive',hole);
    emit(x,y,z,1.83+rand()*2.56,'field',hole);
  }
  // 斜向升空后，四边仍有刚入镜的箭。落在段尾以后的箭允许从本段飞过，不在同一高度齐断。
  for(const [x,y,z,air] of outerSites(realm)) {
    const hole=target(x,z);
    const band=Math.min(1,Math.hypot(x-hole.x,z-hole.z)/hole.r);
    const onset=hole.at+band*.41+(rand()-.51)*.77;
    emit(x,y,z,onset,'field',hole,air);
    emit(x,y,z,lerp(end?1.72:1.32,profile.out+.82,rand()),'field',hole,air);
    if(!end) emit(x,y,z,lerp(-.26,nether?3.8:profile.out+.52,rand()),'field',hole,air);
  }
  // 领头箭点在每个次级冲击中心。后面的箭沿已经张开的孔洞继续下行。
  for (const [i,hole] of holes.entries()) {
    const points=ejectaSites(realm,hole);
    const quota=nether?94:end?167:135;
    if(i>0) emit(hole.x,hole.y,hole.z,hole.at,'fan',hole);
    let n=0;
    for(const [x,y,z] of points) {
      const radius=Math.hypot(x-hole.x,z-hole.z);
      if(radius>hole.r*.58 || Math.hypot(x,z)<15) continue;
      const open=cutTime(realm,x,z);
      if(!Number.isFinite(open)) continue;
      emit(x,y,z,open+.05+rand()*.34,'fan',hole);
      if(++n>=quota) break;
    }
  }
  // 末地追箭镜头几乎垂直向下，外围光雨这时落在视野外。加一批从对壁弧形掠过、再回身扎进岛面的亮箭。
  if (end) for (const [x,y,z] of rainSites(realm)) {
    const radius=Math.hypot(x,z);
    if (radius>48 || radius<16) continue;
    const hit=.37+1.29*rand();
    const duration=.47+.29*rand();
    const scale=1.38+.53*rand();
    const curl=(rand()<.5?-1:1)*(.16+.26*rand());
    site.push(x,y+.035,z,hit);
    flight.push(15+12*rand(),duration,duration*(.066+.055*rand()),Math.min(100,cutTime(realm,x,z)));
    sweep.push(-x*scale,-z*scale,-z*curl,x*curl);
    style.push(.041+.057*rand(),rand(),.38+.33*rand(),.15+.1*rand());
  }
  // 下界岩顶在游戏 Y=128，柱脚 Y=50。镜头穿过岩顶后，天空一侧另有成束的箭向六个缺口折入。
  if(nether){
    const roofRand=mulberry32(57218);
    const taken=new Set<number>();
    const strike=(x:number,z:number,hit:number,angle:number,focused:boolean)=>{
      const key=x*2048+z;
      if(x< -376 || x>537 || z< -539 || z>570 || taken.has(key))return;
      taken.add(key);
      const when=cutTime(realm,x,z);
      const leader=focused || roofRand()>.78;
      const height=(focused ? 175 : 102)+roofRand()*(focused ? 106 : 152);
      const duration=.63+.31*roofRand();
      const reach=(.37+.56*roofRand())*height;
      const curl=(roofRand()<.5?-1:1)*(.16+.28*roofRand())*height;
      const dx=Math.cos(angle),dz=Math.sin(angle);
      site.push(x,78,z,hit);
      flight.push(height,duration,duration*(leader ? .13+.045*roofRand() : .061+.05*roofRand()),Math.min(100,when));
      sweep.push(dx*reach,dz*reach,-dz*curl,dx*curl);
      style.push(leader ? .34+.29*roofRand() : .13+.21*roofRand(),roofRand(),
        focused ? 1.13 : leader ? .97 : .53+.26*roofRand(),.115+.15*roofRand());
    };
    // 基岩仍在的格顶有落地焰，整列打穿后由同一条曲线接入洞底。
    for(let i=0;i<11200;i++){
      const x=Math.round(roofRand()*721-376),z=Math.round(roofRand()*742-376);
      const hole=target(x,z),dx=x-hole.x,dz=z-hole.z;
      const a=Math.atan2(dz,dx);
      const band=i%4;
      const at=2.76+.34*band+.52*roofRand()+.098*Math.sin(3*a+hole.at);
      const lane=Math.round(a*4/Math.PI)*Math.PI/4;
      strike(x,z,at,lane+Math.sin(band*.91+hole.at*2.3)*.79+(roofRand()-.5)*.4,false);
    }
    for(const [i,hole] of holes.entries()){
      for(let lane=0;lane<6;lane++){
        const angle=lane*Math.PI/3+hole.at*6.1;
        const hit=2.91+.194*lane+.044*(i%3);
        const count=i===0?19:43;
        for(let j=0;j<count;j++){
          const a=angle+(roofRand()-.5)*.6;
          const radius=hole.r*(.26+.62*roofRand());
          strike(Math.round(hole.x+radius*Math.cos(a)),Math.round(hole.z+radius*Math.sin(a)),
            hit+.19*roofRand(),angle+(roofRand()-.5)*.37,true);
        }
      }
    }
  }
  const geometry=new T.InstancedBufferGeometry();
  const corners:number[]=[],indices:number[]=[];
  for(let j=0;j<=pieces;j++){
    const base=corners.length/3;
    corners.push(-1,-1,j, 1,-1,j, 1,1,j, -1,1,j);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  geometry.setIndex(indices);
  for(const [name,data] of Object.entries({site,flight,sweep,style}))
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),4));
  geometry.instanceCount=site.length/4;
  const pixels=new T.Vector2(1280,720),viewport=new T.Vector4();
  const material=new T.ShaderMaterial({
    uniforms:{
      sec:{value:0},pixels:{value:pixels},aerial:{value:end?1:0},pieces:{value:pieces},
      gain:{value:profile.gain},fringe:{value:new T.Vector3(...profile.edge)},
    },
    defines:nether ? {ROOF_RAIN:1} : {},
    vertexShader:vertex,fragmentShader:fragment,transparent:true,toneMapped:false,
    depthWrite:false,depthTest:true,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=16;
  mesh.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(viewport);
    pixels.set(viewport.z,viewport.w);
  };
  return {mesh,material,dispose:()=>{geometry.dispose();material.dispose();}};
}

export function Curtain({realm,sec}:{realm:Realm; sec:number}) {
  const rain=useMemo(()=>rainBatch(realm),[realm]);
  useEffect(()=>()=>rain.dispose(),[rain]);
  rain.material.uniforms.sec!.value=sec;
  // 最后一波跟到远处林带，最后十来帧把画面留给日出和断层。
  if(realm==='earth')rain.material.uniforms.gain.value=styles.earth.gain
    *(1-.53*smoothstep(2.15,3.24,sec))*(1-.98*smoothstep(4.25,5.03,sec));
  if(realm==='end')rain.material.uniforms.gain.value=styles.end.gain*(1-.31*smoothstep(2.73,3.53,sec));
  return <primitive object={rain.mesh}/>;
}
