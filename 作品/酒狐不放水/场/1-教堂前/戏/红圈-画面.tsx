// 红圈这一段自己的画面：Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维）。合拢的一圈尖牙和断牙、黑光束、陨石上越裂越长的缝、落下来的火星、地上越来越亮的圈、鞘口那一线光。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32 } from '@engine/core/数学.ts';
import { Fang } from '@库/法术/演出/零件/尖牙.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Flares } from '@库/特效/拔刀剑剑技/闪光.tsx';
import { Flash } from '../../../特效/幻影剑光.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { hues } from '../../../特效/颜色.ts';
import { wandTipAt } from '../她的演出.ts';
import { meteorSpot, onGround, starts } from './交接.ts';
import { GroundRune } from './对射-地圈.tsx';
import { foxYaw } from './红圈-动作.ts';
import { pierced } from './红圈-幻影剑.ts';
import { pressure, ringCenter, sweptAt } from './红圈-特效.ts';
import { cue, foxAt, frame as f, gazeAt, herEye, loomAt, meteorAt, rockSize, slowest } from './红圈-走位.ts';
import { add, groundY as g, norm, row } from './小工具.ts';

const spot = onGround(meteorSpot), along = (p: V3, d: V3, k: number): V3 => add(p, d[0] * k, d[1] * k, d[2] * k), minus = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];

// ── 尖牙：两圈从外往里冒，合嘴；刀转到哪颗断哪颗 ──
type Tooth = { at: V3; out: V3; deg: number; rise: number; cut: number; seed: number; size: number };
const teeth: readonly Tooth[] = [[14, 2.5, 0, 0.7], [9, 1.75, 6, 0.6]].flatMap(([n, r, late, size], ring) => row(n!, (i) => {
  const rand = mulberry32(7000 + ring * 100 + i), deg = -90 + ((i + 0.5 * ring + 0.2 * rand()) / n!) * 360, a = (deg * Math.PI) / 180, out: V3 = [Math.cos(a), Math.sin(a), 0];
  return { at: along(ringCenter, out, r! + 0.12 * (rand() - 0.5)), out, deg, rise: cue.fangs + (late! - 1 + 3 * rand()) * f, cut: sweptAt(deg), seed: 7000 + ring * 100 + i, size: size! };
})).filter((x) => Math.hypot(x.at[0] - spot[0], x.at[1] - spot[1]) > 0.85);
/** 出土几成：前五帧张着嘴顶上来，再三帧合上 */
const jaw = (t: number, rise: number) => { const x = (t - rise) * 60; return x <= 0 ? 0 : x < 5 ? 1 + 6.2 * (x / 5) : Math.min(8.6, 7.2 + 0.7 * (x - 5)); };
const Tooth: React.FC<{ k: Tooth; t: number }> = ({ k, t }) => {
  const a = jaw(Math.min(t, k.cut), k.rise), facing = (k.deg * Math.PI) / 180, age = t - k.cut;
  if (a <= 0) return null;
  if (age <= 0) return <group position={k.at} scale={k.size}><Fang 位={[0, 0, 0]} facingAngle={facing} warmup={0} 刻={a + 1} /></group>;
  // 齐根断：上头那截顺着刀的方向打着转飞出去，地里留一点桩子
  const rand = mulberry32(k.seed), way: V3 = [-k.out[1] * 5.5 + k.out[0] * (2 + 2.5 * rand()), k.out[0] * 5.5 + k.out[1] * (2 + 2.5 * rand()), 3.6 + 2.4 * rand()], p: V3 = [k.at[0] + way[0] * age, k.at[1] + way[1] * age, Math.max(g + 0.1, k.at[2] + 0.3 + way[2] * age - 8 * age * age)], turn = (7 + 7 * rand()) * age, shrink = 1 - clamp01((age - 0.12) / 0.22);
  return (
    <>
      <group position={k.at} scale={k.size}><Fang 位={[0, 0, 0]} facingAngle={facing} warmup={0} 刻={2.7} /></group>
      {shrink > 0.02 && <group position={p} rotation={[k.out[1] * -turn, k.out[0] * turn, turn * 0.6]} scale={k.size * shrink * 0.7}><Fang 位={[0, 0, -0.45]} facingAngle={facing} warmup={0} 刻={a + 1} /></group>}
    </>
  );
};
/** 断口那一下的碎光 */
const snaps = (t: number): GlowItem[] => teeth.flatMap((k) => {
  const age = t - k.cut, out: GlowItem[] = [];
  if (age < 0 || age > 0.3) return out;
  const rand = mulberry32(k.seed + 9), from = add(k.at, 0, 0, 0.35);
  for (let i = 0; i < 9; i++) { const v: V3 = [-k.out[1] * 7 * rand() + 3 * (rand() - 0.5), k.out[0] * 7 * rand() + 3 * (rand() - 0.5), 1 + 4 * rand()], life = 0.14 + 0.16 * rand(); if (age < life) out.push(new Glow(along(from, v, Math.max(0, age - 0.025)), along(from, v, age), 0.024, i % 2 ? hues.white.body : hues.blue.body, 1 - age / life, 0.6)); }
  return out;
});

// ── 黑光束 ──
/** 光束顶在陨石底下哪一点 */
const contact = (t: number, tip: V3): V3 => { const c = meteorAt(t); return along(c, norm(minus(tip, c)), rockSize * 0.47); };
const black = { core: [0.015, 0, 0.02], body: [1, 0.12, 0.16], edge: [0.55, 0, 0.1] } as const;
const beam = (t: number): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const on = clamp01((t - cue.beam) / (4 * f)), off = clamp01((t - cue.hit) / (4 * f)), ribbons: Ribbon[] = [], glows: GlowItem[] = [];
  if (on <= 0 || off >= 1) return { ribbons, glows };
  const tip = wandTipAt(Math.min(t, cue.hit)), end = contact(t, tip), head = lerpV(tip, end, on), k = pressure(t), hum = 1 + 0.12 * Math.sin(t * 70) + 0.08 * Math.sin(t * 113), wide = (0.13 + 0.1 * k) * hum * (1 - off), d = norm(minus(end, tip)), side = norm([d[1], -d[0], 0]), up = norm([d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]), far = Math.hypot(...minus(head, tip));
  ribbons.push(new Band([tip, lerpV(tip, head, 0.5), head], wide * 3.6, 'beam', hues.red, 0.22, 701, 1.2, 20), new Band([tip, lerpV(tip, head, 0.33), lerpV(tip, head, 0.66), head], [wide * 1.5, wide * 2.2, wide * 2.3, wide * 2.7], 'bolt', black, 1, 702, 1, 26, 0.3));
  // 两缕细电绕着光束爬
  for (let j = 0; j < 3; j++) ribbons.push(new Band(row(15, (i) => { const s = i / 14, a = s * far * 3.4 - t * 26 + j * 2.1, r = wide * (1.5 + 0.5 * Math.sin(s * 9 + t * 31 + j)) * Math.sin(Math.PI * Math.min(1, s * 1.15 + 0.05)); return add(lerpV(tip, head, s), (side[0] * Math.cos(a) + up[0] * Math.sin(a)) * r, (side[1] * Math.cos(a) + up[1] * Math.sin(a)) * r, (side[2] * Math.cos(a) + up[2] * Math.sin(a)) * r); }), 0.026, 'beam', hues.red, 0.85 * (1 - off), 705 + j, 0.6, 20, 0.35));
  glows.push(new Glow(tip, undefined, 0.42 * hum * (1 - off), hues.red.body, 0.8, 0.35, 0.3), new Glow(head, undefined, (0.55 + 0.5 * k) * hum * (1 - off), hues.fire.body, 0.75, 0.5, 0.6));
  // 顶住的地方往四周崩火星
  if (on >= 1) for (let i = 0; i < 46; i++) {
    const fixed = mulberry32(7300 + i), life = 0.2 + 0.24 * fixed(), cycle = t / life + fixed(), age = (cycle % 1) * life, born = t - age;
    if (born < cue.beam + 4 * f || born > cue.hit) continue;
    const rand = mulberry32(7300 + i * 7 + Math.floor(cycle) * 131), a = rand() * 6.283, out = 3 + 5 * rand(), v: V3 = [side[0] * Math.cos(a) * out + up[0] * Math.sin(a) * out - d[0] * 3, side[1] * Math.cos(a) * out + up[1] * Math.sin(a) * out - d[1] * 3, side[2] * Math.cos(a) * out + up[2] * Math.sin(a) * out - d[2] * 3], place = (x: number): V3 => { const q = along(end, v, x); return [q[0], q[1], q[2] - 5 * x * x]; };
    glows.push(new Glow(place(Math.max(0, age - 0.03)), place(age), 0.022 + 0.014 * rand(), i % 3 ? hues.fire.body : hues.red.body, (1 - age / life) ** 0.7, 0.8, 0.4));
  }
  return { ribbons, glows };
};
/** 陨石上的裂缝：从光束顶着的那点往上爬，越裂越长、越亮 */
const cracks = (t: number): GlowItem[] => {
  const u = clamp01((t - cue.beam - 5 * f) / (cue.hit - cue.beam - 6 * f));
  if (u <= 0 || t >= cue.hit) return [];
  const c = meteorAt(t), d0 = norm(minus(contact(t, wandTipAt(t)), c)), hot = 0.55 + 0.45 * u, out: GlowItem[] = [];
  const paths: readonly (readonly [V3, number, number])[] = [[[-0.15, -0.72, 0.62], 1, 0], [[-0.86, -0.42, 0.1], 0.72, 0.18], [[0.84, -0.46, 0.2], 0.78, 0.12], [[-0.5, -0.66, 0.5], 0.6, 0.42], [[0.48, -0.62, 0.6], 0.62, 0.38]];
  paths.forEach(([goal, long, late], j) => {
    const rand = mulberry32(7500 + j), n = 11, reach = clamp01((u - late) / (1 - late)) * long, at = row(n + 1, (i) => { const s = i / n, p = norm([lerp(d0[0], goal[0], s) + 0.2 * (rand() - 0.5) * Math.min(1, s * 4), lerp(d0[1], goal[1], s) + 0.06 * (rand() - 0.5), lerp(d0[2], goal[2], s) + 0.2 * (rand() - 0.5) * Math.min(1, s * 4)]); return along(c, p, rockSize * 0.5); });
    for (let i = 0; i < n; i++) { const s = i / n, k = clamp01((reach - s) * n); if (k <= 0) break; const q = lerpV(at[i]!, at[i + 1]!, k), w = (0.05 + 0.075 * u) * (1 - 0.6 * s); out.push(new Glow(at[i]!, q, w * 2.6, hues.fire.body, 0.5 * hot, 0, 0.5), new Glow(at[i]!, q, w, [1, 0.78, 0.42], hot, 0.9, 0.55)); }
  });
  return out;
};

// ── 飘着的火星 ──
/** 陨石上落下来的火星，被压下来的风往外吹 */
const embers = (t: number): GlowItem[] => {
  if (t < cue.wide || t > cue.end + 0.5) return [];
  const out: GlowItem[] = [], k = t < cue.hit ? pressure(t) : 1 - clamp01((t - cue.hit) / 0.6);
  for (let i = 0; i < 90; i++) {
    const fixed = mulberry32(7700 + i), life = 0.7 + 0.8 * fixed(), cycle = t / life + fixed(), age = (cycle % 1) * life, born = t - age, keep = fixed();
    if (born < cue.wide - 0.4 || keep > 0.25 + 0.75 * k) continue;
    const rand = mulberry32(7700 + i * 11 + Math.floor(cycle) * 977), a = rand() * 6.283, r = 0.6 + 3.4 * rand(), from: V3 = [spot[0] + Math.cos(a) * r, spot[1] + 0.8 + Math.sin(a) * r, g + 2.4 + 2.6 * rand()], v: V3 = [Math.cos(a) * (0.8 + 2.6 * k), Math.sin(a) * (0.8 + 2.6 * k), -1.6 - 2.4 * rand()];
    const place = (x: number): V3 => { const q = along(from, v, x); return [q[0] + 0.12 * Math.sin(x * 9 + i), q[1], Math.max(g + 0.03, q[2])]; }, glow = Math.sin(Math.PI * clamp01(age / life)) ** 0.6;
    out.push(new Glow(place(Math.max(0, age - 0.035)), place(age), 0.014 + 0.016 * rand(), i % 4 ? hues.fire.body : hues.gold.body, 0.95 * glow, 0.5));
  }
  return out;
};
/** 她眼里：火星从陨石上迎面飞过来 */
const rushing = (t: number): GlowItem[] => {
  if (t < cue.eyes || t >= cue.wide) return [];
  const c = loomAt(t), d = gazeAt(t), up: V3 = [0, -d[2], d[1]], out: GlowItem[] = [];
  for (let i = 0; i < 60; i++) {
    const fixed = mulberry32(7900 + i), life = 0.35 + 0.35 * fixed(), cycle = t / life + fixed(), u = cycle % 1, rand = mulberry32(7900 + i * 5 + Math.floor(cycle) * 313), a = rand() * 6.283, r0 = 1.2 + 1.2 * rand(), r1 = 0.9 + 2.2 * rand();
    const place = (x: number): V3 => { const p = lerpV(c, along(herEye, d, 0.6), x), r = lerp(r0, r1, x); return add(p, Math.cos(a) * r, up[1] * Math.sin(a) * r, up[2] * Math.sin(a) * r); };
    out.push(new Glow(place(Math.max(0, u - 0.05)), place(u), 0.02 + 0.02 * rand(), i % 3 ? hues.fire.body : hues.gold.body, Math.sin(Math.PI * u) ** 0.7, 0.5));
  }
  return out;
};

/** 剑穿过翅膀的地方一点冷光；她一挣就亮一下 */
const nails = (t: number): GlowItem[] => {
  const age = t - cue.pinned;
  if (age < 0 || t > cue.hit + 2 * f) return [];
  const pull = Math.max(...cue.tug.map((s) => (t < s ? 0 : Math.exp(-(t - s) / 0.09))), Math.exp(-age / 0.08));
  return pierced.flatMap((p) => [new Glow(p, undefined, 0.13 + 0.16 * pull, hues.blue.body, 0.75, 0.3 + 0.5 * pull, 0.25), new Glow(p, undefined, 0.05, hues.white.body, 0.9, 0.9, 0.3)]);
};

// ── 居合前 ──
/** 拇指把刀顶开，鞘口漏一线光；最慢的那几帧最亮 */
const hiltAt = (t: number): V3 => { const p = foxAt(t), y = (foxYaw(t) * Math.PI) / 180, [fx, fy] = [-Math.sin(y), Math.cos(y)], [lx, ly] = [-Math.cos(y), -Math.sin(y)]; return add(p, fx * 0.32 + lx * 0.16, fy * 0.32 + ly * 0.16, 0.82); };
const sheathLight = (t: number) => Math.min(clamp01((t - cue.beam - 10 * f) / (16 * f)) ** 2 * 0.4 + clamp01(1 - Math.abs(t - slowest + 2 * f) / (9 * f)), 1);
/** 蹬出去以后身后拖的几道 */
const lunge = (t: number): Ribbon[] => {
  if (t < cue.hit - 7 * f || t > cue.hit + 9 * f) return [];
  const a = Math.max(cue.hit - 9 * f, t - 0.13), fade = 1 - clamp01((t - cue.hit - 2 * f) / (7 * f)), far = Math.hypot(...minus(foxAt(t), foxAt(a)));
  return far < 0.25 ? [] : row(5, (i) => new Band(row(8, (k) => add(foxAt(lerp(a, t, k / 7)), -0.15, 0.32 * Math.sin(i * 2.4), 0.35 + 0.3 * i)), 0.05 + 0.03 * (i % 2), 'comet', i % 2 ? hues.blue : hues.white, 0.75 * fade, 730 + i, 0.5, 16));
};
export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < starts.circle || t > cue.end + 0.6) return null;
  const shot = beam(t), k = pressure(t), hilt = sheathLight(t), wide = t >= cue.wide;
  return (
    <>
      {t < cue.eyes && teeth.map((x) => <Tooth key={x.seed} k={x} t={t} />)}
      <GlowQuads items={[...(wide ? [] : snaps(t)), ...shot.glows, ...cracks(t), ...embers(t), ...rushing(t), ...nails(t)]} />
      <StreamRibbons items={[...shot.ribbons, ...lunge(t)]} sec={t} />
      {wide && t < cue.hit && <GroundRune at={spot} radius={2.5} color={[1, 0.24, 0.14]} glow={1.5 * k ** 1.6} spin={t * 0.35} />}
      {wide && t < cue.hit - 2 * f && hilt > 0.02 && <Flares items={[new Flash('Star', hiltAt(t), 0.12 + 0.2 * hilt, 0.2, hues.white.body, 0.9 * hilt, 0.5), new Flash('Halo', hiltAt(t), 0.1 + 0.14 * hilt, 0.4, hues.blue.body, 0.6 * hilt, 0.5)]} />}
    </>
  );
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
