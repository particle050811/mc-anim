// 金色星芒 `Starbursts`：画 星芒项.ts 的每一下，加色，放在场景坐标那层。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { mulberry32 } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { Starburst } from './星芒项.ts';

const rays = (s: Starburst, sec: number): GlowItem[] => {
  const age = sec - s.sec;
  if (age < 0 || age > 0.35) return [];
  const rand = mulberry32(s.seed), out: GlowItem[] = [];
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2, z = rand() * 2 - 1, r = Math.sqrt(1 - z * z), d: V3 = [Math.cos(a) * r, Math.sin(a) * r, z], v = (4 + rand() * 8) * s.strength, head = v * age, tail = head * 0.55;
    out.push({ a: [s.at[0] + d[0] * tail, s.at[1] + d[1] * tail, s.at[2] + d[2] * tail], b: [s.at[0] + d[0] * head, s.at[1] + d[1] * head, s.at[2] + d[2] * head], w: 0.02, color: s.color ?? [1, 0.68, 0.24], alpha: 1 - age / 0.35, hot: 0.4 });
  }
  return out;
};
export const Starbursts: React.FC<{ items: readonly Starburst[]; sec: number }> = ({ items, sec }) => <GlowQuads items={items.flatMap((s) => rays(s, sec))} />;
