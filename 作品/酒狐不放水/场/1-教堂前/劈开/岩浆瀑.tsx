// 岩浆从断口往虚空里淌：断面上连着的一溜岩浆是一整片，从液面翻出来往下落。刚出来连成片，落快了从中间撕成几股，再往下断成一截一截、烧暗。离开断口几秒是时间的纯函数。
// 放在半边世界的组里（坐标没挪过的场景坐标）；断口朝哪边由 side 定。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { png } from '@engine/model/贴图.ts';
import voxels from 'asset:数据/下界剖面/体素';
import { cellIndex, codeOf, slab } from '../../../地点/下界剖面/体素.ts';
import { lavaGlsl } from '../../../特效/岩浆面.ts';
import { lavaY } from '../地下洞.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float down;
attribute float rim;
uniform float since;
uniform float toward;
varying float vX;
varying float vAge;
varying float vRim;
${lavaGlsl}
void main() {
  // position：从哪一列淌、液面多高；down 从上到下 0～1；rim 离这一片的边几格。几时淌出来、冲出去多快都跟着列慢慢变，挨着的两列不会岔开
  float x = position.x, top = position.z, lag = 0.42 * vn( vec2( x * 0.21, top + 3.0 ) ) + 0.10 * vn( vec2( x * 1.1 + 5.0, top ) ) + 0.25 * exp( - rim * 0.9 ), t = max( 0.0, since - lag ), age = down * t;
  float push = 0.7 + 1.3 * vn( vec2( x * 0.16 + 9.0, top ) ), sway = ( vn( vec2( x * 0.7, 2.0 * ( since - age ) ) ) - 0.5 ) * 0.5 * age;
  vec3 p = vec3( x + sway, toward * ( 0.02 + push * age ), top - 12.0 * age * age );
  vX = x;
  vAge = age;
  vRim = rim;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vX;
varying float vAge;
varying float vRim;
uniform float sec;
${lavaGlsl}
void main() {
  #include <logdepthbuf_fragment>
  // 花纹钉在这一股岩浆上：按它离开断口的时刻取，不按现在落到哪
  float born = sec - vAge, x = floor( vX * 6.0 ) / 6.0, beat = floor( born * 30.0 ) / 30.0;
  // 先顺着流的方向撕成股，再横着断开
  float strand = vn( vec2( x * 1.25, beat * 0.9 ) ) * 0.65 + vn( vec2( x * 3.4 + 7.0, beat * 1.6 ) ) * 0.35, bead = vn( vec2( x * 2.2 + 3.0, beat * 9.0 ) );
  float tear = 0.72 * smoothstep( 0.50, 1.45, vAge + 0.12 * exp( - vRim ) ), drop = 0.75 * smoothstep( 0.85, 1.9, vAge );
  if ( strand < tear || bead < drop ) discard;
  float edge = smoothstep( 0.0, 0.12, strand - tear );
  vec3 c = lavaColor( vec2( vX, born * 5.0 ), sec );
  // 刚翻出来的地方最亮，撕开的边先凉
  c = c * mix( 0.62, 1.12, edge ) + vec3( 0.34, 0.10, 0.01 ) * exp( - vAge * 4.0 );
  c *= mix( 1.0, 0.46, smoothstep( 0.8, 2.2, vAge ) );
  gl_FragColor = vec4( c, 1.0 );
}`;

type Run = { from: number; to: number; top: number };
/** 断面这一侧哪几段连着的岩浆在淌、从多高淌 */
const outlets = (side: Side): Run[] => {
  const px = png(voxels).px, lava = codeOf('minecraft:lava'), z = side === 'north' ? slab.cutZ - 1 : slab.cutZ, out: Run[] = [];
  const add = (x: number, top: number) => { const last = out[out.length - 1]; if (last && last.to === x && last.top === top) last.to = x + 1; else out.push({ from: x, to: x + 1, top }); };
  for (let x = slab.x0; x < slab.x1; x++) for (let y = slab.y1 - 1; y >= slab.y0; y--) if (px[cellIndex(x, y, z)] === lava) { add(x, y + 1 - 1 / 9); break; }
  // 藏柱子的洞里那一湖，中间让柱子隔开
  for (let x = 37; x < 69; x++) if (Math.abs(x + 0.5 - 52.5) > 2.4) add(x, lavaY);
  return out;
};
const steps = 64;
const cache = new Map<Side, THREE.BufferGeometry>();
const geometryOf = (side: Side) => {
  let g = cache.get(side);
  if (g) return g;
  const position: number[] = [], down: number[] = [], rim: number[] = [], index: number[] = [];
  for (const { from, to, top } of outlets(side)) {
    const wide = (to - from) * 3, start = down.length;
    // 越往下段越长：按时间等分，快的地方自然拉开
    for (let j = 0; j <= steps; j++) for (let i = 0; i <= wide; i++) {
      position.push(from + i / 3, 0, top);
      down.push(j / steps);
      rim.push(Math.min(i, wide - i) / 3);
      if (i && j) { const o = start + j * (wide + 1) + i, q = o - wide - 1; index.push(q - 1, o - 1, q, q, o - 1, o); }
    }
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('down', new THREE.Float32BufferAttribute(down, 1));
  g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1));
  g.setIndex(index);
  cache.set(side, g);
  return g;
};
/** since 岩浆开始淌几秒了 */
export const LavaFalls: React.FC<{ side: Side; since: number; sec: number }> = ({ side, since, sec }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometryOf(side), new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, toneMapped: false, fog: false, uniforms: { since: { value: 0 }, sec: { value: 0 }, toward: { value: side === 'north' ? -1 : 1 } } }));
    m.position.set(0, -slab.cutZ, 0);
    m.frustumCulled = false;
    return m;
  }, [side]);
  mesh.material.uniforms.since!.value = since;
  mesh.material.uniforms.sec!.value = sec;
  return since > 0 ? <primitive object={mesh} /> : null;
};
