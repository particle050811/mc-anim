// 母体局部格点取自血月壳层的主裂缝。喷口留在裂开的地方，压力波沿入射轴穿到月心。
// 透过厚灰向里看才有炉火，亮度只给受压的薄层。每股分前中后三段测深，岩片可以从中穿过。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { spacing, viewTilt, forward, target, coreAxis, contact, rupture } from './天体.ts';
import { Plasma } from './炽核.tsx';
import { useTurbulence } from './热云.tsx';

function vent(grid: V3, aim: V3, opens: number, reach: number, width: number, heat: number, bend: number, seed: number) {
  const mouth = new T.Vector3(...grid).multiplyScalar(spacing).applyQuaternion(viewTilt);
  const axis = new T.Vector3(...aim).normalize();
  const side = new T.Vector3(-axis.y, axis.x, 0).normalize();
  const depth = new T.Vector3().crossVectors(axis, side);
  const rotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis, side, depth));
  return { mouth, axis, side, depth, rotation, opens, reach, width, heat, bend, seed };
}

// 正面的左下裂口先破。右上厚壳里积住的热流从侧壁分叉，一股向前翻，一股从后面超出去。
// 上方和右下只有短的冷灰，给暗岩、日面和下一拍的分流留出空隙。
const vents = [
  vent([-14,-14,29], [-.86,-.46,.24], .043, 4.32, 1.69, .98, -.86, 7.42),
  vent([-30,-7,9],   [-.98,-.14,-.39], .105, 5.84, 1.08, .83, .91, 22.8),
  vent([-8,8,30],    [-.65,.74,.13], .066, 2.06, 1.38, .54, -.72, 37.4),
  vent([16,11,30],   [.91,.37,.16], .078, 4.71, 1.95, 1.12, .92, 13.7),
  vent([30,14,8],    [.99,.07,-.36], .121, 5.78, .92, .89, -.63, 50.1),
  vent([20,24,29],   [.51,.81,-.32], .138, 3.76, 1.27, .81, -.93, 31.5),
  vent([16,-15,30],  [.72,-.51,.54], .054, 2.68, 1.24, .58, .79, 4.38),
];
type Vent = typeof vents[number];

function ejection(v: Vent, elapsed: number) {
  const rush = 1 - Math.exp(-4.28 * elapsed);
  const length = .25 + v.reach * rush + .93 * elapsed;
  const span = .08 + v.width * (.99 * rush + .39 * elapsed);
  const slip = Math.max(0, elapsed - .062);
  const drift = slip * (1.93 + .17 * v.reach) + .39 * (1 - Math.exp(-7 * slip));
  const at = v.mouth.clone().addScaledVector(v.axis, drift + .43 * length);
  const scale = new T.Vector3(.58 * length, span, .81 * span);
  const light = at.clone().negate().applyQuaternion(v.rotation.clone().invert()).divide(scale);
  return { at, scale, light };
}

// 两道波各自的半径和强度还要照到碎片上，不能给受光另定一条时间曲线。
function frontAt(age: number, echo: boolean) {
  const elapsed = age - (echo ? .199 : .023);
  const strength = (echo ? .76 : .94) * smoothstep(0,.048,elapsed)
    * (1 - smoothstep(echo ? .29 : .17,echo ? .585 : .41,elapsed));
  const speed = echo ? 14 + 8*smoothstep(0,.4,elapsed) : 17 + 15*smoothstep(0,.41,elapsed);
  return { elapsed, strength, radius: .11 + Math.max(0,elapsed)*speed };
}

const toShell = viewTilt.clone().invert();
const planeNormal = forward.clone().applyQuaternion(toShell);
const seat = target.clone().applyQuaternion(toShell);

// 岩层和飞屑都在月壳局部系里算照明。两股主喷流中段是暖光源，越过岩片后只照到背面。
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
    pressure: { value: new T.Vector4(.935*warm.radius,warm.strength,.935*cold.radius,cold.strength) },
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
  if(age<=.0 || age>=1.13) return vec3(.0);
  float bounce = reflected(ventLeft,p,n)+reflected(ventRight,p,n);
  vec3 light = vec3(.46,.098,.023)*bounce;
  vec3 offset = p-waveOrigin;
  float depth = dot(offset,waveAxis);
  vec3 span = offset-waveAxis*depth;
  float r = max(length(span),.001);
  float encounter = exp2(-2.74*abs(depth));
  float side = .19+.81*max(0.,-dot(n,span)/r);
  vec2 shine = pressure.yw*exp2(-vec2(4.9,3.38)*abs(pressure.xz-r));
  light += (vec3(.85,.33,.058)*shine.x+vec3(.08,.35,.72)*shine.y)*encounter*side;
  // 远侧的焦黑片保留少量天光。反光取决于翻转后的法向。
  light += vec3(.014,.023,.051)*max(0.,dot(n,vec3(.63,.54,-.54)))
    * (1.-smoothstep(.51,1.13,age));
  return light;
}`;

// 炭化的碎屑从入射面向前喷出，原来的岩屑随后掠过。每块有自己的起点、翻转速度和余热。
const chips = (() => {
  const random = mulberry32(73103);
  return Array.from({length: 94}, () => {
    const angle = random()*Math.PI*2;
    const radius = .016+.076*random();
    const bias = random()-.5;
    const p = seat.clone().add(new T.Vector3(radius*Math.cos(angle),radius*Math.sin(angle),.018+.074*random()));
    const speed = 3.5+6.2*random()**1.3;
    const v = new T.Vector3(Math.cos(angle)*(.56+random())+.46*bias,Math.sin(angle)*(.37+random()),.64+.93*random())
      .normalize().multiplyScalar(speed);
    return { p, v, release: contact-rupture+.004+.105*random()**2, spin: (random()-.5)*39,
      width: .0038+.021*random()**3, seed: random(), heat: random(), grain: random() };
  });
})();

export const earlyChipCount = chips.length;
export function addEarlyChips(birth: number[], velocity: number[], chip: number[], mineral: number[]) {
  for(const q of chips) {
    birth.push(q.p.x,q.p.y,q.p.z,q.release);
    velocity.push(q.v.x,q.v.y,q.v.z,q.spin);
    chip.push(0,0,0,q.width);
    mineral.push(q.seed,q.heat,q.grain,0);
  }
}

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
    items.push({a:source,w:.089+.07*age,alpha:3.72*impulse+.12*under,color:[1,.81,.41],hot:.68},
      {a:source,w:.372,alpha:.49*impulse+.081*under,color:[1,.32,.047]});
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
  jet -= 1.2*max(0.,-.48-p.x);

  vec3 q = vec3(p.x-.21*time*(1.-dot(lane,lane)),lane);
  vec2 swirl = q.xy-vec2(.13+.19*wind.r,.14*bend+.22*q.z);
  // 相邻两处回卷速度不同，后侧的薄灰受剪切后从热脊滑开。
  float turn = (.17+1.25*time)*max(0.,1.-4.45*dot(swirl,swirl));
  q.xy += (vec2(-swirl.y,swirl.x)-.46*turn*swirl)*turn;
  vec2 wake = q.xz-vec2(-.33+.17*wind.g,.16*bend-.21*q.y);
  float eddy = (.14+.77*time)*max(0.,1.-6.18*dot(wake,wake));
  q.xz += vec2(wake.y,-wake.x)*eddy;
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
    float fuel = shape+.41*(folds.r-.5)+.214*(grit.g-.5)+.17*(filament-.5)-.032-.119*time;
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

const waveVertex = /* glsl */ `
varying vec2 plane;
void main() {
  plane = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;

const wavePixel = /* glsl */ `
precision highp sampler3D;
uniform sampler3D vapour;
uniform float elapsed, strength, echo;
varying vec2 plane;
vec4 waveNoise(vec2 p, float depth) {
  return textureLod(vapour,vec3(p,depth+3.14*elapsed+13.5*echo)/64.,0.);
}
void main() {
  float radius = length(plane);
  vec2 normal = plane/radius;
  vec4 cloud = waveNoise(normal*4.9,7.8);
  vec4 grain = waveNoise(normal*23.4,9.3);
  vec4 ripple = waveNoise(normal*132.3,2.1);
  float reach = .935+.064*(cloud.g-.5)+.023*(grain.r-.5)+.009*(ripple.a-.5);
  float lag = reach-radius;
  float footprint = max(.001,fwidth(lag));
  float width = max(.0039+.0058*grain.b,footprint);
  float crest = exp(-abs(lag)/width);
  float fold = lag-.021-.024*cloud.b-.015*grain.b;
  float after = exp(-abs(fold)/(.47*width+footprint));
  float fill = .07+.93*smoothstep(.34,.7,.76*cloud.r+.24*grain.g);
  float charge = fill*(.42+.65*ripple.g);
  float shoulder = exp(-abs(lag-.014)*34.);
  // 冷锋经过浓淡不均的岩尘时，余迹沿切向偏移，各处消散的距离不同。波面法线与前缘不变。
  float clump = smoothstep(.26,.72,.67*cloud.a+.33*grain.a);
  float reachBack = mix(.297,.137+.16*clump,echo);
  float fan = smoothstep(-.018,.024,lag)*(1.-smoothstep(.056,reachBack,lag));
  vec2 tail = normal*(77.+lag*9.4)+cloud.rb*2.57+grain.ba*.78;
  float shear = (cloud.b-.5)*16.+(grain.a-.5)*4.5;
  tail += vec2(-normal.y,normal.x)*(mix(.36,1.,echo)*shear*max(0.,lag-.012));
  vec4 trail = waveNoise(tail,lag*27.+2.37);
  float grit = waveNoise(tail*3.81+trail.rb,lag*62.).r;
  float streaks = smoothstep(.34,.74,.61*trail.g+.26*grit+.13*grain.b);
  float fringe = smoothstep(.47,.82,.66*ripple.r+.34*trail.b);
  // 后缘高低随尘幕变化，轮廓保留间断的稀薄段。
  float broken = smoothstep(.29,.81,.64*grain.a+.36*ripple.b);
  float compression = crest*(.145+.81*charge+.14*broken)+after*fringe*fill*.62;
  float haze = fan*streaks*(.21+.94*grain.b)*fill;
  float weight = compression+.49*shoulder*charge+.83*haze+.20*fan*fill;
  vec3 hot = mix(vec3(3.46,1.44,.32),vec3(.245,1.18,3.15),echo);
  vec3 soot = mix(vec3(.34,.064,.013),vec3(.034,.11,.29),echo);
  float wake = smoothstep(.45,.89,trail.b+.22*(grit-.5))*fan*fill;
  vec3 glow = hot*(compression*(.34+.77*charge)+.24*shoulder*charge+.19*wake);
  vec3 shade = soot*(1.1+1.78*streaks)*haze;
  gl_FragColor = vec4((glow+shade)/max(weight,.001),min(.92,strength*weight));
}`;

function PressureWave({ age, turn, center, vapour, echo }: {
  age: number; turn: V3; center: V3; vapour: T.Data3DTexture; echo: boolean;
}) {
  const {elapsed,strength,radius} = frontAt(age,echo);
  if (strength < .002) return null;
  return <mesh position={center} rotation={turn} scale={radius} renderOrder={2}>
    <ringGeometry args={[.58,1.025,224]}/>
    <shaderMaterial vertexShader={waveVertex} fragmentShader={wavePixel}
      transparent depthWrite={false} side={T.DoubleSide} forceSinglePass
      uniforms={{ vapour: {value: vapour}, elapsed: {value: elapsed}, strength: {value: strength*.55}, echo: {value: Number(echo)} }}/>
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
    return { mouth, axis, begins: v.opens+.17*random()**1.8, speed: 6.1+15.9*random()**1.5,
      life: .24+.38*random()+.33*size, width: .0014+.0049*size, shutter: .001+.009*random()**2,
      intensity: (.13+1.32*random()**3)*v.heat };
  });
});

function embers(age: number): GlowItem[] {
  const items: GlowItem[] = [];
  for (const g of grains) {
    const t = age - g.begins;
    if (t<=0 || t>=g.life) continue;
    const point = (s: number): V3 => g.mouth.clone().addScaledVector(g.axis,g.speed*s/(1+.71*s)).toArray();
    const energy = 1-t/g.life;
    items.push({ a: point(t), b: point(Math.max(0,t-g.shutter)), w: g.width,
      alpha: .21*g.intensity*energy*smoothstep(0,.036,t), color: [1,.06+.41*energy,.042], hot: .18*energy });
  }
  return items;
}

export function Supernova({age,turn,center}: {age: number; turn: V3; center: V3}) {
  const vapour = useTurbulence();
  const geometry = useMemo(plumeGeometry,[]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <>
    <PressureWave age={age} turn={turn} center={center} vapour={vapour} echo={false}/>
    <Plasma view="moon" center={center} age={age}/>
    <GlowQuads items={embers(age)} renderOrder={3} nearFade={[.34,1.04]}/>
    {vents.map(v => {
      const t = age-v.opens;
      // 冲击过后保留一层比火焰更慢冷却的悬尘。峰值和第一波波锋不变。
      const dustTail=.46*smoothstep(.31,.79,t)*(1-smoothstep(.84,1.41,t));
      const opacity = smoothstep(0,.058,t)*(1-smoothstep(.185,.885,t))+dustTail;
      if (opacity<.002) return null;
      const { at, scale, light } = ejection(v,t);
      const heat = v.heat*(1-smoothstep(.115,.784,t));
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
