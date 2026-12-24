// 蓄势那一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。
// Extra：半空里的法术墙（蓄势-法术阵.tsx）、擦身而过的两块陨石、腰上的刀（蓄势-腰刀.tsx）、停在酒狐身边的花瓣。
// Overlay：抽空那一小节把画面压暗、颜色抽掉一些，先是整片天，再一路收到酒狐脸上、手上。
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { DustPuffs } from '@库/特效/烟尘团.tsx';
import { ParticleNearFade } from '@库/特效/粒子面片.tsx';
import { FireRocks } from '../../../特效/火陨石.tsx';
import { BreakingWall } from '../劈开/法术碎.tsx';
import { b, toCut } from './交接.ts';
import { spellSec } from './蓄势.ts';
import { SpellWall } from './蓄势-法术阵.tsx';
import { wallEnd } from './蓄势-法术阵项.ts';
import { focus, near, shotFrom, stopAt } from './蓄势-机位.ts';
import { chipAt, chips, missBursts, misses, missPuffs } from './蓄势-落石.ts';
import { WaistBlade } from './蓄势-腰刀.tsx';
import { cutIn } from './世界斩.ts';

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
const petalCount = 90;
/** 跟着浪里的风从正东卷过来，停拍那一刻正好散在酒狐身边；之后极慢地转、极慢地落 */
const Petals: React.FC<{ t: number }> = ({ t }) => {
  const { geometry, material } = useMemo(() => ({ geometry: new THREE.PlaneGeometry(0.075, 0.075), material: new THREE.MeshStandardMaterial({ map: petalMap(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: '#ffffff', emissiveMap: petalMap(), emissiveIntensity: 0.12 }) }), []);
  if (t < b(31, 2) || t >= toCut.t + 0.3) return null;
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

/** 离镜头近的面片淡掉，不糊住整屏：镜头要从停着的法术中间穿过去，近到半格才淡 */
const fade = [0.45, 1.1] as const;
/** 推镡那一镜画面里只留左手、镡和鞘口、缝里的光：停在半空的法术、身后炸开的火都不画。
 * 出刀那一镜比重拍早一帧切进来，机位就在停着的剑中间：切过去就换成 法术碎.tsx 的画法（贴着镜头的几发不画），不然酒狐鼻尖前那把剑会盖着脸闪一帧 */
const wallAt = (t: number) => (t < shotFrom.thumb ? <SpellWall t={t} /> : t >= cutIn && t < wallEnd && <BreakingWall t={wallEnd} />);
const stone = new THREE.MeshStandardMaterial({ color: '#4a4038', roughness: 0.9 }), cube = new THREE.BoxGeometry(1, 1, 1);
/** 擦着酒狐砸在身后的两块陨石，和炸开的火、尘、碎石；跟着全场一起停 */
const Misses: React.FC<{ t: number; rig: Cam }> = ({ t, rig }) => {
  const sec = spellSec(t);
  if (t < misses[0]!.rock.from || t >= shotFrom.thumb) return null;
  return (
    <>
      <FireRocks items={misses.map((m) => m.rock)} sec={sec} />
      <HitBursts plans={missBursts} sec={sec} cam={rig} />
      <DustPuffs puffs={missPuffs} sec={sec} />
      {chips.map((c, i) => { const u = sec - c.hit; return u < 0 ? null : <mesh key={i} geometry={cube} material={stone} position={chipAt(c, sec)} rotation={[c.spin[0] * u, c.spin[1] * u, c.spin[2] * u]} scale={c.size} castShadow />; })}
    </>
  );
};
export const Extra: React.FC<{ t: number; rig: Cam }> = ({ t, rig }) => (
  <>
    <ParticleNearFade.Provider value={fade}><nearFadeContext.Provider value={fade}>{wallAt(t)}<Misses t={t} rig={rig} /></nearFadeContext.Provider></ParticleNearFade.Provider>
    <WaistBlade t={t} />
    <Petals t={t} />
  </>
);

// ── 压黑 ──
/** 停住以后圈外压到几成亮、颜色留几成：先是整片天，再收到酒狐脸上，末了只留手边那一小圈 */
const veil = { rest: [0.55, 0.42, 0.3], color: [0.8, 0.9, 1], radius: [0.8, 1, 0.95] } as const;
export const Overlay: React.FC<{ t: number; rig: Cam }> = ({ t, rig }) => {
  if (t < stopAt || t >= cutIn) return null;
  // 0 全场刚停住、1 推到眼睛、2 推镡
  const stage = t < shotFrom.thumb ? smoothstep01((t - stopAt - 0.15) / (shotFrom.thumb - stopAt - 0.35)) : 2, i = Math.min(1, Math.floor(stage)), of = (list: readonly [number, number, number]) => lerp(list[i]!, list[i + 1]!, stage - i);
  const k = easeOutCubic(clamp01((t - stopAt) / 0.16)), at = stage === 2 ? near(-0.06, 0.2, 0.78) : focus, seen = projectToPicture(makeCamera(rig, 16, 9), at, 1, 1), radius = of(veil.radius), rest = of(veil.rest);
  const place = `ellipse ${((radius * 100 * 9) / 16).toFixed(2)}% ${(radius * 100).toFixed(2)}% at ${(seen.x * 100).toFixed(2)}% ${(seen.y * 100).toFixed(2)}%`;
  // 从中心往外一路匀着暗下去，不留一圈看得见的边；暗的地方带一点冷
  const stops = Array.from({ length: 9 }, (_, j) => { const r = j / 8, v = lerp(1, lerp(1, rest, smoothstep01(r)), k); return `rgb(${[0.9, 0.95, 1.1].map((c) => Math.round(255 * Math.min(1, lerp(1, c, k * r) * v))).join(',')}) ${(r * 100).toFixed(1)}%`; });
  return (
    <>
      <AbsoluteFill style={{ mixBlendMode: 'saturation', background: 'rgb(128,128,128)', opacity: (1 - of(veil.color)) * k }} />
      <AbsoluteFill style={{ mixBlendMode: 'multiply', background: `radial-gradient(${place}, ${stops.join(', ')})` }} />
    </>
  );
};
