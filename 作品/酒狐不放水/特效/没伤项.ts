// 一刀砍上去、没伤着：一团灰白烟顺着刀的去向喷出去，两三根短白芒，几粒灰白火星，一点金色都没有。金色只给真打中、真打碎（星芒项.ts），观众靠这个分辨哪一刀管用。
// 一刀写一条 Unhurt，烟、芒、火星、震屏全从它算。画在 没伤.tsx。纯函数，任意一帧单独算结果一样。坐标是场景坐标。
// 连着砍时烟不许越积越厚：后一刀带起的风把前一刀的烟往它那边推、催着它散，所以同一处最多两三刀的烟叠在一起。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { vBasis, vLen, vMad, vNorm, vRotate, vSub } from '@库/特效/向量.ts';
import { ash, white as pale } from './颜色.ts';

export type Unhurt = {
  /** 几时砍上去（场里的秒）、落在哪 */
  sec: number;
  at: V3;
  /** 刀往哪边去：烟顺着这边喷，长短不论。对着脸或者镜头喷也行，挡脸的那一截自己让开 */
  dir: V3;
  /** 多重，默认 1：烟喷出去一格半左右。连剁里的一下给 0.5，抡圆了的给 2 */
  power?: number;
  seed?: number;
};

/** 一团烟在这一刻的样子。erode 从边上和稀的地方往里蚀掉几成；lit 刚喷出来被那一下照亮几成 */
export type Billow = { p: V3; r: number; v: V3; angle: number; erode: number; alpha: number; lit: number; seed: number };
/** 一根两头尖的亮条，或者一团圆光（同 火星条.tsx 的 Streak） */
export type Glint = { a: V3; b: V3; w: number; heat: number; alpha: number; color: Rgb; round?: boolean };

const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const seedOf = (hit: Unhurt, i: number) => (hit.seed ?? Math.round(hit.sec * 977) + i) * 7919;
/** 最久的一团烟活多久（秒） */
export const smokeSec = 0.85;
/** 后面那一刀砍下来以后，前面的烟多老掉几秒 */
const hurry = 0.26;

/** ground 地面高：往下喷的到了地面就贴着地散 */
export const billowsOf = (hits: readonly Unhurt[], sec: number, ground: number): Billow[] => hits.flatMap((hit, i): Billow[] => {
  const real = sec - hit.sec;
  if (real < 0 || real >= smokeSec) return [];
  let age = real, blown: V3 = [0, 0, 0];
  for (const later of hits) {
    const gap = sec - later.sec, near = later.sec > hit.sec && gap > 0 ? clamp01(1.5 - vLen(vSub(later.at, hit.at)) / 2) : 0;
    if (near <= 0) continue;
    age += near * hurry * (1 - Math.exp(-gap / 0.05));
    blown = vMad(blown, vNorm(later.dir), 0.6 * near * (1 - Math.exp(-7 * gap)));
  }
  const power = hit.power ?? 1, rand = mulberry32(seedOf(hit, i)), aim = vNorm(hit.dir), [side, up] = vBasis(aim), count = Math.round(11 + 8 * Math.sqrt(power));
  return row(count, (j): Billow[] => {
    // far 0 贴着落点、1 冲在最前头：越靠前跑得越远、团越大、散得越开，合起来是一股从落点喷出去的烟
    const far = (j + rand()) / count, a = rand() * Math.PI * 2, off = Math.sqrt(rand()) * lerp(0.1, 0.46, far), life = lerp(0.42, smokeSec, rand() ** 1.3), drag = lerp(8, 13, rand()), spin = (rand() - 0.5) * 5, angle = rand() * Math.PI * 2, big = lerp(0.8, 1.25, rand()), climb = lerp(0.1, 0.5, rand()), seed = rand(), t = age + 0.012 - 0.03 * (1 - far) * rand(), u = t / life;
    if (t <= 0 || u >= 1) return [];
    const d = vNorm(vMad(vMad(aim, side, off * Math.cos(a)), up, off * Math.sin(a))), reach = power ** 0.6 * lerp(0.1, 1.55, far ** 0.85), out = reach * (1 - Math.exp(-drag * t)), p = vMad(vMad(hit.at, d, out + 0.06), blown, 1);
    const r = power ** 0.45 * lerp(0.17, 0.42, far) * big * (0.4 + 0.6 * (1 - Math.exp(-13 * t))) * (1 + 0.55 * u);
    return [{
      p: [p[0], p[1], Math.max(ground + 0.55 * r, p[2] + climb * t)], v: vMad([0, 0, climb], d, reach * drag * Math.exp(-drag * t)), r,
      angle: angle + spin * (1 - Math.exp(-3 * t)) / 3, erode: clamp01((u - 0.22) / 0.78) ** 1.25, alpha: 1 - smoothstep(0.82, 1, u), lit: Math.exp(-t * 26), seed,
    }];
  }).flat();
});

export const glintsOf = (hits: readonly Unhurt[], sec: number): Glint[] => hits.flatMap((hit, i): Glint[] => {
  const age = sec - hit.sec, power = hit.power ?? 1, k = 1 - age / 0.085, out: Glint[] = [];
  if (age < 0 || age > 0.5) return out;
  const rand = mulberry32(seedOf(hit, i) + 5), aim = vNorm(hit.dir), [side, up] = vBasis(aim), about = vNorm(vMad(side, up, rand() - 0.5)), size = Math.sqrt(power);
  if (k > 0) {
    out.push({ a: hit.at, b: hit.at, w: 0.26 * size, heat: 0.95, alpha: 0.6 * k, color: pale, round: true });
    // 一根顺着刀，两根岔开；短，三四帧就没
    [0, lerp(1.75, 2.2, rand()), -lerp(1.5, 2.3, rand())].forEach((turn, n) => { const d = vRotate(aim, about, turn), long = size * (n ? lerp(0.32, 0.72, rand()) : 1.05) * Math.min(1, 0.6 + age / 0.04); out.push({ a: vMad(hit.at, d, -0.2 * long), b: vMad(hit.at, d, long), w: size * (n ? 0.02 : 0.03), heat: 1, alpha: k ** 0.6, color: pale }); });
  }
  for (const _ of row(Math.round(5 + 4 * power), (x) => x)) {
    const life = lerp(0.16, 0.42, rand()), u = age / life, s = Math.acos(2 * rand() - 1), a = rand() * Math.PI * 2, wild: V3 = [Math.sin(s) * Math.cos(a), Math.sin(s) * Math.sin(a), Math.cos(s)], v = vMad(vMad([0, 0, 0.8], aim, size * lerp(2.5, 7.5, rand())), wild, lerp(0.8, 2.6, rand())), w = lerp(0.011, 0.02, rand());
    const go = (x: number): V3 => { const l = (1 - Math.exp(-3.5 * x)) / 3.5, p = vMad(hit.at, v, l); return [p[0], p[1], p[2] - 4.5 * x * x]; };
    if (u < 1) out.push({ a: go(Math.max(0, age - 0.03)), b: go(age), w, heat: lerp(1, 0.45, u), alpha: (1 - u) ** 0.6, color: ash });
  }
  return out;
});

/** 刀弹开的那一下：比真打中轻得多 */
export const unhurtImpacts = (hits: readonly Unhurt[]): Impact[] => hits.map(({ sec, dir, power = 1 }) => ({ sec, strength: 0.0045 * power ** 0.7, durationSec: 0.16, dir }));
