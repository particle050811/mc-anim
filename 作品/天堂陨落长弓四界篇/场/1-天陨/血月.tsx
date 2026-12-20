// 三维坐标沿用星幕。月心在原点，面向 +Z，半边长为 0.82。秒数以「击穿血月」段头为零。
// 入轨后看到实心方月。贯穿带先沿箭轴喷出，周围的岩层和附生组织随后一起开裂。
import * as T from 'three';
import { lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { threeToScene, type V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Arrow, ARROW, heavenLength } from './星冠箭.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { InvertFlash } from '@库/特效/反色帧.tsx';
import { moonInk } from './月爆反色.ts';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { CelestialField } from './天空星图.tsx';
import { Stage, Lens, space } from './星幕.tsx';
import { Eclipse, StarCut } from './全食.tsx';
import { Ascent, launchShare } from './穿云.tsx';
import { escapeAge, flight, launchScale, orbitAt } from './轨道.ts';
import { moonSide, satellite, satelliteTilt,
  spaceCut as cut, rupture, contact, viewTilt, target,
  shockTurn, coreAxis } from './天体.ts';
import { lunarAttitude, novaLens as strikeLens } from './月爆机位.ts';
import { ascentClock, jumpSec } from './高空时标.ts';
import { LunarTrail } from './近月光迹.tsx';
import { Devourer } from './吞日者/母星.tsx';
import { StarShower } from './散星.tsx';
import { Supernova, impactGlows } from './星爆.tsx';

const tau = Math.PI * 2;
const { sin, cos, exp } = Math;
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const pearl: Rgb = [1, .94, .74];
const ice: Rgb = [.20, .91, 1];
const blue: Rgb = [.055, .29, 1];
const gold: Rgb = [1, .37, .055];

const moonPlane=/* glsl */ `
varying vec3 pt,n;
void main(){
  pt=position*2.;
  n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const moonRock=space+/* glsl */ `
varying vec3 pt,n;
void main(){
  vec3 p=floor(pt*16.+.5)/16.;
  float f=field((p.xy+p.z*vec2(.37,-.5))*5.6+3.7);
  float stone=.357+.077*floor(f*5.)-.169*step(f,.32);
  float sun=.12+.86*max(n.y,0.)+.87*max(-n.x,0.)+.58*max(0.,n.z);
  gl_FragColor=vec4(vec3(.69,.79,.91)*stone*sun,1.);
}`;

export function LivingMoon({sec,crimson=0}:{sec:number;crimson?:number}) {
  const age=sec-rupture;
  const attitude=lunarAttitude(sec);
  const turn=attitude.clone().multiply(viewTilt.clone().invert());
  return <group>
    <mesh position={satellite} rotation={satelliteTilt}>
      <boxGeometry args={[moonSide,moonSide,moonSide]}/>
      <shaderMaterial vertexShader={moonPlane} fragmentShader={moonRock}/>
    </mesh>
    <group quaternion={turn}><Eclipse sec={sec} age={age}/></group>
    <Devourer sec={sec} attitude={attitude} crimson={crimson}/>
  </group>;
}


// 主箭和尾迹共用一个局部系，箭尖在原点。光片按视深估宽，需要手动乘模型缩放。
// 穿云沿用离弦时的尖端、长度和滚转补偿。切入月心坐标后，实体投影不到一像素，由同一尖端的光片接续。
function Comet({sec,tip,dir,scale,wakeLimit=4}:{sec:number;tip:T.Vector3;dir:T.Vector3;scale:number;wakeLimit?:number}) {
  if(sec>=cut)return <LunarTrail sec={sec}/>;
  const roll = new T.Quaternion().setFromUnitVectors(vec(1,0,0),dir);
  const g: GlowItem[] = [];
  const wake=Math.min(wakeLimit,3.5);
  const age=sec-contact;
  const entry=launchShare(sec);
  const travel=(1-entry)*(1-smoothstep(0,.34,age));
  const line=(a:V3,b:V3,w:number,color:Rgb,alpha:number,hot=0)=>{
    g.push({a,b,w:scale*w,color,alpha:alpha*travel,hot});
  };
  line([-.19,0,0],[-.77,0,0],.13,blue,.27);
  line([-.005,0,0],[-.62,0,0],.042,ice,1.12,.67);
  const tail:V3=[-wake,0,0];
  line([-.65,0,0],tail,.14,blue,.48);
  line([-.67,0,0],tail,.054,ice,1.17,.36);
  line([-.88,0,0],tail,.015,pearl,3.16,.84);
  // 只延伸离地后主光芯的细尾。沿实际飞过的长度回采，分段避开近裁面，穿云的宽光仍由原镜头接手。
  const ageSinceLaunch=sec+escapeAge;
  const reach=(flight(ageSinceLaunch)-flight(Math.max(0,ageSinceLaunch-1.12)))/scale;
  for(let back=Math.max(wake,.02);back<reach;){
    const next=Math.min(reach,back*1.13);
    const u=(back-wake)/Math.max(.001,reach-wake);
    const fade=(1-smoothstep(.13,1,u))*(1-.75*smoothstep(.56,.75,sec));
    line([-back,0,0],[-next,0,0],.037-.024*u,ice,.68*fade,.19);
    line([-back,0,0],[-next,0,0],.011-.006*u,pearl,1.67*fade,.65);
    back=next;
  }
  g.push({a:[0,0,0],w:.145*scale,color:ice,alpha:.76*travel},
    {a:[0,0,0],w:.047*scale,color:pearl,alpha:4.6*travel,bias:.025*scale});
  for (let arm=0;arm<3;arm++) {
    const helix=(t:number):V3=>{
      const a=sec*9+arm*tau/3+10*t, r=.039+.24*t;
      return [-t*wake,r*cos(a),r*sin(a)];
    };
    for (let j=0;j<44;j++) {
      const t=j/44;
      line(helix(t),helix(t+1/44),.007,arm===1?pearl:ice,(1-t)*.83);
    }
  }
  const rand=mulberry32(517);
  for (let i=0;i<210;i++) {
    const t=mod(rand()+sec*(1.7+rand()*.75),1);
    const a=rand()*tau, r=.034+rand()*(.09+t*.39);
    const y=cos(a)*r,z=sin(a)*r,x=-wake*t;
    line([x,y,z],[x-.031-.22*rand()**3,y*1.07,z*1.07],.002+rand()**3*.008,
      i%7?ice:pearl,1.78*sin(Math.PI*t)**.7);
  }
  // 近镜的轴向光芯保持离弦时的世界宽度。光片半径按世界单位算，只有端点跟着局部缩放换算。
  if(entry>0){
    const mint:Rgb=[.14,1.12,1.68],white:Rgb=[1.52,1.62,1.81];
    const head:V3=[0,0,0],tail:V3=[-launchScale*heavenLength/scale,0,0];
    g.push({a:head,w:.14,color:mint,alpha:.49*entry},{a:head,w:.039,color:white,alpha:1.8*entry},
      {a:tail,b:head,w:.026,color:mint,alpha:.95*entry},{a:tail,b:head,w:.008,color:white,alpha:1.47*entry});
  }
  return <group position={tip} quaternion={roll}>
    {/* 实体保持离弦长度，发光区随离地气流扩展。 */}
    {age<.08 && <group scale={launchScale}>
      <Arrow p={[-ARROW.tipAhead,0,0]} dir={[1,0,0]} spin={146*sec}/>
    </group>}
    <group scale={scale}><GlowQuads items={g} nearFade={[lerp(.24,.26,entry),lerp(.67,.82,entry)]}/></group>
  </group>;
}

const orbitSky=/* glsl */ `
void main(){
  vec3 d=normalize(direction);
  vec2 p=d.xy/(1.55+d.z)*1.7+d.zy*.43;
  vec3 c=cosmos(d)*.027+vec3(.52,.65,.85)*(.43*stars(p*150.,.057)+.88*stars(p*51.,.042));
  float v=dust(d.xy*3.7+d.zy*1.27+2.9);
  c+=vec3(.019,.004,.006)*smoothstep(.38,.86,v)*exp(-abs(d.y-.39*d.x-.05)*4.);
  c+=vec3(.001,.002,.004)*exp(-abs(d.y+.27)*5.);
  float mist=1.-smoothstep(.835,.968,time);
  vec3 thinAir=vec3(.012,.002,.017)+vec3(.091,.004,.017)*exp(-abs(d.y+.5)*5.);
  thinAir+=vec3(.026,.002,.011)*pow(max(0.,-d.z),26.);
  gl_FragColor=vec4(mix(c,thinAir,mist*.92),1.);
}`;

function Strike({sec,ink}:{sec:number;ink:ReturnType<typeof moonInk>}) {
  const t=sec-rupture;
  const lens=strikeLens(sec);
  const {tip,dir,scale}=orbitAt(sec+escapeAge);
  const glows=impactGlows(t);
  return <>
    <Lens {...lens}/>
    {sec<contact && <Transit sec={sec} eye={lens.eye}/>}
    {/* 银河尘带在侧拍时正好穿过出口，反色时压低远景亮度，让喷流轮廓保持清楚。 */}
    <CelestialField sec={sec} gain={ink?.mode==='invert' ? .083 : .53}/>
    <LivingMoon sec={sec}/>
    {sec>=contact && t<1.78 && <Supernova age={t} turn={shockTurn} center={target.clone().lerp(coreAxis,smoothstep(.0,.145,t)).toArray()}/>}
    {sec<contact+1.13 && <Comet sec={sec} tip={tip} dir={dir} scale={scale}/>}
    <GlowQuads items={glows} nearFade={[.28,.68]}/>
    {t>0&&<StarShower sec={sec}/>}
    <ShockDistortion drawsScene={false} sec={sec} shocks={[
      {at:threeToScene(target),sec:contact,radius:.71,strength:.86,ringSec:.25,rim:.18,blur:.021},
      {at:threeToScene(target),sec:rupture,radius:3.16,strength:.68,ringSec:.28,sphereFrac:.032,ringFrac:.023,
        rim:.032,rimColor:pearl,blur:.019,blurSec:.073},
      {at:[0,0,0],sec:rupture+.175,radius:4.56,strength:.47,ringSec:.36,sphereFrac:.035,ringFrac:.025,
        rim:.026,rimColor:gold,blur:.009},
    ]}/>
    <InvertFlash state={ink} />
  </>;
}

export function EclipseSequence({sec:filmSec}:{sec:number}) {
  const sec=ascentClock(filmSec);
  const jump=filmSec-jumpSec;
  const t=sec-rupture;
  // 反色时只把光芯和喷流的轮廓带进黑白画面，宽泛光会把它们和后面的星云连成整块。
  const ink=moonInk(t);
  const bloom=ink ? (ink.mode==='invert' ? .153 : .294) :
    .36+(t>=0?.098*exp(-t*12)-.175*smoothstep(.01,.129,t)*(1-smoothstep(.47,.83,t)):0);
  const pulse=(t:number,w:number)=>Math.exp(-(t*t)/(w*w));
  const thrust=-.019*pulse(sec-.42,.27)-.024*pulse(sec-contact+.26,.21)-.009*pulse(sec-rupture-.089,.078)
    -.005*pulse(sec-rupture-.49,.09)-.046*pulse(sec-5.94,.18);
  const entry=launchShare(sec);
  return <Stage optics={{shutter:thrust*(1-entry),falloff:lerp(.47,.51,entry),centre:[.49,.48]}}
    strength={lerp(bloom*(.41+.59*smoothstep(.84,1.25,sec)),.31,entry)}
    exposure={lerp(.81+.19*smoothstep(.84,1.27,sec),1,entry)}>
    <StarCut delta={jump}/>
    {sec>=cut && <>
    <hemisphereLight args={['#ddf6ff','#fea684',1.63]}/>
    <directionalLight color="#c4f7ff" position={[-2,3,1]} intensity={2.35}/>
    </>}
    {sec<cut?<Ascent sec={sec} moons={<LivingMoon sec={sec}/>} sky={orbitSky} comet={props=><Comet {...props} sec={sec}/>}/>:<Strike sec={sec} ink={ink}/>}
  </Stage>;
}

// 星尘保持在世界中。只在越出取景范围时重新分配，拖线长度取决于这帧相机实际掠过的距离。
const orbitEyeZ=strikeLens(cut).eye[2];
function Transit({sec,eye}:{sec:number;eye:V3}) {
  const rand=mulberry32(6317);
  const g:GlowItem[]=[];
  const k=smoothstep(cut,cut+.31,sec)*(1-smoothstep(contact-.69,contact-.19,sec));
  const travel=orbitEyeZ-eye[2];
  const shutter=Math.max(0,strikeLens(Math.max(cut,sec-.013)).eye[2]-eye[2]);
  for(let i=0;i<278;i++){
    const a=rand()*tau;
    const z=.36+mod(rand()*6.7-travel,6.7);
    const radius=.24+rand()*2.31;
    const length=shutter*(.66+1.46*rand());
    const fade=smoothstep(.36,1.24,z)*(1-smoothstep(5.65,7.06,z));
    const power=k*fade*(.068+.38*rand()**4);
    const x=radius*cos(a),y=radius*sin(a);
    g.push({a:[x,y,eye[2]-z],b:[x,y,eye[2]-z-length],alpha:power,w:.0015+rand()**3*.005,color:i%5?ice:pearl});
  }
  return <GlowQuads items={g} nearFade={[.25,.61]}/>;
}
