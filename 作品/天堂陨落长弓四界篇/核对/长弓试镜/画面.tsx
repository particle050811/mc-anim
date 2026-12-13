// 复用正片的机位和人物动作。横放展示让出两端，绕弦向转过半周，检查背面和实际厚度。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { SecondSequence } from '@engine/段/时间.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { Stage,Lens,Sky } from '../../场/1-天陨/星幕.tsx';
import { receiveSec } from '../../场/1-天陨/时间线.ts';
import { BowLimbs,HeavenBow } from '../../场/1-天陨/长弓.tsx';
import Spell from '../../段/1-星之魔女/画面.tsx';
import Closing from '../../段/1-日照余音/画面.tsx';
import { previewAt } from './机位表.ts';
import { samples } from '../../场/1-天陨/星弓/试样.ts';
import { Lineup } from './同系.tsx';
import seg from './段.ts';
import sound from './声音地址.生成.ts';

const backdrop=`
void main(){
 vec2 uv=normalize(direction).xy;
 float wash=exp(-13.*dot(uv,uv));
 vec3 c=mix(vec3(.0028,.0036,.011),vec3(.031,.041,.084),wash);
 c+=vec3(.007,.001,.008)*smoothstep(-.3,.2,uv.y-.29*uv.x);
 gl_FragColor=vec4(c,1.);
}`;
function Studio({sec}:{sec:number}){
  const draw=smoothstep(1.05,1.55,sec);
  // 前 36 帧保持不转，便于逐帧核对星空和光脉。
  const turn=Math.PI*smoothstep(.61,1.18,sec);
  return <Stage strength={.35}>
    <Sky sec={0} fragment={backdrop}/>
    <Lens eye={[0,0,2.36]} target={[0,0,0]} fov={25}/>
    <group rotation={[.21,-.19,Math.PI/4-.55]} position={[0,-.037,0]}>
      <group rotation={[turn,0,0]}><group rotation={[0,0,-Math.PI/4]}>
        <HeavenBow sec={receiveSec+sec} draw={draw} charge={.32*draw} phase={draw>.77?3:draw>.44?2:draw>.13?1:0}/>
      </group></group>
    </group>
  </Stage>;
}

export default definePicture(seg,sound,()=>{
  const shot=previewAt(useSeg(seg).sec);
  if(shot.view==='lineup')return <Lineup/>;
  // 同页按款跳到完全相同的段内时刻时，ThreeCanvas 的帧号没有变。每次换款重建画布，避免沿用前一款的像素。
  return <BowLimbs.Provider key={shot.edition} value={samples[shot.edition]}>
    {shot.view==='studio'?<Studio sec={shot.sec}/>:<SecondSequence startSec={shot.startSec}>
      {shot.view==='cast'?<Spell/>:<Closing/>}
    </SecondSequence>}
  </BowLimbs.Provider>;
});
