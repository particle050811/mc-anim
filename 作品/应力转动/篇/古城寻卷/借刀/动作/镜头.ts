// 古城借刀各段镜头的几种写法（纯函数，返回「段内秒 → Cam」）：两点推拉、跟拍、绕拍、过肩。Cam 见 engine/core/机位.ts（场景坐标，Z 朝上）。
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';
import { lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { add3, lerpV, norm3, scale3, sub3, win } from './关键帧.ts';

type CamFn = (t: number) => Cam;
const mix = (a: V3, b: V3, k: number) => lerpV(a, b, k) as V3;

/** 两点推拉：[t0, t1] 里机位、看点、焦距从头一组平滑走到后一组 */
export const dollyShot = (t0: number, t1: number, from: { pos: V3; tgt: V3; lens: number }, to: { pos: V3; tgt: V3; lens?: number }): CamFn => (t) => {
  const k = smoothstep01(win(t, t0, t1));
  return { pos: mix(from.pos, to.pos, k), tgt: mix(from.tgt, to.tgt, k), lens: lerp(from.lens, to.lens ?? from.lens, k) };
};

/** 跟拍：机位 = 目标点 + 偏移（偏移可随时间变），看点 = 目标点 + 看前方；lag 秒让机位慢半拍（跟得有惯性） */
export const trackShot = (subject: (t: number) => V3, offset: V3 | ((t: number) => V3), look: V3, lens: number, lag = 0): CamFn => (t) => {
  const p = subject(t - lag);
  const q = subject(t);
  const off = typeof offset === 'function' ? offset(t) : offset;
  return { pos: add3(p, off), tgt: add3(q, look), lens };
};

/** 绕拍：绕 center 转，半径、离 center 的高差、方位角（度，0 = 场景 +X，逆时针）都从头走到尾 */
export const orbitShot = (t0: number, t1: number, center: V3 | ((t: number) => V3), r: [number, number], h: [number, number], deg: [number, number], lens: number, lookUp = 0): CamFn => (t) => {
  const k = smoothstep01(win(t, t0, t1));
  const c = typeof center === 'function' ? center(t) : center;
  const a = rad(lerp(deg[0], deg[1], k));
  const rr = lerp(r[0], r[1], k);
  return { pos: [c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr, c[2] + lerp(h[0], h[1], k)], tgt: [c[0], c[1], c[2] + lookUp], lens };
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

/** 两个机位函数在 [t0, t1] 里平滑过渡（一镜里换跟法，不切） */
export const blendShots = (a: CamFn, b: CamFn, t0: number, t1: number): CamFn => (t) => {
  const k = smoothstep01(win(t, t0, t1));
  if (k <= 0) return a(t);
  if (k >= 1) return b(t);
  const ca = a(t);
  const cb = b(t);
  return { pos: mix(ca.pos, cb.pos, k), tgt: mix(ca.tgt, cb.tgt, k), lens: lerp(ca.lens, cb.lens, k) };
};

/** 方向（单位向量）：from → to */
export const dirOf = (from: V3, to: V3): V3 => norm3(sub3(to, from));
