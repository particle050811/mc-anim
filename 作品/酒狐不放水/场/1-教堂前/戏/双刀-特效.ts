// 双刀这一段的光：每一下砍中留什么样的斩线、圆弧、星芒，流光、旋风、迎面来的火陨石和骷髅群（纯数据、纯函数）。
// 斩线和圆弧的方向写成「在画面里斜多少度」，按那一刻的机位换成场景里的方向，机位改了线照样横穿整个画面。
import { sightDir } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Impact } from '@库/特效/震屏.ts';
import { vCross, vMad, vNorm, vScale } from '@库/特效/向量.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import { cutArc, cutLine, dashStream, hues, type Hue } from '../../../特效/斩光.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import type { Starburst } from '../../../特效/星芒项.ts';
import type { Whirl } from '../../../特效/旋风项.ts';
import { velocity } from '../轨.ts';
import { b } from './交接.ts';
import { shotCam } from './双刀-镜头.ts';
import { chase, finalSec, foxAt, foxCuts, foxSeen, herAt, near, passes, pillars } from './双刀-走位.ts';
import { chest, groundY, mix, row } from './小工具.ts';

/** 那一刻的画面：往前、往右、往上 */
const viewAt = (t: number): [V3, V3, V3] => { const f = sightDir(shotCam(t)), r = vNorm(vCross(f, [0, 0, 1])); return [f, r, vCross(r, f)]; };
/** 画面里斜 deg 度的方向（0 往右、90 往上），再往里斜 depth */
const onScreen = (t: number, deg: number, depth = 0): V3 => { const [f, r, u] = viewAt(t), a = rad(deg); return vNorm(vMad(vMad(vScale(r, Math.cos(a)), u, Math.sin(a)), f, depth)); };

type Line = { deg: number; hue: Hue; reach?: number; width?: number; late?: number };
type Arc = { hue: Hue; tail?: Hue; r: number; /** 从画面里哪个角度起、扫多少度 */ deg: number; sweep: number; /** 圆面往哪边倒，倒得越多越扁 */ tip: readonly [right: number, up: number]; off?: readonly [right: number, up: number]; late?: number };
/** 一下砍中的光：斩线、圆弧、星芒多大 */
type Cut = { t: number; at: V3; lines?: readonly Line[]; arcs?: readonly Arc[]; star?: number; starDir?: V3; /** 星芒跟着往哪边漂 */ drift?: V3; /** 斩线、圆弧各留几秒 */ life?: number; linger?: number };
const post = (i: number, h: number): V3 => chest(pillars[i]!.at, h);

/** 打烂六根柱子：颜色、方向、圆弧的倒法一根一个样。光的中心在柱子上，人在它朝镜头那一面 */
const pillarCuts: Cut[] = [
  { t: b(11, 0), at: post(0, 1.5), lines: [{ deg: -34, hue: hues.purple, reach: 26, width: 0.26 }, { deg: 58, hue: hues.red, reach: 9, width: 0.14, late: 0.03 }], arcs: [{ hue: hues.red, r: 5.4, deg: 20, sweep: -250, tip: [0.45, 1.9], off: [-0.4, 0.9] }], star: 2.7, life: 0.5 },
  { t: b(11, 1), at: post(1, 0.8), lines: [{ deg: 9, hue: hues.red, reach: 28, width: 0.26 }, { deg: 100, hue: hues.white, reach: 10, width: 0.14, late: 0.03 }], arcs: [{ hue: hues.blue, tail: hues.purple, r: 6.4, deg: 200, sweep: 265, tip: [-0.5, 2], off: [0.4, 1.7] }], star: 2.9, life: 0.5 },
  { t: b(11, 2), at: post(2, 1.6), lines: [{ deg: 128, hue: hues.purple, reach: 24, width: 0.2 }, { deg: 38, hue: hues.white, reach: 7, width: 0.1, late: 0.03 }], arcs: [{ hue: hues.red, r: 2.9, deg: 150, sweep: 250, tip: [-0.6, 0.9], off: [0, 0.25] }], star: 1.4 },
  // 连着五刀，一刀一道横线，错着高低
  { t: b(11, 2.72), at: post(3, 2.5), lines: [{ deg: 7, hue: hues.blue, reach: 7, width: 0.1 }] },
  { t: b(11, 2.86), at: post(3, 1.9), lines: [{ deg: -6, hue: hues.purple, reach: 8, width: 0.11 }] },
  { t: b(11, 3), at: post(3, 1.4), lines: [{ deg: 3, hue: hues.white, reach: 24, width: 0.17 }], arcs: [{ hue: hues.purple, tail: hues.red, r: 2.5, deg: -60, sweep: 245, tip: [0.75, 0.1] }], star: 1.2 },
  { t: b(11, 3.14), at: post(3, 0.9), lines: [{ deg: -9, hue: hues.blue, reach: 8, width: 0.1 }] },
  { t: b(11, 3.28), at: post(3, 0.45), lines: [{ deg: 5, hue: hues.purple, reach: 7, width: 0.09 }] },
  { t: b(12, 0), at: post(4, 1.5), lines: [{ deg: -14, hue: hues.white, reach: 26, width: 0.18 }], arcs: [{ hue: hues.jade, tail: hues.blue, r: 2.4, deg: 90, sweep: 300, tip: [0.15, 0.1] }], star: 1.4 },
  { t: b(12, 1), at: post(5, 1.9), lines: [{ deg: 90, hue: hues.purple, reach: 22, width: 0.24 }, { deg: 78, hue: hues.blue, reach: 9, width: 0.12, late: 0.03 }], arcs: [{ hue: hues.red, r: 3.2, deg: 100, sweep: -240, tip: [-0.3, 0.7] }], star: 1.6, starDir: [0, 0, 0.6] },
];
/** 从她身上穿过去的四下，斩线叠成一颗星。星芒落在擦着她的那一侧，不糊她的脸 */
const passCuts: Cut[] = passes.map(({ t, up }, i): Cut => ({
  t, at: mix(chest(herAt(t), up + 0.1), chest(foxAt(t), 0.8), 0.7), star: [0.5, 0.45, 0.5, 0.55][i]!, life: 0.4, linger: 0.2,
  lines: [{ deg: [8, 118, 62, 154][i]!, hue: [hues.purple, hues.blue, hues.red, hues.purple][i]!, reach: 12, width: 0.09 }],
  arcs: [{ hue: [hues.blue, hues.red, hues.purple, hues.blue][i]!, tail: [hues.purple, hues.gold, hues.blue, hues.red][i]!, r: [1.7, 1.5, 1.9, 2][i]!, deg: [170, 60, -30, 250][i]!, sweep: [-230, 240, 225, -250][i]!, tip: ([[0.2, 0.9], [0.8, 0.2], [-0.4, 0.8], [0.5, -0.5]] as const)[i]! }],
}));
/** 绞碎迎面来的东西。人和镜头都在往前冲，星芒跟着她走 */
const chaseCuts: Cut[] = ([
  { t: b(10, 1), at: near(...chase.first), lines: [{ deg: 6, hue: hues.purple, reach: 14, width: 0.12 }, { deg: -8, hue: hues.blue, reach: 14, width: 0.1, late: 0.02 }], star: 0.75 },
  { t: b(10, 1.5), at: near(...chase.skullsA), arcs: [{ hue: hues.blue, tail: hues.purple, r: 2.3, deg: 180, sweep: 330, tip: [0, 1.6] }], star: 0.42 },
  { t: b(10, 2), at: near(...chase.second), lines: [{ deg: 74, hue: hues.red, reach: 14, width: 0.13 }], arcs: [{ hue: hues.purple, tail: hues.red, r: 2.6, deg: -80, sweep: 200, tip: [0.5, 0.2] }], star: 0.75 },
  { t: b(10, 2.5), at: near(...chase.skullsB), arcs: [{ hue: hues.purple, tail: hues.blue, r: 2.2, deg: 30, sweep: -330, tip: [0.35, 0.2] }], star: 0.42 },
  { t: b(10, 3), at: near(...chase.giant), lines: [{ deg: 48, hue: hues.purple, reach: 16, width: 0.17 }, { deg: 132, hue: hues.blue, reach: 16, width: 0.17, late: 0.02 }], star: 1 },
] satisfies Cut[]).map((c) => ({ ...c, drift: velocity(foxAt, c.t) }));
/** 近身的每一下：短的斩线贴着刀口，不大放光，留得出她的脸 */
const nearCut = (t: number, deg: number, hue: Hue, up = 1, star = 0.22): Cut => ({ t, at: mix(chest(herAt(t), up), chest(foxAt(t), 0.8), 0.45), lines: [{ deg, hue, reach: 3.4, width: 0.045 }], star, life: 0.3 });
export const flurryAt = (i: number) => b(14, 2 + i * 0.25);
const nearCuts: Cut[] = [
  nearCut(b(8, 2.5), 4, hues.purple), nearCut(b(8, 3), 66, hues.purple),
  nearCut(b(13, 0), -8, hues.purple), nearCut(b(13, 0.5), 172, hues.blue), nearCut(b(13, 1), 0, hues.white, 1.35, 0.34),
  nearCut(b(13, 2), 3, hues.blue, 0.4, 0.2), nearCut(b(13, 2.33), -4, hues.purple, 0.8, 0.2), nearCut(b(13, 2.67), 6, hues.blue, 1.25, 0.26),
  nearCut(b(13, 3), 100, hues.purple, 1.4, 0.18), nearCut(b(13, 3.33), 82, hues.purple, 1.4, 0.15), nearCut(b(13, 3.67), 94, hues.purple, 1.4, 0.18),
  nearCut(b(14, 1), 178, hues.white, 0.9, 0.3), nearCut(b(14, 1.5), 28, hues.blue, 1, 0.3),
  ...row(8, (i) => nearCut(flurryAt(i), [12, 158, 74, -20, 46, 100, 200, 88][i]!, i % 2 ? hues.blue : hues.purple, [0.9, 1.1, 0.8, 1.35, 1, 1.4, 0.9, 1.2][i]!, 0.2)),
];
const finale: Cut = {
  t: finalSec, at: chest(herAt(finalSec), 1.1), life: 0.7, star: 0.55,
  lines: [{ deg: 36, hue: hues.purple, reach: 18, width: 0.2 }, { deg: 144, hue: hues.blue, reach: 18, width: 0.2 }],
  arcs: [{ hue: hues.purple, tail: hues.red, r: 2.6, deg: 160, sweep: -235, tip: [0.3, 0.5] }, { hue: hues.blue, r: 3.1, deg: 20, sweep: 235, tip: [-0.3, 0.6], late: 0.03 }],
};
export const cuts: readonly Cut[] = [...chaseCuts, ...pillarCuts, ...passCuts, ...nearCuts, finale];

const cutRibbons = cuts.flatMap((c, i): ((t: number) => Ribbon[])[] => {
  const [f, r, u] = viewAt(c.t);
  return [
    ...(c.lines ?? []).map(({ deg, hue, reach, width, late = 0 }, j) => { const dir = onScreen(c.t, deg, 0.12); return (t: number) => cutLine({ sec: c.t + late, at: c.at, dir, reach, width, hue, life: c.life ?? 0.46, seed: 50 + i * 7 + j }, t); }),
    ...(c.arcs ?? []).map(({ hue, tail, r: radius, deg, sweep, tip, off = [0, 0], late = 0 }, j) => {
      const axis = vNorm(vMad(vMad(vScale(f, -1), r, tip[0]), u, tip[1])), a = rad(deg), from = vMad(vScale(r, Math.cos(a)), u, Math.sin(a)), center = vMad(vMad(c.at, r, off[0]), u, off[1]);
      return (t: number) => cutArc({ sec: c.t + 0.02 + late, center, from, axis: sweep < 0 ? vScale(axis, -1) : axis, sweepDeg: Math.abs(sweep), radius, hue, tail, linger: c.linger ?? 0.34, seed: 500 + i * 7 + j }, t);
    }),
  ];
});

/** 人跑成一道流光：远景里宽，贴着跟的时候窄一点。她人在的那一截空出来，砍中时认得出人形 */
const stream = (t: number): Ribbon[] => {
  if (t < b(9, 3.7) || (t > b(13, 0.3) && t < b(15, 0.76)) || t > b(15, 2.6)) return [];
  const width = t < b(11) - 0.05 ? 0.42 : t < b(11, 2.35) ? 0.95 : t < b(12, 0.3) ? 0.6 : t < b(12, 1.5) ? 0.8 : 0.6;
  const alpha = t < b(11) - 0.05 ? 0.75 * clamp01((t - b(9, 3.7)) / 0.1) : t < b(12, 3.6) ? 1 : t < b(13, 0.3) ? 1 - clamp01((t - b(12, 3.6)) / 0.22) : 1 - clamp01((t - b(15, 1.6)) / 0.4);
  if (alpha <= 0) return [];
  const p = foxSeen(t), clear = { at: [p[0], p[1], p[2] + 1] as V3, radius: t < b(11, 2.35) && t > b(11) - 0.05 ? 1.5 : 1.25, keep: 0.08 };
  return dashStream({ at: foxSeen, cuts: foxCuts, width, alpha, lag: t < b(11) - 0.05 ? 0.22 : 0.3, height: 1.05 }, t).map((x) => ({ ...x, veil: clear }));
};
export const ribbons = (t: number): readonly Ribbon[] => [...cutRibbons.flatMap((f) => f(t)), ...stream(t)];

/** 流光满场跑的时候她往天上召的几颗：都砸在酒狐刚离开的地方。第几拍落地、往东往北几格、多大 */
const misses = ([[0.66, 3.6, -5.4, 1.5], [1.42, 9.6, -1.6, 1.8], [1.9, -5.6, 0.4, 1.3], [3.3, -0.4, 5.8, 1.6], [3.82, 3.2, -5.4, 1.5]] as const).map(([beat, x, y, size]) => ({ t: b(11, beat), p: near(x, y, 0.35), size }));
export const starbursts: readonly Starburst[] = [
  ...cuts.flatMap((c, i) => (c.star ? [{ sec: c.t, at: c.at, dir: c.starDir, strength: c.star, drift: c.drift, seed: 60 + i }] : [])),
  // 她单手一推，火浪顶着酒狐出去
  { sec: b(8, 3.48), at: mix(chest(herAt(b(8, 3.48)), 1.2), chest(foxAt(b(8, 3.48)), 1), 0.75), dir: [-1, 0.2, 0.25], strength: 1, color: [1, 0.36, 0.1], seed: 99 },
  ...misses.map(({ t, p }, i): Starburst => ({ sec: t, at: p, dir: [0, 0, 1], strength: 0.7, color: [1, 0.42, 0.1], seed: 140 + i })),
];
export const shocks: readonly Shock[] = [
  ...pillarCuts.filter((c) => c.star).map((c): Shock => ({ at: c.at, sec: c.t, radius: 7, strength: 1.3, rim: 0.22, rimColor: [1, 0.86, 0.6] })),
  ...chaseCuts.map((c): Shock => ({ at: c.at, sec: c.t, radius: 3.4, strength: 0.9, rim: 0.12, rimColor: [1, 0.8, 0.5], maxScreen: 0.4 })),
  { at: near(0, 0, 1), sec: b(8, 1), radius: 14, strength: 1.4, rim: 0.3, rimColor: [1, 0.5, 0.3] },
  { at: chest(foxAt(b(9, 1)), 1.2), sec: b(9, 1), radius: 6, strength: 1.3, rim: 0.25, rimColor: [0.5, 1, 0.85], maxScreen: 0.7 },
  { at: chest(foxAt(b(9, 3)), 1.2), sec: b(9, 2), radius: 5, strength: 0.9, rim: 0.2, rimColor: [0.75, 0.5, 1], maxScreen: 0.6 },
];
export const impacts: readonly Impact[] = [
  { sec: b(8, 1), strength: 0.014, durationSec: 0.4 }, { sec: b(8, 3.5), strength: 0.012, durationSec: 0.3 },
  { sec: b(9, 1), strength: 0.016, durationSec: 0.4 }, { sec: b(9, 2), strength: 0.008, durationSec: 0.3 },
  ...chaseCuts.map((c): Impact => ({ sec: c.t, strength: 0.006 + 0.004 * (c.star ?? 0), durationSec: 0.25 })),
  ...misses.map(({ t }): Impact => ({ sec: t, strength: 0.006, durationSec: 0.2 })), ...passCuts.map((c): Impact => ({ sec: c.t, strength: 0.009, durationSec: 0.22 })), ...nearCuts.map((c): Impact => ({ sec: c.t, strength: 0.005, durationSec: 0.12 })),
  { sec: finalSec, strength: 0.03, durationSec: 0.6 },
];

// ── 旋风：觉醒时站着卷，追出去就拖在身后；最后蓄那一下又起来 ──
export const whirls: readonly Whirl[] = [
  { from: b(9, 0.35), to: b(11, 0.2), at: foxSeen, radius: 1.5, height: 3.5, color: '#5fe8b8', power: (t) => (t < b(9, 0.95) ? 0.45 * smoothstep01(clamp01((t - b(9, 0.35)) / 0.2)) : t < b(10) ? 1 : lerp(1, 0.75, clamp01((t - b(10)) / 0.3))), seed: 31 },
  { from: b(15, 0.1), to: b(15, 1.8), at: foxSeen, radius: 1.3, height: 3, color: '#5fe8b8', seed: 32 },
];

// ── 迎面来的火陨石：砍中的三颗，和一路擦过去的 ──
const meet = (p: V3, at: number, v: V3) => (t: number): V3 => vMad(p, v, t - at);
const rand = mulberry32(77);
export const rocks: readonly FireRock[] = [
  { from: b(10, 0) - 0.1, to: b(10, 1) + 0.9, at: meet(near(...chase.first), b(10, 1), [-24, 3, -5]), size: 1.7, seed: 1, cutAt: b(10, 1), cutDir: [0.95, -0.2, 0.1], quiet: true },
  { from: b(10, 0.4), to: b(10, 2) + 0.9, at: meet(near(...chase.second), b(10, 2), [-26, 8, -7]), size: 2.1, seed: 2, cutAt: b(10, 2), cutDir: [0.6, -0.3, 0.8], quiet: true },
  { from: b(10, 0.8), to: b(10, 3) + 1.1, at: meet(near(...chase.giant), b(10, 3), [-22, 4, -5]), size: 3.6, seed: 3, cutAt: b(10, 3), cutDir: [0.9, -0.4, 0], quiet: true },
  ...misses.map(({ t, p, size }, i): FireRock => ({ from: t - 0.62, to: t + 0.9, at: meet(p, t, [7 - 4 * (i % 2), 9 - 6 * (i % 3), -27]), size, seed: 40 + i, cutAt: t, cutDir: vNorm([0.8, i % 2 ? 0.6 : -0.6, 0.3]) })),
  // 擦身过去的：离她的路线两三格到七八格，砸在地上
  ...row(9, (i): FireRock => {
    const when = b(10, 0.35 + i * 0.4), side = (i % 2 ? -1 : 1) * (2.6 + 4.6 * rand()), p = foxAt(when), high = 0.4 + 3.4 * rand();
    return { from: when - 0.75, to: when + 0.5, at: meet([p[0] + 1.5, p[1] + side, groundY + high], when, [-(20 + 10 * rand()), 2 - 4 * rand(), -(3 + 3 * rand())]), size: 0.6 + 0.9 * rand(), seed: 10 + i };
  }),
];

/** 成群的骷髅头：几时在哪、几时被砍碎。前两群迎面撞上来被绞掉，剩下的从两边窜过去 */
export type Skull = { from: number; to: number; at: (t: number) => V3; size: number; seed: number; cutAt?: number };
const swarm = (center: V3, hit: number, n: number, seed: number, cutCount: number): Skull[] => {
  const r = mulberry32(seed);
  return row(n, (i): Skull => {
    // 镜头在她左边，漏网的都从右边和头顶过去，别贴着镜头
    const killed = i < cutCount, off: V3 = killed ? [0.4 + 0.9 * r(), (r() - 0.5) * 2, (r() - 0.3) * 1.5] : [(r() - 0.5) * 7, r() < 0.7 ? -(1.6 + 4.6 * r()) : 3.6 + 3 * r(), 0.3 + 2.8 * r()];
    const p: V3 = [center[0] + off[0], center[1] + off[1], Math.max(groundY + 0.5, center[2] + off[2])], v: V3 = [-(17 + 7 * r()), (r() - 0.5) * 5, (r() - 0.6) * 3], phase = r() * 6.28;
    return { from: hit - 1, to: killed ? hit + r() * 0.05 : hit + 0.6, size: 0.6 + 0.25 * r(), seed: seed + i, cutAt: killed ? hit + r() * 0.05 : undefined, at: (t) => { const u = t - hit, q = vMad(p, v, u); return [q[0], q[1] + 0.5 * Math.sin(u * 9 + phase), q[2] + 0.35 * Math.sin(u * 11 + phase * 2)]; } };
  });
};
/** 大远景里追着流光咬的一串：跟在她后头翻过亚波伦头顶；她蹬着柱子一折返，迎面撞上，一颗接一颗碎在她刀上 */
const hounds = row(7, (i): Skull => {
  const r = mulberry32(520 + i), lag = 0.12 + 0.03 * i, off: V3 = [(r() - 0.5) * 0.8, (r() - 0.3) * 1.2, 0.4 + 0.7 * r()], from = b(11, 0.12) + 0.02 * i, turn = b(11, 1.14);
  const at = (t: number): V3 => { const p = foxAt(t - lag); return [p[0] + off[0] + 0.25 * Math.sin(t * 19 + i * 2), p[1] + off[1], p[2] + off[2] + 0.2 * Math.sin(t * 23 + i)]; };
  let met = turn;
  while (met < b(11, 1.6) && foxAt(met)[0] > at(met)[0] + 0.3) met += 1 / 240;
  return { from, to: met, cutAt: met, size: 0.72 + 0.2 * r(), seed: 520 + i, at };
});
export const skulls: readonly Skull[] = [...hounds, ...swarm(near(...chase.skullsA), b(10, 1.5), 9, 200, 3), ...swarm(near(...chase.skullsB), b(10, 2.5), 11, 300, 4), ...swarm(near(-10.6, -3.4, 1.3), b(10, 3.5), 9, 400, 5)];

/** 甩出去的左手刀：离手、绞过第三群骷髅、飞回来接住 */
export const thrown = {
  from: b(10, 3.24), to: b(10, 3.92),
  at: (t: number): V3 => { const p = foxSeen(t), k = clamp01((t - b(10, 3.24)) / (b(10, 3.92) - b(10, 3.24))), out = Math.sin(Math.PI * k ** 0.8); return [p[0] + 0.5 + 4.6 * out, p[1] + 0.45 - 1.1 * out * (2 * k - 1), p[2] + 1.05 + 0.3 * out]; },
  turn: (t: number) => (t - b(10, 3.24)) * 46,
} as const;

// ── 地上的痕迹、掀起来的花瓣 ──
export const marks: readonly GroundMark[] = [
  ...pillars.map((p, i): GroundMark => ({ sec: p.breakAt!, at: p.at, kind: 'slash', size: 6, dir: p.breakDir, hold: 2.4, seed: i })),
  ...misses.map(({ t, p, size }, i): GroundMark => ({ sec: t, at: p, kind: 'scorch', size: 2 * size, hold: 2, seed: 30 + i })),
  { sec: b(9, 1), at: foxAt(b(9, 1)), kind: 'sweep', size: 4 }, { sec: b(8, 1), at: near(0, 0), kind: 'sweep', size: 6 },
  { sec: finalSec, at: near(-3, -0.5), kind: 'slash', size: 14, dir: vNorm([-1, -0.2, 0]), hold: 1.6, seed: 9 },
];
export const gusts: readonly Gust[] = [
  { sec: b(8, 1), at: near(0, 0), radius: 13, power: 1, kind: 'ring' }, { sec: b(9, 1), at: foxAt(b(9, 1)), radius: 8, power: 1, kind: 'ring' }, { sec: b(9, 1.2), at: foxAt(b(9, 1)), radius: 5, power: 0.8, kind: 'lift' },
  ...row(8, (i): Gust => { const t = b(10, i * 0.5); return { sec: t, at: foxAt(t), radius: 4, power: 0.7, kind: 'wake', dir: [1, 0, 0] }; }),
  ...row(9, (i): Gust => { const t = b(11, i * 0.5), p = foxAt(t), q = foxAt(t + 0.03); return { sec: t, at: p, radius: 5, power: 0.8, kind: 'wake', dir: vNorm([q[0] - p[0], q[1] - p[1], 0]) }; }),
  { sec: finalSec, at: near(0, 0), radius: 14, power: 1, kind: 'ring' }, { sec: finalSec, at: near(0, 0), radius: 10, power: 1, kind: 'wake', dir: [-1, -0.2, 0] },
];

/** 刀上缠的电多强：觉醒时最猛，凑近了砍就收掉，黑电会横在两个人脸前；最后蓄那一下再窜起来。场景.tsx 照这个画 */
export const sparkAt = (t: number) => {
  if (t < b(9, 1.1) || t >= b(16)) return 0;
  if (t < b(12, 1.5)) return Math.max(0.35, 1 - Math.abs(t - b(9, 2.4)));
  return t < b(15, 0.1) ? 0 : 0.35 + 0.65 * smoothstep01(clamp01((t - b(15, 0.1)) / 0.3)) * (1 - smoothstep01(clamp01((t - b(15, 1.6)) / 0.5)));
};

/** 跟着她走的光：旋风的青绿、流光的青白、两把刀的紫蓝 */
export const lights = (t: number): FxLight[] => {
  // 最后那一下的火光从烟里头往外透，一直亮到「看穿」接过去
  const ember = t < finalSec ? 0 : 0.35 + 0.65 * Math.exp(-(t - finalSec) / 0.45);
  if (ember > 0) return [{ at: near(-5.5, 2.5, 4.6), color: '#ffb48a', intensity: 170 * ember, distance: 18 }, { at: near(-0.6, 0.4, 1.4), color: '#ff8646', intensity: 80 * ember, distance: 9 }, ...trailing(t)];
  return trailing(t);
};
const trailing = (t: number): FxLight[] => {
  if (t < b(9, 0.95) || t > b(15, 2.4)) return [];
  const p = foxSeen(t), out: FxLight[] = [];
  const wind = t < b(11) ? smoothstep01(clamp01((t - b(9, 0.95)) / 0.2)) : t < b(13) ? 0.7 : t > b(15, 0.2) ? 0.8 : 0;
  if (wind > 0) out.push({ at: [p[0], p[1], p[2] + 0.1], color: '#5cffd0', intensity: 2.6 * wind, distance: 9 });
  // 大远景里给她脸前补一盏，一身黑也认得出
  if (t > b(11) - 0.05 && t < b(11, 2.35)) out.push({ at: near(-0.8, 2, 2.6), color: '#ffb09a', intensity: 12, distance: 5 });
  return out;
};
