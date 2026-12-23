// 带颜色的刀迹：刀真扫过的那片面，刀尖那条边近白、锋利，往刀根和往后散成一缕缕，用流光带的刀光质感画。
// 库里的 BladeTrail 颜色写死灰、靠泛光；这部片双刀一紫一蓝，要各画各的颜色。挥完以后这片面留在原地，从尾巴往刀那头烧掉（库里那份是缩成刀边上一小块）。
import React from 'react';
import { clamp01, lerp, lerpV } from '@engine/core/数学.ts';
import { hexRgb } from '@库/特效/命中火花状态.ts';
import type { BladePos } from '@库/特效/夜幕刀光/刀光拖尾.tsx';
import { vLen, vScale, vSub } from '@库/特效/向量.ts';
import { StreamRibbons } from './流光.tsx';
import type { Ribbon } from './流光项.ts';

export type BladeSweep = { bladeAt: (sec: number) => BladePos; /** 从几秒挥到几秒 */ from: number; to: number; sec: number; color: string; /** 一直挥着不停的（to − from 超过 0.4 秒）身后留多久的面；短的一刀整刀都留着 */ visibleSec?: number; /** 挥完再烧多久 */ fadeSec?: number; gain?: number };
/** 扫过的面靠刀根那几成不画、刀尖外头多画一点：看着是刀光，不是一片玻璃 */
const inner = 0.2, outer = 1.12, samples = 26;
export const trailRibbon = ({ bladeAt, from, to, sec, color, visibleSec = 0.13, fadeSec = 0.2, gain = 1 }: BladeSweep): Ribbon[] => {
  const newest = Math.min(sec, to), oldest = to - from <= 0.4 ? from : Math.max(from, newest - visibleSec), burn = clamp01((sec - to) / fadeSec);
  if (newest - oldest < 1e-3 || burn >= 1) return [];
  const body = hexRgb(color), rows = Array.from({ length: samples + 1 }, (_, i) => {
    const u = i / samples, { root, tip } = bladeAt(lerp(oldest, newest, u)), along = vSub(tip, root), wide = (outer - inner) * Math.min(1, u / 0.5) ** 0.7;
    return { mid: lerpV(root, tip, outer - wide / 2), along, half: (vLen(along) * wide) / 2 };
  });
  return [{ path: rows.map((r) => r.mid), spread: rows.map((r) => r.along), width: rows.map((r) => r.half), look: 'blade', core: lerpV(body, [1, 1, 1], 0.88), body, edge: vScale(body, 0.6), alpha: Math.min(1, (1 - burn ** 2) * gain), burn: 0.95 * burn, seed: Math.round(from * 60), flow: 9 }];
};
export const ColorTrail: React.FC<BladeSweep> = (props) => <StreamRibbons items={trailRibbon(props)} sec={props.sec} />;
