// 烟尘团 `DustPuffs`：烟尘计划.ts 的一批烟尘团（火球、黑烟、尘柱、尘浪、尘墙），一次画完。放在场景坐标那层（Z 朝上）。
// 画法：朝镜头的方片，贴图是开头一次按种子生成的四张软边噪声团（2×2 一张图，R 浓度、G 芯），方片绕视线转、贴图跟着转。
// 受场景灯（ShaderMaterial lights，循环照 three 的 unroll_loop 展开，循环体里的局部变量再套一层花括号，展开后才不重名）：环境光、半球光、方向光、点光源都算，法线当一个球面（方片中心朝镜头鼓），包着照（背光面也有一半），
//   所以夜视灯压暗（黑暗效果）时尘一起暗，爆炸、音爆的动态光（动态光.tsx）照得亮尘；火（heat）是自发光，不吃灯。色调映射、雾和别的材质同一套。
// 半透明（预乘 alpha），不写深度；每帧画之前按离镜头远近从远到近排一遍（onBeforeRender 里，拿的是这一帧真正的镜头，震屏也算进去）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32, smoothstep01 } from '../../engine/core/数学.ts';
import { puffsAt, type Puff, type PuffState } from './烟尘计划.ts';

export { Puff, PuffState, puffAt, puffsAt, puffsEndSec, dustColors, fireballPuffs, dustColumn, dustRing, dustJet, dustWalls, suctionDust } from './烟尘计划.ts';

// ---------- 贴图：四张软边噪声团 ----------
const CELL = 128;
const makeAtlas = () => {
  const W = CELL * 2;
  const px = new Uint8Array(W * W * 4);
  for (let variant = 0; variant < 4; variant++) {
    const rand = mulberry32(5813 + variant * 97);
    // 值噪声：一张 16×16 的随机格，四周绕回
    const G = 16;
    const grid = Float32Array.from({ length: G * G }, () => rand());
    const vnoise = (x: number, y: number) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const fx = smoothstep01(x - xi), fy = smoothstep01(y - yi);
      const at = (i: number, j: number) => grid[(((j % G) + G) % G) * G + (((i % G) + G) % G)]!;
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const fbm = (x: number, y: number) => (vnoise(x * 3, y * 3) * 0.5 + vnoise(x * 6 + 7, y * 6 + 3) * 0.3 + vnoise(x * 12 + 1, y * 12 + 9) * 0.2);
    // 十几个大小不一的高斯团叠成菜花样的一团，再乘一层高频噪声：边上一个个小鼓包，着色器里按浓度的梯度打亮上沿、压暗下沿
    const lobes = Array.from({ length: 12 + variant * 3 }, (_, i) => {
      const a = rand() * Math.PI * 2, d = (i < 4 ? 0.2 : 0.5) * Math.sqrt(rand());
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: (i < 4 ? 0.3 : 0.14) + (i < 4 ? 0.12 : 0.12) * rand(), w: 0.6 + 0.4 * rand() };
    });
    const ox = (variant % 2) * CELL, oy = Math.floor(variant / 2) * CELL;
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const u = ((x + 0.5) / CELL) * 2 - 1, w = ((y + 0.5) / CELL) * 2 - 1;
        let d = 0;
        for (const l of lobes) d += l.w * Math.exp(-((u - l.x) ** 2 + (w - l.y) ** 2) / (l.r * l.r));
        d = 1 - Math.exp(-1.6 * d);
        const n = fbm((u + 1) * 0.5 * 2.6 + variant, (w + 1) * 0.5 * 2.6);
        const r = Math.hypot(u, w);
        const edge = r >= 1 ? 0 : r <= 0.78 ? 1 : smoothstep01((1 - r) / 0.22);
        const dens = Math.min(1, Math.max(0, d * (0.35 + 0.95 * n) * edge));
        const i = ((oy + y) * W + ox + x) * 4;
        px[i] = Math.round(dens * 255);
        px[i + 1] = Math.round(Math.min(1, dens ** 1.8 * 1.35) * 255);
        px[i + 2] = 0;
        px[i + 3] = 255;
      }
  }
  const tex = new THREE.DataTexture(px, W, W, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
};
let atlas: THREE.DataTexture | null = null;
const puffAtlas = () => (atlas ??= makeAtlas());

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner;
attribute vec4 iCenter;
attribute vec4 iColor;
attribute vec3 iMisc;
varying vec2 vUv;
varying vec2 vOff;
varying vec4 vColor;
varying float vHeat;
varying float vAngle;
varying vec3 vViewPos;
void main() {
  float c = cos(iMisc.x), s = sin(iMisc.x);
  vAngle = iMisc.x;
  vec2 rc = vec2(corner.x * c - corner.y * s, corner.x * s + corner.y * c);
  vec2 cell = vec2(mod(iMisc.y, 2.0), floor(iMisc.y / 2.0)) * 0.5;
  vUv = cell + (corner * 0.5 + 0.5) * 0.5;
  vOff = rc;
  vColor = iColor;
  vHeat = iMisc.z;
  vec4 mvPosition = modelViewMatrix * vec4(iCenter.xyz, 1.0);
  mvPosition.xy += rc * iCenter.w;
  vViewPos = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <lights_pars_begin>
uniform sampler2D map;
varying vec2 vUv;
varying vec2 vOff;
varying vec4 vColor;
varying float vHeat;
varying float vAngle;
varying vec3 vViewPos;
// 热度 → 自发光（线性）：1 白黄、0.5 橙、0.2 暗红
vec3 heatColor(float h) {
  return vec3(9.0, 5.2, 2.2) * h * h * h + vec3(1.4, 0.42, 0.06) * h;
}
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(map, vUv);
  float a = smoothstep(0.1, 0.5, t.r) * vColor.a;
  if (a < 0.004) discard;
  // 浓度沿画面「上」的梯度：鼓包上沿亮、下沿暗（贴图跟着方片转，取样方向反着转回来）
  vec2 upT = vec2(sin(vAngle), cos(vAngle)) * 0.012;
  float emb = texture2D(map, vUv - upT).r - texture2D(map, vUv + upT).r;
  float relief = clamp(0.8 + 5.0 * emb, 0.45, 1.3);
  vec3 n = normalize(vec3(vOff, sqrt(max(0.05, 1.0 - dot(vOff, vOff)))));
  vec3 irr = getAmbientLightIrradiance(ambientLightColor);
  #if NUM_HEMI_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
    irr += getHemisphereLightIrradiance( hemisphereLights[ i ], n );
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_DIR_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    irr += directionalLights[ i ].color * ( 0.35 + 0.65 * max( 0.0, dot( n, directionalLights[ i ].direction ) ) );
  }
  #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHTS > 0
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    {
      vec3 l = pointLights[ i ].position - vViewPos;
      float d = length( l );
      irr += pointLights[ i ].color * getDistanceAttenuation( d, pointLights[ i ].distance, pointLights[ i ].decay ) * ( 0.45 + 0.55 * max( 0.0, dot( n, l / max( d, 1e-4 ) ) ) );
    }
  }
  #pragma unroll_loop_end
  #endif
  vec3 col = vColor.rgb * irr * RECIPROCAL_PI * mix(1.0, 0.7, t.g) * relief;
  col += heatColor(vHeat) * (0.3 + 0.7 * t.g);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

const s2l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const camLocal = new THREE.Vector3();

/** puffs：出生表（烟尘计划.ts）；sec：和出生表同一个钟。renderOrder 默认 20（光片 30 在它后面加上去） */
export const DustPuffs: React.FC<{ puffs: readonly Puff[]; sec: number; renderOrder?: number }> = ({ puffs, sec, renderOrder = 20 }) => {
  const states = useMemo(() => puffsAt(puffs, sec), [puffs, sec]);
  const count = states.length;
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, count))));
  const { mesh, geo } = useMemo(() => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('iCenter', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geometry.setAttribute('iColor', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
    geometry.setAttribute('iMisc', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      lights: true,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const instMesh = new THREE.Mesh(geometry, material);
    instMesh.frustumCulled = false;
    // 画之前按这一帧的镜头从远到近排、写进实例属性
    instMesh.onBeforeRender = (_r, _s, camera) => {
      const list = instMesh.userData.states as PuffState[] | undefined;
      if (!list?.length) return;
      instMesh.updateWorldMatrix(true, false);
      camLocal.setFromMatrixPosition(camera.matrixWorld);
      instMesh.worldToLocal(camLocal);
      const order = list.map((_, i) => i);
      const dist = list.map((s) => (s.p[0] - camLocal.x) ** 2 + (s.p[1] - camLocal.y) ** 2 + (s.p[2] - camLocal.z) ** 2);
      order.sort((a, b) => dist[b]! - dist[a]! || a - b);
      const center = geometry.getAttribute('iCenter') as THREE.InstancedBufferAttribute;
      const color = geometry.getAttribute('iColor') as THREE.InstancedBufferAttribute;
      const misc = geometry.getAttribute('iMisc') as THREE.InstancedBufferAttribute;
      order.forEach((k, i) => {
        const s = list[k]!;
        center.setXYZW(i, s.p[0], s.p[1], s.p[2], s.r);
        color.setXYZW(i, s2l(s.color[0]), s2l(s.color[1]), s2l(s.color[2]), s.alpha);
        misc.setXYZ(i, s.angle, s.tex, s.heat);
      });
      center.needsUpdate = color.needsUpdate = misc.needsUpdate = true;
      geometry.instanceCount = list.length;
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
  (mesh.material as THREE.ShaderMaterial).uniforms.map!.value = puffAtlas();
  mesh.userData.states = states;
  mesh.renderOrder = renderOrder;
  geo.instanceCount = count;
  return count > 0 ? <primitive object={mesh} /> : null;
};
