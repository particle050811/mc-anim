// 空气里的余烬和灰 `Embers`：底下岩浆海的热气托着火星往上飘，夹着几片慢慢往下落的灰。挂在 天光.tsx 里。
// 位置全在顶点着色器里算：每颗按自己的快慢一直走，走出镜头周围那只盒子就从对面绕回来，所以镜头走到哪儿都有，世界里的位置不跟着镜头动。教堂屋里不画。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { groundY } from './战场.ts';

const total = 2600;
const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner;
attribute vec4 seed;
attribute vec4 trait;
uniform float time;
uniform float amount;
uniform float glow;
uniform vec2 viewport;
varying vec2 vAt;
varying vec3 vTint;
const vec3 box = vec3( 64.0, 64.0, 30.0 );
void main() {
  vec3 eye = vec3( cameraPosition.x, - cameraPosition.z, cameraPosition.y );
  float ash = step( 0.80, trait.x );
  vec3 p = seed.xyz * box + vec3( 1.1, 0.7, mix( mix( 0.7, 2.7, trait.y ), - 0.32, ash ) ) * time;
  p.x += ( 0.5 + 0.8 * trait.z ) * sin( time * ( 0.5 + trait.y ) + trait.w * 40.0 );
  p.y += ( 0.5 + 0.8 * trait.w ) * sin( time * ( 0.4 + trait.x ) + trait.z * 40.0 );
  p.z += 0.35 * sin( time * 1.7 + seed.w * 60.0 );
  vec3 q = eye + mod( p - eye + 0.5 * box, box ) - 0.5 * box, edge = abs( q - eye ) / ( 0.5 * box );
  float near = 1.0 - smoothstep( 0.70, 1.0, max( edge.x, max( edge.y, edge.z ) ) );
  bool inChurch = q.x > 21.0 && q.x < 66.0 && q.y > - 78.0 && q.y < - 16.0 && q.z < 34.0;
  vec4 mv = modelViewMatrix * vec4( q, 1.0 );
  float dist = max( - mv.z, 0.01 ), pix = projectionMatrix[1][1] * 0.5 * viewport.y / dist, size = mix( 0.014, 0.042, trait.z * trait.z ) * mix( 1.0, 1.25, ash ), radius = max( size, 0.8 / pix );
  float alive = step( seed.w, amount ) * near * smoothstep( 0.6, 2.2, dist ) * step( ${(groundY + 0.06).toFixed(2)}, q.z ) * ( inChurch ? 0.0 : 1.0 ) * step( 0.0, - mv.z );
  // 火星一明一暗，越往上越暗越红；灰只映着一点火光
  float heat = clamp( 1.0 - ( q.z - ${groundY.toFixed(1)} ) / 26.0, 0.0, 1.0 ), blink = 0.55 + 0.45 * sin( time * mix( 3.0, 9.0, trait.w ) + trait.y * 50.0 );
  vec3 fire = mix( vec3( 0.80, 0.13, 0.04 ), vec3( 1.0, 0.56, 0.18 ), heat * blink ) * ( 0.35 + 0.65 * blink );
  vTint = mix( fire * glow, vec3( 0.30, 0.17, 0.17 ) * ( 0.4 + 0.6 * glow ), ash ) * alive * min( 1.0, ( size * size ) / ( radius * radius ) * 1.6 );
  vAt = corner;
  // 往上飘的那几颗顺着自己的方向拉长一点
  mv.xy += vec2( corner.x, corner.y * mix( 1.0 + 0.9 * trait.y, 1.0, ash ) ) * radius;
  gl_Position = alive > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAt;
varying vec3 vTint;
void main() {
  #include <logdepthbuf_fragment>
  float f = 1.0 - dot( vAt, vAt );
  if ( f <= 0.0 ) discard;
  gl_FragColor = vec4( vTint * f * f, 0.0 );
}`;

const viewport = new THREE.Vector4();
const build = () => {
  const rand = mulberry32(617), g = new THREE.InstancedBufferGeometry(), fill = () => new THREE.InstancedBufferAttribute(Float32Array.from({ length: total * 4 }, rand), 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', fill());
  g.setAttribute('trait', fill());
  g.instanceCount = total;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    uniforms: { time: { value: 0 }, amount: { value: 1 }, glow: { value: 1 }, viewport: { value: new THREE.Vector2(1, 1) } },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = '余烬';
  mesh.frustumCulled = false;
  mesh.renderOrder = 24;
  mesh.onBeforeRender = (gl) => {
    gl.getCurrentViewport(viewport);
    (material.uniforms.viewport!.value as THREE.Vector2).set(viewport.z, viewport.w);
  };
  return { mesh, uniforms: material.uniforms };
};

/** time 飘到第几秒（抽空那一小节几乎停住）；amount 有几成在；glow 火星多亮 */
export const Embers: React.FC<{ time: number; amount: number; glow: number }> = ({ time, amount, glow }) => {
  const { mesh, uniforms } = useMemo(build, []);
  uniforms.time!.value = time;
  uniforms.amount!.value = amount;
  uniforms.glow!.value = glow;
  return <primitive object={mesh} />;
};
