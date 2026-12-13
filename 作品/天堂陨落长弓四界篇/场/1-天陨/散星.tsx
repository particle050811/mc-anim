// 每一粒都在破壳那一刻从月内出发。先被不同方向的壳层带出，沿飞行方向逐渐加速。
// 远处只留短促的光迹，穿过机位的前锋另有实体。世界坐标沿用血月，时间从破壳起算。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp, mulberry32, rad, smoothstep, type Rng } from '@engine/core/数学.ts';
import { Arrow, ARROW, heavenArrowGeometry, heavenArrowMaterial, heavenLength } from './星冠箭.tsx';
import { halfSide, rupture, solarDistance, sunHalf, viewTilt } from './天体.ts';
import { novaLens as strikeLens } from './月爆机位.ts';

const vec = (x:number, y:number, z:number) => new T.Vector3(x,y,z);
const jitter = (rand:Rng) => vec(2*rand()-1, 2*rand()-1, 2*rand()-1);
const inside = (rand:Rng) => jitter(rand).multiplyScalar(.895*halfSide).applyQuaternion(viewTilt);
function direction(rand:Rng) {
  const angle=rand()*Math.PI*2, z=rand()*2-1, xy=Math.sqrt(1-z*z);
  return vec(xy*Math.cos(angle), xy*Math.sin(angle), z);
}

// 用同一个平滑积分算出两段运动各走了多久，扣掉初值保证 t=0 时仍在原出生点。
function elapsed(t:number, at:number, bend:number) {
  return .5*(t+Math.hypot(t-at,bend)-Math.hypot(at,bend));
}

type Star = {
  origin:T.Vector3; drift:T.Vector3; flight:T.Vector3;
  at:number; bend:number; boost:number;
  width:number; span:number; light:number; tone:number; scale:number;
};

function pose(q:Star,t:number) {
  const s=elapsed(t,q.at,q.bend);
  const rate=.5*(1+(t-q.at)/Math.hypot(t-q.at,q.bend));
  const tip=q.origin.clone().addScaledVector(q.drift,t-s).addScaledVector(q.flight,s*(1+q.boost*s));
  const dir=q.drift.clone().multiplyScalar(1-rate).addScaledVector(q.flight,rate*(1+2*q.boost*s)).normalize();
  return {tip,dir};
}

// 一股里只共用大致漂向和喷出时段。各股穿插，不能按同一径向把月心当作消失点。
function streams() {
  const rand=mulberry32(781907);
  const stars:Star[]=[];
  for(let group=0;group<180;group++) {
    const phase=rand();
    const beat=phase<.4 ? .31+.61*rand() : phase<.81 ? .97+.78*rand() : 1.74+.49*rand();
    const release=.046+.12*rand();
    const jet=direction(rand);
    const carry=direction(rand);
    const cone=.11+.33*rand();
    const early=beat<.78;
    const speed=early ? 49+26*rand() : 42+38*rand();
    const driftSpeed=early ? 2.5+3.3*rand() : 1.18+2.28*rand();
    const tint=rand();
    for(let i=0;i<96;i++) {
      const origin=inside(rand);
      const strike=clamp(beat+release*(rand()+rand()-1),.206,2.32);
      const at=strike+.118*smoothstep(1.64,2.12,strike);
      const drift=carry.clone().addScaledVector(jitter(rand),.35).addScaledVector(origin,.34).normalize();
      drift.multiplyScalar(driftSpeed*(.76+.43*rand()));
      const flight=i<75 ? jet.clone().addScaledVector(jitter(rand),cone).normalize() : direction(rand);
      if(flight.dot(drift)<-.48*drift.length()) drift.reflect(flight);
      flight.multiplyScalar(speed*(.69+.73*rand()));
      const bright=rand()<.033;
      stars.push({origin, drift, flight, at, bend:.033+.076*rand(), boost:.37+.76*rand(),
        width:bright ? .0095+.014*rand()**2 : .0026+.0041*rand()**3,
        span:bright ? .029+.039*rand() : .015+.026*rand()**2,
        light:bright ? .75+.66*rand() : .23+.44*rand(),
        tone:.82*tint+.18*rand(), scale:0});
    }
  }
  return stars;
}

// 只在排镜时取一次摄影机坐标。先定擦过取景框的时刻与位置，再解算一整条世界线。
// 前两支从相反的侧边扫过。中间一拍留给日面，突入时前后交错，最后一支朝镜头扑来。
const passes = [
  // 过镜秒、横纵坐标（取景框 ±1）、视深、漂向、模型缩放
  [.693, -.92, .42, 1.58,  1.03,-1.98, .35, .186],
  [.913,  .84,-.52, 1.97, -1.28, 1.34, .61, .226],
  [1.422, .34, .98, 1.45,   .83,-1.89, .33, .152],
  [1.506,-.83,-.39, 1.67,   .14, 1.72, .22, .271],
  [1.668, .75, .21, 1.76,  -.54, 1.29, .54, .193],
  [1.835,-.38,-.92, 1.63,  1.42, -.81, .29, .176],
  [1.996, .84,-.06, 1.31,  -.64,  -.5, .33, .226],
  [2.167,-.92, .68, 1.41,   .96,-1.86, .19, .186],
  [2.48,  .04,-.08,  .65, -1.09, -.53, .04, .244],
] as const;

// 过镜前锋和普通分流共用同一套贴图宽度比例。
const trailRadius=.126;

function outriders() {
  const rand=mulberry32(351124);
  return passes.map(([time,x,y,depth,vx,vy,vz,scale],i):Star=>{
    const origin=inside(rand),drift=vec(vx,vy,vz);
    const lens=strikeLens(rupture+time);
    const eye=vec(...lens.eye);
    const axis=new T.Matrix4().lookAt(eye,vec(...lens.target),vec(0,1,0));
    const h=depth*Math.tan(rad(lens.fov)*.5);
    const gate=vec(x*h*16/9,y*h,-depth).applyAxisAngle(vec(0,0,1),lens.roll).applyMatrix4(axis).add(eye);
    const distance=gate.distanceTo(origin.clone().addScaledVector(drift,time));
    const at=time-clamp(distance/(27+6*rand()),.113,.473);
    const bend=.089, boost=.62;
    const s=elapsed(time,at,bend);
    const flight=gate.sub(origin).addScaledVector(drift,s-time).divideScalar(s*(1+s*boost));
    return {origin,drift,flight,at,bend,boost,scale,
      width:scale*trailRadius,span:.071,light:1.69,tone:i===2 || i===5 ? .96 : .47};
  });
}

const scouts=outriders();

// 星图继承最后一支前锋飞过的尾迹。u=0 在箭尖，u=1 在尾光完全退去的地方。
export function lastGleam(sec:number,u:number){
  const q=scouts[scouts.length-1]!;
  return pose(q,sec-rupture-u*q.span).tip;
}
export type ShowerRelay={eye:T.Vector3; scale:T.Vector3};

function Front({age}:{age:number}) {
  return <>{scouts.map((q,i)=>{
    if(age<q.at-.07 || age>passes[i][0]+.14) return null;
    const {tip,dir}=pose(q,age);
    const rotation=new T.Quaternion().setFromUnitVectors(vec(1,0,0),dir);
    const scale=q.scale*smoothstep(q.at-.07,q.at+.045,age);
    return <group key={i} position={tip} quaternion={rotation} scale={scale}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={i*53+age*191}/>
    </group>;
  })}</>;
}

// 尾迹沿真实运动反采样。按透视除法的导数撑开宽度，近裁面附近限制角宽，贴镜时不翻折。
// 反投影到日面所在的平面，用和日面同一套方形边界给它留光圈。
const vertex=/* glsl */ `
uniform float age, screenHeight;
#ifdef CHART_RELAY
  uniform vec3 formerEye, relayScale;
#endif
attribute vec4 birth, coast, dash, style;
varying vec2 trail;
varying vec3 tint;
void main() {
  float life=age-birth.w;
  float scout=step(1.,style.w);
  float horizon=mix(.276,.79,scout);
  if(life<-.083 || life>horizon) { gl_Position=vec4(2.,2.,2.,1.); return; }
  // 普通分流的采样不动。只有九支过镜前锋多回采一段弧线，主光头和转交星图的基准点不变。
  float reveal=smoothstep(.76,1.4,age);
  float span=mix(.39+.61*reveal,1.,scout);
  float afterglow=scout*smoothstep(.16,.92,uv.y);
  float t=age-uv.y*style.y*span*(1.+1.75*afterglow);
  float f=t-birth.w;
  float bend=coast.w*coast.w;
  float root=sqrt(f*f+bend);
  float s=.5*(t+root-sqrt(birth.w*birth.w+bend));
  float rate=.5*(1.+f/root);
  vec3 world=birth.xyz+coast.xyz*(t-s)+dash.xyz*(s*(1.+s*dash.w));
  vec3 velocity=coast.xyz*(1.-rate)+dash.xyz*(rate*(1.+2.*s*dash.w));
  vec3 p=(modelViewMatrix*vec4(world,1.)).xyz;
  vec3 v=mat3(modelViewMatrix)*velocity;
  // 在原镜头的视深下算角宽、尾焰衰减和太阳遮光。过桥后仍按新相机裁剪和测深。
  #ifdef CHART_RELAY
    p/=relayScale;
    v/=relayScale;
  #endif
  vec2 along=p.xy*v.z-v.xy*p.z;
  vec2 side=vec2(-along.y,along.x)/max(length(along),.0001);
  float depth=max(-p.z,.01);
  float pixel=2.*depth/(projectionMatrix[1][1]*screenHeight);
  #ifdef CHART_RELAY
    pixel*=relayScale.z/relayScale.x;
  #endif
  float radius=style.x*(1.-.78*uv.y)*(1.-.44*afterglow);
  float w=clamp(radius,.90*pixel,.012*depth);
  trail=vec2(2.*uv.x-1.,uv.y);
  p.xy+=side*trail.x*w*2.16;
  #ifdef CHART_RELAY
    vec3 eye=formerEye;
    p*=relayScale;
  #else
    vec3 eye=cameraPosition;
  #endif
  vec3 sunRay=vec3(0.,0.,-${solarDistance})-eye;
  vec3 ray=world-eye;
  vec2 plane=eye.xy+ray.xy*(sunRay.z/min(-.001,ray.z));
  vec2 gap=abs(plane)/${sunHalf};
  float clear=smoothstep(1.,3.8,max(gap.x,gap.y));
  // 背向镜头的尾光提前退去，让下一股迎面掠过。
  float power=smoothstep(-.082,.043,f)*(1.-smoothstep(mix(.077,.34,scout),horizon,life));
  power*=1.-.71*smoothstep(11.,23.,depth);
  power*=smoothstep(.22,.93,depth)*min(1.,radius/w);
  power*=mix(.016,1.,clear);
  // 破壳前半拍让出岩片的黑边。前锋、后续转交星图的亮度和原节奏保持一致。
  power*=mix((.146+.854*smoothstep(.71,1.42,age))*(1.-.67*smoothstep(1.92,2.42,age)),1.,scout);
  tint=vec3(power*style.z*(1.-.31*afterglow),style.w-scout,scout);
  gl_Position=projectionMatrix*vec4(p,1.);
}`;

const fragment=/* glsl */ `
varying vec2 trail;
varying vec3 tint;
void main(){
  float x=trail.x*trail.x;
  float u=trail.y;
  float body=exp2(-10.*x);
  float halo=exp2(-4.*x);
  vec3 edge=mix(vec3(1.,.24,.035),vec3(1.,.75,.39),tint.y);
  edge=mix(edge,vec3(.19,.62,1.),smoothstep(.78,.9,tint.y));
  float bead=exp2(-u*u*940.);
  float fading=(1.-u)*(1.-.57*u);
  vec3 core=mix(edge,vec3(1.,.958,.81),.36+.57*bead);
  vec3 light=edge*(.34*halo)+core*body*(1.46+3.48*bead);
  // 让前锋的实体轮廓在金色尾焰前读得清。
  float shaft=mix(1.,.27+.73*smoothstep(.04,.21,u),tint.z);
  gl_FragColor=vec4(light,tint.x*fading*shaft);
}`;

// 普通分流沿用光片的时钟和曲线。只把尺寸可辨的一小部分补成实体，九支特写仍由 Front 单独画。
function makeBodies(stars:readonly Star[]){
  const bodies=new T.InstancedMesh(heavenArrowGeometry(),heavenArrowMaterial(),stars.length);
  bodies.frustumCulled=false;
  bodies.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const local=vec(1,0,0);
  const mount=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,0,Math.PI/2));
  const facing=new T.Quaternion(),spin=new T.Quaternion();
  const size=vec(1,1,1),matrix=new T.Matrix4(),ray=vec(0,0,0);
  const update=(age:number)=>{
    const lens=strikeLens(rupture+age);
    const eye=vec(...lens.eye),forward=vec(...lens.target).sub(eye).normalize();
    const half=Math.tan(rad(lens.fov)*.5);
    const finish=(.146+.854*smoothstep(.71,1.42,age))*(1-.67*smoothstep(1.92,2.42,age));
    let count=0;
    for(let i=0;i<stars.length;i++){
      const q=stars[i],life=age-q.at;
      if(life<=-.082||life>=.276)continue;
      const {tip,dir}=pose(q,age);
      ray.copy(tip).sub(eye);
      const depth=ray.dot(forward);
      if(depth<=.22)continue;
      const scale=q.width/trailRadius;
      const pixels=heavenLength*.25*scale*360/(depth*half);
      if(pixels<=1.5)continue;
      // 同光片一样给日轮留出空隙。贴近镜头的普通分流最多占画高 4.5%，不盖过主角。
      const plane=(-solarDistance-eye.z)/Math.min(-.001,ray.z);
      const gap=Math.max(Math.abs(eye.x+ray.x*plane),Math.abs(eye.y+ray.y*plane))/sunHalf;
      const detail=smoothstep(1.5,4,pixels)*smoothstep(1,3.8,gap)*smoothstep(.22,.93,depth);
      const lifeScale=smoothstep(-.082,.043,life)*(1-smoothstep(.077,.276,life));
      const visible=Math.min(scale,.09*depth*half/heavenLength)*detail*lifeScale*finish;
      if(visible<.00001)continue;
      facing.setFromUnitVectors(local,dir).multiply(spin.setFromAxisAngle(local,rad(i*53+age*191))).multiply(mount);
      bodies.setMatrixAt(count++,matrix.compose(tip,facing,size.setScalar(visible)));
    }
    bodies.count=count;
    bodies.instanceMatrix.clearUpdateRanges();
    if(count>0){
      bodies.instanceMatrix.addUpdateRange(0,count*16);
      bodies.instanceMatrix.needsUpdate=true;
    }
  };
  return {bodies,update};
}

function showerBatch(mapped:boolean) {
  const ordinary=streams();
  const {bodies,update}=makeBodies(ordinary);
  const stars=ordinary.concat(scouts);
  const base=new T.PlaneGeometry(1,1,1,7);
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position',base.getAttribute('position'));
  geo.setAttribute('uv',base.getAttribute('uv'));
  geo.instanceCount=stars.length;
  const data=()=>new T.InstancedBufferAttribute(new Float32Array(stars.length*4),4);
  const birth=data(),coast=data(),dash=data(),style=data();
  stars.forEach((q,i)=>{
    birth.setXYZW(i,q.origin.x,q.origin.y,q.origin.z,q.at);
    coast.setXYZW(i,q.drift.x,q.drift.y,q.drift.z,q.bend);
    dash.setXYZW(i,q.flight.x,q.flight.y,q.flight.z,q.boost);
    style.setXYZW(i,q.width,q.span,q.light,q.tone+(q.scale>0 ? 1 : 0));
  });
  for(const [name,attr] of Object.entries({birth,coast,dash,style})) geo.setAttribute(name,attr);
  const uniforms={age:{value:0},screenHeight:{value:720},
    formerEye:{value:new T.Vector3()},relayScale:{value:new T.Vector3(1,1,1)}};
  const material=new T.ShaderMaterial({
    defines:mapped?{CHART_RELAY:1}:{},uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
  });
  const mesh=new T.Mesh(geo,material), viewport=new T.Vector4();
  mesh.frustumCulled=false;
  mesh.onBeforeRender=renderer=>{ uniforms.screenHeight.value=renderer.getCurrentViewport(viewport).w; };
  return {mesh,bodies,update,uniforms,dispose:()=>{bodies.dispose();geo.dispose();material.dispose();}};
}

export function StarShower({sec,relay}:{sec:number;relay?:ShowerRelay}) {
  const mapped=!!relay;
  const batch=useMemo(()=>showerBatch(mapped),[mapped]);
  if(relay){
    batch.uniforms.formerEye.value.copy(relay.eye);
    batch.uniforms.relayScale.value.copy(relay.scale);
  }
  useEffect(()=>()=>batch.dispose(),[batch]);
  const age=sec-rupture;
  batch.uniforms.age.value=age;
  if(age<.12) return null;
  batch.update(age);
  return <><primitive object={batch.mesh}/><primitive object={batch.bodies} dispose={null}/><Front age={age}/></>;
}
