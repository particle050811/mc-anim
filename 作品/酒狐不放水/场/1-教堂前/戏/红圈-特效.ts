// 红圈的特效（纯数据、纯函数）：她化的烟、远处炸空的火陷阱、圆月斩一圈圈的刀光、陨石压下来时往外推的灰和风、炸开的陨石、居合那一道、灯。要用骨骼、网格画的（尖牙、黑光束、陨石上的裂缝）在 红圈-画面.tsx，幻影剑在 红圈-幻影剑.ts。
// 颜色照 特效/颜色.ts：红橙是她和陨石，冷白蓝是酒狐，灰白是没伤着。火星、灯、灰走真的时间，只有人和陨石跟着慢放。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { dustColumn, dustJet, dustRing, fireBurst, Puff, smokePlume } from '@库/特效/烟尘计划.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import type { Starburst } from '../../../特效/星芒项.ts';
import { cutArc, cutLine } from '../../../特效/斩光.ts';
import { moonArt, moonGust, moonLamps, moonRing, type MoonRing } from '../../../特效/圆月项.ts';
import { Band, Lamp } from '../../../特效/逐帧件.ts';
import { ember, hues, lamps } from '../../../特效/颜色.ts';
import { meteorSpot, onGround, toCircle } from './交接.ts';
import { pins } from './红圈-幻影剑.ts';
import { burstAt, cue, foxAt, frame as f, herAt, loomAt, meteorAt, rockSize } from './红圈-走位.ts';
import { add, blue, chest, crescent, groundY as g, norm, row } from './小工具.ts';
import type { Blow } from './类型.ts';

const spot = onGround(meteorSpot), trapAt: V3 = [toCircle.her[0], toCircle.her[1], g], grit = [0.42, 0.33, 0.36] as const;
/** 她化烟前站的地方：那一刀砍在这儿 */
const left = herAt(cue.smoke);
/** 陨石压下来几成（切回旁边那一刻 0，炸开 1）：灰、风、光都跟着它一点点加重 */
export const pressure = (t: number) => clamp01((t - cue.pinned + 6 * f) / (cue.hit - cue.pinned + 6 * f));

// ── 圆月斩：刀尖这一圈转到哪 ──
/** 帧、刀尖在酒狐四周的第几度（正东起逆时针）、离地多高：照骨骼量的 */
const swept = [[556, -138, 1.35], [558, -92, 1.3], [559, -58, 1.2], [560, -22, 1.05], [561, 22, 0.92], [562, 69, 0.78], [563, 120, 0.68], [564, 171, 0.63], [565, 221, 0.6], [566, 270, 0.57], [567, 316, 0.56], [568, 360, 0.58], [569, 398, 0.63], [570, 428, 0.7], [571, 447, 0.73]] as const;
export const bladeTurn = (t: number): { deg: number; up: number } => {
  const F = t * 60, i = Math.max(0, swept.findLastIndex((k) => k[0] <= F)), p = swept[i]!, q = swept[Math.min(swept.length - 1, i + 1)]!, u = q[0] === p[0] ? 0 : clamp01((F - p[0]) / (q[0] - p[0]));
  return { deg: lerp(p[1], q[1], u), up: lerp(p[2], q[2], u) };
};
/** 刀几时扫过这个方向（度，−90～270） */
export const sweptAt = (deg: number): number => { for (let F = 558; F < 571; F += 0.1) if (bladeTurn(F / 60).deg >= deg) return F / 60; return 571 / 60; };
export const ringCenter: V3 = [45.72, -111.6, g];
/** 刀光用公用的圆月斩：起刀、转满都对着上面量的刀尖 */
const ring: MoonRing = { sec: cue.sweep - 10 * f, hit: cue.sweep, at: chest(ringCenter, 1), from: -58 };

// ── 她化的烟 ──
const smokeLook = (rand: () => number, i: number) => ({ color: (i % 3 ? [0.2, 0.12, 0.15] : [0.5, 0.13, 0.14]) as V3, colorEnd: [0.34, 0.24, 0.27] as V3, heat: i % 5 ? 0 : 0.14, cool: 0.12, angle: 6 * rand(), spin: 2 * (rand() - 0.5), tex: i % 4, floor: g });
/** 烟这一刻往哪边跑 */
const heading = (t: number): V3 => { const p = herAt(t - f), q = herAt(Math.min(t, cue.back - 2e-3)); return norm([q[0] - p[0], q[1] - p[1], 0]); };
const fleeing: readonly Puff[] = (() => {
  const rand = mulberry32(4021), way = norm([-1, -0.2, 0]);
  // 原地散开、被刀扫过去的一团
  const body = row(52, (i) => { const a = rand() * 6.283, r = 0.1 + 0.3 * rand(); return new Puff({ sec: cue.smoke - 2 * f + 5 * f * rand(), p: add(left, r * Math.cos(a), r * Math.sin(a), 0.1 + 1.7 * rand()), v: [way[0] * 3 * rand() + (rand() - 0.5) * 1.6, way[1] * 3 * rand() + (rand() - 0.5) * 1.6, 0.4 + rand()], drag: 2.6, rise: 0.7, r0: 0.18 + 0.1 * rand(), r1: 0.46 + 0.3 * rand(), grow: 0.16, life: 0.42 + 0.4 * rand(), alpha: 0.82, fadeIn: 0.03, ...smokeLook(rand, i) }); });
  // 贴着地往红圈跑的那一道
  const run = row(170, (i) => { const sec = cue.smoke + f + ((i + rand()) / 170) * (cue.back - cue.smoke - f), p = herAt(sec), d = heading(sec), k = 2 + 5 * rand(); return new Puff({ sec, p: add(p, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6, 0.15 + 0.75 * rand() ** 1.4), v: [d[0] * k, d[1] * k, 0.3 + 0.5 * rand()], drag: 3.2, rise: 0.4, r0: 0.38 + 0.2 * rand(), r1: 0.66 + 0.4 * rand(), grow: 0.22, life: (0.42 + 0.4 * rand()) * (1 - 0.7 * ((sec - cue.smoke) / (cue.back - cue.smoke)) ** 3), alpha: 0.92, fadeIn: 0.015, ...smokeLook(rand, i) }); });
  // 到了红圈正中往身上收，收完人就站在那儿
  const gather = row(44, (i) => { const a = rand() * 6.283, r = 0.8 + 0.9 * rand(), sec = cue.back - 9 * f + 6 * f * rand(); return new Puff({ sec, p: add(spot, r * Math.cos(a), r * Math.sin(a), 0.1 + 0.5 * rand()), to: add(spot, 0, 0, 0.5 + 1.3 * rand()), arrive: cue.back + 2 * f * rand() - sec, swirl: 0.35, r0: 0.2, r1: 0.42 + 0.2 * rand(), grow: 0.12, life: 0.4, alpha: 0.8, fadeIn: 0.03, ...smokeLook(rand, i) }); });
  const shed = row(26, (i) => { const a = rand() * 6.283; return new Puff({ sec: cue.back + 3 * f * rand(), p: add(spot, 0.3 * Math.cos(a), 0.3 * Math.sin(a), 0.2 + 1.6 * rand()), v: [1.8 * Math.cos(a), 1.8 * Math.sin(a), 0.5], drag: 3, rise: 0.6, r0: 0.16, r1: 0.4, grow: 0.16, life: 0.1 + 0.08 * rand(), alpha: 0.4, fadeIn: 0.02, ...smokeLook(rand, i) }); });
  return [...body, ...run, ...gather, ...shed];
})();
/** 刚要化烟走，被钉住，烟又被拽回她身上 */
const snared: readonly Puff[] = (() => {
  const rand = mulberry32(4077);
  return row(48, (i) => { const a = rand() * 6.283, sec = cue.wide - f + 9 * f * rand(), r = 0.5 + 0.7 * rand(); return new Puff({ sec, p: add(spot, 0.2 + r * Math.cos(a) * 0.8, r * Math.sin(a) * 0.8, 0.2 + 1.5 * rand()), to: add(spot, 0.05, 0, 0.6 + 0.8 * rand()), arrive: cue.pinned + 7 * f * rand() - sec, swirl: 0.25, r0: 0.16, r1: 0.4 + 0.2 * rand(), grow: 0.12, life: 0.5, alpha: 0.72, fadeIn: 0.05, ...smokeLook(rand, i) }); });
})();

// ── 陨石压下来：一圈圈灰贴着地往外推，越来越急 ──
const waves = [624, 636, 646, 655, 663, 671, 679, 686].map((F, i) => ({ sec: F / 60, k: (i + 1) / 8 }));
const crumble = [cue.pinned, ...cue.tug].flatMap((sec, j) => pins.flatMap((p, i) => dustJet({ sec: sec + (i % 2) * f, at: add(p.at, 0, 0, 0.05), dir: [0.15, 0, 1], speed: 2.6 + j, count: 4 + j, cone: 0.7, size: 0.2 + 0.05 * j, life: 0.45, color: grit, floor: g, seed: 5200 + j * 10 + i, alpha: 0.5 })));
export const puffs: readonly Puff[] = [
  ...fleeing, ...snared, ...crumble,
  // 远处的陷阱
  ...fireBurst({ sec: cue.trap, at: add(trapAt, 0, 0, 0.7), radius: 1.7, count: 40, floor: g, seed: 5001 }), ...dustColumn({ sec: cue.trap, at: trapAt, height: 5.5, radius: 1.2, count: 26, color: [0.26, 0.17, 0.16], floor: g, seed: 5002 }), ...smokePlume({ sec: cue.trap + 0.06, at: add(trapAt, 0, 0, 1.2), radius: 1.5, count: 22, floor: g, seed: 5003 }),
  // 瞬步刹住、转圈蹬地、一压
  ...dustRing({ sec: cue.in, at: add(foxAt(cue.in), 0, 0, 0.05), radius: 1.5, height: 0.35, count: 12, color: grit, floor: g, seed: 5010 }), ...dustRing({ sec: cue.spin + 5 * f, at: ringCenter, radius: 3.2, height: 0.5, count: 24, color: grit, floor: g, seed: 5011 }),
  ...dustRing({ sec: cue.pinned, at: spot, radius: 2.2, height: 0.5, count: 18, color: grit, floor: g, seed: 5012 }),
  ...waves.flatMap(({ sec, k }, i) => dustRing({ sec, at: add(spot, 0, 0.6, 0.05), radius: 2.8 + 2.6 * k, height: 0.25 + 0.45 * k, count: Math.round(10 + 7 * k - 9 * k ** 6), color: [0.44, 0.36, 0.36], floor: g, seed: 5020 + i, speed: 1 + 0.6 * k })),
  // 炸开
  ...fireBurst({ sec: cue.hit, at: burstAt, radius: 3.3, count: 78, floor: g, seed: 5031 }), ...smokePlume({ sec: cue.hit + 2 * f, at: add(burstAt, 0, 0.5, 0.4), radius: 3.2, count: 34, floor: g, seed: 5032 }), ...dustRing({ sec: cue.hit + f, at: add(spot, 1.5, 3.6, 0.05), radius: 6, height: 0.6, count: 9, color: [0.4, 0.35, 0.37], floor: g, seed: 5033, speed: 1.6 }),
  // 居合蹬地、往前追
  ...dustJet({ sec: cue.hit - 7 * f, at: add(foxAt(cue.hit - 7 * f), 0, 0, 0.06), dir: [-1, -0.2, 0.45], speed: 6, count: 12, cone: 0.6, size: 0.34, life: 0.6, color: grit, floor: g, seed: 5040, alpha: 0.6 }),
  ...row(6, (i) => { const t = cue.hit + (4 + i * 3.4) * f; return dustJet({ sec: t, at: add(foxAt(t), 0, 0, 0.06), dir: [-1, -0.15, 0.5], speed: 4, count: 4, cone: 0.5, size: 0.28, life: 0.5, color: grit, floor: g, seed: 5050 + i, alpha: 0.28 }); }).flat(),
];
export const gusts: readonly Gust[] = [
  ...row(9, (i): Gust => { const t = cue.smoke + (i + 1) * 2 * f; return { sec: t, at: herAt(t), radius: 2.2, power: 0.45, kind: 'wake', dir: heading(Math.min(t, cue.back - 2 * f)) }; }),
  { sec: cue.trap, at: trapAt, radius: 5, power: 1, kind: 'ring' }, { sec: cue.in, at: foxAt(cue.in), radius: 3, power: 0.6, kind: 'ring' }, moonGust(ring), { sec: cue.pinned, at: spot, radius: 4, power: 0.8, kind: 'ring' },
  ...waves.map(({ sec, k }): Gust => ({ sec, at: spot, radius: 4.5 + 4 * k, power: 0.35 + 0.6 * k, kind: 'ring' })), { sec: cue.hit, at: spot, radius: 11, power: 1.5, kind: 'ring' },
];
export const marks: readonly GroundMark[] = [
  { sec: cue.trap, at: trapAt, kind: 'scorch', size: 1.3, seed: 531 }, { sec: cue.spin + 6 * f, at: ringCenter, kind: 'sweep', size: 2.9, seed: 532 },
  // 她挣一下，剑底下的地裂开一点，剑没松
  ...cue.tug.flatMap((sec, j) => pins.filter((_, i) => i % 2 === 0).map((p, i): GroundMark => ({ sec, at: add(p.at, 0.3 * j, 0, 0), kind: 'crater', size: 0.34 + 0.1 * j, seed: 550 + i + 2 * j }))),
  { sec: cue.hit + 2 * f, at: add(spot, 0.2, 2.6, 0), kind: 'scorch', size: 2.6, seed: 561 },
];

// ── 打中 ──
/** 横一刀往右：砍在烟上；居合从左下往右上，砍进胸口 */
export const smokeCutAt = add(left, -0.05, 0, 1.15), slashAt = chest(spot, 1.28);
export const blows: readonly Blow[] = [{ t: cue.cut, who: 'her', kind: 'smoke', strength: 0.9, at: smokeCutAt, dir: [0.55, -0.8, 0.1] }, { t: cue.hit, who: 'her', kind: 'hurt', strength: 0.7, at: slashAt, dir: [0.8, -0.35, 0.5] }];
export const impacts: readonly Impact[] = [
  { sec: cue.trap, strength: 0.007, durationSec: 0.3 }, { sec: cue.spin + 6 * f, strength: 0.008, durationSec: 0.25 }, { sec: cue.pinned, strength: 0.012, durationSec: 0.25 }, ...cue.tug.map((sec) => ({ sec, strength: 0.005, durationSec: 0.2 })), { sec: cue.hit, strength: 0.026, durationSec: 0.55 },
];
export const shocks: readonly Shock[] = [{ at: burstAt, sec: cue.hit, radius: 7, strength: 1.1, rim: 0.25 }];
export const starbursts: readonly Starburst[] = [{ sec: cue.trap, at: add(trapAt, 0, 0, 0.8), dir: [0, 0, 1], strength: 0.8, color: ember, seed: 571 }, { sec: cue.hit, at: burstAt, dir: [0, 0.35, 1], strength: 1.8, color: ember, seed: 572 }];
export const arts: readonly SwordArt[] = [crescent(foxAt, () => left)(cue.cut, 0.03, 1.9, blue, 0.7), moonArt(ring)];

// ── 陨石 ──
/** 炸开的碎块：往上、往北、往两边飞，不砸人 */
const chunks: readonly FireRock[] = ([[-5.5, 3.5, 8, 2.3], [5.2, 4, 7.5, 2.1], [-8.5, 2.5, 2.8, 1.7], [9, 2.6, 3.2, 1.6], [0.6, 8, 10, 2], [-5, 9, 2.5, 1.2], [5, 9.5, 3, 1.3]] as const).map(([x, y, z, size], i): FireRock => {
  const n = norm([x, y, z]), low = g + size * 0.3, land = (z + Math.sqrt(z * z + 2 * 15 * (burstAt[2] + n[2] - low))) / 15;
  return { from: cue.hit, to: cue.hit + 0.95, size, seed: 60 + i * 3, quiet: true, at: (t) => { const a = Math.max(0, t - cue.hit), b = Math.min(a, land), slide = Math.max(0, a - land), run = b + (1 - Math.exp(-5 * slide)) / 5; return [burstAt[0] + 1.25 * n[0] + x * run, burstAt[1] + 1.25 * n[1] + y * run, Math.max(low, burstAt[2] + 1.25 * n[2] + z * b - 7.5 * b * b)]; } };
});
export const rocks: readonly FireRock[] = [
  { from: cue.eyes - 0.35, to: cue.wide, at: loomAt, size: rockSize, seed: 12, quiet: true }, { from: cue.wide, to: cue.hit, at: meteorAt, size: rockSize, seed: 12, quiet: true }, ...chunks,
];

// ── 带子、风、灯 ──
/** 陷阱冲起来的那道火 */
const trapFire = (t: number): Ribbon[] => {
  const age = t - cue.trap;
  if (age < 0 || age > 0.62) return [];
  const high = 6 * (1 - Math.exp(-age * 13)), fade = 1 - clamp01((age - 0.2) / 0.42);
  return row(5, (i) => { const a = i * 1.257 + 0.5, sway = (z: number): V3 => add(trapAt, Math.cos(a) * 0.35 + 0.22 * Math.sin(z * 1.6 + i * 2 + t * 9), Math.sin(a) * 0.35, z), top = high * (0.62 + 0.38 * Math.sin(i * 2.1 + 1) ** 2); return new Band(row(9, (k) => sway(top * (k / 8))), row(9, (k) => (0.62 - 0.05 * k) * (0.5 + 0.5 * fade) * (k === 8 ? 0.2 : 1)), 'fire', hues.fire, fade, 580 + i, 0.8, 12); });
};
/** 跑着的烟里透一道红，跟得住 */
const fleeingLight = (t: number): Ribbon[] => {
  if (t < cue.smoke + 2 * f || t > cue.back + 5 * f) return [];
  const z = Math.min(t, cue.back - 2e-3), a = Math.max(cue.smoke, t - 0.17);
  return z - a < 0.02 ? [] : [new Band(row(9, (i) => add(herAt(lerp(a, z, i / 8)), 0, 0, 0.5)), 0.22, 'comet', hues.red, 0.34 * (1 - clamp01((t - cue.back) / (5 * f))), 590, 0.7, 14)];
};
/** 居合：一道弯的跟着刀，一道直的划过去 */
const drawArc = { sec: cue.hit + 5 * f, center: [46.6, -111.32, g + 1.22] as V3, from: [0.05, 0.75, -0.62] as V3, axis: norm([0.1, -0.62, -0.75]), sweepDeg: 205, radius: 2.15, width: 0.2, swing: 7 * f, linger: 0.17, seed: 601 };
export const ribbonsAt = (t: number): readonly Ribbon[] => (t < cue.smoke || t > cue.end + 0.3 ? [] : [
  ...trapFire(t), ...fleeingLight(t), ...moonRing(ring, t), ...cutArc(drawArc, t), ...cutLine({ sec: cue.hit, at: slashAt, dir: [0.88, -0.12, 0.46], reach: 3.8, width: 0.06, life: 0.3, seed: 602 }, t),
]);
/** 平常的微风 → 陨石压下来，风从红圈往外、往下推 → 炸开那一下猛地一掀 → 松掉 */
const calm = (t: number): V3 => [-0.8, 0.5 + 0.3 * Math.sin(t * 0.7), 0];
export const wind = (t: number): V3 => {
  const k = t < cue.hit ? pressure(t) ** 1.3 : 0, blast = t < cue.hit ? 0 : Math.exp(-(t - cue.hit) / 0.16), c = calm(t), gustful = 1 + 0.18 * Math.sin(t * 23) + 0.1 * Math.sin(t * 41);
  return [c[0] - (6.5 * k * gustful + 13 * blast), c[1] - (3 * k * gustful + 9 * blast), -2.2 * k + 2 * blast];
};
const flash = (t: number, at: number, peak: number, decay: number) => (t < at ? 0 : peak * Math.exp(-(t - at) / decay));
export const lightsAt = (t: number): readonly FxLight[] => {
  const out: FxLight[] = [], put = (at: V3, color: string, intensity: number, distance: number) => { if (intensity > 0.4) out.push(new Lamp(at, color, intensity, distance)); };
  if (t > cue.smoke && t < cue.back + 0.1) put(add(herAt(Math.min(t, cue.back - 2e-3)), 0, 0, 0.6), '#ff4a34', 9, 5);
  if (t > cue.back && t < cue.eyes) put(add(spot, -1.1, -1.4, 1.7), '#ff9a7c', 22, 5);
  if (t >= cue.wide && t < cue.hit) put(add(spot, -0.9, -2, 1.7), '#ffc0a4', 9, 4.5);
  put(add(trapAt, -0.4, -0.6, 1.6), lamps.fire, flash(t, cue.trap, 110, 0.17), 15);
  if (t < cue.eyes) out.push(...moonLamps(ring, t));
  // 陨石的光：从她头顶照下来，一刻比一刻亮
  if (t >= cue.wide && t < cue.hit) { const k = pressure(t); put(add(spot, -0.5, -0.9, 3.1), '#ff4c20', 6 + 66 * k ** 1.7 * (1 + 0.08 * Math.sin(t * 31)), 10); }
  // 从镜头这边补一点冷光在翅膀上：黑翅骨在黑地上看不见
  if (t >= cue.pinned && t < cue.hit) put(add(spot, 1.1, -1.9, 1.3), '#a8c8ff', 17, 3.6);
  put(burstAt, '#ffb060', flash(t, cue.hit, 110, 0.15), 24);
  return out;
};
/** 全场再压暗几成：陨石的光压下来，四周沉下去 */
export const dim = (t: number) => (t < cue.wide ? 0 : t < cue.hit ? 0.3 * smoothstep01(pressure(t)) : 0.3 * (1 - clamp01((t - cue.hit) / 0.12)));
/** 掉血以后血条才亮：打中那几帧顶上是炸开的陨石，不能挡 */
export const healthBar = (t: number) => clamp01((t - cue.hit - 9 * f) / (5 * f));
