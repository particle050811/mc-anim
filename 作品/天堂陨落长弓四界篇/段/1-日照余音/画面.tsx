// 清晨反打。与林地同一束阳光和月壳，沿主角肩后缓慢退开，收弓后再让余响带走画面。
import * as T from 'three';
import { useThree } from '@react-three/fiber';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { rad,smoothstep,mulberry32,lerp } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { bowAt } from '../../场/1-天陨/无尽动图.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Stage,Sky } from '../../场/1-天陨/星幕.tsx';
import { EclipseRemnants } from '../../场/1-天陨/日蚀残片.tsx';
import { novaBearing } from '../../场/1-天陨/耀变.ts';
import { stageYaw } from '../../场/1-天陨/起弓点.ts';
import {useBlockGlow,useSelfLight} from '@engine/light/光照配比.ts';
import {useHeightFog} from '@engine/light/高度雾.ts';
import {BreakableWorld} from '../../场/1-天陨/大地崩解.tsx';
import {ScorchedRim} from '../../场/1-天陨/焚痕.tsx';
import {anchor} from '../../场/1-天陨/地形.ts';
import {drift,restView} from './地形视图.ts';
import { daySky } from '../../场/1-天陨/四界.tsx';
import { Clouds } from '../../场/1-天陨/体积云.tsx';
import { WineFox } from '../../场/1-天陨/酒狐.tsx';
import { quietWitch } from './收势.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const actorYaw = stageYaw - rad(61);
const toActor = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -actorYaw);
const r=mulberry32(70258);
const dust=Array.from({length:282},()=>({
  x:-4.4+8*r(),y:-.38+3.8*r(),z:-3+4*r(),seed:6.28*r(),size:.002+.008*r()**3,rate:.09+.24*r(),
}));
function LastLight({sec,sceneSec}:{sec:number;sceneSec:number}){
  const t=9.1+sec;
  const camera=useThree(s=>s.camera) as T.PerspectiveCamera;
  const stage=anchor('earth');
  const view=restView(sec);
  const center=view.place(camera,16/9);
  const [x,y,z]=drift(sec);
  const lift=.072*Math.sin(2.09*sec-.4)+.106*smoothstep(.25,1.68,sec);
  useBlockGlow(.73);
  useSelfLight(.081);
  useHeightFog({start:0,halfLife:1,density:0});
  const state=quietWitch(sec);
  const sparks:GlowItem[]=[];
  const air=1-smoothstep(.6,3.63,sec);
  for(const a of dust){
    const k=Math.sin(a.seed+a.rate*sec*4);
    const x=a.x-.21*sec+.12*k,y=a.y+sec*a.rate;
    sparks.push({a:[x,y,a.z],w:a.size,alpha:air*(.31+.59*k*k),
      color:[2.76,1.61,.41]});
  }
  return <>
    <fog attach="fog" args={['#f2d1ad',68,1260]}/>
    <Sky sec={t} fragment={daySky} params={{superheat:0,chartReveal:1,clearSky:1,heaven:0,floorAngle:(y+174)/view.farM}}/>
    <EclipseRemnants sec={t}/>
    <Clouds mode="earth" sec={t} origin={stage} bottom={549} thickness={154} light={novaBearing} day={1} alpha={.89}/>
    <hemisphereLight args={['#b7d3ff','#cc9983',1.16]}/>
    <directionalLight color="#ffe1a3" intensity={3.15} position={novaBearing}/>
    <BreakableWorld realm="earth" sec={t} view={view} center={center}/>
    <group position={stage}>
      <ScorchedRim realm="earth" sec={t}/>
      <group position={[x,y+lift,z]} rotation={[0,actorYaw,0]}>
        <directionalLight color="#b1d7ff" position={[3.6,2,2]} intensity={.75}/>
        <directionalLight color="#ffdc9f" position={[-4,1,-1]} intensity={1.17}/>
        <directionalLight color="#ffba68" position={[.2,2,-3]} intensity={1.37}/>
        <WineFox floating time={14+sec} state={state} sceneSec={sceneSec}/>
        {state.item && <group position={state.item.position} quaternion={toActor.clone().multiply(camera.quaternion)} scale={state.item.scale}>
          <group rotation={[0, 0, state.item.roll]}>
            <ItemSprite layers={[{tex:bowAt(sceneSec)}]} emissive={.65} shadow={false}/>
          </group>
        </group>}
        <GlowQuads items={sparks} nearFade={[.29,.64]}/>
      </group>
    </group>
  </>;
}

export default definePicture(seg,soundUrl,()=>{
  const {sec,sceneSec}=useSeg(seg);
  const end=smoothstep(2.98,4.44,sec);
  return <AbsoluteFill style={{background:'#000'}}>
    <Stage optics={{focus:2.35,iris:.00034,falloff:.52}} strength={lerp(.32,.44,smoothstep(2.42,2.86,sec))} exposure={.95}>
      <LastLight sec={sec} sceneSec={sceneSec}/>
    </Stage>
    {end>0&&<AbsoluteFill style={{background:'#000',opacity:end}}/>}
  </AbsoluteFill>;
});
