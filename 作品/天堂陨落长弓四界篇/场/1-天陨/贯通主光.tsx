// 一支主光贯穿两个场景。光尾按已经走过的路径取样，俯冲时远端不会变成横飞的另一支。
// 余烬只存在于林地基岩下方，随镜头穿过虚空，不附着在未接触的下界岩顶。
import * as T from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { CrownArrow, crownLength } from './星冠箭.tsx';
import { leadAt, longWake } from './主光长尾.ts';
import { alignGround } from './星图出画.ts';
import { islandArrowHeight, shots } from './地形.ts';
import { forestHeight, forestHit, lavaHit, netherHeight, planeShift, stageDelta } from './贯通时序.ts';

type Passage = 'earth' | 'nether';
const white: Rgb = [1.86,2.14,2.45], blue: Rgb = [.082,.81,1.93], amber: Rgb = [1.47,.54,.126];
const up = new T.Vector3(0,1,0);
const bearing = .84;

export function passagePoint(realm: Passage, sec: number): V3 {
  if (realm === 'nether') return [0,netherHeight(sec),0];
  if (sec >= forestHit) return [0,forestHeight(sec),0];
  return leadAt(islandArrowHeight(alignGround(sec)),bearing);
}

// 在断面至岩顶之间留下几层平移视差。实景最后一帧的低空雾色接下界首帧的 #76372a。
const dust = (() => {
  const rnd = mulberry32(317408);
  return Array.from({length:360}, () => {
    const a = rnd()*Math.PI*2, r = 6+68*rnd()**1.4;
    return {x:r*Math.cos(a),z:r*Math.sin(a),y:-182-639*rnd(),heat:rnd(),speed:8+24*rnd()};
  });
})();
function Corridor({sec,eye}:{sec:number;eye:V3}) {
  const glow:GlowItem[] = [];
  const haze = smoothstep(3.86,4.59,sec);
  for (const bit of dust) {
    const y = bit.y - bit.speed*(sec-3.78);
    const d = eye[1]-y;
    if (d<4 || d>190) continue;
    const visible = smoothstep(4,18,d)*(1-smoothstep(91,190,d))*(1-smoothstep(4.35,4.6,sec));
    const color = bit.heat>.78 ? amber : blue;
    glow.push({a:[bit.x,y,bit.z],b:[bit.x,y+(1.2+3.9*bit.heat)*visible,bit.z],color,
      w:.018+.032*bit.heat,alpha:visible*(.24+.57*bit.heat)});
  }
  return <>
    {haze>0&&<mesh position={eye} renderOrder={-88} frustumCulled={false}>
      <sphereGeometry args={[1400,24,16]}/>
      <meshBasicMaterial side={T.BackSide} color="#76372a" transparent depthWrite={false} fog={false} opacity={haze}/>
    </mesh>}
    <GlowQuads items={glow} nearFade={[1,3]}/>
  </>;
}

export function ThroughLead({realm,sec}:{realm:Passage;sec:number}) {
  if (realm==='nether' && sec>lavaHit+.38) return null;
  const clock = realm==='earth'?sec:sec+stageDelta;
  const {eye} = shots(realm, sec);
  const tip = new T.Vector3(...passagePoint(realm,sec));
  const direction = new T.Vector3(...passagePoint(realm,sec-.0001)).sub(tip).normalize();
  const aim = new T.Quaternion().setFromUnitVectors(up,direction);
  const distance = tip.distanceTo(new T.Vector3(...eye));
  const far = smoothstep(25,160,distance);
  const width = Math.hypot(.126,distance*.00216);
  const fade = realm==='earth'?1:1-smoothstep(lavaHit+.089,lavaHit+.376,sec);
  const length = crownLength * fade;
  const age = clock-forestHit;
  const burn = smoothstep(-.09,.4,age)*(1-smoothstep(2.68,3.38,age));
  const span = .236 + burn*1.36 + .118*smoothstep(3.67,4.2,age);
  const items:GlowItem[] = [];
  const trail = (q: number) => passagePoint(realm,sec-q*span-.012*(1-far));
  let a: V3 = tip.clone().addScaledVector(direction,length*.86*(1-far)).toArray();
  for (let j=1;j<=36;j++) {
    const q=(j/36)**1.46;
    const b=trail(q);
    const weight=fade*(1-q*q)*(1-.43*q);
    const size=width*(1-.53*q);
    items.push({a,b,color:blue,w:size*4.8,alpha:.42*weight},
      {a,b,color:blue,w:size*1.18,alpha:2.2*weight,hot:.34},
      {a,b,color:white,w:size*.43,alpha:3.21*weight,hot:.87});
    a=b;
  }
  longWake(items,{eye,height:tip.y,ground:realm==='earth'?0:planeShift,bearing,
    start:trail(.52)[1],full:trail(.87)[1],width,fade});
  // 双股光丝以同一自转相位标识主光。半径随离开前锋的距离逐渐放开。
  for(const side of [-1,1]){
    const point=(q:number):V3=>{
      const p=trail(.66*q);
      const angle=clock*7.48-6.29*q;
      const r=side*width*(1.1+2.81*q);
      return [p[0]+Math.cos(angle)*r,p[1],p[2]+Math.sin(angle)*r];
    };
    for(let i=0;i<22;i++){
      const q=i/22;
      items.push({a:point(q),b:point((i+1)/22),w:.19*width,
        color:side>0?amber:blue,alpha:fade*(1-q)**1.5*(1.1+burn),hot:.3});
    }
  }
  items.push({a:tip.toArray(),w:width*2.47,color:white,alpha:fade*(1.95+1.06*far),hot:.94},
    {a:tip.toArray(),w:width*8.4,color:blue,alpha:.46*fade});
  return <>
    {realm==='earth'&&sec>3.65&&<Corridor sec={sec} eye={eye}/>}
    <group position={tip} quaternion={aim}>
      <CrownArrow main spin={clock*7.48} length={length} sec={clock}/>
    </group>
    <GlowQuads items={items} nearFade={[.4,1.52]}/>
  </>;
}
