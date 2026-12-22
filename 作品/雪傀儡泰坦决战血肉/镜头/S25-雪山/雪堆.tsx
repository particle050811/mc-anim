// S25 南瓜身边补的雪：一级一级的台阶，同一高度连成一片，每级只高一两格，往外退到真雪面就停；山顶以外是悬崖，不补，免得成一堵墙。
// 用场景坐标，格子和地形对齐，放在画面的 world 里。
import { useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { Blocks } from '../../冰雪/散块.tsx';
import { tiles } from '../../冰雪/体素.ts';
import { summitTop } from './山顶雪面.ts';

export type HeadDriftProps = {
  /** 南瓜正下方、雪面上的点（场景坐标） */
  at: V3;
  /** 南瓜朝哪（场景里的度数，0 朝 −y） */
  yaw: number;
  /** 南瓜半边多宽（米） */
  half: number;
};
export const HeadDrift: React.FC<HeadDriftProps> = ({ at, yaw, half }) => {
  const columns = useMemo(() => {
    const noise = simplex2(31), c = Math.cos(rad(-yaw)), s = Math.sin(rad(-yaw)), reach = Math.ceil(half * 1.45 + 12), list: { x: number; y: number; low: number; top: number; h: number }[] = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const x = Math.floor(at[0]) + i + 0.5, y = Math.floor(at[1]) + j + 0.5, dx = x - at[0], dy = y - at[1];
      // 换到南瓜自己的方向：u 往它左手边，v 往它身后
      const u = dx * c - dy * s, v = dx * s + dy * c, out = Math.max(Math.abs(u), Math.abs(v)) - half;
      if (out < -3) continue;
      if (out > 9) continue;
      // 台阶的边用大块噪声推来推去，同一级才连得成片，又不是一圈圈的同心方框
      const h = hash2(Math.floor(x), Math.floor(y), 5), wander = 1.9 * noise(x * 0.12, y * 0.12) + 0.7 * noise(x * 0.31 + 20, y * 0.31);
      // 背后、右边背风，堆得高；脸前只两三级，露出嘴
      const lee = 3.4 * smoothstep(-half * 0.6, half, v) + 1.6 * smoothstep(0, half, -u);
      const level = at[2] + Math.floor(2.7 + lee + wander - 0.72 * Math.max(out, 0)), ground = Math.min(summitTop(x, y), at[2]);
      if (level > ground && level - ground <= 4 + Math.ceil(lee)) list.push({ x, y, low: ground - 1, top: level, h });
    }
    return list;
  }, [at[0], at[1], at[2], yaw, half]);
  return (
    <Blocks
      max={columns.length}
      id={27}
      weight={0.6}
      reach={6}
      draw={(pen) => {
        for (const p of columns) pen.box([p.x, p.y, (p.low + p.top) / 2], [1, 1, p.top - p.low], { tile: p.h > 0.86 ? tiles.powder : tiles.snow, tall: p.top - p.low });
      }}
    />
  );
};
