// 光片 `GlowQuads`：亮点、亮线、亮环一次画完（命中火花、爆炸闪光、音爆胸口的光都用它），数据形状见 命中火花状态.ts 的 GlowItem（场景坐标，放在场景那层 group 里）。
// 画法：每片一个四边形，顶点着色器把两端投到屏幕、按各自的深度换成像素半径再撑开；片元按 gl_FragCoord 到这段线的距离算 (1 − r²)² 的软边（两头圆，半径沿线插）。
//   这样斜着朝镜头的亮线也是对的；半径不到 0.75 像素时按 0.75 画、亮度按面积折掉，远处不闪不断。
// 颜色是 sRGB 数值，直接加在画面上（One, One，不改 alpha），不过色调映射、不吃雾，同夜幕刀光的泛光在画面数值上算。测深度、不写深度，按 bias 往镜头拉近了再测。
// 接了对数深度（同 粒子面片.tsx）。望远（.agents/memory/代码/望远.md）下半径跟着投影走，像素是望远后的。
// nearFade（可不给，不给和原来一样）：[起, 止] 格，一片光两头里离镜头近的那头（视深）不到 起 就不画、到 止 画全。跟拍飞行物时尾迹从镜头身边、身后穿过去，
//   一头在镜头后面的光片按原样投会撑成整屏（半径按视深倒数算）：这种只能整片不画。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { trialOff } from '../../engine/core/试看.ts';
import type { GlowItem } from './命中火花状态.ts';

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uViewport;
uniform vec2 uNear;
attribute vec2 corner;
attribute vec3 iA;
attribute vec3 iB;
attribute vec4 iColor;
attribute vec4 iMisc;
varying vec4 vEnds;
varying vec2 vRadii;
varying vec4 vColor;
varying vec2 vMisc;
vec4 pullToward(vec4 v, float bias) {
  float d = length(v.xyz);
  return vec4(v.xyz - v.xyz / max(d, 1e-6) * min(bias, 0.5 * d), 1.0);
}
void main() {
  // 位置、半径按原处算；深度按往镜头拉近 bias 以后的算（沿视线挪，投到屏幕上的位置不变）
  vec4 va = modelViewMatrix * vec4(iA, 1.0);
  vec4 vb = modelViewMatrix * vec4(iB, 1.0);
  vec4 ca = projectionMatrix * va;
  vec4 cb = projectionMatrix * vb;
  vec4 da = projectionMatrix * pullToward(va, iMisc.w);
  vec4 db = projectionMatrix * pullToward(vb, iMisc.w);
  vec2 pa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport;
  vec2 pb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float ra = iMisc.x * projectionMatrix[1][1] / max(-va.z, 1e-4) * 0.5 * uViewport.y;
  float rb = iMisc.x * projectionMatrix[1][1] / max(-vb.z, 1e-4) * 0.5 * uViewport.y;
  float rMin = min(ra, rb);
  float fade = rMin < 0.75 ? max(rMin, 1e-3) / 0.75 : 1.0;
  float near = uNear.y > 0.0 ? smoothstep(uNear.x, uNear.y, min(-va.z, -vb.z)) : 1.0;
  ra = max(ra, 0.75);
  rb = max(rb, 0.75);
  vec2 axis = pb - pa;
  float axisLen = length(axis);
  vec2 dir = axisLen > 1e-3 ? axis / axisLen : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  bool atA = corner.x < 0.0;
  vec4 clip = atA ? da : db;
  float r = atA ? ra : rb;
  vec2 px = (atA ? pa : pb) + (dir * corner.x + perp * corner.y) * r * 1.02;
  gl_Position = near > 0.0 ? vec4((px / uViewport * 2.0 - 1.0) * clip.w, clip.z, clip.w) : vec4(2.0, 2.0, 2.0, 1.0);
  vEnds = vec4(pa, pb);
  vRadii = vec2(ra, rb);
  vColor = vec4(iColor.rgb, iColor.a * fade * near);
  vMisc = iMisc.yz;
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vEnds;
varying vec2 vRadii;
varying vec4 vColor;
varying vec2 vMisc;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = gl_FragCoord.xy;
  vec2 a = vEnds.xy;
  vec2 ab = vEnds.zw - a;
  float l2 = dot(ab, ab);
  float t = l2 > 1e-6 ? clamp(dot(p - a, ab) / l2, 0.0, 1.0) : 0.0;
  float q = length(p - (a + ab * t)) / mix(vRadii.x, vRadii.y, t);
  float f;
  if (vMisc.y > 0.5) {
    float x = (q - 0.8) / 0.2;
    f = abs(x) < 1.0 ? (1.0 - x * x) * (1.0 - x * x) : 0.0;
  } else {
    f = q < 1.0 ? (1.0 - q * q) * (1.0 - q * q) : 0.0;
  }
  if (f <= 0.0) discard;
  vec3 c = mix(vColor.rgb, vec3(1.0), vMisc.x * f * f);
  gl_FragColor = vec4(c * f * vColor.a, 0.0);
}`;

const viewport = new THREE.Vector4();

/** items：这一帧要画的光片（场景坐标）；renderOrder 默认 30（在别的半透明东西后面画）；layer 默认 0（主画面），给夜幕泛光的层号就只进泛光那一路（夜幕刀光/共用.tsx 的 bloomLayer）；nearFade 见文件头 */
export const GlowQuads: React.FC<{ items: readonly GlowItem[]; renderOrder?: number; layer?: number; nearFade?: readonly [number, number] }> = ({ items, renderOrder = 30, layer = 0, nearFade }) => {
  const count = items.length;
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const { mesh, geo } = useMemo(() => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    geometry.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    geometry.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geometry.setAttribute('iMisc', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    const material = new THREE.ShaderMaterial({
      uniforms: { uViewport: { value: new THREE.Vector2(1, 1) }, uNear: { value: new THREE.Vector2(0, 0) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const instMesh = new THREE.Mesh(geometry, material);
    instMesh.frustumCulled = false;
    // gl_FragCoord 对的是当前画进去的那张图：每次画之前取当前视口
    instMesh.onBeforeRender = (renderer) => {
      renderer.getCurrentViewport(viewport);
      (material.uniforms.uViewport!.value as THREE.Vector2).set(viewport.z, viewport.w);
    };
    return { mesh: instMesh, geo: geometry };
  }, [cap]);
  useEffect(
    () => () => {
      geo.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [geo, mesh],
  );
  mesh.renderOrder = renderOrder;
  mesh.layers.set(layer);
  ((mesh.material as THREE.ShaderMaterial).uniforms.uNear!.value as THREE.Vector2).set(nearFade?.[0] ?? 0, nearFade?.[1] ?? 0);
  const a = geo.getAttribute('iA') as THREE.InstancedBufferAttribute;
  const b = geo.getAttribute('iB') as THREE.InstancedBufferAttribute;
  const color = geo.getAttribute('iColor') as THREE.InstancedBufferAttribute;
  const misc = geo.getAttribute('iMisc') as THREE.InstancedBufferAttribute;
  items.forEach((it, i) => {
    const end = it.b ?? it.a;
    a.setXYZ(i, it.a[0], it.a[1], it.a[2]);
    b.setXYZ(i, end[0], end[1], end[2]);
    color.setXYZW(i, it.color[0], it.color[1], it.color[2], it.alpha);
    misc.setXYZW(i, it.w, it.hot ?? 0, it.shape === 'ring' ? 1 : 0, it.bias ?? 0);
  });
  for (const attr of [a, b, color, misc]) attr.needsUpdate = true;
  geo.instanceCount = count;
  return count > 0 && !trialOff('光片') ? <primitive object={mesh} /> : null;
};
