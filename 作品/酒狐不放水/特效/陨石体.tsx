// 陨石的石头：一块用小方格堆出来的疙瘩石头，黑石的壳裂着熔岩的纹，纹路按像素格取色，和旁边的方块是一种颗粒。劈开的断面是烧化的芯。
// 断面不另做网格：刀口那一侧的像素丢掉，从口子里看见的是壳的背面，着色器算出视线和刀口平面的交点，按那一点画成平的断面。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, mulberry32 } from '@engine/core/数学.ts';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vDot } from '@库/特效/向量.ts';

/** 半径几格小方块、有几种长相 */
const radius = 4.7, variants = 6;
const built = new Map<number, THREE.BufferGeometry>();
/** 小方格堆的球：半径按方向鼓几处、凹几处；只留露在外面的面。单位是一格小方块，中心在原点 */
const rockGeometry = (variant: number): THREE.BufferGeometry => {
  const done = built.get(variant);
  if (done) return done;
  const rand = mulberry32(variant * 977 + 41), bumps = Array.from({ length: 7 }, () => ({ d: unitOnSphere(rand), f: 1.6 + 2.6 * rand(), p: rand() * 6.3, a: 0.05 + 0.05 * rand() }));
  const solid = (x: number, y: number, z: number) => { const n = Math.hypot(x, y, z) || 1, u: V3 = [x / n, y / n, z / n]; return n < radius * (1 + bumps.reduce((s, b) => s + b.a * Math.sin(b.f * vDot(u, b.d) * 2 + b.p), 0)); };
  const pos: number[] = [], nor: number[] = [], reach = 7;
  const faces: readonly (readonly [V3, V3, V3])[] = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  for (let x = -reach; x <= reach; x++)
    for (let y = -reach; y <= reach; y++)
      for (let z = -reach; z <= reach; z++) {
        if (!solid(x, y, z)) continue;
        for (const [n, a, b] of faces) {
          if (solid(x + n[0], y + n[1], z + n[2])) continue;
          for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
            for (let k = 0; k < 3; k++) pos.push([x, y, z][k]! + (n[k]! + a[k]! * i + b[k]! * j) / 2);
            nor.push(...n);
          }
        }
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  built.set(variant, g);
  return g;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP;
varying vec3 vN;
void main() {
  vP = position;
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uCut; // 刀口平面的朝向（石头自己的坐标）、留哪一侧；w = 0 是整块
uniform vec3 uEye;
uniform vec3 uBack; // 火尾在哪边
uniform vec3 uUp;
uniform float uGrain; // 一格小方块里几个像素
uniform float uSeed;
uniform float uSec;
uniform float uHot; // 断面还多烫（1 刚劈开、0 凉了）
uniform float uVein; // 裂纹多密：小碎块上只摊得下一两道
varying vec3 vP;
varying vec3 vN;
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973) + uSeed * 0.013); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash33(i).x, hash33(i + vec3(1, 0, 0)).x, f.x), mix(hash33(i + vec3(0, 1, 0)).x, hash33(i + vec3(1, 1, 0)).x, f.x), f.y),
    mix(mix(hash33(i + vec3(0, 0, 1)).x, hash33(i + vec3(1, 0, 1)).x, f.x), mix(hash33(i + vec3(0, 1, 1)).x, hash33(i + vec3(1, 1, 1)).x, f.x), f.y), f.z);
}
// 离最近一道裂缝多远：两块壳的中心一样远的地方就是缝
float crack(vec3 p) {
  p += (vec3(vnoise(p * 1.7), vnoise(p * 1.7 + 7.0), vnoise(p * 1.7 + 13.0)) - 0.5) * 0.7;
  vec3 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z), r = g + hash33(i + g) - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return sqrt(b) - sqrt(a);
}
vec3 lava(float t) {
  vec3 c = mix(vec3(0.16, 0.01, 0.01), vec3(0.86, 0.13, 0.02), smoothstep(0.05, 0.4, t));
  c = mix(c, vec3(1.0, 0.47, 0.06), smoothstep(0.35, 0.65, t));
  return mix(c, vec3(1.0, 0.9, 0.5), smoothstep(0.65, 1.0, t));
}
void main() {
  #include <logdepthbuf_fragment>
  if (uCut.w != 0.0 && dot(vP, uCut.xyz) * uCut.w < 0.0) discard;
  vec3 look = normalize(uEye - vP);
  if (!gl_FrontFacing) {
    vec3 ray = vP - uEye, n = uCut.xyz;
    float down = dot(n, ray);
    vec3 x = uEye - ray * (dot(n, uEye) / (abs(down) < 1e-4 ? 1e-4 : down));
    x = (floor(x * uGrain) + 0.5) / uGrain;
    float r = length(x) / ${radius.toFixed(2)};
    // 芯是一团白黄的熔岩，越往外越红，最外一圈是黑壳
    float t = 1.25 - r * 0.95 + (vnoise(x * 0.9 + 3.0) - 0.5) * 0.7 - (1.0 - uHot) * 0.45 + 0.25 * smoothstep(0.2, 0.02, crack(x * 0.42));
    vec3 c = lava(clamp(t, 0.0, 1.0)) * mix(0.75, 1.1, uHot);
    gl_FragColor = vec4(mix(c, vec3(0.05, 0.03, 0.035), smoothstep(0.86, 0.95, r)), 1.0);
    return;
  }
  vec3 q = (floor((vP - vN * 0.04) * uGrain) + 0.5) / uGrain, ball = normalize(q);
  // 纹路按朝外的方向取：照格子的位置取，台阶的侧面会切出一排平行的短杠
  vec3 skin = mix(q, ball * 4.4, 0.85);
  float e = min(crack(skin * uVein + 11.0), 0.05 + crack(skin * uVein * 2.4 + 4.0)), big = vnoise(skin * 0.35 + 5.0), beat = 0.8 + 0.3 * sin(uSec * 5.0 + big * 9.0);
  // 裂缝有宽有窄，边上的壳也烤红了
  float heat = smoothstep(0.02 + 0.1 * big, 0.0, e) * beat;
  float warm = exp(-e * 8.0) * (0.2 + 0.8 * big);
  float grain = hash33(floor(q * uGrain) + 0.5).x;
  float face = 0.62 + 0.38 * dot(vN, uUp);
  vec3 crust = mix(vec3(0.046, 0.034, 0.042), vec3(0.140, 0.100, 0.112), grain * 0.55 + big * 0.45) * face;
  // 火在背后、在边上：背面整片映成橙红，轮廓上一圈亮边
  float behind = max(0.0, dot(vN * 0.45 + ball * 0.55, uBack)), rim = pow(1.0 - abs(dot(ball, look)), 2.4);
  vec3 c = crust + vec3(0.6, 0.06, 0.015) * warm * 0.5 + vec3(1.0, 0.24, 0.04) * (behind * 0.2 + rim * 0.34) * (0.7 + 0.4 * grain);
  c = mix(c, lava(0.34 + 0.56 * heat), smoothstep(0.1, 0.5, heat));
  gl_FragColor = vec4(c, 1.0);
}`;

const make = () => new THREE.Mesh(rockGeometry(0), new THREE.ShaderMaterial({
  vertexShader, fragmentShader, side: THREE.DoubleSide, toneMapped: false, fog: false,
  uniforms: { uCut: { value: new THREE.Vector4() }, uEye: { value: new THREE.Vector3() }, uBack: { value: new THREE.Vector3(0, 0, 1) }, uUp: { value: new THREE.Vector3(0, 0, 1) }, uGrain: { value: 3 }, uSeed: { value: 0 }, uSec: { value: 0 }, uHot: { value: 1 }, uVein: { value: 0.33 } },
}));

/** size 是直径（格）；cut 是刀口平面的朝向（石头自己的坐标，也就是还没乘 turn 的）、留哪一侧、断面还多烫；back 是火尾的方向（场景里的） */
export type RockBody = { at: V3; size: number; turn: THREE.Quaternion; seed: number; sec: number; back: V3; cut?: { normal: V3; side: 1 | -1; hot: number } };
export const Rock: React.FC<RockBody> = ({ at, size, turn, seed, sec, back, cut }) => {
  const mesh = useMemo(() => {
    const m = make();
    // 眼睛、上、火尾都换到石头自己的坐标里
    m.onBeforeRender = (_gl, _scene, camera) => {
      const u = m.material.uniforms, inverse = m.matrixWorld.clone().invert();
      u.uEye!.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
      u.uUp!.value.set(0, 1, 0).transformDirection(inverse);
      u.uBack!.value.set(...(m.userData.back as V3)).applyQuaternion((m.userData.turn as THREE.Quaternion).clone().invert());
      m.material.uniformsNeedUpdate = true;
    };
    return m;
  }, []);
  const u = mesh.material.uniforms;
  mesh.geometry = rockGeometry(((seed % variants) + variants) % variants);
  mesh.userData.back = back;
  mesh.userData.turn = turn;
  mesh.position.set(...at);
  mesh.quaternion.copy(turn);
  mesh.scale.setScalar(size / (2 * radius));
  u.uCut!.value.set(...(cut?.normal ?? [0, 0, 1]), cut?.side ?? 0);
  u.uHot!.value = cut?.hot ?? 1;
  u.uGrain!.value = clamp(Math.round((size / (2 * radius)) * 16), 2, 6);
  u.uVein!.value = clamp(size * 0.2, 0.1, 0.25);
  u.uSeed!.value = seed % 97;
  u.uSec!.value = sec;
  return <primitive object={mesh} />;
};
