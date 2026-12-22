// 暴风雪里靠近镜头的两层，画在叠加遍（景深之后、按深度遮挡、不描边）：
//   NearSnow：贴着镜头飞过的雪片，顺风拉长，越近越虚；跟着镜头走，机位怎么摆都有。
//   Spindrift：被风卷起的雪沫，一股股贴着地打旋往上扬，放在脚边、浪头、山脊上。
// 漫天的雪雾、雪幕、细雪粒在 手书/后期着色.ts 的 stormAt，参数是布光里的 storm；这里的风向风速和它给一样的数。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import { beatPulse, beatsAt, beatSec } from '../手书/节拍.ts';

/** 带种子的一批方片，顶点着色器自己摆位置 */
const flecks = (count: number, seed: number) => {
  const g = new THREE.InstancedBufferGeometry(), r = mulberry32(seed);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  g.instanceCount = count;
  return g;
};
const fleckFragment = /* glsl */ `
varying vec2 vAt; varying vec4 vTone; varying vec2 vShape; uniform vec3 uColor;
void main() {
  // 八格见方的像素片，四角按种子缺几格；vShape.y 是边有多虚
  vec2 q = abs( vAt ), cell = floor( ( vAt * 0.5 + 0.5 ) * 6.0 );
  float corner = step( 3.5, max( abs( cell.x - 2.5 ), 0.0 ) + max( abs( cell.y - 2.5 ), 0.0 ) + vShape.x );
  float soft = ( 1.0 - smoothstep( 1.0 - vShape.y, 1.0, q.x ) ) * ( 1.0 - smoothstep( 1.0 - vShape.y, 1.0, q.y ) );
  float a = vTone.a * soft * ( vShape.y > 0.3 ? 1.0 : 1.0 - corner );
  // 顺风那头亮
  a *= mix( 0.45, 1.0, smoothstep( - 1.0, 0.5, vAt.x ) );
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( uColor * vTone.rgb, a );
}`;
const overlay = (vertexShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader: fleckFragment, uniforms: { uColor: { value: new THREE.Color() }, ...uniforms }, transparent: true, depthWrite: false, toneMapped: false });

/** 风吹过几秒，拍点上快一截：和 手书/后期.ts 的 blownSec 同一条曲线的近似，只求拍点一起涌 */
const gustSec = (film: number) => {
  const b = beatsAt(film), f = b - Math.floor(b);
  return film + 0.7 * beatSec * ((1 - Math.exp(-5 * f)) / 5 - f * 0.1987);
};

// 位置、大小、快慢都按画幅算（画宽 = 1），不按米：真按每秒三十几米横着刮，贴镜头的一片一帧就跨掉小半个画面，只露一两帧，看着是一闪一闪的白条（用户两次说过「疯狂闪烁」）。
// 最快一帧走画宽的 3%，一片从进画到出画半秒往上；身长比一帧的位移长，前后两帧叠得上一截，眼睛才跟得住。
const nearVertex = /* glsl */ `
attribute vec4 aSeed; uniform float uSec; uniform vec2 uWind; uniform float uSize; uniform vec2 uReach;
varying vec2 vAt; varying vec4 vTone; varying vec2 vShape;
void main() {
  // near 1 = 贴着镜头：快、大、虚、淡。这样的少
  float near = pow( 1.0 - aSeed.z, 1.8 ), z = mix( uReach.y, uReach.x, near );
  float wide = 2.0 * z / projectionMatrix[ 0 ][ 0 ];
  vec2 span = vec2( 1.0, projectionMatrix[ 0 ][ 0 ] / projectionMatrix[ 1 ][ 1 ] ) * 1.16;
  vec2 ax = normalize( uWind ), go = ax * mix( 0.9, 1.75, near ) * ( 0.8 + 0.2 * aSeed.w ) * min( 1.0, length( uWind ) / 36.0 );
  vec2 p = mod( aSeed.xy * span + go * uSec, span ) - 0.5 * span;
  p.y += 0.016 * sin( uSec * ( 1.6 + 2.0 * aSeed.x ) + aSeed.y * 40.0 );
  float s = uSize * ( 0.45 + 0.9 * aSeed.x * aSeed.x ) * mix( 0.75, 1.5, near ), long_ = s * 1.3 + 0.4 * length( go ) / 60.0;
  p += ax * position.x * long_ + vec2( - ax.y, ax.x ) * position.y * s;
  gl_Position = projectionMatrix * vec4( p * wide, - z, 1.0 );
  vAt = position.xy;
  vShape = vec2( 0.0, mix( 0.35, 0.95, near ) );
  vTone = vec4( vec3( 0.8 + 0.4 * aSeed.y ), mix( 0.5, 0.2, near ) );
}`;
export type NearSnowProps = {
  film: number;
  /** 往哪边刮：横风、下落（米每秒，和布光的 storm 一致）。只取方向和强弱，快慢封了顶 */
  wind?: number;
  fall?: number;
  count?: number;
  /** 雪片半边多宽（占画宽几成） */
  size?: number;
  /** 离镜头多近到多远（米）：只管前后遮挡 */
  reach?: readonly [number, number];
  color?: string;
  /** 线性倍数 */
  strength?: number;
};
export const NearSnow: React.FC<NearSnowProps> = ({ film, wind = 34, fall = 12, count = 78, size = 0.0038, reach = [0.9, 5], color = '#eaf4ff', strength = 1.05 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(flecks(count, 811), overlay(nearVertex, { uSec: { value: 0 }, uWind: { value: new THREE.Vector2() }, uSize: { value: 0 }, uReach: { value: new THREE.Vector2() } }));
    m.frustumCulled = false;
    m.renderOrder = 40;
    return m;
  }, [count]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }, [mesh]);
  const u = mesh.material.uniforms;
  u.uSec!.value = gustSec(film);
  u.uWind!.value.set(wind, -fall);
  u.uSize!.value = size;
  u.uReach!.value.set(...reach);
  u.uColor!.value.set(color).multiplyScalar(strength);
  return <primitive object={mesh} />;
};

const driftVertex = /* glsl */ `
attribute vec4 aSeed; uniform float uSec; uniform vec3 uSpan; uniform float uWind; uniform float uSize; uniform float uSwirl; uniform float uBeat;
varying vec2 vAt; varying vec4 vTone; varying vec2 vShape;
void main() {
  // 每粒沿一股风从上风头走到下风头，股里再打旋；股比粒少得多，看着才是一缕缕的
  float strand = floor( aSeed.y * 23.0 ), k = fract( sin( strand * 91.7 ) * 4375.5 ), k2 = fract( sin( strand * 37.1 ) * 9173.1 );
  float t = fract( aSeed.x + uSec * uWind / ( uSpan.x * 2.0 ) * ( 0.6 + 0.8 * k ) );
  float along = ( t * 2.0 - 1.0 ) * uSpan.x, turn = along / uSpan.x * ( 5.0 + 5.0 * k2 ) + k * 40.0 - uSec * 1.7;
  float curl = uSwirl * ( 0.3 + 0.7 * aSeed.z ) * ( 0.4 + 0.9 * t );
  vec3 p = vec3( along, ( k2 * 2.0 - 1.0 ) * uSpan.z + cos( turn ) * curl, uSpan.y * ( 0.08 + 0.9 * k * t ) + sin( turn ) * curl * 0.8 );
  p.z = abs( p.z ) + aSeed.w * uSize;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 ), ahead = modelViewMatrix * vec4( p + vec3( 1.0, 0.0, 0.25 * cos( turn ) ), 1.0 );
  vec2 ax = normalize( ahead.xy - mv.xy + 1e-5 );
  // 飘到镜头跟前的缩没：近了一粒就是一大片，一帧跳一大步，看着是闪
  float s = uSize * ( 0.35 + 1.4 * aSeed.w * aSeed.w ) * smoothstep( 0.3 * uSpan.x, 0.75 * uSpan.x, - mv.z );
  mv.xy += ax * position.x * s * ( 1.3 + 2.2 * aSeed.z ) + vec2( - ax.y, ax.x ) * position.y * s;
  gl_Position = projectionMatrix * mv;
  vAt = position.xy;
  vShape = vec2( step( 0.4, aSeed.z ), 0.08 );
  vTone = vec4( vec3( 0.75 + 0.35 * aSeed.z ), smoothstep( 0.0, 0.12, t ) * ( 1.0 - smoothstep( 0.6, 1.0, t ) ) * ( 0.7 + 0.3 * uBeat ) );
}`;
export type SpindriftProps = {
  at: V3;
  film: number;
  /** 往哪边刮（度，0 = +x） */
  heading?: number;
  /** 半长（米）、扬多高（米） */
  span?: number;
  height?: number;
  /** 风股在前后方向上散多开（半边，米），默认是 span 的七成；山尖上吹下来的一缕给小些 */
  deep?: number;
  wind?: number;
  count?: number;
  /** 粒子半边长（米）：小雪傀儡脚边 0.02，泰坦脚边 0.4 */
  size?: number;
  /** 旋得多大（米） */
  swirl?: number;
  color?: string;
  strength?: number;
};
export const Spindrift: React.FC<SpindriftProps> = ({ at, film, heading = 0, span = 40, height = 14, deep = span * 0.7, wind = 34, count = 700, size = 0.34, swirl = 4, color = '#e6f1ff', strength = 1 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(flecks(count, 517), overlay(driftVertex, { uSec: { value: 0 }, uSpan: { value: new THREE.Vector3() }, uWind: { value: 0 }, uSize: { value: 0 }, uSwirl: { value: 0 }, uBeat: { value: 0 } }));
    m.frustumCulled = false;
    m.renderOrder = 30;
    return m;
  }, [count]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }, [mesh]);
  const u = mesh.material.uniforms;
  u.uSec!.value = gustSec(film);
  u.uSpan!.value.set(span, height, deep);
  u.uWind!.value = wind;
  u.uSize!.value = size;
  u.uSwirl!.value = swirl;
  u.uBeat!.value = beatPulse(film, 5);
  u.uColor!.value.set(color).multiplyScalar(strength);
  return (
    <group position={at} rotation={[0, 0, (heading * Math.PI) / 180]}>
      <primitive object={mesh} />
    </group>
  );
};
