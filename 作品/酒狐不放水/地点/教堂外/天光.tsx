// 战场的天光：粉紫的晚霞，太阳压在西南，教堂正立面吃得到光。用户 12-22 定四周跟樱花走、不要下界的暗红雾；晚霞的配色和时刻是 Agent 取的：法术、刀光、星空都要暗一点的底才亮得出来。
// engine 的主世界画法是物理大气，调不出粉天，这里自己画穹顶：竖向渐变、太阳那边的暖光、两层压扁的云、头顶几颗星。灯和投影用 engine 的部件。
// dim 压暗全场（世界斩蓄势），turn 把天转过去几天（星空褪掉前的快进），两个都是 0 就是平时。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { azimuthToVec } from '@engine/light/环境.ts';
import { SelfLightLayer, ShadowMainLight } from '@engine/light/环境部件.tsx';

const sunBase = { azimuthDeg: 221, elevationDeg: 17 } as const;
export const fieldExposure = 1.05;
const fogColor = new THREE.Color('#d79cbb');

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4( ( modelMatrix * vec4( position, 0.0 ) ).xyz * 900.0 + cameraPosition, 1.0 ); gl_Position = p.xyww; }`;
const fragmentShader = /* glsl */ `
varying vec3 vDir;
uniform vec3 sun;
uniform float day;
uniform float dim;
uniform float drift;
float hash21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash21( i ), hash21( i + vec2( 1, 0 ) ), f.x ), mix( hash21( i + vec2( 0, 1 ) ), hash21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 5; i++ ) { s += a * vnoise( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize( vDir );
  float h = max( d.z, 0.0 ), toSun = max( dot( d, sun ), 0.0 ), side = 0.5 + 0.5 * dot( normalize( d.xy ), normalize( sun.xy ) );
  vec3 low = mix( vec3( 0.86, 0.52, 0.70 ), vec3( 1.0, 0.76, 0.58 ), pow( side, 1.6 ) );
  vec3 mid = mix( vec3( 0.60, 0.42, 0.72 ), vec3( 0.86, 0.52, 0.72 ), side );
  vec3 high = vec3( 0.25, 0.25, 0.50 );
  vec3 c = mix( low, mid, smoothstep( 0.0, 0.26, h ) );
  c = mix( c, high, smoothstep( 0.18, 0.85, h ) );
  c += vec3( 1.0, 0.62, 0.34 ) * ( pow( toSun, 6.0 ) * 0.26 + pow( toSun, 60.0 ) * 0.5 );
  // 云：两层平铺的噪声，越近地平线压得越扁；朝太阳的边亮成杏色，背面是灰紫
  for ( int k = 0; k < 2; k++ ) {
    float lift = k == 0 ? 0.10 : 0.24, scale = k == 0 ? 0.85 : 1.7;
    vec2 q = d.xy / ( h + lift ) * scale + vec2( drift * ( 0.6 + 0.5 * float( k ) ), 3.7 * float( k ) );
    float n = fbm( q ), edge = fbm( q + sun.xy * 0.22 );
    float cover = smoothstep( 0.50, 0.74, n ) * smoothstep( 0.015, 0.10, h ) * ( k == 0 ? 0.92 : 0.5 );
    vec3 lit = mix( vec3( 0.56, 0.40, 0.62 ), vec3( 1.0, 0.74, 0.68 ), clamp( ( n - edge ) * 3.4 + 0.55 + 0.25 * side, 0.0, 1.0 ) );
    c = mix( c, lit, cover );
  }
  c += vec3( 1.0, 0.86, 0.66 ) * smoothstep( 0.9986, 0.9993, dot( d, sun ) ) * 1.6;
  vec2 cell = d.xy / ( h + 0.35 ) * 90.0;
  float star = step( 0.988, hash21( floor( cell ) ) ) * smoothstep( 0.42, 0.0, length( fract( cell ) - 0.5 ) );
  // 夜里：整片压成深蓝，星星出来
  c = mix( vec3( 0.045, 0.05, 0.12 ) + c * 0.05, c, day );
  c += vec3( 0.9, 0.92, 1.0 ) * star * mix( 0.9, 0.35 * smoothstep( 0.45, 0.9, h ), day );
  c = mix( c, vec3( 0.843, 0.612, 0.733 ) * day + vec3( 0.05, 0.05, 0.11 ) * ( 1.0 - day ), smoothstep( 0.03, -0.02, d.z ) );
  gl_FragColor = vec4( c * ( 1.0 - 0.93 * dim ), 1.0 );
}`;

/** 太阳这一刻在哪、天多亮：turn 每加 1 转过一天 */
const skyAt = (turn: number) => {
  const p = turn - Math.floor(turn);
  if (p < 1e-6) return { sun: azimuthToVec(sunBase.azimuthDeg, sunBase.elevationDeg), day: 1 };
  // 从傍晚起：落下去、过夜、东边升起、过中天、回到傍晚
  const phase = p * 360 + 180 - 17, elevation = Math.sin((phase * Math.PI) / 180) * 62, azimuth = sunBase.azimuthDeg + p * 360;
  return { sun: azimuthToVec(azimuth, Math.max(4, elevation)), day: smoothstep(-6, 14, elevation) };
};

export const FieldSky: React.FC<{ dim?: number; turn?: number; sec?: number; shadowFar?: number }> = ({ dim = 0, turn = 0, sec = 0, shadowFar = 260 }) => {
  const { sun, day } = skyAt(turn);
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false, uniforms: { sun: { value: new THREE.Vector3() }, day: { value: 1 }, dim: { value: 0 }, drift: { value: 0 } } }),
    [],
  );
  material.uniforms.sun!.value.set(...sun);
  material.uniforms.day!.value = day;
  material.uniforms.dim!.value = dim;
  material.uniforms.drift!.value = sec * 0.004 + turn * 3;
  const light = (0.12 + 0.88 * day) * (1 - 0.94 * dim);
  const fog = fogColor.clone().lerp(new THREE.Color('#0c0d1c'), 1 - day).multiplyScalar(1 - 0.93 * dim);
  return (
    <>
      <SelfLightLayer k={0.16 * light} />
      <fogExp2 attach="fog" args={[`#${fog.getHexString()}`, Math.sqrt(Math.LN2) / 420]} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <mesh material={material} frustumCulled={false} renderOrder={-100}>
          <sphereGeometry args={[1, 64, 40]} />
        </mesh>
        <ShadowMainLight lightDir={sun as V3} normalize 色="#ffd2a6" strength={4.4 * light} shadowFar={shadowFar} splitDist={300} />
        <hemisphereLight args={['#c9b4ea', '#8b6a78', 1.75 * light]} position={[0, 0, 1]} />
        <ambientLight color="#e6cfe0" intensity={0.32 * light} />
      </group>
    </>
  );
};
