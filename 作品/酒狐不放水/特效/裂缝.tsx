// 裂缝 `Rifts`：画 裂缝项.ts 的每一道，放在场景坐标那层。
// 洞底是一块写深度的近黑圆片，挡住后面的东西；亮环、旋臂、薄雾是盖在它上面的一整张面，在片元里照极坐标沿螺线铺笔触（笔触图.ts，和流光同一张纹）；星点、花瓣和灰另画。
// 洞里近黑，不铺星空：那是后面锻刀、世界斩的主角。镜头凑近的那道给 beyond，里头才有几点很远的星和一丝蓝雾。东西进出洞面要切齐，见 切齐.tsx。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { assetDir } from '@engine/core/资产目录.ts';
import { pngDir } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { bloomLayer } from '@库/特效/夜幕刀光/共用.tsx';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import { vMad } from '@库/特效/向量.ts';
import cherry0 from 'asset:贴图/粒子/樱花/cherry_0';
import cherry1 from 'asset:贴图/粒子/樱花/cherry_1';
import cherry2 from 'asset:贴图/粒子/樱花/cherry_2';
import cherry3 from 'asset:贴图/粒子/樱花/cherry_3';
import cherry4 from 'asset:贴图/粒子/樱花/cherry_4';
import cherry5 from 'asset:贴图/粒子/樱花/cherry_5';
import cherry6 from 'asset:贴图/粒子/樱花/cherry_6';
import cherry7 from 'asset:贴图/粒子/樱花/cherry_7';
import cherry8 from 'asset:贴图/粒子/樱花/cherry_8';
import cherry9 from 'asset:贴图/粒子/樱花/cherry_9';
import cherry10 from 'asset:贴图/粒子/樱花/cherry_10';
import cherry11 from 'asset:贴图/粒子/樱花/cherry_11';
import { StreamRibbons, strokeTexture } from './流光.tsx';
import type { Ribbon } from './流光项.ts';
import type { Hue } from './斩光.ts';
import { Band } from './逐帧件.ts';
import { petalFrames, riftAxes, riftFlakes, riftHeart, riftShape, riftStars, type Flake, type Rift } from './裂缝项.ts';

// ── 亮环、旋臂、薄雾 ──
/** 那张面铺到洞口的几倍远 */
const spread = 2.95;
/** 洞底近黑；从外到里：薄雾两层、旋臂、环身、环芯、最亮的几缕 */
const tones = { hole: '#02030f', rim: '#1e348a', far: '#02144b', mist: '#0c2578', arm: '#2d60e2', body: '#4f8cf4', core: '#8ad4fc', hot: '#dff4ff' } as const;
const vec3 = (hex: string) => `vec3(${hexRgb(hex).map((v) => v.toFixed(4)).join(', ')})`;

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt;
varying vec3 vRay;
void main() {
  vAt = position.xy * ${spread.toFixed(2)};
  // 视线朝哪，按洞面自己的三根轴
  vec3 ray = (modelMatrix * vec4(vAt, 0.0, 1.0)).xyz - cameraPosition;
  vRay = vec3(dot(ray, normalize(modelMatrix[0].xyz)), dot(ray, normalize(modelMatrix[1].xyz)), dot(ray, normalize(modelMatrix[2].xyz)));
  vec4 mv = modelViewMatrix * vec4(vAt, 0.0, 1.0);
  // 沿视线往镜头挪一点点：画面上的位置不变，不和洞底抢深度，从背面看也一样
  float far = length(mv.xyz);
  mv.xyz *= 1.0 - min(0.015, 0.2 * far) / far;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform float uTurn;  // 顺时针转过几圈
uniform float uHaze;
uniform float uFlare;
uniform float uFine;  // 笔触密几倍：洞大了一笔不跟着变粗
uniform float uSeed;
uniform float uBloom; // 0 = 主画面；大于 0 = 泛光那一遍，亮度乘几成
uniform float uBeyond; // 洞那边的星和蓝雾露几成
uniform float uAge;
varying vec2 vAt;
varying vec3 vRay;
const float tau = 6.2831853;
float bell(float x, float w) { x /= w; return exp(-x * x); }
vec2 polar, alongX, alongY; // 转到几圈、半径的对数，和它们在画面上的变化
// 沿着螺线铺一层笔触：绕一圈铺 n 张、爬 climb 张（整数，转回来接得上），半径每大 e 倍铺 rows 张；越转越往里走
vec4 laid(float n, float climb, float rows, float speed, vec2 off, float push) {
  float a = polar.x + uTurn * speed;
  return textureGrad(map, vec2(n * a, rows * (polar.y + push) + climb * a) + off, vec2(n * alongX.x, rows * alongX.y + climb * alongX.x), vec2(n * alongY.x, rows * alongY.y + climb * alongY.x));
}
vec3 painted(float heat) {
  vec3 c = mix(${vec3(tones.mist)}, ${vec3(tones.arm)}, smoothstep(0.02, 0.3, heat));
  c = mix(c, ${vec3(tones.body)}, smoothstep(0.26, 0.6, heat));
  c = mix(c, ${vec3(tones.core)}, smoothstep(0.6, 1.0, heat));
  return mix(c, ${vec3(tones.hot)}, smoothstep(1.0, 1.55, heat));
}
vec3 dice(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float smoke(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float sum = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 corner = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1.0 - f, f, corner);
    sum += w.x * w.y * w.z * dice(i + corner).x;
  }
  return sum;
}
// 四层叠起来，每层换个方向：只叠不转的话，格子的横竖会露成直角的折线
const mat3 tumble = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float cloud(vec3 p) {
  float sum = 0.0, w = 0.5;
  for (int i = 0; i < 4; i++) { p = tumble * p * 2.03 + 11.7; sum += w * smoke(p); w *= 0.5; }
  return sum;
}
// 洞那边：很远的星，再有一丝蓝雾。只看视线朝哪，算无穷远：镜头一挪，洞口动、它们不动，才像隔着一个口子看进去
vec3 beyond() {
  vec3 d = normalize(vRay), a = abs(d), sum = vec3(0.0);
  float dot1 = 0.75 * length(fwidth(d));
  // 方向摊到方盒子的一面上，再打格子撒星
  vec2 flat2 = a.z > max(a.x, a.y) ? d.xy / a.z : a.x > a.y ? d.yz / a.x : d.zx / a.y;
  for (int i = 0; i < 2; i++) {
    float k = float(i), cell = 0.034 + 0.03 * k;
    vec2 p = flat2 / cell + 17.0 * (uSeed + k), id = floor(p);
    vec3 b = dice(vec3(id + 40.0, 3.0 + k)), c = dice(vec3(id + 90.0, 9.0 + k));
    float bright = pow(c.y, 5.0), w = max(0.0007 + 0.0011 * bright, dot1), lit = step(b.z, 0.42) * (0.3 + 1.1 * bright) * (0.82 + 0.18 * sin(uAge * (3.0 + 5.0 * c.z) + 40.0 * c.x));
    vec2 off = (p - id - 0.15 - 0.7 * b.xy) * cell / w;
    sum += mix(vec3(0.42, 0.64, 1.0), vec3(0.88, 0.95, 1.0), c.z) * lit * exp(-dot(off, off));
  }
  vec3 q = d * 2.6 + vec3(7.0 * uSeed, 0.05 * uAge, 0.0), bent = q + 1.1 * (vec3(cloud(q + 3.0), cloud(q + 8.0), cloud(q + 14.0)) - 0.47);
  float thick = cloud(bent), wisp = smoothstep(0.44, 0.72, thick) * (0.35 + 0.65 * smoothstep(0.3, 0.62, cloud(bent * 2.3 + 5.0)));
  return sum * (1.0 - 0.5 * wisp) + mix(${vec3(tones.mist)}, ${vec3(tones.arm)}, 0.55 * wisp) * (0.1 + 1.0 * wisp);
}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt);
  polar = vec2(atan(vAt.y, vAt.x) / tau, log(max(r, 0.02)));
  alongX = dFdx(polar);
  alongY = dFdy(polar);
  // 角度从半圈跳回负半圈的那条缝上，变化不算那一跳
  alongX.x -= floor(alongX.x + 0.5);
  alongY.x -= floor(alongY.x + 0.5);
  float swell = laid(1.0, 1.0, 0.5, 0.5, vec2(0.13, uSeed), 0.0).b - 0.5;
  vec4 broad = laid(2.0, 1.0, 1.15 * uFine, 0.9, vec2(0.0, 0.37 + uSeed), 0.12 * swell);
  vec4 thin = laid(3.0, 2.0, 2.2 * uFine, 1.25, vec2(0.41, 1.7 * uSeed), 0.08 * swell);
  float strand = broad.r * 0.55 + thin.r * 0.45, brush = broad.g * 0.6 + thin.g * 0.4;
  // 一缕缕的浓淡，0 上下，大多在正负 0.3 里
  float n = (strand * 0.6 + brush * 0.4 - 0.42) * 2.0;
  float q = r + 0.17 * swell + 0.05 * n;

  // 亮环：上头和右下更宽更亮，里沿参差
  float top = pow(0.5 + 0.5 * cos(tau * (polar.x - 0.27)), 3.0), low = pow(0.5 + 0.5 * cos(tau * (polar.x + 0.1)), 4.0), big = 0.6 * top + 0.65 * low;
  float ring = ((0.5 + 0.34 * big + 0.6 * uFlare) * bell(q - 1.07, 0.12 + 0.06 * big) + 0.34 * bell(q - 1.14, 0.24)) * smoothstep(0.86, 0.98, q);
  // 甩出去的三条臂，越往外越细越暗；方向和笔触一致
  float arm = pow(0.5 + 0.5 * cos(tau * 3.0 * (polar.x + uTurn * 0.9 + 1.15 * polar.y) + 4.0 * swell), 2.2) * smoothstep(1.1, 1.3, q) * smoothstep(2.15, 1.35, q);
  float heat = ring + 0.5 * arm + n * (0.95 * ring + 0.8 * arm + 0.1);
  float light = smoothstep(0.03, 0.42, heat);
  if (uBloom > 0.0) {
    gl_FragColor = vec4(painted(heat * 0.8) * smoothstep(0.45, 1.3, heat) * uBloom, 0.0);
    return;
  }

  // 薄雾：靠里浓、靠外散，里头也有顺着流的丝
  float veil = smoothstep(2.9, 1.25, r + 1.0 * swell - 0.3 * n) * uHaze, dense = clamp(veil * (0.78 + 0.5 * brush), 0.0, 0.96);
  vec3 c = mix(${vec3(tones.far)}, ${vec3(tones.mist)}, smoothstep(0.1, 0.8, veil + 0.35 * n)) + ${vec3(tones.arm)} * 0.55 * smoothstep(0.0, 0.7, n) * veil;
  c = mix(c, painted(heat), light);
  float solid = max(dense, light);
  // 洞口：贴着环一圈深蓝，再往里就黑了
  float inside = smoothstep(1.0, 0.9, q);
  vec3 deep = ${vec3(tones.hole)};
  if (uBeyond > 0.0 && inside > 0.0) deep += beyond() * uBeyond * smoothstep(0.98, 0.7, q);
  c = mix(c, mix(deep, ${vec3(tones.rim)}, smoothstep(0.74, 0.97, q) * (0.55 + 0.6 * n + 0.4 * uFlare)), inside);
  solid = max(solid, inside);
  gl_FragColor = vec4(c, 1.0) * solid;
}`;

const paint = (bloom: number) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: strokeTexture() }, uTurn: { value: 0 }, uHaze: { value: 0 }, uFlare: { value: 0 }, uFine: { value: 1 }, uSeed: { value: 0 }, uBloom: { value: bloom }, uBeyond: { value: 0 }, uAge: { value: 0 } },
    vertexShader, fragmentShader,
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
    // 预乘透明度；画布自己的 alpha 不动
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
const sheet = new THREE.PlaneGeometry(2, 2), floorOfHole = new THREE.CircleGeometry(0.93, 72);
const holeMaterial = new THREE.MeshBasicMaterial({ color: tones.hole, side: THREE.DoubleSide, toneMapped: false, fog: false });
const basis = new THREE.Matrix4(), axis = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;

const Mouth: React.FC<{ rift: Rift; sec: number }> = ({ rift, sec }) => {
  const s = riftShape(rift, sec), full = rift.wide ?? rift.tall;
  const { group, sheets } = useMemo(() => {
    const sheets = [0, 0.07].map((bloom) => { const m = new THREE.Mesh(sheet, paint(bloom)); m.renderOrder = 22; m.frustumCulled = false; if (bloom) m.layers.set(bloomLayer); return m; }), group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.add(new THREE.Mesh(floorOfHole, holeMaterial), ...sheets);
    return { group, sheets };
  }, []);
  useEffect(() => () => { for (const m of sheets) (m.material as THREE.Material).dispose(); }, [sheets]);
  if (s.wide < 0.02 * full) return null;
  const { x, y, n } = riftAxes(rift);
  group.matrix.copy(basis.makeBasis(axis[0].set(...x).multiplyScalar(s.wide), axis[1].set(...y).multiplyScalar(s.tall), axis[2].set(...n))).setPosition(...rift.at);
  group.matrixWorldNeedsUpdate = true;
  for (const m of sheets) {
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uTurn!.value = s.turn;
    u.uHaze!.value = s.haze;
    u.uFlare!.value = s.flare;
    u.uFine!.value = rift.tall > 0.8 ? 2 : 1;
    u.uSeed!.value = (rift.seed * 0.6180339) % 1;
    u.uBeyond!.value = (rift.beyond ?? 0) * Math.min(1, s.wide / full);
    u.uAge!.value = sec - rift.line;
  }
  return <primitive object={group} />;
};

// ── 那道线 ──
const lineHue: Hue = { core: [1, 1, 1], body: hexRgb(tones.core), edge: hexRgb(tones.arm) };
const lineOf = (r: Rift, sec: number): Ribbon[] => {
  const { line } = riftShape(r, sec);
  if (line.light <= 0.01 || line.to - line.from < 0.02) return [];
  const { y } = riftAxes(r), path = [vMad(r.at, y, r.tall * line.from), vMad(r.at, y, r.tall * line.to)], w = 0.028 * (r.tall / 0.425) ** 0.6;
  return [new Band(path, w * Math.min(1.2, line.light), 'beam', lineHue, Math.min(1, line.light), r.seed, 1.6)];
};
/** 撑开、合上那一下，中间一团蓝白的光 */
const flashOf = (r: Rift, sec: number): GlowItem[] => {
  const s = riftShape(r, sec), k = Math.max(s.line.light * 0.7, s.wide > 0 ? s.flare * 0.5 : 0), a = riftHeart(r, s), bias = 1.6 * r.tall;
  return k <= 0.02 ? [] : [new Glow(a, undefined, 1.5 * r.tall, hexRgb(tones.body), 0.32 * k, 0, bias), new Glow(a, undefined, 0.55 * r.tall, hexRgb(tones.core), 0.3 * k, 0.6, bias)];
};

// ── 花瓣和灰 ──
const petalSize = 3;
let strip: THREE.DataTexture | undefined;
/** 原版 cherry_leaves 粒子的 12 张 3×3 小图横着排，末尾多一张白的给灰用 */
const petalStrip = () => {
  if (strip) return strip;
  const dir = pngDir(assetDir({ './0.png': cherry0, './1.png': cherry1, './2.png': cherry2, './3.png': cherry3, './4.png': cherry4, './5.png': cherry5, './6.png': cherry6, './7.png': cherry7, './8.png': cherry8, './9.png': cherry9, './10.png': cherry10, './11.png': cherry11 }));
  const across = petalFrames + 1, px = new Uint8Array(across * petalSize * petalSize * 4).fill(255);
  for (let f = 0; f < petalFrames; f++) for (let y = 0; y < petalSize; y++) px.set(dir[f]!.px.subarray(y * petalSize * 4, (y + 1) * petalSize * 4), (y * across + f) * petalSize * 4);
  strip = new THREE.DataTexture(px, across * petalSize, petalSize, THREE.RGBAFormat);
  strip.magFilter = strip.minFilter = THREE.NearestFilter;
  strip.needsUpdate = true;
  return strip;
};
const flakeVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 iAt;    // 在哪、多大
attribute vec4 iTurn;  // 转、翻、染蓝几成、第几张（最后一张是灰）
varying vec2 vUv;
varying vec3 vTint;
void main() {
  float a = cos(iTurn.x), b = sin(iTurn.x), c = cos(iTurn.y), d = sin(iTurn.y);
  mat3 face = mat3(a, b, 0.0, -b * c, a * c, d, b * d, -a * d, c);
  // 贴着镜头的收小，别糊住半个画面
  vec4 mid = modelViewMatrix * vec4(iAt.xyz, 1.0);
  vec3 o = face * vec3((uv - 0.5) * iAt.w * smoothstep(0.55, 1.6, -mid.z), 0.0);
  vUv = vec2((iTurn.w + 0.002 + 0.996 * uv.x) / ${(petalFrames + 1).toFixed(1)}, uv.y);
  // 朝镜头那面亮，侧过去暗一点
  vTint = vec3(0.66 + 0.34 * abs(normalize(normalMatrix * face * vec3(0.0, 0.0, 1.0)).z), iTurn.z, step(${(petalFrames - 0.5).toFixed(1)}, iTurn.w));
  gl_Position = projectionMatrix * (mid + modelViewMatrix * vec4(o, 0.0));
  #include <logdepthbuf_vertex>
}`;
const flakeFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
varying vec2 vUv;
varying vec3 vTint;
void main() {
  #include <logdepthbuf_fragment>
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.5) discard;
  vec3 plain = mix(t.rgb * vec3(0.86, 0.72, 0.8), vec3(0.3, 0.27, 0.33), vTint.z) * vTint.x;
  // 离洞近了被照成蓝白，灰还是灰的
  vec3 lit = mix(vec3(0.62, 0.86, 1.0) * (0.75 + 0.45 * t.g), vec3(0.13, 0.16, 0.25), vTint.z) * vTint.x;
  gl_FragColor = vec4(mix(plain, lit, vTint.y), 1.0);
}`;
const Flakes: React.FC<{ items: readonly Flake[] }> = ({ items }) => {
  const room = 2 ** Math.ceil(Math.log2(Math.max(64, items.length)));
  const mesh = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    g.setIndex(quad.index);
    for (const name of ['iAt', 'iTurn']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: petalStrip() } }, vertexShader: flakeVertex, fragmentShader: flakeFragment, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    m.frustumCulled = false;
    return m;
  }, [room]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); }, [mesh]);
  const put = (name: string, i: number, v: readonly number[]) => (mesh.geometry.getAttribute(name).array as Float32Array).set(v, i * 4);
  items.forEach((f, i) => { put('iAt', i, [...f.at, f.size]); put('iTurn', i, [f.spin, f.tilt, f.cold, f.frame < 0 ? petalFrames : f.frame]); });
  for (const name of ['iAt', 'iTurn']) mesh.geometry.getAttribute(name).needsUpdate = true;
  mesh.geometry.instanceCount = items.length;
  return items.length ? <primitive object={mesh} /> : null;
};

/** 快进洞的、刚喷出来的花瓣，身上带一小团蓝白的光 */
const shineOf = (list: readonly Flake[]): GlowItem[] => list.flatMap((f) => (f.cold < 0.1 || f.frame < 0 ? [] : [new Glow(f.at, undefined, 1.2 * f.size, hexRgb(tones.body), 0.36 * f.cold, 0.3, 2 * f.size)]));

export const Rifts: React.FC<{ items: readonly Rift[]; sec: number }> = ({ items, sec }) => {
  const loose = items.flatMap((r) => riftFlakes(r, sec));
  return (
    <>
      {items.map((r, i) => <Mouth key={i} rift={r} sec={sec} />)}
      <Flakes items={loose} />
      <StreamRibbons items={items.flatMap((r) => lineOf(r, sec))} sec={sec} renderOrder={23} />
      <GlowQuads items={[...items.flatMap((r) => [...flashOf(r, sec), ...riftStars(r, sec)]), ...shineOf(loose)]} renderOrder={24} nearFade={[0.5, 1.2]} />
    </>
  );
};
