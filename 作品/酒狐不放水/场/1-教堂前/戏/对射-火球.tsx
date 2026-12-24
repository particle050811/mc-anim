// 亚波伦推出来的大火球 `BigFire`：一团翻着的火，外头一圈火舌往后窜；十字劈上去裂成四瓣，断面烧得发白，各往一角让开，接着往前飞，边飞边烧没。飞到哪、几时劈开在 对射-走位.ts。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { ember, hues } from '../../../特效/颜色.ts';
import { ballAt, ballSize, cue, splitSpot, blockSpot } from './对射-走位.ts';
import { add, groundY, norm } from './小工具.ts';

/** 往哪飞；画面上的右、上 */
const ahead = norm([splitSpot[0] - blockSpot[0], splitSpot[1] - blockSpot[1], 0]), right: V3 = [-ahead[1], ahead[0], 0];
/** 一瓣：球的四分之一，芯在原点，轴是 Y。面上记 inside：1 是劈出来的断面 */
const wedge = (() => {
  const pos: number[] = [], inside: number[] = [], put = (p: THREE.Vector3, k: number) => { pos.push(p.x, p.y, p.z); inside.push(k); }, on = (phi: number, theta: number, r = 1) => new THREE.Vector3(Math.cos(phi) * Math.sin(theta) * r, Math.cos(theta) * r, Math.sin(phi) * Math.sin(theta) * r);
  const [m, n] = [10, 20];
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const [p0, p1, t0, t1] = [(i / m) * (Math.PI / 2), ((i + 1) / m) * (Math.PI / 2), (j / n) * Math.PI, ((j + 1) / n) * Math.PI], [a, b, c, d] = [on(p0, t0), on(p0, t1), on(p1, t1), on(p1, t0)];
    for (const v of [a, c, b, a, d, c]) put(v, 0);
  }
  for (const phi of [0, Math.PI / 2]) for (let j = 0; j < n; j++) for (const v of [new THREE.Vector3(), on(phi, (j / n) * Math.PI), on(phi, ((j + 1) / n) * Math.PI)]) put(v, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('inside', new THREE.Float32BufferAttribute(inside, 1)); return g;
})();
const boiling = () => new THREE.ShaderMaterial({
  uniforms: { sec: { value: 0 }, left: { value: 1 }, cut: { value: 0 } },
  vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float inside;
varying vec3 vAt, vEye;
varying float vIn;
void main() { vAt = position; vIn = inside; vec4 seen = modelViewMatrix * vec4( position, 1.0 ); vEye = normalize( ( modelViewMatrix * vec4( position, 0.0 ) ).xyz ); gl_Position = projectionMatrix * seen;
#include <logdepthbuf_vertex>
}`,
  fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt, vEye;
varying float vIn;
uniform float sec, left, cut;
float h31( vec3 p ) { p = fract( p * vec3( 123.34, 456.21, 345.45 ) ); p += dot( p, p.yzx + 45.32 ); return fract( p.x * p.y * p.z * 13.7 ); }
float vn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
void main() {
#include <logdepthbuf_fragment>
  vec3 p = floor( vAt * 11.0 ) / 11.0, flow = vec3( 0.0, sec * 2.2, 0.0 );
  float n = 0.6 * vn( p * 2.4 + flow ) + 0.4 * vn( p * 5.3 + flow * 1.7 + 7.0 ), r = length( vAt ), rim = clamp( abs( vEye.z ), 0.0, 1.0 );
  float heat = mix( 0.12 + 1.05 * n * ( 0.55 + 0.6 * rim ), 1.02 - 0.75 * smoothstep( 0.15, 1.0, length( p ) ) + 0.75 * ( n - 0.5 ), vIn );
  heat = clamp( heat * mix( 0.35, 1.0, left ), 0.0, 1.0 );
  if ( n + 0.25 < ( 1.0 - left ) * 1.2 ) discard;
  vec3 c = mix( vec3( 0.34, 0.02, 0.01 ), vec3( 0.95, 0.16, 0.02 ), smoothstep( 0.1, 0.42, heat ) );
  c = mix( c, vec3( 1.0, 0.52, 0.08 ), smoothstep( 0.4, 0.66, heat ) );
  c = mix( c, vec3( 1.0, 0.9, 0.58 ), smoothstep( 0.68, 0.95, heat ) );
  gl_FragColor = vec4( c, 1.0 );
}`,
  side: THREE.DoubleSide, toneMapped: false, fog: false,
});
/** 四瓣各往哪一角（画面上的右、上） */
const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
/** 劈开以后还烧多久 */
const lasting = 0.4;
/** 第 k 瓣的芯在哪：往四角让得快、往镜头来得慢，人从当中穿过去的时候不会被盖住 */
const pieceAt = (k: number, t: number): V3 => {
  const age = t - cue.split;
  if (age <= 0) return ballAt(t);
  const [x, y] = corners[k]!, apart = 0.16 * smoothstep01(clamp01(age / 0.05)) + 2.6 * (1 - Math.exp(-3.4 * age)), on = 4.5 * age, rise = y > 0 ? apart * 0.72 : -apart * 0.35;
  return [splitSpot[0] + ahead[0] * on + right[0] * x * apart, splitSpot[1] + ahead[1] * on + right[1] * x * apart, Math.max(groundY + 0.28, splitSpot[2] + rise - 1.6 * age * age)];
};
/** 一圈火舌：贴着球面从腰上往外、往后窜 */
const tongues = (t: number, size: number, left: number): Ribbon[] => {
  const out: Ribbon[] = [], split = t > cue.split;
  for (let i = 0; i < 26; i++) {
    const rand = mulberry32(3100 + i), a = ((i + 0.6 * rand()) / 26) * Math.PI * 2, k = corners.findIndex(([x, y]) => x * Math.cos(a) > 0 && y * Math.sin(a) > 0), c = pieceAt(split && k >= 0 ? k : 0, t), R = (size / 2) * (split ? left : 1), long = lerp(0.5, 1.15, rand()) * R * 1.7, sway = 0.3 * Math.sin(t * 17 + i * 2.1), aim = a + sway * 0.5;
    if (split && k < 0) continue;
    const path: V3[] = Array.from({ length: 7 }, (_, j) => { const s = 1 - j / 6, w = R * 0.86 + long * 0.62 * s, back = long * 1.1 * s * s; return add(c, right[0] * Math.cos(aim) * w - ahead[0] * back, right[1] * Math.cos(aim) * w - ahead[1] * back, Math.sin(aim) * w + 0.3 * long * s * s); });
    out.push(new Band(path, [0.03, 0.09, 0.16, 0.22, 0.26, 0.27, 0.2].map((w) => w * R * lerp(0.9, 1.5, rand())), 'fire', hues.fire, 0.95 * left, 400 + i, 0.5, 8.5));
  }
  return out;
};
/** 出手以前：杖尖上攒着的一团，火星往里收 */
const gathering = (t: number, tip: V3): GlowItem[] => {
  const k = clamp01((t - cue.swat - 0.1) / (cue.fire - cue.swat - 0.1)), out: GlowItem[] = [];
  if (t >= cue.fire || k <= 0) return out;
  out.push(new Glow(tip, undefined, 0.2 + 0.55 * k * k, hues.fire.body, 0.75 * k, 0.4), new Glow(tip, undefined, 0.08 + 0.2 * k, hues.fire.core, k, 0.9));
  for (let i = 0; i < 40; i++) {
    const rand = mulberry32(77 + i), born = cue.swat + 0.1 + (cue.fire - cue.swat - 0.16) * rand(), life = 0.16 + 0.12 * rand(), u = (t - born) / life;
    if (u < 0 || u > 1) continue;
    const a = rand() * 6.283, b = (rand() - 0.5) * 2.4, r = 1.25 * (1 - u) ** 1.4, r2 = 1.25 * (1 - Math.max(0, u - 0.14)) ** 1.4, d: V3 = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
    out.push(new Glow(add(tip, d[0] * r2, d[1] * r2, d[2] * r2), add(tip, d[0] * r, d[1] * r, d[2] * r), 0.024, ember, 0.9 * k, 0.5));
  }
  return out;
};
/** 火球一路甩下来的火星，劈开那一下崩出来的 */
const embers = (t: number): GlowItem[] => {
  const out: GlowItem[] = [];
  for (let i = 0; i < 90; i++) {
    const rand = mulberry32(5200 + i), burst = i >= 44, born = burst ? cue.split + 0.02 * rand() : lerp(cue.fire, cue.split, rand()), life = burst ? 0.25 + 0.3 * rand() : 0.2 + 0.25 * rand(), age = t - born;
    if (age < 0 || age > life) continue;
    const c = ballAt(born), a = rand() * 6.283, out0 = burst ? 3 + 7 * rand() : 1.2 + 1.8 * rand(), R = ballSize * 0.4, v: V3 = [right[0] * Math.cos(a) * out0 + ahead[0] * (burst ? 5 : -3) * rand(), right[1] * Math.cos(a) * out0 + ahead[1] * (burst ? 5 : -3) * rand(), Math.sin(a) * out0 + 1.4], p = (x: number): V3 => [c[0] + right[0] * Math.cos(a) * R + v[0] * x, c[1] + right[1] * Math.cos(a) * R + v[1] * x, Math.max(groundY + 0.03, c[2] + Math.sin(a) * R + v[2] * x - 4 * x * x)];
    out.push(new Glow(p(Math.max(0, age - 0.035)), p(age), burst ? 0.026 : 0.02, ember, 1 - age / life, 0.6));
  }
  return out;
};
export const BigFire: React.FC<{ t: number; tip: V3 }> = ({ t, tip }) => {
  const material = useMemo(boiling, []), size = ballSize * smoothstep01(clamp01((t - cue.fire + 0.03) / 0.16)) * (1 + 0.03 * Math.sin(t * 31)), left = 1 - clamp01((t - cue.split - 0.08) / (lasting - 0.08));
  if (t < cue.swat || t > cue.split + lasting) return null;
  material.uniforms.sec!.value = t % 60; material.uniforms.left!.value = left;
  const half = (size / 2) * (0.45 + 0.55 * left), flying = t >= cue.fire, age = Math.max(0, t - cue.split), basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...ahead).negate(), new THREE.Vector3(0, 0, 1));
  return (
    <>
      {flying && corners.map((_, k) => {
        // 每瓣往自己那一角翻开一点，断面露给镜头看
        const m = new THREE.Matrix4().makeTranslation(...pieceAt(k, t)).multiply(basis).multiply(new THREE.Matrix4().makeRotationY(-0.14 - (k * Math.PI) / 2)).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-1, 0, 1).normalize(), 1.1 * Math.min(1, age * 3.2))).multiply(new THREE.Matrix4().makeScale(half, half, half));
        return <mesh key={k} geometry={wedge} material={material} matrix={m} matrixAutoUpdate={false} frustumCulled={false} />;
      })}
      <GlowQuads items={[...gathering(t, tip), ...(flying ? embers(t) : []), ...(flying && age === 0 ? [new Glow(ballAt(t), undefined, size * 1.05, hues.fire.body, 0.42, 0)] : [])]} />
      {flying && <StreamRibbons items={tongues(t, size, left)} sec={t} />}
    </>
  );
};
