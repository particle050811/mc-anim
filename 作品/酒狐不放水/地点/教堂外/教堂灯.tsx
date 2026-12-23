// 教堂的灯 `ChurchLamps`：花窗从里头透出光来，正门洞里亮着，塔楼檐下和门廊底下挂灯笼。暗天底下教堂是第二个光源；压暗、世界劈开时跟着天光一起变（读 地狱天.ts 的 hellMood）。
// 教堂是现成的网格，不改它：每扇窗的玻璃后面垫一片亮的，隔着粉玻璃看就是里头点着灯；窗口外头再罩一层淡淡的光晕。镜头在教堂里时别放。
// 窗的位置从网格的粉玻璃面量出来的，坐标照教堂结构（x 东、y 上、z 南）。放在场景坐标那层。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useSelfLight } from '@engine/light/光照配比.ts';
import { churchLight } from '@库/地点/粉色教堂.tsx';
import { Builder, state } from '../基地/搭建.ts';
import { buildMeshes } from '../基地/网格.ts';
import { hellSkyGlsl, hellUniforms } from './地狱天.ts';
import { fieldMaterial } from './战场材质.ts';

type Side = 'south' | 'west' | 'east';
/** 一扇窗：朝哪边、横着从哪到哪、底和顶、玻璃在哪个面上、多亮 */
type Pane = readonly [side: Side, from: number, to: number, bottom: number, top: number, at: number, bright: number];
const mirrored = (panes: readonly Pane[]): Pane[] => panes.flatMap((p) => [p, p[0] === 'south' ? ([p[0], 87 - p[2], 87 - p[1], p[3], p[4], p[5], p[6]] as const) : (['east', p[1], p[2], p[3], p[4], 87 - p[5], p[6]] as const)]);
const panes: readonly Pane[] = [
  // 两座塔楼：下层一面两扇长窗，上层一扇大的
  ...mirrored([['south', 24, 27, 22, 29, 75.44, 1], ['south', 28, 31, 22, 29, 75.44, 0.92], ['south', 26, 29, 33, 42, 74, 0.86], ['west', 68, 71, 22, 29, 23.56, 0.9], ['west', 72, 75, 22, 29, 23.56, 0.9]]),
  // 正立面：十字窗、底下两扇、门楣上的花窗、后头山墙上的花窗
  ...mirrored([['south', 35, 38, 17, 20, 75, 0.95], ['south', 35, 38, 9, 15, 73.44, 1]]),
  ['south', 41, 46, 19, 23, 76.44, 1.1], ['south', 41, 46, 29, 33, 66.44, 0.8],
  // 中殿两侧
  ...mirrored([37, 43, 49, 55, 61].map((z): Pane => ['west', z, z + 3, 9, 16, 27.56, 0.85])),
  // 正门洞：门扇收起来了，里头亮着。排最后，着色器按编号认它
  ['south', 42, 45, 9, 12.2, 73.6, 0.94],
];
/** 北塔尖上那间四面都是玻璃的：里头搁一盏大灯 */
const beacon = { x: [41.6, 45.4], z: [22.6, 26.4], h: [57.6, 63] } as const;
/** 灯笼挂在哪一格，上头几节铁链 */
const lanterns: readonly (readonly [x: number, y: number, z: number, chain: number])[] = [...[23, 27, 31, 55, 59, 63].map((x) => [x, 17, 77, 0] as const), [41, 15, 76, 1], [45, 15, 76, 1]];

/** 场景坐标里的一片：四个角、窗里的 uv（格，从左下角起）、窗多大、亮度和编号 */
const quads = (out: number, margin: number) => {
  const pos: number[] = [], uv: number[] = [], size: number[] = [], trait: number[] = [];
  const add = (corner: (u: number, v: number) => readonly [number, number, number], w: number, h: number, bright: number, id: number) => {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      const a = -margin + u * (w + 2 * margin), c = -margin + v * (h + 2 * margin);
      pos.push(...corner(a, c));
      uv.push(a, c);
      size.push(w, h);
      trait.push(bright, id);
    }
  };
  panes.forEach(([side, from, to, bottom, top, at, bright], i) => {
    const w = to - from, h = top - bottom, d = at + (side === 'west' ? -out : out);
    if (side === 'south') add((u, v) => [from + u, -d, bottom + v], w, h, bright, i);
    else if (side === 'west') add((u, v) => [d, -(from + u), bottom + v], w, h, bright, i);
    else add((u, v) => [d, -(to - u), bottom + v], w, h, bright, i);
  });
  const { x, z, h } = beacon, tall = h[1] - h[0];
  add((u, v) => [x[0] + u, -(z[1] + out), h[0] + v], x[1] - x[0], tall, 1.2, 90);
  add((u, v) => [x[0] - out, -(z[0] + u), h[0] + v], z[1] - z[0], tall, 1.2, 91);
  add((u, v) => [x[1] + out, -(z[1] - u), h[0] + v], z[1] - z[0], tall, 1.2, 92);
  const g = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', pos, 3], ['uv', uv, 2], ['size', size, 2], ['trait', trait, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  return g;
};

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 size;
attribute vec2 trait;
varying vec2 vUv;
flat varying vec2 vSize;
flat varying vec2 vTrait;
void main() {
  vUv = uv; vSize = size; vTrait = trait;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentHead = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vUv;
flat varying vec2 vSize;
flat varying vec2 vTrait;
${hellSkyGlsl}
// 烛火：每扇窗自己跳自己的。抽空时只剩一点点；世界劈开那一下全灭，星光褪下去再慢慢亮回来一些，颜色偏冷
float lampLevel() { return vTrait.x * ( 0.93 + 0.14 * hellRing( hellMood.w * 2.3 + vTrait.y * 13.7, 997.0, vTrait.y ) ) * ( 1.0 - 0.95 * hellMood.x ) * ( 1.0 - 0.86 * hellMood.z ); }
vec3 lampTint( vec3 c ) { return mix( c, c.bgr * vec3( 0.8, 0.8, 1.3 ), 0.7 * hellMood.z ); }
`;
const paneShader = /* glsl */ `${fragmentHead}
void main() {
  #include <logdepthbuf_fragment>
  float u = vUv.x / vSize.x, v = vUv.y / vSize.y;
  // 底下烛火旺，往上暗下去；中间亮、两边暗，隐约有里头柱子的影子
  float glow = mix( 1.0, 0.34, smoothstep( 0.0, 1.0, v ) ) * ( 0.74 + 0.26 * sin( 3.1416 * clamp( u, 0.0, 1.0 ) ) );
  glow *= 1.0 - 0.32 * smoothstep( 0.30, 0.5, abs( fract( vUv.x * 0.5 + vTrait.y * 0.37 + vUv.y * 0.04 ) - 0.5 ) ) * smoothstep( 0.1, 0.6, v );
  // 门洞里是大厅的灯：匀，只有顶上和两边暗一点
  if ( vTrait.y == ${(panes.length - 1).toFixed(1)} ) glow = 0.86 - 0.22 * smoothstep( 0.55, 1.0, v ) - 0.16 * smoothstep( 0.3, 0.5, abs( u - 0.5 ) );
  vec3 c = mix( vec3( 0.98, 0.34, 0.24 ), vec3( 1.0, 0.70, 0.40 ), smoothstep( 0.35, 0.95, glow ) ) * ( 0.25 + 0.95 * glow );
  gl_FragColor = vec4( lampTint( c ) * lampLevel(), 1.0 );
}`;
const haloShader = /* glsl */ `${fragmentHead}
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = max( max( - vUv, vUv - vSize ), 0.0 );
  float out_ = length( d ), fade = exp( - out_ * 1.05 ) * smoothstep( 3.4, 1.6, out_ ) * mix( 1.0, 0.5, clamp( vUv.y / vSize.y, 0.0, 1.0 ) );
  gl_FragColor = vec4( lampTint( vec3( 1.0, 0.36, 0.22 ) ) * lampLevel() * fade * 0.20, 1.0 );
}`;

const build = () => {
  const uniforms = { ...hellUniforms };
  const pane = new THREE.Mesh(quads(-0.42, 0), new THREE.ShaderMaterial({ vertexShader, fragmentShader: paneShader, uniforms, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  const halo = new THREE.Mesh(quads(0.72, 3.4), new THREE.ShaderMaterial({ vertexShader, fragmentShader: haloShader, uniforms, fog: false, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const b = new Builder([20, 8, 74], [68, 22, 80]);
  b.part = '教堂的灯笼';
  for (const [x, y, z, chain] of lanterns) {
    b.put(x, y, z, state('lantern', { hanging: true, waterlogged: false }));
    for (let i = 1; i <= chain; i++) b.put(x, y + i, z, state('chain', { axis: 'y', waterlogged: false }));
  }
  const hung = buildMeshes({ grid: b }).parts.map(({ 种类: kind, geometry }) => new THREE.Mesh(geometry, fieldMaterial(kind)));
  [pane, halo, ...hung].forEach((m, i) => { m.name = `教堂灯-${i}`; m.frustumCulled = i > 1; });
  return [pane, halo, ...hung];
};

/** power 门口那盏亮几成；镜头还在门里时 glass 给 false：窗后头的亮片和灯笼不画，不然从里头看见 */
export const ChurchLamps: React.FC<{ power?: number; glass?: boolean }> = ({ power = 1, glass = true }) => {
  const meshes = useMemo(build, []);
  const [dim, , star, sec] = hellUniforms.hellMood.value.toArray() as [number, number, number, number];
  const level = (1 - 0.95 * dim) * (1 - 0.86 * star) * (1 + 0.05 * Math.sin(sec * 7.3) + 0.04 * Math.sin(sec * 12.9 + 1));
  return (
    <>
      {glass && meshes.map((m) => <primitive key={m.name} object={m} />)}
      {/* 门洞里漏出来的光：照亮门廊、台阶和门前那条路 */}
      <pointLight position={[43.5, -78.6, 12.4]} color="#ff9a62" intensity={150 * level * power} distance={26} decay={1.7} />
    </>
  );
};

const indoor = (hex: string) => new THREE.Color(hex).multiplyScalar(churchLight.skylight.strength).add(new THREE.Color(churchLight.ambient.色).multiplyScalar(churchLight.ambient.strength));
const [indoorTop, indoorFloor] = [indoor(churchLight.skylight.天), indoor(churchLight.skylight.ground)];
/** 教堂里的灯，数取共用的 churchLight（环境光并进半球光，算出来一样）。门外的场地不吃它（战场材质.ts 的 outdoorOnly）；镜头出了门 power 收到 0 */
export const ChurchIndoor: React.FC<{ power: number }> = ({ power }) => {
  useSelfLight(0.05 * (1 - power));
  return (
    <>
      <hemisphereLight color={indoorTop} groundColor={indoorFloor} intensity={power} position={[0, 0, 1]} />
      <directionalLight color={churchLight.directional.色} intensity={churchLight.directional.strength * power} position={churchLight.directional.dir} />
    </>
  );
};
