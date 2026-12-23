// 流光带 `StreamRibbons`：把 流光项.ts 的带子一次画完，加色，放在场景坐标那层。
import React from 'react';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import type { Ribbon } from './流光项.ts';

const widthAt = (r: Ribbon, i: number) => (typeof r.width === 'number' ? r.width : r.width[i]!);
const toGlows = (r: Ribbon): GlowItem[] => r.path.slice(1).flatMap((p, i) => {
  const u = (i + 1) / (r.path.length - 1);
  if (u <= (r.burn ?? 0)) return [];
  const a = r.path[i]!, w = widthAt(r, i + 1);
  return [{ a, b: p, w, color: r.body, alpha: r.alpha * u * 0.6 }, { a, b: p, w: w * 0.3, color: r.core, alpha: r.alpha * u, hot: 0.6 }];
});
export const StreamRibbons: React.FC<{ items: readonly Ribbon[]; sec: number }> = ({ items }) => <GlowQuads items={items.flatMap(toGlows)} />;
