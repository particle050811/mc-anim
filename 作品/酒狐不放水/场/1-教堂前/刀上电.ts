// 双刀上缠的电：刀根到刀尖折几折，每秒换三十次形状（纯函数）。
import type { V3 } from '@engine/core/坐标.ts';
import { lerpV, mulberry32 } from '@engine/core/数学.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';

export const bladeSpark = (root: V3, tip: V3, t: number, color: Rgb, strength: number): GlowItem[] => {
  if (strength <= 0) return [];
  const rand = mulberry32(Math.floor(t * 30) * 13 + Math.round(color[0] * 100)), out: GlowItem[] = [];
  for (let s = 0; s < 2; s++) {
    let last: V3 = root;
    for (let i = 1; i <= 7; i++) {
      const p = lerpV(root, tip, i / 7), q: V3 = [p[0] + (rand() - 0.5) * 0.22, p[1] + (rand() - 0.5) * 0.22, p[2] + (rand() - 0.5) * 0.22];
      out.push({ a: last, b: q, w: 0.012, color, alpha: 0.8 * strength, hot: 0.6 });
      last = q;
    }
  }
  return out;
};
