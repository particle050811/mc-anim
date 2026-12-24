// 世界裂开的头半秒：裂口里先冲出一道光，两道光幕贴着地往南北扫出去，断口上崩起来的方块往上抛、再掉进裂口。之后靠画面本身撑着。时间是裂开后几秒。
import React from 'react';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { carried, unmoved } from '../../../地点/下界剖面/姿态.ts';
import { groundY, pillar } from '../../../地点/教堂外/战场.ts';
import { openAt, southPose } from '../戏/世界斩.ts';
import { Shards, type Shard } from './碎块.tsx';

const cutY = -pillar.z;
const states = ['minecraft:bedrock', 'minecraft:bedrock', 'minecraft:netherrack', 'minecraft:netherrack', 'minecraft:blackstone', 'minecraft:magma_block'] as const;
/** 崩起来的方块：越往东越多越远越大，酒狐身边只有碎的，不挡人也不扑镜头 */
const chips = Array.from({ length: 170 }, (_, i) => {
  const r = mulberry32(8100 + i * 17), side = r() < 0.5 ? 1 : -1, state = states[Math.floor(r() * states.length)]!, x = 39 + r() ** 1.7 * 150;
  return { state, x, side, up: 5 + r() * 14, out: (r() - 0.62) * 5, along: (r() - 0.4) * 5, size: (0.22 + 0.75 * r() ** 3) * lerp(0.4, 1, smoothstep(42, 62, x)), late: 0.12 * r(), turn: [r() * 6, r() * 6, r() * 6] as V3, spin: [(r() - 0.5) * 9, (r() - 0.5) * 9, (r() - 0.5) * 9] as V3 };
});
const chipsAt = (t: number): Shard[] => {
  const south = southPose(t);
  return chips.map((c) => {
    const age = t - openAt - c.late, from = carried([c.x, cutY + c.side * 0.3, groundY], c.side > 0 ? unmoved : south);
    if (age <= 0) return { state: c.state, at: from, turn: c.turn, size: 0 };
    return { state: c.state, at: [from[0] + c.along * age, from[1] + c.side * c.out * age, from[2] + c.up * age - 12 * age * age], turn: [c.turn[0] + c.spin[0] * age, c.turn[1] + c.spin[1] * age, c.turn[2] + c.spin[2] * age], size: c.size };
  });
};
/** 贴着地扫出去的光幕：离断口多远、多亮 */
const sweeps = (t: number): Glow[] => {
  const age = t - openAt, out: Glow[] = [], south = southPose(t);
  for (const late of [0, 0.07]) {
    const a = age - late, away = 0.4 + 62 * a + 40 * a * a, k = Math.exp(-a / 0.16) * (late ? 0.45 : 1);
    if (a < 0 || k < 0.02) continue;
    for (const s of [1, -1]) for (let x = 18; x < 200; x *= 1.32) {
      const p = carried([x, cutY + s * away, groundY + 0.06], s > 0 ? unmoved : south), q = carried([x * 1.32, cutY + s * away, groundY + 0.06], s > 0 ? unmoved : south), w = 0.05 + 0.0035 * Math.abs(x - 28);
      out.push(new Glow(p, q, w, [0.7, 0.84, 1], k, 1), new Glow(p, q, w * 9, [0.2, 0.38, 1], 0.3 * k, 0));
    }
  }
  // 裂口里冲出来的那一道光：先是一整条亮的，三四帧就暗下去
  const flash = Math.exp(-age / 0.07);
  if (flash > 0.02) for (const [w, alpha] of [[1.6, 0.9], [6, 0.35]] as const) out.push(new Glow([90, cutY - 0.4 - 6 * age, groundY - 40], [90, cutY - 0.4 - 6 * age, groundY + 160], w * (1 + 3 * age), [0.55, 0.72, 1], alpha * flash, 1));
  return out;
};
export const OpeningBurst: React.FC<{ t: number }> = ({ t }) => (t < openAt || t > openAt + 1.6 ? null : <><Shards items={chipsAt(t)} /><GlowQuads items={sweeps(t)} /></>);
