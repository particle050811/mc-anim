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
type Cut = { t: number; at: V3; lines?: readonly Line[]; arcs?: readonly Arc[]; star?: number; starDir?: V3; shock?: number; shake?: number; life?: number };
const post = (i: number, h: number): V3 => chest(pillars[i]!.at, h);
const herBody = (t: number, h = 1.15): V3 => chest(herAt(t), h);

/** 打烂六根柱子：颜色、方向、圆弧的倒法一根一个样 */
const pillarCuts: Cut[] = [
  { t: b(11, 0), at: post(0, 1.5), lines: [{ deg: -34, hue: hues.purple, reach: 26, width: 0.26 }], arcs: [{ hue: hues.red, r: 3.4, deg: 20, sweep: -235, tip: [0.5, -0.4], off: [-0.6, 0.6] }], star: 1.9 },
  { t: b(11, 1), at: post(1, 0.9), lines: [{ deg: 12, hue: hues.red, reach: 26, width: 0.24 }], arcs: [{ hue: hues.blue, tail: hues.purple, r: 3.8, deg: 200, sweep: 250, tip: [0.2, 1.1], off: [0, 0.3] }], star: 1.9 },
  { t: b(11, 2), at: post(2, 1.5), lines: [{ deg: 128, hue: hues.purple, reach: 24, width: 0.24 }, { deg: 38, hue: hues.white, reach: 7, width: 0.12, late: 0.03 }], arcs: [{ hue: hues.red, r: 2.6, deg: 150, sweep: 240, tip: [-0.5, 0.35] }], star: 1.5 },
  { t: b(11, 3), at: post(3, 1.4), lines: [{ deg: 84, hue: hues.blue, reach: 24, width: 0.2 }], arcs: [{ hue: hues.purple, tail: hues.red, r: 2.7, deg: -60, sweep: 245, tip: [0.75, 0.1] }], star: 1.5 },
  { t: b(12, 0), at: post(4, 1.5), lines: [{ deg: -14, hue: hues.white, reach: 26, width: 0.2 }], arcs: [{ hue: hues.jade, tail: hues.blue, r: 2.4, deg: 90, sweep: 300, tip: [0.15, 0.1] }], star: 1.7 },
  { t: b(12, 1), at: post(5, 1.9), lines: [{ deg: 90, hue: hues.purple, reach: 22, width: 0.26 }, { deg: 78, hue: hues.blue, reach: 9, width: 0.12, late: 0.03 }], arcs: [{ hue: hues.red, r: 3.2, deg: 100, sweep: -240, tip: [-0.3, 0.7] }], star: 1.9, starDir: [0, 0, 0.6] },
];
/** 从她身上穿过去的四下，斩线叠成一颗星 */
const passCuts: Cut[] = passes.map(({ t }, i): Cut => ({
  t, at: herBody(t), star: [0.75, 0.7, 0.85, 0.95][i]!, life: 0.62,
  lines: [{ deg: [8, 118, 62, 154][i]!, hue: [hues.purple, hues.blue, hues.red, hues.purple][i]!, reach: 12, width: 0.11 }],
  arcs: [{ hue: [hues.blue, hues.red, hues.purple, hues.blue][i]!, tail: [hues.purple, hues.gold, hues.blue, hues.red][i]!, r: [1.7, 1.5, 1.9, 2][i]!, deg: [170, 60, -30, 250][i]!, sweep: [-230, 240, 225, -250][i]!, tip: ([[0.2, 0.9], [0.8, 0.2], [-0.4, 0.8], [0.5, -0.5]] as const)[i]! }],
}));
/** 绞碎迎面来的东西 */
const chaseCuts: Cut[] = [
  { t: b(10, 1), at: near(...chase.first), lines: [{ deg: 6, hue: hues.purple, reach: 14, width: 0.14 }, { deg: -8, hue: hues.blue, reach: 14, width: 0.12, late: 0.02 }], arcs: [], star: 1.25 },
  { t: b(10, 1.5), at: near(...chase.skullsA), arcs: [{ hue: hues.blue, tail: hues.purple, r: 2.3, deg: 180, sweep: 330, tip: [0, 1.6] }], star: 0.8 },
  { t: b(10, 2), at: near(...chase.second), lines: [{ deg: 74, hue: hues.red, reach: 14, width: 0.15 }], arcs: [{ hue: hues.purple, tail: hues.red, r: 2.6, deg: -80, sweep: 200, tip: [0.5, 0.2] }], star: 1.35 },
  { t: b(10, 2.5), at: near(...chase.skullsB), arcs: [{ hue: hues.purple, tail: hues.blue, r: 2.2, deg: 30, sweep: -330, tip: [0.35, 0.2] }], star: 0.8 },
  { t: b(10, 3), at: near(...chase.giant), lines: [{ deg: 48, hue: hues.purple, reach: 16, width: 0.2 }, { deg: 132, hue: hues.blue, reach: 16, width: 0.2, late: 0.02 }], arcs: [], star: 2 },
];
const finale: Cut = {
  t: finalSec, at: herBody(finalSec), life: 0.7, star: 2.4,
  lines: [{ deg: 36, hue: hues.purple, reach: 18, width: 0.24 }, { deg: 144, hue: hues.blue, reach: 18, width: 0.24 }],
  arcs: [{ hue: hues.purple, tail: hues.red, r: 2.6, deg: 160, sweep: -235, tip: [0.3, 0.5] }, { hue: hues.blue, r: 3.1, deg: 20, sweep: 235, tip: [-0.3, 0.6], late: 0.03 }],
};
export const cuts: readonly Cut[] = [...chaseCuts, ...pillarCuts, ...passCuts, finale];

const cutRibbons = cuts.flatMap((c, i): ((t: number) => Ribbon[])[] => {
  const [f, r, u] = viewAt(c.t);
  return [
    ...(c.lines ?? []).map(({ deg, hue, reach, width, late = 0 }, j) => { const dir = onScreen(c.t, deg, 0.12); return (t: number) => cutLine({ sec: c.t + late, at: c.at, dir, reach, width, hue, life: c.life ?? 0.46, seed: 50 + i * 7 + j }, t); }),
    ...(c.arcs ?? []).map(({ hue, tail, r: radius, deg, sweep, tip, off = [0, 0], late = 0 }, j) => {
      const axis = vNorm(vMad(vMad(vScale(f, -1), r, tip[0]), u, tip[1])), a = rad(deg), from = vMad(vScale(r, Math.cos(a)), u, Math.sin(a)), center = vMad(vMad(c.at, r, off[0]), u, off[1]);
      return (t: number) => cutArc({ sec: c.t + 0.02 + late, center, from, axis: sweep < 0 ? vScale(axis, -1) : axis, sweepDeg: Math.abs(sweep), radius, hue, tail, linger: 0.34, seed: 500 + i * 7 + j }, t);
    }),
  ];
});

/** 人跑成一道流光：远景里宽，贴着跟的时候窄一点 */
const stream = (t: number): Ribbon[] => {
  if (t < b(9, 3.7) || (t > b(13, 0.4) && t < b(15, 0.76)) || t > b(15, 2.6)) return [];
  const width = t < b(11) - 0.05 ? 0.42 : t < b(11, 2.35) ? 1.05 : t < b(12, 0.3) ? 0.62 : t < b(12, 1.5) ? 0.8 : t < b(13, 0.4) ? 0.66 : 0.6;
  const alpha = t < b(11) - 0.05 ? 0.75 * clamp01((t - b(9, 3.7)) / 0.1) : t < b(12, 3.7) ? 1 : t < b(13, 0.4) ? 1 - clamp01((t - b(12, 3.7)) / 0.25) : 1 - clamp01((t - b(15, 1.6)) / 0.4);
  return alpha <= 0 ? [] : dashStream({ at: foxSeen, cuts: foxCuts, width, alpha, lag: t < b(11) - 0.05 ? 0.22 : 0.3, height: 1.05 }, t);
};
export const ribbons = (t: number): readonly Ribbon[] => [...cutRibbons.flatMap((f) => f(t)), ...stream(t)];

export const starbursts: readonly Starburst[] = cuts.flatMap((c, i) => (c.star ? [{ sec: c.t, at: c.at, dir: c.starDir, strength: c.star, seed: 60 + i }] : []));
export const shocks: readonly Shock[] = [
  ...pillarCuts.map((c): Shock => ({ at: c.at, sec: c.t, radius: 7, strength: 1.3, rim: 0.22, rimColor: [1, 0.86, 0.6] })),
  ...chaseCuts.map((c): Shock => ({ at: c.at, sec: c.t, radius: 3.4, strength: 0.9, rim: 0.12, rimColor: [1, 0.8, 0.5], maxScreen: 0.4 })),
  { at: near(0, 0, 1), sec: b(8, 1), radius: 14, strength: 1.4, rim: 0.3, rimColor: [1, 0.5, 0.3] },
  { at: chest(foxAt(b(9, 1)), 1.2), sec: b(9, 1), radius: 6, strength: 1.3, rim: 0.25, rimColor: [0.5, 1, 0.85], maxScreen: 0.7 },
  { at: chest(foxAt(b(9, 3)), 1.2), sec: b(9, 2), radius: 5, strength: 0.9, rim: 0.2, rimColor: [0.75, 0.5, 1], maxScreen: 0.6 },
];
export const impacts: readonly Impact[] = [
  { sec: b(8, 1), strength: 0.014, durationSec: 0.4 }, { sec: b(8, 3.5), strength: 0.012, durationSec: 0.3 },
  { sec: b(9, 1), strength: 0.016, durationSec: 0.4 }, { sec: b(9, 2), strength: 0.008, durationSec: 0.3 },
  ...chaseCuts.map((c): Impact => ({ sec: c.t, strength: 0.006 + 0.004 * (c.star ?? 0), durationSec: 0.25 })),
  ...passCuts.map((c): Impact => ({ sec: c.t, strength: 0.009, durationSec: 0.22 })),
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
  { from: b(10, 0) - 0.1, to: b(10, 1) + 0.9, at: meet(near(...chase.first), b(10, 1), [-24, 3, -5]), size: 1.7, seed: 1, cutAt: b(10, 1), cutDir: [0.95, -0.2, 0.1] },
  { from: b(10, 0.4), to: b(10, 2) + 0.9, at: meet(near(...chase.second), b(10, 2), [-26, 8, -7]), size: 2.1, seed: 2, cutAt: b(10, 2), cutDir: [0.6, -0.3, 0.8] },
  { from: b(10, 0.8), to: b(10, 3) + 1.1, at: meet(near(...chase.giant), b(10, 3), [-22, 4, -5]), size: 3.6, seed: 3, cutAt: b(10, 3), cutDir: [0.9, -0.4, 0] },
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
    const killed = i < cutCount, off: V3 = killed ? [0.4 + 0.9 * r(), (r() - 0.5) * 2, (r() - 0.3) * 1.5] : [(r() - 0.5) * 7, (r() < 0.5 ? -1 : 1) * (1.8 + 3.4 * r()), 0.2 + 3 * r()];
    const p: V3 = [center[0] + off[0], center[1] + off[1], Math.max(groundY + 0.5, center[2] + off[2])], v: V3 = [-(17 + 7 * r()), (r() - 0.5) * 5, (r() - 0.6) * 3], phase = r() * 6.28;
    return { from: hit - 1, to: killed ? hit + r() * 0.05 : hit + 0.6, size: 0.6 + 0.25 * r(), seed: seed + i, cutAt: killed ? hit + r() * 0.05 : undefined, at: (t) => { const u = t - hit, q = vMad(p, v, u); return [q[0], q[1] + 0.5 * Math.sin(u * 9 + phase), q[2] + 0.35 * Math.sin(u * 11 + phase * 2)]; } };
  });
};
export const skulls: readonly Skull[] = [...swarm(near(...chase.skullsA), b(10, 1.5), 9, 200, 3), ...swarm(near(...chase.skullsB), b(10, 2.5), 11, 300, 4), ...swarm(near(-15, -3, 1.2), b(10, 3.4), 9, 400, 4)];

// ── 地上的痕迹、掀起来的花瓣 ──
export const marks: readonly GroundMark[] = [
  ...pillarCuts.map((c, i): GroundMark => ({ sec: c.t, at: [c.at[0], c.at[1], groundY], kind: 'slash', size: 6, dir: vNorm([pillars[i]!.breakDir![0], pillars[i]!.breakDir![1], 0]), hold: 2.4, seed: i })),
  { sec: b(9, 1), at: foxAt(b(9, 1)), kind: 'sweep', size: 4 }, { sec: b(8, 1), at: near(0, 0), kind: 'sweep', size: 6 },
  { sec: finalSec, at: near(-3, -0.5), kind: 'slash', size: 14, dir: vNorm([-1, -0.2, 0]), hold: 1.6, seed: 9 },
];
export const gusts: readonly Gust[] = [
  { sec: b(8, 1), at: near(0, 0), radius: 13, power: 1, kind: 'ring' }, { sec: b(9, 1), at: foxAt(b(9, 1)), radius: 8, power: 1, kind: 'ring' }, { sec: b(9, 1.2), at: foxAt(b(9, 1)), radius: 5, power: 0.8, kind: 'lift' },
  ...row(8, (i): Gust => { const t = b(10, i * 0.5); return { sec: t, at: foxAt(t), radius: 4, power: 0.7, kind: 'wake', dir: [1, 0, 0] }; }),
  ...row(9, (i): Gust => { const t = b(11, i * 0.5), p = foxAt(t), q = foxAt(t + 0.03); return { sec: t, at: p, radius: 5, power: 0.8, kind: 'wake', dir: vNorm([q[0] - p[0], q[1] - p[1], 0]) }; }),
  { sec: finalSec, at: near(0, 0), radius: 14, power: 1, kind: 'ring' }, { sec: finalSec, at: near(0, 0), radius: 10, power: 1, kind: 'wake', dir: [-1, -0.2, 0] },
];

/** 跟着她走的光：旋风的青绿、流光的青白、两把刀的紫蓝 */
export const lights = (t: number): FxLight[] => {
  if (t < b(9, 0.95) || t > b(15, 2.4)) return [];
  const p = foxSeen(t), her = herAt(t), out: FxLight[] = [];
  const wind = t < b(11) ? smoothstep01(clamp01((t - b(9, 0.95)) / 0.2)) : t < b(13) ? 1.2 : t > b(15, 0.2) ? 1 : 0;
  if (wind > 0) out.push({ at: [p[0], p[1], p[2] + 0.5], color: '#5cffd0', intensity: 10 * wind, distance: 10 });
  if (t >= b(9, 2) && t < b(11)) { const [d] = [mix(p, her, 0.02)]; out.push({ at: [d[0] + 0.6, d[1] - 1.3, p[2] + 1], color: '#b060ff', intensity: 9, distance: 5 }, { at: [d[0] + 0.6, d[1] + 1.3, p[2] + 1], color: '#4ab8ff', intensity: 9, distance: 5 }); }
  return out;
};
