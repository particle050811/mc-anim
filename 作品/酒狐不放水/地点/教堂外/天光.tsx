// 战场的天光。这里是地狱顶上：没有云、没有太阳、没有蓝天、没有星星（用户 12-23），四周还是樱花树，不要下界的暗红雾和绯红菌林（用户 12-22）。
// 天是一个自己画的穹顶：头顶近黑，往下透出酒红，贴着地平线一圈是底下岩浆海映上来的火光。天压得暗，法术和刀光才亮得出来。
// 灯：地平线上的火光从侧面照过来（带影子），头顶一点冷紫的补光把人和花树从背景里分出来。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { azimuthToVec } from '@engine/light/环境.ts';
import { SelfLightLayer, ShadowMainLight } from '@engine/light/环境部件.tsx';

/** 火光从哪边照过来：西南，低低的，教堂正立面吃得到 */
const glowFrom = { azimuthDeg: 221, elevationDeg: 21 } as const;
export const fieldExposure = 1.05;

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4( ( modelMatrix * vec4( position, 0.0 ) ).xyz * 900.0 + cameraPosition, 1.0 ); gl_Position = p.xyww; }`;
const fragmentShader = /* glsl */ `
varying vec3 vDir;
uniform vec3 glow;
uniform float dim;
uniform float ember;
uniform float sec;
float hash21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash21( i ), hash21( i + vec2( 1, 0 ) ), f.x ), mix( hash21( i + vec2( 0, 1 ) ), hash21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec3 d = normalize( vDir );
  float h = max( d.z, 0.0 ), side = 0.5 + 0.5 * dot( normalize( d.xy ), normalize( glow.xy ) );
  vec3 c = mix( vec3( 0.150, 0.045, 0.085 ), vec3( 0.020, 0.008, 0.020 ), smoothstep( 0.02, 0.62, h ) );
  // 贴地的火光：一段高一段低，慢慢起伏
  float a = atan( d.y, d.x ), flicker = 0.72 + 0.28 * vnoise( vec2( a * 5.0 + 40.0, sec * 0.35 ) );
  float band = exp( -h * mix( 15.0, 8.0, ember ) ) * flicker * mix( 0.45, 1.0, side );
  c += vec3( 0.95, 0.27, 0.09 ) * band * mix( 0.42, 0.85, ember );
  c += vec3( 1.0, 0.55, 0.22 ) * exp( -h * 46.0 ) * side * mix( 0.20, 0.5, ember );
  gl_FragColor = vec4( c * ( 1.0 - 0.9 * dim ), 1.0 );
}`;

/** dim 压暗全场几成；ember 火光多旺（0～1）；star 世界劈开以后星空照进来几成 */
export const FieldSky: React.FC<{ dim?: number; ember?: number; star?: number; sec?: number; shadowFar?: number }> = ({ dim = 0, ember = 0.3, star = 0, sec = 0, shadowFar = 260 }) => {
  const from = azimuthToVec(glowFrom.azimuthDeg, glowFrom.elevationDeg);
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false, uniforms: { glow: { value: new THREE.Vector3() }, dim: { value: 0 }, ember: { value: 0 }, sec: { value: 0 } } }),
    [],
  );
  material.uniforms.glow!.value.set(...from);
  material.uniforms.dim!.value = dim;
  material.uniforms.ember!.value = ember;
  material.uniforms.sec!.value = sec;
  const light = 1 - 0.92 * dim, fog = new THREE.Color('#3a1420').lerp(new THREE.Color('#5a1d18'), ember).multiplyScalar(1 - 0.9 * dim);
  return (
    <>
      <SelfLightLayer k={0.13 * light} />
      <fogExp2 attach="fog" args={[`#${fog.getHexString()}`, Math.sqrt(Math.LN2) / 230]} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <mesh material={material} frustumCulled={false} renderOrder={-100}>
          <sphereGeometry args={[1, 64, 40]} />
        </mesh>
        <ShadowMainLight lightDir={from as V3} normalize 色="#ffa779" strength={(2.3 + 0.7 * ember) * light} shadowFar={shadowFar} splitDist={300} />
        <hemisphereLight args={['#9a7fd0', '#6b2f2c', (1.15 + 0.2 * ember) * light + 0.5 * star]} position={[0, 0, 1]} />
        <ambientLight color={star > 0 ? '#a9b8ff' : '#d3a9b6'} intensity={0.3 * light + 0.35 * star} />
      </group>
    </>
  );
};
