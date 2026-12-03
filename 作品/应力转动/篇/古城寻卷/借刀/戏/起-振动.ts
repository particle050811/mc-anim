// 起组：原版 1.20 一只感测体收哪一下振动、几时亮（VibrationSystem）。纯函数，不查方块。
// 原版：听得见 = 动静所在的格和感测体的格距离平方 ≤ 64（BlockPos.containing，不是实距）；路上走 floor(实距) 刻；
//   一下收进来就锁住：在途、亮 30 刻、冷却 10 刻里都不收别的，所以按「先发出的那一下」算，不是「先到的那一下」。
// 踩在羊毛、地毯上的脚步和落地不出振动、六条偏移线全被羊毛挡才算挡：这两条要方块数据，这里不管；
//   用到的几段（02～04 追兵的脚步、落地、炮、撞墙）起-核对 拿方块数据另推过一遍（踩的都不是羊毛、没被挡）。
import type { V3 } from '@engine/core/坐标.ts';
import { toGame4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { dist3 } from '../动作/关键帧.ts';
import { cellMid } from '../地点.ts';
import type { BlockPos, PulseDef } from './类型.ts';

/** 一下动静：t 发出的时刻（段的动作秒），at 在哪（场景坐标） */
export type Vibration = { t: number; at: V3 };

export const hears = (at: V3, sensor: BlockPos) => {
  const g = toGame4(at);
  const dx = Math.floor(g[0]) - sensor[0], dy = Math.floor(g[1]) - sensor[1], dz = Math.floor(g[2]) - sensor[2];
  return dx * dx + dy * dy + dz * dz <= 64;
};

/** 爆炸自带的炸坑碎的格（打击.ts：半径 1.4、心在炸点上 0.3）：脚下那层往下、格心在半径里的格，每格一个 BLOCK_DESTROY（格心，场景坐标） */
export const craterCells = (at: V3, radius = 1.4): V3[] => {
  const g = toGame4(at), c = [g[0], g[1] + 0.3, g[2]];
  const out: V3[] = [];
  const r = Math.ceil(radius);
  for (let x = Math.floor(c[0]) - r; x <= Math.floor(c[0]) + r; x++)
    for (let y = Math.floor(g[1] - 0.01) - r; y < Math.floor(g[1] - 0.01) + 0.5; y++)
      for (let z = Math.floor(c[2]) - r; z <= Math.floor(c[2]) + r; z++)
        if (Math.hypot(x + 0.5 - c[0], y + 0.5 - c[1], z + 0.5 - c[2]) <= radius) out.push(cellMid([x, y, z]));
  return out;
};

/** 每只感测体按原版收下的每一下：亮的时刻 = 发出 + floor(实距) 刻 */
export const sensorPulses = (sensors: readonly BlockPos[], sources: readonly Vibration[]): PulseDef[] => {
  const sorted = [...sources].sort((a, b) => a.t - b.t);
  const out: PulseDef[] = [];
  for (const sensor of sensors) {
    let busy = -Infinity;
    for (const s of sorted) {
      if (s.t < busy || !hears(s.at, sensor)) continue;
      const t = s.t + Math.floor(dist3(s.at, cellMid(sensor))) / 20;
      out.push({ t, sensor, source: s.at });
      busy = t + 2; // 亮 30 刻 + 冷却 10 刻
    }
  }
  return out.sort((a, b) => a.t - b.t);
};

/** 尖啸体收到 8 格内（按格算）头一只亮的感测体的咔嗒：叫的时刻 = 那只亮 + floor(两格心实距) 刻 */
export const shriekAfter = (pulses: readonly PulseDef[], shrieker: BlockPos, from = -Infinity) => {
  const p = pulses.find((q) => q.t >= from && hears(cellMid(q.sensor), shrieker));
  if (!p) throw new Error(`起-振动：尖啸体 ${shrieker.join(',')} 8 格内没有感测体亮`);
  return { t: p.t + Math.floor(dist3(cellMid(p.sensor), cellMid(shrieker))) / 20, by: p };
};
