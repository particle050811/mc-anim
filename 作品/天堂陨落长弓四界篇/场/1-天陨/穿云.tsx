// 血月未破，太阳始终被挡住。树冠吃离弦时的红光，青白反光只跟着穿云的亮点走。
// 升空的最后一段与追拍共用双月和天幕，绕过云脊抬头时，远月已经在它的位置上。
import { useRef, type ReactNode } from 'react';
import * as T from 'three';
import { lerp, mod, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type ImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { Lens, Sky } from './星幕.tsx';
import timeline, { poseOrigin, exhibitClock } from './时间线.ts';
import { cloudBase, cloudDepth, stageYaw } from './起弓点.ts';
import { cloudTime, groundScale, escapeAge, flight, headOffset } from './轨道.ts';
import { cloudView, launchOrigin, cloudOrigin, cloudScale, cloudRotation, trajectory, path, vent, point, tipAt, lunarCenter, overland } from './升空机位.ts';
import { flightPack } from './地形包.ts';
import { FlightBed } from './穿云菌床.tsx';
import { Clouds } from './体积云.tsx';
import { AtmosphereEdge } from './大气边缘.tsx';

// 过云头八帧继续采样林地的天空和云层。镜头仍在原轨道，气流开始推云之前就完成交接。
export const launchShare=(sec:number)=>1-smoothstep(0,.125,sec);
export const launchSky = `
uniform float turn;
void main(){
  vec3 d=normalize(direction);
  d.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*d.xz;
  vec3 c=cosmos(vec3((d.z-d.x)*.7071,d.y,(-d.x-d.z)*.7071))*.27;
  float v=dust(d.xz*vec2(5.,2.)+d.yy*vec2(.84,4.2)+.022*time);
  float rim=exp(-abs(d.y+.05)*3.8);
  c+=mix(vec3(.015,.003,.03),vec3(.43,.037,.027),v)*rim*smoothstep(.24,.76,v);
  c+=vec3(.073,.003,.009)*pow(max(0.,dot(d,normalize(vec3(-.15,.60,-.78)))),18.);
  c=mix(c,vec3(.143,.038,.088),.71*exp(-abs(d.y)*5.1));
  c=mix(c,vec3(.1746,.03435,.0865),smoothstep(-.04,.178,-d.y));
  gl_FragColor=vec4(c,1.);
}`;

const forward=path.clone().applyQuaternion(cloudRotation);
const right=forward.clone().cross(new T.Vector3(0,1,0)).normalize();
const vertical=right.clone().cross(forward);
const basis=new T.Matrix4().makeBasis(right,vertical,forward.clone().negate());
const moonRotation=new T.Quaternion().setFromRotationMatrix(basis);
const worldToOrbit=new T.Matrix3().setFromMatrix4(basis).transpose();
const viewToOrbit=worldToOrbit.toArray().map(n=>n.toFixed(12)).join(',');
// 把世界方向转回太空追拍的坐标，再调用同一个天幕程序。地平线以下的颜色对应地形的远雾。
const twilight=(orbit:string)=>/* glsl */ `
uniform float launchTime,launchWeight;
#define time launchTime
#define main clearingColor
${launchSky}
#undef main
#undef time
vec3 flightDirection;
#define direction flightDirection
#define main orbitColor
${orbit}
#undef main
#undef direction
void main(){
  vec3 d=normalize(direction);
  flightDirection=mat3(${viewToOrbit})*d;
  orbitColor();
  vec3 air=gl_FragColor.rgb;
  float haze=dust(d.xz*vec2(5.,2.)+d.yy*vec2(.84,4.2));
  float rim=exp(-abs(d.y+.021)*6.7);
  air+=vec3(.32,.037,.052)*rim*(.23+.85*haze);
  air+=vec3(.12,.013,.024)*pow(max(.0,-flightDirection.z),19.);
  air=mix(air,vec3(.126,.015,.059),smoothstep(-.042,.13,-d.y));
  gl_FragColor=vec4(mix(air,gl_FragColor.rgb,smoothstep(.71,.86,time)),1.);
  if(launchWeight>0.){
    vec3 flight=gl_FragColor.rgb;
    clearingColor();
    gl_FragColor.rgb=mix(flight,gl_FragColor.rgb,launchWeight);
  }
}`;

export const mint: Rgb = [.14,1.12,1.68], violet: Rgb = [.36,.12,1.44], pearl: Rgb = [1.52,1.62,1.81];
export const tau = Math.PI*2;
const random = mulberry32(54916);
export const sparks = Array.from({length:440}, () => ({
  angle: tau*random(), seed: random(), speed: .51+random()*.92, width: .003+random()**3*.016,
}));

type Orbit=(center:T.Vector3,radius:number,angle:number)=>T.Vector3;
type Glow=(a:T.Vector3,w:number,color:Rgb,alpha:number,b?:T.Vector3)=>void;
export function addLaunchTail(tip:T.Vector3,moonRay:T.Vector3,age:number,travel:number,orbit:Orbit,glow:Glow){
  for (let i=0;i<112;i++) {
    const p=sparks[i], back=mod(p.seed+age*5.4,1);
    const start=orbit(tip, .52+3.5*p.seed,p.angle).addScaledVector(moonRay,4.3-10*back);
    glow(start,p.width*.61,i%4 ? mint:pearl,.53*Math.sin(Math.PI*back)*smoothstep(.04,.10,age),
      start.clone().addScaledVector(moonRay,-.17-.74*p.speed));
  }
  // 从箭尖回溯到松弦点。起步时只走了几十格，尾迹不能越过手掌。
  // 尖端原有的三股彩丝保持原宽度，后面只留一线蓝白余光。细分近裁面防止贴身追拍时断线。
  const range=travel+headOffset;
  if(range>1.8){
    let a=tip.clone().addScaledVector(moonRay,-1.8);
    const log=Math.log(range/1.8);
    for(let i=1;i<=72;i++){
      const r=1.8*Math.exp(log*i/72);
      const b=tip.clone().addScaledVector(moonRay,-r);
      const k=smoothstep(1.8,8,r)*smoothstep(.008,.075,age)*(1-smoothstep(.89,1,r/range));
      glow(a,.041,mint,k*.75,b);
      glow(a,.012,pearl,k*1.28,b);
      a=b;
    }
  }
  for (let i=0;i<32;i++) {
    const t = i/32, back = Math.min(31,travel+headOffset)/32;
    const a = tip.clone().addScaledVector(moonRay,-back*i);
    const b = a.clone().addScaledVector(moonRay,-back);
    for (let j=0;j<3;j++) {
      const angle = t*11+age*23+j*tau/3;
      glow(orbit(a,1.17*t,angle),.046,(j===0 ? mint : violet),.97*(1-t),orbit(b,1.17*(t+1/32),angle+11/32));
    }
    glow(a,.088,mint,.88*(1-t),b);
    glow(a,.026,pearl,2.05*(1-t),b);
  }
}

// 酒狐离弦 0.36 秒后，弓臂方向稳定在 37° 仰角再抬 4° × 0.31，弓身滚转 40°。
// 只转动三股光丝的截面，沿程距离与主体同轴。位置、线宽都用格，不能再乘云层比例。
const wrist=forward.clone().applyAxisAngle(right,rad(4*.31));
const bowUp=vertical.clone().applyAxisAngle(right,rad(4*.31)).applyAxisAngle(wrist,rad(40));
const bowNormal=bowUp.clone().cross(wrist);
function LaunchTail({sec,tip}:{sec:number;tip:T.Vector3}){
  const weight=launchShare(sec),age=sec+escapeAge;
  const items:GlowItem[]=[];
  const orbit:Orbit=(o,r,a)=>o.clone().addScaledVector(bowNormal,r*Math.cos(a)).addScaledVector(bowUp,r*Math.sin(a));
  addLaunchTail(tip,forward,age,flight(age),orbit,(a,w,color,alpha,b)=>{
    if(alpha>.001)items.push({a:a.toArray(),b:b?.toArray(),w,color,alpha:alpha*weight});
  });
  return <GlowQuads items={items} nearFade={[.26,.82]}/>;
}

// 出云点沿途分布，近侧先卷到镜头下方，背面的雾丝晚半拍。每一缕的起点固定在当时的云里。
const seed=mulberry32(3928643);
const drops=Array.from({length:97},(_,i)=>{
  const sign=i%3?1:-1;
  const birth=.233+.157*seed()+(sign<0?.034:0);
  const tilt=-.43+1.17*seed();
  return {birth,base:tipAt(birth),h:sign*Math.cos(tilt),v:Math.sin(tilt),
    speed:.59+.66*seed(),lift:1.7+1.42*seed(),width:.006+.016*seed()**3,life:.193+.16*seed()};
});

function Wake({sec,tip,eye,scale}:ReturnType<typeof trajectory>&{sec:number}){
  const lines:GlowItem[]=[];
  const above=tip.clone().sub(vent).dot(path);
  const wide=smoothstep(.14,.31,sec)*(1-smoothstep(.66,.81,sec));
  // 短尾交给主体。破云后才拖出连接缺口的细尾，防止一根定长的粗线在转向时扫过镜头。
  const join=scale*2.88;
  const length=Math.min(16,above+5.14-join);
  if(length>0&&wide>0){
    for(let i=0;i<20;i++){
      const f=i/20;
      const a=point(tip,-join-length*f,0,0).toArray();
      const b=point(tip,-join-length*(f+.05),0,0).toArray();
      const k=wide*smoothstep(0,2.4,length)*(1-smoothstep(.12,1,f));
      lines.push({a,b,w:.075-.039*f,alpha:1.79*k,color:[.49,1.13,1.72],hot:.41},
        {a,b,w:.45+.21*f,alpha:.24*k,color:[.053,.48,1.17]});
    }
  }
  for(const {birth,base,h,v,speed,lift,width,life} of drops){
    const age=sec-birth;
    if(age<=0||age>=life)continue;
    const p=(t:number)=>{
      const reach=(1-Math.exp(-4.92*t))*10.7*speed;
      const roll=lift*Math.sin(7.8*t);
      return point(base,reach*.36+roll,reach*h,reach*v+roll).toArray();
    };
    const fade=Math.sin(Math.PI*age/life);
    lines.push({a:p(age),b:p(Math.max(0,age-.014-.011*speed)),w:width,
      alpha:fade*wide*(.76-.44*age/life),color:h<0?[.94,.27,.21]:[.23,.83,1.36]});
  }
  // 只在贴近镜头的气流中留下少量水汽拖线。远景靠地形退远和云壁的张开表现速度。
  const near=(1-launchShare(sec))*(1-smoothstep(.061,.167,sec));
  if(near>0){
    const rand=mulberry32(1003);
    for(let i=0;i<115;i++){
      const f=mod(rand()+sec*(1.9+rand()*1.21),1);
      const angle=i*2.39996, r=.78+rand()*2.48;
      const z=(1-f)*10.5+.36;
      const p=(u:number)=>point(eye,u,r*Math.cos(angle),r*Math.sin(angle)).toArray();
      lines.push({a:p(z),b:p(z-.27-1.22*rand()**2),alpha:(.14+rand()**3*.57)*Math.sin(Math.PI*f)*near,
        w:.0024+rand()*.0043,color:i%4?[.16,.71,1.11]:[.87,.41,.52]});
    }
  }
  for(const line of lines)line.w*=cloudScale;
  return <GlowQuads items={lines} nearFade={[.22*cloudScale,.77*cloudScale]}/>;
}

// 进入高空后，实物箭的近光停在 3.37 倍发光半径处。把后段延到镜头视野外，
// 用相机沿轨道的真实余深做截断，避免一条光片横穿近裁面后整根消失。
function ClimbTail({tip,sec,depth,cosine,scale}:{
  tip:T.Vector3;sec:number;depth:number;cosine:number;scale:number;
}){
  const gain=smoothstep(.596,.772,sec)*(1-smoothstep(.943,.96,sec));
  const end=(depth-12)/Math.max(.1,cosine)/scale;
  if(gain<=0||end<3.4)return null;
  const items:GlowItem[]=[];
  const at=(r:number,x=0,y=0):T.Vector3Tuple=>[tip.x+x*scale,tip.y+y*scale,tip.z+r*scale];
  const span=at(end);
  items.push({a:at(2.88),b:span,w:.13*scale,color:[.058,.27,1],alpha:.39*gain},
    {a:at(3.05),b:span,w:.053*scale,color:mint,alpha:.96*gain},
    {a:at(3.18),b:span,w:.015*scale,color:pearl,alpha:2.64*gain,hot:.82});
  for(let k=0;k<7;k++){
    const angle=k*tau/7;
    const sample=(u:number)=>{
      const t=lerp(1.63,end,u);
      const a=angle+3.92*t+sec*23;
      const r=(.049+.029*t)*(.79+.21*Math.sin(angle+4.9*t));
      return at(t,r*Math.cos(a),r*Math.sin(a));
    };
    let prev=sample(0);
    for(let i=1;i<=63;++i){
      const u=i/63,next=sample(u);
      items.push({a:prev,b:next,w:scale*.0045,color:k%3===0?violet:k%2?mint:pearl,
        alpha:gain*.58*smoothstep(0,.31,u)*(1-smoothstep(.64,1,u))});
      prev=next;
    }
  }
  return <GlowQuads items={items} nearFade={[2,9]}/>;
}

const intact:LandmarkCutout[]=[];
function Overflight({sec,data}: {sec:number;data:ImportedTerrain|null}){
  const camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  const size=useThree(s=>s.size);
  const view=cloudView(sec);
  const center=view.place(camera,size.width/size.height);
  // 从林地镜头的同色远雾中抬起，云隙打开时露出第二层山脊。
  const lift=smoothstep(0,.205,cloudTime(sec));
  const mist=new T.Color('#742344').lerp(new T.Color(.126,.015,.059),lift);
  useBlockGlow(.7);
  useSelfLight(.072);
  useHeightFog({start:0,halfLife:1,density:0});
  return <>
    <fog attach="fog" args={[mist,lerp(19,176,lift),lerp(568,1490,lift)]}/>
    <group rotation={[0,stageYaw,0]}>
      <hemisphereLight args={['#c1abf1','#8c5ba7',.96]}/>
      <directionalLight position={[3,4,-4]} color="#ffad81" intensity={1.69}/>
      <directionalLight position={[-3,3,-2]} color="#fb354d" intensity={2.81}/>
      <directionalLight position={[1,3,4]} color="#7a84ff" intensity={1.14}/>
    </group>
    {data&&<FlightBed variant="spore" origin={data.origin} weight={1}>
      <VoxelWorld worldKey={data.key+'|穿云菌床'} source={data.source} center={center}
        far={view.farM} pixel={view.pixel} heightRange={view.heightRange}/>
    </FlightBed>}
  </>;
}

// 相机坐标下在同一条视线上等比例缩小整组天体。实际距离只在 CPU 双精度计算，GPU 只接收近景量级。
// 同组的普通月、血月和日面必须共用比例，不能逐个放到一个固定距离上抹去视差。
export function distantPose(eye:T.Vector3,center:T.Vector3){
  const delta=center.clone().sub(eye);
  const k=445/delta.length();
  return {position:eye.clone().addScaledVector(delta,k),scale:groundScale*k};
}
export function DistantMoons({center,turn,children}:{center:T.Vector3;turn:T.Quaternion;children:ReactNode}){
  const ref=useRef<T.Group>(null);
  useFrame(({camera})=>{
    const node=ref.current;
    if(!node?.parent)return;
    const eye=node.parent.worldToLocal(camera.getWorldPosition(new T.Vector3()));
    const pose=distantPose(eye,center);
    node.position.copy(pose.position);
    node.scale.setScalar(pose.scale);
    node.updateMatrixWorld();
  },-1.4);
  return <group ref={ref} quaternion={turn}>{children}</group>;
}

type Tail={tip:T.Vector3;dir:T.Vector3;scale:number;wakeLimit?:number};
type Flight={sec:number;comet:(p:Tail)=>ReactNode;moons?:ReactNode;sky?:string};
export function Ascent({sec,comet,moons,sky='void main(){gl_FragColor=vec4(cosmos(direction)*.31,1.);}'}:Flight){
  const lens=trajectory(sec);
  const data=useImportedTerrain(flightPack,intact);
  const terrain=overland(sec);
  const eye=lens.eye.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
  const aim=lens.target.clone().sub(lens.eye).applyQuaternion(cloudRotation).normalize();
  const shift=terrain?new T.Vector3():eye;
  const actualTip=lens.tip.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
  const highTip=actualTip.clone().sub(shift);
  const worldEye=eye.clone().add(new T.Vector3(...cloudOrigin));
  const cloudGain=(1-launchShare(sec))*(1-smoothstep(391,1320,eye.y));
  const skyCenter=lunarCenter.clone().sub(shift);
  const phase=cloudTime(sec);
  const launchWeight=launchShare(sec);
  const launchTime=exhibitClock(timeline.events.escape.sec+sec);
  const dir=new T.Vector3(0,0,-1);
  // 四片尾羽每 90° 重合。起点沿用离弦末态的滚转相位，利用两镜每秒 100° 的转速差接到追拍。
  const spin=rad((-35.784+100*sec)*(1-smoothstep(0,.495,sec)));
  const flightTurn=moonRotation.clone().multiply(new T.Quaternion().setFromAxisAngle(dir,spin));
  const localTip=highTip.clone().applyQuaternion(flightTurn.clone().invert());
  return <>
    {terrain?<Overflight sec={sec} data={data}/>:<Lens eye={[0,0,0]} target={aim.toArray()} fov={lens.fov} roll={lens.roll}/>}
    <Sky sec={sec} fragment={twilight(sky)} params={{turn:stageYaw,launchTime,launchWeight}}/>
    {launchWeight>0&&<Clouds mode="launch" origin={launchOrigin} bottom={cloudBase} thickness={cloudDepth}
      sec={launchTime-poseOrigin} light={forward.toArray()} day={0} alpha={.92*launchWeight}/>}
    {data && sec>.581 && <AtmosphereEdge sec={sec} eye={worldEye} coarse={data.coarse}/>}
    {cloudGain>0 && <Clouds mode="flight" origin={terrain?cloudOrigin:eye.clone().negate().toArray()}
      bottom={0} thickness={cloudDepth} day={0} alpha={cloudGain}
      tip={actualTip.toArray()} direction={forward.toArray()} sec={phase} light={forward.toArray()}/>}
    <group position={terrain?cloudOrigin:[0,0,0]}>
      {moons&&<DistantMoons center={skyCenter} turn={moonRotation}>{moons}</DistantMoons>}
      <group quaternion={flightTurn}>
        {comet({tip:localTip,dir,scale:lens.scale*cloudScale,wakeLimit:3.37})}
        <ClimbTail tip={localTip} sec={sec} depth={actualTip.clone().sub(eye).dot(aim)}
          cosine={forward.dot(aim)} scale={lens.scale*cloudScale}/>
      </group>
      {launchWeight>0&&<LaunchTail sec={sec} tip={highTip}/>}
      {terrain&&<group quaternion={cloudRotation} scale={cloudScale}><Wake sec={phase} {...lens}/></group>}
    </group>
  </>;
}
