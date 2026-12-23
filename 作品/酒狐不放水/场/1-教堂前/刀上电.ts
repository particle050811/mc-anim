// 双刀上缠的电（纯函数）：刀身烧成一道白热的光，黑电一道接一道从刀镡往刀尖窜，窜出刀尖一截才断，路上往外岔枝；偶尔有一道跳到地上，在落点炸开。
// 照参考片 26.3 秒那几帧：电是墨一样的黑，粗细不匀，压得住背景；外面裹一大圈饱和的光，右手紫、左手蓝，跟刀自己的颜色走。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { vBasis, vLen, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { groundY } from '../../地点/教堂外/战场.ts';
import type { Ribbon } from '../../特效/流光项.ts';

/** 一道电从刀镡窜出去到断掉几秒；同时有几道，错开着出 */
const runSec = 0.17, lanes = 4;
/** 往地上跳：隔多久掷一次骰子、一道留几秒、离地多高以内才够得着 */
const leapEvery = 0.21, leapSec = 0.16, leapReach = 3.6;
const night: Rgb = [0.015, 0, 0.03], white: Rgb = [1, 1, 1];
const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const power = (c: Rgb, k: number, gain: number): Rgb => [gain * c[0] ** k, gain * c[1] ** k, gain * c[2] ** k];
/** 折线上从 a 到 b（0～1）的一截：两头按长短切，中间的折点照留 */
const piece = (path: readonly V3[], a: number, b: number): { points: V3[]; at: number[] } => {
  const n = path.length - 1, at = [a, ...row(n + 1, (k) => k / n).filter((s) => s > a + 0.02 && s < b - 0.02), b];
  return { points: at.map((s) => { const x = clamp01(s) * n, i = Math.min(n - 1, Math.floor(x)); return lerpV(path[i]!, path[i + 1]!, x - i); }), at };
};

/** 一把刀的号：两把刀的电不能一模一样 */
const ownOf = (color: Rgb) => Math.round(color[0] * 100 + color[1] * 37);
/** 这一刻跳到地上的那道：从刀上哪儿、落在哪、走到几成 */
const leapAt = (root: V3, tip: V3, t: number, own: number, strength: number, ground: number): { from: V3; to: V3; u: number; rand: () => number } | null => {
  const clock = t / leapEvery + (own % 7) / 7, turn = Math.floor(clock), u = ((clock - turn) * leapEvery) / leapSec, rand = mulberry32(turn * 389 + own * 23);
  if (u >= 1 || rand() > 0.55 * smoothstep(0.4, 0.9, strength)) return null;
  const from = lerpV(root, tip, lerp(0.55, 1, rand())), out = vNorm([tip[0] - root[0], tip[1] - root[1], 0], [1, 0, 0]), far = lerp(0.25, 1.1, rand()), aside = (rand() - 0.5) * 1.3;
  if (from[2] - ground > leapReach || from[2] - ground < 0.15) return null;
  return { from, to: [from[0] + out[0] * far - out[1] * aside, from[1] + out[1] * far + out[0] * aside, ground + 0.03], u, rand };
};

/** root、tip 刀根刀尖；color 是刀自己的颜色；strength 0～1，管几道、多粗；ground 地面高，不给是战场的基岩顶面 */
export const bladeSpark = (root: V3, tip: V3, t: number, color: Rgb, strength: number, ground = groundY): Ribbon[] => {
  if (strength <= 0) return [];
  const long = vLen(vSub(tip, root)), d = vNorm(vSub(tip, root)), [e1, e2] = vBasis(d), out: Ribbon[] = [], own = ownOf(color), aura = power(color, 2, 1), dusk = power(color, 5, 0.7), full = lerp(0.6, 1, strength);
  const off = (p: V3, angle: number, r: number) => vMad(vMad(p, e1, r * Math.cos(angle)), e2, r * Math.sin(angle)), along = (s: number) => vMad(root, d, long * s);
  // 一团光裹着刀，从刀镡往刀尖淌；里头刀身是一道白热的
  for (let i = 0; i < 3; i++) out.push({ path: row(8, (k): V3 => off(along(1.5 - (1.52 * k) / 7), i * 2.1 + t * 3, 0.09 * long * Math.sin(k + t * 9 + i * 2))), width: row(8, (k) => long * (0.03 + 0.19 * Math.sin((Math.PI * (k + 0.5)) / 8))), look: 'fire', core: lerpV(aura, white, 0.3), body: aura, edge: dusk, alpha: 0.55 * full, seed: own + i, flow: 9, lift: -0.4 });
  out.push({ path: [along(-0.02), along(0.5), along(1.05)], width: [0.045, 0.06, 0.02].map((w) => w * long), look: 'beam', core: white, body: color, edge: aura, alpha: full, seed: own, flow: 14, lift: 0.3 });
  /** 一道黑电的 from～to 这一截：起头粗、头上收成尖，中间忽粗忽细；从刀镡断开以后，断口也是尖的 */
  const bolt = (path: readonly V3[], from: number, to: number, width: number, alpha: number, seed: number, lift = 0) => {
    if (to - from < 0.06 || alpha <= 0.02) return;
    const { points, at } = piece(path, from, to), n = path.length - 1;
    out.push({ path: points, width: at.map((s) => width * (0.7 + 0.6 * mulberry32(seed * 31 + Math.floor(s * n))()) * (1 - 0.55 * s) * Math.min(1, 0.12 + (to - s) * 4, from > 0 ? 0.1 + (s - from) * 5 : 1)), look: 'bolt', core: night, body: aura, edge: dusk, alpha, seed, glow: 0.8, lift });
  };
  for (let lane = 0; lane < lanes; lane++) {
    if (lane >= Math.round(lanes * full)) break;
    const clock = t / runSec + lane / lanes + own * 0.13, turn = Math.floor(clock), u = clock - turn, rand = mulberry32(turn * 613 + lane * 97 + own * 7);
    // 头冲得快，过了刀尖还往外窜；身子后一半时间从刀镡那头断开，追着头走
    const head = easeOutCubic(u / 0.6), tail = 0.85 * smoothstep(0.5, 1, u), alpha = smoothstep(1, 0.8, u);
    const a0 = rand() * 6.3, twist = lerp(1, 3.6, rand()) * (rand() < 0.5 ? -1 : 1), over = lerp(1.1, 1.55, rand()), knots = 9;
    const path = row(knots + 1, (k): V3 => { const s = k / knots; return off(along(over * s), a0 + twist * s + (rand() - 0.5) * 1.5, long * (0.03 + (0.07 + 0.16 * rand()) * (k % 2 ? 1 : 0.55) * (0.5 + s))); });
    bolt(path, tail, head, 0.15 * long * full, alpha, own + lane * 11 + turn);
    // 岔枝：头经过哪儿就从哪儿往外劈，偏着往刀尖走，越远越细
    for (let b = 0; b < 3; b++) {
      const from = 1 + Math.floor(rand() * (knots - 2)), angle = rand() * 6.3, open = lerp(0.4, 1.1, rand()), size = long * lerp(0.35, 0.85, rand()) * full, jag = 0.3 * size, start = path[from]!, born = from / knots, grown = clamp01((head - born) * 3.4);
      const twig = row(6, (k): V3 => { const s = k / 5, p = off(vMad(start, d, size * s * Math.cos(open)), angle + (rand() - 0.5) * 0.6, size * s * Math.sin(open)); return k ? [p[0] + (rand() - 0.5) * jag, p[1] + (rand() - 0.5) * jag, p[2] + (rand() - 0.5) * jag] : p; });
      if (born >= tail - 0.1) bolt(twig, 0, grown, 0.1 * long * full, alpha, own + 100 + lane * 17 + b * 5 + turn);
    }
  }
  const leap = leapAt(root, tip, t, own, strength, ground);
  if (leap) {
    const { from, to, u, rand } = leap, drop = vLen(vSub(to, from)), dir = vNorm(vSub(to, from)), [s1, s2] = vBasis(dir), beat = Math.floor(u * 3), shake = mulberry32(beat * 71 + own + Math.floor(rand() * 1e4));
    // 三四帧换一个形状，落点不动
    const path = row(9, (k): V3 => { const s = k / 8, w = 0.2 * drop * Math.sin(Math.PI * s) ** 0.6; return vMad(vMad(lerpV(from, to, s), s1, (shake() - 0.5) * w), s2, (shake() - 0.5) * w); });
    const head = easeOutCubic(u / 0.25), alpha = smoothstep(1, 0.7, u), landed = smoothstep(0.2, 0.32, u);
    bolt(path, 0, head, 0.17 * long, alpha, own + beat * 7, 0.2);
    for (let b = 0; b < 2; b++) { const k = 2 + b * 3, a = shake() * 6.3, size = drop * lerp(0.2, 0.4, shake()); bolt(row(4, (i): V3 => { const s = i / 3, j = i ? 0.25 * size : 0; return [path[k]![0] + size * s * Math.cos(a) + (shake() - 0.5) * j, path[k]![1] + size * s * Math.sin(a) + (shake() - 0.5) * j, path[k]![2] - size * s * 0.6 + (shake() - 0.5) * j]; }), 0, clamp01((head - k / 8) * 3), 0.09 * long, alpha, own + 40 + b); }
    if (landed > 0) {
      // 落点：贴地一团白光，几道电贴着地爬开，溅起几点火星
      for (const turn of [0, 1.57]) out.push({ path: [-1, -0.4, 0.4, 1].map((k): V3 => [to[0] + 0.42 * k * landed * Math.cos(turn), to[1] + 0.42 * k * landed * Math.sin(turn), to[2] + 0.05]), width: [0.02, 0.11, 0.11, 0.02], look: 'beam', core: white, body: color, edge: aura, alpha, seed: own + 3, lift: 0.2 });
      for (let i = 0; i < 6; i++) {
        const a = ((i + shake()) / 6) * 6.283, size = lerp(0.35, 1, shake()), jag = 0.3 * size;
        bolt(row(5, (k): V3 => { const s = k / 4, j = k ? jag : 0; return [to[0] + size * s * Math.cos(a) + (shake() - 0.5) * j, to[1] + size * s * Math.sin(a) + (shake() - 0.5) * j, to[2] + 0.02 + 0.05 * shake()]; }), 0, landed, 0.07 * long, alpha, own + 60 + i);
      }
      for (let i = 0; i < 7; i++) {
        const fixed = mulberry32(own * 7 + i + Math.floor(t / leapEvery + (own % 7) / 7) * 53), a = fixed() * 6.283, out2 = lerp(1.5, 4.5, fixed()), rise = lerp(2.5, 6, fixed()), age = (u - 0.22) * leapSec;
        const at = (x: number): V3 => [to[0] + out2 * x * Math.cos(a), to[1] + out2 * x * Math.sin(a), Math.max(ground, to[2] + rise * x - 9 * x * x)];
        if (age > 0.01) out.push({ path: [at(Math.max(0, age - 0.05)), at(age)], width: 0.018, look: 'comet', core: white, body: color, edge: aura, alpha, seed: own + i, glow: 0.4 });
      }
    }
  }
  return out;
};

/** 电照出来的光：刀身一盏，跳到地上的落点一盏 */
export const sparkLights = (root: V3, tip: V3, t: number, color: Rgb, strength: number, ground = groundY): FxLight[] => {
  if (strength <= 0) return [];
  const own = ownOf(color), css = `rgb(${color.map((c) => Math.round(255 * clamp01(c ** 1.5))).join(',')})`, flicker = 0.75 + 0.5 * mulberry32(Math.floor(t * 24) * 17 + own)(), leap = leapAt(root, tip, t, own, strength, ground);
  return [
    { at: lerpV(root, tip, 0.6), color: css, intensity: 5 * strength * flicker, distance: 5 },
    ...(leap ? [{ at: [leap.to[0], leap.to[1], leap.to[2] + 0.35] as V3, color: css, intensity: 12 * smoothstep(0.15, 0.3, leap.u) * smoothstep(1, 0.6, leap.u), distance: 5 }] : []),
  ];
};
