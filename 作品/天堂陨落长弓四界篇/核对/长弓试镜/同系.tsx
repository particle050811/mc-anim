// 上排以原包登记的工具第一帧为准。下排直接取正片物品模型正面，沿用接弓时的催化剂颜色。
// 机位拉远、压小视角，四格只比较轮廓、纹素大小和色阶，不通过缩放补齐边缘留空。
import { AbsoluteFill } from 'remotion';
import { deg } from '@engine/core/数学.ts';
import { ItemSprite } from '@engine/model/物品贴图.tsx';
import { png,crop } from '@engine/model/贴图.ts';
import { modTools } from '../../段/1-无尽锻造/模组工具.ts';
import { bowAt } from '../../场/1-天陨/无尽动图.ts';
import { HeavenBow,BowLimbs } from '../../场/1-天陨/长弓.tsx';
import { Stage,Lens } from '../../场/1-天陨/星幕.tsx';
import { receiveSec } from '../../场/1-天陨/时间线.ts';
import { samples } from '../../场/1-天陨/星弓/试样.ts';
import { editions } from './机位表.ts';

const tools=modTools.filter(tool=>['infinityPickaxe','infinitySword','infinityAxe'].includes(tool.key)).map(tool=>({
  name:tool.name,
  layers:tool.layers.map((url,i)=>{
    const {size,ticks}=tool.animation[i];
    return {tex:{w:size,h:size,px:crop(png(url),0,ticks[0]*size,size)}};
  }),
}));
const original=[...tools,{name:'天堂陨落长弓',layers:[{tex:bowAt(0)}]}];
const column=(i:number)=>(i-1.5)*1.245;
const distance=28;
export function Lineup(){
  return <AbsoluteFill>
    <Stage strength={.31}>
      <color attach="background" args={['#252839']}/>
      <Lens eye={[0,0,distance]} target={[0,0,0]} fov={2*deg(Math.atan(1.5/distance))}/>
      {original.map((item,i)=><group key={item.name} position={[column(i),.856,0]} scale={.84}>
        <ItemSprite layers={item.layers} emissive={.87}/>
      </group>)}
      {editions.map((edition,i)=><group key={edition} position={[column(i),-.56,0]} scale={.84}>
        <BowLimbs.Provider value={samples[edition]}><HeavenBow sec={receiveSec}/></BowLimbs.Provider>
      </group>)}
    </Stage>
    <AbsoluteFill style={{fontFamily:'sans-serif',color:'#f2f6ff'}}>
      {original.map(({name},i)=><div key={name} style={{
        position:'absolute',left:640+column(i)*240-146,width:292,textAlign:'center',top:273,fontSize:22,
      }}>{name}</div>)}
      <div style={{position:'absolute',left:52,right:52,top:355,height:2,background:'#37475c'}}/>
      {editions.map((edition,i)=><div key={edition} style={{
        position:'absolute',left:640+column(i)*240-146,width:292,textAlign:'center',top:617,fontSize:23,color:'#a5ede8',
      }}>{edition==='星银'?'过渡 C':edition}</div>)}
    </AbsoluteFill>
  </AbsoluteFill>;
}
