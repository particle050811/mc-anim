// 小雪傀儡那几镜用的雪：SnowLedge 近景雪台坎，露出侧面和一层层雪；StepPuff 每落一步溅起的一小圈雪；SnowTrail 走过以后身后留下的白雪脚印（S03）。
import React, { useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { Blocks } from './散块.tsx';
import { tiles } from './体素.ts';

export type SnowLedgeProps = {
  /** 左前下角 */
  at: V3;
  /** 左右几格、前后几格 */
  long: number;
  deep?: number;
  /** 台坎多高（米）；顶上另有一到五层八分之一格的雪 */
  height?: number;
  seed?: number;
  id?: number;
};
export const SnowLedge: React.FC<SnowLedgeProps> = ({ at, long, deep = 4, height = 1, seed = 2, id = 28 }) => {
  const columns = useMemo(() => {
    const noise = simplex2(seed), list: { x: number; y: number; tall: number; cap: number; h: number }[] = [];
    for (let j = 0; j < deep; j++) for (let i = 0; i < long; i++) {
      // 台子一段高一段低，靠前那排缺几格；雪层照游戏八分之一格一档
      const n = noise(i * 0.16, j * 0.3), back = j > 0 && noise(i * 0.2 + 30, 4) > 0.35 ? 1 : 0;
      if (j === 0 && noise(i * 0.31 + 9, 2) > 0.42) continue;
      list.push({ x: i, y: j, tall: height + back, cap: (1 + Math.floor((0.5 + 0.5 * n) * 4.9)) / 8, h: hash2(i, j, seed) });
    }
    return list;
  }, [long, deep, height, seed]);
  return (
    <Blocks
      max={columns.length * 2}
      id={id}
      weight={1}
      draw={(pen) => {
        for (const c of columns) {
          const [x, y] = [at[0] + c.x + 0.5, at[1] + c.y + 0.5];
          pen.box([x, y, at[2] + c.tall / 2], [1, 1, c.tall], { tile: tiles.snow, tall: c.tall });
          pen.box([x, y, at[2] + c.tall + c.cap / 2], [1, 1, c.cap], { tile: tiles.powder });
        }
      }}
    />
  );
};

export type StepPuffProps = {
  /** 落脚的地方 */
  at: V3;
  /** 落脚后几秒 */
  sec: number;
  /** 1 = 小雪傀儡的脚；泰坦给 25 */
  scale?: number;
  seed?: number;
  id?: number;
};
/** 一圈小雪块贴地崩出去，跳一下就落 */
export const StepPuff: React.FC<StepPuffProps> = ({ at, sec, scale = 1, seed = 3, id = 29 }) => {
  const life = 0.5 * Math.sqrt(scale);
  if (sec < 0 || sec > life) return null;
  const t = sec / Math.sqrt(scale);
  return (
    <Blocks
      max={46}
      id={id}
      weight={0.45}
      unit={0.1 * scale}
      draw={(pen) => {
        for (let i = 0; i < 46; i++) {
          const [h1, h2, h3] = [hash2(i, 1, seed), hash2(i, 2, seed), hash2(i, 3, seed)], a = ((i + h1 * 0.8) / 46) * Math.PI * 2, low = i % 3 === 0;
          const far = 0.30 + (1 - Math.exp(-7 * t)) * (0.12 + 0.46 * h2), z = low ? 0.03 : 0.04 + (0.9 + 1.5 * h3) * t - 5.6 * t * t;
          if (z < 0) continue;
          const size = (low ? 0.055 : 0.03 + 0.045 * h3) * smoothstep(0, 0.03, t) * (1 - smoothstep(0.32, 0.5, t));
          // 再小就只剩描边的黑点了
          if (size < 0.02) continue;
          pen.spun([at[0] + Math.cos(a) * far * scale, at[1] + Math.sin(a) * far * scale, at[2] + z * scale], size * scale, [h1 - 0.5, h2 - 0.5, 1], low ? a : h1 * 6 + t * 9, { tile: tiles.snow, whiten: 0.2 });
        }
      }}
    />
  );
};

export type FootStep = { at: V3; /** 落下去几秒了，负的还没踩到 */ sec: number };
/** 走过的每一步留下一摊白雪：中间厚边上碎，十六分之一格见方的边，一摊挨一摊连成窄窄一道 */
export const SnowTrail: React.FC<{ steps: readonly FootStep[]; /** 半宽（米） */ wide?: number; seed?: number; id?: number }> = ({ steps, wide = 0.42, seed = 5, id = 28 }) => {
  const unit = 1 / 8;
  const stamps = useMemo(
    () =>
      [0, 1, 2, 3].map((k) => {
        const r = mulberry32(seed + k * 13), noise = simplex2(seed + k), n = Math.ceil((wide * 1.5) / unit), cells: { x: number; y: number; d: number; tall: number; h: number }[] = [];
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
          const [x, y] = [(i + 0.5) * unit, (j + 0.5) * unit], d = Math.hypot(x / 1.15, y) / wide, edge = 1 + 0.38 * noise(x * 4.5, y * 4.5);
          if (d < edge) cells.push({ x, y, d, tall: (d < edge - 0.45 ? 2 : 1) / 16, h: r() });
          else if (d < edge + 0.4 && r() > 0.88) cells.push({ x, y, d, tall: 1 / 16, h: r() });
        }
        return cells;
      }),
    [wide, seed],
  );
  return (
    <Blocks
      max={Math.max(1, steps.length) * Math.max(...stamps.map((s) => s.length))}
      id={id}
      weight={0.55}
      unit={0.5}
      draw={(pen) => {
        steps.forEach((step, i) => {
          if (step.sec < 0) return;
          for (const c of stamps[i % stamps.length]!) {
            const k = easeOutCubic(clamp01((step.sec - c.d * 0.05) / 0.09));
            // 往上挪一点点，不和地面共面
            if (k > 0) pen.box([step.at[0] + c.x, step.at[1] + c.y, step.at[2] + (c.tall * k) / 2 + 0.004], [unit, unit, c.tall * k], { tile: c.h > 0.5 ? tiles.snow : tiles.powder });
          }
        });
      }}
    />
  );
};
