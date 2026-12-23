// 岩浆从断口往虚空里淌：断面上哪几列是岩浆，那一列就从液面淌出来，一格宽一条，越落越快，落远了断成一截一截、烧暗。离开断口几秒是时间的纯函数。
// 放在半边世界的组里（坐标没挪过的场景坐标）；断口朝哪边由 side 定。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import voxels from 'asset:数据/下界剖面/体素';
import { cellIndex, codeOf, slab } from '../../../地点/下界剖面/体素.ts';
import { lavaGlsl } from '../../../特效/岩浆面.ts';
import { lavaY } from '../地下洞.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 stream;
attribute vec2 along;
uniform float since;
uniform float toward;
varying vec2 vAlong;
varying float vAge;
varying vec4 vStream;
void main() {
  // stream：从哪一格淌（x、液面高）、出口快慢、种子；along：横着 0～1、从上到下 0～1
  float t = max( 0.0, since - stream.w * 0.5 ), age = along.y * t, out0 = 0.25 + stream.z * 2.4;
  vec3 p = vec3( stream.x + along.x + sin( age * 2.0 + stream.w * 40.0 ) * 0.10 * age, toward * ( 0.02 + out0 * age ), stream.y - 0.5 * 24.0 * age * age );
  vAlong = along;
  vAge = age;
  vStream = stream;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vAlong;
varying float vAge;
varying vec4 vStream;
uniform float since;
uniform float sec;
uniform vec2 dry;
${lavaGlsl}
void main() {
  #include <logdepthbuf_fragment>
  // 花纹钉在一股岩浆上：按它离开断口的时刻取，不按现在落到哪
  float born = sec - vAge, x = vStream.x + vAlong.x;
  vec2 grain = floor( vec2( x * 4.0, born * 26.0 ) );
  float torn = vn( grain * vec2( 0.5, 0.33 ) + vStream.w * 9.0 ) * 0.7 + h21( grain ) * 0.3, thin = smoothstep( 0.35, 2.6, vAge );
  if ( torn < thin * 0.86 || since <= 0.0 ) discard;
  // 干掉的那几股
  if ( abs( vStream.y - dry.x ) < 0.5 && fract( vStream.w * 7.31 + vStream.x * 0.618 ) < dry.y ) discard;
  vec3 c = lavaColor( vec2( x, born * 7.0 ), sec ) * 1.15 + vec3( 0.22, 0.05, 0.0 ) * exp( - vAge * 2.2 );
  c *= mix( 1.0, 0.42, smoothstep( 0.9, 3.4, vAge ) );
  gl_FragColor = vec4( c, 1.0 );
}`;

/** 断面这一侧哪几列在淌、从多高淌 */
const outlets = (side: Side): [x: number, top: number][] => {
  const px = png(voxels).px, lava = codeOf('minecraft:lava'), z = side === 'north' ? slab.cutZ - 1 : slab.cutZ, out: [number, number][] = [];
  for (let x = slab.x0; x < slab.x1; x++) for (let y = slab.y1 - 1; y >= slab.y0; y--) if (px[cellIndex(x, y, z)] === lava) { out.push([x, y + 1 - 1 / 9]); break; }
  // 藏柱子的洞里那一湖
  for (let x = 37; x < 69; x++) if (Math.abs(x + 0.5 - 52.5) > 2.4) out.push([x, lavaY]);
  return out;
};
const steps = 44;
const cache = new Map<Side, THREE.InstancedBufferGeometry>();
const geometryOf = (side: Side) => {
  let g = cache.get(side);
  if (g) return g;
  g = new THREE.InstancedBufferGeometry();
  const along: number[] = [], index: number[] = [];
  // 越往下段越长：按时间等分，快的地方自然拉开
  for (let i = 0; i <= steps; i++) { along.push(0, i / steps, 1, i / steps); if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(along.length / 2 * 3), 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 2));
  g.setIndex(index);
  const rand = mulberry32(side === 'north' ? 5 : 6), list = outlets(side), data = new Float32Array(list.length * 4);
  let speed = 0.3;
  list.forEach(([x, top], i) => { speed = Math.min(1, Math.max(0, speed + (rand() - 0.5) * 0.35)); data.set([x, top, speed, rand()], i * 4); });
  g.setAttribute('stream', new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = list.length;
  cache.set(side, g);
  return g;
};
/** since 断口裂开几秒了；drained 藏柱子那个洞里的湖流干了几成（岩浆海流不干） */
export const LavaFalls: React.FC<{ side: Side; since: number; sec: number; drained?: number }> = ({ side, since, sec, drained = 0 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometryOf(side), new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, toneMapped: false, fog: false, uniforms: { since: { value: 0 }, sec: { value: 0 }, dry: { value: new THREE.Vector2(lavaY, 0) }, toward: { value: side === 'north' ? -1 : 1 } } }));
    m.position.set(0, -slab.cutZ, 0);
    m.frustumCulled = false;
    return m;
  }, [side]);
  mesh.material.uniforms.since!.value = since;
  mesh.material.uniforms.sec!.value = sec;
  mesh.material.uniforms.dry!.value.y = drained;
  return since > 0 ? <primitive object={mesh} /> : null;
};
