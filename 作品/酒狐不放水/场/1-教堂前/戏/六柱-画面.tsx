// 六柱那一段要真杖尖才画得准的两样：扫过来的黑光束、她拽陨石的红线。别的光和烟在 六柱-特效.ts。Extra 画在画布里（三维，场景坐标），Overlay 盖在画布外面（二维，这一段没有）。
import React from 'react';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerpV } from '@engine/core/数学.ts';
import { SpellPerformance } from '@库/法术/演出/注册表.tsx';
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

/** 杖尖牵着悬在头顶那颗：攥住时两股绷直，往下拽时跟着抽 */
const tether = (t: number): Ribbon[] => {
  const on = progress(t, at(160), at(166)), off = progress(t, cue.last - 0.05, cue.last);
  if (on <= 0 || off >= 1) return [];
  const tip = wandTipAt(t), rock = hangingAt(t);
  return [0, 1].map((k) => new Band(row(13, (i): V3 => { const u = (i / 12) * on, p = lerpV(tip, rock, u), w = 0.24 * Math.sin(Math.PI * u) * (1 - 0.6 * progress(t, cue.grab, cue.last)); return add(p, w * Math.sin(u * 11 + t * 26 + k * 3.1), w * Math.cos(u * 9 + t * 23 + k * 3.1), 0); }), k ? 0.05 : 0.1, 'beam', hues.red, (k ? 0.7 : 0.95) * (1 - off), 760 + k, 1.2, 10));
};

export const Extra: React.FC<{ t: number }> = ({ t }) => {
  if (t < cue.beam || t > cue.last + 0.1) return null;
  const pull = tether(t);
  return <><Beam t={t} />{pull.length > 0 && <StreamRibbons items={pull} sec={t} />}</>;
};
export const Overlay: React.FC<{ t: number; rig: Cam }> = () => null;
