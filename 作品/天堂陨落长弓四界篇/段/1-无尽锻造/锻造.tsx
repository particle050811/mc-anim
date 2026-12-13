// 《熔星坊》炉火落在左侧，右侧刀具架吃天窗的冷光。近台沿原匠魂模型替换可换金属层。
// 屏幕收起时，十八个部件按上一帧的透视坐标进入三维银河。
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp,mod,mulberry32,smoothstep } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { ForgeSky } from '../../场/1-天陨/天空星图.tsx';
import { Stage,Lens } from '../../场/1-天陨/星幕.tsx';
import { infinityBlockAt } from '../../场/1-天陨/长弓.tsx';
import { craftExtension } from '../../场/1-天陨/时间线.ts';
import { Assembly } from './聚合.tsx';
import { detach,partSprite } from './装配.ts';
import { ForgeScreen } from './工具装配台.tsx';
import { toolSelections } from './工具选择.ts';
import { Machine } from './工坊构件.tsx';
import { Masonry,smithy } from './工坊砌体.tsx';

const taps:V3[]=[[-4,.829,-3.0625],[-2,.985,-3.0625],[0,.82,-4]];
const rack=['pickaxe','hammer','lumberaxe','broadsword','hatchet','mattock','scythe','crossbow'];
const metals=['#cb8553','#bed8ed','#73cdff','#ddbcff'];

function Tools({sec}:{sec:number}){
  const metal=infinityBlockAt(sec);
  return <>
    {smithy.machines.map((m,i)=><Machine key={i} {...m} sec={sec} metal={m.kind==='toolforge'?metal:undefined}/>)}
    {rack.map((key,i)=>{
      const item=toolSelections.forge.buttons.find(t=>t.key===key)!;
      const layers=item.layers.map((url,j)=>({tex:png(url),tint:j===3?'#f1cc7c':metals[j]}));
      return <group key={key} position={[3+i%4,2.82-Math.floor(i/4),-4.168]} rotation={[0,0,.23]} scale={.88}>
        <ItemSprite layers={layers} emissive={.56}/>
      </group>;
    })}
    {['1','4','2','3'].map((v,i)=><group key={v} position={[3+i,3.78,-4.168]} rotation={[0,0,-.45]} scale={1.04}>
      <ItemSprite layers={[{tex:partSprite(v,sec)}]} emissive={.72}/>
    </group>)}
  </>;
}

function Sparks({sec}:{sec:number}){
  const rand=mulberry32(92617);
  const items:GlowItem[]=[];
  for(let i=0;i<482;i++){
    const x=(rand()-.65)*9.3,z=rand()*6-5.085;
    const u=mod(rand()+sec*(.161+.42*rand()),1);
    const y=.12+u*4.38,dx=Math.sin(u*5+x)*.18;
    items.push({a:[x+dx,y,z],b:[x+dx+.003,y+.04*rand(),z],w:.0032+rand()**4*.009,
      color:[1,.31+rand()*.4,.051],alpha:Math.sin(Math.PI*u)*2.21});
  }
  for(const [x,y,z] of taps){
    const heat=1+.08*Math.sin(19*sec)+.041*Math.cos(41*sec);
    items.push({a:[x,y+.042,z],w:.79,color:[2.1,.093,.006],alpha:.64*heat},
      {a:[x-.27,y+.04,z],b:[x+.27,y+.04,z],w:.091,color:[1,.43,.024],alpha:1.8*heat});
    for(let i=0;i<97;i++){
      const a=rand()*Math.PI*2,u=mod(rand()+sec*(1+1.37*rand()),1);
      const reach=.11+.69*rand()**2;
      const p=(t:number):V3=>[x+t*reach*Math.sin(a),y+.04+(1.21*t-1.42*t*t)*reach*2,z+t*reach*Math.cos(a)];
      items.push({a:p(u),b:p(u+.029),color:[1,.13+rand()*.44,.024],w:.003+.012*rand()**4,alpha:(1-u)*2.11});
    }
  }
  return <GlowQuads items={items} nearFade={[.17,.56]}/>;
}

const views=[
  {eye:[.31,4.98,6.55],target:[-.32,1.72,-3.41],fov:68},
  {eye:[2.67,2.62,1.43],target:[-2.74,1.8,-4.01],fov:49},
  {eye:[.91,2.31,-.68],target:[4.16,2.51,-4.27],fov:55},
  {eye:[-2.32,1.68,1.94],target:[.19,.81,-.07],fov:37},
  {eye:[18.32,15.55,23.75],target:[0,5.56,-1],fov:52},
] as const;

function Studio({sec,view}:{sec:number;view?:number}){
  const open=smoothstep(-.14,1.03,sec);
  const light=1+.047*Math.sin(23.8*sec)+.058*Math.cos(14.2*sec+.27);
  const lens=view!==undefined?views[view]:undefined;
  return <>
    {lens?<Lens eye={[...lens.eye]} target={[...lens.target]} fov={lens.fov}/>:<Lens eye={[lerp(1.13,.45,open),lerp(2.37,1.79,open),lerp(4.48,2.91,open)]}
      target={[lerp(.11,-.03,open),lerp(1.12,.77,open),lerp(-.64,-.19,open)]} fov={43.6-4.7*open} roll={-.023*(1-open)}/>}
    <ForgeSky sec={3.71+.034*sec}/>
    <fog attach="fog" args={['#1f1329',view===4?53:5.7,view===4?92:21]}/>
    <hemisphereLight args={['#9dbeff','#bd724f',view===4?1.24:.43]}/>
    <directionalLight position={[-3,6,4]} intensity={view===4?2.1:.58} color="#ffe8d7"/>
    <pointLight position={[.51,2.26,-1.1]} color="#4ffbff" intensity={2.6} distance={4.7}/>
    <pointLight position={[.45,2.7,1.7]} color="#bba4ff" intensity={3.12} distance={5.2}/>
    <pointLight position={[-1.85,2.8,-1.96]} intensity={12.4*light} distance={7.3} color="#ff6b1d"/>
    <pointLight position={[1.32,4.51,-5.96]} intensity={34.2} color="#67bcff" distance={9}/>
    <pointLight position={[4,3.42,-1.67]} intensity={8.68} color="#ffbe75" distance={6.9}/>
    <pointLight position={[-5.94,4.21,1.48]} intensity={9.21*light} color="#ff8e37" distance={7.12}/>
    {taps.map(([x,y,z],i)=><pointLight key={i} position={[x,y+.39,z+.22]} intensity={1.94*light} distance={3.68} color="#ff7a0f"/>)}
    <pointLight position={[1.21,2.17,-2.51]} intensity={2.5} color="#ff9e39" distance={4}/>
    <pointLight position={[-1.35,1.38,.87]} color="#ffa050" intensity={2.99*light} distance={3.51}/>
    <pointLight position={[1.16,.88,1.43]} color="#90c5ff" intensity={2.39} distance={3.3}/>
    <Masonry/>
    <Tools sec={sec}/>
    <Sparks sec={sec}/>
  </>;
}

export function Foundry({sec,view}:{sec:number;view?:number}){
  const open=smoothstep(-.14,1.03,sec);
  const toBlack=smoothstep(2.48,2.84,sec-craftExtension);
  const work=view!==undefined||sec<detach;
  return <AbsoluteFill style={{backgroundColor:'#03010a'}}>
    <Stage strength={work?.32:.45} optics={work&&view===undefined?{falloff:.42,focus:4.15-1.45*open,iris:.0012+.0026*open}:undefined}>
      {work?<Studio sec={sec} view={view}/>:<Assembly sec={sec-craftExtension}/>}
    </Stage>
    {view===undefined&&sec<detach&&<AbsoluteFill style={{background:'#03010a',opacity:Math.max(.64*smoothstep(.6,.93,sec),toBlack)}}/>}
    {view===undefined&&sec>.62&&sec<detach&&<ForgeScreen sec={sec}/>}
  </AbsoluteFill>;
}
