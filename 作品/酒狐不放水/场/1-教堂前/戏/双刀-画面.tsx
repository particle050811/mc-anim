// 双刀那一段自己的画面。画布里：迎面来的骷髅群、甩出去的刀、两把刀上的焰和黑紫的电、在结界里身上烧着的火、她瞬移回来那一下。几时有、在哪由 双刀-特效.ts、双刀-走位.ts 定。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { serverSendParticles } from '@库/特效/原版粒子状态.ts';
import { VanillaParticles } from '@库/特效/原版粒子.tsx';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vCross, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { JIUHU } from '@库/角色/九胡.tsx';
import skullTexture from 'asset:贴图/法术/闹鬼骷髅头/skull';
import { foxBladeAt } from '../../../角色/酒狐.tsx';
import { DualBlade } from '../../../物品/双刀/双刀.tsx';
import { foxBladeScale } from '../../../物品/双刀/握刀.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import { hues, type Hue } from '../../../特效/斩光.ts';
import { actionSec, foxStateAt } from '../全场.ts';
import { velocity } from '../轨.ts';
import { b } from './交接.ts';
import { skulls, thrown, type Skull } from './双刀-特效.ts';
import { foxAt, foxSeen, herAt, returnSec } from './双刀-走位.ts';
import { touches } from './双刀.ts';
import { chest, groundY, row } from './小工具.ts';

const flame = { core: [1, 0.86, 0.42], body: [1, 0.36, 0.05], edge: [0.66, 0.05, 0.02] } as const satisfies Hue;

// ── 骷髅头：诡厄巫法的闹鬼骷髅头，8 像素见方，烧着往前窜 ──
/** 按 Minecraft 头的展开铺贴图：正面朝 +Y、头顶朝 +Z、它自己的右手边是 +X */
const skullGeometry = (() => {
  let made: THREE.BufferGeometry | undefined;
  return () => {
    if (made) return made;
    const h = 0.5, pos: number[] = [], uv: number[] = [];
    // 四个角：贴图上的左上、右上、右下、左下
    const face = (corners: readonly V3[], u: number, v: number) => { const t = [[u, v], [u + 8, v], [u + 8, v + 8], [u, v + 8]]; for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(...corners[k]!); uv.push(t[k]![0]! / 64, t[k]![1]! / 32); } };
    face([[h, h, h], [-h, h, h], [-h, h, -h], [h, h, -h]], 8, 8);
    face([[h, -h, h], [h, h, h], [h, h, -h], [h, -h, -h]], 0, 8);
    face([[-h, h, h], [-h, -h, h], [-h, -h, -h], [-h, h, -h]], 16, 8);
    face([[-h, -h, h], [h, -h, h], [h, -h, -h], [-h, -h, -h]], 24, 8);
    face([[h, -h, h], [-h, -h, h], [-h, h, h], [h, h, h]], 8, 0);
    face([[h, h, -h], [-h, h, -h], [-h, -h, -h], [h, -h, -h]], 16, 0);
    made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    made.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return made;
  };
})();
const Skulls: React.FC<{ t: number }> = ({ t }) => {
  const [bone, chip, cube] = useMemo(() => {
    const image = png(skullTexture), map = new THREE.DataTexture(image.px, image.w, image.h, THREE.RGBAFormat);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.needsUpdate = true;
    return [new THREE.MeshStandardMaterial({ map, emissive: '#ff9a62', emissiveMap: map, emissiveIntensity: 0.62, roughness: 1, side: THREE.DoubleSide, alphaTest: 0.5 }), new THREE.MeshStandardMaterial({ color: '#b3a594', emissive: '#6b3a24', emissiveIntensity: 0.5, roughness: 1 }), new THREE.BoxGeometry(1, 1, 1)];
  }, []);
  const live = skulls.filter((s) => t >= s.from && t < (s.cutAt ?? s.to)), broken = skulls.filter((s) => s.cutAt !== undefined && t >= s.cutAt && t < s.cutAt + 0.55);
  if (!live.length && !broken.length) return null;
  const heading = (s: Skull) => { const v = velocity(s.at, t); return { v, yaw: Math.atan2(-v[0], v[1]), pitch: Math.atan2(v[2], Math.hypot(v[0], v[1])) }; };
  const fire = live.flatMap((s): Ribbon[] => {
    const p = s.at(t), rand = mulberry32(s.seed * 31), grow = smoothstep(s.from, s.from + 0.15, t);
    // 火从后脑勺和头顶往后窜，正脸留着
    return row(8, (i): Ribbon => {
      const a = i < 5 ? 0.35 + (i / 4) * 2.45 : rand() * 6.28, long = s.size * lerp(1.8, 3.8, rand()), r = s.size * 0.5;
      const path = row(7, (k): V3 => { const back = 1 - k / 6, q = s.at(t - (long * back) / 20), wide = r * (0.6 + 0.8 * back - 1.1 * back * back), sway = 0.1 * s.size * back * Math.sin(t * 17 + i * 2 + back * 5); return [q[0], q[1] + wide * Math.cos(a) + sway, q[2] + wide * Math.sin(a) + 0.5 * back * s.size]; });
      return { path, width: s.size * lerp(0.28, 0.5, rand()), look: 'fire', ...flame, alpha: grow, seed: s.seed + i, glow: 0.9, veil: { at: p, radius: s.size * 0.62, keep: 0.2 } };
    });
  });
  const halo = live.flatMap((s): GlowItem[] => {
    const p = s.at(t), { yaw, pitch } = heading(s), f: V3 = [-Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], side: V3 = [Math.cos(yaw), Math.sin(yaw), 0];
    // 眼窝里两点红火
    const eye = (k: 1 | -1): GlowItem => ({ a: vMad(vMad(p, f, s.size * 0.52), side, 0.2 * s.size * k), w: s.size * 0.15, color: [1, 0.2, 0.04], alpha: 0.95, hot: 0.55 });
    return [{ a: p, w: s.size * 1.5, color: [1, 0.34, 0.08], alpha: 0.34 }, eye(1), eye(-1)];
  });
  return (
    <>
      {live.map((s) => { const { yaw, pitch } = heading(s), p = s.at(t), chatter = 0.16 * Math.sin(t * 40 + s.seed); return <group key={s.seed} position={p as V3} rotation={[0, 0, yaw]}><mesh geometry={skullGeometry()} material={bone} rotation={[pitch + chatter, 0, 0]} scale={s.size} /></group>; })}
      {broken.flatMap((s) => {
        const age = t - s.cutAt!, p = s.at(s.cutAt!), v = velocity(s.at, s.cutAt!), rand = mulberry32(s.seed * 7 + 1);
        return row(11, (i) => { const d = unitOnSphere(rand), speed = 3 + 6 * rand(), q = vMad(vMad(p, d, speed * age + 0.1), v, age * 0.45), size = s.size * lerp(0.08, 0.26, rand() ** 1.8) * (1 - smoothstep(0.35, 0.55, age)); return <mesh key={`${s.seed}-${i}`} geometry={cube} material={chip} position={[q[0], q[1], Math.max(groundY + 0.05, q[2] - 7 * age * age)]} rotation={[d[0] * 9 * age, d[1] * 9 * age, d[2] * 9 * age]} scale={size} />; });
      })}
      <StreamRibbons items={fire} sec={t} renderOrder={24} />
      <GlowQuads items={halo} />
    </>
  );
};

// ── 甩出去的左手刀：打着转飞出去，绞过一群骷髅，再飞回手里 ──
const Thrown: React.FC<{ t: number }> = ({ t }) => {
  if (t < thrown.from || t >= thrown.to) return null;
  const at = thrown.at(t), turn = thrown.turn(t), size = JIUHU.scale * foxBladeScale, long = 1.15;
  const tips = (k: 1 | -1) => row(9, (i): V3 => { const s = t - (1 - i / 8) * 0.085, p = thrown.at(Math.max(thrown.from, s)), a = thrown.turn(s); return [p[0] + Math.cos(a) * long * 0.62 * k, p[1] + Math.sin(a) * long * 0.62 * k, p[2] + 0.12 * Math.sin(a + 1)]; });
  return (
    <>
      {/* 刀身沿 +Z，先放倒再绕竖直轴转 */}
      <group position={at} rotation={[0, 0, turn]}><group rotation={[0, Math.PI / 2, 0]}><group scale={size} position={[0, 0, -long * 0.45]}><DualBlade which="vergil" glow={1} /></group></group></group>
      <StreamRibbons items={[{ path: tips(1), width: 0.42, look: 'blade', ...hues.blue, alpha: 1, seed: 3 }, { path: tips(-1), width: 0.22, look: 'blade', ...hues.white, alpha: 0.85, seed: 4 }]} sec={t} />
    </>
  );
};

// ── 两把刀上的焰和电 ──
const violet = { core: [1, 0.93, 1], body: [0.9, 0.26, 0.92], edge: [0.55, 0.03, 0.8] } as const satisfies Hue;
const dark = { core: [0.015, 0, 0.04], body: [0.52, 0.14, 1], edge: [0.34, 0.04, 0.95] } as const satisfies Hue;
/** 刀上亮几成：拔出来先一层冷光，第二拍整个点着，近身时收一点，最后一下再点起来 */
const auraAt = (t: number) => {
  if (t < b(9, 1) || t > b(15, 2.6)) return 0;
  const lit = 0.3 + 0.7 * smoothstep(b(9, 1.95), b(9, 2.15), t) + 0.7 * smoothstep(b(9, 1.95), b(9, 2.05), t) * (1 - smoothstep(b(9, 2.05), b(9, 2.8), t));
  return lit * lerp(1, 0.55, smoothstep(b(12, 3.6), b(13), t) * (1 - smoothstep(b(15), b(15, 0.5), t))) * (1 - smoothstep(b(15, 1.6), b(15, 2.6), t));
};
const Aura: React.FC<{ t: number }> = ({ t }) => {
  const k = auraAt(t);
  if (k <= 0) return null;
  const s = foxStateAt(actionSec(t)), out: Ribbon[] = [], wild = smoothstep(b(9, 1.95), b(9, 2.1), t) * (1 - smoothstep(b(10), b(10, 1), t));
  for (const hand of ['R', 'L'] as const) {
    if (hand === 'L' && t >= thrown.from && t < thrown.to) continue;
    const { root, tip } = foxBladeAt(s.loc, s.yaw, s.pose, hand), d = vNorm(vSub(tip, root)), hue = hand === 'R' ? violet : hues.blue, seed = hand === 'R' ? 11 : 23, long = Math.hypot(...vSub(tip, root));
    const e1 = vNorm(vCross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), e2 = vCross(d, e1);
    out.push({ path: [vMad(root, d, -0.02), lerpV(root, tip, 0.5), vMad(tip, d, 0.1)], width: [0.05 * k, 0.055 * k, 0.008], look: 'beam', ...hue, alpha: Math.min(1, 0.9 * k), seed });
    // 焰从护手往刀尖窜，梢头甩到刀尖外面
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 0.05, reach = long * (1.12 + 0.2 * i + 0.1 * Math.sin(t * 23 + i * 2)), path = row(7, (j): V3 => { const u = 1 - j / 6, sway = 0.07 * u * Math.sin(t * 19 + i * 2.1 - u * 6); return vMad(vMad(vMad(root, d, reach * u), e1, off + sway), e2, sway * 0.6); });
      out.push({ path, width: (0.12 + 0.03 * i) * k, look: 'fire', ...hue, alpha: 0.6 * Math.min(1, k), seed: seed + i * 5, flow: 14, glow: 0.8 });
    }
    // 黑紫的电：从刀身上炸出去的枝杈，每秒换二十四次形状
    const beat = Math.floor(t * 24), rand = mulberry32(beat * 131 + seed), bolts = Math.round(lerp(2, 7, wild));
    for (let i = 0; i < bolts; i++) {
      let p = lerpV(root, tip, 0.1 + 0.9 * rand());
      const side = vNorm(vMad(vMad(vMad([0, 0, 0], e1, rand() - 0.5), e2, rand() - 0.5), d, 0.5 * rand())), step = lerp(0.07, 0.17, wild) * (0.7 + 0.6 * rand()), path: V3[] = [p];
      for (let j = 0; j < 5; j++) { p = vMad(vMad(vMad(p, side, step), d, step * (rand() - 0.2)), unitOnSphere(rand), step * 0.8); path.push(p); }
      out.push({ path, width: row(path.length, (j) => lerp(0.035, 0.008, j / 5) * (0.8 + 0.9 * wild)), look: 'bolt', ...dark, alpha: 0.95, seed: i, glow: 1.2 });
    }
  }
  return <StreamRibbons items={out} sec={t} renderOrder={28} />;
};

// ── 进了结界就挨烧：火舌从她身上往上窜，跑起来往后拖 ──
const burnAt = (t: number) => Math.max(smoothstep(b(8, 1.9), b(8, 2.3), t) * (1 - smoothstep(b(9, 0.3), b(9, 0.9), t)), 0.5 * smoothstep(b(13), b(13, 0.5), t) * (1 - smoothstep(b(14, 3.8), b(15, 0.5), t)));
const Burning: React.FC<{ t: number }> = ({ t }) => {
  const k = burnAt(t);
  if (k <= 0.02) return null;
  const p = foxSeen(t), v = velocity(foxSeen, t), out: Ribbon[] = [], yaw = (foxStateAt(actionSec(t)).yaw * Math.PI) / 180;
  // 脸前面的火让开
  const face = { at: [p[0] - 0.34 * Math.sin(yaw), p[1] + 0.34 * Math.cos(yaw), p[2] + 1.28] as V3, radius: 0.5, keep: 0.04 };
  for (let i = 0; i < 16; i++) {
    const fixed = mulberry32(i * 97 + 5), life = lerp(0.16, 0.34, fixed()), cycle = t / life + fixed(), u = cycle % 1, rand = mulberry32(i * 97 + Math.floor(cycle) * 13), a = rand() * 6.28, r = 0.1 + 0.22 * rand(), h = 0.15 + 1.35 * rand(), tall = (0.25 + 0.35 * rand()) * (0.5 + 0.5 * k), fade = Math.sin(Math.PI * u) * k;
    if (rand() > 0.35 + 0.65 * k) continue;
    const base: V3 = [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2] + h + 0.2 * u], drag = Math.min(0.02, 0.9 / (Math.hypot(...v) + 1));
    const path = row(6, (j): V3 => { const x = 1 - j / 5; return [base[0] - v[0] * drag * x * x * 1.4 + 0.05 * Math.sin(t * 21 + i + x * 4) * x, base[1] - v[1] * drag * x * x * 1.4, base[2] + tall * x]; });
    out.push({ path, width: 0.07 + 0.07 * rand(), look: 'fire', ...flame, alpha: fade, seed: i, flow: 6, glow: 0.7, veil: face });
  }
  return <StreamRibbons items={out} sec={t} renderOrder={26} />;
};

// ── 她瞬移回来：一道竖着的紫光撑开，紫点往外散 ──
const arrival = (() => { const at = chest(herAt(b(8, 0.2)), 0.9); return { at, dots: [...serverSendParticles('reverse_portal', (b(8) - 0.02) * 20, at, 60, [0.3, 0.3, 0.6], 0.12, 71), ...serverSendParticles('portal', (b(8) - 0.02) * 20, at, 50, [0.5, 0.5, 0.8], 0.6, 72)] }; })();
const arrivalGlow = (t: number): GlowItem[] => {
  const age = t - b(8) + 0.05;
  if (age < 0 || age > 0.42) return [];
  const { at } = arrival, open = clamp01(age / 0.05), fade = 1 - clamp01((t - returnSec) / 0.3), up = 1.5 * open;
  return [{ a: [at[0], at[1], at[2] - up], b: [at[0], at[1], at[2] + up], w: 0.75 * fade, color: [0.55, 0.12, 1], alpha: 0.5 * fade }, { a: [at[0], at[1], at[2] - up], b: [at[0], at[1], at[2] + up], w: 0.16 * fade, color: [0.86, 0.6, 1], alpha: fade, hot: 0.8 }];
};

/** 砍在她身上冒的灰烟：原版的小灰点，一下七八粒，跟着软烟一起散 */
const greySmoke = touches.flatMap((t, i) => { const her = herAt(t), fox = foxAt(t); return serverSendParticles('smoke', t * 20, [her[0] * 0.65 + fox[0] * 0.35, her[1] * 0.65 + fox[1] * 0.35, her[2] + 1.05], 9, [0.16, 0.16, 0.16], 0.05, 900 + i); });

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < b(8) - 0.05 || t > b(16, 1) ? null : (
  <>
    <Skulls t={t} />
    <Thrown t={t} />
    <Aura t={t} />
    <Burning t={t} />
    {t < b(9) && <VanillaParticles spawns={arrival.dots} sec={t} size={1.6} />}
    <VanillaParticles spawns={greySmoke} sec={t} size={1.5} />
    <GlowQuads items={arrivalGlow(t)} />
  </>
));
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
