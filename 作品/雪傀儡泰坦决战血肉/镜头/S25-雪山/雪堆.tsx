// S25 南瓜身边补的雪：一格一米的方块柱，下巴那里最高，往外照山势削下去，碰到真雪面就停，所以和山顶接得上，不会悬出一道檐。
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
      if (out > 6) continue;
      // 两米一档，坡面才是一块块的，不成一根根竖条
      const [cx, cy] = [Math.floor(x / 2), Math.floor(y / 2)], h = hash2(Math.floor(x), Math.floor(y), 5), lump = 1.8 * noise(cx * 0.34, cy * 0.34);
      // 背后、右边背风，堆得高；脸前矮一截，露出嘴
      const lee = 3 * smoothstep(-half, half, v) + 1.6 * smoothstep(0, half, -u);
      const level = Math.round(at[2] + 1.4 + lee + lump - 0.8 * Math.min(Math.max(out, 0), 3) - 3 * Math.max(0, out - 3));
      const ground = Math.min(summitTop(x, y), at[2]);
      // 离真雪面太高的不补：那里已经是悬崖，补了就成一堵墙
      if (level > ground && level - ground < 12) list.push({ x, y, low: ground - 1, top: level, h });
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
