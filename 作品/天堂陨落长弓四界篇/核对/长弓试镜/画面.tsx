// 正片机位和无字展示两种看法。无字展示横过来摆，正反面都转过一遍。
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { SecondSequence } from '@engine/段/时间.tsx';
import { smoothstep } from '@engine/core/数学.ts';
import { Stage,Lens,Sky } from '../../场/1-天陨/星幕.tsx';
import { receiveSec } from '../../场/1-天陨/时间线.ts';
import { HeldBow } from '../../场/1-天陨/酒狐.tsx';
import { bows } from '../../场/1-天陨/星弓/造型.tsx';
import Spell from '../../段/1-星之魔女/画面.tsx';
import Closing from '../../段/1-日照余音/画面.tsx';
import { previewAt } from './机位表.ts';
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
export default definePicture(seg,sound,()=>{
  const shot=previewAt(useSeg(seg).sec),Bow=bows[shot.edition];
  if(shot.view==='studio'){
    if(shot.sec>=110/60)return <Lineup/>;
    const sec=shot.sec,draw=smoothstep(1.05,1.55,sec);
    const turn=Math.PI*smoothstep(.15,1,sec);
    return <Stage strength={.35}>
      <Sky sec={0} fragment={backdrop}/>
      <Lens eye={[0,0,2.36]} target={[0,0,0]} fov={25}/>
      <group rotation={[.21,-.19,-.55]} position={[0,-.037,0]}>
        <group rotation={[0,0,Math.PI/4]}>
          <group rotation={[turn,0,0]}><group rotation={[0,0,-Math.PI/4]}>
            <Bow sec={receiveSec+sec} draw={draw} charge={.32*draw} phase={draw>.77?3:draw>.44?2:draw>.13?1:0}/>
          </group></group>
        </group>
      </group>
    </Stage>;
  }
  return <HeldBow.Provider value={Bow}>
    <SecondSequence startSec={shot.startSec}>{shot.view==='cast'?<Spell/>:<Closing/>}</SecondSequence>
  </HeldBow.Provider>;
});
