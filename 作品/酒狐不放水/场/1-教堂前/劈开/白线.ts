// 世界斩那条白线（纯数据、纯函数）：刀口是一整个竖着的面，镜头放在这个面上看就是一条从天到地的竖线。照镜头的远近给粗细，天上、地上一样粗。
// 参考 BV19uCFzEEdk 70～72 秒：线停住的时候有亮头沿着线上下跑。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';

const cutY = -pillar.z;
/** from 竖着的那段立在哪一列（东西方向）：立在谁前头就盖住谁；glow 多亮；px 芯有多粗（1080P 的像素，半宽） */
export const cutLine = (rig: Cam, t: number, { from, glow, px = 1.7 }: { from: number; glow: number; px?: number }): GlowItem[] => {
  if (glow <= 0) return [];
  // 一个 1080P 像素在一格远处多宽：lens 是 36 毫米底片的焦距
  const pixel = 36 / rig.lens / 1920, out: GlowItem[] = [], [ex, ey, ez] = rig.pos;
  const stroke = (a: V3, b: V3, k = 1) => {
    const d = Math.max(0.3, Math.hypot((a[0] + b[0]) / 2 - ex, (a[1] + b[1]) / 2 - ey, (a[2] + b[2]) / 2 - ez));
    out.push({ a, b, w: px * pixel * d, color: [0.86, 0.93, 1], alpha: Math.min(1, glow * k), hot: 1 }, { a, b, w: px * 7 * pixel * d, color: [0.36, 0.56, 1], alpha: 0.34 * glow * k, hot: 0 }, { a, b, w: px * 26 * pixel * d, color: [0.16, 0.26, 0.9], alpha: 0.13 * glow * k, hot: 0 });
  };
  const heights = [groundY, groundY + 2, groundY + 5, groundY + 10, groundY + 18, groundY + 32, groundY + 60, groundY + 110, groundY + 200, groundY + 380];
  for (let i = 1; i < heights.length; i++) stroke([from, cutY, heights[i - 1]!], [from, cutY, heights[i]!]);
  // 地上那一截：从竖线脚下一直拉到镜头跟前
  const dir = Math.sign(ex - from), reach = Math.abs(ex - from) - 0.25;
  for (let d = reach; d > 0.05; d *= 0.72) stroke([from + dir * d, cutY, groundY + 0.02], [from + dir * d * 0.72, cutY, groundY + 0.02]);
  // 亮头：两颗，错开着上下跑
  for (const [rate, phase] of [[3.1, 0], [2.3, 0.45]] as const) {
    const u = (t * rate + phase) % 1, z = groundY + 0.4 + (rate > 3 ? 1 - u : u) ** 2.2 * 60, d = Math.hypot(from - ex, cutY - ey, z - ez);
    out.push({ a: [from, cutY, z - 0.02 * d], b: [from, cutY, z + 0.02 * d], w: px * 3.4 * pixel * d, color: [0.8, 0.9, 1], alpha: 0.9 * glow, hot: 1 });
  }
  return out;
};
