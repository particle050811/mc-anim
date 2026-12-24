// 结算这一场的光和空气：`SlantSky` 是天和太阳，`AutumnAir` 是方尖碑的青光、补脸的灯和红叶。
// 时辰是白天，下午三四点（基地白天的样子用户看过，不改成傍晚）：太阳在画面左边略偏后，头骨朝镜头的面和正殿正面都在阴里，跳舞的她受光、跳出来。方向是拿基地的方块算过日照挑的：再往南偏，左边石灯笼的影子就压到她脚下，和她自己的影子连成一横条。
// 天用渐变蓝天加「只开云」那条路：开了大气，three 的雾就不算数，院子和后山分不出远近。
// 青光：每声尖啸一波，从碑顶顺着四层头骨往下淌，波头扫过哪一排，那一排的眼窝就亮起来；第一波赶在镜头前头，到埋着的那个头时她正好睁眼。
import { useThree } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { CloudOnlyAtmosphere } from '@engine/light/大气组件.tsx';
import { PhotonClouds } from '@engine/light/大气/云.ts';
import { SKY, SkyDome } from '@engine/light/天空.tsx';
import { azimuthToVec } from '@engine/light/环境.ts';
import { DirFogLayer, HeightFogLayer, SelfLightLayer, ShadowMainLight } from '@engine/light/环境部件.tsx';
import { blockAtlas } from '@engine/voxel/真实方块图集.ts';
import { level, obelisk } from '../../地点/基地/布局.ts';
import { Builder } from '../../地点/基地/搭建.ts';
import { buildMeshes } from '../../地点/基地/网格.ts';
import { baseData, type BaseLight } from '../../地点/基地/场景.tsx';
import { RedLeaves } from './红叶.tsx';

const ground = level.court + 1;
const sun = azimuthToVec(284, 24);
/** 方块光和灯笼：点亮，当点缀 */
export const slantLight: BaseLight = { block: 2.6, glow: 1.7, floor: 0.12 };

// ── 天和太阳 ──
const lin = (hex: string) => new THREE.Color(hex).toArray();
const [top, horizon, halo, sunlight] = [SKY.top, SKY.horizon, SKY.sunGlow, '#ffdca6'].map(lin) as [number[], number[], number[], number[]];
/** 和 SkyDome 白天那支同一条渐变：远处的云往这个颜色里融 */
const skyAt = (d: number[]) => {
  const k = smoothstep(-0.02, 0.45, d[2]!), s = Math.max(0, d[0]! * sun[0] + d[1]! * sun[1] + d[2]! * sun[2]) ** 6;
  return horizon.map((h, i) => lerp(h, top[i]!, k) + halo[i]! * s * 0.35);
};
const cloudLight = sunlight.map((c) => c * 5.6), cloudShade = skyAt([0, 0.626, 0.78]).map((c) => c * 5.4);

export const SlantSky: React.FC<{ eye: V3 }> = ({ eye }) => {
  useThree().gl.toneMappingExposure = 1;
  return (
    <>
      <SelfLightLayer k={0.1} />
      <fogExp2 attach="fog" args={['#d3cdbf', Math.sqrt(Math.LN2) / 900]} />
      <DirFogLayer opts={{ sunDir: [...sun], color: '#ffe3b0', strength: 0.8 }} />
      <HeightFogLayer params={{ start: ground, halfLife: 22, density: 0.0026 }} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <CloudOnlyAtmosphere sun={sun} skyAt={skyAt} light={cloudLight} ambient={cloudShade} skyKey="结算斜阳" />
        <PhotonClouds seaY={0} />
        <group position={eye}><SkyDome sun={sun} /></group>
        <ShadowMainLight lightDir={sun} normalize 色="#ffd592" strength={10} shadowFar={420} splitDist={300} />
        <hemisphereLight args={['#bfd3f4', '#96835f', 0.68]} position={[0, 0, 1]} />
        <ambientLight color="#dfe6f5" intensity={0.12} />
      </group>
    </>
  );
};

// ── 青光：叠在碑座那一堆方块上的一层。波扫到的地方加亮；头骨本来是全场最白的，顺手在这一层压下去，别跟她的脸抢 ──
/** 碑顶在哪；波从这里起，往下掉几格加上往外走几格就是走了多远 */
const crown: V3 = [obelisk.x + 0.5, -(obelisk.z + 0.5), ground + 5];
/** 第一声在 0.12 秒，之后每秒一声；波头每秒走几格：第一波 1.42 秒到埋着的那个头 */
const firstWave = 0.12, waveSpeed = 6.2, waveMax = 3;
const waveHead = (at: V3) => crown[2] - at[2] + Math.max(Math.abs(at[0] - crown[0]), Math.abs(at[1] - crown[1])) - 0.5;

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 tile;
uniform vec4 atlasGrid;
flat varying vec4 vRect;
varying vec2 vTile;
varying vec3 vAt;
varying vec3 vFace;
void main() {
  float col = mod( tile.x, atlasGrid.x ), row = floor( tile.x / atlasGrid.x );
  vTile = vec2( ( col + tile.y / 1024.0 ) / atlasGrid.x, ( row + tile.z / 1024.0 ) / atlasGrid.y );
  vec2 inset = vec2( atlasGrid.z );
  vRect = vec4( ( col + inset.x ) / atlasGrid.x, ( row + inset.y ) / atlasGrid.y, ( col + 1.0 - inset.x ) / atlasGrid.x, ( row + 1.0 - inset.y ) / atlasGrid.y );
  vAt = position;
  vFace = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position + normal * 0.0015, 1.0 );
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D map;
uniform vec3 crown;
uniform vec3 head;
uniform vec3 gain;
flat varying vec4 vRect;
varying vec2 vTile;
varying vec3 vAt;
varying vec3 vFace;
void main() {
  #include <logdepthbuf_fragment>
  vec4 texel = texture2D( map, clamp( vTile, vRect.xy, vRect.zw ) );
  if ( texel.a < 0.5 ) discard;
  vec3 paint = pow( texel.rgb, vec3( 0.4545 ) );
  // 波照像素格一格一格地走
  vec3 p = ( floor( ( vAt - vFace * 0.03 ) * 16.0 ) + 0.5 ) / 16.0;
  float far = crown.z - p.z + max( abs( p.x - crown.x ), abs( p.y - crown.y ) ) - 0.5;
  vec3 past = head - far;
  vec3 band = smoothstep( vec3( 0.0 ), vec3( 0.22 ), past ) * exp( - max( past, 0.0 ) * 1.5 ) * gain;
  vec3 after = smoothstep( vec3( 0.0 ), vec3( 0.12 ), past ) * exp( - max( past, 0.0 ) * 0.34 ) * gain;
  float glow = band.x + band.y + band.z;
  // 头骨的眼窝：头骨的侧面在格子的四分之一处（黑砖的在格子边上），离地三四个像素高的那两块深色
  float up = fract( p.z ), eye = step( 0.17, up ) * step( up, 0.27 ) * step( max( paint.r, paint.g ), 0.5 ) * step( abs( vFace.z ), 0.5 );
  vec2 inner = abs( abs( fract( vAt.xy ) - 0.5 ) - 0.25 );
  eye *= step( abs( vFace.x ) > 0.5 ? inner.x : inner.y, 0.02 );
  vec3 cyan = vec3( 0.20, 0.92, 0.86 );
  // 透明度那一格写底下的画面留几成：头骨在阴里的面留得少，朝天、朝太阳的留得多
  float bone = smoothstep( 0.36, 0.46, max( paint.r, paint.g ) ), sunny = max( step( 0.5, vFace.z ), step( vFace.x, -0.5 ) );
  gl_FragColor = vec4( cyan * glow * ( 0.10 + 0.62 * paint ) + vec3( 0.42, 1.0, 0.95 ) * eye * min( 1.0, after.x + after.y + after.z ), 1.0 - bone * mix( 0.36, 0.14, sunny ) );
}`;

const buildTiers = () => {
  const { grid } = baseData(), reach = 5, b = new Builder([obelisk.x - reach - 1, level.court - 1, obelisk.z - reach - 1], [obelisk.x + reach + 2, ground + 8, obelisk.z + reach + 2]);
  b.part = '青光扫过的那一堆';
  for (let y = level.court; y <= ground + 6; y++)
    for (let z = obelisk.z - reach; z <= obelisk.z + reach; z++) for (let x = obelisk.x - reach; x <= obelisk.x + reach; x++) { const s = grid.get(x, y, z); if (s) b.put(x, y, z, s); }
  const { rows, cols, cell, original } = blockAtlas();
  const uniforms = { map: { value: original }, atlasGrid: { value: new THREE.Vector4(cols, rows, 0.5 / cell, 0) }, crown: { value: new THREE.Vector3(...crown) }, head: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3() } };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const meshes = buildMeshes({ grid: b }).parts.map(({ 种类: kind, geometry }) => { const m = new THREE.Mesh(geometry, material); m.name = `青光-${kind}`; return m; });
  return { meshes, uniforms };
};

/** 几声尖啸各走到哪、多亮。头三声最亮；跳舞的时候压下去，别抢她；最后退开那一镜碑顶进画，再亮一点 */
const wavesAt = (t: number, danceAt: number, closeAt: number) => {
  const latest = Math.floor(t - firstWave);
  return Array.from({ length: waveMax }, (_, i) => {
    const k = latest - i, from = firstWave + k;
    if (k < 0) return { head: 0, gain: 0 };
    return { head: (t - from) * waveSpeed, gain: from < danceAt - 0.3 ? (k === 0 ? 1 : 0.8) : from < closeAt - 0.6 ? 0.18 : 0.36 };
  });
};

export type AutumnAirProps = {
  /** 场里的秒 */
  t: number;
  rig: Cam;
  /** 跳舞的她站在哪、埋着的那位的头在哪 */
  fox: V3; buried: V3;
  /** 起舞、退开收尾的时刻 */
  danceAt: number; closeAt: number;
};
export const AutumnAir: React.FC<AutumnAirProps> = ({ t, rig, fox, buried, danceAt, closeAt }) => {
  const { meshes, uniforms } = useMemo(buildTiers, []);
  const waves = wavesAt(t, danceAt, closeAt);
  uniforms.head.value.set(waves[0]!.head, waves[1]!.head, waves[2]!.head);
  uniforms.gain.value.set(waves[0]!.gain, waves[1]!.gain, waves[2]!.gain);
  const far = waveHead([buried[0], buried[1], ground + 0.4]);
  /** 补脸的小灯：贴在脸前不到一格，朝镜头那边。放远了会把地上的影子冲掉 */
  const [dx, dy] = [rig.pos[0] - fox[0], rig.pos[1] - fox[1]], n = Math.hypot(dx, dy) || 1, lamp: V3 = [fox[0] + (dx / n) * 0.95, fox[1] + (dy / n) * 0.95, fox[2] + 1.6];
  return (
    <>
      {meshes.map((m) => <primitive key={m.name} object={m} />)}
      {/* 碑顶那团青光，一声一跳；另两盏跟着波头往下走，照到近旁的人 */}
      <pointLight position={[crown[0], crown[1] - 0.9, crown[2] + 0.3]} color="#5ff2e4" intensity={26 * waves[0]!.gain * Math.exp(-(waves[0]!.head / waveSpeed) * 1.4)} distance={13} decay={1.6} />
      {waves.slice(0, 2).map(({ head, gain }, i) => {
        const k = clamp01((head - 1.6) / (far - 1.6));
        return <pointLight key={i} position={[crown[0], lerp(crown[1] - 1.2, buried[1] - 0.9, k), lerp(crown[2] - 0.6, ground + 1, k)]} color="#5ff2e4" intensity={9 * gain * smoothstep(0, 1.2, head) * (1 - smoothstep(far - 0.5, far + 2.4, head))} distance={5.5} decay={1.5} />;
      })}
      <pointLight position={lamp} color="#ffe9d2" intensity={0.95} distance={2.6} decay={1.5} />
      {/* 晒亮的石板往上映的暖光：床和史蒂夫朝镜头的一面全在阴里，不给就是一团黑。灯埋在地面底下，石板自己吃不到 */}
      <pointLight position={[fox[0] - 2.2, fox[1] - 1, ground - 0.5]} color="#ffdcb0" intensity={2.6} distance={5} decay={1.2} />
      <pointLight position={[buried[0] - 0.35, buried[1] - 1.5, ground + 1]} color="#ffd9b0" intensity={3.2} distance={4} decay={1.4} />
      {/* 埋着的那位背后是一整面黑砖，暗红的翅膀贴上去看不见：照亮她身后那几块，翅膀就显出来 */}
      <pointLight position={[buried[0], buried[1] + 0.05, ground + 0.95]} color="#5ff2e4" intensity={1.5} distance={2.6} decay={1.2} />
      <RedLeaves t={t} rig={rig} fox={fox} buried={buried} danceAt={danceAt} />
    </>
  );
};
