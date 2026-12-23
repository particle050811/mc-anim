// 这一场每一下打中炸什么（纯数据）：火星、月牙、斩线、灰烟、震屏。时刻都从 走位.ts 的 blows 来。
// 有烟无伤那一段（第 11～15 小节）只冒灰烟、不溅血色碎块、不闪红，和前面真砍中的两下拉开。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32 } from '@engine/core/数学.ts';
import { planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { Impact } from '@库/特效/震屏.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { glowLine, vCross } from '@库/特效/拔刀剑剑技/共用.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import { apollyonAt, b, blows, closeCuts, crossings, finalCross, foxAt, meteorSteps, returnSec, slashSpot } from './走位.ts';
import { velocity } from './轨.ts';

export const purple: Rgb = [0.7, 0.36, 1], blue: Rgb = [0.24, 0.68, 1], white: Rgb = [0.92, 0.95, 1];
const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
const mid = (p: V3, q: V3, k = 0.5): V3 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
const norm = (v: V3): V3 => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };

/** 路上劈开的法术：火星从刀口炸开 */
const parried = [b(1, 1), b(1, 3), b(2, 1), b(10, 1), b(10, 2), b(10, 3), b(11, 0)];
export const bursts: readonly HitBurstPlan[] = [
  ...parried.map((t, i) => planHitBurst({ kind: 'clash', at: chest(mid(foxAt(t), apollyonAt(t), 0.08), 1.2), sec: t, strength: 1.3, dir: norm(velocity(foxAt, t)), ground: groundY, seed: 300 + i, flash: 0.8 })),
  ...blows.map((x, i) => {
    const her = apollyonAt(x.t), fox = foxAt(x.t), at = chest(x.who === 'fox' ? mid(fox, her, 0.2) : mid(her, fox, 0.18), 1.15), to = x.who === 'fox' ? norm([fox[0] - her[0], fox[1] - her[1], 0.3]) : norm([her[0] - fox[0], her[1] - fox[1], 0.25]);
    const kind = x.kind === 'clash' ? 'parry' : x.kind === 'hurt' ? 'blade' : 'impact';
    return planHitBurst({ kind, at, sec: x.t, strength: x.kind === 'smoke' ? Math.min(2.4, x.strength) : x.strength, dir: to, ground: groundY, seed: 500 + i, invert: false, cracks: false, debris: x.kind === 'hurt', flash: x.kind === 'smoke' ? 0.55 : 0.85, sparkScale: x.kind === 'smoke' ? 0.35 : 1 });
  }),
  planHitBurst({ kind: 'impact', at: [43.5, -112.8, groundY + 0.1], sec: b(7, 2), strength: 2.4, ground: groundY, seed: 77, invert: false, cracks: false, flash: 0.5 }),
];
export const shocks: readonly Shock[] = [
  ...bursts.flatMap((p) => p.shocks),
  { at: chest(foxAt(b(9, 1.2)), 2), sec: b(9, 1.2), radius: 7, strength: 1.2, rim: 0.25, rimColor: [0.4, 1, 0.85] },
  { at: chest(apollyonAt(returnSec + 0.1), 1.2), sec: b(8, 1), radius: 9, strength: 1.1 },
  { at: [slashSpot[0], slashSpot[1], groundY + 1.6], sec: b(30, 0), radius: 11, strength: 1.3, rim: 0.3, rimColor: [1, 0.85, 1] },
  { at: [slashSpot[0], slashSpot[1], groundY + 1.4], sec: b(32, 0.2), radius: 9, implode: true, strength: 0.8, ringSec: 1.1 },
];
export const impacts: readonly Impact[] = [
  ...bursts.flatMap((p) => p.impacts),
  { sec: b(9, 1.2), strength: 0.012, durationSec: 0.4 }, { sec: b(30, 0), strength: 0.012, durationSec: 0.4 }, { sec: b(33, 0) + 0.14, strength: 0.045, durationSec: 1.4 },
];

/** 月牙：真砍中的那几下和她甩出去的刀气 */
const arc = (t: number, center: V3, from: V3, normal: V3, sweepDeg: number, radius: number, color: Rgb, intensity = 1): SwordArt => ({ kind: 'arc', arc: { sec: t - 0.05, center, from, normal, sweepDeg, radius, color, intensity, sparks: 14, seed: Math.round(t * 60) } });
const facingHer = (t: number) => norm([apollyonAt(t)[0] - foxAt(t)[0], apollyonAt(t)[1] - foxAt(t)[1], 0]);
/** 从右手边（往下偏 tilt 弧度）扫过正前方到另一边 */
const cutArc = (t: number, tilt: number, radius: number, color: Rgb, intensity = 1) => {
  const f = facingHer(t), c = Math.cos(tilt), from: V3 = [f[1] * c, -f[0] * c, -Math.sin(tilt)];
  return arc(t, chest(foxAt(t), 1.1), from, vCross(from, f), 175, radius, color, intensity);
};
const wave = (t: number, hit: number): SwordArt => {
  const from = chest(foxAt(t), 1.2), to = chest(apollyonAt(hit), 1), d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], n = Math.hypot(...d);
  return { kind: 'drive', drive: { sec: t, from, dir: norm(d), roll: -24, speed: n / (hit - t), radius: 2.6, lifeSec: hit - t + 0.18, color: purple } };
};
export const arts: readonly SwordArt[] = [
  cutArc(b(3, 0), 0.1, 2.6, purple), cutArc(b(3, 3), 1.15, 2.9, purple), wave(b(4, 3.3), b(5, 0)), cutArc(b(7, 1), -1.3, 3.2, purple), cutArc(b(7, 3), 0.15, 2.8, purple),
  ...closeCuts.flatMap((c, i) => [cutArc(c.t, [0.2, 0.9, -0.8, 1.2][i % 4]!, 2.5, purple, 0.8), cutArc(c.t + 0.03, [-0.4, -0.9, 0.7, -1][i % 4]!, 2.3, blue, 0.8)]),
  cutArc(finalCross, 0.75, 3.8, purple, 1.3), cutArc(finalCross + 0.02, -0.75, 3.8, blue, 1.3),
];

/** 2-04 每穿过一次留一道长直的斩线：紫、蓝轮着来，亮一下、变细、灭 */
export const slashLines = (t: number): GlowItem[] => crossings.flatMap((c, i) => {
  const u = (t - c.t + 0.03) / 0.5;
  if (u < 0 || u >= 1) return [];
  const v = norm(velocity(foxAt, c.t)), her = chest(apollyonAt(c.t), 1), grow = clamp01(u / 0.12), len = 13 * grow, w = 0.075 * (1 - u) ** 1.4 + 0.004;
  return glowLine([her[0] - v[0] * len, her[1] - v[1] * len, her[2] - v[2] * len], [her[0] + v[0] * len, her[1] + v[1] * len, her[2] + v[2] * len], w, i % 2 ? blue : purple, Math.min(1, (1 - u) * 1.5), 5, 0.3);
});
/** 踩碎的流星：脚下崩开一把石屑（火星代替） */
export const meteorBursts: readonly HitBurstPlan[] = meteorSteps.map((m, i) => planHitBurst({ kind: 'clash', at: [m.p[0], m.p[1], m.p[2] + groundY - 0.4], sec: m.t + 0.03, strength: 1.2, dir: [0, 0, -1], seed: 700 + i, flash: 0.5 }));

/** 双刀出鞘那一小节绕着她转的青绿旋风：几条螺旋的亮线 */
export const whirl = (t: number): GlowItem[] => {
  const t0 = b(9, 1), t1 = b(10, 0.2), u = (t - t0) / (t1 - t0);
  if (u <= 0 || u >= 1) return [];
  const p = foxAt(t), rand = mulberry32(9), out: GlowItem[] = [], env = Math.min(1, u * 6) * Math.min(1, (1 - u) * 4);
  for (let i = 0; i < 64; i++) {
    const h = ((rand() + u * (0.9 + rand() * 0.8)) % 1) * 4.6, r = 0.9 + h * 0.34 + rand() * 0.5, a0 = rand() * Math.PI * 2 + t * (13 - h * 1.4), span = 0.3 + rand() * 0.5, tint = rand();
    const at = (a: number, dh: number): V3 => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2] + h + dh];
    for (let k = 0; k < 3; k++) out.push({ a: at(a0 + (span * k) / 3, k * 0.03), b: at(a0 + (span * (k + 1)) / 3, (k + 1) * 0.03), w: 0.02 + 0.03 * rand(), color: tint < 0.75 ? [0.3, 1, 0.82] : tint < 0.88 ? purple : blue, alpha: env * (0.25 + 0.5 * rand()) });
  }
  return out;
};
/** 双刀上缠的电：刀根到刀尖折几折 */
export const bladeSpark = (root: V3, tip: V3, t: number, color: Rgb, strength: number): GlowItem[] => {
  if (strength <= 0) return [];
  const rand = mulberry32(Math.floor(t * 30) * 13 + Math.round(color[0] * 100)), out: GlowItem[] = [];
  for (let s = 0; s < 2; s++) {
    let last: V3 = root;
    for (let i = 1; i <= 7; i++) {
      const p = mid(root, tip, i / 7), q: V3 = [p[0] + (rand() - 0.5) * 0.22, p[1] + (rand() - 0.5) * 0.22, p[2] + (rand() - 0.5) * 0.22];
      out.push({ a: last, b: q, w: 0.012, color, alpha: 0.8 * strength, hot: 0.6 });
      last = q;
    }
  }
  return out;
};
/** 抓住刀那一下：彩光一圈圈贴着地扫出去（唱到「彩虹」） */
export const rainbow = (t: number): GlowItem[] => {
  const age = t - b(30, 0);
  if (age < 0 || age > 1) return [];
  const out: GlowItem[] = [], n = 72;
  for (let ring = 0; ring < 3; ring++) {
    const a = age - ring * 0.09, r = 0.6 + 30 * a * (1 - 0.32 * a), k = clamp01(1 - a / 0.85);
    if (a <= 0 || k <= 0) continue;
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2], hue = (i / n + age * 0.7 + ring * 0.2) % 1, c = (d: number) => clamp01(Math.abs(((hue + d) % 1) * 6 - 3) - 1);
      const h = groundY + 0.25 + ring * 0.7;
      out.push({ a: [slashSpot[0] + Math.cos(p) * r, slashSpot[1] + Math.sin(p) * r, h], b: [slashSpot[0] + Math.cos(q) * r, slashSpot[1] + Math.sin(q) * r, h], w: 0.05 + 0.02 * r * k, color: [c(0), c(2 / 3), c(1 / 3)], alpha: 0.75 * k ** 1.4, hot: 0.25 });
    }
  }
  return out;
};
