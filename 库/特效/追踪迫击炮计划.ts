// 追踪迫击炮飞行时的样子（纯模块）：照 追踪弹道.ts 算好的路径，给每一发身后的烟带（软烟方片）、绿色辉光和尾焰、往后甩的发光火星、出膛的闪光，
//   被刀劈开时的那一道光和火星、两半各自冒的火星和烟、熄掉时的一口烟；还有照亮周围的动态光（FxLight）。苦力怕头本身（原样）在 追踪迫击炮.tsx 画。
// 原版铁魔法的迫击炮每刻在弹心放 1 个 smoke（苦力怕迫击炮.tsx）；这里是剧情加强版（快、会拐弯），烟按飞过的时间每 1/200 秒一团，越老越大越淡、往上飘。
// 每颗粒子都是「出生槽 + 种子」的纯函数，出生位置取路径上出生那一刻的点：相邻帧连续，任意一帧单独算一样。
// 坐标：场景坐标（Z 朝上，格）；时间：秒。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '../../engine/core/数学.ts';
import { hash2 } from '../../engine/core/噪声.ts';
import type { FxLight } from './动态光.tsx';
import { hexRgb, type GlowItem, type Rgb } from './命中火花状态.ts';
import { halfStateAt, homingStateAt, homingVec as v, type CutShell, type HomingPath } from './追踪弹道.ts';
import { insetSegment } from './风矢计划.ts';

const rnd = (seed: number, slot: number, ch: number) => hash2(seed * 7919 + ch, slot, ch);
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const unitRand = (seed: number, slot: number, ch: number): V3 => {
  const z = rnd(seed, slot, ch) * 2 - 1;
  const a = rnd(seed, slot, ch + 1) * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

const GREEN_CORE = hexRgb('#d9ff9a');
const GREEN = hexRgb('#46ff3c');
const GREEN_DEEP = hexRgb('#1fd43a');
const EMBER_HOT = hexRgb('#eeff8c');
const EMBER_COOL = hexRgb('#ff9538');
const SMOKE_FRESH = hexRgb('#6f7d69');
const SMOKE_OLD = hexRgb('#9aa096');
const CUT_FLASH = hexRgb('#f4ffe8');

export type SoftPuff = { p: V3; half: number; alpha: number; color: Rgb };

/** 这一发在 sec 还飞着吗（被劈开以后整颗不再画） */
const flyingUntil = (path: HomingPath, cut?: CutShell) => Math.min(path.end.sec, cut ? cut.sec : Infinity);
/** 弹头在 sec 的状态（劈开、炸了以后 undefined） */
export const shellStateAt = (path: HomingPath, sec: number, cut?: CutShell) => (sec < flyingUntil(path, cut) ? homingStateAt(path, sec) : undefined);

// ---------- 烟带 ----------
const SMOKE_RATE = 200;
const smokeLife = (seed: number, k: number) => lerp(0.9, 1.5, rnd(seed, k, 3));
/** 一条路径（或半个弹）上按出生槽放的烟：birthPos(t) 给出生那一刻的位置和速度 */
const smokeAlong = (seed: number, t0: number, t1: number, sec: number, rate: number, birthState: (t: number) => { p: V3; v: V3 } | undefined, scale = 1): SoftPuff[] => {
  const out: SoftPuff[] = [];
  const end = Math.min(t1, sec);
  const k0 = Math.max(0, Math.floor((sec - 1.5 - t0) * rate) - 1);
  const k1 = Math.ceil((end - t0) * rate);
  for (let k = k0; k <= k1; k++) {
    const born = t0 + (k + rnd(seed, k, 1)) / rate;
    if (born >= end) continue;
    const life = smokeLife(seed, k);
    const age = sec - born;
    if (age < 0 || age >= life) continue;
    const st = birthState(born);
    if (!st) continue;
    const x = age / life;
    const back = v.scale(v.norm(st.v), -0.3);
    const jitter = v.scale(unitRand(seed, k, 4), 0.08);
    const drift = v.add([0, 0, 0.5 * age], v.scale(unitRand(seed, k, 6), 0.35 * Math.sqrt(age)));
    out.push({ p: v.add(v.add(v.add(st.p, back), jitter), drift), half: scale * lerp(0.14, 0.7, Math.sqrt(x)), alpha: 0.6 * smoothstep(0, 0.05, x) * (1 - x) ** 1.6, color: mixRgb(SMOKE_FRESH, SMOKE_OLD, Math.sqrt(x)) });
  }
  return out;
};

// ---------- 火星 ----------
const EMBER_RATE = 450;
type Ember = { born: number; at: V3; vel: V3; life: number; w: number };
const emberPos = (e: Ember, tau: number): V3 => {
  const drag = 0.3;
  const k = drag * (1 - Math.exp(-tau / drag));
  return [e.at[0] + e.vel[0] * k, e.at[1] + e.vel[1] * k, e.at[2] + e.vel[2] * k - 0.5 * 6 * tau * tau];
};
const embersAlong = (seed: number, t0: number, t1: number, sec: number, rate: number, birthState: (t: number) => { p: V3; v: V3 } | undefined, spread = 1): GlowItem[] => {
  const out: GlowItem[] = [];
  const end = Math.min(t1, sec);
  const k0 = Math.max(0, Math.floor((sec - 0.62 - t0) * rate) - 1);
  const k1 = Math.ceil((end - t0) * rate);
  for (let k = k0; k <= k1; k++) {
    const born = t0 + (k + rnd(seed, 50000 + k, 1)) / rate;
    if (born >= end) continue;
    const life = lerp(0.25, 0.6, rnd(seed, 50000 + k, 2));
    const tau = sec - born;
    if (tau < 0 || tau >= life) continue;
    const st = birthState(born);
    if (!st) continue;
    const fwd = v.norm(st.v);
    const at = v.add(v.add(st.p, v.scale(fwd, -0.25)), v.scale(unitRand(seed, 50000 + k, 3), 0.1));
    const vel = v.add(v.add(v.scale(st.v, 0.15), v.scale(unitRand(seed, 50000 + k, 5), lerp(2, 6, rnd(seed, 50000 + k, 7)) * spread)), v.scale(fwd, -lerp(3, 8, rnd(seed, 50000 + k, 8))));
    const e: Ember = { born, at, vel, life, w: lerp(0.028, 0.05, rnd(seed, 50000 + k, 9)) };
    const x = tau / life;
    out.push({ a: emberPos(e, Math.max(0, tau - 0.015)), b: emberPos(e, tau), w: e.w * (1 - 0.5 * x), color: mixRgb(EMBER_HOT, EMBER_COOL, x), alpha: (1 - x) ** 1.4, hot: 0.6 * (1 - x) });
  }
  return out;
};

const flicker = (seed: number, sec: number) => 0.86 + 0.08 * Math.sin(2 * Math.PI * 13 * sec + seed) + 0.06 * Math.sin(2 * Math.PI * 7.3 * sec + 2 * seed);

/** 一发在飞时的光：头后面一团绿光（头挡住中间，光晕从轮廓外透出来）、尾焰（沿刚飞过的路往后拖）、出膛那一下 */
const shellGlows = (path: HomingPath, sec: number, cut?: CutShell): GlowItem[] => {
  const out: GlowItem[] = [];
  const st = shellStateAt(path, sec, cut);
  const fl = flicker(path.seed, sec);
  if (st) {
    const fwd = v.norm(st.v);
    const behind = v.add(st.p, v.scale(fwd, -0.22));
    out.push({ a: behind, w: 0.36, color: GREEN_CORE, alpha: 0.9 * fl, hot: 0.6 });
    out.push({ a: st.p, w: 1.2, color: GREEN, alpha: 0.38 * fl, hot: 0 });
    out.push({ a: st.p, w: 3.2, color: GREEN_DEEP, alpha: 0.12 * fl, hot: 0 });
    // 尾焰：取刚飞过的 0.15 秒，分 10 段越往后越细越淡
    let prev = behind;
    for (let i = 1; i <= 10; i++) {
      const back = homingStateAt(path, Math.max(path.launchSec, sec - 0.015 * i));
      if (!back) break;
      const k = 1 - i / 11;
      const [a1, b1] = insetSegment(prev, back.p, 0.05 + 0.09 * k);
      const [a2, b2] = insetSegment(prev, back.p, 0.22 + 0.2 * k);
      out.push({ a: a1, b: b1, w: 0.05 + 0.09 * k, color: mixRgb(GREEN, GREEN_CORE, k), alpha: 0.75 * k * fl, hot: 0.5 * k });
      out.push({ a: a2, b: b2, w: 0.22 + 0.2 * k, color: GREEN_DEEP, alpha: 0.18 * k * fl, hot: 0 });
      prev = back.p;
    }
  }
  // 出膛：杖头一下绿光
  const tau = sec - path.launchSec;
  if (tau >= 0 && tau < 0.12) {
    const at = path.samples[0]!.p;
    out.push({ a: at, w: 0.5 * (1 - 0.5 * tau / 0.12), color: GREEN_CORE, alpha: (1 - tau / 0.12) ** 1.5, hot: 0.8, bias: 0.3 });
    out.push({ a: at, w: 1.4, color: GREEN, alpha: 0.35 * (1 - tau / 0.12) ** 2, hot: 0, bias: 0.3 });
  }
  return out;
};

/** 劈开：沿劈开面一道白绿光（0.08 秒）、一圈火星；两半各自的绿光（熄的那半 0.25 秒褪完） */
const cutGlows = (cut: CutShell, seed: number, sec: number): GlowItem[] => {
  const out: GlowItem[] = [];
  const tau = sec - cut.sec;
  if (tau < 0) return out;
  if (tau < 0.08) {
    const along = v.norm(v.cross(cut.normal, v.norm(cut.vel)));
    out.push({ a: v.add(cut.at, v.scale(along, -0.7)), b: v.add(cut.at, v.scale(along, 0.7)), w: 0.05 * (1 - tau / 0.08), color: CUT_FLASH, alpha: (1 - tau / 0.08) ** 1.2, hot: 0.9, bias: 0.4 });
    out.push({ a: cut.at, w: 0.9, color: GREEN, alpha: 0.4 * (1 - tau / 0.08), hot: 0, bias: 0.4 });
  }
  // 一圈火星：贴着劈开面往外甩
  for (let i = 0; i < 22; i++) {
    const life = lerp(0.15, 0.35, rnd(seed, 60000 + i, 1));
    if (tau >= life) continue;
    const dirIn = v.norm(v.sub(unitRand(seed, 60000 + i, 2), v.scale(cut.normal, v.dot(unitRand(seed, 60000 + i, 2), cut.normal) * 0.8)));
    const speed = lerp(6, 16, rnd(seed, 60000 + i, 4));
    const e: Ember = { born: cut.sec, at: cut.at, vel: v.add(v.scale(dirIn, speed), v.scale(cut.vel, 0.3)), life, w: 0.025 };
    const x = tau / life;
    out.push({ a: emberPos(e, Math.max(0, tau - 0.012)), b: emberPos(e, tau), w: e.w * (1 - 0.5 * x), color: mixRgb(CUT_FLASH, EMBER_HOT, x), alpha: (1 - x) ** 1.3, hot: 0.7 * (1 - x) });
  }
  cut.halves.forEach((half, i) => {
    const st = halfStateAt(cut, half, sec);
    if (!st) return;
    const glow = half.fate.kind === 'fizzle' ? 1 - clamp01((sec - half.fateSec) / 0.25) : 1;
    if (glow <= 0) return;
    const fl = flicker(seed + i, sec);
    out.push({ a: st.p, w: 0.22, color: GREEN_CORE, alpha: 0.7 * glow * fl, hot: 0.5 });
    out.push({ a: st.p, w: 0.7, color: GREEN, alpha: 0.25 * glow * fl, hot: 0 });
    const halfState = (t: number) => {
      const s = halfStateAt(cut, half, t);
      return s && !s.landed ? { p: s.p, v: s.v } : undefined;
    };
    out.push(...embersAlong(seed * 13 + i, cut.sec, half.fateSec, sec, 160, halfState, 1.4));
  });
  return out;
};

/** 这一刻所有迫击炮的光片（paths 和 cuts 按下标对：cuts[i] 是第 i 发被劈开的样子，没劈就 undefined） */
export const mortarGlows = (paths: readonly HomingPath[], sec: number, cuts: readonly (CutShell | undefined)[] = []): GlowItem[] =>
  paths.flatMap((path, i) => {
    const cut = cuts[i];
    const until = flyingUntil(path, cut);
    const out = [...shellGlows(path, sec, cut), ...embersAlong(path.seed, path.launchSec, until, sec, EMBER_RATE, (t) => homingStateAt(path, t))];
    if (cut) out.push(...cutGlows(cut, path.seed, sec));
    return out;
  });

/** 这一刻所有迫击炮的烟 */
export const mortarSmoke = (paths: readonly HomingPath[], sec: number, cuts: readonly (CutShell | undefined)[] = []): SoftPuff[] =>
  paths.flatMap((path, i) => {
    const cut = cuts[i];
    const out = smokeAlong(path.seed, path.launchSec, flyingUntil(path, cut), sec, SMOKE_RATE, (t) => homingStateAt(path, t));
    if (cut)
      cut.halves.forEach((half, j) => {
        const halfState = (t: number) => {
          const s = halfStateAt(cut, half, t);
          return s && !s.landed ? { p: s.p, v: v.len(s.v) > 1e-6 ? s.v : [0, 0, 1] as V3 } : undefined;
        };
        // 熄的那半：熄了以后再冒 0.4 秒稀一点的烟
        const stop = half.fate.kind === 'fizzle' ? half.fateSec + 0.4 : half.fateSec;
        out.push(...smokeAlong(path.seed * 7 + j, cut.sec, stop, sec, 90, halfState, 0.7));
      });
    return out;
  });

/** 动态光：每发一盏绿光（闪烁）、劈开那一下、两半各一盏小的 */
export const mortarLights = (paths: readonly HomingPath[], sec: number, cuts: readonly (CutShell | undefined)[] = []): FxLight[] =>
  paths.flatMap((path, i) => {
    const out: FxLight[] = [];
    const cut = cuts[i];
    const st = shellStateAt(path, sec, cut);
    if (st) out.push({ at: st.p, color: '#7dff5a', intensity: 10 * flicker(path.seed, sec), distance: 9 });
    if (cut) {
      const tau = sec - cut.sec;
      if (tau >= 0 && tau < 0.1) out.push({ at: cut.at, color: '#eaffd8', intensity: 30 * (1 - tau / 0.1) ** 2, distance: 8 });
      cut.halves.forEach((half) => {
        const s = halfStateAt(cut, half, sec);
        const glow = half.fate.kind === 'fizzle' ? 1 - clamp01((sec - half.fateSec) / 0.25) : 1;
        if (s && glow > 0) out.push({ at: s.p, color: '#7dff5a', intensity: 5 * glow, distance: 5 });
      });
    }
    return out;
  });
