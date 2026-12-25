// 聚合那一段的光（光片一次画完）：部件绕着刀转时拖的彗尾和身后托着的一团光、每扣一段荡开的一圈、真刀往上长的那道亮口、光着的刀亮相时从刀根跑到刀尖的一道光、
// 两片鞘合严时从缝里迸出来的光，最后往刀里收的光和亮开以后炸出去的星屑。位置照 聚合动作.ts，颜色是线性亮度。
import * as THREE from 'three';
import { easeOutCubic, easeOutQuad, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hexChannels, legibleOnDark } from '@库/界面/匠魂工具台.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { parts as swordParts } from '../../../物品/无尽拔刀剑.tsx';
import { axis, bladeGrown, bladeScale, dive, halfSeat, latchOf, middlePx, onBlade, partAt, segmentOf, segments, tau, twinSeat, viewAt, type V3 } from './聚合动作.ts';
import { bladeLatch, collapseAt, detachAt, flashAt, fuseAt, sheathFrom, sheathShut, shineAt, twinFrom, twinLatch } from './时刻.ts';
import { pairOf, parts } from './部件表.ts';

const wheel = new THREE.Color();
export const hue = (h: number, gain = 1): Rgb => { wheel.setHSL(((h % 1) + 1) % 1, 0.95, 0.56); return [wheel.r * gain, wheel.g * gain, wheel.b * gain]; };
const linear = (c: readonly number[], gain: number): Rgb => [(c[0]! / 255) ** 2.2 * gain, (c[1]! / 255) ** 2.2 * gain, (c[2]! / 255) ** 2.2 * gain];
const inks = parts.map((p) => linear(hexChannels(legibleOnDark(p.ink)), 1.25));
/** 每件自己的颜色；无尽那几件是流动的彩虹色 */
export const inkAt = (i: number, t: number): Rgb => (parts[i]!.ingot !== undefined ? hue(t * 0.7 + i * 0.13, 1.25) : inks[i]!);
/** 刀身第几段由哪一件领头：那一段扣上的闪光用它的颜色 */
const leads = segments.map((_, k) => parts.findIndex((p) => p.of === 'blade' && segmentOf(p) === k));
export const segmentInk = (k: number, t: number) => inkAt(leads[k]!, t);
const cold: Rgb = [0.7, 1.25, 1.9], pale: Rgb = [1.3, 1.55, 1.85];
export const towards = (c: Rgb, k: number): Rgb => [lerp(c[0], 1.2, k), lerp(c[1], 1.3, k), lerp(c[2], 1.4, k)];

/** 部件拖的彗尾：绕着转的时候一道淡的，往里扎的时候又亮又长；里面一根细亮线，外面一层自己颜色的雾。身后再托一团自己颜色的光，从星河里跳出来 */
const trails = (out: Glow[], t: number) => {
  const { eye } = viewAt(t);
  parts.forEach((p, i) => {
    const latch = latchOf(p), after = t - latch;
    if (after > 0.14 || t < detachAt) return;
    const now = Math.min(t, latch), fade = after > 0 ? 1 - after / 0.14 : 1, color = inkAt(i, t), head = partAt(i, now), diving = smoothstep(-dive, -0.08, after), power = head.loose * fade * lerp(0.42, 1, diving), wide = head.size * lerp(0.2, 0.26, diving);
    let last = head.at;
    for (let k = 1; k <= 16; k++) {
      const back = now - k * 0.011;
      if (back < detachAt) break;
      const next = partAt(i, back).at, u = 1 - k / 17;
      out.push(new Glow(next, last, wide * (0.25 + 0.75 * u), color, 0.2 * u * u * power), new Glow(next, last, 0.004 + 0.045 * wide * u, towards(color, 0.45), 0.85 * u * power, 0.3));
      last = next;
    }
    if (after < 0) out.push(new Glow(lerpV(head.at, eye, -0.06), undefined, head.size * 0.85, color, 0.13 * power));
  });
};

/** 套着刀轴的一圈细亮线，和星河的盘面一样朝镜头仰一点 */
const hoop = (out: Glow[], px: number, r: number, w: number, color: Rgb, alpha: number) => {
  const at = (a: number) => onBlade(px - (0.36 * Math.sin(a) * r) / bladeScale, Math.cos(a) * r, Math.sin(a) * r);
  // 每一小截跨三格、互相叠着，接头才不起珠子
  for (let k = 0; k < 96; k++) out.push(new Glow(at((k / 96) * tau), at(((k + 3) / 96) * tau), w, color, alpha * 0.33, 0.35));
};
/** 从一点往四面迸的火星 */
const spray = (out: Glow[], at: V3, age: number, count: number, speed: number, color: Rgb, seed: number) => {
  const rand = mulberry32(seed);
  for (let k = 0; k < count; k++) {
    const a = rand() * tau, h = rand() * 2 - 1, q = Math.sqrt(1 - h * h), v = speed * (0.3 + rand() ** 2), life = 0.16 + 0.28 * rand(), w = 0.007 + 0.015 * rand();
    if (age > life) continue;
    const go = (s: number): V3 => { const r = (v * (1 - Math.exp(-6 * s))) / 6; return [at[0] + Math.cos(a) * q * r, at[1] + Math.sin(a) * q * r, at[2] + h * r]; };
    out.push(new Glow(go(Math.max(0, age - 0.022)), go(age), w, k % 4 ? color : pale, 1.8 * (1 - age / life), 0.4));
  }
};
/** 刀身扣上一段：接口上一点亮、一圈光套着刀轴荡开、顺着刀身往两头窜一下、迸开火星。镡和刀尖两下最重；一下接一下来得密，别的几下压着亮，不连着闪 */
const latches = (out: Glow[], t: number) => bladeLatch.forEach((at0, k) => {
  const age = t - at0;
  if (age < 0 || age > 0.5) return;
  const [from, to] = segments[k]!, px = (from + to) / 2, at = onBlade(px, 0, 0.12), color = segmentInk(k, at0), big = k === 7 ? 1.5 : k === 3 ? 1.25 : 0.7, spread = age / (0.26 + 0.14 * big);
  out.push(new Glow(at, undefined, 0.42 * big, color, 0.32 * big * Math.exp(-age * 14)), new Glow(at, undefined, 0.08 * big, pale, 0.9 * big * Math.exp(-age * 30), 0.7));
  if (spread < 1) hoop(out, px, lerp(0.12, 1.9 * big, easeOutCubic(spread)), 0.05 * big * (1 - spread) + 0.006, color, 1.6 * (1 - spread));
  const reach = 4.5 * big * easeOutQuad(age / 0.1);
  if (age < 0.12) out.push(new Glow(onBlade(px - reach, 0, 0.12), onBlade(px + reach, 0, 0.12), 0.04 * big, towards(color, 0.5), 1.2 * (1 - age / 0.12) ** 2, 0.5));
  spray(out, at, age, Math.round(44 * big), 9 * Math.sqrt(big), color, 700 + k);
});
/** 真刀长到哪，哪里横着一道亮口；光着的整把刀亮相时一道光从刀根跑到刀尖 */
const edges = (out: Glow[], t: number) => {
  const px = bladeGrown(t), last = bladeLatch.reduce((k, at, i) => (t >= at ? i : k), -1);
  if (last >= 0 && t < shineAt) {
    // 还在往下长的时候接口一直亮着，长到刀尖就灭
    const hot = Math.exp(-(t - bladeLatch[last]!) * (last === 7 ? 16 : 9)), rest = last === 7 ? 0 : 0.25, color = segmentInk(last, t);
    out.push(new Glow(onBlade(px, -0.24, 0.1), onBlade(px, 0.24, 0.1), 0.05, towards(color, 0.6), 0.95 * hot + rest, 0.6), new Glow(onBlade(px, 0, 0.1), undefined, 0.3, color, 0.3 * hot + rest * 0.5));
  }
  const k = (t - shineAt) / 0.42;
  if (k > 0 && k < 1.25) {
    const at = lerp(4, 25, k), fade = smoothstep(0, 0.12, k) * (1 - smoothstep(1, 1.25, k)), bend = (x: number) => 0.09 * Math.sin(((x - 5) / 19) * Math.PI);
    out.push(new Glow(onBlade(at - 2.6, bend(at - 2.6), 0.1), onBlade(at, bend(at), 0.1), 0.055, pale, 1.5 * fade, 0.7), new Glow(onBlade(at - 1.6, bend(at - 1.6), 0.12), onBlade(at + 0.3, bend(at + 0.3), 0.12), 0.26, cold, 0.42 * fade));
  }
};
/** 抡过去的弧光：刀的坐标里那一点最近十几步走过的路。走得慢就暗，停住不堆成一团 */
const wake = (out: Glow[], seatOf: (t: number) => THREE.Matrix4, spot: V3, t: number, since: number, w: number, power: number) => {
  const at = (s: number) => new THREE.Vector3(...spot).applyMatrix4(seatOf(s)).toArray() as V3;
  let last = at(t);
  for (let k = 1; k <= 14; k++) {
    const back = t - k * 0.009, u = 1 - k / 15;
    if (back < since) return;
    const next = at(back), swift = Math.min(1, Math.hypot(next[0] - last[0], next[1] - last[1], next[2] - last[2]) / 0.12) ** 2 * power;
    out.push(new Glow(next, last, w * (0.3 + 0.7 * u), cold, 0.3 * u * u * swift), new Glow(next, last, w * 0.16, pale, 0.9 * u * swift, 0.4));
    last = next;
  }
};
/** 短刀的两头在哪（刀的坐标），从网格上量 */
let ends: readonly V3[] | undefined;
const twinEnds = () => {
  if (ends) return ends;
  const at = swordParts().twin.getAttribute('position'), all = Array.from({ length: at.count }, (_, k): V3 => [at.getX(k), at.getY(k), at.getZ(k)]).sort((p, q) => p[2] - q[2]);
  return (ends = [all[0]!, all[all.length - 1]!]);
};
/** 鞘：一对对扣成真鞘时一溜小闪；合严那一下缝里迸光，两边横着喷火星；短刀扣上来再一声 */
const sheath = (out: Glow[], t: number) => {
  if (t > fuseAt[0]! && t < sheathShut + 0.1) fuseAt.forEach((at0, n) => {
    const age = t - at0;
    if (age < 0 || age > 0.2) return;
    for (const side of [1, -1] as const) {
      const at = new THREE.Vector3(-1, side * 0.55, 5.2 + (n + 1) * 2.72).applyMatrix4(halfSeat(side, t)).toArray() as V3, color = towards(inkAt(parts.findIndex((p) => p.of === 'back' && pairOf(p) === n), t), 0.7);
      out.push(new Glow(at, undefined, 0.3, color, 0.5 * Math.exp(-age * 16)), new Glow(at, undefined, 0.08, pale, 1.1 * Math.exp(-age * 26), 0.6));
      spray(out, at, age, 16, 5, color, 820 + n * 2 + side);
    }
  });
  const age = t - sheathShut;
  // 两片鞘旋过来、短刀甩上来，两头各拖一道弧光
  if (t > sheathFrom && age < 0.1) for (const side of [1, -1] as const) for (const px of [6, 18.4]) wake(out, (s) => halfSeat(side, s), [-0.3, side * 0.7, px], Math.min(t, sheathShut), sheathFrom, 0.17, smoothstep(0, 0.12, t - sheathFrom) * (1 - smoothstep(0, 0.1, age)));
  if (t > twinFrom && t < twinLatch + 0.1) for (const spot of twinEnds()) wake(out, twinSeat, spot, Math.min(t, twinLatch), twinFrom, 0.2, 1 - smoothstep(0, 0.1, t - twinLatch));
  if (age >= 0 && age < 0.5) {
    out.push(new Glow(onBlade(5, 0.05, 0.14), onBlade(18.8, 0.07, 0.14), 0.05, pale, 1.1 * Math.exp(-age * 18), 0.8), new Glow(onBlade(5, 0.05, 0.12), onBlade(19, 0.07, 0.12), 0.28, cold, 0.32 * Math.exp(-age * 18)), new Glow(onBlade(5, 0.05, 0.1), onBlade(19, 0.07, 0.1), 0.8, cold, 0.13 * Math.exp(-age * 14)));
    // 三道箍把鞘收紧：两头的小、散得快，中间那道荡得远
    for (const [px, far, sec] of [[5.4, 1, 0.2], [11.8, 3.2, 0.34], [18.4, 1, 0.2]] as const) if (age < sec) hoop(out, px, lerp(0.25, far, easeOutCubic(age / sec)), 0.036 * (1 - age / sec) + 0.005, cold, 1.1 * (1 - age / sec));
    const rand = mulberry32(911);
    for (let k = 0; k < 110; k++) {
      const px = 5 + 13.8 * rand(), side = k % 2 ? 1 : -1, v = 2.5 + 9 * rand() ** 2, slip = (rand() - 0.5) * 5, near = (rand() - 0.3) * 1.6, life = 0.16 + 0.28 * rand(), w = 0.006 + 0.014 * rand(), rise = rand();
      if (age > life) continue;
      const go = (s: number) => { const r = (v * (1 - Math.exp(-7 * s))) / 7; return onBlade(px + slip * r, side * (0.03 + 0.2 * rise + r), 0.1 + near * r); };
      out.push(new Glow(go(Math.max(0, age - 0.02)), go(age), w, k % 3 ? cold : [1.6, 1.25, 0.7], 1.9 * (1 - age / life), 0.45));
    }
  }
  const formed = t - twinFrom, tied = t - twinLatch;
  if (formed > 0 && formed < 0.3) out.push(new Glow(onBlade(9, 1.1, -1.2), undefined, 0.5, cold, 0.2 * Math.exp(-formed * 14)));
  if (tied >= 0 && tied < 0.4) { const at = onBlade(8.4, 0.1, 0.12); out.push(new Glow(at, undefined, 0.6, cold, 0.7 * Math.exp(-tied * 15)), new Glow(at, undefined, 0.13, pale, 1.5 * Math.exp(-tied * 26), 0.7)); spray(out, at, tied, 24, 7, cold, 933); }
};

const motes = (() => {
  const rand = mulberry32(3090);
  return Array.from({ length: 1500 }, () => {
    const a = rand() * tau, h = rand() * 2 - 1, q = Math.sqrt(1 - h * h);
    return { to: [Math.cos(a) * q, Math.sin(a) * q, h * 0.8] as V3, speed: 1.4 + 13 * rand() ** 2.2, size: 0.004 + 0.017 * rand() ** 3, life: 0.5 + 1.4 * rand(), hue: rand(), phase: rand(), white: rand() < 0.3 };
  });
})();
/** 收拢时往刀里灌的光；唱到「彩虹」那一刻炸出去的彩色星屑和几道长光 */
const burst = (out: Glow[], t: number) => {
  const age = t - flashAt;
  if (age < 0) {
    const pull = smoothstep(collapseAt + 0.08, flashAt - 0.03, t);
    if (pull <= 0) return;
    for (const m of motes) {
      const r = 0.16 + (1 - pull) * (0.9 + m.speed * 0.5), base = onBlade(middlePx + (m.phase * 2 - 1) * 13), a = m.hue * tau + 5 * pull, c = Math.cos(a) * r, q = Math.sin(a) * r;
      const at: V3 = [base[0] + c * axis.y, base[1] - c * axis.x, q], tail = lerpV(base, at, 1.2);
      out.push(new Glow(tail, at, m.size * 0.6, m.white ? [0.7, 1, 1.5] : hue(m.hue * 0.35 + 0.48, 1), 0.7 * pull * smoothstep(0.2, 0.75, r)));
    }
    return;
  }
  const low = onBlade(-2.4, 0, 0.3), high = onBlade(24, 0, 0.3);
  out.push(new Glow(low, high, 0.85, [0.24, 0.6, 1.5], 0.42 * Math.exp(-age * 34)), new Glow(low, high, 0.42, [0.7, 1.3, 2.1], 1.1 * Math.exp(-age * 48), 0.4));
  // 一道横光，一道顺着刀
  for (const [x, y, length, w, fall] of [[1, 0.06, 6.4, 0.024, 15], [axis.x, axis.y, 3.7, 0.04, 45]] as const)
    out.push(new Glow([-x * length, -y * length, 0.36], [x * length, y * length, 0.36], w, [1, 1.7, 2.4], 1.8 * Math.exp(-age * fall), 0.7));
  for (const m of motes) {
    if (age > m.life) continue;
    // 从整条刀身上炸开，不从一个点
    const from = onBlade(middlePx + (m.phase * 2 - 1) * 13), far = (s: number) => 0.2 + m.speed * (0.2 * (1 - Math.exp(-7 * s)) + 0.12 * s), go = (s: number): V3 => { const r = far(s); return [from[0] + m.to[0] * r, from[1] + m.to[1] * r + 0.05 * s, m.to[2] * r]; };
    const u = age / m.life, shine = 0.45 + 0.55 * Math.sin((age * 2.6 + m.phase) * tau) ** 2, fresh = Math.exp(-age * 15);
    out.push(new Glow(go(Math.max(0, age - 0.02 - 0.02 * fresh)), go(age), m.size, m.white ? [1.2, 1.5, 1.8] : hue(Math.atan2(m.to[1], m.to[0]) / tau + 0.1 * m.hue, 1.7), (1 - u) ** 1.4 * shine * (1.5 + 0.7 * fresh) * smoothstep(0.24, 0.9, far(age)), 0.2));
  }
};

export const gatherGlows = (t: number): Glow[] => {
  const out: Glow[] = [];
  if (t < flashAt) { trails(out, t); latches(out, t); edges(out, t); sheath(out, t); }
  burst(out, t);
  return out;
};
