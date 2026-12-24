// 诱饵那一段自己的画面（Extra，三维，场景坐标）：黑光一圈圈往杖尖里收，光束打穿酒狐留下的残影。结界、火、柱子、链子、幻影剑、瞬步都由公用件照 诱饵.ts 自动画，这里不管。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { vCross, vDot, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { hues, type Hue } from '../../../特效/颜色.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { wandTipAt } from '../她的演出.ts';
import { blades, onGround, starts, westBlade } from './交接.ts';
import { row } from './小工具.ts';
import { cue, foxAt, leaveSec } from './诱饵.ts';

/** 黑光：芯是黑的，盖得住背景，外面一圈她的红橙 */
const dark: Hue = { core: [0.03, 0, 0.02], body: [1, 0.22, 0.07], edge: [0.78, 0.02, 0.05] };
const chestOf = (t: number): V3 => { const p = foxAt(Math.min(t, leaveSec - 1e-3)); return [p[0], p[1], p[2] + 1]; };

// ── 攒：一圈套一圈往杖尖里收，越来越密 ──
/** 每一圈几时冒出来（攒到几成的时候）、多久收到头 */
const births = [0, 0.15, 0.29, 0.42, 0.54, 0.64, 0.73, 0.81, 0.88] as const, ringSec = 0.24;
const ringSteps = 36;
const gathered = (t: number): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const since = cue.aim - 0.04, u = clamp01((t - since) / (cue.fire - since)), ribbons: Ribbon[] = [], glows: GlowItem[] = [];
  if (u <= 0 || t >= cue.fire) return { ribbons, glows };
  const tip = wandTipAt(t), along = vNorm(vSub(chestOf(t), tip), [0, 1, 0]);
  // 圈的面一半冲着镜头（东边），看着是一圈圈套着，不是一根根竖线
  const n = vNorm(vMad([0.8, 0, 0.12], along, 0.6)), side = vNorm(vCross(n, [0, 0, 1])), up = vCross(side, n);
  births.forEach((born, i) => {
    const age = (t - lerp(since, cue.fire, born)) / ringSec;
    if (age <= 0 || age >= 1) return;
    const r = lerp(0.92, 0.05, age ** 1.5), lag = 0.32 * (1 - age), spin = i * 2.4 + 5 * age, w = lerp(0.03, 0.062, age);
    const at = vMad(tip, along, -lag);
    ribbons.push(new Band(row(ringSteps + 1, (k): V3 => { const a = spin + (k / ringSteps) * 6.2832, wave = 1 + 0.05 * Math.sin(3 * a + i); return vMad(vMad(at, side, r * wave * Math.cos(a)), up, r * wave * Math.sin(a)); }), row(ringSteps + 1, () => w), 'bolt', dark, smoothstep(0, 0.3, age), 700 + i, 0.8, 4));
  });
  // 夹在圈里往里卷的几缕
  row(16, (i) => {
    const rand = mulberry32(810 + i * 13), born = 0.82 * rand(), age = (u - born) / 0.24, a = rand() * 6.3, far = lerp(0.6, 1.25, rand()), h = rand() * 1.6 - 0.8;
    if (age <= 0.06 || age >= 1) return;
    const at = (k: number): V3 => { const r = far * (1 - k) ** 1.4, turn = a + 2.2 * k; return vMad(vMad(vMad(tip, side, r * Math.cos(turn)), up, r * Math.sin(turn)), along, h * r); };
    ribbons.push(new Band(row(7, (k) => at(Math.max(0, age - 0.34 * (1 - k / 6)))), 0.032, 'comet', hues.red, Math.sin(Math.PI * age), 830 + i, 0.6));
  });
  // 杖尖上那一团：黑的，边上红
  const grown = u ** 0.8, beat = 1 + 0.07 * Math.sin(t * 70), r = (0.035 + 0.12 * grown) * beat;
  glows.push(new Glow(tip, undefined, 3.4 * r, dark.body, 0.55 * grown, 0.05));
  ribbons.push(new Band([vMad(tip, up, -0.6 * r), vMad(tip, up, 0.6 * r)], [r, r], 'bolt', dark, Math.min(1, 3 * u), 860, 1, 0, 0.4));
  return { ribbons, glows };
};

// ── 放：从杖尖直着穿过残影，打到画面外头 ──
/** 光束往哪边去：平着往北，稍稍往下 */
const beamFar = 11;
const shot = (t: number): { ribbons: Ribbon[]; glows: GlowItem[] } => {
  const from = wandTipAt(cue.fire), d = vNorm(vSub(chestOf(t), from), [0, 1, 0]), dir = vNorm([d[0], d[1], 0]), age = t - cue.fire, ribbons: Ribbon[] = [], glows: GlowItem[] = [], through = chestOf(t), side = vNorm(vCross(dir, [0, 0, 1]));
  // 头一帧就打满：整镜里只露五帧。路径从远处写到杖尖：黑电在开头那头收得短、末尾收得长，反过来写杖尖前头会空一截。她一放手杖就往后坐，光束的根跟着杖尖退黑芯占半宽的三成，外头是红橙的光
  const wide = 0.95 * easeOutCubic(clamp01((age + 1 / 60) / 0.035)) * (1 + 0.08 * Math.sin(t * 90)), kick = vSub(wandTipAt(t), from), back = vDot(kick, dir), sideways = vMad(kick, dir, -back), path = row(17, (k) => { const u = 1 - k / 16; return vMad(vMad(from, dir, lerp(back - 0.45, beamFar, u ** 1.4)), sideways, (1 - u) ** 3); });
  ribbons.push(new Band(path, path.map((_, k) => wide * Math.min(1, 0.62 + 0.13 * (16 - k))), 'bolt', dark, 1, 880, 1.1, undefined, 1));
  // 贴着边往前窜的几道细光
  row(7, (i) => { const rand = mulberry32(890 + i * 11), a = rand() * 6.3, r = lerp(0.3, 0.62, rand()), near = ((rand() + age * 9) % 1) * 7, long = lerp(1.6, 3.4, rand()), on = (x: number): V3 => vMad(vMad(vMad(from, dir, x), side, r * Math.cos(a)), [0, 0, 1], r * Math.sin(a)); ribbons.push(new Band([on(near), on(near + 0.5 * long), on(near + long)], [0.006, 0.026, 0.004], 'beam', hues.red, 0.9, 890 + i, 0.6)); });
  glows.push(new Glow(from, undefined, 0.3, dark.body, 0.6, 0.35));
  // 残影被冲散：青蓝的碎光顺着光束往后飞
  row(22, (i) => {
    const rand = mulberry32(900 + i * 7), a = rand() * 6.3, off = lerp(0.1, 0.75, rand()), v = lerp(4, 13, rand()), life = lerp(0.1, 0.24, rand());
    if (age > life) return;
    const at = (x: number): V3 => { const s = Math.max(0, x); return vMad(vMad([through[0], through[1], through[2] + off * Math.sin(a) * (1 + 3 * s)], side, off * Math.cos(a) * (1 + 3 * s)), dir, v * s); };
    ribbons.push(new Band([at(age - 0.04), at(age - 0.02), at(age)], [0, 0.03, 0.012], 'beam', hues.blue, 1 - age / life, 910 + i, 0.6));
  });
  return { ribbons, glows };
};

// ── 西边那把剑：在五十格外，剑身只有一两个像素宽，亮的时候靠一团蓝光让人看见；酒狐转眼去找的那一下最亮 ──
const westGlow = (t: number): GlowItem[] => {
  const far = onGround([westBlade[0], westBlade[1], 0.9]), [first, second] = blades.west.glints, up = (g: number, hold: number) => (t < g ? 0 : clamp01((t - g) / 0.1) * Math.exp(-Math.max(0, t - g - hold) * 7)), k = Math.max(0.5 * up(first, 0.15), up(second, 0.5)), blink = 1 + 0.08 * Math.sin(t * 46);
  if (k <= 0.02) return [];
  const long = 4.6 * k * blink;
  return [
    new Glow(far, undefined, (0.7 + 1.5 * k) * blink, hues.blue.body, 0.5 * k, 0.1), new Glow(far, undefined, (0.26 + 0.5 * k) * blink, hues.white.body, Math.min(1, 1.2 * k), 0.8),
    // 横竖各拉开一道细光
    new Glow([far[0], far[1] - long, far[2]], [far[0], far[1] + long, far[2]], 0.09, hues.blue.body, 0.8 * k, 0.5), new Glow([far[0], far[1], far[2] - 0.45 * long], [far[0], far[1], far[2] + 0.45 * long], 0.08, hues.blue.body, 0.7 * k, 0.5),
  ];
};

export const Extra: React.FC<{ t: number }> = ({ t }) => (t < starts.dual || t >= starts.draw ? null : <><GlowQuads items={westGlow(t)} renderOrder={12} /><DarkLight t={t} /></>);
const DarkLight: React.FC<{ t: number }> = ({ t }) => {
  if (t < cue.aim - 0.04) return null;
  const { ribbons, glows } = t < cue.fire ? gathered(t) : shot(t);
  return <><GlowQuads items={glows} renderOrder={25} /><StreamRibbons items={ribbons} sec={t} renderOrder={26} /></>;
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
