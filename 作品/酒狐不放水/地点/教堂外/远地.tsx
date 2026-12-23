// 网格外面的平地 `FarPlain`：基岩一直铺到天边，裂开一道道缝，底下的岩浆从缝里透上来，越远越密，最后和地平线上的火光连成一片。
// 几块大平面围着方块网格；东边那块世界劈开以后分成两半，竖槽一直通到天边。只有几十格外、镜头升高时看得见，所以不吃灯，明暗自己算。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { hellSkyGlsl, hellUniforms } from './地狱天.ts';
import { bounds, groundY, trench } from './战场.ts';

export const farSize = 2400;
/** half：世界劈成两半时只画刀口北边或南边的那一半 */
const plates = (cut: boolean, half?: 'north' | 'south') => {
  const [x0, , z0] = bounds.min, [x1, , z1] = bounds.max, [a, b] = [trench.z - trench.half, trench.z + trench.half];
  if (half) return (half === 'north' ? [[x0 - farSize, z0 - farSize, x1 + farSize, z0], [x0 - farSize, z0, x0, trench.z], [x1, z0, x1 + farSize, trench.z]] : [[x0 - farSize, z1, x1 + farSize, z1 + farSize], [x0 - farSize, trench.z, x0, z1], [x1, trench.z, x1 + farSize, z1]]) as [number, number, number, number][];
  return [
    [x0 - farSize, z0 - farSize, x1 + farSize, z0],
    [x0 - farSize, z1, x1 + farSize, z1 + farSize],
    [x0 - farSize, z0, x0, z1],
    ...(cut ? [[x1, z0, x1 + farSize, a], [x1, b, x1 + farSize, z1]] : [[x1, z0, x1 + farSize, z1]]),
  ] as [number, number, number, number][];
};
const geometryOf = (cut: boolean, half?: 'north' | 'south') => {
  const g = new THREE.BufferGeometry(), y = groundY - 0.02;
  g.setAttribute('position', new THREE.Float32BufferAttribute(plates(cut, half).flatMap(([x0, z0, x1, z1]) => [x0, -z1, y, x1, -z1, y, x1, -z0, y, x0, -z1, y, x1, -z0, y, x0, -z0, y]), 3));
  return g;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt;
${hellSkyGlsl}
// 离最近一道缝多远（格）：散点分地盘，两块地盘的交界就是缝
float seam( vec2 p, float cell ) {
  vec2 i = floor( p / cell ), f = fract( p / cell );
  float a = 9.0, b = 9.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 g = vec2( float( x ), float( y ) ), o = vec2( hellHash( i + g ), hellHash( i + g + 57.0 ) ), r = g + o - f;
    float d = dot( r, r );
    if ( d < a ) { b = a; a = d; } else if ( d < b ) b = d;
  }
  return ( sqrt( b ) - sqrt( a ) ) * cell;
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y ), ray = vAt - eye;
  float dist = length( ray ), out_ = length( max( abs( vAt.xy - vec2( 48.0, - 100.0 ) ) - vec2( 100.0, 90.0 ), 0.0 ) );
  vec2 block = floor( vAt.xy );
  // 一个像素盖住多少格：缝比它细的时候按平均亮度画，远处不闪
  float foot = max( length( fwidth( vAt.xy ) ), 1e-3 );
  float open = smoothstep( 10.0, 260.0, out_ ), wide = mix( 0.5, 2.6, open ), d = seam( block + 0.5, 46.0 ), thin = seam( block + 31.5, 15.0 );
  float lava = max( smoothstep( wide + foot, 0.0, d ), 0.7 * smoothstep( wide * 0.45 + foot, 0.0, thin ) * step( 0.45, hellRing( block.x / 60.0, 997.0, block.y / 60.0 ) ) );
  lava = mix( lava, 0.16 + 0.3 * open, smoothstep( 4.0, 30.0, foot ) ) * open;
  float pulse = 0.72 + 0.4 * hellRing( vAt.x / 40.0, 997.0, vAt.y / 40.0 + hellMood.w * 0.25 );
  float grit = mix( hellHash( block ), 0.5, smoothstep( 0.4, 3.0, foot ) );
  vec3 c = vec3( 0.082, 0.052, 0.066 ) * ( 0.7 + 0.6 * grit ) + vec3( 0.15, 0.026, 0.014 ) * open * smoothstep( 14.0, 0.0, d );
  c += mix( vec3( 0.85, 0.20, 0.05 ), vec3( 1.0, 0.62, 0.22 ), lava ) * lava * pulse * mix( 0.5, 0.85, hellMood.y );
  c = hellFinish( c, 0.0 );
  float fog = 1.0 - exp( - pow( dist / 900.0, 1.6 ) );
  gl_FragColor = vec4( mix( c, hellHaze( normalize( vec3( ray.xy, 0.0 ) ) ) * vec3( 0.62, 0.50, 0.50 ), fog ), 1.0 );
}`;

export const FarPlain: React.FC<{ cut?: boolean; half?: 'north' | 'south' }> = ({ cut = false, half }) => {
  const geometry = useMemo(() => geometryOf(cut, half), [cut, half]);
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: false, toneMapped: false, uniforms: { ...hellUniforms } }), []);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
};
