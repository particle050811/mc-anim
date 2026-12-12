import { AbsoluteFill } from 'remotion';
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import top from 'asset:贴图/天陨/台面';
import bricks from 'asset:贴图/天陨/焦黑砖';
import smeltery from 'asset:贴图/天陨/冶炼炉';
import casting from 'asset:贴图/天陨/浇铸台';
import { Stage, Lens } from '../../场/1-天陨/星幕.tsx';
import { infinityBlockAt } from '../../场/1-天陨/长弓.tsx';
import { Assembly } from './聚合.tsx';
import { detach } from './装配.ts';
import { ForgeScreen } from './工具装配台.tsx';

function Block({at, size=[1,1,1], tex, light=0}: {
  at:T.Vector3Tuple; size?:T.Vector3Tuple; tex:Png; light?:number;
}) {
  const texture=entityTexture(tex);
  return <mesh position={at} scale={size}>
    <boxGeometry/>
    <meshStandardMaterial map={texture} roughness={.84} emissive="#ffffff" emissiveMap={texture} emissiveIntensity={light}/>
  </mesh>;
}

function ToolForge({sec}:{sec:number}){
  const metal=infinityBlockAt(sec);
  // 匠魂 2 的 models/block/toolforge.json，顶板与四脚的尺寸沿用模型。可换材质的金属部分用无尽块。
  return <group>
    <Block tex={png(top)} at={[0,15.5/16,0]} size={[1,1/16,1]}/>
    <Block tex={metal} at={[0,13.5/16,0]} size={[1,3/16,1]} light={.21}/>
    {[-1,1].map(x=>[-1,1].map(z=><Block key={x+','+z} tex={metal} at={[x*.375,.375,z*.375]} size={[.25,.75,.25]} light={.19}/>))}
  </group>;
}

function Smeltery(){
  const brick=png(bricks);
  return <group>
    {Array.from({length:11},(_,i)=> <group key={i} position={[i-5,0,0]}>
      {Array.from({length:9},(_,k)=><Block key={k} at={[0,-.5,3-k]} tex={brick}/>)}
      {Array.from({length:6},(_,j)=>{
        const lit=(i===3||i===7)&&(j===1||j===3);
        return <Block key={'wall'+j} at={[0,j+.5,-3.1]} tex={lit?png(smeltery):brick} light={lit?1.9:0}/>;
      })}
    </group>)}
    {[-1,1].map(s=><group key={s} position={[s*1.8,0,-1.7]}>
      <Block at={[0,.5,0]} tex={png(casting)}/>
      <pointLight position={[0,1.53,-.15]} intensity={11} distance={5} color="#ff660f"/>
      <mesh position={[0,1.46,0]}><boxGeometry args={[.143,.98,.143]}/><meshBasicMaterial color={new T.Color(4.1,.53,.024)}/></mesh>
      <Block at={[0,2.13,0]} tex={brick} size={[.48,.38,.86]}/>
    </group>)}
  </group>;
}

function Sparks({sec}:{sec:number}){
  const rand=mulberry32(92617);
  const items:GlowItem[]=[];
  for(let i=0;i<410;i++){
    const x=(rand()-.5)*5, z=rand()*3.8-3;
    const u=mod(rand()+sec*(.17+.36*rand()),1);
    const y=.05+u*3;
    const dx=Math.sin(u*5+x)*.13;
    items.push({a:[x+dx,y,z],b:[x+dx+.006,y+.026*rand(),z],w:.003+rand()**4*.011,
      color:[1,.3+rand()*.4,.041],alpha:Math.sin(Math.PI*u)*2.7});
  }
  // 室内先让观众看见落入槽内的热金属。近处短命的亮屑与远处持续上升的暗火星速度不同。
  for(const side of [-1,1]){
    const x=side*1.8;
    const heat=1+.08*Math.sin(19*sec)+.044*Math.cos(41*sec);
    items.push({a:[x,1.035,-1.7],w:.47,color:[1,.163,.008],alpha:.82*heat},
      {a:[x-.21,1.02,-1.7],b:[x+.21,1.02,-1.7],w:.048,color:[1,.43,.024],alpha:2.36*heat});
    for(let i=0;i<105;i++){
      const a=rand()*Math.PI*2,u=mod(rand()+sec*(.8+1.65*rand()),1);
      const reach=.18+.73*rand()**2;
      const p=(t:number):T.Vector3Tuple=>[x+t*reach*Math.sin(a),1.04+(1.24*t-1.47*t*t)*reach*2,-1.69+t*reach*Math.cos(a)];
      items.push({a:p(u),b:p(u+.029),color:[1,.13+rand()*.44,.024],w:.003+.012*rand()**4,alpha:(1-u)*2.33});
    }
  }
  return <GlowQuads items={items} nearFade={[.14,.56]}/>;
}

export function Foundry({sec}:{sec:number}){
  const open=smoothstep(-.164,1.09,sec);
  const toBlack=smoothstep(2.48,2.84,sec);
  return <AbsoluteFill style={{backgroundColor:'#03010a'}}>
    <Stage strength={sec<detach?.37:.45}>
      {sec<detach ? <>
        <Lens eye={[lerp(1.12,.27,open),1.24+.99*open,1.80+.24*open]} target={[-.07+.07*open,.81+.20*open,0]} fov={39.5-2.2*open} roll={-.041*(1-open)} />
        <color attach="background" args={['#160817']}/>
        <fog attach="fog" args={['#170d25',2.5,9]}/>
        <hemisphereLight args={['#899fff','#ff975c',.72]}/>
        <directionalLight position={[-3,6,4]} intensity={1.21} color="#ffe6ca"/>
        <pointLight position={[0,1.51,-.4]} color="#4ffbff" intensity={.205+.072*Math.cos(sec*6)} distance={3}/>
        <pointLight position={[.1,1.71,1.3]} color="#f4caff" intensity={.18} distance={2.44}/>
        <pointLight position={[-1.43,1.76,-.46]} color="#ff4921" intensity={1.27+.29*Math.sin(sec*12)} distance={3.77}/>
        <Smeltery/>
        <ToolForge sec={sec}/>
        <Sparks sec={sec}/>
      </> : <Assembly sec={sec}/>}
    </Stage>
    {sec<detach&&<AbsoluteFill style={{background:'#03010a',opacity:Math.max(.63*smoothstep(.6,.93,sec),toBlack)}}/>}
    {sec>.62&&sec<detach&&<ForgeScreen sec={sec}/>}
  </AbsoluteFill>;
}
