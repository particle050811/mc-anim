// 剑技闪光片 `Flares`（数据形状见 闪光状态.ts）：每种贴图一个实例化网格，一帧一次画完。
// 方片朝镜头：顶点着色器把中心（或两端）投到屏幕，按深度把格换成像素再撑开（同 光片.tsx 的做法，斜着的线也对），Line1 的长轴顺着两端在屏幕上的连线。
// 贴图是夜幕的高清灰度图（不做 sRGB 解码，直接当画面数值）；颜色 × 贴图 × 透明度加在画面上（One, One，不改 alpha），测深度不写深度，不吃雾、不过色调映射。
// 泛光：同一份实例在夜幕泛光那一层（bloomLayer）再画一遍，亮度 × 0.6，四芒星、爆开溢一圈光。接了对数深度。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { png } from '../../../engine/model/贴图.ts';
import starPng from 'asset:贴图/特效/夜幕剑技/Star';
import burstPng from 'asset:贴图/特效/夜幕剑技/Burst01';
import haloPng from 'asset:贴图/特效/夜幕剑技/Halo';
import linePng from 'asset:贴图/特效/夜幕剑技/Line1';
import { bloomLayer } from '../夜幕刀光/共用.tsx';
import type { Flare, FlareTex } from './闪光状态.ts';

const SOURCES: Record<FlareTex, string> = { Star: starPng, Burst01: burstPng, Halo: haloPng, Line1: linePng };
const texCache = new Map<FlareTex, THREE.DataTexture>();
const flareTexture = (name: FlareTex) => {
  let t = texCache.get(name);
  if (t) return t;
  const img = png(SOURCES[name]);
  t = new THREE.DataTexture(img.px, img.w, img.h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.needsUpdate = true;
  texCache.set(name, t);
  return t;
};

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uViewport;
attribute vec2 corner;
attribute vec3 iA;
attribute vec3 iB;
attribute vec4 iColor;
attribute vec3 iMisc; // 半边长、转角、深度往前拉
varying vec2 vUv;
varying vec4 vColor;
vec4 pullToward(vec4 v, float bias) {
  float d = length(v.xyz);
  return vec4(v.xyz - v.xyz / max(d, 1e-6) * min(bias, 0.5 * d), 1.0);
}
void main() {
  vec4 va = modelViewMatrix * vec4(iA, 1.0);
  vec4 vb = modelViewMatrix * vec4(iB, 1.0);
  vec4 ca = projectionMatrix * va;
  vec4 cb = projectionMatrix * vb;
  vec2 pa = (ca.xy / ca.w * 0.5 + 0.5) * uViewport;
  vec2 pb = (cb.xy / cb.w * 0.5 + 0.5) * uViewport;
  float pxPerUnit = projectionMatrix[1][1] / max(-va.z, 1e-4) * 0.5 * uViewport.y;
  float half_ = iMisc.x * pxPerUnit;
  vec2 axis = pb - pa;
  float len = length(axis);
  vec2 dir;
  vec2 perp;
  vec2 c;
  float halfLong;
  if (len > 0.5) {
    dir = axis / len;
    perp = vec2(-dir.y, dir.x);
    c = (pa + pb) * 0.5;
    halfLong = len * 0.5;
  } else {
    float r = iMisc.y;
    dir = vec2(cos(r), sin(r));
    perp = vec2(-dir.y, dir.x);
    c = pa;
    halfLong = half_;
  }
  vec2 px = c + dir * corner.x * halfLong + perp * corner.y * half_;
  vec4 clip = projectionMatrix * pullToward(va, iMisc.z);
  gl_Position = vec4((px / uViewport * 2.0 - 1.0) * clip.w, clip.z, clip.w);
  vUv = corner * 0.5 + 0.5;
  vColor = iColor;
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float uGain;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(map, vUv);
  vec3 c = t.rgb * t.a * vColor.rgb * vColor.a * uGain;
  if (max(c.r, max(c.g, c.b)) < 0.002) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

const viewport = new THREE.Vector4();
const makeMaterial = (tex: THREE.Texture, gain: number) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uViewport: { value: new THREE.Vector2(1, 1) }, uGain: { value: gain } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });

const FlareBatch: React.FC<{ tex: FlareTex; items: readonly Flare[]; renderOrder: number }> = ({ tex, items, renderOrder }) => {
  const count = items.length;
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const built = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geo.setAttribute('iMisc', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    const meshes = [makeMaterial(flareTexture(tex), 1), makeMaterial(flareTexture(tex), 0.6)].map((mat, i) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      if (i === 1) m.layers.set(bloomLayer);
      m.onBeforeRender = (renderer) => {
        renderer.getCurrentViewport(viewport);
        (mat.uniforms.uViewport!.value as THREE.Vector2).set(viewport.z, viewport.w);
      };
      return m;
    });
    return { geo, meshes };
  }, [cap, tex]);
  useEffect(
    () => () => {
      built.geo.dispose();
      for (const m of built.meshes) (m.material as THREE.Material).dispose();
    },
    [built],
  );
  const g = built.geo;
  const a = g.getAttribute('iA') as THREE.InstancedBufferAttribute;
  const b = g.getAttribute('iB') as THREE.InstancedBufferAttribute;
  const color = g.getAttribute('iColor') as THREE.InstancedBufferAttribute;
  const misc = g.getAttribute('iMisc') as THREE.InstancedBufferAttribute;
  items.forEach((it, i) => {
    const end = it.to ?? it.at;
    a.setXYZ(i, ...it.at);
    b.setXYZ(i, ...end);
    color.setXYZW(i, it.color[0], it.color[1], it.color[2], it.alpha);
    misc.setXYZ(i, it.size, it.rot ?? 0, it.bias ?? 0);
  });
  for (const attr of [a, b, color, misc]) attr.needsUpdate = true;
  g.instanceCount = count;
  for (const m of built.meshes) m.renderOrder = renderOrder;
  if (count === 0) return null;
  return (
    <>
      {built.meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
};

const ORDER: FlareTex[] = ['Halo', 'Burst01', 'Line1', 'Star'];
export const Flares: React.FC<{ items: readonly Flare[]; renderOrder?: number }> = ({ items, renderOrder = 31 }) => (
  <>
    {ORDER.map((tex) => {
      const list = items.filter((f) => f.tex === tex && f.alpha > 0.002);
      return <FlareBatch key={tex} tex={tex} items={list} renderOrder={renderOrder} />;
    })}
  </>
);
