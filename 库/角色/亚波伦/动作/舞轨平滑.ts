// 结算舞的真人跟踪轨 → 处处二阶连续（C2）的曲线，按任意时刻取值（成片 60 fps）。纯数学，不 import three。
// 不用 engine 的 sample()：它在相邻斜率异号或为 0 时切线取 0，跟踪数据的每个小起伏、每个整数平台都让动作顿一下，关键帧处加速度也断；
// 逐帧手臂原来在 30 fps 两行之间线性插，速度每 1/30 秒断一次。
import { smoothstep01 } from '@engine/core/数学.ts';

/** 自然三次样条（两端二阶导为 0）：xs 严格递增，返回取值函数；xs 两端以外取端点值 */
export const naturalSpline = (xs: readonly number[], ys: readonly number[]): ((x: number) => number) => {
  const n = xs.length - 1;
  if (n < 1) return () => ys[0]!;
  const h = Array.from({ length: n }, (_, i) => xs[i + 1]! - xs[i]!);
  // 内点的二阶导：三对角方程，追赶法
  const second = new Float64Array(n + 1), diag = new Float64Array(n + 1), rhs = new Float64Array(n + 1);
  for (let i = 1; i < n; i++) {
    diag[i] = 2 * (h[i - 1]! + h[i]!);
    rhs[i] = 6 * ((ys[i + 1]! - ys[i]!) / h[i]! - (ys[i]! - ys[i - 1]!) / h[i - 1]!);
    if (i > 1) {
      const ratio = h[i - 1]! / diag[i - 1]!;
      diag[i] -= ratio * h[i - 1]!;
      rhs[i] -= ratio * rhs[i - 1]!;
    }
  }
  for (let i = n - 1; i >= 1; i--) second[i] = (rhs[i]! - (i < n - 1 ? h[i]! * second[i + 1]! : 0)) / diag[i]!;
  return (x: number) => {
    if (x <= xs[0]!) return ys[0]!;
    if (x >= xs[n]!) return ys[n]!;
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid]! <= x) lo = mid;
      else hi = mid;
    }
    const span = h[lo]!, a = (xs[lo + 1]! - x) / span, b = 1 - a;
    return a * ys[lo]! + b * ys[lo + 1]! + ((a * a * a - a) * second[lo]! + (b * b * b - b) * second[lo + 1]!) * span * span / 6;
  };
};

/** 等间隔样本的变宽高斯平滑：第 i 个样本用宽 widths[i]（以样本间隔计）。权重归一，结果不冲出样本范围；两头不补样本，零相位 */
export const gaussianSmooth = (ys: readonly number[], widths: readonly number[]): number[] =>
  ys.map((_, i) => {
    const width = widths[i]!, reach = Math.ceil(3 * width);
    let sum = 0, weight = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(ys.length - 1, i + reach); j++) {
      const w = Math.exp(-0.5 * ((j - i) / width) ** 2);
      sum += w * ys[j]!;
      weight += w;
    }
    return sum / weight;
  });

export type Dir = readonly [number, number, number];
const unitDir = ([x, y, z]: Dir): Dir => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const stepDeg = (a: Dir, b: Dir) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;

export type DirectionSmoothing = {
  /** 慢处（定住、慢漂）和快处（甩手、点拍）的高斯宽，以帧计 */
  slowWidth: number; fastWidth: number;
  /** 前后 reach 帧内最大的单帧转角（度）：slowDeg 以下按慢处、fastDeg 以上按快处，中间平滑过渡 */
  slowDeg: number; fastDeg: number; reach: number;
};

/**
 * 逐帧方向轨（下标 = 帧号，单位向量）→ 按帧号（可带小数）取方向的 C2 曲线：stale 的帧当缺测，用其余帧过的自然样条补上；
 * 再按局部角速度变宽平滑（慢处抹掉跟踪抖动，快处几乎不动，点拍照样干脆）；最后三个分量各过一条自然样条，取值归一。
 */
export const directionTrack = (dirs: readonly Dir[], stale: readonly boolean[], o: DirectionSmoothing): ((frame: number) => Dir) => {
  const frames = dirs.map((_, frame) => frame), kept = frames.filter(frame => !stale[frame]);
  const filled = [0, 1, 2].map(axis => {
    const curve = naturalSpline(kept, kept.map(frame => dirs[frame]![axis]!));
    return frames.map(frame => stale[frame] ? curve(frame) : dirs[frame]![axis]!);
  });
  const unit = frames.map(frame => unitDir([filled[0]![frame]!, filled[1]![frame]!, filled[2]![frame]!]));
  const steps = unit.slice(1).map((dir, frame) => stepDeg(unit[frame]!, dir));
  const widths = frames.map(frame => {
    const near = Math.max(0, ...steps.slice(Math.max(0, frame - o.reach), frame + o.reach));
    return o.slowWidth + (o.fastWidth - o.slowWidth) * smoothstep01((near - o.slowDeg) / (o.fastDeg - o.slowDeg));
  });
  const blurred = [0, 1, 2].map(axis => gaussianSmooth(unit.map(dir => dir[axis]!), widths));
  const smoothed = frames.map(frame => unitDir([blurred[0]![frame]!, blurred[1]![frame]!, blurred[2]![frame]!]));
  const curves = [0, 1, 2].map(axis => naturalSpline(frames, smoothed.map(dir => dir[axis]!)));
  return (frame: number) => unitDir([curves[0]!(frame), curves[1]!(frame), curves[2]!(frame)]);
};
