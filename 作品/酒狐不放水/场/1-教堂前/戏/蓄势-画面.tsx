// 蓄势那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。
// Extra：半空里的法术墙（蓄势-法术阵.tsx）、腰上的刀和符文环（蓄势-腰刀.tsx）、停在她身边的花瓣。
// Overlay：抽空那一小节把画面压到近黑、颜色抽掉大半，只留她手边那一小圈冷光。
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { BreakingWall } from '../劈开/法术碎.tsx';
import { b, toCut } from './交接.ts';
import { closeUps, spellSec } from './蓄势.ts';
import { SpellWall } from './蓄势-法术阵.tsx';
import { near, stopAt, wallEnd } from './蓄势-法术阵项.ts';
import { WaistBlade } from './蓄势-腰刀.tsx';
import { cutIn } from './世界斩.ts';
export { SpellWall };

// ── 停在半空的花瓣 ──
/** 樱花瓣：五像素见方的一小片，根上深、尖上缺一角 */
const petalShape = ['.aab.', 'aabbb', 'abbbc', '.bbcc', '..cc.'];
const petalTint: Record<string, readonly [number, number, number]> = { a: [246, 170, 200], b: [252, 206, 224], c: [255, 230, 238] };
let petalTexture: THREE.DataTexture | undefined;
const petalMap = () => {
  if (petalTexture) return petalTexture;
  const data = new Uint8Array(100);
  petalShape.forEach((row, y) => [...row].forEach((c, x) => { const tint = petalTint[c]; if (tint) data.set([...tint, 255], (y * 5 + x) * 4); }));
  petalTexture = new THREE.DataTexture(data, 5, 5, THREE.RGBAFormat);
  petalTexture.colorSpace = THREE.SRGBColorSpace;
  petalTexture.magFilter = petalTexture.minFilter = THREE.NearestFilter;
  petalTexture.needsUpdate = true;
  return petalTexture;
};
const petalCount = 64;
/** 跟着浪里的风从正东卷过来，停拍那一刻正好散在她身边；之后极慢地转、极慢地落 */
const Petals: React.FC<{ t: number }> = ({ t }) => {
  const { geometry, material } = useMemo(() => ({ geometry: new THREE.PlaneGeometry(0.075, 0.075), material: new THREE.MeshStandardMaterial({ map: petalMap(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: '#ffffff', emissiveMap: petalMap(), emissiveIntensity: 0.12 }) }), []);
  if (t < b(31, 1.9) || t >= toCut.t + 0.3) return null;
  const rand = mulberry32(2026), u = spellSec(t) - stopAt;
  return (
    <>
      {Array.from({ length: petalCount }, (_, i) => {
        const r = [rand(), rand(), rand(), rand(), rand(), rand(), rand()] as const, speed = 7 + 8 * r[3];
        const at = near(lerp(-1.6, 3.4, r[0]) - speed * u, lerp(-2, 2, r[1]) + 0.35 * Math.sin(u * 5 + i), lerp(0.15, 2.6, r[2] ** 0.8) - 1.1 * u);
        return <mesh key={i} geometry={geometry} material={material} position={at} rotation={[r[4] * 6.3 + u * (6 + 9 * r[3]), r[5] * 6.3 + u * (9 - 14 * r[2]), r[6] * 6.3 + u * 5]} scale={0.7 + 0.6 * r[6]} />;
      })}
    </>
  );
};

/** 离镜头近的面片淡掉，不糊住整屏；最后一镜地上的尖牙离镜头三格，要画实 */
const fadeAt = (t: number) => (t < closeUps.figure ? wideFade : lastFade), wideFade = [1.4, 3.2] as const, lastFade = [0.8, 1.7] as const;
/** 出刀那一镜比重拍早一帧切进来，机位就在停着的剑中间：切过去就换成 法术碎.tsx 的画法（贴着镜头的几发不画），不然她鼻尖前那把剑会盖着脸闪一帧 */
const wallAt = (t: number) => (t < cutIn ? <SpellWall t={t} /> : t < wallEnd && <BreakingWall t={wallEnd} />);
export const Extra: React.FC<{ t: number }> = ({ t }) => (
  <>
    <ParticleNearFade.Provider value={fadeAt(t)}><nearFadeContext.Provider value={fadeAt(t)}>{wallAt(t)}</nearFadeContext.Provider></ParticleNearFade.Provider>
    <WaistBlade t={t} />
    <Petals t={t} />
  </>
);

// ── 压黑 ──
/** 每一镜压成什么样：留亮的那一圈看着哪、多大（画面高的几成），圈外压到几成亮、颜色留几成 */
type Veil = { from: number; at: V3; radius: number; rest: number; color: number };
const veils: readonly Veil[] = [
  { from: stopAt, at: near(0.1, 0.1, 0.8), radius: 0.34, rest: 0.5, color: 0.62 },
  { from: closeUps.nose, at: near(0.7, 0.12, 1.02), radius: 1.2, rest: 0.4, color: 0.8 },
  { from: closeUps.ring, at: near(0.05, 0.25, 0.7), radius: 1, rest: 0.3, color: 0.75 },
  { from: closeUps.eyes, at: near(0.56, 0.13, 1.03), radius: 1.05, rest: 0.4, color: 0.9 },
  { from: closeUps.thumb, at: near(-0.05, 0.22, 0.75), radius: 1.15, rest: 0.36, color: 0.85 },
  { from: closeUps.figure, at: near(0.1, 0.1, 1.2), radius: 1.5, rest: 0.55, color: 0.75 },
];
export const Overlay: React.FC<{ t: number; rig: Cam }> = ({ t, rig }) => {
  if (t < stopAt || t >= cutIn) return null;
  const veil = [...veils].reverse().find((s) => t >= s.from)!, k = easeOutCubic(clamp01((t - stopAt) / 0.16)), seen = projectToPicture(makeCamera(rig, 16, 9), veil.at, 1, 1);
  const place = `ellipse ${((veil.radius * 100 * 9) / 16).toFixed(2)}% ${(veil.radius * 100).toFixed(2)}% at ${(seen.x * 100).toFixed(2)}% ${(seen.y * 100).toFixed(2)}%`;
  // 从中心往外一路匀着暗下去，不留一圈看得见的边；暗的地方带一点冷
  const stops = Array.from({ length: 9 }, (_, i) => { const r = i / 8, v = lerp(1, lerp(1, veil.rest, smoothstep01(r)), k); return `rgb(${[0.9, 0.95, 1.1].map((c) => Math.round(255 * Math.min(1, lerp(1, c, k * r) * v))).join(',')}) ${(r * 100).toFixed(1)}%`; });
  return (
    <>
      <AbsoluteFill style={{ mixBlendMode: 'saturation', background: 'rgb(128,128,128)', opacity: (1 - veil.color) * k }} />
      <AbsoluteFill style={{ mixBlendMode: 'multiply', background: `radial-gradient(${place}, ${stops.join(', ')})` }} />
    </>
  );
};
