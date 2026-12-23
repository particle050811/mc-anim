// 两头尖的火星条和圆的光，一帧里的一批一次画完：星芒、陨石甩下的火星、结界里往上卷的火星都用它。放在场景坐标那层。
// 同一个颜色热的时候近白，凉下去自己乘自己、越来越深（金 → 橙 → 红）。亮的地方盖住背景，粉色教堂前面也看得出是金的；另画一遍进夜幕泛光。
// 贴着镜头的自己淡掉；画布给了 nearFadeContext 就照它的远近。
import React, { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { bloomLayer } from '@库/特效/夜幕刀光/共用.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';

/** 一根火星：尾、头、半宽，heat 1 刚炸出来（近白）、0 快灭了；round 是圆的光，画在 a */
export type Streak = { a: V3; b: V3; w: number; heat: number; alpha: number; color: Rgb; round?: boolean };
export const gold: Rgb = [1, 0.66, 0.2];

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
  // 柔光往白里带一点：几百条叠在一起时金色加金色会冒成柠檬黄
  gl_FragColor = uBloom > 0.0 ? vec4(mix(burning(vLook.w > 0.5 ? vLook.y : vLook.y * 0.6), vec3(1.0), 0.32 * vLook.y) * a * uBloom, 0.0) : vec4(c * a, vLook.w > 0.5 ? a * core * 0.8 : a * 0.85);
}`;

const sizes = { iA: 3, iB: 3, iLook: 4, iColor: 3 } as const;
const viewport = new THREE.Vector4();
const build = (room: number) => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute([0, -1, 1, -1, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of Object.entries(sizes)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * size), size));
  const meshes = [0, 0.09].map((bloom) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { uBloom: { value: bloom }, uNear: { value: new THREE.Vector2(0.5, 1.6) }, uHalfHeight: { value: 540 } }, vertexShader, fragmentShader,
      transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    if (bloom) mesh.layers.set(bloomLayer);
    mesh.onBeforeRender = (gl) => { gl.getCurrentViewport(viewport); material.uniforms.uHalfHeight!.value = viewport.w / 2; material.uniformsNeedUpdate = true; };
    return mesh;
  });
  return { geometry, meshes };
};

/** renderOrder 默认 29：在流光带（26）后面 */
export const Streaks: React.FC<{ items: readonly Streak[]; renderOrder?: number }> = ({ items, renderOrder = 29 }) => {
  const near = useContext(nearFadeContext), room = 2 ** Math.ceil(Math.log2(Math.max(256, items.length)));
  const { geometry, meshes } = useMemo(() => build(room), [room]);
  useEffect(() => () => { geometry.dispose(); for (const m of meshes) m.material.dispose(); }, [geometry, meshes]);
  const put = (name: keyof typeof sizes, i: number, v: readonly number[]) => (geometry.getAttribute(name).array as Float32Array).set(v, i * sizes[name]);
  items.forEach((s, i) => { put('iA', i, s.a); put('iB', i, s.b); put('iLook', i, [s.w, s.heat, s.alpha, s.round ? 1 : 0]); put('iColor', i, s.color); });
  for (const name of Object.keys(sizes)) geometry.getAttribute(name).needsUpdate = true;
  geometry.instanceCount = items.length;
  for (const m of meshes) { m.renderOrder = renderOrder; (m.material.uniforms.uNear!.value as THREE.Vector2).set(...(near ?? [0.5, 1.6])); }
  return items.length ? <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</> : null;
};
