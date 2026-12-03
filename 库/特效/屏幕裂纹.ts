// 屏幕放射裂纹（纯模块）：最重的那一下，画面像玻璃一样从打中点裂开（原片 8:11.8 墙上黑裂纹放射、11:25.6 满屏裂纹）。几帧里裂纹从中心射出去，停一会儿再淡掉。
// 形状：主裂纹 7～11 条，每条一串折线（每节 0.03～0.07 个画面高，方向随机游走、往原方向拉回），节点上有时分叉；再加两圈蛛网，连在相邻主裂纹上。
// 单位：画面高 = 1，原点在打中点投到画面上的位置；时间：秒。每个点带「出现时刻」（离中心的路程 / 速度），画的时候只画已经出现的那一截。
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';

type P2 = [number, number];
/** 一条折线：点、每个点出现的时刻（相对开始）、线宽（画面高的比例，头粗尾细） */
export type CrackLine = { pts: P2[]; at: number[]; width: number };
export type CrackPattern = { lines: CrackLine[] };

/** 裂纹射出去的速度（画面高 / 秒）：主裂纹 3～4 帧射到头 */
const SPEED = 9;

export const crackPattern = (seed: number, scale = 1): CrackPattern => {
  const rand = mulberry32((seed >>> 0) * 40503 + 11);
  const lines: CrackLine[] = [];
  const n = 7 + Math.floor(rand() * 5);
  const radials: { pts: P2[]; at: number[] }[] = [];
  const walk = (start: P2, angle0: number, length: number, t0: number, width: number, depth: number) => {
    const pts: P2[] = [start];
    const at: number[] = [t0];
    let angle = angle0;
    let dist = 0;
    let [x, y] = start;
    while (dist < length) {
      const step = lerp(0.03, 0.07, rand()) * scale;
      angle += (rand() - 0.5) * 0.7 + (angle0 - angle) * 0.35;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      dist += step;
      pts.push([x, y]);
      at.push(t0 + dist / SPEED);
      if (depth < 2 && rand() < 0.22 && dist < length * 0.8) {
        const side = rand() < 0.5 ? -1 : 1;
        walk([x, y], angle + side * lerp(0.4, 0.9, rand()), (length - dist) * lerp(0.3, 0.6, rand()), t0 + dist / SPEED, width * 0.6, depth + 1);
      }
    }
    lines.push({ pts, at, width });
    return { pts, at };
  };
  for (let i = 0; i < n; i++) {
    const angle = ((i + (rand() - 0.5) * 0.6) / n) * Math.PI * 2;
    radials.push(walk([0, 0], angle, lerp(0.35, 0.9, rand()) * scale, 0, lerp(0.0028, 0.0042, rand()), 0));
  }
  // 蛛网：在相邻两条主裂纹上各取离中心差不多远的点连起来
  for (const ring of [0.09, 0.2]) {
    for (let i = 0; i < n; i++) {
      if (rand() < 0.25) continue;
      const a = radials[i]!;
      const b = radials[(i + 1) % n]!;
      const nearRing = (r: { pts: P2[]; at: number[] }) => {
        const target = ring * scale * lerp(0.85, 1.15, rand());
        let k = 0;
        while (k < r.pts.length - 1 && Math.hypot(...r.pts[k]!) < target) k++;
        return { p: r.pts[k]!, t: r.at[k]! };
      };
      const pa = nearRing(a);
      const pb = nearRing(b);
      const mid: P2 = [(pa.p[0] + pb.p[0]) / 2 + (rand() - 0.5) * 0.02 * scale, (pa.p[1] + pb.p[1]) / 2 + (rand() - 0.5) * 0.02 * scale];
      const t = Math.max(pa.t, pb.t);
      lines.push({ pts: [pa.p, mid, pb.p], at: [t, t + 0.01, t + 0.02], width: 0.0018 });
    }
  }
  return { lines };
};

/** 这一刻画多少：每条线已出现的那一截（最后一节按时间插到一半）和整体不透明度（出完停 holdSec，再 fadeSec 淡掉） */
export const crackLinesAt = (pattern: CrackPattern, tau: number, durationSec: number): { lines: { pts: P2[]; width: number }[]; alpha: number } => {
  if (tau < 0 || tau >= durationSec) return { lines: [], alpha: 0 };
  const alpha = clamp01((durationSec - tau) / (durationSec * 0.45));
  const lines = pattern.lines.flatMap((l) => {
    if (tau < l.at[0]!) return [];
    const pts: P2[] = [l.pts[0]!];
    for (let i = 1; i < l.pts.length; i++) {
      if (tau >= l.at[i]!) pts.push(l.pts[i]!);
      else {
        const k = (tau - l.at[i - 1]!) / Math.max(1e-6, l.at[i]! - l.at[i - 1]!);
        const a = l.pts[i - 1]!;
        const b = l.pts[i]!;
        pts.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k)]);
        break;
      }
    }
    return pts.length > 1 ? [{ pts, width: l.width }] : [];
  });
  return { lines, alpha };
};
