// 看穿那一镜的地下：地形见 地下洞.ts，这里画出来，再加岩浆湖往上飘的火星、柱子周围绕着的紫光点和照亮洞的几盏灯。放在场景坐标那层。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { baseLight, baseMaterial } from '../../地点/基地/材质.ts';
import { buildMeshes } from '../../地点/基地/网格.ts';
import { pillar } from '../../地点/教堂外/战场.ts';
import { lavaMaterial } from '../../特效/岩浆面.ts';
import { buildUnderground, lavaY } from './地下洞.ts';

let built: THREE.Mesh[] | undefined;
const rocks = () => (built ??= buildMeshes({ grid: buildUnderground() }).parts.map(({ 种类: kind, geometry }) => new THREE.Mesh(geometry, baseMaterial(kind))));

const center: V3 = [pillar.x, -pillar.z, pillar.y];
/** 湖面上飘起来的火星：各飘各的，飘到顶就从湖面重来 */
const embers = Array.from({ length: 150 }, (_, i) => {
  const r = mulberry32(900 + i * 7), a = r() * Math.PI * 2, d = 3 + r() * 13;
  return { x: center[0] + Math.cos(a) * d, y: center[1] + Math.sin(a) * d, up: 1.2 + r() * 2.4, phase: r() * 8, sway: 0.3 + r() * 0.7, size: 0.02 + r() * 0.045 };
});
const embersAt = (sec: number): GlowItem[] => embers.map((e) => {
  const h = ((sec * e.up + e.phase * e.up) % 17), k = h / 17, x = e.x + Math.sin(sec * 0.9 + e.phase) * e.sway, y = e.y + Math.cos(sec * 0.7 + e.phase * 2) * e.sway, z = lavaY + h;
  return { a: [x, y, z], b: [x, y, z + e.size * 1.6], w: e.size, color: [1, 0.36 + 0.24 * (1 - k), 0.06], alpha: Math.min(1, k * 8) * (1 - k), hot: 0 };
});
/** 绕着柱子慢慢升的紫光点 */
const motesAt = (sec: number): GlowItem[] => Array.from({ length: 54 }, (_, i) => {
  const r = mulberry32(1700 + i * 11), base = r() * Math.PI * 2, far = 0.8 + r() * 1.7, speed = 0.5 + r() * 0.8, h = (r() * 5 + sec * (0.5 + r() * 0.6)) % 5, a = base + sec * speed;
  const p: V3 = [center[0] + Math.cos(a) * far, center[1] + Math.sin(a) * far, center[2] + h];
  return { a: p, b: [p[0], p[1], p[2] + 0.05], w: 0.025, color: [0.55, 0.16, 1], alpha: Math.sin((h / 5) * Math.PI) * 0.9, hot: 0 };
});

/** rock：换一份石头来画（世界斩那一镜用剖开的），灯、岩浆湖、火星都一样 */
export const Underground: React.FC<{ sec: number; rock?: () => THREE.Mesh[] }> = ({ sec, rock = rocks }) => {
  const meshes = useMemo(() => rock(), [rock]), lava = useMemo(() => lavaMaterial(), []);
  lava.uniforms.sec!.value = sec;
  baseLight.block.value = 2.6;
  baseLight.glow.value = 0.62;
  baseLight.floor.value = 0.05;
  const breathe = 0.9 + 0.1 * Math.sin(sec * 3.1) * Math.sin(sec * 1.7);
  return (
    <>
      {meshes.map((m, i) => <primitive key={i} object={m} />)}
      <mesh material={lava} position={[center[0], center[1], lavaY + 0.03]}><planeGeometry args={[48, 48]} /></mesh>
      <pointLight position={[center[0], center[1], center[2] + 2.4]} color="#a04bff" intensity={95 * breathe} distance={20} decay={1.5} />
      <pointLight position={[center[0] - 1.6, center[1] - 1.8, center[2] + 1.6]} color="#c98cff" intensity={16} distance={7} decay={1.6} />
      {([[8, 6], [-9, 4], [2, -10]] as const).map(([x, y], i) => <pointLight key={i} position={[center[0] + x, center[1] + y, lavaY + 5]} color="#ff5a18" intensity={46 * breathe} distance={19} decay={1.5} />)}
      <GlowQuads items={[...embersAt(sec), ...motesAt(sec)]} />
    </>
  );
};
