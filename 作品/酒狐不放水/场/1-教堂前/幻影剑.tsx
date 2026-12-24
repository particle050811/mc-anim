// 幻影剑、瞬步的画：`PhantomBlades` 画每一把剑和它身上的光，`BlinkFx` 画每一次瞬步（身上起光、原地的残影、人和剑之间那道线、落点先亮、到了一小圈风），场景.tsx 各挂一次。
// 各段只写数据（戏/类型.ts 的 Phantom、Blink），剑在哪、几时亮在 幻影剑项.ts，光长什么样在 特效/幻影剑光.ts、瞬步光.ts，声音在 动作声.ts。
import React from 'react';
import { clamp01 } from '@engine/core/数学.ts';
import { Afterimage } from '@库/特效/残影.tsx';
import type { FxLight } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Flares } from '@库/特效/拔刀剑剑技/闪光.tsx';
import { SummonedSwordMeshes } from '@库/特效/拔刀剑剑技/幻影剑.tsx';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import type { Lights } from '../../特效/幻影剑光.ts';
import { StreamRibbons } from '../../特效/流光.tsx';
import { blinkAura, blinkLand, blinkLeap, blinkSpan } from '../../特效/瞬步光.ts';
import { Lamp } from '../../特效/逐帧件.ts';
import { lamps } from '../../特效/颜色.ts';
import { actionSec, blinks, foxAt, foxGear, foxStateAt, hairWindAt, phantoms, shotAt } from './全场.ts';
import { phantomLamps, phantomLightsAt, phantomStates } from './幻影剑项.ts';
import type { Blink } from './戏/类型.ts';
import { chest } from './戏/小工具.ts';

const DrawLights: React.FC<{ of: Lights; t: number }> = ({ of, t }) => <><GlowQuads items={of.glows} /><Flares items={of.flares} /><StreamRibbons items={of.ribbons} sec={t} /></>;

export const PhantomBlades: React.FC<{ t: number }> = ({ t }) => <><SummonedSwordMeshes swords={phantomStates(phantoms, t)} /><DrawLights of={phantomLightsAt(phantoms, t, shotAt(t).cam(t).pos)} t={t} /></>;

/** 走之前、到了以后的脚底。走那一刻往前退一丁点，取的是还没换位置的那头 */
const seen = blinks.filter((k) => !k.quiet).map((k, i) => ({ k, from: foxAt(k.out - 1e-4), to: foxAt(k.in + 1e-4), seed: 40 + i * 17 }));
const blinkLights = (t: number): Lights => {
  const parts = seen.filter(({ k }) => t > k.out - blinkSpan.aura && t < k.in + 0.6).flatMap(({ k, from, to, seed }) => [...(t < k.out ? [blinkAura(foxAt(t), k.out - t, seed)] : []), blinkLeap(from, to, t - k.out, k.in - t, seed), blinkLand(to, t - k.in, seed)]);
  return { glows: parts.flatMap((x) => x.glows), flares: parts.flatMap((x) => x.flares), ribbons: parts.flatMap((x) => x.ribbons) };
};
/** 固定成一个函数，foxFlow 才认得出还是同一个人 */
const foxMoment = (x: number) => foxStateAt(actionSec(x));
/** 原地留的残影：定在走之前那一刻的姿势，十二帧淡完 */
const Ghost: React.FC<{ k: Blink; t: number }> = ({ k, t }) => {
  const left = k.out - 1 / 240, { hold, weapon, sheaths, loneSheath, mask } = foxGear(left);
  return (
    <Afterimage sec={t} lags={[t - left]} opacity={0.62 * (1 - clamp01((t - k.out) / blinkSpan.ghost)) ** 1.2} tint="#6db8ff" tintMix={0.75}
      render={() => { const g = foxMoment(left); return <FightingFox loc={g.loc} yaw={g.yaw} pose={g.pose} hold={hold} weapon={weapon} sheaths={sheaths} loneSheath={loneSheath} mask={mask} flow={foxFlow(foxMoment, left, hairWindAt)} />; }} />
  );
};
export const BlinkFx: React.FC<{ t: number }> = ({ t }) => (
  <>
    {seen.map(({ k }) => (t >= k.out && t < k.out + blinkSpan.ghost ? <Ghost key={k.out} k={k} t={t} /> : null))}
    <DrawLights of={blinkLights(t)} t={t} />
  </>
);
/** 剑、瞬步两头照出来的光 */
export const phantomLights = (t: number): FxLight[] => [
  ...phantomLamps(phantoms, t),
  ...seen.flatMap(({ k, from, to }): FxLight[] => {
    const aura = 1 - (k.out - t) / blinkSpan.aura, early = clamp01((t - k.out + blinkSpan.early) / blinkSpan.early);
    return [
      ...(aura > 0 && t < k.out + 0.25 ? [new Lamp(chest(t < k.out ? foxAt(t) : from), lamps.fox, t < k.out ? 13 * aura : 20 * Math.exp(-(t - k.out) * 14), 6)] : []),
      ...(t > k.out - blinkSpan.early && t < k.in + 0.35 ? [new Lamp(chest(to), lamps.fox, 22 * early * Math.exp(-Math.max(0, t - k.in) * 10), 8)] : []),
    ];
  }),
];
