// 幻影剑、瞬步的画 `PhantomBlades`、`BlinkFx`，场景.tsx 各挂一次。现在是最小的一版：剑看得见、会亮，瞬步有一道线和落点的光；碎、拖尾、残影、身上起光由「剑技」那一路接着做。
import React from 'react';
import { clamp01, lerpV } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { SummonedSwordMeshes } from '@库/特效/拔刀剑剑技/幻影剑.tsx';
import { blue, lamps } from '../../特效/颜色.ts';
import { blinks, foxAt, phantoms } from './全场.ts';
import { glintAt, phantomPose, phantomStates } from './幻影剑项.ts';
import { chest } from './戏/小工具.ts';

export const PhantomBlades: React.FC<{ t: number }> = ({ t }) => <SummonedSwordMeshes swords={phantomStates(phantoms, t)} />;
/** 落点比人早亮几秒、路上那道线留几秒 */
const early = 5 / 60, streak = 7 / 60;
export const BlinkFx: React.FC<{ t: number }> = ({ t }) => (
  <GlowQuads items={blinks.filter((k) => !k.quiet && t >= k.out - early && t < k.in + streak).flatMap((k): GlowItem[] => {
    const a = chest(foxAt(k.out - 1e-4)), b = chest(foxAt(k.in)), u = clamp01((t - k.out) / Math.max(1e-6, k.in - k.out)), left = 1 - clamp01((t - k.in) / streak);
    return [...(t >= k.out ? [{ a: lerpV(a, b, clamp01((t - k.in) / streak)), b: lerpV(a, b, u), w: 0.09 * left, color: blue, alpha: 0.9 * left }] : []), { a: b, w: 0.5, color: blue, alpha: 0.7 * left * clamp01((t - k.out + early) / early) }];
  })} />
);
/** 亮起来的剑、瞬步落点照出来的光 */
export const phantomLights = (t: number): FxLight[] => [
  ...phantoms.flatMap((p): FxLight[] => { const pose = phantomPose(p, t), k = glintAt(p, t); return pose && k > 0.05 ? [{ at: pose.at, color: lamps.fox, intensity: 16 * k, distance: 7 }] : []; }),
  ...blinks.flatMap((k): FxLight[] => (k.quiet || t < k.out - early || t > k.in + 0.2 ? [] : [{ at: chest(foxAt(k.in)), color: lamps.fox, intensity: 22 * clamp01((t - k.out + early) / early) * Math.exp(-Math.max(0, t - k.in) * 16), distance: 8 }])),
];
