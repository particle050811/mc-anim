// 半边天：世界劈成两半，头顶的地狱天也跟着裂，每半边世界扣着半个壳。颜色照 地狱天.ts 从 eye 看过去那样贴在壳的里面，壳跟着半边世界挪、转，没裂开时和 天光.tsx 的穹顶一模一样。
// 远得看不出是个壳。断口照方块格参差，贴着断口一圈亮边。放在半边世界的组里（场景坐标）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { hellSkyGlsl, hellUniforms } from '../../../地点/教堂外/地狱天.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';
import { noiseGlsl } from '../../../特效/星空.ts';

/** 正中、多大；断口参差的格子多大、咬进去多深、边上掉多少零碎的单格（0～1） */
const shell = { center: [36, -pillar.z, groundY] as V3, size: 2400, cell: 24, bite: 44, crumbs: 0.06 } as const;

const geometryOf = (side: Side) => {
  const nu = 128, nv = 48, s = side === 'north' ? 1 : -1, { center, size } = shell, position: number[] = [], index: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = (Math.PI * i) / nu, h = (Math.PI / 2) * (j / nv), flat = Math.cos(h);
    position.push(center[0] + size * Math.cos(a) * flat, center[1] + s * size * Math.sin(a) * flat, center[2] - 0.05 + size * Math.sin(h));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i, q = o + nu + 1; index.push(...(s > 0 ? [o, q, o + 1, o + 1, q, q + 1] : [o, o + 1, q, o + 1, q + 1, q])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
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
uniform vec3 eye;
uniform vec3 torn;
uniform float cutAt;
uniform float heat;
${hellSkyGlsl}
${noiseGlsl}
void main() {
  #include <logdepthbuf_fragment>
  float from = abs( vAt.y - cutAt );
  vec3 cell = floor( vAt / torn.x ) * torn.x;
  float rough = mix( cosmicNoise( cell / ( torn.x * 5.0 ) ), cosmicHash( cell ), torn.z ), bite = ( abs( cell.y + 0.5 * torn.x - cutAt ) - rough * torn.y );
  if ( bite < 0.0 ) discard;
  float edge = exp( - bite / ( torn.y * 0.34 ) ) * 1.5;
  vec3 d = normalize( vAt - eye );
  vec3 c = hellSky( d, max( length( fwidth( d ) ) * 0.7, 1e-5 ) );
  gl_FragColor = vec4( c + vec3( 0.42, 0.66, 1.0 ) * edge * heat, 1.0 );
}`;
/** eye 从哪儿看出去的天；heat 断口的亮边多亮 */
export const SkyShell: React.FC<{ side: Side; eye: V3; heat: number }> = ({ side, eye, heat }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometryOf(side), new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: false, toneMapped: false, uniforms: { ...hellUniforms, eye: { value: new THREE.Vector3() }, torn: { value: new THREE.Vector3(shell.cell, shell.bite, shell.crumbs) }, cutAt: { value: -pillar.z }, heat: { value: 0 } } }));
    m.frustumCulled = false;
    return m;
  }, [side]);
  mesh.material.uniforms.eye!.value.set(...eye);
  mesh.material.uniforms.heat!.value = heat;
  return <primitive object={mesh} />;
};
