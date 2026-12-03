// 迅冲斩（纯模块）：120 米/秒一下穿过去（记忆 fight-choreography.md：用户 09-30 定的拔刀迅冲斩速度），身后留一条悬在空中的直线斩痕，停一下，
// 然后从起点到终点一串依次斩开炸开（每处一个小十字斩、尖刺爆开、放射环、火星、闪光、冲击扭曲），斩痕跟着一截截碎掉。
// 出处：拔刀剑：重锋 RAPID_SLASH（ComboStateRegistry 字节码）：第 0～3 刻每刻前冲 0.8 格、第 2～5 刻每刻一刀（roll −45～45 随机，第 2、4 刻再转 180°）、
//   第 7 刻收尾一刀 roll −30（暴击）；模组的冲刺只有 0.8 格/刻，照用户定的 120 米/秒放大，「一串斩开」照原样是几道交错的斩击环，这里排在斩痕上依次炸。
// 残影用 库/特效/残影.tsx 的 Afterimage（画面层自己挂）；路上的方块用 rapidSlashBreaks 给方块崩碎计划的胶囊（强者不让开方块，用户 12-01）。
// 坐标：场景坐标（格）；时间：秒。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp } from '../../../engine/core/数学.ts';
import type { CapsuleBreak } from '../方块崩碎计划.ts';
import type { FxLight } from '../动态光.tsx';
import type { Shock } from '../冲击扭曲状态.ts';
import type { GlowItem } from '../命中火花状态.ts';
import { SA_COLORS, basisOf, glowLine, rgbHex, rngFor, sparkGlows, unitOnSphere, vAdd, vAddScaled, vDist, vNorm, vScale, vSub, type SparkBirth } from './共用.ts';
import type { Flare } from './闪光状态.ts';
import type { CrescentFrame } from './斩击弧状态.ts';

export type RapidSlash = {
  /** 起冲的时刻 */
  sec: number;
  /** 身体中心的起点、终点（场景） */
  from: V3;
  to: V3;
  /** 格/秒，默认 120 */
  speed?: number;
  /** 冲到以后斩痕悬着多久才开始炸，默认 0.22 秒（「斩—停—炸」） */
  holdSec?: number;
  /** 沿线炸开几处，默认 9 */
  bursts?: number;
  /** 从起点炸到终点用多久，默认 0.16 秒 */
  burstSpanSec?: number;
  /** 斩痕比身体中心低多少（刀在腰下拖过去），默认 0.25 格 */
  lineDrop?: number;
  seed?: number;
};

const speedOf = (r: RapidSlash) => r.speed ?? 120;
const holdOf = (r: RapidSlash) => r.holdSec ?? 0.22;
const burstCount = (r: RapidSlash) => r.bursts ?? 9;
const spanOf = (r: RapidSlash) => r.burstSpanSec ?? 0.16;
/** 冲到（身体停在终点）的时刻 */
export const rapidArriveSec = (r: RapidSlash) => r.sec + vDist(r.from, r.to) / speedOf(r) + 0.03;
/** 第 i 处炸开的时刻、位置 */
export const rapidBursts = (r: RapidSlash) => {
  const n = burstCount(r), t0 = rapidArriveSec(r) + holdOf(r);
  const [a, b] = lineEnds(r);
  return Array.from({ length: n }, (_, i) => {
    const k = n > 1 ? i / (n - 1) : 0.5;
    const rr = rngFor(r.seed ?? 3, i);
    // 炸点在斩痕上，前后抖一点，不是等距一排
    const kk = clamp01(k + (rr() - 0.5) * 0.06);
    return { sec: t0 + spanOf(r) * k, at: vAdd(a, vScale(vSub(b, a), kk)), k: kk, seed: (r.seed ?? 3) * 31 + i };
  });
};
const lineEnds = (r: RapidSlash): [V3, V3] => {
  const drop = r.lineDrop ?? 0.25;
  const dir = vNorm(vSub(r.to, r.from));
  // 斩痕两头各伸出去一点（刀尖比身子长）
  return [vAddScaled(vAdd(r.from, [0, 0, -drop]), dir, -0.6), vAddScaled(vAdd(r.to, [0, 0, -drop]), dir, 0.9)];
};

/** 身体中心这一刻在哪：头一帧就到全速，最后 0.03 秒刹住（冲刺的爆发：一下冲过去、刹住） */
export const rapidBodyAt = (r: RapidSlash, sec: number): V3 => {
  const D = vDist(r.from, r.to), v = speedOf(r);
  const tBrake = 0.03;
  const t = sec - r.sec;
  if (t <= 0 || D < 1e-6) return t <= 0 ? r.from : r.to;
  // 匀速段走 D − 刹车段，刹车段 easeOut 走完剩下的
  const brakeDist = v * tBrake * 0.5;
  const runDist = D - brakeDist;
  let s: number;
  if (t < runDist / v) s = v * t;
  else s = runDist + brakeDist * easeOutCubic(clamp01((t - runDist / v) / tBrake));
  return vAdd(r.from, vScale(vSub(r.to, r.from), Math.min(1, s / D)));
};

/** 斩痕上 k（0～1）那一点什么时候碎：离它最近的炸点炸的那一刻 */
const lineBreakSec = (r: RapidSlash, k: number) => {
  let best = Infinity, sec = rapidArriveSec(r) + holdOf(r);
  for (const b of rapidBursts(r)) {
    const d = Math.abs(b.k - k);
    if (d < best) {
      best = d;
      sec = b.sec;
    }
  }
  return sec;
};

const SEGS = 48;
/** 斩痕：冲的时候从起点画到身子后面，冲到以后整条悬着（微微抖亮），炸到哪一截哪一截白一下碎掉 */
export const rapidLineGlows = (r: RapidSlash, sec: number): GlowItem[] => {
  if (sec < r.sec) return [];
  const [a, b] = lineEnds(r);
  const body = rapidBodyAt(r, sec);
  const total = vDist(a, b);
  const reached = clamp01((vDist(a, body) + 0.2) / total);
  const out: GlowItem[] = [];
  const arrive = rapidArriveSec(r);
  for (let i = 0; i < SEGS; i++) {
    const k0 = i / SEGS, k1 = (i + 1) / SEGS;
    if (k0 > reached) break;
    const kEnd = Math.min(k1, reached);
    const kb = lineBreakSec(r, (k0 + kEnd) / 2);
    const tBreak = sec - kb;
    if (tBreak > 0.09) continue;
    // 刚划过的地方最亮（刀刚过去），悬着的时候一条均匀的亮线
    const sinceDrawn = sec - (r.sec + ((k0 * total) / speedOf(r)));
    const fresh = Math.exp(-Math.max(0, sinceDrawn) / 0.05);
    const shimmer = sec > arrive ? 0.9 + 0.1 * Math.sin(sec * 90 + i * 1.7) : 1;
    let w = 0.022 + 0.03 * fresh;
    let alpha = (0.8 + 0.2 * fresh) * shimmer;
    if (tBreak > 0) {
      // 碎的那几帧：白一下变粗，然后没
      const u = tBreak / 0.09;
      w *= 1 + 1.5 * (1 - u);
      alpha *= 1 - u * u;
    }
    out.push(...glowLine(vAdd(a, vScale(vSub(b, a), k0)), vAdd(a, vScale(vSub(b, a), kEnd)), w, SA_COLORS.rim, alpha, 5, 0.3));
  }
  return out;
};

/** 每处炸开：两道交叉的小月牙（十字斩） */
export const rapidBurstCrescents = (r: RapidSlash, sec: number): CrescentFrame[] => {
  const out: CrescentFrame[] = [];
  const dir = vNorm(vSub(r.to, r.from));
  for (const b of rapidBursts(r)) {
    const t = sec - b.sec, L = 0.2;
    if (t < 0 || t >= L) continue;
    const rr = rngFor(b.seed, 7);
    for (let j = 0; j < 2; j++) {
      // 平面绕斩痕方向转一个随机角（两道差 90° 上下）
      const [u0, v0] = basisOf(dir);
      const ang = rr() * Math.PI + j * (Math.PI / 2 + (rr() - 0.5) * 0.5);
      const e1 = vNorm(vAdd(vScale(u0, Math.cos(ang)), vScale(v0, Math.sin(ang))));
      const e2 = dir;
      const p = t / L;
      const rad = 0.9 + 0.5 * rr();
      // 弧头 0.05 秒扫完，之后收尾
      const head = Math.PI * 1.1 * easeOutCubic(clamp01(t / 0.05));
      const tail = Math.PI * 0.9 * clamp01((t - 0.05) / (L - 0.05)) ** 2;
      if (head - tail < 0.02) continue;
      out.push({ center: vAddScaled(b.at, e1, -rad * 0.55), e1, e2, rOut: rad * lerp(1, 1.2, p), band: 0.35, a0: tail - Math.PI * 0.55, a1: head - Math.PI * 0.55, alpha: 1 - p ** 3, scroll: -0.35 - 0.15 * p, color: SA_COLORS.body, rim: 1.3 });
    }
  }
  return out;
};

const sparkCache = new WeakMap<RapidSlash, SparkBirth[]>();
const burstSparkBirths = (r: RapidSlash): SparkBirth[] => {
  const out: SparkBirth[] = [];
  for (const b of rapidBursts(r)) {
    const rr = rngFor(b.seed, 3);
    for (let j = 0; j < 14; j++) out.push({ sec: b.sec + 0.01 * rr(), p: b.at, v: vScale(unitOnSphere(rr), 6 + 14 * rr()) });
  }
  return out;
};
/** 炸开的火星 + 冲过去那一下沿路甩出的火星 */
export const rapidSparks = (r: RapidSlash, sec: number): GlowItem[] => {
  let births = sparkCache.get(r);
  if (!births) {
    births = burstSparkBirths(r);
    // 冲的路上：刀尖擦过空气甩出的细火星，往后、往外
    const [a, b] = lineEnds(r);
    const dir = vNorm(vSub(r.to, r.from));
    const n = 30;
    for (let i = 0; i < n; i++) {
      const rr = rngFor((r.seed ?? 3) + 500, i);
      const k = i / n;
      const p = vAdd(a, vScale(vSub(b, a), k));
      const t = r.sec + (k * vDist(a, b)) / speedOf(r);
      births.push({ sec: t, p, v: vAdd(vScale(dir, -(2 + 6 * rr())), vScale(unitOnSphere(rr), 4 + 5 * rr())) });
    }
    sparkCache.set(r, births);
  }
  return sparkGlows(births, sec, { life: 0.42, drag: 6, gravity: 12, width: 0.02, seed: (r.seed ?? 3) + 9 });
};

/** 闪光片：每处炸开一个尖刺爆开 + 放射环，起点、终点各一下四芒星 */
export const rapidFlares = (r: RapidSlash, sec: number): Flare[] => {
  const out: Flare[] = [];
  for (const b of rapidBursts(r)) {
    const t = sec - b.sec;
    if (t < 0 || t > 0.25) continue;
    const rr = rngFor(b.seed, 11);
    const u = t / 0.25;
    if (t < 0.12) out.push({ tex: 'Burst01', at: b.at, size: 1.1 * (0.6 + 0.6 * (t / 0.12)), rot: rr() * Math.PI * 2, color: SA_COLORS.rim, alpha: (1 - t / 0.12) ** 1.5, bias: 0.6 });
    out.push({ tex: 'Halo', at: b.at, size: 0.5 + 1.4 * easeOutCubic(u), rot: rr() * Math.PI * 2, color: SA_COLORS.body, alpha: 0.9 * (1 - u) ** 2, bias: 0.6 });
    if (t < 0.06) out.push({ tex: 'Star', at: b.at, size: 0.9, rot: rr() * 0.5, color: SA_COLORS.core, alpha: 1 - t / 0.06, bias: 0.6 });
  }
  const arrive = rapidArriveSec(r);
  const ta = sec - arrive;
  if (ta >= 0 && ta < 0.1) out.push({ tex: 'Star', at: lineEnds(r)[1], size: 1.3, color: SA_COLORS.core, alpha: 1 - ta / 0.1, bias: 0.5 });
  const ts = sec - r.sec;
  if (ts >= 0 && ts < 0.08) out.push({ tex: 'Star', at: lineEnds(r)[0], size: 1.0, color: SA_COLORS.core, alpha: 1 - ts / 0.08, bias: 0.5 });
  return out;
};

/** 灯：冲的时候跟着身子走，炸的时候在炸点上闪（池子只挑最亮的几盏） */
export const rapidLights = (r: RapidSlash, sec: number): FxLight[] => {
  const out: FxLight[] = [];
  const arrive = rapidArriveSec(r);
  if (sec >= r.sec && sec < arrive + holdOf(r)) {
    const glow = sec < arrive ? 10 : 4 * (1 - (sec - arrive) / holdOf(r)) + 1.5;
    out.push({ at: rapidBodyAt(r, sec), color: rgbHex(SA_COLORS.rim), intensity: glow, distance: 9 });
  }
  for (const b of rapidBursts(r)) {
    const t = sec - b.sec;
    if (t < 0 || t > 0.2) continue;
    out.push({ at: b.at, color: rgbHex(SA_COLORS.rim), intensity: 14 * Math.exp(-t / 0.05), distance: 7 });
  }
  return out;
};

/** 冲击扭曲：每处炸开一个小的，最后一处大一点 */
export const rapidShocks = (r: RapidSlash): Shock[] =>
  rapidBursts(r).map((b, i, all) => ({ at: b.at, sec: b.sec, radius: i === all.length - 1 ? 2.6 : 1.3, strength: i === all.length - 1 ? 1.2 : 0.8 }));

/** 路上的方块：身子一路撞碎（胶囊，同 方块崩碎计划.ts 的 CapsuleBreak） */
export const rapidSlashBreaks = (r: RapidSlash, width = 1.4, height = 2.2): CapsuleBreak => ({
  kind: 'capsule',
  path: [
    { sec: r.sec, p: r.from },
    { sec: rapidArriveSec(r) - 0.03, p: r.to },
  ],
  width,
  height,
  seed: (r.seed ?? 3) + 1000,
});
