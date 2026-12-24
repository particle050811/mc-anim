// 花瓣雨 `PetalRain`：樱花瓣一片接一片直直地往下落，像下雨；一股风扑过来，风头扫到哪、哪儿的就被卷走。贴图同 花瓣.tsx，放在场景坐标那层。
// 全场飘着的花瓣（花瓣.tsx）是绕着镜头循环的一盒，多密、落多快只能整场一起调；这里只下在划定的一块地上，每片落在哪写得死，能让开人脸。
// 自带亮度，树荫底下也看得见它在落。每一刻只看时间，不靠上一帧。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { petalFrames, petalStrip } from './花瓣.tsx';

export type PetalRainPlan = {
  /** 下在哪块地：场景 x、y 各从哪到哪 */
  x: readonly [number, number];
  y: readonly [number, number];
  /** 从多高落到多高 */
  top: number;
  floor: number;
  count: number;
  seed: number;
  /** 几条线旁边不落（镜头到人脸）：花瓣直着落，让开一次就一直不从那儿过 */
  clear?: readonly { from: V3; to: V3; wide: number }[];
  /** 一股风：几时、从哪起，风头每秒走几格，往哪吹、吹多快 */
  blast?: { sec: number; at: V3; front: number; dir: V3; speed: number };
};
/** 落到地上再躺这么久才收 */
const restSec = 0.5;

const placeGlsl = /* glsl */ `
attribute vec4 spot;
attribute vec4 way;
attribute vec4 rush;
uniform vec2 petalClose;
uniform float petalLight;
varying float petalGlow;
mat3 petalTurn( float spin, float tilt ) {
  float a = cos( spin ), b = sin( spin ), c = cos( tilt ), d = sin( tilt );
  return mat3( a, b, 0.0, - b * c, a * c, d, b * d, - a * d, c );
}`;
/** 离镜头多近开始缩小、多近缩没；亮几成 */
type Look = { petalClose: { value: THREE.Vector2 }; petalLight: { value: number } };
const material = (look: Look) => {
  const m = new THREE.MeshBasicMaterial({ map: petalStrip(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => '花瓣雨';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, look);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${placeGlsl}`)
      // 离得远了四个缺角只会闪，整片取中间那个颜色
      .replace('#include <uv_vertex>', `float petalNear = distance( spot.xyz, vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ) ), petalFar = smoothstep( 16.0, 30.0, petalNear );\n  vMapUv = vec2( ( way.x + mix( 0.002 + 0.996 * uv.x, 0.5, petalFar ) ) / ${petalFrames}.0, mix( uv.y, 0.5, petalFar ) );\n  petalGlow = way.w * petalLight;`)
      .replace('#include <begin_vertex>', `float petalSize = spot.w * smoothstep( petalClose.x, petalClose.y, petalNear ) * ( 1.0 + 0.5 * smoothstep( 7.0, 26.0, petalNear ) );
  vec3 transformed = vec3( 0.0, 0.0, - 1e4 );
  if ( petalSize > 0.0 ) {
    // 落得快，快门里拉成一小道竖着的短线
    vec3 o = petalTurn( way.y, way.z ) * vec3( ( uv - 0.5 ) * petalSize, 0.0 ), streak = rush.xyz * 0.016;
    transformed = spot.xyz + o + streak * clamp( dot( o, streak ) / ( 0.5 * petalSize * ( length( streak ) + 1e-4 ) ), - 1.0, 1.0 );
  }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float petalGlow;').replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= petalGlow;');
  };
  return m;
};
const build = (count: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of ['spot', 'way', 'rush']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
  g.instanceCount = count;
  const look: Look = { petalClose: { value: new THREE.Vector2() }, petalLight: { value: 1 } }, mesh = new THREE.Mesh(g, material(look));
  mesh.name = '花瓣雨';
  mesh.frustumCulled = false;
  return { mesh, look };
};
/** 一点到一条线段（只看水平）多远 */
const aside = (x: number, y: number, p: V3, q: V3) => { const [dx, dy] = [q[0] - p[0], q[1] - p[1]], k = clamp01(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - p[0] - dx * k, y - p[1] - dy * k); };
const fill = (mesh: THREE.Mesh, { x, y, top, floor, count, seed, clear = [], blast }: PetalRainPlan, sec: number) => {
  const [spot, way, rush] = ['spot', 'way', 'rush'].map((n) => (mesh.geometry.getAttribute(n) as THREE.InstancedBufferAttribute));
  for (let i = 0; i < count; i++) {
    const own = mulberry32(seed + i * 7919), pace = lerp(3.4, 5.2, own()), phase = own(), fallSec = (top - floor) / pace, period = fallSec + restSec;
    // 风头扫到它的那一刻：在那以前照落，以后从那儿起被卷走
    const place = (t: number) => {
      const c = t / period + phase, n = Math.floor(c), u = (c - n) * period, r = mulberry32(seed + i * 7919 + n * 104729 + 17), px = lerp(x[0], x[1], r()), py = lerp(y[0], y[1], r()), swing = r() * 6.28, a = Math.min(u, fallSec), calm = clamp01((fallSec - a) / 0.3);
      return { u, x: px - 0.12 * a + 0.05 * calm * Math.sin(a * 5 + swing), y: py + 0.08 * a + 0.05 * calm * Math.cos(a * 4.3 + swing), z: Math.max(floor + 0.02, top - pace * a), landed: u >= fallSec, size: 0.07 + 0.022 * r(), frame: Math.floor(r() * petalFrames), turn: swing + a * (2 + 3 * r()), tilt: swing * 0.7 + a * (2.5 + 3 * r()), glow: 0.55 + 0.4 * r() };
    };
    let p = place(sec), hit = Infinity;
    if (blast) { const q = place(blast.sec); hit = blast.sec + Math.hypot(q.x - blast.at[0], q.y - blast.at[1]) / blast.front; if (sec > hit) p = place(hit); }
    const blocked = clear.some((c) => aside(p.x, p.y, c.from, c.to) < c.wide), gone = p.landed ? clamp01((p.u - fallSec) / restSec) : 0, size = blocked ? 0 : p.size * Math.min(1, p.u / 0.12) * (1 - gone ** 3);
    let [px, py, pz, vx, vy, vz, extra] = [p.x, p.y, p.z, 0, 0, p.landed ? 0 : -pace, 0];
    if (blast && sec > hit) {
      const r = mulberry32(seed + i * 613 + 5), s = sec - hit, v = blast.speed * (0.7 + 0.6 * r()), k = 11, gain = 1 - Math.exp(-k * s), far = v * (s - gain / k), curl = r() * 6.28, up = 0.6 + 2.6 * r();
      [vx, vy, vz] = [blast.dir[0] * v * gain + 2.4 * Math.cos(curl + s * 7), blast.dir[1] * v * gain, up * gain + 1.6 * Math.sin(curl + s * 7)];
      px += blast.dir[0] * far + 0.34 * (Math.sin(curl + s * 7) - Math.sin(curl)); py += blast.dir[1] * far; pz += up * s + 0.23 * (Math.cos(curl) - Math.cos(curl + s * 7)); extra = s * 9;
    }
    // 躺在地上的摊平，不再转
    spot!.array.set([px, py, Math.max(floor + 0.02, pz), size], i * 4);
    way!.array.set([p.frame, p.turn + extra, p.landed && !extra ? 0.15 : p.tilt + extra, p.glow], i * 4);
    rush!.array.set([vx, vy, vz, 0], i * 4);
  }
  for (const a of [spot, way, rush]) a!.needsUpdate = true;
};
/** near 离镜头几格以内缩没、几格以外原样；light 亮几成（从暗处望出去的时候压低） */
export const PetalRain: React.FC<{ plan: PetalRainPlan; sec: number; near?: readonly [number, number]; light?: number }> = ({ plan, sec, near = [0.8, 1.7], light = 1 }) => {
  const { mesh, look } = useMemo(() => build(plan.count), [plan.count]);
  look.petalClose.value.set(...near);
  look.petalLight.value = light;
  fill(mesh, plan, sec);
  return <primitive object={mesh} />;
};
