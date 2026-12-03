// 月牙刀光的画 `CrescentMeshes`：斩击弧、刀气、次元斩的风月牙都用它（样子见 斩击弧状态.ts 的 CrescentFrame），一帧所有月牙一个实例化网格、一次画完。
// 网格：弧向 128 段 × 径向 4 段的格子，顶点着色器按实例的环心、平面基、内外半径、弧尾弧头角把格子摆成两头尖的月牙（中间最宽 = band × 外半径）。
// 片元：拔刀剑 slash.png 的横条纹（u 沿弧、v 沿半径，照 SlashEffectRenderer 的 uv：外沿 v = 1、内沿 1 − 0.1875，再加 scroll 滚动，贴图平铺）× 刀色当弧身，
//   越近外沿、越近弧头越亮；外沿一道锐利白边（宽度占弧带 6%）。混合照模组 LIGHTNING_ADDITIVE：加在画面上（One, One，乘过透明度），不写深度、两面都画、不吃雾、不过色调映射。
// 泛光：同一份实例再画一遍到夜幕泛光那一层（bloomLayer），只给亮边和一点弧身，alpha 不写（泛光合成按 alpha 混背景，0 就只加光晕）。
// 接了对数深度（同 光片.tsx）。坐标：场景坐标（放在 Z 朝上的那层组里）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { png } from '../../../engine/model/贴图.ts';
import slashPng from 'asset:贴图/特效/拔刀剑剑技/斩击环';
import { bloomLayer } from '../夜幕刀光/共用.tsx';
import type { CrescentFrame } from './斩击弧状态.ts';

const SEG_A = 128;
const SEG_S = 4;

let texCache: THREE.DataTexture | null = null;
const slashTexture = () => {
  if (texCache) return texCache;
  const img = png(slashPng);
  const t = new THREE.DataTexture(img.px, img.w, img.h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.needsUpdate = true;
  return (texCache = t);
};

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 grid;
attribute vec3 iCenter;
attribute vec3 iE1;
attribute vec3 iE2;
attribute vec4 iShape; // 外半径、弧带比例、弧尾角、弧头角
attribute vec4 iLook;  // 透明度、贴图滚动、亮边倍数、两头尖程度
attribute vec3 iColor;
varying vec2 vGrid;
varying vec4 vLook;
varying vec3 vColor;
void main() {
  float a = grid.x;
  float s = grid.y;
  float ang = mix(iShape.z, iShape.w, a);
  float taper = mix(1.0, pow(max(sin(3.14159265 * a), 0.0), 0.6), iLook.w);
  float r = iShape.x * (1.0 - iShape.y * taper * (1.0 - s));
  vec3 p = iCenter + r * (cos(ang) * iE1 + sin(ang) * iE2);
  vGrid = grid;
  vLook = iLook;
  vColor = iColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float uBodyGain;
uniform float uRimGain;
varying vec2 vGrid;
varying vec4 vLook;
varying vec3 vColor;
void main() {
  #include <logdepthbuf_fragment>
  float a = vGrid.x;
  float s = vGrid.y;
  vec2 uv = vec2(0.06 + 0.88 * a, 1.0 - 0.1875 * (1.0 - s) + vLook.y);
  float streak = texture2D(map, uv).r;
  float ends = smoothstep(0.0, 0.05, a) * (1.0 - smoothstep(0.985, 1.0, a));
  float inner = smoothstep(0.0, 0.35, s);
  float body = streak * inner * (0.18 + 0.82 * s * s) * (0.12 + 0.88 * pow(a, 1.3));
  float rimX = (1.0 - s) / 0.06;
  float rim = exp(-rimX * rimX) * (0.3 + 0.7 * a) * vLook.z;
  vec3 c = vColor * body * 1.35 * uBodyGain + mix(vColor, vec3(1.0), 0.82) * rim * uRimGain;
  c *= vLook.x * ends;
  if (max(c.r, max(c.g, c.b)) < 0.002) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

const makeGeometry = (cap: number) => {
  const g = new THREE.InstancedBufferGeometry();
  const grid: number[] = [];
  const pos: number[] = [];
  for (let i = 0; i <= SEG_A; i++)
    for (let j = 0; j <= SEG_S; j++) {
      grid.push(i / SEG_A, j / SEG_S);
      pos.push(0, 0, 0);
    }
  const idx: number[] = [];
  const row = SEG_S + 1;
  for (let i = 0; i < SEG_A; i++)
    for (let j = 0; j < SEG_S; j++) {
      const v = i * row + j;
      idx.push(v, v + row, v + 1, v + 1, v + row, v + row + 1);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('grid', new THREE.Float32BufferAttribute(grid, 2));
  g.setIndex(idx);
  const inst = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
  g.setAttribute('iCenter', inst(3));
  g.setAttribute('iE1', inst(3));
  g.setAttribute('iE2', inst(3));
  g.setAttribute('iShape', inst(4));
  g.setAttribute('iLook', inst(4));
  g.setAttribute('iColor', inst(3));
  return g;
};

const makeMaterial = (bodyGain: number, rimGain: number) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: slashTexture() }, uBodyGain: { value: bodyGain }, uRimGain: { value: rimGain } },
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

/** 泛光那一份的亮度（弧身、亮边）：亮边溢一圈光，弧身只带一点 */
export const CRESCENT_BLOOM = { body: 0.25, rim: 0.7 };

export const CrescentMeshes: React.FC<{ frames: readonly CrescentFrame[]; renderOrder?: number; bloom?: boolean }> = ({ frames, renderOrder = 28, bloom = true }) => {
  const count = frames.length;
  const cap = Math.max(8, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const built = useMemo(() => {
    const geo = makeGeometry(cap);
    const main = new THREE.Mesh(geo, makeMaterial(1, 1));
    main.frustumCulled = false;
    const glow = new THREE.Mesh(geo, makeMaterial(CRESCENT_BLOOM.body, CRESCENT_BLOOM.rim));
    glow.frustumCulled = false;
    glow.layers.set(bloomLayer);
    return { geo, main, glow };
  }, [cap]);
  useEffect(
    () => () => {
      built.geo.dispose();
      (built.main.material as THREE.Material).dispose();
      (built.glow.material as THREE.Material).dispose();
    },
    [built],
  );
  built.main.renderOrder = renderOrder;
  built.glow.renderOrder = renderOrder;
  const g = built.geo;
  const at = (name: string) => g.getAttribute(name) as THREE.InstancedBufferAttribute;
  const [c, e1, e2, shape, look, color] = ['iCenter', 'iE1', 'iE2', 'iShape', 'iLook', 'iColor'].map(at) as THREE.InstancedBufferAttribute[];
  frames.forEach((f, i) => {
    c!.setXYZ(i, ...f.center);
    e1!.setXYZ(i, ...f.e1);
    e2!.setXYZ(i, ...f.e2);
    shape!.setXYZW(i, f.rOut, f.band, f.a0, f.a1);
    look!.setXYZW(i, f.alpha, f.scroll, f.rim, f.taper ?? 1);
    color!.setXYZ(i, ...f.color);
  });
  for (const attr of [c, e1, e2, shape, look, color]) attr!.needsUpdate = true;
  g.instanceCount = count;
  if (count === 0) return null;
  return (
    <>
      <primitive object={built.main} />
      {bloom && <primitive object={built.glow} />}
    </>
  );
};
