// 走位的小工具（纯函数）：关键点连成的位置轨、朝向。时间是场里的秒（和《雨爱》同一个钟），坐标是场景坐标（x 东、y 北、z 上）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';

/** dash 两三帧加到全速、到位急刹；fling 一下甩出去、越飞越慢；drop 越落越快 */
export type MoveEase = 'dash' | 'linear' | 'smooth' | 'fling' | 'drop';
const dash = (x: number) => {
  const a = 0.14, b = 0.2, v = 1 / (1 - a / 2 - b / 2);
  return x < a ? (v * x * x) / (2 * a) : x > 1 - b ? 1 - (v * (1 - x) ** 2) / (2 * b) : v * (x - a / 2);
};
const eases: Record<MoveEase, (x: number) => number> = { dash, linear: (x) => x, smooth: smoothstep01, fling: easeOutCubic, drop: (x) => x * x };

export type MoveKey = {
  t: number;
  p: V3;
  /** 从上一点到这一点怎么走，默认 dash */
  ease?: MoveEase;
  /** 路上往上拱多高（抛物线，格） */
  hop?: number;
  /** 路上往左拐多远（弧线，格；负的往右） */
  bow?: number;
  /** 直接出现在这一点，不走过去（瞬移、换场） */
  cut?: boolean;
};
export const moveTrack = (keys: readonly MoveKey[]) => {
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`走位没按时间排：第 ${i} 点（${keys[i]!.t} 秒）`);
  return (t: number): V3 => {
    let i = 0;
    while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
    const a = keys[i]!, b = keys[i + 1];
    if (!b || t <= a.t || b.cut) return a.p;
    const x = clamp01((t - a.t) / (b.t - a.t)), k = eases[b.ease ?? 'dash'](x), arch = 4 * k * (1 - k);
    const [dx, dy] = [b.p[0] - a.p[0], b.p[1] - a.p[1]], n = Math.hypot(dx, dy) || 1, bow = (b.bow ?? 0) * arch;
    return [lerp(a.p[0], b.p[0], k) - (dy / n) * bow, lerp(a.p[1], b.p[1], k) + (dx / n) * bow, lerp(a.p[2], b.p[2], k) + (b.hop ?? 0) * arch];
  };
};
export type PosAt = (t: number) => V3;
export const velocity = (at: PosAt, t: number, h = 1 / 90): V3 => {
  const a = at(t - h), b = at(t + h);
  return [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h), (b[2] - a[2]) / (2 * h)];
};
/** 面朝 (dx, dy) 的朝向（度，0 朝北、正 = 往左转） */
export const headingOf = (dx: number, dy: number) => (Math.atan2(-dx, dy) * 180) / Math.PI;
/** 朝向：跑得快时顺着跑，慢下来就转向对手；前后各看一小段取平均，不会一帧转过去。cuts 是瞬移的时刻，不跨过去看；locked 这几段里不管跑多快都面朝对手 */
export const facing = (at: PosAt, target: PosAt, cuts: readonly number[] = [], { locked = [], span = 0.09 }: { locked?: readonly (readonly [number, number])[]; span?: number } = {}) => (t: number): number => {
  let [x, y] = [0, 0];
  for (let i = -4; i <= 4; i++) {
    const s = t + (i / 4) * span;
    if (cuts.some((c) => (c > t && c <= s) || (c <= t && c > s))) continue;
    const v = velocity(at, s), p = at(s), q = target(s), speed = Math.hypot(v[0], v[1]), w = locked.some(([a, z]) => s >= a && s < z) ? 0 : smoothstep01(clamp01((speed - 7) / 9));
    const [tx, ty] = [q[0] - p[0], q[1] - p[1]], d = Math.hypot(tx, ty) || 1;
    x += w * (v[0] / (speed || 1)) + (1 - w) * (tx / d);
    y += w * (v[1] / (speed || 1)) + (1 - w) * (ty / d);
  }
  return headingOf(x, y);
};
