// 金色星芒 `Starbursts`：画 星芒项.ts 的每一下，放在场景坐标那层，一帧里的全部一次画完。
// 一下分四样：中心过曝的一团、头几帧就到位的十来根长刺、几百条越飞越慢的火星（刚炸开时从中心连出去，随后尾巴离开中心）、慢慢往下掉的余烬。
// 火星是两头尖的梭子，刚炸时近白，往后按自己的颜色变深（金 → 橙 → 红）。亮的地方盖住背景，粉色教堂前面也看得出是金的；另画一遍进夜幕泛光。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '@engine/core/数学.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { bloomLayer } from '@库/特效/夜幕刀光/共用.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vMad, vNorm } from '@库/特效/向量.ts';
import type { Starburst } from './星芒项.ts';

/** 一根火星：尾、头、半宽，heat 1 刚炸出来（近白）、0 快灭了；round 是中心那种圆的光 */
type Streak = { a: V3; b: V3; w: number; heat: number; alpha: number; color: Rgb; round?: boolean };
const gold: Rgb = [1, 0.66, 0.2];
/** 炸完全部灭掉要多久（秒） */
export const starburstSec = 1.1;

const streaksOf = ({ sec: from, at, dir, strength, color = gold, seed }: Starburst, sec: number): Streak[] => {
  const age = sec - from;
  if (age < -1e-6 || age >= starburstSec) return [];
  const rand = mulberry32(seed * 7919 + 13), out: Streak[] = [], size = 3.6 * strength ** 1.1, thick = Math.sqrt(strength), aim = dir && vNorm(dir);
  /** 越飞越慢，再往下坠一点 */
  const fly = (d: V3, reach: number, k: number, fall: number, t: number): V3 => { const s = Math.max(0, t), p = vMad(at, d, reach * (1 - Math.exp(-k * s))); return [p[0], p[1], p[2] - fall * s * s]; };
  const direction = (): V3 => { const u = unitOnSphere(rand); return aim ? vNorm(vMad(u, aim, 0.95)) : u; };
  const flash = clamp01(1 - age / 0.2);
  if (flash > 0) out.push({ a: at, b: at, w: size * (0.42 + 0.2 * (1 - flash)), heat: 0.5, alpha: 0.7 * flash ** 1.4, color, round: true });
  for (let i = 0; i < 14; i++) {
    const d = direction(), reach = size * lerp(0.55, 1.25, rand()), life = lerp(0.07, 0.15, rand());
    if (age < life) out.push({ a: at, b: vMad(at, d, reach * Math.min(1, 0.55 + age / 0.05)), w: 0.05 * thick, heat: 1, alpha: 1 - (age / life) ** 2, color });
  }
  const count = Math.round(170 + 150 * Math.min(2.4, strength));
  for (let i = 0; i < count; i++) {
    const d = direction(), reach = size * lerp(0.22, 1.05, rand() ** 0.9), k = lerp(8, 17, rand()), lag = lerp(0.03, 0.085, rand()), life = lerp(0.18, 0.55, rand() ** 1.5), w = thick * (0.017 + 0.036 * rand() ** 2), u = age / life;
    if (u < 1) out.push({ a: fly(d, reach, k, 2.4, age - lag), b: fly(d, reach, k, 2.4, age + 0.012), w: w * (1 - 0.35 * u), heat: 1 - 0.85 * u ** 1.2, alpha: (1 - u) ** 0.55, color });
  }
  const embers = Math.round(46 * Math.min(2, strength));
  for (let i = 0; i < embers; i++) {
    const d = direction(), reach = size * lerp(0.3, 0.95, rand()), life = lerp(0.5, starburstSec, rand()), u = age / life, w = 0.014 + 0.014 * rand(), flicker = 0.7 + 0.3 * Math.sin(age * 40 * (0.6 + rand()) + rand() * 6);
    if (u < 1) out.push({ a: fly(d, reach, 4.2, 3.2, age - 0.03), b: fly(d, reach, 4.2, 3.2, age), w, heat: 0.7 * (1 - u), alpha: (1 - u) * flicker, color });
  }
  // 过曝的那一团最后画，盖在火星的根上
  if (flash > 0) out.push({ a: at, b: at, w: size * 0.34 * (0.55 + 0.45 * flash), heat: 1, alpha: flash ** 0.7, color, round: true });
  return out;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner; // x 沿长 0 尾 1 头，y 横着 −1～1
attribute vec3 iA;
attribute vec3 iB;
attribute vec4 iLook; // 半宽、热、透明度、是不是圆的
attribute vec3 iColor;
uniform vec2 uNear;
uniform float uHalfHeight;
varying vec2 vAt;
varying vec4 vLook;
varying vec3 vColor;
void main() {
  vec4 a = modelViewMatrix * vec4(iA, 1.0), b = modelViewMatrix * vec4(iB, 1.0);
  float near = min(-a.z, -b.z), fade = smoothstep(uNear.x, uNear.y, near - 0.4 * iLook.x);
  vec2 along = b.xy / max(-b.z, 0.05) - a.xy / max(-a.z, 0.05);
  along = length(along) > 1e-5 ? normalize(along) : vec2(1.0, 0.0);
  float px = iLook.x * projectionMatrix[1][1] * uHalfHeight / max(near, 0.05), grow = px < 1.5 ? 1.5 / max(px, 0.05) : 1.0, w = iLook.x * grow;
  vec4 mv = mix(a, b, corner.x);
  mv.xy += vec2(-along.y, along.x) * corner.y * w + along * (corner.x * 2.0 - 1.0) * w * (iLook.w > 0.5 ? 1.0 : 0.6);
  vAt = corner;
  vLook = iLook;
  vLook.z *= fade / mix(1.0, grow, 0.7);
  vColor = iColor;
  gl_Position = fade > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uBloom;
varying vec2 vAt;
varying vec4 vLook;
varying vec3 vColor;
// 同一个颜色：热的时候近白，凉下去越来越深（自己乘自己），金的就成了橙、红
vec3 burning(float heat) { return pow(max(vColor, vec3(0.012)), vec3(mix(3.0, 0.1, heat))) * mix(0.55, 1.0, smoothstep(0.0, 0.3, heat)); }
void main() {
  #include <logdepthbuf_fragment>
  float t = vAt.x, light, core;
  if (vLook.w > 0.5) {
    float r = length(vec2(t * 2.0 - 1.0, vAt.y));
    if (r >= 1.0) discard;
    light = (1.0 - r) * (1.0 - r) * (1.0 + 0.6 * exp(-r * r * 14.0));
    core = exp(-r * r * 9.0);
  } else {
    float wide = 1.83 * pow(max(t, 1e-3), 0.55) * pow(max(1.0 - t, 1e-3), 0.35), x = vAt.y / max(wide, 0.03);
    light = exp(-x * x * 2.6) * smoothstep(1.0, 0.75, abs(vAt.y));
    core = exp(-x * x * 6.0);
  }
  float a = light * vLook.z;
  if (a < 0.003) discard;
  vec3 c = mix(burning(vLook.y * 0.72), burning(min(1.0, vLook.y * 1.1)), core);
  gl_FragColor = uBloom > 0.0 ? vec4(burning(vLook.y * 0.6) * a * uBloom, 0.0) : vec4(c * a, vLook.w > 0.5 ? a * core * 0.8 : a * 0.85);
}`;

const sizes = { iA: 3, iB: 3, iLook: 4, iColor: 3 } as const;
const viewport = new THREE.Vector4();
const build = (room: number) => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute([0, -1, 1, -1, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of Object.entries(sizes)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * size), size));
  const meshes = [0, 0.16].map((bloom) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { uBloom: { value: bloom }, uNear: { value: new THREE.Vector2(0.5, 1.6) }, uHalfHeight: { value: 540 } }, vertexShader, fragmentShader,
      transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 29;
    if (bloom) mesh.layers.set(bloomLayer);
    mesh.onBeforeRender = (gl) => { gl.getCurrentViewport(viewport); material.uniforms.uHalfHeight!.value = viewport.w / 2; material.uniformsNeedUpdate = true; };
    return mesh;
  });
  return { geometry, meshes };
};

export const Starbursts: React.FC<{ items: readonly Starburst[]; sec: number }> = ({ items, sec }) => {
  const near = useContext(nearFadeContext), streaks = items.flatMap((s) => streaksOf(s, sec)), room = 2 ** Math.ceil(Math.log2(Math.max(256, streaks.length)));
  const { geometry, meshes } = useMemo(() => build(room), [room]);
  useEffect(() => () => { geometry.dispose(); for (const m of meshes) m.material.dispose(); }, [geometry, meshes]);
  const put = (name: keyof typeof sizes, i: number, v: readonly number[]) => (geometry.getAttribute(name).array as Float32Array).set(v, i * sizes[name]);
  streaks.forEach((s, i) => { put('iA', i, s.a); put('iB', i, s.b); put('iLook', i, [s.w, s.heat, s.alpha, s.round ? 1 : 0]); put('iColor', i, s.color); });
  for (const name of Object.keys(sizes)) geometry.getAttribute(name).needsUpdate = true;
  geometry.instanceCount = streaks.length;
  for (const m of meshes) (m.material.uniforms.uNear!.value as THREE.Vector2).set(...(near ?? [0.5, 1.6]));
  return streaks.length ? <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</> : null;
};
