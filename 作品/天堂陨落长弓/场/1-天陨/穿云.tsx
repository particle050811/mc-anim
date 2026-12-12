import type { ReactNode } from 'react';
import * as T from 'three';
import { mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { useThree } from '@react-three/fiber';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { Lens, Sky, space } from './星幕.tsx';
import { cloudDepth } from './起弓点.ts';
import { cloudView, overland, cloudOrigin, cloudScale, cloudRotation, trajectory, path, vent, point, view } from './升空机位.ts';
import { flightPack } from './地形包.ts';
import { Clouds } from './体积云.tsx';

export { spaceCut } from './升空机位.ts';
const edge=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  float rise=smoothstep(.01,.25,time);
  float vacuum=smoothstep(.84,1.36,time);
  float angle=exp(-15.4*abs(d.y+.025));
  vec3 high=mix(vec3(.019,.047,.102),vec3(.011,.067,.198),smoothstep(-.01,.11,d.y));
  vec3 air=mix(high,vec3(.261,.424,.62),angle);
  air+=vec3(.107,.125,.15)*exp(-abs(d.y)*32.);
  air=mix(air,vec3(.216,.326,.484),smoothstep(.026,.12,-d.y));
  air=mix(vec3(.115,.021,.049),air,rise);
  vec3 spaceLight=cosmos(d)*.39;
  float haze=dust(d.zy*3.7-d.xy*1.8+2.9);
  spaceLight+=vec3(.18,.021,.029)*smoothstep(.38,.86,haze)*exp(-abs(d.y-.62)*5.);
  gl_FragColor=vec4(mix(air,spaceLight,vacuum),1.);
}`;

const moonPlane=/* glsl */ `
varying vec3 pt,n;
void main(){
  pt=position*2.;
  n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const moonRock=space+/* glsl */ `
varying vec3 pt,n;
void main(){
  vec3 p=floor(pt*16.+.5)/16.;
  float f=field((p.xy+p.z*vec2(.37,-.5))*5.6+3.7);
  float stone=.357+.077*floor(f*5.)-.169*step(f,.32);
  float sun=.12+.86*max(n.y,0.)+.87*max(-n.x,0.)+.58*max(0.,n.z);
  gl_FragColor=vec4(vec3(.69,.79,.91)*stone*sun,1.);
}`;
const moon=point(vent,101,-32,9.4);
const target=point(vent,485,0,0);

// 破口处的雾珠和箭走不同轨迹，先向侧面喷出，再被上升的气流卷入亮边。
function Wake({sec,tip,eye,wide}:ReturnType<typeof trajectory>&{sec:number}){
  const rand=mulberry32(3928643);
  const lines:GlowItem[]=[];
  const a=tip.clone().sub(vent).dot(path);
  if(wide){
    for(let i=0;i<24;i++){
      const x=i/24;
      const start=point(tip,-a*x,0,0);
      const end=point(tip,-a*(x+1/24),0,0);
      const power=smoothstep(.2,3.2,a)*(.79-.54*x)*smoothstep(.0,.42,1-x);
      lines.push({a:start.toArray(),b:end.toArray(),w:.117,alpha:power*3.04,color:[.63,.95,1.81],hot:.71},
        {a:start.toArray(),b:end.toArray(),w:.72,alpha:power*.59,color:[.081,.49,1.02]});
    }
    for(let i=0;i<670;i++){
      const angle=rand()*Math.PI*2;
      const age=sec-.328-.21*rand();
      const speed=11+19*rand();
      const hue=rand(), width=.007+.029*rand()**3, travel=rand();
      if(age<=0||age>.56)continue;
      const p=(u:number)=>{
        const lateral=(.54+u*speed)*(.89+.22*travel);
        return point(vent,3.4*travel+u*6.13,lateral*Math.cos(angle),lateral*Math.sin(angle)).toArray();
      };
      lines.push({a:p(age),b:p(age-.006-.029*hue),w:width,
        alpha:Math.sin(Math.PI*age/.56)*1.39,color:hue<.55?[.12,.69,1.51]:[1.18,1.27,1.38]});
    }
  } else {
    const speed=sec<.2?2.11:3.85;
    for(let i=0;i<320;i++){
      const f=mod(rand()+sec*(.75+rand()*.78)*speed,1);
      const angle=i*2.39996, r=.51+rand()*2.83;
      const z=(1-f)*11.27+.17;
      const p=(u:number)=>point(eye,u,r*Math.cos(angle),r*Math.sin(angle)).toArray();
      lines.push({a:p(z),b:p(z-.12-.89*rand()**2),alpha:(.18+rand()**3*.76)*Math.sin(Math.PI*f),
        w:.0022+rand()*.006,color:i%4?[.18,.67,1.26]:[1,1.17,1.24]});
    }
  }
  if(overland(sec))for(const line of lines)line.w*=cloudScale;
  return <GlowQuads items={lines} nearFade={[.17,.47]}/>;
}

// 穿云的俯拍与起弓共用主世界存档。按摄影机朝向选取原地形，云后保留真实树冠与山脊。
const intact:LandmarkCutout[]=[];
function Overflight({sec}: {sec:number}){
  const camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  const size=useThree(s=>s.size);
  const data=useImportedTerrain(flightPack,intact);
  const view=cloudView(sec);
  const center=view.place(camera,size.width/size.height);
  useBlockGlow(.7);
  useSelfLight(.09);
  useHeightFog({start:0,halfLife:1,density:0});
  return <>
    <fog attach="fog" args={[new T.Color(.115,.021,.049).lerp(new T.Color(.216,.326,.484),smoothstep(.0,.19,sec)),481,1695]}/>
    <directionalLight position={[3,5,2]} color="#ffdfb2" intensity={1.58}/>
    {data&&<group rotation={[-Math.PI/2,0,0]}>
      <VoxelWorld worldKey={data.key} source={data.source} center={center}
        far={view.farM} pixel={view.pixel} heightRange={view.heightRange}/>
    </group>}
  </>;
}

type Tail={tip:T.Vector3;dir:T.Vector3;scale:number};
export function Ascent({sec,comet,eclipse}:{sec:number;comet:(p:Tail)=>ReactNode;eclipse:ReactNode}){
  const lens=trajectory(sec);
  const {eye,target:aim,roll,fov,scale,tip}=lens;
  if(overland(sec)){
    const direction=path.clone().applyQuaternion(cloudRotation);
    const highTip=tip.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
    return <>
      <Overflight sec={sec}/>
      <Sky sec={sec} fragment={edge}/>
      <Clouds mode="flight" origin={cloudOrigin} bottom={0} thickness={cloudDepth} day={smoothstep(.0,.23,sec)}
        tip={highTip.toArray()} direction={direction.toArray()} sec={sec}
        light={new T.Vector3(-.97,.64,-.24).applyQuaternion(cloudRotation).toArray()}/>
      <group position={cloudOrigin}>
        {comet({tip:highTip,dir:direction,scale:scale*cloudScale})}
        <group quaternion={cloudRotation} scale={cloudScale}><Wake sec={sec} {...lens}/></group>
      </group>
    </>;
  }
  return <>
    <Lens eye={eye.toArray()} target={aim.toArray()} roll={roll} fov={fov}/>
    <Sky sec={sec} fragment={edge}/>
    <group position={moon} quaternion={view}>
      <mesh rotation={[.27,-.39,-.035]}>
        <boxGeometry args={[6.6,6.6,6.6]}/>
        <shaderMaterial vertexShader={moonPlane} fragmentShader={moonRock}/>
      </mesh>
    </group>
    <group position={target} quaternion={view} scale={4.4}>{eclipse}</group>
    {comet({tip,dir:path,scale})}
    <Wake sec={sec} {...lens}/>
  </>;
}
