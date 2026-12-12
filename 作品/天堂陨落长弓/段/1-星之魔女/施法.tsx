import * as T from 'three';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { makeCloudMaterials, VanillaBlockCloud, type RGB } from '@engine/light/云/原版方块云.tsx';
import { locations } from '../../场/1-天陨/地形.ts';
import { anchor, castPack, castView } from './地形视图.ts';
import { castProps, flight, moonDir, stageYaw } from './机位.ts';
import { Stage, Sky } from '../../场/1-天陨/星幕.tsx';
import { WineFox, witchAt } from '../../场/1-天陨/酒狐.tsx';
import { LivingMoon } from '../../场/1-天陨/血月.tsx';
import { releaseSec } from '../../场/1-天陨/时间线.ts';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { Arrow, ARROW } from '@库/物品/箭.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';

const openingBow = new T.Vector3(...castProps.openingBow);
const moonRay = new T.Vector3(...moonDir);
const twilight = `
uniform float turn;
void main(){
  vec3 d=normalize(direction);
  d.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*d.xz;
  vec3 c=cosmos(vec3((d.z-d.x)*.7071,d.y,(-d.x-d.z)*.7071))*.41;
  float v=dust(d.xz*vec2(5.,2.)+d.yy*vec2(.84,4.2)+.022*time);
  float rim=exp(-abs(d.y+.05)*3.8);
  c+=mix(vec3(.015,.003,.03),vec3(.43,.037,.027),v)*rim*smoothstep(.24,.76,v);
  c+=vec3(.23,.012,.017)*pow(max(0.,dot(d,normalize(vec3(-.15,.60,-.78)))),18.);
  c=mix(c,vec3(.143,.038,.088),.71*exp(-abs(d.y)*5.1));
  gl_FragColor=vec4(mix(vec3(.00091,.00030,.00304),c,smoothstep(8.04,8.84,time)),1.);
}`;

const shotOrigin = witchAt(releaseSec,castProps).hand;
const horizontal = moonRay.clone().cross(new T.Vector3(0,1,0)).normalize();
const vertical = horizontal.clone().cross(moonRay);
const moonPos = shotOrigin.clone().addScaledVector(moonRay, 1520);
const moonRotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(horizontal, vertical, moonRay.clone().negate()));
const mint: Rgb = [.14,1.12,1.68], violet: Rgb = [.36,.12,1.44], pearl: Rgb = [1.52,1.62,1.81];
const amber: Rgb = [1.12,.44,.086];
const tau = Math.PI*2;
const random = mulberry32(54916);
const sparks = Array.from({length:440}, () => ({
  angle: tau*random(), seed: random(), speed: .51+random()*.92, width: .003+random()**3*.016,
}));

function Spell({time, state}:{time:number; state:ReturnType<typeof witchAt>}) {
  const {jewel,hand,power,up,normal,nock,forward} = state;
  const sec = time-8, age = time-releaseSec, launched = age>=0;
  const items: GlowItem[] = [];
  const glow = (a:T.Vector3,w:number,color:Rgb,alpha:number,b?:T.Vector3) => {
    if (alpha>.001) items.push({a:a.toArray(), b:b?.toArray(), w, color, alpha});
  };
  const opening = 1-smoothstep(.12,.68,sec);
  const glowPos = openingBow.clone().add(new T.Vector3(.0047,-state.artScale/32,0));
  glow(glowPos,.279,[.43,.77,1],.11*opening);
  // 两端的星屑各自追溯同一段旋转和位移，镜头横摇时留光不会贴在屏幕上。
  const sweepPower = smoothstep(.14,.39,sec)*(1-smoothstep(.88,1.33,sec));
  for (const side of [-1,1]) {
    const points = state.wake.map(({center,bowRotation}) => new T.Vector3(.344*side,.344*side,.018)
      .multiplyScalar(state.artScale).applyQuaternion(bowRotation).add(center));
    for (let i=1;i<points.length;i++) {
      const fade = (1-i/points.length)**1.6*sweepPower;
      const hue = side>0 ? mint : violet;
      glow(points[i-1],.019,hue,.88*fade,points[i]);
      glow(points[i-1],.056,hue,.21*fade,points[i]);
      if (i===1) glow(points[0],.08,pearl,1.31*sweepPower);
      for (let j=0;j<4;j++) {
        const p = sparks[i*4+j];
        const spark = points[i].clone().addScaledVector(up,.016*i*Math.sin(p.angle))
          .addScaledVector(forward,.012*i*Math.cos(p.angle));
        glow(spark,p.width,j===2 ? amber:hue,1.65*fade);
      }
    }
  }
  const orbit = (o:T.Vector3,r:number,t:number) => o.clone().addScaledVector(normal,Math.cos(t)*r).addScaledVector(up,Math.sin(t)*r);
  const charge = smoothstep(2.11,3.39,sec)*(1-smoothstep(0,.17,age));
  const ignite = smoothstep(1.73,2.12,sec)*(1-smoothstep(2.12,2.87,sec));
  const arrow = smoothstep(3.37,4.36,sec);
  const flash = smoothstep(-.016,.011,age)*(1-smoothstep(.024,.186,age));
  const tip = launched ? shotOrigin.clone().addScaledVector(moonRay,.48+flight(age)) : hand.clone().addScaledVector(forward,.48);
  const axis = launched ? moonRay : forward;
  const gate = hand.clone().addScaledVector(forward,.47);
  const core = launched ? tip.clone().addScaledVector(moonRay,-.90) : nock;
  const scale = tip.distanceTo(core)/(ARROW.tailBehind+ARROW.tipAhead);
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0), axis);
  glow(jewel,.74,violet,.067+.13*ignite);
  glow(jewel,.24,mint,.15*ignite);
  // 水晶蓄光后从帽沿上方输送星屑。近处颗粒走得快，远处的先亮后消失。
  if (charge>0 || ignite>0) {
    const arc = new T.CubicBezierCurve3(jewel, jewel.clone().add(new T.Vector3(.44,.91,-.27)),
      gate.clone().add(new T.Vector3(-.31,1.07,-.15)), gate);
    for (let i=0;i<168;i++) {
      const p = sparks[i], t = mod(sec*p.speed*.66+p.seed,1);
      const r = (.061+.12*p.seed)*Math.sin(Math.PI*t);
      const a = p.angle+t*6.28+sec*1.8;
      const pos = orbit(arc.getPoint(t),r,a);
      glow(pos,p.width,i%5 ? mint:amber,charge*Math.sin(Math.PI*t)*.96,orbit(arc.getPoint(Math.min(1,t+.015)),r,a+.07));
    }
    for (let i=0;i<3;i++) {
      const radius = (.29+i*.126)*(1-.28*power);
      const depth = gate.clone().addScaledVector(forward,i*.187);
      const direction = i%2 ? -1 : 1;
      const start = direction*(sec*(.86+i*.15)+power*2.9);
      const intensity = charge*smoothstep(2.86+i*.60,3.46+i*.60,sec);
      for (let j=0;j<96;j++) {
        const t = start+tau*j/96, c = i===1 ? violet : mint;
        const corner = orbit(depth,radius,t);
        if (j%12<9) glow(corner,.006+i*.001,c,intensity*.73,orbit(depth,radius,t+tau/96));
        if (j%12===0) {
          glow(corner,.012,pearl,intensity*1.23,orbit(depth,radius+.036,t));
          glow(corner,.042,c,intensity*.31);
          if (i===1) glow(corner,.005,c,intensity*.62,orbit(depth,radius,t+tau*3/8));
        }
      }
    }
    for (let i=168;i<sparks.length;i++) {
      const p=sparks[i], t=mod(sec*p.speed*.74+p.seed,1);
      const a=p.angle+3*t, r=(1-t)*1.13;
      const center = gate.clone().addScaledVector(forward,(p.speed-.63)*(1-t)*2.7);
      glow(orbit(center,r,a),p.width*.68,i%3 ? violet:mint,power*.77*Math.sin(Math.PI*t),orbit(center,r+.034,a-.056));
    }
  }
  glow(tip,.14,mint,arrow*(.49+power*.64+flash));
  glow(tip,.039,pearl,arrow*(1.8+flash));
  glow(core,.026,mint,arrow*.95,tip);
  glow(core,.008,pearl,arrow*1.47,tip);
  if (launched) {
    glow(shotOrigin,.67,mint,flash*.58);
    glow(shotOrigin,.24,pearl,flash*2.12);
    const travel = flight(age);
    for (let i=0;i<3;i++) {
      const r = .16+age*(4.62+i*1.76);
      const c = shotOrigin.clone().addScaledVector(moonRay,.4+i*.64);
      for (let j=0;j<96;j++) {
        const a = tau*j/96;
        glow(orbit(c,r,a),.017,i%2 ? violet:mint,1.22*(1-smoothstep(.062,.23,age)),orbit(c,r,a+tau/96));
      }
    }
    for (const [i,p] of sparks.entries()) {
      const life=age-p.seed*.066;
      if (life<0) continue;
      const r=life*(1.1+6.85*p.seed);
      const c=shotOrigin.clone().addScaledVector(moonRay,.13+life*(p.speed-.65)*11);
      glow(orbit(c,r,p.angle),p.width,i%6===0 ? amber : i%2 ? mint : violet,1.58*(1-smoothstep(.12,.45,life)),
        orbit(c.clone().addScaledVector(moonRay,-.08),r*.82,p.angle));
    }
    for (let i=0;i<112;i++) {
      const p=sparks[i], back=mod(p.seed+age*5.4,1);
      const start=orbit(tip, .52+3.5*p.seed,p.angle).addScaledVector(moonRay,4.3-10*back);
      glow(start,p.width*.61,i%4 ? mint:pearl,.53*Math.sin(Math.PI*back)*smoothstep(.04,.10,age),
        start.clone().addScaledVector(moonRay,-.17-.74*p.speed));
    }
    // 近裁面前整段长线会消失，把彩色尾流分段留在追拍镜头内。
    for (let i=0;i<32;i++) {
      const t = i/32, back = Math.min(31,travel+.48)/32;
      const a = tip.clone().addScaledVector(moonRay,-back*i);
      const b = a.clone().addScaledVector(moonRay,-back);
      for (let j=0;j<3;j++) {
        const angle = t*11+age*23+j*tau/3;
        glow(orbit(a,1.17*t,angle),.046,(j===0 ? mint : violet),.97*(1-t),orbit(b,1.17*(t+1/32),angle+11/32));
      }
      glow(a,.088,mint,.88*(1-t),b);
      glow(a,.026,pearl,2.05*(1-t),b);
    }
  }
  return <>
    {arrow>.12 && <group position={tip} quaternion={rotation} scale={scale*smoothstep(.12,.61,arrow)}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={launched ? age*246:0}/>
    </group>}
    <GlowQuads items={items} nearFade={[.26,.82]}/>
    <pointLight position={tip.clone().addScaledVector(axis,.29).addScaledVector(normal,.14)}
      color="#70eeff" distance={2.37} intensity={.021*charge+.134*power+flash*.78}/>
  </>;
}

const noCuts: LandmarkCutout[] = [];
// 仅隐去开镜穿过的三株草。北向与游戏 Z 相反，矩形只盖对应的格。
const lensGrass = [
  [anchor[0]-3.5,-anchor[2]-.5,anchor[0]-2.5,-anchor[2]+1.5],
  [anchor[0]-4.5,-anchor[2]-1.5,anchor[0]-3.5,-anchor[2]-.5],
];
const cloudColor: RGB = [.95,.86,.96];
const cloudExtent = { west:-252, east:252, south:-252, north:252 };
const solid = () => 1;

// 取原版云图天窗，保留月亮前方的空隙。最后三帧贴云底接上下一段。
function Canopy({sec}:{sec:number}) {
  const materials = useMemo(()=>makeCloudMaterials(m=>m),[]);
  useEffect(()=>()=>{ materials.depthMaterial.dispose(); materials.颜色.dispose(); },[materials]);
  materials.颜色.color.setScalar(.19*smoothstep(.09,.73,sec)+.21*smoothstep(6.85,7,sec));
  return <group rotation={[-Math.PI/2,0,0]} position={[-.38*sec,88,0]}>
    <VanillaBlockCloud offset={[144,1212]} extent={cloudExtent} remain={solid}
      drift={0} 色={cloudColor} bottomHeight={0} materials={materials}/>
  </group>;
}

function Clearing({sec,time,children}:{sec:number;time:number;children:ReactNode}) {
  const camera = useThree(s=>s.camera) as T.PerspectiveCamera;
  const size = useThree(s=>s.size);
  const data = useImportedTerrain(castPack,noCuts);
  const view = castView(sec);
  const center = view.place(camera,size.width/size.height);
  const reveal = smoothstep(.08,.74,sec);
  const fog = new T.Color('#03010a').lerp(new T.Color('#743453'),reveal);
  useBlockGlow(.73);
  useSelfLight(.075);
  useHeightFog({start:0,halfLife:1,density:0});
  if (data && data.origin.some((v,i)=>v!==locations.earth.origin[i]))
    throw new Error('主世界原点变化，请重新核对酒狐脚点');
  return <>
    <fog attach="fog" args={[fog,lerp(2.2,26,reveal**2),lerp(2.39,view.farM*.91,reveal**3)]}/>
    <Sky sec={time} fragment={twilight} params={{turn:stageYaw}}/>
    <group rotation={[0,stageYaw,0]}>
      <hemisphereLight args={['#e6efff','#9891ce',1.4*(1-reveal)]}/>
      <directionalLight position={[4,2,-1.4]} color="#fff3e5" intensity={1.68*(1-reveal)}/>
      <hemisphereLight args={['#c1caff','#976897',.95*reveal]}/>
      <directionalLight position={[3,4,-4]} intensity={1.55*reveal} color="#ffe7e3"/>
      <directionalLight position={[-3,3,-2]} intensity={1.89*reveal} color="#fa3554"/>
      <directionalLight position={[1,3,4]} intensity={1.14*reveal} color="#7d86ff"/>
    </group>
    {data && <group rotation={[-Math.PI/2,0,0]}>
      <VoxelWorld worldKey={data.key} source={data.source} center={center} far={view.farM}
        pixel={view.pixel} heightRange={view.heightRange} clearPlants={lensGrass}/>
    </group>}
    <group position={anchor}>
      <Canopy sec={sec}/>
      <group rotation={[0,stageYaw,0]}>{children}</group>
    </group>
  </>;
}

export function Cast({sec,time}:{sec:number;time:number}) {
  const state = witchAt(time,castProps);
  const flash = 1-smoothstep(0,.17,Math.abs(time-releaseSec));
  const reveal = smoothstep(.08,.74,sec);
  return <Stage strength={.45-.13*reveal+.094*state.power+.16*flash}>
    <Clearing sec={sec} time={time}>
      {sec>=4.62 && <group position={moonPos} quaternion={moonRotation} scale={43}>
        <LivingMoon sec={time-15}/>
      </group>}
      <WineFox state={state} time={time}/>
      <Spell time={time} state={state}/>
    </Clearing>
  </Stage>;
}
