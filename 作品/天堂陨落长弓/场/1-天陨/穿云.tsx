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
import { Sky } from './星幕.tsx';
import { cloudDepth } from './起弓点.ts';
import { cloudView, cloudOrigin, cloudScale, cloudRotation, trajectory, path, vent, point } from './升空机位.ts';
import { flightPack } from './地形包.ts';
import { Clouds } from './体积云.tsx';

const edge=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  float rise=smoothstep(.01,.25,time);
  float angle=exp(-15.4*abs(d.y+.025));
  vec3 high=mix(vec3(.019,.047,.102),vec3(.011,.067,.198),smoothstep(-.01,.11,d.y));
  vec3 air=mix(high,vec3(.261,.424,.62),angle);
  air+=vec3(.107,.125,.15)*exp(-abs(d.y)*32.);
  air=mix(air,vec3(.216,.326,.484),smoothstep(.026,.12,-d.y));
  air=mix(vec3(.115,.021,.049),air,rise);
  gl_FragColor=vec4(air,1.);
}`;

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
    const speed=2.11;
    for(let i=0;i<320;i++){
      const f=mod(rand()+sec*(.75+rand()*.78)*speed,1);
      const angle=i*2.39996, r=.51+rand()*2.83;
      const z=(1-f)*11.27+.17;
      const p=(u:number)=>point(eye,u,r*Math.cos(angle),r*Math.sin(angle)).toArray();
      lines.push({a:p(z),b:p(z-.12-.89*rand()**2),alpha:(.18+rand()**3*.76)*Math.sin(Math.PI*f),
        w:.0022+rand()*.006,color:i%4?[.18,.67,1.26]:[1,1.17,1.24]});
    }
  }
  for(const line of lines)line.w*=cloudScale;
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
export function Ascent({sec,comet}:{sec:number;comet:(p:Tail)=>ReactNode}){
  const lens=trajectory(sec);
  const direction=path.clone().applyQuaternion(cloudRotation);
  const highTip=lens.tip.clone().applyQuaternion(cloudRotation).multiplyScalar(cloudScale);
  return <>
    <Overflight sec={sec}/>
    <Sky sec={sec} fragment={edge}/>
    <Clouds mode="flight" origin={cloudOrigin} bottom={0} thickness={cloudDepth} day={smoothstep(.0,.23,sec)}
      tip={highTip.toArray()} direction={direction.toArray()} sec={sec}
      light={new T.Vector3(-.97,.64,-.24).applyQuaternion(cloudRotation).toArray()}/>
    <group position={cloudOrigin}>
      {comet({tip:highTip,dir:direction,scale:lens.scale*cloudScale})}
      <group quaternion={cloudRotation} scale={cloudScale}><Wake sec={sec} {...lens}/></group>
    </group>
  </>;
}
