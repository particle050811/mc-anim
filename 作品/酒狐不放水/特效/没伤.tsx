// 没伤着的那几刀 `UnhurtHits`：画 没伤项.ts 的每一条，放在场景坐标那层。
// 烟一团团朝着镜头画：边上翻卷、有受光面和背光面，老了从稀的地方往里蚀碎，不是整团变淡，所以看得出是烟。颜色是画面数值，不吃场景灯：天是红的，照着画就成了红烟，和火分不开；明暗跟着场景走（明暗.ts），刚喷出来那两三帧被刀光照亮。
// 挡在脸和镜头之间的让开；贴着镜头的淡掉。团往镜头这边算近半个身位，不然被身子切出直边。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { beforeProject, type BeforeProject } from '@engine/core/稳定排序.ts';
import { groundY } from '../地点/教堂外/战场.ts';
import { Streaks } from './火星条.tsx';
import { strokeTexture } from './流光.tsx';
import { sceneLight } from './明暗.ts';
import { billowsOf, glintsOf, type Billow, type Unhurt } from './没伤项.ts';

/** 一次最多让开几张脸 */
const most = 3;
const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 corner;
attribute vec4 iAt;    // 在哪、半径
attribute vec4 iLook;  // 转了多少、蚀掉几成、透明度、种子
attribute vec4 iMove;  // 往哪飞（格/秒）、照亮几成
uniform vec3 faces[ ${most} ];
varying vec2 vAt;
varying vec4 vLook;
varying float vLit;
varying vec2 vTurn;
varying vec3 vView;
varying float vHeight;
varying vec3 vFace[ ${most} ];
void main() {
  vec4 mv = modelViewMatrix * vec4( iAt.xyz, 1.0 );
  vec2 off = corner * 1.25, fly = ( modelViewMatrix * vec4( iMove.xyz, 0.0 ) ).xy;
  float speed = length( fly ), c = cos( iLook.x ), s = sin( iLook.x );
  vAt = off;
  vTurn = vec2( c, s );
  // 刚喷出去时顺着飞的方向拉长
  if ( speed > 1e-3 ) { vec2 d = fly / speed; float k = 1.0 + min( 1.1, 0.05 * speed / max( iAt.w, 0.1 ) ); off = d * dot( off, d ) * k + ( off - d * dot( off, d ) ) / sqrt( k ); }
  float near = smoothstep( 0.35, 1.7, - mv.z - iAt.w );
  vLook = vec4( iLook.xy, iLook.z * near, iLook.w );
  vLit = iMove.w;
  mv.xy += off * iAt.w;
  vView = mv.xyz;
  vHeight = iAt.z + dot( vec3( off * iAt.w, 0.0 ), ( modelViewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz );
  for ( int i = 0; i < ${most}; i ++ ) vFace[ i ] = ( modelViewMatrix * vec4( faces[ i ], 1.0 ) ).xyz;
  // 往镜头这边挪：画面上位置不变，只是深度近了
  mv.xyz *= 1.0 - min( 0.4, 0.7 * iAt.w / max( - mv.z, 0.2 ) );
  gl_Position = near > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform int faceCount;
uniform float ground;
uniform float scene;
varying vec2 vAt;
varying vec4 vLook;
varying float vLit;
varying vec2 vTurn;
varying vec3 vView;
varying float vHeight;
varying vec3 vFace[ ${most} ];
float lump( vec2 q ) { return abs( texture2D( map, q ).b * 2.0 - 1.0 ); }
vec2 seat( vec2 p ) { return vec2( p.x * vTurn.x + p.y * vTurn.y, p.y * vTurn.x - p.x * vTurn.y ) * 0.17 + vec2( vLook.w, fract( vLook.w * 7.31 ) ); }
// 这一点烟有多厚：中间厚，边上一瓣一瓣往外鼓
float thick( vec2 p ) {
  return 1.0 - dot( p, p ) + 0.85 * ( lump( seat( p ) ) - 0.3 );
}
void main() {
  #include <logdepthbuf_fragment>
  // 细的皱褶只管边上怎么碎，不进明暗：明暗一细就成了石膏
  float h = thick( vAt ), fine = h + 0.55 * ( lump( seat( vAt ) * 2.3 + 0.37 ) - 0.3 ), cut = mix( 0.06, 1.4, vLook.y );
  float a = smoothstep( cut, cut + 0.62, fine ) * vLook.z * mix( 0.8, 0.5, vLook.y ) * smoothstep( 0.0, 0.3, vHeight - ground );
  for ( int i = 0; i < faceCount; i ++ ) {
    vec3 ray = normalize( vView );
    float reach = dot( vFace[ i ], ray );
    if ( length( vView ) < reach + 0.35 ) a *= mix( 0.05, 1.0, smoothstep( 0.3, 0.75, length( vFace[ i ] - ray * reach ) ) );
  }
  if ( a < 0.004 ) discard;
  const float e = 0.16;
  vec3 n = normalize( vec3( h - thick( vAt + vec2( e, 0.0 ) ), h - thick( vAt + vec2( 0.0, e ) ), 2.4 * e ) );
  // 光从左上来，底下和背后暗一档
  float light = 0.5 + 0.5 * dot( n, normalize( vec3( -0.42, 0.78, 0.46 ) ) );
  vec3 c = mix( vec3( 0.4, 0.37, 0.41 ), vec3( 0.9, 0.89, 0.92 ), smoothstep( 0.25, 0.95, light ) );
  c = mix( c * scene, vec3( 1.0 ), 0.5 * vLit );
  gl_FragColor = vec4( c * a, a );
}`;

const sizes = { iAt: 4, iLook: 4, iMove: 4 } as const, eye = new THREE.Vector3();
const build = (room: number) => {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of Object.entries(sizes)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * size), size));
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: strokeTexture() }, faces: { value: Array.from({ length: most }, () => new THREE.Vector3()) }, faceCount: { value: 0 }, ground: { value: 0 }, scene: { value: 1 } }, vertexShader, fragmentShader,
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  // 半透明的要从远到近画，镜头定了才排得了
  const write: BeforeProject = (camera) => {
    const list = mesh.userData.items as readonly Billow[];
    mesh.updateWorldMatrix(true, false);
    mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const gap = (b: Billow) => (b.p[0] - eye.x) ** 2 + (b.p[1] - eye.y) ** 2 + (b.p[2] - eye.z) ** 2;
    [...list].sort((x, y) => gap(y) - gap(x)).forEach((b, i) => {
      const put = (name: keyof typeof sizes, v: readonly number[]) => (geometry.getAttribute(name).array as Float32Array).set(v, i * sizes[name]);
      put('iAt', [...b.p, b.r]); put('iLook', [b.angle, b.erode, b.alpha, b.seed]); put('iMove', [...b.v, b.lit]);
    });
    for (const name of Object.keys(sizes)) geometry.getAttribute(name).needsUpdate = true;
  };
  mesh.userData[beforeProject] = write;
  return { geometry, material, mesh };
};
const Billows: React.FC<{ items: readonly Billow[]; faces: readonly V3[]; ground: number }> = ({ items, faces, ground }) => {
  const room = 2 ** Math.ceil(Math.log2(Math.max(64, items.length))), { geometry, material, mesh } = useMemo(() => build(room), [room]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  mesh.userData.items = items;
  mesh.renderOrder = 21;
  geometry.instanceCount = items.length;
  material.uniforms.ground!.value = ground;
  material.uniforms.scene!.value = sceneLight();
  material.uniforms.faceCount!.value = Math.min(most, faces.length);
  faces.slice(0, most).forEach((p, i) => (material.uniforms.faces!.value as THREE.Vector3[])[i]!.set(...p));
  return items.length ? <primitive object={mesh} /> : null;
};

/** faces 这一刻谁的脸别挡住：脸的中心，最多三张。ground 地面高，不给是战场的基岩顶面 */
export const UnhurtHits: React.FC<{ items: readonly Unhurt[]; sec: number; faces?: readonly V3[]; ground?: number }> = ({ items, sec, faces = [], ground = groundY }) => (
  <>
    <Billows items={billowsOf(items, sec, ground)} faces={faces} ground={ground} />
    <Streaks items={glintsOf(items, sec)} renderOrder={27} />
  </>
);
