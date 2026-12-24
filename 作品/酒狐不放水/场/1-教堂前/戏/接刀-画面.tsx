// 接刀那一段自己的画面，画在画布里（场景坐标）：刀和鞘从成刀的位置飞到酒狐手里、腰上；抓住那一下荡开的彩虹环；一挥甩出去、贴着地跑的彩光。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { foxBladeMatrix, foxBladeMount, foxBladeScale } from '../../../物品/双刀/握刀.tsx';
import { InfinityBlade } from '../../../物品/无尽拔刀剑.tsx';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { foxBones, foxModelData, foxStance, infinitySheathSeat } from '../../../角色/酒狐.tsx';
import { foxStateAt } from '../全场.ts';
import { spectrum, spectrumGlsl } from '../锻刀/彩虹.ts';
import { backAt, catchAt, flyAt, swingAt, waveHitsAt } from '../锻刀/时刻.ts';
import { bladeScale, heroBlade, heroRunes, heroSheath, viewAt } from '../锻刀/聚合动作.ts';
import { catchBlade, wave } from './接刀.ts';
import { aspect, groundY } from './小工具.ts';

// ── 刀落进手里 ──
const probe = new THREE.PerspectiveCamera(), inHand = foxBladeScale * JIUHU.scale;
/** 锻刀那座舞台 → 场景：摆在这一刻的镜头前，按刀在她手里的大小整个等比缩，画面上和成刀那一帧重合 */
const stageAt = (t: number) => {
  placeCamera(probe, catchBlade.shots[0]!.cam(t), aspect);
  return new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(probe.matrixWorld).scale(new THREE.Vector3().setScalar(inHand / bladeScale)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -viewAt(t).eye[2]));
};
/** 抓住那一刻，刀在手里、鞘在腰上 */
const landed = (() => {
  const { loc, yaw, pose } = foxStateAt(catchAt), bones = foxBones(pose), stance = foxStance(loc, yaw, pose), [x, y, z, ex, ey, ez] = pose.aimR;
  const body = new THREE.Matrix4().makeTranslation(stance.loc[0]!, stance.loc[1]!, stance.loc[2]!).multiply(new THREE.Matrix4().makeRotationZ(rad(yaw))).multiply(new THREE.Matrix4().makeRotationX(rad(pose.pitch)));
  const hip = new THREE.Matrix4().makeTranslation(...infinitySheathSeat.at).multiply(new THREE.Matrix4().makeRotationY(rad(infinitySheathSeat.turn))).multiply(new THREE.Matrix4().makeRotationX(rad(infinitySheathSeat.tilt))).scale(new THREE.Vector3().setScalar(foxBladeScale));
  return { blade: foxBladeMatrix(stance, bones, 'R', foxBladeMount('R', { aim: { tip: [x, y, z], edge: [ex, ey, ez] }, bones })), sheath: body.multiply(skeletonMatrix(foxModelData, 'UpperBody', bones, JIUHU.scale)).multiply(hip) };
})();
const split = (m: THREE.Matrix4) => { const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(); m.decompose(at, turn, size); return { at, turn }; };
/** 从悬着的地方飞到手里（腰上）：先顿一下，越飞越快。bow 往上拱多高 */
const flight = (from: THREE.Matrix4, to: THREE.Matrix4, k: number, bow: number) => {
  const a = split(from), c = split(to), u = k ** 2.1, at = a.at.lerp(c.at, u);
  at.z += bow * Math.sin(Math.PI * u);
  return new THREE.Matrix4().compose(at, a.turn.slerp(c.turn, smoothstep(0, 1, k)), new THREE.Vector3().setScalar(inHand));
};
const bladeAt = (t: number) => (t <= flyAt ? stageAt(t).multiply(heroBlade(t)) : flight(stageAt(flyAt).multiply(heroBlade(flyAt)), landed.blade, (t - flyAt) / (catchAt - flyAt), 0.12));
const sheathAt = (t: number) => (t <= flyAt ? stageAt(t).multiply(heroSheath) : flight(stageAt(flyAt).multiply(heroSheath), landed.sheath, Math.min(1, (t - flyAt) / (catchAt - flyAt - 0.02)), 0));
const Arriving: React.FC<{ t: number }> = ({ t }) => {
  if (t < backAt || t >= catchAt) return null;
  // 符文环在路上转到手里那把的角度、暗到手里那把的亮度
  const k = clamp01((t - flyAt) / (catchAt - flyAt)), start = heroRunes(flyAt) % (Math.PI * 2);
  return (
    <>
      <group matrix={bladeAt(t)} matrixAutoUpdate={false}><InfinityBlade runeTurn={t <= flyAt ? heroRunes(t) : lerp(start, 5, k)} runes={lerp(1, 0.35, k)} glow={1.1} /></group>
      <group matrix={sheathAt(t)} matrixAutoUpdate={false}><InfinityBlade blade={false} sheath runes={0} glow={0.6} /></group>
    </>
  );
};
/** 刀飞过来拖的光：沿着刀走过的路，从柄到刀尖一排细丝，按彩虹的次序 */
const wakeOf = (t: number): Ribbon[] => {
  const fade = t < catchAt ? 1 : 1 - (t - catchAt) / 0.12, path = Array.from({ length: 16 }, (_, k) => Math.min(t, catchAt - 1e-3) - (15 - k) * 0.006).filter((s) => s >= flyAt).map(bladeAt);
  if (path.length < 2 || fade <= 0) return [];
  return Array.from({ length: 17 }, (_, i) => { const ink = spectrum(i / 16, 1.1); return { path: path.map((m) => new THREE.Vector3(0, 0, -3 + i * 1.65).applyMatrix4(m).toArray() as V3), width: 0.013, look: 'comet', core: ink, body: ink, edge: ink, alpha: 0.9 * fade, seed: i, glow: 0.4 }; });
};

// ── 彩光 ──
const vertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 seat; // 左右 −1～1、从尾到头 0～1
uniform float age, speed, start, spread, swing, wall;
uniform vec3 center;
varying vec2 vSeat;
varying float vOwn, vFar;
float ragged(float x){ return .5+.28*sin(x*7.+age*31.)+.16*sin(x*17.-age*53.)+.1*sin(x*41.+age*83.); }
void main(){
  float a=seat.x*spread, own=age-seat.x*swing*.5, flown=max(own,0.)*speed, low=smoothstep(0.,.1,own);
  float reach=start+flown, r=reach-(1.-wall)*(1.-seat.y)*min(1.4+flown*.55,7.5)+wall*seat.y*.35;
  float z=mix(.95,.05,low)+wall*seat.y*(.3+1.1*ragged(seat.x*9.))*smoothstep(.01,.09,own);
  vSeat=seat; vOwn=own; vFar=flown;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+vec3(cos(a)*r,sin(a)*r,z),1.);
  #include <logdepthbuf_vertex>
}`;
const pixel = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float age, wall, power;
varying vec2 vSeat;
varying float vOwn, vFar;
${spectrumGlsl}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
void main(){
  #include <logdepthbuf_fragment>
  if(vOwn<=0.) discard;
  float side=1.-smoothstep(.82,1.,abs(vSeat.x)), x=vSeat.y;
  float thread=noise(vec2(vSeat.x*150.,x*2.4-age*9.)), broad=noise(vec2(vSeat.x*34.+3.,x*1.6-age*6.));
  vec3 ink; float body;
  if(wall<.5){
    ink=spectrum(clamp(x*1.02+(broad-.5)*.12,0.,1.));
    body=smoothstep(0.,.35,x)*(.42+1.9*thread*broad)+.8*smoothstep(.86,.985,x)*(1.-smoothstep(.985,1.,x));
    ink=mix(ink,vec3(1.),.8*smoothstep(.93,.985,x));
  }else{
    ink=spectrum(clamp(.98-x*.95+(broad-.5)*.2,0.,1.));
    body=pow(1.-x,1.3)*(.35+1.5*thread)*(.5+broad);
    ink=mix(ink,vec3(1.),.6*smoothstep(.2,0.,x));
  }
  gl_FragColor=vec4(ink*body*side*power,1.);
}`;
const fan = (() => {
  const across = 200, along = 26, seat: number[] = [], index: number[] = [];
  for (let i = 0; i <= across; i++) for (let j = 0; j <= along; j++) seat.push((i / across) * 2 - 1, j / along);
  for (let i = 0; i < across; i++) for (let j = 0; j < along; j++) { const p = i * (along + 1) + j, q = p + along + 1; index.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('seat', new THREE.Float32BufferAttribute(seat, 2));
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((seat.length / 2) * 3), 3));
  g.setIndex(index);
  return g;
})();
/** wall 0 = 铺在地上的一片，1 = 立在最前头的那道光墙 */
const Sweep: React.FC<{ age: number; wall: 0 | 1 }> = ({ age, wall }) => {
  const skin = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, vertexShader: vertex, fragmentShader: pixel,
    uniforms: { age: { value: 0 }, power: { value: 1 }, wall: { value: wall }, speed: { value: wave.speed }, start: { value: wave.start }, spread: { value: rad(wave.half) }, swing: { value: wave.swing }, center: { value: new THREE.Vector3(...wave.center) } },
  }), [wall]);
  skin.uniforms.age!.value = age;
  skin.uniforms.power!.value = Math.exp(-Math.max(0, age) * 2.2);
  return <mesh geometry={fan} material={skin} frustumCulled={false} renderOrder={12} />;
};
const sparks = (() => { const rand = mulberry32(3065); return Array.from({ length: 260 }, () => ({ deg: (rand() * 2 - 1) * wave.half, late: rand() ** 2 * 0.09, pace: 0.7 + 0.42 * rand(), up: 0.05 + 1.5 * rand() ** 2.2, long: 0.4 + 2.2 * rand(), w: 0.005 + 0.012 * rand() ** 2, hue: rand(), life: 0.22 + 0.3 * rand() })); })();
/** 跟着彩光一起贴地窜的亮丝 */
const streaks = (t: number): GlowItem[] => sparks.flatMap((s) => {
  const own = t - swingAt - (s.deg / wave.half) * wave.swing * 0.5 - s.late, u = own / s.life;
  if (u <= 0 || u >= 1) return [];
  const a = rad(s.deg), r = wave.start + own * wave.speed * s.pace, z = groundY + lerp(0.95, s.up, clamp01(own / 0.09)), put = (d: number): V3 => [wave.center[0] + Math.cos(a) * d, wave.center[1] + Math.sin(a) * d, z];
  return [{ a: put(Math.max(wave.start, r - s.long)), b: put(r), w: s.w, color: spectrum(s.hue), alpha: 1.3 * (1 - u), hot: 0.5 }];
});
/** 彩光从亚波伦脚下过去，往上掀起来的亮丝；跟着她一起往后退。镜头在她西南边，正挡在脸前的那几根不要 */
const rising = (() => { const rand = mulberry32(3067); return Array.from({ length: 420 }, () => ({ x: (rand() * 2 - 1) * 2.4 + 0.5, y: (rand() * 2 - 1) * 2.8, late: rand() ** 1.6 * 0.2, speed: 6 + 13 * rand(), long: 0.12 + 0.5 * rand(), w: 0.004 + 0.009 * rand() ** 2, hue: rand(), life: 0.2 + 0.3 * rand() })).filter(({ x, y }) => x + 0.45 * y > 0.35 || Math.abs(y - 0.45 * x) > 0.8); })();
const updraft = (t: number): GlowItem[] => rising.flatMap((s) => {
  const own = t - waveHitsAt - s.late - 0.02 * s.x, u = own / s.life;
  if (u <= 0 || u >= 1) return [];
  const [x, y, z] = catchBlade.her.at(t), top = z - 1.5 + s.speed * own * (1 - 0.35 * u);
  return [{ a: [x + s.x - 0.06, y + s.y, top - s.long], b: [x + s.x, y + s.y, top], w: s.w, color: spectrum(s.hue), alpha: 1.1 * (1 - u) * Math.min(1, u * 6), hot: 0.4 }];
});

// ── 抓住那一下 ──
const ringPixel = /* glsl */ `
varying vec2 vSeat;
uniform float radius, width, power;
${spectrumGlsl}
void main(){
  float x=(length(vSeat)-radius)/width+.5;
  if(x<0.||x>1.) discard;
  gl_FragColor=vec4(spectrum(x)*smoothstep(0.,.15,x)*(1.-smoothstep(.8,1.,x))*power,1.);
}`;
const ringVertex = /* glsl */ `varying vec2 vSeat; void main(){ vSeat=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
/** 从手心荡开的一圈彩虹，平躺着往四周铺，朝镜头这边斜一点 */
const Ring: React.FC<{ t: number }> = ({ t }) => {
  const age = t - catchAt, mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: ringVertex, fragmentShader: ringPixel, uniforms: { radius: { value: 0 }, width: { value: 1 }, power: { value: 1 } } }));
    m.position.copy(split(landed.blade).at);
    m.rotation.set(rad(-13), rad(-8), 0);
    m.renderOrder = 14;
    return m;
  }, []);
  if (age < 0 || age > 0.34) return null;
  const u = (mesh.material as THREE.ShaderMaterial).uniforms, open = easeOutCubic(age / 0.34);
  u.radius!.value = lerp(0.15, 7, open);
  u.width!.value = lerp(0.2, 1.7, open);
  u.power!.value = 0.8 * (1 - age / 0.34) ** 1.4;
  return <primitive object={mesh} />;
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  // 余下的彩光、亮丝拖进下一段，画到自己灭掉为止
  if (t < backAt || t > swingAt + 1.2) return null;
  const age = t - swingAt;
  return (
    <>
      <Arriving t={t} />
      <Ring t={t} />
      {age > -wave.swing / 2 && <><Sweep age={age} wall={0} /><Sweep age={age} wall={1} /></>}
      <StreamRibbons items={wakeOf(t)} sec={t} />
      <GlowQuads items={[...streaks(t), ...updraft(t)]} nearFade={[0.4, 1.4]} />
    </>
  );
};
