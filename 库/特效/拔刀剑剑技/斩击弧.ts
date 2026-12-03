// 斩击弧（纯模块）：刀扫过去留下的月牙刀光——弧头跟着刀尖扫、弧尾收上来、整道淡掉，外沿一道锐利的亮边，后面几条发光余辉线多留一会儿，弧头甩出火星，照亮周围。
// 出处：拔刀剑：重锋 1.9.65 EntitySlashEffect + SlashEffectRenderer（字节码）：寿命 10 刻；环在出手平面里转 135°×进度；大小 × lerp(进度, 0.03, 0.035)（越扫越大 1/6）；
//   透明度 1 − (t/寿命)⁴（一直亮、最后一下灭）；贴图 slash.png 的 v 按 −0.35 − 0.15×进度 滚；内外半径 54.4/100、外沿和内沿顶点透明度 0（alphaOverrideYZZ）；
//   rank S 以上沿弧撒暴击粒子（CRIT）。原环 270° 一整圈，这里照原片 0:43～0:44 的月牙（标尺）收成「弧头 → 弧尾」两头尖的一段，外沿加锐利亮边（用户 12-02 要更大、更利）。
// 输出 CrescentFrame（斩击弧.tsx 画）、余辉线和火星的 GlowItem（光片.tsx 画）、FxLight（动态光.tsx）。坐标：场景坐标（格）；时间：秒，同一个钟。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp } from '../../../engine/core/数学.ts';
import type { FxLight } from '../动态光.tsx';
import type { GlowItem, Rgb } from '../命中火花状态.ts';
import { SA_COLORS, rgbHex, rngFor, sparkGlows, vAdd, vAddScaled, vCross, vDot, vLen, vNorm, vScale, vSub, type SparkBirth } from './共用.ts';

/** 一道月牙在这一刻的样子（斩击弧.tsx 的 CrescentMesh 照它摆）：环心、平面基（e1 是 0° 方向，e2 = 法线 × e1）、外半径、
 *  弧带最宽处占外半径的比例、弧尾到弧头的角度（弧度，从 e1 往 e2 转）、整体透明度、贴图滚动、颜色、亮边倍数 */
export type CrescentFrame = {
  center: V3;
  e1: V3;
  e2: V3;
  rOut: number;
  band: number;
  a0: number;
  a1: number;
  alpha: number;
  scroll: number;
  color: Rgb;
  rim: number;
  /** 两头尖的程度：0 = 不收（整条一样宽），1 = 月牙（中间最宽）；默认 1 */
  taper?: number;
};

export type SlashArc = {
  /** 弧头开始扫的时刻（刀出手） */
  sec: number;
  center: V3;
  /** 扫的转向（右手定则：从 from 绕它转到 to） */
  normal: V3;
  /** 弧头起点方向（从环心指向刀尖，和 normal 垂直） */
  from: V3;
  /** 弧头扫过多少度 */
  sweepDeg: number;
  /** 外半径（格） */
  radius: number;
  /** 弧带最宽处占半径，默认 0.456（模组内外半径 54.4/100） */
  band?: number;
  /** 弧头扫完用多久，默认 5/60 秒 */
  sweepSec?: number;
  /** 起扫到淡完，默认 0.32 秒（模组寿命 10 刻 = 0.5 秒；原片 0:43.7 那道月牙亮约 0.1 秒、0.27 秒淡完，打得快，取短的） */
  lifeSec?: number;
  /** 亮度倍数：连斩一道比一道淡（1、0.75、0.55…） */
  intensity?: number;
  color?: Rgb;
  /** 火星颗数，默认 24；0 不出 */
  sparks?: number;
  seed?: number;
};

const D2R = Math.PI / 180;
const arcBasis = (arc: SlashArc): [V3, V3] => {
  const n = vNorm(arc.normal);
  const e1 = vNorm(vSub(arc.from, vScale(n, vDot(arc.from, n))));
  return [e1, vCross(n, e1)];
};
const sweepSec = (arc: SlashArc) => arc.sweepSec ?? 5 / 60;
const lifeSec = (arc: SlashArc) => arc.lifeSec ?? 0.32;

/** 弧头这一刻扫到几度：出手最快（easeOutCubic），扫完以后照模组的环慢慢再转一点（135°×进度 的尾巴，这里只留 10°） */
export const arcHeadDeg = (arc: SlashArc, t: number) => {
  const s = sweepSec(arc), L = lifeSec(arc);
  if (t <= s) return arc.sweepDeg * easeOutCubic(t / s);
  return arc.sweepDeg + 10 * clamp01((t - s) / (L - s));
};
/** 弧尾这一刻在几度：扫的时候钉在起点，扫完往弧头收 */
export const arcTailDeg = (arc: SlashArc, t: number) => {
  const s = sweepSec(arc), L = lifeSec(arc);
  if (t <= s) return 0;
  return arc.sweepDeg * 0.9 * easeInQuad((t - s) / (L - s));
};

export const slashArcFrame = (arc: SlashArc, sec: number): CrescentFrame | null => {
  const t = sec - arc.sec, L = lifeSec(arc);
  if (t < 0 || t >= L) return null;
  const p = t / L;
  const [e1, e2] = arcBasis(arc);
  const a1 = arcHeadDeg(arc, t) * D2R;
  const a0 = arcTailDeg(arc, t) * D2R;
  if (a1 - a0 < 1e-3) return null;
  return {
    center: arc.center,
    e1,
    e2,
    rOut: arc.radius * lerp(1, 0.035 / 0.03, p),
    band: arc.band ?? 0.456,
    a0,
    a1,
    alpha: (1 - p ** 4) * (arc.intensity ?? 1),
    scroll: -0.35 - 0.15 * p,
    color: arc.color ?? SA_COLORS.body,
    rim: 1,
  };
};

/** 弧上一点：角度（弧度）、半径 */
export const crescentPoint = (f: Pick<CrescentFrame, 'center' | 'e1' | 'e2'>, ang: number, r: number): V3 =>
  vAdd(f.center, vAdd(vScale(f.e1, r * Math.cos(ang)), vScale(f.e2, r * Math.sin(ang))));

// 余辉线：贴着外沿的三条细亮线，比弧身晚走（各自从扫到的某处起，到弧头），弧身淡完再多留一点，越留越细
const AFTERGLOW = [
  { r: 0.995, from: 0.08, life: 1.3, w: 0.016, a: 1.0 },
  { r: 0.94, from: 0.22, life: 1.15, w: 0.011, a: 0.7 },
  { r: 0.87, from: 0.36, life: 1.0, w: 0.009, a: 0.5 },
];
const SEG_DEG = 5;

/** 余辉线、外沿亮边的光片 */
export const slashArcLines = (arc: SlashArc, sec: number): GlowItem[] => {
  const t = sec - arc.sec, L = lifeSec(arc);
  if (t < 0) return [];
  const [e1, e2] = arcBasis(arc);
  const k = arc.intensity ?? 1;
  const out: GlowItem[] = [];
  const head = arcHeadDeg(arc, Math.min(t, L));
  const rGrow = arc.radius * lerp(1, 0.035 / 0.03, clamp01(t / L));
  for (const line of AFTERGLOW) {
    const life = L * line.life;
    if (t >= life) continue;
    const u = t / life;
    const alpha = k * line.a * (1 - u ** 3);
    // 线尾也往前收，比弧身收得慢
    const tail = Math.max(arc.sweepDeg * line.from, arcTailDeg(arc, t) * 0.8);
    if (head - tail < 1) continue;
    const n = Math.max(2, Math.ceil((head - tail) / SEG_DEG));
    const f = { center: arc.center, e1, e2 };
    for (let i = 0; i < n; i++) {
      const g0 = tail + ((head - tail) * i) / n, g1 = tail + ((head - tail) * (i + 1)) / n;
      // 越近弧头越亮、越宽
      const along = (i + 0.5) / n;
      const a = alpha * (0.25 + 0.75 * along ** 1.5);
      const w = line.w * (0.5 + 0.5 * along) * (1 - 0.4 * u);
      out.push({ a: crescentPoint(f, g0 * D2R, rGrow * line.r), b: crescentPoint(f, g1 * D2R, rGrow * line.r), w, color: SA_COLORS.rim, alpha: a, hot: 0.9 });
    }
  }
  return out;
};

/** 火星的出生表（弧头扫过的路上，外沿往外、顺着切线甩；暴击粒子 CRIT 的样子） */
export const slashArcSparkBirths = (arc: SlashArc): SparkBirth[] => {
  const n = arc.sparks ?? 24;
  if (n <= 0) return [];
  const [e1, e2] = arcBasis(arc);
  const nrm = vCross(e1, e2);
  const f = { center: arc.center, e1, e2 };
  const out: SparkBirth[] = [];
  for (let i = 0; i < n; i++) {
    const r = rngFor(arc.seed ?? 7, i);
    const tt = sweepSec(arc) * (i / n) * (0.85 + 0.3 * r());
    const ang = arcHeadDeg(arc, tt) * D2R;
    const rr = arc.radius * (0.9 + 0.12 * r());
    const p = crescentPoint(f, ang, rr);
    const radial = vNorm(vSub(p, arc.center));
    const tangent = vNorm(vCross(nrm, radial));
    const speed = 7 + 12 * r();
    let v = vAddScaled(vScale(tangent, speed), radial, 2 + 5 * r());
    v = vAddScaled(v, nrm, (r() - 0.5) * 6);
    out.push({ sec: arc.sec + tt, p, v });
  }
  return out;
};
const sparkCache = new WeakMap<SlashArc, SparkBirth[]>();
export const slashArcSparks = (arc: SlashArc, sec: number): GlowItem[] => {
  let births = sparkCache.get(arc);
  if (!births) sparkCache.set(arc, (births = slashArcSparkBirths(arc)));
  return sparkGlows(births, sec, { life: 0.4, drag: 6, gravity: 10, width: 0.02, intensity: arc.intensity ?? 1, seed: (arc.seed ?? 7) + 101 });
};

/** 照亮周围：灯跟着弧头走，扫的时候最亮，淡的时候跟着弧身透明度灭 */
export const slashArcLights = (arc: SlashArc, sec: number, peak = 9): FxLight[] => {
  const f = slashArcFrame(arc, sec);
  if (!f) return [];
  const t = sec - arc.sec;
  const flare = t <= sweepSec(arc) ? 1 : Math.exp(-(t - sweepSec(arc)) / 0.09);
  const at = crescentPoint(f, f.a1 * 0.7 + f.a0 * 0.3, f.rOut * 0.8);
  return [{ at, color: rgbHex(SA_COLORS.rim), intensity: peak * f.alpha * (0.35 + 0.65 * flare), distance: 6 + arc.radius * 2.5 }];
};

/** 三个刀尖点（出手、中途、收刀）定一道弧：过三点的圆、转向、扫角；radiusScale 把刀尖的圆放大（模组的环比刀长大得多） */
export const arcFromPoints = (
  sec: number,
  p0: V3,
  p1: V3,
  p2: V3,
  opts: Omit<SlashArc, 'sec' | 'center' | 'normal' | 'from' | 'sweepDeg' | 'radius'> & { radiusScale?: number; minRadius?: number } = {},
): SlashArc => {
  const a = vSub(p0, p2), b = vSub(p1, p2);
  const axb = vCross(a, b);
  const d = 2 * vDot(axb, axb);
  // 三点几乎共线：退成一道以 p1 为中点、半径取弦长的弧
  if (d < 1e-8) {
    const chord = vLen(vSub(p2, p0));
    const n = vNorm(vCross(vSub(p2, p0), [0, 0, 1]));
    return { sec, center: vSub(p1, vScale(n, chord)), normal: n, from: vNorm(vSub(p0, p1)), sweepDeg: 60, radius: Math.max(opts.minRadius ?? 0, chord * (opts.radiusScale ?? 1)), ...opts };
  }
  // 外接圆心：p2 + ((|a|² b − |b|² a) × (a × b)) / (2 |a × b|²)
  const term = vCross(vSub(vScale(b, vDot(a, a)), vScale(a, vDot(b, b))), axb);
  const center = vAdd(p2, vScale(term, 1 / d));
  const normal = vNorm(vCross(vSub(p1, p0), vSub(p2, p1)));
  const from = vNorm(vSub(p0, center));
  const e2 = vCross(normal, from);
  const q = vSub(p2, center);
  let sweep = Math.atan2(vDot(q, e2), vDot(q, from));
  if (sweep < 0) sweep += Math.PI * 2;
  const r = vLen(vSub(p0, center));
  return { sec, center, normal, from, sweepDeg: (sweep * 180) / Math.PI, radius: Math.max(opts.minRadius ?? 0, r * (opts.radiusScale ?? 1)), ...opts };
};
