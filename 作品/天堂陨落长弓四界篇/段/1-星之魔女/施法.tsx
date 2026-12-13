import * as T from 'three';
import { useThree, useFrame } from '@react-three/fiber';
import { type ReactNode, useRef } from 'react';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { useBlockGlow, useSelfLight } from '@engine/light/光照配比.ts';
import { useHeightFog } from '@engine/light/高度雾.ts';
import { cloudBase, cloudDepth } from '../../场/1-天陨/起弓点.ts';
import { Clouds } from '../../场/1-天陨/体积云.tsx';
import { locations } from '../../场/1-天陨/地形.ts';
import { anchor, castPack, castView } from './地形视图.ts';
import { cameraAt, castProps, flight, launchSurge, moonDir, stageYaw } from './机位.ts';
import { Stage, Sky } from '../../场/1-天陨/星幕.tsx';
import { WineFox, witchAt, grasp } from '../../场/1-天陨/酒狐.tsx';
import { DistantMoons, launchSky as twilight, addLaunchTail, sparks, mint, violet, pearl, tau } from '../../场/1-天陨/穿云.tsx';
import { escapeAge, headOffset, range } from '../../场/1-天陨/轨道.ts';
import { LivingMoon } from '../../场/1-天陨/血月.tsx';
import { exhibitAt, Kindling } from '../../场/1-天陨/成弓.tsx';
import { ForgeSky } from '../../场/1-天陨/天空星图.tsx';
import { ItemLore } from './物品提示.tsx';
import { AbsoluteFill } from 'remotion';
import { castingTime, releaseSec, poseOrigin, receivePose, receiveSec, craftExtension, loreStart, loreEnd } from '../../场/1-天陨/时间线.ts';
import { gameToScene } from '@engine/core/坐标.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { fovToLens } from '@engine/core/机位.ts';
import { FlightBed } from '../../场/1-天陨/穿云菌床.tsx';
import { deg, mod, rad, smoothstep } from '@engine/core/数学.ts';
import { Arrow, ARROW, heavenLength } from '../../场/1-天陨/星冠箭.tsx';
import { gateItems, gateLight } from './星门.ts';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';

const moonRay = new T.Vector3(...moonDir);
const shotOrigin = witchAt(releaseSec,castProps).hand;
const horizontal = moonRay.clone().cross(new T.Vector3(0,1,0)).normalize();
const vertical = horizontal.clone().cross(moonRay);
const moonPos = shotOrigin.clone().addScaledVector(moonRay, range);
const moonRotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(horizontal, vertical, moonRay.clone().negate()));
const amber: Rgb = [1.12,.44,.086];

function Spell({time,sceneSec,state}:{time:number;sceneSec:number;state:ReturnType<typeof witchAt>}) {
  const {jewel,hand,power,up,normal,nock,forward} = state;
  const sec = time-poseOrigin, age = time-releaseSec, launched = age>=0;
  const items: GlowItem[] = [];
  const glow = (a:T.Vector3,w:number,color:Rgb,alpha:number,b?:T.Vector3) => {
    if (alpha>.001) items.push({a:a.toArray(), b:b?.toArray(), w, color, alpha});
  };
  const orbit = (o:T.Vector3,r:number,t:number) => o.clone().addScaledVector(normal,Math.cos(t)*r).addScaledVector(up,Math.sin(t)*r);
  const charge = smoothstep(receivePose,3.39,sec)*(1-smoothstep(0,.17,age));
  const ignite = smoothstep(receivePose,2.72,sec)*(1-smoothstep(2.72,3.4,sec));
  const arrow = smoothstep(3.37,4.36,sec);
  const flash = smoothstep(-.016,.011,age)*(1-smoothstep(.024,.186,age));
  // 箭光离开后仍有短促的散射光打回袖口和帽檐。只补人物身旁的光源。
  const bounce=smoothstep(-.035,.006,age)*(1-smoothstep(.018,.108,age));
  const tip = launched ? shotOrigin.clone().addScaledVector(moonRay,headOffset+flight(age)) : hand.clone().addScaledVector(forward,headOffset);
  const axis = launched ? moonRay : forward;
  const gate = hand.clone().addScaledVector(forward,.47);
  // 特效的光芯覆盖到实际弦心。离弦帧与持弓最后一帧等长，之后顺势拉出尾迹。
  const core = launched ? tip.clone().addScaledVector(moonRay,-headOffset-hand.distanceTo(nock)) : nock;
  const scale = tip.distanceTo(core)/heavenLength;
  // 交接时沿原稿保留光迹。蓄满时收细白芯和横向光翼，露出手背；飞出时回到原尺寸。
  const heldGlow=power*(1-smoothstep(-.003,.016,age));
  const length=scale*smoothstep(.12,.61,arrow);
  // 特写里箭尾斜过下颌，略收横向宽度，让出拉弦的手指和嘴角。
  const detail=smoothstep(5.85,5.92,sec)*(1-smoothstep(6.38,6.45,sec));
  const span=length*(1-.47*heldGlow)*(1-.23*detail);
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0), axis);
  const latch=Math.exp(-(((sec-receivePose-.068)/.089)**2));
  glow(hand,.224,mint,.37*latch);
  glow(hand,.062,pearl,.80*latch);
  if(latch>.002)for(let i=0;i<63;i++){
    const p=sparks[i], r=(.14+.65*p.seed)*Math.max(0,sec-receivePose);
    glow(orbit(hand,r,p.angle),p.width,i%4?mint:amber,latch,orbit(hand,1.8*r,p.angle));
  }
  glow(jewel,.59,violet,(.061+.10*ignite)*(1-.55*power));
  glow(jewel,.18,mint,.12*ignite);
  // 水晶蓄光后从帽沿上方输送星屑。近处颗粒走得快，远处的先亮后消失。
  if (charge>0 || ignite>0) {
    const arc = new T.CubicBezierCurve3(jewel, jewel.clone().add(new T.Vector3(.44,.91,-.27)),
      gate.clone().add(new T.Vector3(-.31,1.07,-.15)), gate);
    for (let i=0;i<168;i++) {
      const p = sparks[i], t = mod(sec*p.speed*.66+p.seed,1);
      const r = (.061+.12*p.seed)*Math.sin(Math.PI*t);
      const a = p.angle+t*6.28+sec*1.8;
      const pos = orbit(arc.getPoint(t),r,a);
      glow(pos,p.width,i%5 ? mint:amber,charge*Math.sin(Math.PI*t)*(.86-.31*power),orbit(arc.getPoint(Math.min(1,t+.015)),r,a+.07));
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
          if (i===1&&j%24===0) glow(corner,.005,c,intensity*.22,orbit(depth,radius,t+tau*3/8));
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
  glow(tip,.14-.037*heldGlow,mint,arrow*(.49+power*.49+flash));
  glow(tip,.039,pearl,arrow*(1.8+flash));
  glow(core,.026,mint,arrow*.95*(1-.37*heldGlow)*(1-.31*detail),tip);
  glow(core,.008,pearl,arrow*1.47*(1-.34*heldGlow)*(1-.21*detail),tip);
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
    addLaunchTail(tip,moonRay,age,travel,orbit,glow);
    // 延续人物腰边的两缕紫光，离开镜头前衰减。只在尾迹的外侧绕行，保留白色尖端。
    const surge=launchSurge(age);
    if(surge>0)for(const side of [-1,1]){
      const helix=(u:number)=>{
        const point=tip.clone().addScaledVector(moonRay,-.56-u*Math.min(travel,11));
        return orbit(point,.075+u*.88,8.4*u-26*age+side*Math.PI/2);
      };
      for(let k=0;k<42;k++){
        const t=k/42, a=helix(t), b=helix(t+1/42);
        const alpha=surge*Math.sin(t*Math.PI);
        glow(a,.028,violet,1.46*alpha,b);
        glow(a,.101,violet,.11*alpha,b);
      }
    }
  }
  return <>
    {arrow>.12 && <group position={tip} quaternion={rotation} scale={[length,span,span]}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={launched ? age*246:0}/>
    </group>}
    <GlowQuads items={gateItems(sceneSec,shotOrigin)} renderOrder={26} nearFade={[.48,1.32]}/>
    <GlowQuads items={items} nearFade={[.26,.82]}/>
    <FxLightPool lights={gateLight(sceneSec).lights} size={3}/>
    <pointLight position={tip.clone().addScaledVector(axis,.29).addScaledVector(normal,.14)}
      color="#70eeff" distance={2.37} intensity={.021*charge+.134*power+flash*.78}/>
    <pointLight color="#73dfff" position={shotOrigin.clone().addScaledVector(moonRay,.41).addScaledVector(up,.74)}
      distance={3.1} intensity={bounce*2.50}/>
    <pointLight color="#868aff" position={shotOrigin.clone().addScaledVector(normal,-.71).addScaledVector(up,-.15)}
      distance={2.1} intensity={bounce*.79}/>
  </>;
}

const noCuts: LandmarkCutout[] = [];
// 仅隐去开镜穿过的三株草。北向与游戏 Z 相反，矩形只盖对应的格。
const lensGrass = [
  [anchor[0]-3.5,-anchor[2]-.5,anchor[0]-2.5,-anchor[2]+1.5],
  [anchor[0]-4.5,-anchor[2]-1.5,anchor[0]-3.5,-anchor[2]-.5],
];
const sunlight=moonRay.clone().applyAxisAngle(new T.Vector3(0,1,0),stageYaw).toArray();

function Clearing({sec,time,sceneSec,children}:{sec:number;time:number;sceneSec:number;children:ReactNode}) {
  const {sky}=gateLight(sceneSec);
  const camera = useThree(s=>s.camera) as T.PerspectiveCamera;
  const size = useThree(s=>s.size);
  const data = useImportedTerrain(castPack,noCuts);
  const view = castView(sec);
  const center = view.place(camera,size.width/size.height);
  const fog=new T.Color('#742344');
  useBlockGlow(.73);
  useSelfLight(.075);
  useHeightFog({start:0,halfLife:1,density:0});
  if (data && data.origin.some((v,i)=>v!==locations.earth.origin[i]))
    throw new Error('主世界原点变化，请重新核对酒狐脚点');
  return <>
    <fog attach="fog" args={[fog,19,view.farM*.86]}/>
    {time>=grasp&&<Sky sec={time} fragment={twilight} params={{turn:stageYaw}}/>}
    <group rotation={[0,stageYaw,0]}>
      <hemisphereLight args={['#788cc4','#692746',.58]}/>
      <directionalLight position={[3,4,-4]} intensity={.89} color="#ffb387"/>
      <directionalLight position={[-3,3,-2]} intensity={2.64} color="#ff2838"/>
      <directionalLight position={[1,3,4]} intensity={1.18} color="#8795ff"/>
      <directionalLight position={[1,1,-2]} intensity={.58+3.1*sky} color="#66d9ff"/>
    </group>
    {time>=grasp&&data && <FlightBed variant="spore" origin={data.origin} weight={1}>
      <VoxelWorld worldKey={data.key} source={data.source} center={center} far={view.farM}
        pixel={view.pixel} heightRange={view.heightRange} clearPlants={lensGrass}/>
    </FlightBed>}
    <group position={anchor}>
      {time>=grasp&&<Clouds mode="launch" sec={sec} origin={anchor} bottom={cloudBase} thickness={cloudDepth} light={sunlight} day={sky} alpha={.92}/>}
      <group rotation={[0,stageYaw,0]}>{children}</group>
    </group>
  </>;
}

// 炉台和树林在不同的坐标系。星屑先固定在同一视锥，第一帧的视角和尺寸延续装配末帧。
function Ember({time}:{time:number}){
  const ref=useRef<T.Group>(null);
  const distance=2.25;
  useFrame(({camera})=>{
    const object=ref.current!;
    object.position.set(0,0,-distance).applyMatrix4(camera.matrixWorld);
    object.quaternion.copy(camera.quaternion);
  },-.2);
  const ratio=distance*Math.tan(rad(displayLens.fov/2))/(9*Math.tan(rad(18)));
  return <group ref={ref}><Kindling time={time} ratio={ratio}/></group>;
}

const landing=cameraAt(receivePose);
const displayLens=placeCamera(new T.PerspectiveCamera(),{
  pos:gameToScene(landing.eye),tgt:gameToScene(landing.target),
  lens:fovToLens(landing.fov,16/9),roll:deg(landing.roll),
},16/9);
const stillPose=witchAt(grasp,castProps);

export function Cast({sceneSec}:{sceneSec:number}) {
  const time=castingTime(sceneSec);
  const sec=time-poseOrigin;
  const skyTime=sceneSec-craftExtension;
  const state=sceneSec<receiveSec?exhibitAt(sceneSec,stillPose,displayLens):witchAt(time,castProps);
  const flash=1-smoothstep(0,.17,Math.abs(time-releaseSec));
  const portrait=1-smoothstep(3.21,4.59,sec);
  const breath=smoothstep(0,.06,time-releaseSec)*(1-smoothstep(.054,.29,time-releaseSec));
  return <AbsoluteFill>
    <Stage optics={{focus:2.45,iris:.0057*portrait*smoothstep(grasp,grasp+.24,time),falloff:.51,
        shutter:-.036*breath-.052*launchSurge(sceneSec-releaseSec),centre:[.57,.59]}}
      strength={.31+.14*state.power+.16*flash+.16*(1-smoothstep(5.36,5.71,skyTime))}>
      <Clearing sec={sec} time={time} sceneSec={sceneSec}>
        {sec>=4.62 && <DistantMoons center={moonPos} turn={moonRotation}>
          <LivingMoon sec={time-releaseSec-escapeAge}/>
        </DistantMoons>}
        <WineFox state={state} time={time} sceneSec={sceneSec}/>
        {time>=grasp&&<Spell time={time} sceneSec={sceneSec} state={state}/>}
      </Clearing>
      {time<grasp&&<ForgeSky sec={skyTime}/>}
      {skyTime<8.55&&<Ember time={skyTime}/>}
    </Stage>
    {sceneSec>=loreStart&&sceneSec<=loreEnd&&<ItemLore sec={sceneSec}/>}
  </AbsoluteFill>;
}
