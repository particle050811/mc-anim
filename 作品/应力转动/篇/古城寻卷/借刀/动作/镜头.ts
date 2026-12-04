// 古城借刀各段镜头的共用写法（纯函数，返回「段内秒 → Cam」）：两点推拉、跟拍、绕拍、过肩、甩镜、通用平滑与震屏收敛。
// 底座原语在 engine/core/机位.ts（场景坐标，Z 朝上）。
import type { V3 } from '@engine/core/坐标.ts';
import { lerpRig, smoothCam, smoothPoint, type Cam, type SmoothCamOptions } from '@engine/core/机位.ts';
import { lerp, rad, smootherstep01 } from '@engine/core/数学.ts';
import { impactDurationSec, type Impact } from '@库/特效/震屏.ts';
import { add3, norm3, scale3, sub3, win } from './关键帧.ts';

type CamFn = (t: number) => Cam;

/**
 * 两点推拉：[t0, t1] 里机位、视线、焦距从头一组平滑走到后一组。
 * 用五次缓动（起止速度与加速度皆为 0）+ 视线球面插值 + 对数焦距，避免大角度推拉时角加速度突变或变焦不匀。
 */
export const dollyShot = (t0: number, t1: number, from: Cam, to: Omit<Cam, 'lens'> & { lens?: number }): CamFn => {
  const dst: Cam = { ...to, lens: to.lens ?? from.lens };
  return (t) => lerpRig(from, dst, smootherstep01(win(t, t0, t1)), { rotInterp: '球面', lensMode: '对数' });
};

/** 固定机位球面甩镜：[t0, t1] 内用五次缓动沿大圆将视线从 fromTgt 顺滑转到 toTgt，杜绝近距线性插看点引起的角加速度爆炸 */
export const whipShot = (t0: number, t1: number, pos: V3, fromTgt: V3, toTgt: V3, lens: number): CamFn =>
  dollyShot(t0, t1, { pos, tgt: fromTgt, lens }, { pos, tgt: toTgt, lens });

/**
 * 带势云台推拉/摇镜：在 [t0, t1] 内按 `lerp(u, smootherstep01(u), ease)`（默认 ease = 0.25）沿大圆平移转向、对数变焦。
 * 适合 0.2～0.6 秒高速动作短镜，保留自然切入/切出云台惯性，消除五次缓动在极短时窗内「0→猛冲→急刹」带来的高角加速度与顿挫感。
 */
export const glideShot = (t0: number, t1: number, from: Cam, to: Omit<Cam, 'lens'> & { lens?: number }, ease = 0.25): CamFn => {
  const dst: Cam = { ...to, lens: to.lens ?? from.lens };
  return (t) => {
    const u = win(t, t0, t1);
    return lerpRig(from, dst, lerp(u, smootherstep01(u), ease), { rotInterp: '球面', lensMode: '对数' });
  };
};

export type TrackShotOptions = {
  /** 水平跟拍滤波窗宽（秒），默认 0.085；传 0 关闭平滑 */
  sigmaSec?: number;
  /** 竖直跟拍滤波窗宽（秒），默认 0.15（滤除跑跳步频上下颠簸） */
  zSigmaSec?: number;
  /** 看点滤波窗宽（秒），默认 0.09 */
  lookSigmaSec?: number;
  minSec?: number;
  maxSec?: number;
};

/**
 * 跟拍：机位 = 平滑后的目标点 + 偏移，看点 = 平滑后的目标点 + 看前方；lag 秒让机位带惯性。
 * 默认对目标轨做高斯低通平滑，滤掉跑跳步频的上下起伏与急停折角，保持快打镜头「快而稳」。
 */
export const trackShot = (subject: (t: number) => V3, offset: V3 | ((t: number) => V3), look: V3, lens: number, lag = 0, options: TrackShotOptions = {}): CamFn => {
  const posOpts = { sigmaSec: options.sigmaSec ?? 0.085, zSigmaSec: options.zSigmaSec ?? 0.15, minSec: options.minSec, maxSec: options.maxSec };
  const lookOpts = { sigmaSec: options.lookSigmaSec ?? 0.09, zSigmaSec: options.zSigmaSec ?? 0.15, minSec: options.minSec, maxSec: options.maxSec };
  return (t) => {
    const p = smoothPoint(subject, t - lag, posOpts);
    const q = smoothPoint(subject, t, lookOpts);
    const off = typeof offset === 'function' ? smoothPoint(offset, t, posOpts) : offset;
    return { pos: add3(p, off), tgt: add3(q, look), lens };
  };
};

export type OrbitShotOptions = {
  /** 动态圆心的水平滤波窗宽（秒），默认 0.09 */
  sigmaSec?: number;
  /** 动态圆心的竖直滤波窗宽（秒），默认 0.15 */
  zSigmaSec?: number;
};

/** 绕拍：绕 center 转，半径、离 center 的高差、方位角（度，0 = 场景 +X，逆时针）用五次缓动平滑过渡；动态圆心默认低通平滑避免折角 */
export const orbitShot = (t0: number, t1: number, center: V3 | ((t: number) => V3), r: [number, number], h: [number, number], deg: [number, number], lens: number, lookUp = 0, options: OrbitShotOptions = {}): CamFn => {
  const cOpts = { sigmaSec: options.sigmaSec ?? 0.09, zSigmaSec: options.zSigmaSec ?? 0.15, minSec: t0, maxSec: t1 };
  return (t) => {
    const k = smootherstep01(win(t, t0, t1));
    const c = typeof center === 'function' ? smoothPoint(center, t, cOpts) : center;
    const a = rad(lerp(deg[0], deg[1], k));
    const rr = lerp(r[0], r[1], k);
    return { pos: [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, c[2] + lerp(h[0], h[1], k)], tgt: [c[0], c[1], c[2] + lookUp], lens };
  };
};

/**
 * 过肩：站在 who 身后（朝向 yaw 的反方向）back 米、偏右 side 米（负 = 偏左）、比脚底高 up 米，看 at。
 * yaw 同 FigurePose（度，0 = 场景 +Y，正 = 往左转）
 */
export const overShoulder = (who: V3, yaw: number, at: V3, back: number, side: number, up: number, lens: number): Cam => {
  const f: V3 = [-Math.sin(rad(yaw)), Math.cos(rad(yaw)), 0];
  const right: V3 = [f[1], -f[0], 0];
  return { pos: add3(add3(add3(who, scale3(f, -back)), scale3(right, side)), [0, 0, up]), tgt: at, lens };
};

/** 沿着飞行物看：机位在它身后 back 米、上方 up 米、侧边 side 米（按飞行方向算右边），看它前方 ahead 米 */
export const chaseShot = (p: V3, dir: V3, back: number, up: number, side: number, ahead: number, lens: number): Cam => {
  const d = norm3(dir);
  const right = norm3([d[1], -d[0], 0]);
  return { pos: add3(add3(add3(p, scale3(d, -back)), [0, 0, up]), scale3(right, side)), tgt: add3(p, scale3(d, ahead)), lens };
};

/** 两个机位函数在 [t0, t1] 里平滑过渡（一镜里换跟法，不切）：五次缓动 + 球面视线 + 对数焦距 */
export const blendShots = (a: CamFn, b: CamFn, t0: number, t1: number): CamFn => (t) => {
  const k = smootherstep01(win(t, t0, t1));
  if (k <= 0) return a(t);
  if (k >= 1) return b(t);
  return lerpRig(a(t), b(t), k, { rotInterp: '球面', lensMode: '对数' });
};

/**
 * 通用镜头平滑包装：把任意自定义 (t) => Cam 在 [t0, t1] 内经确定性高斯低通滤波平滑位置、视线方向与焦距。
 * 采用线性/大圆趋势外推边界，既彻底抹平折角、急刹、步频上下颠簸，又不拖慢高速镜头、不改变镜头起止构图。
 */
export const smoothShot = (t0: number, t1: number, rawCam: CamFn, options: SmoothCamOptions = {}): CamFn => {
  const minSec = options.minSec ?? (t0 >= 0 ? t0 : 0);
  const maxSec = options.maxSec ?? (t1 < 60 ? t1 : undefined);
  const opts: SmoothCamOptions = {
    posSigmaSec: 0.08,
    posZSigmaSec: 0.13,
    dirSigmaSec: 0.09,
    lensSigmaSec: 0.08,
    minSec,
    maxSec,
    boundary: 'extrapolate',
    ...options,
  };
  return (t) => smoothCam(rawCam, t, opts);
};

/**
 * 古城借刀专用震屏收敛（不改动 库/特效/震屏.ts 本体与其他作品）：
 * 1. 同刻（< 15ms）由 hits 与 env 双份发出的冲击合并取强，避免同一击双倍叠加；
 * 2. 将默认 22Hz 贴奈奎斯特的高频抽搐压低到 <= 11Hz 的沉稳电影顿震，并将拖尾时长收敛到 <= 0.24s，避免多击连叠让战斗大半帧都在颤；
 * 3. 幅度与滚转角做 tanh 软封顶，保留受击顿感而不把运镜抖散。
 */
export const tameShakeImpacts = (impacts: readonly Impact[]): Impact[] => {
  if (!impacts.length) return [];
  const sorted = [...impacts].sort((a, b) => a.sec - b.sec);
  const merged: Impact[] = [];
  for (const im of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(im.sec - prev.sec) < 0.015) {
      if (im.strength > prev.strength) merged[merged.length - 1] = im;
      continue;
    }
    merged.push(im);
  }
  return merged.map((im) => {
    const strength = 0.011 * Math.tanh(im.strength / 0.016);
    const durationSec = Math.min(impactDurationSec(im), 0.24);
    const freq = Math.min(im.freq ?? 22, 10.5);
    const rollDeg = Math.min(im.rollDeg ?? im.strength * 40, 0.35);
    return { ...im, strength, durationSec, freq, rollDeg };
  });
};

/** 方向（单位向量）：from → to */
export const dirOf = (from: V3, to: V3): V3 => norm3(sub3(to, from));
