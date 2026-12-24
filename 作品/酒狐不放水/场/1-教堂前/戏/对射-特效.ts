// 对射的特效和自己的声音（纯数据、纯函数）：磕箭的火星、脚后犁起来的灰、箭钉在地上、剑碎、十字、灯。飞着的箭、弓成形的红光、大火球、地上的圈用网格画，在 对射-画面.tsx。
// 颜色照 特效/颜色.ts：红橙是她的，冷白蓝是酒狐的，金只给真打碎的。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, mulberry32 } from '@engine/core/数学.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { planHitBurst, type HitBurstOptions } from '@库/特效/打中计划.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { dustJet, dustRing, Puff } from '@库/特效/烟尘计划.ts';
import { swapSmoke } from '../../../角色/亚波伦机枪箭.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { Ribbon, RibbonLook } from '../../../特效/流光项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import { ember, gold, hues, lamps, type Hue } from '../../../特效/颜色.ts';
import { blades, meteorSpot, onGround, starts, westBlade } from './交接.ts';
import { birthSpot, births, smashSpots, swatSpot } from './对射-幻影剑.ts';
import { arrows, ballAt, blockSpot, crossAt, cue, foxAt, foxWay, herAt, splitSpot } from './对射-走位.ts';
import { add, groundY as g, norm, row } from './小工具.ts';
import type { Blow, SceneSound } from './类型.ts';

const f = (n: number) => starts.salvo + n / 60;
/** 每帧现造的带子、灯用类造：同一处字面量的数字一会儿整数一会儿小数，渲染页会崩（来由见 库/特效/光片项.ts） */
class Band implements Ribbon {
  path: readonly V3[]; width: number | readonly number[]; look: RibbonLook; core: Hue['core']; body: Hue['body']; edge: Hue['edge']; alpha: number; seed: number; flow: number; spread: Ribbon['spread']; burn: number; glow: number;
  constructor(path: readonly V3[], width: number | readonly number[], look: RibbonLook, hue: Hue, alpha: number, seed: number, flow = 0, spread: Ribbon['spread'] = undefined, burn = 0, glow = 1) {
    this.path = path; this.width = width; this.look = look; this.core = hue.core; this.body = hue.body; this.edge = hue.edge; this.alpha = alpha; this.seed = seed; this.flow = flow; this.spread = spread; this.burn = burn; this.glow = glow;
  }
}
class Lamp implements FxLight {
  at: V3; color: string; intensity: number; distance: number;
  constructor(at: V3, color: string, intensity: number, distance: number) { this.at = at; this.color = color; this.intensity = intensity; this.distance = distance; }
}

// ── 打在哪 ──
/** 箭打在刀上的三处：身前偏右，一次比一次低、离身子近 */
export const parrySpots: readonly V3[] = cue.hits.map((t, i) => add(foxAt(t), ...foxWay(t, [0.3, 0.12, 0.16][i]!, [0.95, 0.62, 0.55][i]!, [1.42, 1.62, 1.5][i]!)));
/** 箭钉在地上的两处：都在脚后跟，差半步 */
export const groundSpots: readonly V3[] = arrows.filter((a) => a.at === 'ground').map((a, i) => { const p = foxAt(a.hit), q = foxAt(a.hit - 0.05); const d = norm([p[0] - q[0], p[1] - q[1], 0]); return [p[0] - d[0] * (0.75 + 0.1 * i), p[1] - d[1] * 0.75 + 0.2, g]; });
export const blows: readonly Blow[] = [{ t: cue.parry, who: 'fox', kind: 'clash', strength: 0.75, at: parrySpots[0]! }];
/** 不带那撮原版的白像素烟：镜头拉得近，像花屏 */
const burst = (o: HitBurstOptions) => ({ ...planHitBurst({ ground: g, invert: false, cracks: false, debris: false, ...o }), smoke: [] });
export const bursts = [
  ...[1, 2].map((i) => burst({ kind: 'parry', at: parrySpots[i]!, sec: cue.hits[i]!, strength: 0.6, dir: [0, -1, 0.3], seed: 710 + i, flash: 0.75 })),
  ...groundSpots.map((at, i) => burst({ kind: 'impact', at: add(at, 0, 0, 0.1), sec: arrows.filter((a) => a.at === 'ground')[i]!.hit, strength: 0.4, dir: [0, 0, -1], seed: 720 + i, flash: 0.5, sparkScale: 0.6 })),
  ...smashSpots.map((at, i) => burst({ kind: 'clash', at, sec: cue.smashed[i]!, strength: 0.75, dir: norm([-0.8, -0.6, 0.1]), seed: 730 + i, flash: 0.8 })),
  burst({ kind: 'clash', at: swatSpot, sec: cue.swat, strength: 0.9, dir: [-0.9, -0.3, 0.2], seed: 740, flash: 0.7 }),
  burst({ kind: 'clash', at: blockSpot, sec: cue.block, strength: 1.4, dir: [1, -0.1, 0.1], seed: 742, flash: 0.9 }),
];
export const shocks: readonly Shock[] = [
  { at: splitSpot, sec: cue.split, radius: 3.2, strength: 1.1, rim: 0.3, maxScreen: 99.5 }, { at: blockSpot, sec: cue.block, radius: 2.6, strength: 1.1, rim: 0.5, maxScreen: 99.5 },
];
export const impacts: readonly Impact[] = [
  { sec: cue.hits[1], strength: 0.005 }, { sec: cue.hits[2], strength: 0.006 }, { sec: cue.fire, strength: 0.008 }, { sec: cue.split, strength: 0.014 }, { sec: cue.block, strength: 0.012 }, { sec: cue.trap, strength: 0.005 },
];

// ── 灰、烟、花瓣、地痕 ──
const grit = [0.42, 0.33, 0.36] as const;
/** 脚蹭着地：from 到 to 一路扬灰，往 dir 那边 */
const scuff = (from: number, to: number, dir: V3, seed: number, size = 0.3, alpha = 0.42) => row(Math.max(1, Math.round((to - from) / 0.033)), (i) => { const t = from + i * 0.033; return dustJet({ sec: t, at: add(foxAt(t), 0, 0, 0.08), dir, speed: 4.5, count: 3, cone: 0.5, size, life: 0.55, color: grit, floor: g, seed: seed + i, alpha }); }).flat();
/** 她身上起的黑烟：要散了 */
const leaving = (() => { const rand = mulberry32(909); return row(46, (i) => { const sec = f(190) + (0.42 * i) / 46, p = herAt(sec), a = rand() * 6.283, r = 0.2 + 0.25 * rand(); return new Puff({ sec, p: [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2] + 0.1 + 1.5 * rand()], v: [(rand() - 0.5) * 1.2, (rand() - 0.5) * 1.2, 0.8 + rand()], drag: 3, rise: 0.8, r0: 0.12, r1: 0.36 + 0.2 * rand(), grow: 0.2, life: 0.5 + 0.3 * rand(), alpha: 0.6, fadeIn: 0.05, color: [0.09, 0.06, 0.08], colorEnd: [0.18, 0.13, 0.17], angle: 6 * rand(), spin: 2 * (rand() - 0.5), tex: i % 4, floor: g }); }); })();
export const puffs: readonly Puff[] = [
  // 冲着急刹；被箭顶着往后犁：灰往前扬
  ...scuff(f(9), cue.parry, [0, 1, 0.5], 810, 0.26), ...scuff(cue.parry, f(37), [0.15, 1, 0.55], 830, 0.36, 0.5),
  ...groundSpots.flatMap((at, i) => dustRing({ sec: arrows.filter((a) => a.at === 'ground')[i]!.hit, at, radius: 0.8, height: 0.35, count: 7, color: grit, floor: g, seed: 850 + i })),
  ...dustRing({ sec: cue.flap, at: onGround([herAt(cue.flap)[0], herAt(cue.flap)[1], 0]), radius: 2.6, height: 0.7, count: 20, color: grit, floor: g, seed: 860 }),
  ...scuff(f(80), f(94), [-0.6, -0.8, 0.5], 870, 0.3), ...scuff(f(127), cue.slash[0] - 0.05, [0.8, 0.5, 0.4], 880, 0.28),
  ...swapSmoke({ at: cue.swap + 0.01, feet: herAt, toward: foxAt, floor: g, seed: 47 }),
  ...dustRing({ sec: cue.slash[1] + 0.02, at: add(foxAt(cue.slash[1]), 0, 0, 0.05), radius: 1.7, height: 0.5, count: 14, color: grit, floor: g, seed: 890 }),
  ...row(5, (i) => dustJet({ sec: cue.block + i * 0.03, at: add(herAt(cue.block + i * 0.03), 0, 0, -herAt(cue.block + i * 0.03)[2] + g + 0.08), dir: [-0.8, 0, 0.5], speed: 4, count: 3, cone: 0.5, size: 0.3, life: 0.5, color: grit, floor: g, seed: 895 + i, alpha: 0.45 })).flat(), ...leaving,
];
export const gusts: readonly Gust[] = [
  ...row(5, (i): Gust => ({ sec: f(2 + i * 4), at: foxAt(f(2 + i * 4)), radius: 2.4, power: 0.4, kind: 'wake', dir: [0, 1, 0] })), { sec: cue.flap, at: herAt(cue.flap), radius: 5.5, power: 0.9, kind: 'ring' },
  ...row(14, (i): Gust => { const t = f(44 + i * 6), p = foxAt(t), q = foxAt(t - 0.03); return { sec: t, at: p, radius: 2.4, power: 0.4, kind: 'wake', dir: norm([p[0] - q[0], p[1] - q[1], 0]) }; }),
  { sec: cue.swat, at: herAt(cue.swat), radius: 4.5, power: 0.8, kind: 'wake', dir: [-0.9, -0.4, 0] }, { sec: cue.slash[1] + 0.03, at: foxAt(cue.slash[1]), radius: 4, power: 0.7, kind: 'wake', dir: [0.88, 0.48, 0] }, { sec: cue.split, at: splitSpot, radius: 5, power: 0.9, kind: 'ring' }, { sec: cue.block, at: blockSpot, radius: 4, power: 0.7, kind: 'wake', dir: [1, 0, 0] },
];
export const marks: readonly GroundMark[] = [
  ...groundSpots.map((at, i): GroundMark => ({ sec: arrows.filter((a) => a.at === 'ground')[i]!.hit, at, kind: 'scorch', size: 0.4, seed: 90 + i })),
  { sec: cue.split + 0.24, at: add(splitSpot, -3.2, -0.2, g - splitSpot[2]), kind: 'scorch', size: 1, seed: 94 }, { sec: cue.split + 0.26, at: add(splitSpot, -1.6, -2.8, g - splitSpot[2]), kind: 'scorch', size: 0.9, seed: 95 },
];

// ── 十字 ──
/** 一道横在路上、往前弓的弯月：roll 0 是横的、90 是竖的。先拿流光带顶着，等剑技那一路的 flyingArc 搬好再换 */
const flying = (t0: number, rollDeg: number, t: number): Ribbon[] => {
  if (t <= t0 || t >= cue.block + 0.02) return [];
  const p = foxAt(cue.slash[1]), q = blockSpot, d = norm([q[0] - p[0], q[1] - p[1], 0]), a = (rollDeg * Math.PI) / 180, flat: V3 = [d[1], -d[0], 0], side: V3 = [flat[0] * Math.cos(a), flat[1] * Math.cos(a), Math.sin(a)], at = crossAt(t);
  const grow = Math.min(1, (t - t0) / 0.06), size = (1.5 + 0.5 * clamp01((t - cue.slash[1]) / 0.12)) * grow, bow = 0.9, points = row(19, (i) => (i / 9 - 1) * 1.2), waiting = t < cue.slash[1] ? 0.75 : 1;
  return [new Band(points.map((x) => add(at, side[0] * size * Math.sin(x) - d[0] * bow * size * (1 - Math.cos(x)), side[1] * size * Math.sin(x) - d[1] * bow * size * (1 - Math.cos(x)), side[2] * size * Math.sin(x))), points.map((x) => (0.05 + 0.2 * Math.cos(x * 1.2) ** 0.8) * grow), 'blade', hues.white, waiting, Math.round(t0 * 60), 12)];
};
export const ribbonsAt = (t: number): readonly Ribbon[] => (t < starts.salvo || t > starts.circle + 0.5 ? [] : [
  ...flying(cue.slash[0], -8, t), ...flying(cue.slash[1], 82, t),
]);
/** 剑一亮、剑碎开、剑拖着的细光 */
export const glowsAt = (t: number): readonly GlowItem[] => {
  if (t < cue.lit - 0.1 || t > starts.circle + 0.4) return [];
  const out: GlowItem[] = [];
  for (const x of births) { const u = (t - x.sec) / 0.16; if (u >= 0 && u < 1) { const p = birthSpot(x.deg, t); out.push(new Glow(p, undefined, 0.5 * (1 - 0.5 * u), hues.blue.body, 0.9 * (1 - u), 0.6), new Glow(add(p, 0, 0, 0.9 * (1 - u)), add(p, 0, 0, -0.9 * (1 - u)), 0.03, hues.white.body, 1 - u, 0.8)); } }
  // 两把碎掉的：金色的屑里夹蓝的碎光
  smashSpots.forEach((at, i) => { const age = t - cue.smashed[i]!; if (age < 0 || age > 0.42) return; const rand = mulberry32(610 + i); for (let k = 0; k < 34; k++) { const v: V3 = [-9 * rand() + 2, -7 * rand() + 2, 5 * (rand() - 0.35)], life = 0.2 + 0.2 * rand(); if (age > life) continue; const at2 = (a: number): V3 => [at[0] + v[0] * a, at[1] + v[1] * a, Math.max(g + 0.03, at[2] + v[2] * a - 5 * a * a)]; out.push(new Glow(at2(Math.max(0, age - 0.03)), at2(age), 0.028, k % 3 ? hues.blue.body : gold, 1 - age / life, 0.6)); } });
  return out;
};
const flash = (t: number, at: number, peak: number, decay: number) => (t < at ? 0 : peak * Math.exp(-(t - at) / decay));
export const lightsAt = (t: number): readonly FxLight[] => {
  if (t < starts.salvo - 0.1 || t > starts.circle + 0.4) return [];
  const out: FxLight[] = [], put = (at: V3, color: string, intensity: number, distance: number) => { if (intensity > 0.4) out.push(new Lamp(at, color, intensity, distance)); };
  cue.hits.forEach((h, i) => put(add(parrySpots[i]!, 0, 0.3, 0), lamps.fire, flash(t, h, 22, 0.06), 6));
  put(add(herAt(t), 0, -0.6, 1.6), lamps.fire, 12 * clamp01((t - f(3)) / 0.1) * (1 - clamp01((t - cue.swap) / 0.1)), 5);
  const lit = clamp01((t - cue.lit) / 0.35) * (1 - 0.45 * clamp01((t - cue.volley[0]) / 0.2)); put(add(foxAt(Math.min(t, cue.gone)), ...foxWay(Math.min(t, cue.gone), 0, -0.7, 2.1)), lamps.fox, 15 * lit * (t < cue.gone ? 1 : 0), 6);
  const charging = clamp01((t - cue.swat - 0.1) / (cue.fire - cue.swat - 0.1)); if (t < cue.fire) put(add(herAt(t), -0.9, -0.5, 1.4), lamps.fire, 26 * charging ** 2, 8);
  if (t >= cue.fire && t < cue.split) put(ballAt(t), lamps.fire, 46, 13);
  put(splitSpot, '#ffb060', flash(t, cue.split, 80, 0.12), 13);
  if (t > cue.slash[0] && t < cue.block) put(crossAt(t), lamps.fox, 20 * clamp01((t - cue.slash[0]) / 0.06), 7);
  put(add(blockSpot, -0.3, 0, 0.2), lamps.fox, flash(t, cue.block, 50, 0.09), 9);
  put(add(onGround(meteorSpot), 0, 0, 0.6), lamps.fire, 9 * clamp01((t - cue.signal - 0.55) / 0.3), 6);
  return out;
};

// ── 声音 ──
const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name: `对射-${name}`, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
export const sounds: readonly SceneSound[] = [
  ...arrows.map((a, i) => at('entity.arrow.shoot', a.loose, a.at === 'sky' ? -14 : -19, `松弦${i}`, a.at === 'sky' ? 0.7 : 1 + 0.04 * (i % 3))),
  ...[1, 2].map((i) => at(`efn.parry.${i + 1}`, cue.hits[i]!, -16, `磕箭${i}`, 1.25 + 0.1 * i)),
  ...arrows.filter((a) => a.at === 'ground').map((a, i) => at(`entity.arrow.hit.${i + 1}`, a.hit, -18, `钉地${i}`)),
  at('entity.ender_dragon.flap.3', cue.flap - 0.05, -18, '飘出去', 1.25), at('entity.ender_dragon.flap.6', cue.swat - 0.05, -14, '拍剑', 1.5), at('entity.arrow.hit.4', blades.west.hit, -26, '插在西边', 0.8),
  ...cue.smashed.map((t, i) => at(`block.glass.break.${i + 1}`, t, -15, `剑碎${i}`, 1.5)),
  at('entity.ghast.shoot', cue.fire, -14, '大火球出手', 0.7), at('诡厄巫法/goety.fire_projectile_fly.1', cue.fire + 0.1, -20, '火球飞'), at('entity.dragon_fireball.explode.2', cue.split, -13, '火球劈开', 1.1), at('item.shield.block.3', cue.block, -13, '架住', 0.7), at('诡厄巫法/goety.wraith_fire', cue.trap, -21, '埋火陷阱', 0.9),
];
export { ember, westBlade };
