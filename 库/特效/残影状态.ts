// 残影取哪几个时刻、多透明（纯模块，段.ts、编排也能引）。画法在 残影.tsx。
// 每个残影是前 lag 秒那一刻的角色；越老越淡（最新的 opacity，往后按个数线性降到 opacity / 个数）。
// 给了 position（角色根的位置，场景坐标）就按那一刻的速度（格/秒，差 1/60 秒）判断：低于 minSpeed 不画、到 fullSpeed 画满；离本体不到 minGap 格的也不画（叠在身上像穿模）。
import { smoothstep } from '../../engine/core/数学.ts';

export type AfterimageOptions = {
  sec: number;
  /** 往前几秒，默认 2/60、4/60、6/60、8/60、10/60 */
  lags?: readonly number[];
  position?: (t: number) => readonly number[];
  /** 格/秒，默认 8 */
  minSpeed?: number;
  /** 格/秒，默认 16 */
  fullSpeed?: number;
  /** 最新那个残影的不透明度，默认 0.45 */
  opacity?: number;
  /** 格，默认 0.5（约一个身子宽：再近就叠在身上，停下来那一下像穿模） */
  minGap?: number;
};
/** slot 是 lags 里的序号（0 = 最新），t 是那个残影的时刻 */
export type AfterimageSlot = { slot: number; t: number; alpha: number };

export const defaultAfterimageLags: readonly number[] = [2, 4, 6, 8, 10].map((n) => n / 60);

const speedAt = (position: (t: number) => readonly number[], t: number) => {
  const a = position(t - 1 / 60);
  const b = position(t);
  return Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!) * 60;
};

export const afterimageSlots = (o: AfterimageOptions): AfterimageSlot[] => {
  const lags = o.lags ?? defaultAfterimageLags;
  const opacity = o.opacity ?? 0.45;
  const [lo, hi] = [o.minSpeed ?? 8, o.fullSpeed ?? 16];
  const minGap = o.minGap ?? 0.5;
  const now = o.position?.(o.sec);
  const out: AfterimageSlot[] = [];
  lags.forEach((lag, slot) => {
    const t = o.sec - lag;
    let alpha = opacity * (1 - slot / lags.length);
    if (o.position && now) {
      const p = o.position(t);
      if (Math.hypot(p[0]! - now[0]!, p[1]! - now[1]!, p[2]! - now[2]!) < minGap) return;
      alpha *= smoothstep(lo, Math.max(hi, lo + 1e-6), speedAt(o.position, t));
    }
    if (alpha > 0.01) out.push({ slot, t, alpha });
  });
  return out;
};
