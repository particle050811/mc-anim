// 监守者音爆的过程 `SonicBoomFx`：照 监守者音爆过程计划.ts 的计划画胸口的蓄力光、往里收的光环和能量线、出手的亮芯、出手和打中的闪光、打中的火花和亮线火星（光片）、
// 闪光外面的柔光（泛光光片，要画布上挂着 NightfallBloom）、原版 sonic_boom 贴图的环（下面的 BoomSprites）、吸进胸口的尘、往上飘又崩开的细碎、打中扬的尘（烟尘团）。
// 放在场景那层（场景坐标）。扭曲交给画布上的 ShockDistortion：shocks={sonicBoomShocksAt(plan, 胸口)}、tubes={[plan.tube]}；震屏 plan.impacts 交给机位；
// 动态光 sonicBoomLights(plan, 秒, 胸口) 交给画布的 fxLights；轰出的沟 plan.breakEvents 并进画布那份崩碎计划。
// 胸口跟着动作走：wardenChest(监守者这一刻的 WardenFrame) 取身子方盒正面前方一点（库/生物/监守者.tsx 的 wardenBodyPinAt，跟着音爆的后仰、前送），传给 chest。
// 环的贴图和原版粒子同一张图集（原版粒子.tsx 的 vanillaParticleAtlas），满亮、镂空、吃雾、过色调映射，和 VanillaParticles 一样。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../../engine/core/坐标.ts';
import { wardenBodyPinAt, type WardenFrame } from '../生物/监守者.tsx';
import { GlowQuads } from './光片.tsx';
import { BloomGlowQuads } from './泛光光片.tsx';
import { hitSparksGlows } from './命中火花状态.ts';
import { sonicBoomBloom, sonicBoomGlows, sonicBoomSprites, type BoomSprite, type SonicBoomFxPlan } from './监守者音爆过程计划.ts';
import { vanillaParticleAtlas } from './原版粒子.tsx';
import { DustPuffs } from './烟尘团.tsx';

/** 监守者胸口前方 forward 格（身子坐标里：方盒正面 z = −4 像素，往上 3 像素约是原版音爆起点 1.6 格高），跟着这一刻的姿势走 */
export const wardenChest = (frame: WardenFrame, forward = 0.5): V3 => wardenBodyPinAt(frame, { p: [0, -3, -4 - forward * 16], dir: [0, 0, -1] }).p;

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner;
attribute vec3 iCenter;
attribute vec4 iAxis;
attribute vec4 iUv;
attribute vec4 iColor;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = vec2(mix(iUv.x, iUv.z, corner.x * 0.5 + 0.5), mix(iUv.w, iUv.y, corner.y * 0.5 + 0.5));
  vColor = iColor;
  float half_ = iAxis.w;
  vec4 mvPosition;
  if (dot(iAxis.xyz, iAxis.xyz) < 0.5) {
    mvPosition = modelViewMatrix * vec4(iCenter, 1.0);
    mvPosition.xy += corner * half_;
  } else {
    vec3 n = normalize(iAxis.xyz);
    vec3 ref = abs(n.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec3 u = normalize(cross(n, ref));
    vec3 v = cross(n, u);
    mvPosition = modelViewMatrix * vec4(iCenter + (u * corner.x + v * corner.y) * half_, 1.0);
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  #include <logdepthbuf_fragment>
  vec4 c = texture2D(map, vUv) * vColor;
  if (c.a < 0.1) discard;
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** 原版 sonic_boom 贴图：朝镜头的（同原版）或平面垂直于线的环 */
export const BoomSprites: React.FC<{ items: readonly BoomSprite[]; dir: V3 }> = ({ items, dir }) => {
  const count = items.length;
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const { mesh, geo } = useMemo(() => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    geometry.setAttribute('iAxis', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geometry.setAttribute('iUv', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geometry.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: true,
      side: THREE.DoubleSide,
    });
    const instMesh = new THREE.Mesh(geometry, material);
    instMesh.frustumCulled = false;
    return { mesh: instMesh, geo: geometry };
  }, [cap]);
  useEffect(
    () => () => {
      geo.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [geo, mesh],
  );
  (mesh.material as THREE.ShaderMaterial).uniforms.map!.value = vanillaParticleAtlas.tex;
  const center = geo.getAttribute('iCenter') as THREE.InstancedBufferAttribute;
  const axis = geo.getAttribute('iAxis') as THREE.InstancedBufferAttribute;
  const uv = geo.getAttribute('iUv') as THREE.InstancedBufferAttribute;
  const color = geo.getAttribute('iColor') as THREE.InstancedBufferAttribute;
  items.forEach((it, i) => {
    const rect = vanillaParticleAtlas.uv[`sonic_boom_${it.frame}`]!;
    const g = s2l(it.gray);
    center.setXYZ(i, it.p[0], it.p[1], it.p[2]);
    if (it.facing === 'beam') axis.setXYZW(i, dir[0], dir[1], dir[2], it.half);
    else axis.setXYZW(i, 0, 0, 0, it.half);
    uv.setXYZW(i, rect[0], rect[1], rect[2], rect[3]);
    color.setXYZW(i, g, g, g, 1);
  });
  for (const attr of [center, axis, uv, color]) attr.needsUpdate = true;
  geo.instanceCount = count;
  return count > 0 ? <primitive object={mesh} /> : null;
};

/** sec：和计划同一个钟；chest：这一秒的胸口（不给用 plan.origin）；ringFacing：线上的环朝哪（'beam' 垂直于线，'camera' 朝镜头同原版） */
export const SonicBoomFx: React.FC<{ plan: SonicBoomFxPlan; sec: number; chest?: V3; ringFacing?: 'beam' | 'camera' }> = ({ plan, sec, chest, ringFacing = 'beam' }) => {
  const at = chest ?? plan.origin;
  return (
    <>
      <BoomSprites items={sonicBoomSprites(plan, sec, at, ringFacing)} dir={plan.dir} />
      <DustPuffs puffs={plan.puffs} sec={sec} />
      <GlowQuads items={[...sonicBoomGlows(plan, sec, at), ...hitSparksGlows(plan.sparks, sec)]} />
      <BloomGlowQuads items={sonicBoomBloom(plan, sec, at)} />
    </>
  );
};
