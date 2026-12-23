// 聚合那一段的光（光片一次画完）：部件的拖尾、每扣一件的那一闪、最后往刀里收的光和闪开以后炸出去的星屑。位置照 聚合动作.ts，颜色是线性亮度。
import * as THREE from 'three';
import { easeOutCubic, easeOutQuad, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hexChannels, legibleOnDark } from '@库/界面/匠魂工具台.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { along, axis, dockAt, lean, middlePx, partAt, sheathAxis, tau, type V3 } from './聚合动作.ts';
import { collapseAt, detachAt, flashAt, latchAt } from './时刻.ts';
import { parts } from './部件表.ts';

const wheel = new THREE.Color();
export const hue = (h: number, gain = 1): Rgb => { wheel.setHSL(((h % 1) + 1) % 1, 0.95, 0.56); return [wheel.r * gain, wheel.g * gain, wheel.b * gain]; };
const linear = (c: readonly number[], gain: number): Rgb => [(c[0]! / 255) ** 2.2 * gain, (c[1]! / 255) ** 2.2 * gain, (c[2]! / 255) ** 2.2 * gain];
const inks = parts.map((p) => linear(hexChannels(legibleOnDark(p.ink)), 1.25));
/** 每件自己的颜色；无尽那几件是流动的彩虹色 */
export const inkAt = (i: number, t: number): Rgb => (parts[i]!.ingot !== undefined ? hue(t * 0.7 + i * 0.13, 1.25) : inks[i]!);

/** 身后拖的那条光：里面一根细亮线，外面一层自己颜色的雾 */
export const trails = (t: number): GlowItem[] => {
  const out: GlowItem[] = [], power = smoothstep(detachAt + 0.08, detachAt + 0.5, t);
  if (t >= flashAt) return out;
  parts.forEach((_, i) => {
    const latch = latchAt[i]!, after = t - latch;
    if (after > 0.2) return;
    const now = Math.min(t, latch), head = partAt(i, now), fade = after > 0 ? 1 - after / 0.2 : 1, near = Math.min(1, head.size / 0.86);
    let last = head.at;
    for (let k = 1; k <= 34; k++) {
      const s = Math.max(detachAt, now - k * 0.013), next = partAt(i, s).at, u = 1 - k / 35, color = inkAt(i, s);
      out.push({ a: next, b: last, color, w: (0.02 + 0.11 * u) * near, alpha: 0.11 * u * power * fade }, { a: next, b: last, color, w: (0.005 + 0.021 * u) * near, alpha: 0.8 * u * power * fade, hot: 0.2 });
      last = next;
    }
  });
  return out;
};

/** 正对镜头的一圈细亮线 */
const circle = (out: GlowItem[], c: V3, r: number, w: number, color: Rgb, alpha: number) => {
  for (let k = 0; k < 44; k++) {
    const p = (k / 44) * tau, q = ((k + 1) / 44) * tau;
    out.push({ a: [c[0] + Math.cos(p) * r, c[1] + Math.sin(p) * r, c[2]], b: [c[0] + Math.cos(q) * r, c[1] + Math.sin(q) * r, c[2]], w, color, alpha, hot: 0.35 });
  }
};
/** 扣上一件：那一截自己的颜色一闪、一圈亮线、顺着刀身往两头窜一下、迸开火星。刀那九件比鞘那九件重 */
export const latches = (t: number): GlowItem[] => {
  const out: GlowItem[] = [];
  if (t >= flashAt) return out;
  parts.forEach((_, i) => {
    const at0 = latchAt[i]!, age = t - at0;
    if (age < 0 || age > 0.42) return;
    const spot = dockAt(i), at: V3 = [spot[0], spot[1], spot[2] + 0.1], dir = i < 9 ? axis : sheathAxis, color = inkAt(i, at0), big = i < 9 ? 1 : 0.5;
    out.push({ a: at, w: 0.62 * big, color, alpha: 0.75 * big * Math.exp(-age * 13) }, { a: at, w: 0.13 * big, color: [1.3, 1.5, 1.7], alpha: 1.6 * big * Math.exp(-age * 26), hot: 0.7 });
    if (age < 0.32) circle(out, at, lerp(0.1, 1.3 * big, easeOutCubic(age / 0.32)), 0.03 * big * (1 - age / 0.32) + 0.005, color, 1.6 * (1 - age / 0.32));
    const reach = 1.25 * big * easeOutQuad(age / 0.14);
    if (age < 0.18) out.push({ a: [at[0] - dir.x * reach, at[1] - dir.y * reach, at[2]], b: [at[0] + dir.x * reach, at[1] + dir.y * reach, at[2]], w: 0.045 * big, color: [color[0] * 0.5 + 0.5, color[1] * 0.5 + 0.7, color[2] * 0.5 + 0.9], alpha: 1.3 * (1 - age / 0.18), hot: 0.5 });
    const rand = mulberry32(700 + i);
    for (let k = 0; k < (i < 9 ? 30 : 12); k++) {
      const a = rand() * tau, z = rand() * 2 - 1, q = Math.sqrt(1 - z * z), to: V3 = [Math.cos(a) * q, Math.sin(a) * q, z], v = (2 + 7 * rand() ** 2) * (0.5 + 0.5 * big), life = 0.16 + 0.26 * rand();
      if (age > life) continue;
      const go = (s: number): V3 => { const r = (v * (1 - Math.exp(-6 * s))) / 6; return [at[0] + to[0] * r, at[1] + to[1] * r, at[2] + to[2] * r]; };
      out.push({ a: go(Math.max(0, age - 0.022)), b: go(age), w: 0.007 + 0.016 * rand(), color: k % 4 ? color : [1.3, 1.6, 2], alpha: 1.8 * (1 - age / life), hot: 0.4 });
    }
  });
  return out;
};

const motes = (() => {
  const rand = mulberry32(3090);
  return Array.from({ length: 1500 }, () => {
    const a = rand() * tau, z = rand() * 2 - 1, q = Math.sqrt(1 - z * z);
    return { to: [Math.cos(a) * q, Math.sin(a) * q, z * 0.8] as V3, speed: 1.4 + 13 * rand() ** 2.2, size: 0.004 + 0.017 * rand() ** 3, life: 0.5 + 1.4 * rand(), hue: rand(), phase: rand(), white: rand() < 0.3 };
  });
})();
/** 收拢时往刀里灌的光；最后一件扣上那一刻炸出去的彩色星屑和几道长光 */
export const burst = (t: number): GlowItem[] => {
  const out: GlowItem[] = [], age = t - flashAt;
  if (age < 0) {
    const pull = smoothstep(collapseAt + 0.12, flashAt - 0.03, t);
    if (pull <= 0) return out;
    for (const m of motes) {
      const r = 0.16 + (1 - pull) * (0.9 + m.speed * 0.5), base = along(axis, middlePx + (m.phase * 2 - 1) * 13), a = m.hue * tau + 5 * pull, c = Math.cos(a) * r, q = Math.sin(a) * r;
      const at: V3 = [base[0] + c * Math.cos(lean), base[1] - c * Math.sin(lean), q], tail: V3 = [base[0] + (at[0] - base[0]) * 1.2, base[1] + (at[1] - base[1]) * 1.2, q * 1.2];
      out.push({ a: tail, b: at, w: m.size * 0.6, color: m.white ? [0.7, 1, 1.5] : hue(m.hue * 0.35 + 0.48, 1), alpha: 0.8 * pull * (1 - pull * 0.55) });
    }
    return out;
  }
  const low = along(axis, -2.4, -0.3), high = along(axis, 24, -0.3);
  out.push({ a: low, b: high, w: 1.5, color: [0.24, 0.6, 1.5], alpha: 0.8 * Math.exp(-age * 40) }, { a: low, b: high, w: 0.42, color: [0.7, 1.3, 2.1], alpha: 1.1 * Math.exp(-age * 48), hot: 0.4 });
  // 一道横光，两道顺着刀和鞘
  for (const [to, length, w, fall] of [[[1, 0.06, 0], 6.4, 0.024, 15], [[axis.x, axis.y, 0], 3.7, 0.04, 45], [[sheathAxis.x, sheathAxis.y, 0], 2.6, 0.018, 40]] as const)
    out.push({ a: [-to[0] * length, -to[1] * length, 0.36], b: [to[0] * length, to[1] * length, 0.36], w, color: [1, 1.7, 2.4], alpha: 1.8 * Math.exp(-age * fall), hot: 0.7 });
  for (const m of motes) {
    if (age > m.life) continue;
    // 从整条刀身上炸开，不从一个点
    const from = along(axis, middlePx + (m.phase * 2 - 1) * 13), go = (s: number): V3 => { const r = 0.2 + m.speed * (0.2 * (1 - Math.exp(-7 * s)) + 0.12 * s); return [from[0] + m.to[0] * r, from[1] + m.to[1] * r + 0.05 * s, m.to[2] * r]; };
    const u = age / m.life, shine = 0.45 + 0.55 * Math.sin((age * 2.6 + m.phase) * tau) ** 2, fresh = Math.exp(-age * 15);
    out.push({ a: go(Math.max(0, age - 0.02 - 0.02 * fresh)), b: go(age), w: m.size, color: m.white ? [1.2, 1.5, 1.8] : hue(Math.atan2(m.to[1], m.to[0]) / tau + 0.1 * m.hue, 1.7), alpha: (1 - u) ** 1.4 * shine * (1.5 + 0.7 * fresh) * smoothstep(0.24, 0.9, 0.2 + m.speed * (0.2 * (1 - Math.exp(-7 * age)) + 0.12 * age)), hot: 0.2 });
  }
  return out;
};
