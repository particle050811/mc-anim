// 暴风雪里靠近镜头的两层，画在叠加遍（景深之后、按深度遮挡、不描边）：
//   NearSnow：贴着镜头飞过的大雪片，近大远小、顺风拉长，越近越虚；跟着镜头走，机位怎么摆都有。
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

const nearVertex = /* glsl */ `
attribute vec4 aSeed; uniform float uSec; uniform vec2 uWind; uniform float uSize; uniform float uShutter; uniform vec2 uReach;
varying vec2 vAt; varying vec4 vTone; varying vec2 vShape;
void main() {
  // 视野里越近越少；每片在自己那一层横着飞出画面再从另一边进来
  float z = mix( uReach.x, uReach.y, pow( aSeed.z, 0.7 ) );
  vec2 half_ = vec2( 1.0 / projectionMatrix[ 0 ][ 0 ], 1.0 / projectionMatrix[ 1 ][ 1 ] ) * z * 1.35;
  float pace = 0.65 + 0.7 * aSeed.w;
  vec2 go = uWind * pace, p = mod( aSeed.xy * 2.0 * half_ + go * uSec, 2.0 * half_ ) - half_;
  p.y += 0.22 * z * sin( uSec * ( 1.6 + 2.0 * aSeed.x ) + aSeed.y * 40.0 );
  vec2 ax = normalize( go );
  float s = uSize * ( 0.35 + 1.3 * aSeed.x * aSeed.x ), long_ = s + min( length( go ) * uShutter * ( 0.3 + aSeed.w ), s * ( 0.8 + 2.6 * aSeed.w ) );
  vec2 off = ax * position.x * long_ + vec2( - ax.y, ax.x ) * position.y * s;
  gl_Position = projectionMatrix * vec4( p + off, - z, 1.0 );
  float near = 1.0 - smoothstep( uReach.x, uReach.x * 3.0, z );
  vAt = position.xy;
  vShape = vec2( 0.0, mix( 0.35, 0.95, near ) );
  vTone = vec4( vec3( 0.8 + 0.4 * aSeed.y ), mix( 0.75, 0.34, near ) );
}`;
export type NearSnowProps = {
  film: number;
  /** 和布光的 storm 一致：横风、下落（米每秒） */
  wind?: number;
  fall?: number;
  count?: number;
  /** 雪片半边长（米） */
  size?: number;
  /** 离镜头多近到多远（米） */
  reach?: readonly [number, number];
  color?: string;
  /** 线性倍数 */
  strength?: number;
};
export const NearSnow: React.FC<NearSnowProps> = ({ film, wind = 34, fall = 12, count = 34, size = 0.03, reach = [0.9, 5], color = '#eaf4ff', strength = 1.05 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(flecks(count, 811), overlay(nearVertex, { uSec: { value: 0 }, uWind: { value: new THREE.Vector2() }, uSize: { value: 0 }, uShutter: { value: 1 / 90 }, uReach: { value: new THREE.Vector2() } }));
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
attribute vec4 aSeed; uniform float uSec; uniform vec2 uSpan; uniform float uWind; uniform float uSize; uniform float uSwirl; uniform float uBeat;
varying vec2 vAt; varying vec4 vTone; varying vec2 vShape;
void main() {
  // 每粒沿一股风从上风头走到下风头，股里再打旋；股比粒少得多，看着才是一缕缕的
  float strand = floor( aSeed.y * 23.0 ), k = fract( sin( strand * 91.7 ) * 4375.5 ), k2 = fract( sin( strand * 37.1 ) * 9173.1 );
  float t = fract( aSeed.x + uSec * uWind / ( uSpan.x * 2.0 ) * ( 0.6 + 0.8 * k ) );
  float along = ( t * 2.0 - 1.0 ) * uSpan.x, turn = along / uSpan.x * ( 5.0 + 5.0 * k2 ) + k * 40.0 - uSec * 1.7;
  float curl = uSwirl * ( 0.3 + 0.7 * aSeed.z ) * ( 0.4 + 0.9 * t );
  vec3 p = vec3( along, ( k2 * 2.0 - 1.0 ) * uSpan.x * 0.7 + cos( turn ) * curl, uSpan.y * ( 0.08 + 0.9 * k * t ) + sin( turn ) * curl * 0.8 );
  p.z = abs( p.z ) + aSeed.w * uSize;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 ), ahead = modelViewMatrix * vec4( p + vec3( 1.0, 0.0, 0.25 * cos( turn ) ), 1.0 );
  vec2 ax = normalize( ahead.xy - mv.xy + 1e-5 );
  float s = uSize * ( 0.35 + 1.4 * aSeed.w * aSeed.w );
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
  wind?: number;
  count?: number;
  /** 粒子半边长（米）：小雪傀儡脚边 0.02，泰坦脚边 0.4 */
  size?: number;
  /** 旋得多大（米） */
  swirl?: number;
  color?: string;
  strength?: number;
};
export const Spindrift: React.FC<SpindriftProps> = ({ at, film, heading = 0, span = 40, height = 14, wind = 34, count = 700, size = 0.34, swirl = 4, color = '#e6f1ff', strength = 1 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(flecks(count, 517), overlay(driftVertex, { uSec: { value: 0 }, uSpan: { value: new THREE.Vector2() }, uWind: { value: 0 }, uSize: { value: 0 }, uSwirl: { value: 0 }, uBeat: { value: 0 } }));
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
  u.uSpan!.value.set(span, height);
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
