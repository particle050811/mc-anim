// 半边天：世界劈成两半，头顶的地狱天也跟着裂，每半边世界扣着半个壳。颜色照 地狱天.ts 从 eye 看过去那样贴在壳的里面，壳跟着半边世界挪、转，没裂开时和 天光.tsx 的穹顶一模一样。
// 只画朝里的那一面：从维度外面看，挡在前头的壳壁看不见，像剖开的玻璃罩。断口、敞着的那头照方块格参差，贴着断口一圈亮边。放在半边世界的组里（场景坐标）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { hellSkyGlsl, hellUniforms } from '../../../地点/教堂外/地狱天.ts';
import type { Side } from '../../../地点/下界剖面/姿态.ts';
import { cosmicGlsl, cosmicIcons } from '../../../特效/星空.ts';

/** 壳的样子：正中、东西半长、北边多深、南边多深、多高；boxy 0 = 椭球，越大越像方盒子 */
export type ShellShape = { center: V3; half: number; north: number; south: number; top: number; boxy: number; /** 断口、敞口参差的格子多大，咬进去多深，边上掉多少零碎的单格（0～1） */ cell: number; bite: number; crumbs: number; /** 西头敞着：从最西边起多少格慢慢碎光 */ open?: number };
/** 罩在剖面那一块上头的：大全景用 */
export const smallShell: ShellShape = { center: [64, -pillar.z, groundY], half: 160, north: 173, south: 147, top: 118, boxy: 0.62, cell: 2, bite: 5, crumbs: 0.35, open: 120 };
/** 站在场地里抬头看的：远得看不出是个壳 */
export const bigShell: ShellShape = { center: [36, -pillar.z, groundY], half: 900, north: 900, south: 900, top: 900, boxy: 0, cell: 13, bite: 22, crumbs: 0.06 };

const geometryOf = ({ center, half, north, south, top, boxy }: ShellShape, side: Side) => {
  const nu = 128, nv = 48, s = side === 'north' ? 1 : -1, deep = side === 'north' ? north : south, e = 1 - boxy, position: number[] = [], index: number[] = [];
  const pow = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = (Math.PI * i) / nu, h = (Math.PI / 2) * (j / nv), flat = pow(Math.cos(h));
    position.push(center[0] + half * pow(Math.cos(a)) * flat, center[1] + s * deep * pow(Math.sin(a)) * flat, center[2] - 0.05 + top * pow(Math.sin(h)));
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
uniform vec4 torn;
uniform float cutAt;
uniform float heat;
uniform float west;
${hellSkyGlsl}
${cosmicGlsl}
void main() {
  #include <logdepthbuf_fragment>
  float from = abs( vAt.y - cutAt );
  vec3 cell = floor( vAt / torn.x ) * torn.x;
  float rough = mix( cosmicNoise( cell / ( torn.x * 5.0 ) ), cosmicHash( cell ), torn.w ), bite = ( abs( cell.y + 0.5 * torn.x - cutAt ) - rough * torn.y );
  if ( bite < 0.0 ) discard;
  float edge = exp( - bite / ( torn.y * 0.9 ) ) * 1.35;
  if ( torn.z > 0.0 ) {
    // 敞着的那头碎成一块一块，越靠外越稀
    float out_ = ( cell.x - west ) / torn.z, left = out_ * 1.25 - ( cosmicNoise( cell / ( torn.x * 7.0 ) + 9.0 ) * 0.6 + cosmicHash( cell + 5.0 ) * 0.4 );
    if ( left < 0.0 ) discard;
    edge = max( edge, 0.55 * exp( - left * 26.0 ) );
  }
  vec3 d = normalize( vAt - eye );
  vec3 c = hellSky( d, max( length( fwidth( d ) ) * 0.7, 1e-5 ) );
  gl_FragColor = vec4( c + vec3( 0.42, 0.66, 1.0 ) * edge * heat, 1.0 );
}`;
/** eye 从哪儿看出去的天；heat 断口的亮边多亮 */
export const SkyShell: React.FC<{ side: Side; shape: ShellShape; eye: V3; heat: number }> = ({ side, shape, eye, heat }) => {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometryOf(shape, side), new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: false, toneMapped: false, uniforms: { ...hellUniforms, icons: cosmicIcons(), eye: { value: new THREE.Vector3() }, torn: { value: new THREE.Vector4(shape.cell, shape.bite, shape.open ?? 0, shape.crumbs) }, cutAt: { value: -pillar.z }, heat: { value: 0 }, west: { value: shape.center[0] - shape.half } } }));
    m.frustumCulled = false;
    return m;
  }, [side, shape]);
  mesh.material.uniforms.eye!.value.set(...eye);
  mesh.material.uniforms.heat!.value = heat;
  return <primitive object={mesh} />;
};
