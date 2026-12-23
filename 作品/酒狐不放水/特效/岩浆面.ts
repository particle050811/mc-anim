// 一大片岩浆的顶面：方块贴图铺开只有一种颜色，被灯一照就发白，所以大的岩浆湖、岩浆海另用这个材质画。网格的局部坐标 x、y 就是格数，贴在 z 朝上的平面上；每帧改 uniforms.sec。
import * as THREE from 'three';

/** 岩浆的颜色（画面数值）：给铺在哪一面上的格坐标和秒。别的材质里要画岩浆也拿这一段 */
export const lavaGlsl = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float ridge( vec2 p ) { return 1.0 - abs( 2.0 * vn( p ) - 1.0 ); }
vec3 lavaColor( vec2 at, float sec ) {
  vec2 p = floor( at * 16.0 ) / 16.0, flow = vec2( vn( p * 0.18 + sec * 0.05 ), vn( p * 0.18 + 9.0 - sec * 0.04 ) ) * 2.4;
  float crack = pow( ridge( p * 0.42 + flow + sec * vec2( 0.05, 0.03 ) ), 5.0 ), fine = pow( ridge( p * 1.3 - flow * 0.6 - sec * 0.06 ), 7.0 );
  float heat = clamp( 0.16 + 0.75 * crack + 0.45 * fine + 0.22 * ( vn( p * 0.12 + sec * 0.08 ) - 0.4 ), 0.0, 1.0 );
  vec3 c = mix( vec3( 0.16, 0.015, 0.004 ), vec3( 0.80, 0.13, 0.015 ), smoothstep( 0.05, 0.42, heat ) );
  c = mix( c, vec3( 1.0, 0.50, 0.07 ), smoothstep( 0.42, 0.78, heat ) );
  c = mix( c, vec3( 1.0, 0.86, 0.38 ), smoothstep( 0.8, 1.0, heat ) );
  return c;
}`;

/** 一格 16 个像素，暗红的壳慢慢漂，缝里透出亮黄 */
export const lavaMaterial = () => new THREE.ShaderMaterial({
  uniforms: { sec: { value: 0 } },
  vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
#include <logdepthbuf_vertex>
}`,
  fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt;
uniform float sec;
${lavaGlsl}
void main() {
#include <logdepthbuf_fragment>
  gl_FragColor = vec4( lavaColor( vAt, sec ), 1.0 );
}`,
  toneMapped: false, fog: false,
});
