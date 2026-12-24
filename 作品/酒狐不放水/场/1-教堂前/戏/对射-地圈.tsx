// 画在地上的法术圈 `GroundRune`：亚波伦点名要砸哪儿、埋下的火陷阱都用它。平铺在地上的一片发光的线，两圈边、十二个往里指的尖、正中一颗六角星。红圈那一段接着用同一个，看着才是同一圈。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';

const plate = new THREE.PlaneGeometry(2.3, 2.3);
const ink = () => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Vector3(1, 0.3, 0.2) }, glow: { value: 1 }, open: { value: 1 }, spin: { value: 0 } },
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
uniform vec3 color;
uniform float glow, open, spin;
float line( float d, float w ) { return smoothstep( w, w * 0.35, abs( d ) ) + 0.45 * exp( - abs( d ) / ( w * 2.6 ) ); }
vec2 turned( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( p.x * c - p.y * s, p.x * s + p.y * c ); }
float tri( vec2 p, float r ) { return max( abs( p.x ) * 0.866 + p.y * 0.5, - p.y ) - r; }
void main() {
#include <logdepthbuf_fragment>
  float r = length( vAt );
  vec2 p = turned( vAt, spin ), q = turned( vAt, - spin * 0.6 );
  float a = atan( q.y, q.x ), seg = PI / 6.0, w = mod( a + seg * 0.5, seg ) - seg * 0.5, tick = max( abs( w ) * r * 5.0 - ( r - 0.68 ), r - 0.84 );
  float ink = line( r - 0.95, 0.022 ) + 0.7 * line( r - 0.86, 0.012 ) + 0.6 * line( r - 0.62, 0.012 ) + 0.55 * smoothstep( 0.02, - 0.01, tick ) * step( 0.68, r );
  ink += 0.55 * ( line( tri( p, 0.3 ), 0.013 ) + line( tri( - p, 0.3 ), 0.013 ) ) * step( r, 0.62 );
  float fill = 0.16 * smoothstep( 1.0, 0.2, r ), edge = smoothstep( open * 1.1, open * 1.1 - 0.12, r ), rush = exp( - abs( r - open * 1.05 ) * 16.0 ) * step( open, 0.99 );
  float light = ( ink + fill + 1.6 * rush ) * edge * glow * smoothstep( 1.12, 1.0, r );
  gl_FragColor = vec4( mix( color, vec3( 1.0, 0.9, 0.75 ), clamp( light - 0.9, 0.0, 0.55 ) ) * light, 1.0 );
}`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
});
/** at 地面上的圆心；radius 几格；glow 多亮（1 平常）；open 从圆心往外铺开几成；spin 转到几弧度 */
export const GroundRune: React.FC<{ at: V3; radius: number; color: Rgb; glow: number; open?: number; spin?: number }> = ({ at, radius, color, glow, open = 1, spin = 0 }) => {
  const material = useMemo(ink, []), u = material.uniforms;
  u.color!.value.set(...color); u.glow!.value = glow; u.open!.value = open; u.spin!.value = spin;
  return glow > 0.004 ? <mesh geometry={plate} material={material} position={[at[0], at[1], at[2] + 0.035]} scale={radius} renderOrder={2} /> : null;
};
