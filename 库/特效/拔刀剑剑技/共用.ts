// 拔刀剑剑技各招共用的小件（纯模块，不引 react、three）：向量、平面基、配色、按种子的随机、火星（暴击粒子那种往外甩、越飞越慢的亮线）、亮线两层画法。
// 坐标：场景坐标（Z 朝上，格）；时间：秒。所有随机都按「种子 + 序号」算，粒子是出生时刻、初速的纯函数，任意一帧单独算结果一样，相邻帧连续。
// 配色：拔刀剑刀光默认色 0x3333FF（EntitySlashEffect / EntityDrive / 幻影剑的 COLOR 默认值），斩击环四层是 刀色 × 2 + 0x404040 芯 + 0x222222 风（SlashEffectRenderer），
//   加起来是白芯、蓝边；画在古城黑底上蓝得发暗，所以芯、边往白青拉（原片 0:43 月牙刀光是白芯青边）。
import type { V3 } from '../../../engine/core/坐标.ts';
import { clamp01, mulberry32 } from '../../../engine/core/数学.ts';
import type { GlowItem, Rgb } from '../命中火花状态.ts';

export const TICK = 1 / 20;

export const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vScale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const vAddScaled = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const vDot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vCross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vLen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const vNorm = (a: V3): V3 => {
  const l = vLen(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
};
export const vDist = (a: V3, b: V3) => vLen(vSub(a, b));
/** 绕单位轴 axis 转 ang 弧度（罗德里格斯） */
export const vRotate = (v: V3, axis: V3, ang: number): V3 => {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = vCross(axis, v);
  const d = vDot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
};
/** 冲过头再回来的缓动（撑开、弹出用）：0 → 1，中途冲到约 1.1 */
export const easeOutBack = (x: number) => {
  const t = clamp01(x) - 1;
  return 1 + t * t * (2.70158 * t + 1.70158);
};
/** 和单位向量 n 垂直的一对单位向量（n、e1、e2 右手） */
export const basisOf = (n: V3): [V3, V3] => {
  const up: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = vNorm(vCross(up, n));
  return [e1, vCross(n, e1)];
};
/** 球面上均匀的一点（单位向量） */
export const unitOnSphere = (r: () => number): V3 => {
  const z = r() * 2 - 1;
  const a = r() * Math.PI * 2;
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), s * Math.sin(a), z];
};
/** 种子 + 序号 → 独立的随机数流（同 seed、i 每次一样） */
export const rngFor = (seed: number, i: number) => mulberry32((seed * 7919 + i * 104729 + 17) >>> 0);

/** 剑技的几档颜色（sRGB 0～1）：芯近白、边白青、身子刀蓝、深处拔刀剑原色 */
export const SA_COLORS = {
  core: [1, 1, 1] as Rgb,
  rim: [0.84, 0.93, 1] as Rgb,
  body: [0.42, 0.68, 1] as Rgb,
  deep: [0.2, 0.2, 1] as Rgb,
  /** 次元斩外球的补色（JudgementCutRenderer：HSB(刀色色相 + 0.5, 饱和度, 亮度 0.2)），减在画面上把那团空间压暗压蓝 */
  jcSubtract: [0.2, 0.2, 0.04] as Rgb,
  spark: [0.86, 0.94, 1] as Rgb,
} as const;
export const rgbHex = (c: Rgb) => '#' + c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');

/** 一条两层的亮线：宽的淡晕 + 细的白芯（光片没有泛光层，晕自己画）。w 是芯的半宽（格） */
export const glowLine = (a: V3, b: V3, w: number, color: Rgb, alpha: number, halo = 4, haloAlpha = 0.28): GlowItem[] =>
  alpha <= 0.002
    ? []
    : [
        { a, b, w: w * halo, color, alpha: alpha * haloAlpha },
        { a, b, w, color, alpha, hot: 0.85 },
      ];

// ======================= 火星 =======================
/** 一串火星：从出生点按初速往外甩、按阻力减速、带一点重力，画成「这一刻的位置 → 往回一小截」的亮线（越慢越短）。
 *  births：每颗的出生时刻、位置、初速（格/秒）；寿命按种子在 [life*0.6, life] 里取。 */
export type SparkBirth = { sec: number; p: V3; v: V3 };
export type SparkStyle = {
  /** 寿命上限（秒），默认 0.35 */
  life?: number;
  /** 阻力（1/秒）：速度 × e^(−drag·t)，默认 7 */
  drag?: number;
  /** 往下的加速度（格/秒²），默认 9 */
  gravity?: number;
  /** 亮线半宽（格），默认 0.022 */
  width?: number;
  /** 拖尾长度 = 速度 × 这么多秒，默认 0.03 */
  streakSec?: number;
  color?: Rgb;
  /** 亮度倍数，默认 1 */
  intensity?: number;
  seed?: number;
};
/** 速度阻力 + 重力下 t 秒后的位置（闭式） */
export const sparkPos = (p: V3, v: V3, t: number, drag: number, g: number): V3 => {
  const k = drag > 1e-6 ? (1 - Math.exp(-drag * t)) / drag : t;
  // 重力也受阻力：z 方向 v_z(t) = (v_z0 + g/drag)·e^(−drag t) − g/drag
  const gz = drag > 1e-6 ? (g / drag) * (t - k) : 0.5 * g * t * t;
  return [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k - gz];
};
export const sparkVel = (v: V3, t: number, drag: number, g: number): V3 => {
  const e = Math.exp(-drag * t);
  const gTerm = drag > 1e-6 ? (g / drag) * (1 - e) : g * t;
  return [v[0] * e, v[1] * e, v[2] * e - gTerm];
};
export const sparkGlows = (births: readonly SparkBirth[], sec: number, style: SparkStyle = {}): GlowItem[] => {
  const life = style.life ?? 0.35, drag = style.drag ?? 7, g = style.gravity ?? 9, w = style.width ?? 0.022;
  const streak = style.streakSec ?? 0.03, color = style.color ?? SA_COLORS.spark, k = style.intensity ?? 1, seed = style.seed ?? 1;
  const out: GlowItem[] = [];
  births.forEach((b, i) => {
    const t = sec - b.sec;
    if (t < 0) return;
    const r = rngFor(seed, i);
    const myLife = life * (0.6 + 0.4 * r());
    if (t >= myLife) return;
    const u = t / myLife;
    const head = sparkPos(b.p, b.v, t, drag, g);
    const vel = sparkVel(b.v, t, drag, g);
    const tail = vAddScaled(head, vel, -streak);
    // 出生那一下最亮，后面按 (1 − u)² 褪；越细越暗（远看不闪）
    const a = k * (1 - u) * (1 - u) * (0.7 + 0.3 * r());
    out.push({ a: tail, b: head, w: w * (1 - 0.5 * u), color, alpha: a, hot: 0.7 });
  });
  return out;
};
