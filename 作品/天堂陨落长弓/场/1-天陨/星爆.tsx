// 母体局部格点取自血月壳层的主裂缝。喷口留在裂开的地方，压力波沿入射轴穿到月心。
// 透过厚灰向里看才有炉火，亮度只给受压的薄层。每股分前后两截测深，岩片可以从中穿过。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { spacing, viewTilt } from './天体.ts';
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

function plumeGeometry() {
  const outer = new T.SphereGeometry(1.018, 28, 18);
  const layers = new T.InstancedBufferGeometry();
  layers.setIndex(outer.index);
  layers.setAttribute('position', outer.getAttribute('position'));
  layers.setAttribute('sliceStart', new T.InstancedBufferAttribute(new Float32Array([.5, 0]), 1));
  layers.instanceCount = 2;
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
  float turn = (.31+.75*time)*max(0.,1.-4.45*dot(swirl,swirl));
  q.xy += vec2(-swirl.y,swirl.x)*turn;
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
  float stride = (last-first)/28.;
  // 抖动固定在像素，避免每帧重抽。让薄的烟丝在相邻步之间连续过渡。
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float depth = mix(first,last,start) + (.34+.32*jitter)*stride;
  vec3 light = vec3(0.);
  float alpha = 0., moment = 0.;
  for(int i=0;i<14;i++) {
    float distanceToEye = depth+float(i)*stride;
    vec3 p = origin+distanceToEye*ray;
    vec3 flow;
    vec4 coarse;
    float shape = body(p,flow,coarse);
    if(shape<-.36) continue;
    vec3 eddy = (flow+1.4*(coarse.gba-.5))*2.96;
    vec4 folds = cell(eddy+vec3(-time,.4*time,.0));
    vec4 grit = cell(basis*eddy*2.65+2.36*(folds.rgb-.5));
    float filament = cell((flow+.53*(folds.bgr-.5))*vec3(1.84,13.4,13.4)).g;
    float fuel = shape+.41*(folds.r-.5)+.214*(grit.g-.5)+.17*(filament-.5)-.032-.119*time;
    float density = smoothstep(-.085,.192,fuel)*(1.-smoothstep(.37,.98,dot(p,p)));
    if(density<.002) continue;

    float direct = transmission(p);
    float lip = exp(-11.5*abs(fuel-.069));
    float compression = smoothstep(.41,.85,folds.g+.29*(grit.r-.5));
    float fire = heat*max(.0,.52-.19*p.x+.29*(coarse.b-.5)+.31*(folds.b-.5)
      +.40*direct+.33*compression+.23*lip+.24*(filament-.5)-.28*density);
    vec3 ash = vec3(.011,.006,.012) + vec3(.038,.028,.039)*(.12+direct)*(.52+grit.r);
    vec3 colour = mix(ash,vec3(.59,.033,.006),smoothstep(.15,.63,fire));
    colour = mix(colour,vec3(2.36,.334,.028),smoothstep(.54,.97,fire));
    colour = mix(colour,vec3(3.84,1.42,.38),smoothstep(.92,1.39,fire));
    colour += vec3(.76,.24,.04)*heat*lip*compression*filament;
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
  tail += vec2(-normal.y,normal.x)*(echo*shear*max(0.,lag-.012));
  vec4 trail = waveNoise(tail,lag*27.+2.37);
  float grit = waveNoise(tail*3.81+trail.rb,lag*62.).r;
  float streaks = smoothstep(.34,.74,.61*trail.g+.26*grit+.13*grain.b);
  float fringe = smoothstep(.47,.82,.66*ripple.r+.34*trail.b);
  float compression = crest*(.23+.86*charge)+after*fringe*fill*.65;
  float haze = fan*streaks*(.21+.94*grain.b)*fill;
  float weight = compression+.49*shoulder*charge+.83*haze+.20*fan*fill;
  vec3 hot = mix(vec3(3.62,1.45,.33),vec3(.29,1.43,3.38),echo);
  vec3 soot = mix(vec3(.34,.064,.013),vec3(.034,.11,.29),echo);
  float wake = smoothstep(.45,.89,trail.b+.22*(grit-.5))*fan*fill;
  vec3 glow = hot*(compression*(.34+.77*charge)+.24*shoulder*charge+.23*wake);
  vec3 shade = soot*(1.1+1.78*streaks)*haze;
  gl_FragColor = vec4((glow+shade)/max(weight,.001),min(.92,strength*weight));
}`;

function PressureWave({ age, turn, center, vapour, echo }: {
  age: number; turn: V3; center: V3; vapour: T.Data3DTexture; echo: boolean;
}) {
  const elapsed = age - (echo ? .199 : .023);
  const strength = (echo ? .76 : .94) * smoothstep(0,.048,elapsed)
    * (1 - smoothstep(echo ? .29 : .17,echo ? .585 : .41,elapsed));
  if (strength < .002) return null;
  // 机位此时急速退开，首波继续加速掠出画外，后续蓝色的压缩层穿过近处的灰。
  const speed = echo ? 14 + 8*smoothstep(0,.4,elapsed) : 17 + 15*smoothstep(0,.41,elapsed);
  const radius = .11 + elapsed*speed;
  return <mesh position={center} rotation={turn} scale={radius} renderOrder={2}>
    <ringGeometry args={[.58,1.025,224]}/>
    <shaderMaterial vertexShader={waveVertex} fragmentShader={wavePixel}
      transparent depthWrite={false} side={T.DoubleSide} forceSinglePass
      uniforms={{ vapour: {value: vapour}, elapsed: {value: elapsed}, strength: {value: strength}, echo: {value: Number(echo)} }}/>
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
      alpha: g.intensity*energy*smoothstep(0,.036,t), color: [1,.06+.41*energy,.042], hot: .18*energy });
  }
  return items;
}

export function Supernova({age,turn,center}: {age: number; turn: V3; center: V3}) {
  const vapour = useTurbulence();
  const geometry = useMemo(plumeGeometry,[]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <>
    <PressureWave age={age} turn={turn} center={center} vapour={vapour} echo={false}/>
    <PressureWave age={age} turn={turn} center={center} vapour={vapour} echo/>
    <GlowQuads items={embers(age)} renderOrder={3} nearFade={[.34,1.04]}/>
    {vents.map(v => {
      const t = age-v.opens;
      const opacity = smoothstep(0,.058,t)*(1-smoothstep(.185,.885,t));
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
