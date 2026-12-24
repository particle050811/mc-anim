// 三柱这一段的打中、柱子、幻影剑、剑技、烟、地痕、灯，和骷髅群的路线（纯数据、纯函数）。时刻和位置取自 三柱-走位.ts；要用骨骼、贴图画的（光束、骷髅、甩链子）在 三柱-画面.tsx。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, lerpV, mulberry32 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { dustJet, dustRing, Puff } from '@库/特效/烟尘计划.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { arcDrive, flyingArc, type FlyingArc } from '../../../特效/刀气项.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import { farCuts } from '../../../特效/次元斩项.ts';
import type { Pillar } from '../../../特效/柱群项.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import { lamps } from '../../../特效/颜色.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { b, blades, starts } from './交接.ts';
import { beamSpot, cue, foxAt, foxYaw, herAt, herStop, pillarA, pillarB, pillarC, pillarClock, ringSec, slow, stuckAt } from './三柱-走位.ts';
import { add, blue, chest, crescent, groundY, norm, row } from './小工具.ts';
import type { Blow, Phantom, Stop } from './类型.ts';

const f = 1 / 60, g = groundY;
/** 扎剑、刀磕那两下各抖一下；三根都在入鞘那一声碎，一根斜着断、一根竖着劈开、一根切成几片 */
export const pillars: readonly Pillar[] = [
  { at: pillarA, riseAt: cue.stomp, chips: [cue.caught, cue.tap], breakAt: cue.click, breakDir: [0.62, 0.78, 0], style: 'slice', clock: pillarClock, seed: 21 },
  { at: pillarB, riseAt: cue.riseB, breakAt: cue.click, breakDir: [-0.6, 0.8, 0], style: 'split', clock: pillarClock, seed: 22 },
  { at: pillarC, riseAt: cue.riseC, breakAt: cue.click, breakDir: [0.9, -0.3, 0], style: 'dice', clock: pillarClock, seed: 23 },
];
/** 刀尖磕在柱子西南角上 */
export const tapAt: V3 = [pillarA[0] - 0.45, pillarA[1] - 0.44, g + 0.95];
/** 链子抽在她左肩后头：正背后的话火星让她自己挡掉，镜头看不见 */
export const lashedAt: V3 = add(herAt(cue.lash), 0.24, -0.24, 1.42);
export const blows: readonly Blow[] = [
  { t: cue.clang, who: 'her', kind: 'smoke', strength: 1.5, at: chest(herAt(cue.clang), 1.2), dir: [0.2, 0.9, 0.35] },
  // 磕的是柱子，亮的是她身上的纹：护甲闪一下，火星和烟都不要
  { t: cue.tap + ringSec, who: 'her', kind: 'smoke', strength: 2.2, at: chest(herAt(cue.tap), 1.3), plain: true },
  // 链子从背后（东北）抽上来。火星在 三柱-画面.tsx 自己画：公用那一套带一圈光晕和一个球，隔这么远看是她身前一团灰圆片
  { t: cue.lash, who: 'her', kind: 'hurt', strength: 1.25, at: lashedAt, plain: true },
];
export const stops: readonly Stop[] = [[cue.split, 2 * f]];

/** 甩出去、扎在第一根柱子上、柱子断了掉下来、插在她手边、被她拔起来 */
export const phantoms: readonly Phantom[] = [{
  id: '诱饵', born: cue.bare, end: starts.dual, gone: 'handover', glints: [blades.bait.glints[0]!],
  stages: [
    { from: cue.bare, how: 'free', pose: (t) => { const p = foxAt(t); return { at: add(p, 0.75, 0.55, 2.05), dir: [1, 0.05, -0.1] }; } },
    { from: cue.toss, how: 'fly' }, { from: cue.caught, how: 'stuck', at: stuckAt, dir: [1, 0.05, -0.05] },
    // 柱子一断它就松了，被崩出来，打着转翻过去，插在她手边
    { from: cue.click + 2 * f, how: 'free', pose: (t) => { const u = clamp01((slow(t) - slow(cue.click + 2 * f)) / (slow(cue.planted) - slow(cue.click + 2 * f))), a = 3.2 - 4.77 * u, from: V3 = add(stuckAt, -0.78, 0, 0.1), to: V3 = add(herStop, -0.62, 0.8, 0.79), p = lerpV(from, to, u); return { at: [p[0], p[1], p[2] + 1.1 * Math.sin(Math.PI * u) * (1 - u)], dir: [-Math.cos(a) * 0.99, 0.12, Math.sin(a)] }; } },
    { from: cue.planted, how: 'stuck', at: add(herStop, -0.55, 0.75, 0), dir: [0.12, -0.1, -1] },
    { from: cue.taken, how: 'hand' },
    // 她化了烟，剑跟着烟往地里钻、往南去
    { from: cue.smoke, how: 'free', pose: (t) => { const u = (t - cue.smoke) / 0.22; return { at: add(herStop, -0.3 - 0.4 * u, 0.3 - 1.3 * u, 1.2 - 2.4 * u), dir: [-0.15, -0.35, -0.93] }; } },
  ],
}];

// ── 骷髅群 ──
export type Skull = { /** 从手里冒出来、推出去、挨刀的时刻 */ born: number; go: number; cut: number; side: number; up: number; lag: number; seed: number };
/** 迎面看是一群，一前一后拉开两格。贴着膝盖到腰这一截飞：高了会糊住第一根柱子和她的脸 */
export const skulls: readonly Skull[] = row(9, (i) => {
  const rand = mulberry32(610 + i * 17), a = i * 2.4 + rand() * 0.5, r = 0.28 + 0.72 * Math.sqrt((i + 0.5) / 9), lag = (i % 3) * 0.75 + 0.3 * rand();
  return { born: cue.far - 2 * f + i * 1.4 * f, go: cue.skulls + (i % 3) * 1.4 * f, cut: cue.split + lag / 30, side: Math.cos(a) * r * 1.2, up: Math.sin(a) * r * 0.4, lag, seed: 610 + i * 17 };
});
/** 挨刀的那一面：酒狐身前一格半 */
const meet = (() => { const p = foxAt(cue.split), q = herAt(cue.split), d = norm([q[0] - p[0], q[1] - p[1], 0]); return { at: add(p, d[0] * 1.55, d[1] * 1.55, 0.88), d, side: [d[1], -d[0], 0] as V3 }; })();
/** 骷髅头这一刻在哪。hand 是她左手（推出去以前绕着手转）；挨刀以后分成上下两半，half 是哪一半 */
export const skullAt = (s: Skull, t: number, hand: V3, half: 0 | 1 | -1 = 0): V3 => {
  const orbit = (x: number): V3 => { const a = s.seed + x * 7, r = 0.42 + 0.12 * Math.sin(s.seed * 3); return [hand[0] - 0.75 + Math.cos(a) * r, hand[1] + Math.sin(a) * r, hand[2] - 0.05 + 0.34 * Math.sin(a * 0.7 + s.seed)]; };
  if (t < s.go) return orbit(t);
  const start = orbit(s.go), goal: V3 = [meet.at[0] + meet.side[0] * s.side + meet.d[0] * s.lag, meet.at[1] + meet.side[1] * s.side + meet.d[1] * s.lag, meet.at[2] + s.up];
  // 走真的时间、一路加速：跟着人一起慢放的话，看着是在半空里刹车（用户 12-24）
  const u = Math.min(1, (t - s.go) / (s.cut - s.go)), swell = Math.sin(Math.PI * u) * 0.9, p = lerpV(start, goal, 0.25 * u + 0.75 * u ** 2.2);
  const at: V3 = [p[0] + meet.side[0] * s.side * swell, p[1] + meet.side[1] * s.side * swell, p[2] + (0.4 * s.up - 0.3) * swell + 0.12 * Math.sin(t * 9 + s.seed) * (1 - u)];
  if (t <= s.cut || !half) return at;
  // 剖开的两半让刀气带着往两边翻，一半往上、一半往下，不往镜头前面冲
  const age = t - s.cut, out = (s.side >= 0 ? 1 : -1) * (2.4 + Math.abs(s.side) * 2.2);
  return [at[0] + meet.d[0] * 1.5 * age + meet.side[0] * out * age, at[1] + meet.d[1] * 1.5 * age + meet.side[1] * out * age, Math.max(g + 0.2, at[2] + half * (0.1 + 1.9 * age) - 4.4 * age * age)];
};
/** 快看里画方块用 */
export const previewDots = (t: number): V3[] => skulls.filter((s) => t >= s.born && t < s.cut + 0.16).flatMap((s) => (t <= s.cut ? [skullAt(s, t, add(herAt(t), -0.5, 0.2, 1.4))] : [skullAt(s, t, herAt(t), 1), skullAt(s, t, herAt(t), -1)]));

// ── 剑技 ──
/** 三团斩线：柱子有一格粗，中心往镜 4 甲的镜头（西南）挪出来，线才不埋在里头 */
const far = farCuts({ sec: cue.click, lit: cue.lit, at: [pillarA, pillarB, pillarC].map((p): V3 => { const d = norm([46.2 - p[0], -117.6 - p[1], 0]); return add(p, d[0] * 0.8, d[1] * 0.8, 1.8); }) });
/** 两道飞出去的刀气：绕过柱子那一道斜着，打在护甲上；从鞘里抽出来那一道横着，把骷髅群拦腰剖开，到她跟前散完 */
const waves: readonly FlyingArc[] = [
  { sec: cue.slash + f, hit: cue.clang, from: add(chest(foxAt(cue.slash), 1.2), 0.5, 0.4, 0), to: chest(herAt(cue.clang), 1.1), roll: -24, radius: 1.7, past: 0.5 },
  { sec: cue.split, hit: cue.split + 0.14, from: add(foxAt(cue.split), meet.d[0] * 0.9, meet.d[1] * 0.9, 1), to: add(foxAt(cue.split), meet.d[0] * 5.4, meet.d[1] * 5.4, 1.1), roll: -9, radius: 2.5, width: 0.24, past: 1.4 },
];
/** 切到她脸上以后前一道的尾巴不画，免得横在她身上 */
export const ribbons = (t: number): Ribbon[] => (t >= cue.close ? [] : [...waves.flatMap((w) => flyingArc(w, t)), ...far.ribbons(slow(t))]);
export const arts: readonly SwordArt[] = [
  crescent(foxAt, herAt)(cue.slash, 0.12, 1.9, blue, 0.7), ...waves.map(arcDrive),
  crescent(foxAt, herAt)(cue.sweep, 0.06, 2, blue, 0.7), ...far.arts,
  crescent(foxAt, herAt)(cue.split, 0.02, 2.2, blue, 1),
  crescent(foxAt, herAt)(cue.hollow, 0.1, 1.9, blue, 0.7),
];

// ── 烟尘 ──
const grit = [0.34, 0.27, 0.27] as const, soot = [0.1, 0.06, 0.08] as const, ember = [0.3, 0.07, 0.07] as const;
const back = (t: number, k: number): V3 => { const h = (foxYaw(t) * Math.PI) / 180; return [Math.sin(h) * k, -Math.cos(h) * k, 0.25]; };
const scuff = (from: number, to: number, seed: number, speed = 3.4) => row(Math.max(1, Math.round((to - from) / (4 * f))), (i) => { const t = from + i * 4 * f; return dustJet({ sec: t, at: add(foxAt(t), 0, 0, 0.08), dir: back(t, 1), speed, count: 3, cone: 0.5, size: 0.26, life: 0.5, color: grit, floor: g, seed: seed + i, alpha: 0.42 }); }).flat();
/** 离镜头两格半，场景那一层会当成糊镜头的烟淡掉，所以在 三柱-画面.tsx 里自己画。她散成的那团黑烟：原地鼓一下，被一刀扫开；一股贴着地往南钻走 */
export const vanish: readonly Puff[] = (() => {
  // 颜色同红圈那一趟：黑里带一点烧红
  const rand = mulberry32(88), look = (i: number) => ({ color: i % 3 ? soot : ember, colorEnd: [0.26, 0.16, 0.21] as const, heat: i % 3 ? 0 : 0.12, cool: 0.16, angle: rand() * 6, spin: (rand() - 0.5) * 2, tex: i % 4, floor: g });
  const body = row(64, (i) => { const up = (i + rand()) / 64, a = rand() * 6.3, sec = cue.smoke - 5 * f + 4 * f * rand(); return new Puff({ sec, p: add(herStop, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.1 + 1.8 * up), v: [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.4 + 0.8 * rand()], drag: 3, rise: 0.8, r0: 0.2 + rand() * 0.12, r1: 0.44 + rand() * 0.3, grow: 0.12, life: cue.hollow + (3 + 5 * rand()) * f - sec, alpha: 0.92, fadeIn: 0.03, fadeOut: 0.72, ...look(i) }); });
  // 一刀从右往左扫过去（他朝东，往北卷）
  const swept = row(46, (i) => new Puff({ sec: cue.hollow - 2 * f + 4 * f * rand(), p: add(herStop, (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.8, 0.3 + rand() * 1.5), v: [2 + 5 * rand(), 4 + 8 * rand(), 0.3 + 1.6 * rand()], drag: 3.2, rise: 0.7, r0: 0.24 + rand() * 0.16, r1: 0.55 + rand() * 0.45, grow: 0.2, life: 0.34 + rand() * 0.32, alpha: 0.78, fadeIn: 0.02, ...look(i) }));
  const sink = row(30, (i) => { const u = (i + rand()) / 30, sec = cue.smoke + 2 * f + 0.26 * u; return new Puff({ sec, p: add(herStop, -0.5 * u + (rand() - 0.5) * 0.5, -3.6 * u, 0.12 + 0.25 * rand()), v: [(rand() - 0.5) * 0.8, -3 - 2 * rand(), 0.2], drag: 2.6, r0: 0.18 + rand() * 0.12, r1: 0.4 + rand() * 0.25, grow: 0.2, life: 0.3 + 0.25 * rand(), alpha: 0.7, fadeIn: 0.05, ...look(i) }); });
  return [...body, ...swept, ...sink];
})();
/** 光束犁过去，地上一路往上翻灰 */
const plowed = row(18, (i) => { const t = cue.beam + 3 * f + i * 2 * f; return dustJet({ sec: t, at: add(beamSpot(t), 0, 0, 0.05), dir: [0.3, -0.1, 1], speed: 5, count: 4, cone: 0.5, size: 0.3, life: 0.5, color: grit, floor: g, seed: 640 + i, alpha: 0.5 }); }).flat();
export const puffs: readonly Puff[] = [
  ...scuff(b(6, 2.1), b(6, 3.6), 600), ...dustRing({ sec: cue.stomp, at: add(herAt(cue.stomp), 0, 0, 0.05), radius: 2.2, height: 0.5, count: 16, color: grit, floor: g, seed: 620 }),
  ...scuff(b(7, 0.05), b(7, 0.5), 630, 4.4), ...plowed, ...scuff(b(7, 0.8), cue.out, 660),
  ...dustRing({ sec: b(7, 3.45), at: add(foxAt(b(7, 3.45)), 0, 0, 0.05), radius: 1.5, height: 0.4, count: 12, color: grit, floor: g, seed: 680 }), ...scuff(b(7, 3.45), b(8, 0.3), 690, 4),
  ...dustRing({ sec: cue.split, at: add(foxAt(cue.split), 0, 0, 0.05), radius: 2, height: 0.45, count: 14, color: grit, floor: g, seed: 700 }), ...scuff(cue.dash, cue.hollow, 710), ...scuff(cue.hollow + 2 * f, b(8, 3.9), 730, 4.2),
];
export const impacts: readonly Impact[] = [
  { sec: cue.stomp, strength: 0.01, durationSec: 0.25 }, { sec: cue.caught, strength: 0.006, durationSec: 0.18 }, { sec: cue.beam, strength: 0.008, durationSec: 0.3 }, { sec: cue.click, strength: 0.01, durationSec: 0.4 }, { sec: cue.lash, strength: 0.007, durationSec: 0.16 }, { sec: cue.split, strength: 0.01, durationSec: 0.25 },
];
export const gusts: readonly Gust[] = [
  { sec: cue.stomp, at: herAt(cue.stomp), radius: 3.4, power: 0.6, kind: 'ring' }, { sec: cue.slash, at: foxAt(cue.slash), radius: 3, power: 0.6, kind: 'ring', dir: norm([herAt(cue.clang)[0] - foxAt(cue.slash)[0], herAt(cue.clang)[1] - foxAt(cue.slash)[1], 0]) },
  { sec: cue.split, at: foxAt(cue.split), radius: 4, power: 0.8, kind: 'ring', dir: meet.d }, { sec: cue.hollow, at: herStop, radius: 3, power: 0.6, kind: 'ring' },
];
/** 光束在地上犁出来的一道烧红的沟 */
export const marks: readonly GroundMark[] = row(8, (i): GroundMark => {
  const t = lerp(cue.beam + 3 * f, cue.yank - f, (i + 0.5) / 8), half = (cue.yank - cue.beam) / 16, p = beamSpot(t - half), q = beamSpot(t + half);
  return { sec: t, at: lerpV(p, q, 0.5), kind: 'slash', size: Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.35, dir: norm([q[0] - p[0], q[1] - p[1], 0]), hold: 2.4, seed: 740 + i };
});
export const lights = (t: number): FxLight[] => [
  ...(t >= cue.beam && t < cue.beamOff ? [new Lamp(add(beamSpot(t), 0, 0, 0.5), lamps.fire, t < cue.yank ? 26 : 0.01, 7)] : []),
  // 三团斩线亮起来，照着柱子和她的背
  ...(t >= cue.lit && t < cue.click + 0.3 ? [pillarA, pillarB, pillarC].map((p) => new Lamp(add(p, 0, 0, 1.6), lamps.fox, 24 * (t < cue.click ? clamp01((t - cue.lit) / 0.25) : Math.exp(-(t - cue.click) * 9) * 1.6), 7)) : []),
];
