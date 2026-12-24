// 六柱那一段要真杖尖才画得准的两样：扫过来的黑光束、她拽陨石的红线。别的光和烟在 六柱-特效.ts。Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维，这一段没有）。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerpV } from '@engine/core/数学.ts';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { StreamRibbons } from '../../../特效/流光.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { Band } from '../../../特效/逐帧件.ts';
import { hues } from '../../../特效/颜色.ts';
import { wandTipAt } from '../她的演出.ts';
import { add, progress, row } from './小工具.ts';
import { beamSpan, beamTarget, hangingAt } from './六柱-特效.ts';
import { at, cue } from './六柱-走位.ts';

/** 光束要正好打在 aim 上。腐化自己会瞄目标脚底往上 0.9 格、再顺着打到地面（腐化.元.ts 的 corruptBeam），直接把落点给它会越过去好几格；所以取光束上离地 0.9 格的那一点，再减掉 0.9 */
const aimed = (from: V3, aim: V3): V3 => { const drop = from[2] - aim[2], waist = 0.9, on = drop > waist + 0.02 ? lerpV(from, aim, (drop - waist) / drop) : aim; return [on[0], on[1], on[2] - waist]; };
/** 起点跟着杖尖走，落点从他脚后跟一路犁过去，到柱子跟前翘上天 */
const Beam: React.FC<{ t: number }> = ({ t }) => {
  if (t < beamSpan[0] + 0.012 || t >= beamSpan[1]) return null;
  const from = wandTipAt(t);
  return <SpellPerformance id="corruption" sec={t - beamSpan[0]} from={from} target={aimed(from, beamTarget(t))} seed={173} />;
};

/** 光束出去之前杖尖攒着的一团暗紫，三缕往里收 */
const gathering = (t: number): GlowItem[] => {
  const k = progress(t, at(42), beamSpan[0]), off = 1 - progress(t, beamSpan[0], beamSpan[0] + 0.08);
  if (k <= 0 || off <= 0) return [];
  const tip = wandTipAt(t), out: GlowItem[] = [new Glow(tip, undefined, 0.2 + 0.75 * k * k, hues.purple.body, 0.8 * k * off, 0.25), new Glow(tip, undefined, 0.1 + 0.2 * k, hues.white.body, k * off, 0.7)];
  for (let i = 0; i < 7; i++) { const u = (t * 5 + i / 7) % 1, r = 1.5 * (1 - u), a = i * 2.4 + 3 * u, p = add(tip, Math.cos(a) * r, 0.5 * Math.sin(a) * r, Math.sin(a) * r); out.push(new Glow(p, lerpV(p, tip, 0.3), 0.03, hues.purple.body, 0.9 * u * k * off, 0.6)); }
  return out;
};

/** 杖尖牵着悬在头顶那颗：攥住时两股绷直，往下拽时跟着抽 */
const tether = (t: number): Ribbon[] => {
  const on = progress(t, at(160), at(166)), off = progress(t, cue.last - 0.05, cue.last);
  if (on <= 0 || off >= 1) return [];
  const tip = wandTipAt(t), rock = hangingAt(t);
  return [0, 1].map((k) => new Band(row(13, (i): V3 => { const u = (i / 12) * on, p = lerpV(tip, rock, u), w = 0.24 * Math.sin(Math.PI * u) * (1 - 0.6 * progress(t, cue.grab, cue.last)); return add(p, w * Math.sin(u * 11 + t * 26 + k * 3.1), w * Math.cos(u * 9 + t * 23 + k * 3.1), 0); }), k ? 0.05 : 0.1, 'beam', hues.red, (k ? 0.7 : 0.95) * (1 - off), 760 + k, 1.2, 10));
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < at(42) || t > cue.last + 0.1) return null;
  const pull = tether(t), ball = gathering(t);
  return <><Beam t={t} />{ball.length > 0 && <GlowQuads items={ball} renderOrder={27} />}{pull.length > 0 && <StreamRibbons items={pull} sec={t} />}</>;
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
