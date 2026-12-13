// 月壳的刻度以整个月面边长 1.64 为单位。沿用月壳自己的照明、碎片与折射，仅在主裂的故事秒切换最后一道黑白后期。
import type { InvertState } from '@库/特效/打中计划.ts';

export function moonInk(age: number, frames: 0 | 1 | 2 = 2): InvertState | null {
  const frame = Math.floor(age * 60 + 1e-6);
  if (frame < 0 || frame >= frames) return null;
  return frame === 0 ? { mode: 'invert', threshold: .32 } : { mode: 'threshold', threshold: .65 };
}
