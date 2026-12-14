// 入射侧的浅反喷与出射面的深锥共享光头实测路径。外壳开启之前，背面的热尘不能透出。
// 透过厚灰向里看才有炉火，亮度只给受压的薄层。每股分前中后三段测深，岩片可以从中穿过。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { viewTilt, forward, target, coreAxis, contact, rupture } from './天体.ts';
import { piercePose, plasmaAt, transit } from './贯月航迹.ts';
import { Plasma } from './炽核.tsx';
import { HotCloud, useTurbulence } from './热云.tsx';

const first=contact-rupture;
const back=piercePose(contact+transit).tip;
const right=forward.clone().cross(new T.Vector3(0,1,0)).normalize();
const up=right.clone().cross(forward);
function vent(rear:boolean, across:number,vertical:number,lag:number,speed:number,width:number,heat:number,bend:number,seed:number) {
  const mouth=rear ? back : target;
  const axis=forward.clone().multiplyScalar(rear?1:-1).addScaledVector(right,across).addScaledVector(up,vertical).normalize();
  const side=new T.Vector3(-axis.y,axis.x,0).normalize();
  const depth=axis.clone().cross(side);
  const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,side,depth));
  return {mouth,axis,side,depth,rotation,opens:first+(rear?transit:0)+lag,speed,width,heat,bend,seed,rear};
}

// 入射侧只掀起一圈浅层物质。背面先是窄束高温蒸气，随后张开成厚度与开角各异的尘幕。
const vents=[
  vent(false,-.21,.32,.031, 3.64,.85,.63,-.72,7.4),
  vent(false,.04,-.49,.069, 2.86,.77,.49,.91,22.8),
  vent(false,-.61,.13,.124, 3.12,.62,.32,-.72,37.4),
  vent(true,.017,-.012,.003, 12.6,1.31,1.22,.58,13.7),
  vent(true,.21,.19,.021, 8.48,1.62,.91,-.63,50.1),
  vent(true,-.13,-.271,.052, 9.1,1.38,.73,-.93,31.5),
  vent(true,-.327,.17,.079, 6.88,1.83,.77,.79,4.38),
  vent(true,.416,-.151,.089, 5.91,1.06,.55,.57,6.73),
];
type Vent=typeof vents[number];
function ejection(v:Vent,t:number) {
  const distance=v.speed*t;
  const width=.043+v.width*(1.33*t+.078*(1-Math.exp(-12*t)));
  const drift=.49*distance+.13*v.speed*Math.max(0,t-.24);
  const at=v.mouth.clone().addScaledVector(v.axis,drift);
  const scale=new T.Vector3(.037+.603*distance,width,.87*width);
  const light=at.clone().negate().applyQuaternion(v.rotation.clone().invert()).divide(scale);
  return {at,scale,light};
}

// 岩屑改变速度和激波照亮它必须在同一时刻。
const outward={start:.023,radius:.21,speed:7.26};
const compression=1.21;
export function waveArrival(offset:T.Vector3,axis:T.Vector3){
  const depth=offset.dot(axis);
  const radius=Math.sqrt(offset.lengthSq()+(compression**2-1)*depth**2);
  return outward.start+(radius-outward.radius)/outward.speed;
}

// 两道波各自的半径和强度还要照到碎片上，不能给受光另定一条时间曲线。
function frontAt(age: number, echo: boolean) {
  const elapsed = age - (echo ? .321 : outward.start);
  const strength = (echo ? .76 : .94) * smoothstep(0,.048,elapsed)
    * (1 - smoothstep(echo ? .27 : .19,echo ? .615 : .57,elapsed));
  // 相对快速向外的物质，内激波向内穿行，半径仍可缓慢增长。
  const radius=echo ? 1.31+.86*Math.max(0,elapsed) : outward.radius+outward.speed*Math.max(0,elapsed);
  return { elapsed, strength, radius };
}

const toShell = viewTilt.clone().invert();
const planeNormal = forward.clone().applyQuaternion(toShell);

// 环月岩屑与飞砂都在月壳局部系里算照明。两股主喷流中段是暖光源，越过岩片后只照到背面。
export function burstUniforms(age: number) {
  const knot = (v: Vent) => {
    const t = age-v.opens;
    if(t<=0 || t>=.95) return new T.Vector4(0,0,0,0);
    const {at,scale} = ejection(v,t);
    const p = at.addScaledVector(v.axis,-.27*scale.x).applyQuaternion(toShell);
    const energy = v.heat*smoothstep(0,.071,t)*(1-smoothstep(.16,.95,t));
    return new T.Vector4(p.x,p.y,p.z,energy);
  };
  const warm = frontAt(age,false), cold = frontAt(age,true);
  const centre = target.clone().lerp(coreAxis,smoothstep(.0,.145,age)).applyQuaternion(toShell);
  return {
    ventLeft: { value: knot(vents[0]) }, ventRight: { value: knot(vents[3]) },
    waveAxis: { value: planeNormal }, waveOrigin: { value: centre },
    pressure: { value: new T.Vector4(warm.radius,warm.strength,cold.radius,cold.strength) },
  };
}

export const burstLight = /* glsl */ `
uniform vec4 ventLeft, ventRight, pressure;
uniform vec3 waveAxis, waveOrigin;
float reflected(vec4 jet, vec3 p, vec3 n) {
  vec3 d = jet.xyz-p;
  float inv = 1./(.22+dot(d,d));
  float direct = max(0.,dot(n,d)*sqrt(inv));
  return jet.w*(.041+.94*direct*direct)*inv/(1.+.36*inv);
}
vec3 scatteredLight(vec3 p, vec3 n, float age) {
  if(age>=1.13) return vec3(.0);
  float bounce = reflected(ventLeft,p,n)+reflected(ventRight,p,n);
  vec3 light = vec3(.396,.074,.023)*bounce;
  vec3 offset = p-waveOrigin;
  float depth = dot(offset,waveAxis);
  vec3 span = offset-waveAxis*depth;
  float r = max(length(vec2(length(span),depth*${compression})),.001);
  float encounter = .61+.39*exp2(-1.54*abs(depth));
  float side = .13+.87*max(0.,-dot(n,offset)/r);
  vec2 shine = pressure.yw*exp2(-vec2(4.9,3.38)*abs(pressure.xz-r));
  light += (vec3(.85,.33,.058)*shine.x+vec3(.114,.23,.48)*shine.y)*encounter*side;
  // 远侧的焦黑片保留少量天光。反光取决于翻转后的法向。
  light += vec3(.014,.023,.051)*max(0.,dot(n,vec3(.63,.54,-.54)))
    * (1.-smoothstep(.51,1.13,age));
  return light;
}`;

// 冷光沿入射线陷入炭坑。主爆首瞬只亮薄薄的内缘，让碎壳本身承担第二拍的光。
export function impactGlows(age: number): GlowItem[] {
  const hit = age+rupture-contact;
  if(hit<0 || age>.37) return [];
  const at = target.clone().addScaledVector(forward,-.029+.022*smoothstep(.0,.09,hit));
  const flash = Math.exp(-hit*24);
  const core = 1-smoothstep(.058,.26,hit);
  const items: GlowItem[] = [];
  if(core>0) {
    items.push({a:at.toArray(),w:.056,alpha:2.74*flash+.32*core,color:[.28,.81,1],hot:.36},
      {a:at.toArray(),w:.157,alpha:.51*flash+.041*core,color:[.078,.33,1]});
  }
  if(age>=0) {
    const impulse = Math.exp(-age*34);
    const under = Math.exp(-(((age-.155)/.056)**2));
    const source = target.clone().lerp(coreAxis,smoothstep(.0,.145,age)).addScaledVector(forward,-.035).toArray();
    items.push({a:source,w:.066+.07*age,alpha:3.36*impulse+.12*under,color:[1,.81,.41],hot:.68},
      {a:source,w:.224,alpha:.32*impulse+.071*under,color:[1,.32,.047]});
  }
  return items;
}

function plumeGeometry() {
  const outer = new T.SphereGeometry(1.018, 28, 18);
  const layers = new T.InstancedBufferGeometry();
  layers.setIndex(outer.index);
  layers.setAttribute('position', outer.getAttribute('position'));
  layers.setAttribute('sliceStart', new T.InstancedBufferAttribute(new Float32Array([2/3, 1/3, 0]), 1));
  layers.instanceCount = 3;
  return layers;
}

const plumeVertex = /* glsl */ `
attribute float sliceStart;
varying float start;
varying vec3 origin, line;
varying vec4 projectionZW;
void main() {
  start = sliceStart;
  origin = inverse(modelViewMatrix)[3].xyz;
  line = position - origin;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  projectionZW = vec4(projectionMatrix[3].zw, gl_Position.zw);
}`;

const plumePixel = /* glsl */ `
precision highp sampler3D;
uniform sampler3D vapour;
uniform vec3 source;
uniform float time, seed, bend, opacity, heat;
varying float start;
varying vec3 origin, line;
varying vec4 projectionZW;
const mat3 basis = mat3(0.,.8,.6, -.8,.36,-.48, -.6,-.48,.64);
vec4 cell(vec3 p) { return textureLod(vapour, (p+seed)/64., 0.); }

// 喷流分成一高一低两道剪切层，末端从中间掏开。扰动先参与外形，再卷起局部灰丝。
// 尖端在各自的长度上散掉，包围球只负责裁减计算范围。
float body(vec3 p, out vec3 flow, out vec4 coarse) {
  float u = .5+.5*p.x;
  float split = smoothstep(.07,.78,u);
  vec4 wind = cell(basis*(p*vec3(2.42,1.53,2.06))+vec3(-.38*time,2.4,.53));
  vec2 lane = p.yz - vec2(bend*(.33*u-.13),.17*(wind.a-.5));
  lane += (.19+.37*split)*(wind.gb-.5);
  lane.x *= sign(bend);
  float fork = (.23+.36*abs(bend))*split;
  float top = length((lane-vec2(.73*fork,.12*split))*vec2(1.08,.88));
  float bottom = length((lane+vec2(.61*fork,.23*split))*vec2(1.12,1.02));
  float jet = max(.248+.17*split-top-.97*max(0.,p.x-.31),
                  .203+.116*split-bottom-1.21*max(0.,p.x-.03-.28*wind.b));
  float gap = abs(lane.x-.087*split+.11*(wind.g-.5));
  jet -= .24*smoothstep(.32,.68,u)*(1.-smoothstep(.034,.156,gap));
  // 受阻界面的凸起伸成指状，宽头两侧回卷；热脊之间保留低密度的通道。
  float growth=smoothstep(.045,.59,time);
  vec2 stem=lane-vec2(.28*fork,.13*split);
  float neck=length(stem);
  float capX=p.x-(.38+.19*growth+.077*(wind.b-.5));
  float brim=length(vec2(capX*1.83,neck))-.35*growth;
  float bulb=.086-brim-.86*max(.0,-capX-.034);
  float stemHeat=.132-neck-.91*max(0.,p.x-.43);
  jet=max(jet*.85,max(bulb,stemHeat)*growth-.14*(1.-growth));
  jet -= 1.2*max(0.,-.48-p.x);

  vec3 q = vec3(p.x-.21*time*(1.-dot(lane,lane)),lane);
  vec2 swirl = q.xy-vec2(.13+.19*wind.r,.14*bend+.22*q.z);
  // 相邻两处回卷速度不同，后侧的薄灰受剪切后从热脊滑开。
  float turn = (.17+1.25*time)*max(0.,1.-4.45*dot(swirl,swirl));
  q.xy += (vec2(-swirl.y,swirl.x)-.46*turn*swirl)*turn;
  vec2 wake = q.xz-vec2(-.33+.17*wind.g,.16*bend-.21*q.y);
  float eddy = (.14+.77*time)*max(0.,1.-6.18*dot(wake,wake));
  q.xz += vec2(wake.y,-wake.x)*eddy;
  float capRoll=1.9*growth*exp(-24.*(capX*capX+(neck-.269)*(neck-.269)));
  q.yz+=capRoll*stem*(.48*capX-.091);
  q.x-=capRoll*neck*.45;
  q.yz += .18*(wind.br-.5);
  flow = q*vec3(3.97,4.31,4.31);
  coarse = cell(basis*flow);
  return jet+.55*(coarse.r-.5)+.29*(wind.r-.5);
}

// 朝爆心的同一密度场再采两次，炭灰背面只接少量冷光。
float transmission(vec3 p) {
  vec3 toward = normalize(source-p);
  vec3 flow;
  vec4 coarse;
  float nearAsh = body(p+.134*toward,flow,coarse);
  float farAsh = body(p+.376*toward,flow,coarse);
  return exp(-1.86*smoothstep(-.10,.31,nearAsh)-1.21*smoothstep(-.11,.32,farAsh));
}

void main() {
  vec3 ray = normalize(line);
  float closest = -dot(origin,ray);
  vec3 offset = origin+ray*closest;
  float h = 1.-dot(offset,offset);
  if(h<=0.) discard;
  float radius = sqrt(h);
  float first = max(0.,closest-radius), last = closest+radius;
  if(last<=first) discard;
  float stride = (last-first)/24.;
  // 抖动固定在像素，避免每帧重抽。让薄的烟丝在相邻步之间连续过渡。
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float depth = mix(first,last,start) + (.395+.21*jitter)*stride;
  vec3 light = vec3(0.);
  float alpha = 0., moment = 0.;
  for(int i=0;i<8;i++) {
    float distanceToEye = depth+float(i)*stride;
    vec3 p = origin+distanceToEye*ray;
    vec3 flow;
    vec4 coarse;
    float shape = body(p,flow,coarse);
    if(shape<-.36) continue;
    vec3 eddy = (flow+1.4*(coarse.gba-.5))*2.96;
    vec4 folds = cell(eddy+vec3(-1.25*time,.64*time*bend,.46*time));
    vec4 grit = cell(basis*eddy*2.47+2.16*(folds.rgb-.5)+vec3(-time,.0,.33*time));
    float filament = cell((flow+.53*(folds.bgr-.5))*vec3(2.03,10.7,9.14)).g;
    float fuel = shape+.41*(folds.r-.5)+.214*(grit.g-.5)+.17*(filament-.5)-.017-.077*time;
    float density = smoothstep(-.085,.192,fuel)*(1.-smoothstep(.37,.98,dot(p,p)));
    if(density<.002) continue;

    float direct = transmission(p);
    float lip = exp(-11.5*abs(fuel-.069));
    float compression = smoothstep(.41,.85,folds.g+.29*(grit.r-.5));
    // 压缩线上才有短亮斑。前方炭尘接冷边，但不把阴影中的整片烟抬成同一个橙色。
    float fire = heat*max(.0,.46-.182*p.x+.31*(coarse.b-.5)+.35*(folds.b-.5)
      +.46*direct+.32*compression+.196*lip+.24*(filament-.5)-.27*density);
    float rim = smoothstep(.49,.87,grit.b)*lip*direct;
    vec3 ash = vec3(.013,.009,.014)+vec3(.053,.048,.072)*(.15+direct)*(.52+grit.r);
    ash+=vec3(.23,.05,.019)*direct*lip*smoothstep(.70,.98,time)*(.35+.65*compression);
    vec3 colour = mix(ash,vec3(.49,.041,.01),smoothstep(.15,.63,fire));
    colour = mix(colour,vec3(2.12,.345,.047),smoothstep(.54,.97,fire));
    colour = mix(colour,vec3(3.44,1.15,.27),smoothstep(.985,1.43,fire));
    colour += vec3(.91,.35,.075)*heat*lip*compression*filament;
    colour += vec3(.38,.49,.78)*rim*(.058+.43*heat);
    float contribution = (1.-alpha)*(1.-exp(-4.9*opacity*density*stride));
    light += contribution*colour;
    moment += contribution*distanceToEye;
    alpha += contribution;
    if(alpha>.989) break;
  }
  if(alpha<.002) discard;
  vec2 zw = mix(projectionZW.xy,projectionZW.zw,moment/(alpha*length(line)));
  gl_FragDepth = .5+.5*zw.x/max(.0001,zw.y);
  gl_FragColor = vec4(light/alpha,alpha);
}`;

// 外激波是有深度的闭合薄壳，只在视线擦过受压的弧段时发亮。
// 内激波只在飞屑上给一层回照。
const waveVertex=/* glsl */`
varying vec3 localWave;
varying float tangent;
uniform float elapsed;
void main(){
  vec3 p=position;
  float d=sin(5.*p.x+2.*p.y+elapsed)*sin(5.*p.y-3.*p.z);
  vec3 moved=p*(1.+.031*d+.017*cos(7.*p.z-4.*p.x));
  vec4 eye=modelViewMatrix*vec4(moved,1.);
  tangent=abs(dot(normalize(normalMatrix*normal),normalize(-eye.xyz)));
  localWave=moved;
  gl_Position=projectionMatrix*eye;
}`;
const wavePixel=/* glsl */`
precision highp sampler3D;
uniform sampler3D vapour;
uniform float elapsed,strength;
varying vec3 localWave;
varying float tangent;
void main(){
  if(tangent>.56)discard;
  vec3 p=localWave+vec3(-.014,.043,.081)*elapsed;
  vec4 wide=textureLod(vapour,p*.102+.712,0.);
  vec4 grain=textureLod(vapour,p*.62+wide.rgb*.042,0.);
  float gap=smoothstep(.33,.76,.74*wide.g+.26*grain.b);
  float width=tangent+.067*(wide.b-.5)+.071*(grain.a-.5);
  float ridge=exp(-abs(width-.105)*18.);
  float dust=exp(-4.5*abs(width))*(.14+.82*grain.g);
  vec3 colour=mix(vec3(.48,.083,.016),vec3(2.38,1.02,.33),ridge);
  gl_FragColor=vec4(colour,strength*gap*(.17*ridge+.093*dust));
}`;

function PressureWave({age,turn,center,vapour}:{
  age:number;turn:V3;center:V3;vapour:T.Data3DTexture;
}){
  const {elapsed,strength,radius}=frontAt(age,false);
  if(strength<.002)return null;
  return <mesh position={center} rotation={turn} scale={[radius,radius,radius/compression]} renderOrder={2}>
    <sphereGeometry args={[1,96,64]}/>
    <shaderMaterial vertexShader={waveVertex} fragmentShader={wavePixel}
      transparent depthTest depthWrite={false} blending={T.AdditiveBlending}
      uniforms={{vapour:{value:vapour},elapsed:{value:elapsed},strength:{value:strength}}}/>
  </mesh>;
}

// 风中夹带的热砂初速不同，较细的砂先熄。亮痕只取最后数毫秒的行程。
const grains = vents.flatMap(v => {
  const random = mulberry32(Math.round(10491 * v.seed));
  return Array.from({length: Math.floor(169*v.heat)}, () => {
    const diverge = .08+.51*random()**1.4;
    const axis = v.axis.clone().addScaledVector(v.side,(random()-.5)*diverge*2)
      .addScaledVector(v.depth,(random()-.5)*.63).normalize();
    const mouth = v.mouth.clone().addScaledVector(v.side,(random()-.5)*.133)
      .addScaledVector(v.depth,(random()-.5)*.072);
    const size = random()**3.6;
    return { mouth, axis, source:v, begins: .17*random()**1.8, speed: 6.1+15.9*random()**1.5,
      life: .24+.38*random()+.33*size, width: .0014+.0049*size, shutter: .001+.009*random()**2,
      intensity: (.13+1.32*random()**3)*v.heat };
  });
});

function embers(age: number): GlowItem[] {
  const items: GlowItem[] = [];
  for (const g of grains) {
    const t = age - g.source.opens - g.begins;
    if (t<=0 || t>=g.life) continue;
    const point = (s: number): V3 => g.mouth.clone().addScaledVector(g.axis,g.speed*s/(1+.71*s)).toArray();
    const energy = 1-t/g.life;
    items.push({ a: point(t), b: point(Math.max(0,t-g.shutter)), w: g.width,
      alpha: .21*g.intensity*energy*smoothstep(0,.036,t), color: [1,.06+.41*energy,.042], hot: .18*energy });
  }
  return items;
}

// 受压熔体从贯穿通道的前、中、后三段释出。三截以不同轴向速度拉开，气体不能留在已经空掉的原月心。
const ejectaColors:readonly [V3,V3,V3]=[[.026,.011,.028],[1.12,.189,.024],[3.17,1.34,.32]];
const ventsAlongPath=[[-.53,.7,.35,11.8],[.14,1.85,.57,36.24],[.66,3.73,.46,55.7]];
function Mantle({age,turn}:{age:number;turn:V3}){
  if(age<=0||age>1.21)return null;
  const power=smoothstep(.006,.174,age)*(1-smoothstep(.36,1.21,age));
  return <>{ventsAlongPath.map(([offset,speed,width,seed])=>{
    const at=coreAxis.clone().addScaledVector(forward,offset+age*speed);
    const span=width*(.19+2.94*age);
    return <HotCloud at={at.toArray()} key={seed} turn={turn}
      size={[span,span*1.37,span*2.16]} seed={seed} opacity={power*.61}
      steps={19} time={.085+age*.86} mass={.91} colors={ejectaColors}/>;
  })}</>;
}

export function Supernova({age,turn,center}: {age: number; turn: V3; center: V3}) {
  const vapour = useTurbulence();
  const geometry = useMemo(plumeGeometry,[]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <>
    <PressureWave age={age} turn={turn} center={center} vapour={vapour}/>
    <Plasma view="moon" center={plasmaAt(age).toArray()} age={age}/>
    <Mantle age={age} turn={turn}/>
    <GlowQuads items={embers(age)} renderOrder={3} nearFade={[.34,1.04]}/>
    {vents.map(v => {
      const t = age-v.opens;
      // 冲击过后保留一层比火焰更慢冷却的悬尘。峰值和第一波波锋不变。
      const dustTail=.37*smoothstep(.23,.64,t)*(1-smoothstep(.71,1.41,t));
      const opacity = (v.rear?.77:.42)*smoothstep(0,.048,t)*(1-smoothstep(.18,.71,t))+dustTail*.61;
      if (opacity<.002) return null;
      const { at, scale, light } = ejection(v,t);
      const heat = v.heat*(1-smoothstep(.143,.649,t));
      return <mesh key={v.seed} position={at} scale={scale} quaternion={v.rotation}
        renderOrder={4} geometry={geometry} frustumCulled={false}>
        <shaderMaterial vertexShader={plumeVertex} fragmentShader={plumePixel}
          transparent depthWrite={false} side={T.BackSide}
          uniforms={{vapour: {value: vapour}, source: {value: light},
            time: {value: 1-Math.exp(-3.2*t)}, heat: {value: heat}, opacity: {value: opacity},
            seed: {value: v.seed}, bend: {value: v.bend}}}/>
      </mesh>;
    })}
  </>;
}
