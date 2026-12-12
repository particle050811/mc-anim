// 血月未破，太阳始终被挡住。树冠吃离弦时的红光，青白反光只跟着穿云的亮点走。
// 升空的最后一段与追拍共用双月和天幕，绕过云脊抬头时，远月已经在它的位置上。
import { useRef, type ReactNode } from 'react';
import * as T from 'three';
import { lerp, mod, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { useFrame, useThree } from '@react-three/fiber';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { Lens, Sky } from './星幕.tsx';
import { cloudDepth, stageYaw } from './起弓点.ts';
import { cloudTime, groundScale } from './轨道.ts';
import { cloudView, cloudOrigin, cloudScale, cloudRotation, trajectory, path, vent, point, tipAt, lunarCenter, overland } from './升空机位.ts';
import { flightPack } from './地形包.ts';
import { Clouds } from './体积云.tsx';

const forward=path.clone().applyQuaternion(cloudRotation);
const right=forward.clone().cross(new T.Vector3(0,1,0)).normalize();
const vertical=right.clone().cross(forward);
const basis=new T.Matrix4().makeBasis(right,vertical,forward.clone().negate());
const moonRotation=new T.Quaternion().setFromRotationMatrix(basis);
const worldToOrbit=new T.Matrix3().setFromMatrix4(basis).transpose();
const viewToOrbit=worldToOrbit.toArray().map(n=>n.toFixed(12)).join(',');
// 把世界方向转回太空追拍的坐标，再调用同一个天幕程序。地平线以下的颜色对应地形的远雾。
const twilight=(orbit:string)=>/* glsl */ `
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
}`;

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
  const near=1-smoothstep(.061,.167,sec);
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

const intact:LandmarkCutout[]=[];
function Overflight({sec}: {sec:number}){
  const camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  const size=useThree(s=>s.size);
  const data=useImportedTerrain(flightPack,intact);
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
    {data&&<group rotation={[-Math.PI/2,0,0]}>
      <VoxelWorld worldKey={data.key} source={data.source} center={center}
        far={view.farM} pixel={view.pixel} heightRange={view.heightRange}/>
    </group>}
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
  const terrain=overland(sec);
  const shift=terrain?new T.Vector3():lens.eye.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
  const highTip=lens.tip.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale).sub(shift);
  const skyCenter=lunarCenter.clone().sub(shift);
  const phase=cloudTime(sec);
  const dir=new T.Vector3(0,0,-1);
  // 四片尾羽每 90° 重合。起点沿用离弦末态的滚转相位，利用两镜每秒 100° 的转速差接到追拍。
  const spin=rad((-35.784+100*sec)*(1-smoothstep(0,.495,sec)));
  const flightTurn=moonRotation.clone().multiply(new T.Quaternion().setFromAxisAngle(dir,spin));
  const localTip=highTip.clone().applyQuaternion(flightTurn.clone().invert());
  return <>
    {terrain?<Overflight sec={sec}/>:<Lens eye={[0,0,0]} target={forward.toArray()} fov={lens.fov} roll={lens.roll}/>}
    <Sky sec={sec} fragment={twilight(sky)}/>
    {terrain&&<Clouds mode="flight" origin={cloudOrigin} bottom={0} thickness={cloudDepth} day={0}
      tip={highTip.toArray()} direction={forward.toArray()} sec={phase} light={forward.toArray()}/>}
    <group position={terrain?cloudOrigin:[0,0,0]}>
      {moons&&<DistantMoons center={skyCenter} turn={moonRotation}>{moons}</DistantMoons>}
      <group quaternion={flightTurn}>
        {comet({tip:localTip,dir,scale:lens.scale*cloudScale,wakeLimit:3.37})}
      </group>
      {terrain&&<group quaternion={cloudRotation} scale={cloudScale}><Wake sec={phase} {...lens}/></group>}
    </group>
  </>;
}
