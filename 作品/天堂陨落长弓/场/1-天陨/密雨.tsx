// 中远景只认地形包取出的实测落点。每束光和它的着地焰在同一个实例里，共用落点、时钟、深度测试。
// 在相机空间展开光迹，端点在地形局部空间。近景的实体箭、怪物和召唤柱由天降与寄染绘制。
import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import type { Realm } from './地形包.ts';
import { rainSites } from './雨点.ts';
import { endRainSites } from './末地远雨点.ts';

const styles = {
  nether: { seed: 1237, drift: [.014, .012], edge: [1, .126, .012], gain: .56, speed: 27, roof: 27.6 },
  end: { seed: 7703, drift: [-.025, .056], edge: [.54, .14, 1], gain: .51, speed: 55, roof: 1200 },
  sky: { seed: 2219, drift: [-.05, -.044], edge: [.12, .68, 1], gain: .43, speed: 48, roof: 170 },
  earth: { seed: 4879, drift: [.027, -.039], edge: [1, .38, .075], gain: .67, speed: 45, roof: 165 },
} as const;

const vertex = /* glsl */ `
uniform float sec, ceiling, aerial, gain;
uniform vec2 pixels;
attribute vec4 site;
attribute vec4 fall;
attribute vec4 style;
varying vec4 segment;
varying vec4 signal;
varying vec4 effect;
void main() {
  float elapsed = sec - site.w;
  bool burst = position.z > .5;
  float age = elapsed / style.w;
  float speed = fall.y;
  float t = max(0., -elapsed);
  float high = aerial * max(0., min(0.,site.w) - sec);
  float above = t * speed + high * high * (305. + 295. * style.y);
  float span = fall.w + high * 120.;
  float len = max(0., min(ceiling - above, span - max(elapsed,0.) * speed * 1.56));
  float outputGain = gain * style.z;
  float depth = -(modelViewMatrix * vec4(0.,0.,0.,1.)).z;
  // 远方火雨按地面面积抽样。贴近岛体时减弱从远处推至镜头前的细丝，留出读图空间。
  outputGain *= mix(1., .075, aerial*smoothstep(150.,410.,depth)*(1.-smoothstep(175.,295.,length(site.xz))));
  if (burst) {
    if (age < 0. || age > 1.) { gl_Position=vec4(2.,2.,2.,1.); return; }
    outputGain *= (1. - smoothstep(.02, 1., age)) * smoothstep(-.07, .093, age);
    above = .28;
    len = (.8 + 2.9 * style.y) * (1. - pow(1.-age, 3.));
  } else {
    if (len < .025) { gl_Position=vec4(2.,2.,2.,1.); return; }
    outputGain *= smoothstep(0., .23, len / span) * (1. - smoothstep(0., .24, elapsed));
    outputGain *= 1. - smoothstep(.66, 1., above/ceiling);
  }

  vec3 axis = vec3(fall.x, 1., fall.z);
  vec3 start = site.xyz + above * axis;
  vec3 finish = start + len * (burst ? vec3(fall.x*1.3,1.,fall.z*1.3) : axis);
  vec4 a = modelViewMatrix * vec4(start,1.);
  vec4 b = modelViewMatrix * vec4(finish,1.);
  if (-a.z < 4.) { gl_Position=vec4(2.,2.,2.,1.); return; }
  // 俯瞰时只裁掉穿过相机的尾段，不能整束消失。
  if (-b.z < 3.) b=mix(a,b,(-a.z-3.)/(b.z-a.z));
  vec4 ac = projectionMatrix * a;
  vec4 bc = projectionMatrix * b;
  vec2 p = (ac.xy/ac.w * .5 + .5) * pixels;
  vec2 q = (bc.xy/bc.w * .5 + .5) * pixels;
  vec2 delta = q-p;
  float lengthPx = length(delta);
  vec2 along = lengthPx > .01 ? delta/lengthPx : vec2(0.,1.);
  vec2 side = vec2(-along.y,along.x);

  // 在柱子背后减弱一部分亮度；从镜头和柱子之间掠过的束，先衰减再退出视野。
  vec4 hero = modelViewMatrix * vec4(0.,4.,0.,1.);
  vec2 offset = (a.xy/(-a.z)-hero.xy/max(-hero.z,.25)) * projectionMatrix[1][1];
  float central = 1. - smoothstep(.14,.73,length(offset * vec2(1.15,.78)));
  float back = smoothstep(.32,1.02,a.z/min(-.1,hero.z));
  float terrestrial = 1.-smoothstep(76.,235.,-hero.z);
  outputGain *= mix(1.,(1.-.74*central) * mix(.23,1.,back), terrestrial);
  outputGain *= smoothstep(5.,18.,-a.z);
  outputGain *= mix(1.,.64,smoothstep(80.,175.,-a.z));
  // 镜头赶上箭群时让近处掠过的长尾变细。中心冲击后不在已经落空的岛面保留假落点。
  outputGain *= mix(1., .28, aerial*(1.-smoothstep(-.17,.15,sec))*smoothstep(-.95,-.50,sec));
  outputGain *= mix(1., 1.-smoothstep(1.48,2.13,sec),aerial);
  outputGain *= 1. - .63*smoothstep(1.14,1.72,sec)*(1.-smoothstep(2.,2.49,sec));
  float focal = projectionMatrix[1][1] * pixels.y * .5;
  float worldWidth = style.x * (1. + high * 6.);
  float raw = focal * worldWidth / (-a.z);
  float pixelScale = max(.85, pixels.y / 1280.);
  float radius = clamp(raw,.88*pixelScale,3.6*pixelScale);
  outputGain *= clamp(.23 + raw / (.93*pixelScale),.25,1.);
  float flash = clamp(focal * (.55 + style.y * 1.14) / -a.z, 2.1*pixelScale, 34.*pixelScale);
  float pad = burst ? flash*1.35 : radius*6.;
  bool tail = position.x > 0.;
  vec4 clip = tail ? bc : ac;
  vec2 xy = (tail ? q : p) + (position.x*along + position.y*side)*pad;
  gl_Position = vec4((xy / pixels * 2.-1.) * clip.w, clip.zw);
  segment = vec4(p,q);
  signal = vec4(radius,outputGain,style.y,elapsed);
  effect = vec4(position.z,flash,age,smoothstep(.045,.34,len/span));
}`;

const fragment = /* glsl */ `
uniform vec3 fringe;
varying vec4 segment;
varying vec4 signal;
varying vec4 effect;
void main() {
  vec2 v = segment.zw - segment.xy;
  vec2 p = gl_FragCoord.xy - segment.xy;
  float t = clamp(dot(p,v) / max(dot(v,v),.001),0.,1.);
  vec2 d = p-t*v;
  float r = signal.x;
  float k = signal.z;
  float head = dot(p,p);
  float dist = dot(d,d);
  vec3 gold = vec3(1.,.41+.27*k,.061+.09*k);
  vec3 white = vec3(1.,.885,.54);
  vec3 hue = mix(gold,fringe,k > .81 ? .74 : .17);
  vec3 c;
  if(effect.x > .5) {
    float u = effect.z;
    float size = effect.y*(.47 + .65*smoothstep(0.,.56,u));
    float spot = head / (size*size);
    float flame = dist / (size*size);
    c = white * 3.7 * exp2(-spot*12.) + hue * .74 * exp2(-spot*2.);
    c += mix(hue,gold,.59) * 1.65 * exp2(-flame * (15.+t*35.)) * (1. - t);
  } else {
    float u = 1.-t;
    float radius = r*(.48+.52*u);
    float core = dist/(radius*radius);
    float hot = exp2(-head/(r*r*2.4)) * (1.-smoothstep(0.,.071,signal.w));
    c = mix(hue,gold,u) * exp2(-core*1.72) * (u*u+u) * 1.34;
    c += hue * .25 * exp2(-core*.19) * u * u;
    c += (white*3.5 + gold*.44)*hot + gold*.29*exp2(-head/(r*r*12.));
    c *= effect.w;
  }
  gl_FragColor = vec4(c * signal.y,1.);
}`;

function rainBatch(realm: Realm) {
  const sites = rainSites(realm);
  const profile = styles[realm];
  const rand = mulberry32(profile.seed);
  const nether = realm === 'nether', end = realm === 'end';
  const site: number[] = [], fall: number[] = [], style: number[] = [];
  for (const [x,y,z] of sites) {
    const distance = Math.hypot(x,z);
    if (distance < 15) continue;
    // 沿地表排一波先落和一波后落，后者从中心往外扫。末地第一波在俯冲中就可见。
    const ripple = Math.sin(x*.081 + z*.054) * .145;
    const phase = Math.min(1,distance/145);
    const bands = end
      ? [-.76 + rand()*.84, .16 + rand()*.99, 1.21 + phase*.39 + rand()*.89, 2.1 + rand()*.91]
      : [.04 + rand()*.97, 1.02 + phase*.36 + rand()*.92, 2.03 + rand()*1.0];
    for (const at of bands) {
      const tier = rand(), strong = tier > .88;
      const width = (.022 + .052*tier*tier) * (strong ? 1.58 : 1) * (1+phase*.65);
      const speed = profile.speed * (.73+.68*rand());
      const tilt = nether ? .009 : .051;
      const dx = profile.drift[0] + (rand()-.5)*tilt;
      const dz = profile.drift[1] + (rand()-.5)*tilt;
      site.push(x, y+.035, z, at + ripple);
      fall.push(dx, speed, dz, (.14 + .37*rand())*speed);
      style.push(width, rand(), (strong?1.16:.46+.37*rand()) * (end && at<0 ? 1.3:1), .16+.21*rand());
    }
  }
  if (end) {
    for (const [x,y,z] of endRainSites()) {
      const range = Math.hypot(x,z);
      // 俯冲时一道前锋先扫过主岛，镜头越过的岛群仍有第二阵平行下坠的长尾。
      for (let i=0; i<2; i++) {
        const at = (i===0 ? -.93 : -.37) + rand()*.69 + Math.min(.3,(x+1150)/5300);
        const weight = rand();
        site.push(x,y+.04,z,at);
        fall.push(.035+rand()*.05, 248+rand()*207, -.103+rand()*.045, 41+rand()*125);
        style.push(.32+.47*weight, rand(), (.16+weight*.29)*Math.min(1,range/240), .16+.31*rand());
      }
    }
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
    -1,-1,1, 1,-1,1, 1,1,1, -1,1,1,
  ],3));
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  for (const [name, data] of Object.entries({site, fall, style}))
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),4));
  geometry.instanceCount = site.length / 4;
  const pixels = new T.Vector2(1280,720), viewport = new T.Vector4();
  const material = new T.ShaderMaterial({
    uniforms: {
      sec:{value:0}, pixels:{value:pixels}, ceiling:{value:profile.roof}, aerial:{value:end?1:0},
      gain:{value:profile.gain}, fringe:{value:new T.Vector3(...profile.edge)},
    },
    vertexShader:vertex, fragmentShader:fragment, transparent:true, toneMapped:false,
    depthWrite:false, depthTest:true, blending:T.AdditiveBlending,
    side:T.DoubleSide, forceSinglePass:true,
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 16;
  mesh.onBeforeRender = renderer => {
    renderer.getCurrentViewport(viewport);
    pixels.set(viewport.z,viewport.w);
  };
  return {mesh, material, dispose:()=>{geometry.dispose(); material.dispose();}};
}

export function Curtain({ realm, sec }: { realm: Realm; sec: number }) {
  const rain = useMemo(()=>rainBatch(realm),[realm]);
  useEffect(()=>()=>rain.dispose(),[rain]);
  rain.material.uniforms.sec!.value = sec;
  return <primitive object={rain.mesh}/>;
}
