// 瞬步的光（纯函数）：走之前身上一缕缕往上窜的冷蓝光、人和剑之间那一道线、落点先亮的一圈、到了往外推的一小圈风、两头撒的青白星点（老版拔刀剑的瞬步就是这样）。残影要画人，在 场/1-教堂前/幻影剑.tsx。
// 几帧照 尺子-动作和镜头 第九节：身上起光 10 帧，落点比人早 5 帧，线留 7 帧，残影 12 帧。位置都是场景坐标，feet 是脚底。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import { rngFor, sparkGlows, type SparkBirth, vAdd, vAddScaled, vCross, vDist, vNorm, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { Flash, type Lights, noLights } from './幻影剑光.ts';
import { Band } from './逐帧件.ts';
import { blue, hues, white } from './颜色.ts';

/** 起光、落点先亮、残影、线、风各留几秒 */
export const blinkSpan = { aura: 10 / 60, early: 5 / 60, ghost: 12 / 60, streak: 7 / 60, wind: 17 / 60 } as const;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
/** 贴着地（或者脚下那一层）的一圈 */
const ring = (feet: V3, r: number, h = 0.1): V3[] => Array.from({ length: 41 }, (_, i): V3 => { const a = (i / 40) * Math.PI * 2; return [feet[0] + Math.cos(a) * r, feet[1] + Math.sin(a) * r, feet[2] + h]; });
/** 往上飘的十来颗星点 */
const motes = (feet: V3, age: number, seed: number) => {
  const r = rngFor(seed, 5), births: SparkBirth[] = Array.from({ length: 16 }, () => { const a = r() * Math.PI * 2, w = 0.25 + 0.5 * r(); return { sec: 0, p: [feet[0] + Math.cos(a) * w, feet[1] + Math.sin(a) * w, feet[2] + 0.2 + 1.5 * r()], v: [Math.cos(a) * 2.6 * r(), Math.sin(a) * 2.6 * r(), 0.8 + 2.4 * r()] }; });
  return sparkGlows(births, age, { life: 0.5, drag: 4, gravity: -1.5, width: 0.024, streakSec: 0.045, color: [0.7, 0.95, 1], seed });
};

/** 走之前：before 是离走还有几秒 */
export const blinkAura = (feet: V3, before: number, seed: number): Lights => {
  const k = 1 - before / blinkSpan.aura, out = noLights();
  if (k <= 0 || k > 1) return out;
  const r = rngFor(seed, 2);
  // 贴着身子两侧往上窜，一缕赶一缕；脸前面不放
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2, w = 0.34 + 0.2 * r(), start = 0.55 * r(), u = clamp01((k - start) / (1 - start)), low = 0.05 + 1.5 * u * (0.5 + 0.5 * r()), long = 0.25 + 0.55 * u;
    if (u > 0) out.glows.push(new Glow([feet[0] + Math.cos(a) * w, feet[1] + Math.sin(a) * w, feet[2] + low], [feet[0] + Math.cos(a) * w * 0.8, feet[1] + Math.sin(a) * w * 0.8, feet[2] + low + long], 0.03, i % 3 ? blue : white, 0.8 * u * (1 - 0.4 * u), 0.5));
  }
  out.ribbons.push(new Band(ring(feet, lerp(1.1, 0.45, k)), 0.07, 'wind', hues.blue, 0.8 * k, seed, 0.6));
  return out;
};
/** 人没了那一刻往后：线从人这头收到剑那头，两头撒星点。a、b 是走之前、到了以后的脚底，age、left 是离开了几秒、还有几秒到（到了以后是负的） */
export const blinkLeap = (a: V3, b: V3, age: number, left: number, seed: number): Lights => {
  const out = noLights();
  if (age < 0) return out;
  const total = age + left, head = total <= 0 ? 1 : clamp01(age / total), tail = clamp01(-left / blinkSpan.streak), from = up(a, 1.05), to = up(b, 1.05), far = vDist(from, to);
  if (tail < 1 && head > 0) {
    const d = vNorm(vSub(to, from)), side = vNorm(vCross(d, [0, 0, 1])), rise = vCross(side, d), r = rngFor(seed, 3), wide = 0.09 + 0.004 * far, keep = 1 - tail;
    const line = (off: V3, p: number, q: number): V3[] => [0, 0.5, 1].map((x) => vAdd(lerpV(from, to, lerp(p, q, x)), off));
    if (head - tail > 0.02) out.ribbons.push(new Band(line([0, 0, 0], tail, head), wide * keep, 'beam', hues.white, 0.95, seed, 0.9));
    for (let i = 0; i < 5; i++) {
      const w = 0.16 + 0.42 * r(), ang = r() * Math.PI * 2, p = Math.max(tail, 0.35 * r()), q = Math.min(head, p + 0.3 + 0.35 * r());
      if (q - p > 0.03) out.ribbons.push(new Band(line(vAddScaled(vAddScaled([0, 0, 0], side, Math.cos(ang) * w), rise, Math.sin(ang) * w), p, q), wide * (0.2 + 0.25 * r()) * keep, 'beam', hues.blue, 0.85 * keep, seed + 1 + i, 0.5));
    }
  }
  if (age < 0.12) out.flares.push(new Flash('Star', from, 0.7 - 2 * age, 0.4, white, 0.85 * (1 - age / 0.12), 0.3));
  out.glows.push(...motes(a, age, seed + 11));
  return out;
};
/** 落点：人到之前先亮一圈往里收，人到了往外推一圈风。since 是人到了几秒，没到是负的 */
export const blinkLand = (feet: V3, since: number, seed: number): Lights => {
  const out = noLights(), k = clamp01((since + blinkSpan.early) / blinkSpan.early);
  if (k <= 0) return out;
  if (since < 0) {
    out.ribbons.push(new Band(ring(feet, lerp(1.5, 0.5, k), 0.12), 0.09, 'wind', hues.blue, k, seed + 20, 1));
    out.glows.push(new Glow(up(feet, 0.1), up(feet, lerp(0.4, 2.1, k)), 0.32, blue, 0.38 * k), new Glow(up(feet, 0.1), up(feet, lerp(0.4, 2.3, k)), 0.05, white, 0.9 * k, 0.7));
    return out;
  }
  const u = since / blinkSpan.wind;
  if (u < 1) for (let i = 0; i < 2; i++) {
    const v = clamp01(u * 1.25 - 0.18 * i), r = lerp(0.45, 3 - 0.8 * i, easeOutCubic(v));
    if (v > 0) out.ribbons.push(new Band(ring(feet, r, 0.14 + 0.2 * i), (0.3 - 0.2 * v) * (1 - 0.3 * i), 'wind', i ? hues.blue : hues.breeze, (i ? 0.75 : 0.9) * (1 - v) ** 1.2, seed + 30 + i, 0.6, -14));
  }
  if (since < 0.1) out.glows.push(new Glow(up(feet, 0.1), up(feet, 2.2), 0.4 * (1 - since / 0.1), blue, 0.4 * (1 - since / 0.1)));
  out.glows.push(...motes(feet, since, seed + 40));
  return out;
};
