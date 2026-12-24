// 冲击扭曲的时间模型（纯模块，段.ts、编排也能引）：命中瞬间一个折射球，随后扩成往外跑的冲击环；蓄力时往里收的环（implode）；音爆沿途的空气管子（tube）。
// 输出是「这一刻的透镜」：中心（场景坐标）、剖面（格）、幅度，画面层（冲击扭曲.tsx）投到屏幕上按像素偏移取样。
// 剖面：把冲击当一层透明的厚度 L(b) = bump((b − m)/h)，bump(x) = (1 − x²)²（|x| < 1），b 是到中心的距离（格）；画面往外推 s(b) = −amp·bump'(x) = 4·amp·x·(1 − x²)。
//   m = 0、h = 半径：实心的球（中间整块放大、边上压紧）；m = 环半径 − h、h 变小：一圈环（环上折射最强，环里恢复）。球到环是 m、h 连续变过去的。
//   中间放大 1/(1 − 4·amp/h) 倍，4·amp/h 到 1 画面就翻折。强度 1：球 amp = 0.065h（放大 1.35 倍、最多推 0.1h），环 0.09h（环上 1.56 倍），往里收的环 0.07h。
// 坐标：场景坐标（Z 朝上，格）；时间：秒，和画面用的秒同一个钟；开始时刻留 1e-6 秒容差（帧时刻相减的浮点误差，命中那一帧要算进去）。
// 亮边（rim）：古城黑底上光靠折射看不出球（暗的贴图挪一挪还是暗的），给了 rim 就在剖面外沿加一圈光（颜色 rimColor），跟着幅度一起褪；原片 6:47 那个透明球也有一圈亮边。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, easeInQuad, easeOutCubic, lerp } from '../../engine/core/数学.ts';

export type Shock = {
  /** 冲击中心（接触点） */
  at: V3;
  /** 命中时刻（秒） */
  sec: number;
  /** 冲击环最后跑到多大（格）：轻击 0.6、重击 3、爆炸 8 以上 */
  radius: number;
  /** 折射强度倍数，默认 1 */
  strength?: number;
  /** 折射球停几秒，默认 2/60 */
  sphereSec?: number;
  /** 球扩成环、跑到 radius 用几秒；不给按大小 0.1 + 0.03 × radius，夹在 0.12～0.4 */
  ringSec?: number;
  /** 折射球半径占 radius 的比例，默认 0.35 */
  sphereFrac?: number;
  /** 环跑开以后的半宽占 radius 的比例，默认 0.18 */
  ringFrac?: number;
  /** 色散，默认 0.12：蓝通道多偏这么多比例、红通道少偏，偏得越多的地方色边越宽 */
  chroma?: number;
  /** 命中瞬间的径向模糊：往中心方向糊开到中心距离的这个比例，默认 0；0.05～0.1 看得出 */
  blur?: number;
  /** 径向模糊几秒褪完，默认 4/60 */
  blurSec?: number;
  /** 往里收的环（蓄力时空气往里吸）：从 radius 缩到 radius × sphereFrac，用 ringSec，没有折射球那一下 */
  implode?: boolean;
  /** 亮边亮度（加在画面数值上，0～1），默认 0 */
  rim?: number;
  /** 亮边颜色 sRGB 0～1，默认偏冷的白 */
  rimColor?: readonly [number, number, number];
  /** 画面上最多多大：跑满（radius）时半径最多占画面高的这个比例，镜头贴得太近就整个透镜按比例缩（不给不限）。
   *  打中那一下用（打中计划.ts）：贴脸的镜头整屏都在透镜里，满屏色散 */
  maxScreen?: number;
};

/** 这一刻的透镜（单位格）：m、h 是剖面中心离冲击中心多远、半宽；amp 是往外推的幅度（最大推 1.54 × amp）；blur、blurRadius 见 Shock.blur；
 *  at、chroma、radius、maxScreen 照抄 Shock（画面层按 maxScreen 封顶）。
 *  用类造，不写字面量：maxScreen 有的冲击给、有的不给，同一处字面量里它从小数变成没有，渲染页的 V8 迁移样板对象时会崩（光片项.ts 同理） */
export class ShockLens {
  readonly at: V3;
  readonly m: number;
  readonly h: number;
  readonly amp: number;
  readonly chroma: number;
  readonly blur: number;
  readonly blurRadius: number;
  readonly rim: readonly [number, number, number];
  readonly radius: number;
  readonly maxScreen: number | undefined;
  constructor(s: Shock, m: number, h: number, amp: number, blur: number, blurRadius: number, rim: readonly [number, number, number]) {
    this.at = s.at;
    this.m = m;
    this.h = h;
    this.amp = amp;
    this.chroma = s.chroma ?? 0.12;
    this.blur = blur;
    this.blurRadius = blurRadius;
    this.rim = rim;
    this.radius = s.radius;
    this.maxScreen = s.maxScreen;
  }
}

/** 三档默认（at、sec 由调用方给）：轻击、重击、爆炸 */
export const shockPresets = {
  light: { radius: 0.6, strength: 1, chroma: 0.1, blur: 0.03 },
  heavy: { radius: 3, strength: 1, chroma: 0.12, blur: 0.045 },
  explosion: { radius: 8, strength: 1.1, chroma: 0.15, blur: 0.06, ringSec: 0.35 },
} as const satisfies Record<string, Omit<Shock, 'at' | 'sec'>>;

// 幅度占剖面半宽的比例（强度 1 时）：球、环、往里收的环、管子
const AMP_SPHERE = 0.065;
const AMP_RING = 0.09;
const AMP_IMPLODE = 0.07;
const AMP_TUBE = 0.08;
/** 开始时刻的容差（秒） */
export const START_EPS = 1e-6;

export const shockRingSec = (s: Shock) => s.ringSec ?? clamp(0.1 + 0.03 * s.radius, 0.12, 0.4);
/** 这个冲击画到几秒为止（不含） */
export const shockEndSec = (s: Shock) => s.sec + (s.implode ? 0 : (s.sphereSec ?? 2 / 60)) + shockRingSec(s);

const RIM_COLOR = [0.85, 0.93, 1] as const;
/** 亮边：rimColor × rim × k（k 是这一刻幅度占满幅的比例） */
const rimOf = (s: Shock, k: number): readonly [number, number, number] => {
  const r = (s.rim ?? 0) * k;
  const c = s.rimColor ?? RIM_COLOR;
  return [c[0] * r, c[1] * r, c[2] * r];
};

export const shockLensAt = (s: Shock, sec: number): ShockLens | null => {
  if (sec - s.sec < -START_EPS || sec >= shockEndSec(s)) return null;
  const tau = Math.max(0, sec - s.sec);
  const strength = s.strength ?? 1;
  const sphereFrac = s.sphereFrac ?? 0.35;
  const ringSec = shockRingSec(s);
  if (s.implode) {
    const u = tau / ringSec;
    const rho = lerp(s.radius, s.radius * sphereFrac, easeInQuad(u));
    const h = Math.max(1e-3, rho * 0.3);
    const k = Math.sin(Math.PI * u);
    return new ShockLens(s, rho - h, h, strength * AMP_IMPLODE * h * k, 0, 0, rimOf(s, k));
  }
  const blurSec = s.blurSec ?? 4 / 60;
  const blur = s.blur && tau < blurSec ? s.blur * (1 - tau / blurSec) ** 2 : 0;
  const blurRadius = s.radius * 1.5;
  const sphereSec = s.sphereSec ?? 2 / 60;
  const sphereRadius = s.radius * sphereFrac;
  if (tau < sphereSec) {
    // 折射球停着的这一下也往外鼓一点
    const rho = sphereRadius * lerp(0.8, 1, tau / sphereSec);
    return new ShockLens(s, 0, rho, strength * AMP_SPHERE * rho, blur, blurRadius, rimOf(s, 1));
  }
  const u = (tau - sphereSec) / ringSec;
  const rho = lerp(sphereRadius, s.radius, easeOutCubic(u));
  const h = Math.min(rho, lerp(sphereRadius, s.radius * (s.ringFrac ?? 0.18), easeOutCubic(clamp01(u * 2))));
  // 球变成环的头 1/3 里幅度比例从球的过渡到环的，接得上
  const k = lerp(AMP_SPHERE, AMP_RING, easeOutCubic(clamp01(u * 3)));
  return new ShockLens(s, rho - h, h, strength * k * h * (1 - u) ** 1.5, blur, blurRadius, rimOf(s, (1 - u) ** 1.5));
};

/** 一串冲击在这一秒画得出的透镜 */
export const shockLensesAt = (shocks: readonly Shock[], sec: number): ShockLens[] => shocks.flatMap((s) => shockLensAt(s, sec) ?? []);

/** 沿直线跑的空气管子（音爆）：波前从 from 出发、按 speed 往 to 跑，跑过的地方鼓成一根透明的棍子，decaySec 秒后恢复 */
export type ShockTube = {
  from: V3;
  to: V3;
  /** 波前离开 from 的时刻（秒） */
  startSec: number;
  /** 波前速度（格/秒） */
  speed: number;
  /** 管子半宽（格），默认 0.9 */
  halfWidth?: number;
  strength?: number;
  /** 默认 0.12 */
  chroma?: number;
  /** 波前过去以后几秒恢复，默认 0.35 */
  decaySec?: number;
};

/** 这一刻管子还鼓着的那一截：from、to 两头的幅度（格），中间按长度线性插（幅度随波前过去的秒数线性褪，沿管子本来就是线性的） */
export type TubeLens = { from: V3; to: V3; h: number; ampFrom: number; ampTo: number; chroma: number };

export const tubeLensAt = (t: ShockTube, sec: number): TubeLens | null => {
  if (sec - t.startSec < -START_EPS) return null;
  const tau = Math.max(0, sec - t.startSec);
  const delta: V3 = [t.to[0] - t.from[0], t.to[1] - t.from[1], t.to[2] - t.from[2]];
  const length = Math.hypot(...delta);
  if (length < 1e-6) return null;
  const decaySec = t.decaySec ?? 0.35;
  const head = Math.min(length, tau * t.speed);
  const tail = Math.max(0, (tau - decaySec) * t.speed);
  if (tail >= head) return null;
  const h = t.halfWidth ?? 0.9;
  const amp0 = (t.strength ?? 1) * AMP_TUBE * h;
  const ampAt = (dist: number) => amp0 * clamp01(1 - (tau - dist / t.speed) / decaySec);
  const pointAt = (dist: number): V3 => [t.from[0] + (delta[0] * dist) / length, t.from[1] + (delta[1] * dist) / length, t.from[2] + (delta[2] * dist) / length];
  return { from: pointAt(tail), to: pointAt(head), h, ampFrom: ampAt(tail), ampTo: ampAt(head), chroma: t.chroma ?? 0.12 };
};
