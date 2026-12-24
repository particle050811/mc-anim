// 六柱自己要写的声音（纯数据）：黑光束一路犁过来、合掌、火龙卷起来和被剖开、链子抽回去、拽陨石。柱子断、砸地、脚步、挥刀、刀气、陨石、幻影剑、打中都自动有（自动声.ts、动作声.ts），这里不重复写。
// 只照长短、起音和频段挑的，没有听过。hit 是文件里要对上 sec 的那一刻。
import { onGround } from './交接.ts';
import type { Cast, SceneSound } from './类型.ts';
import { at, cue } from './六柱-走位.ts';

/** 黑光束画在 六柱-画面.tsx（起点要跟着杖尖走），这里只留施法和声音 */
export const casts: readonly Cast[] = [{ id: 'corruption', sec: cue.beam, target: onGround([54, -142.8, 0]), seed: 173, end: cue.beam + 0.012, loud: true }];
const say = (asset: string, sec: number, peakDb: number, name: string, { rate = 1, hit = 0, until, fade = 0.1 }: { rate?: number; hit?: number; until?: number; fade?: number } = {}): SceneSound => ({ asset: `音效/${asset}`, 在: { sec: sec - hit / rate }, peakDb, name: `六柱-${name}`, 速率: rate, ...(until === undefined ? {} : { end: { sec: until }, fadeOutSec: fade }) });
export const sounds: readonly SceneSound[] = [
  say('诡厄巫法/goety.corrupt_beam_start.1', cue.beam, -11, '黑光束'), say('诡厄巫法/goety.fire_breath', cue.beam + 0.05, -17, '犁地', { rate: 0.8, until: at(80), fade: 0.14 }),
  say('诡厄巫法/goety.wind_blast.1', cue.lift, -17, '抬杖', { rate: 1.2 }),
  say('诡厄巫法/goety.apostle_cast_spell.1', cue.clap, -14, '合掌', { rate: 1.2, until: cue.clap + 0.9, fade: 0.4 }), say('诡厄巫法/goety.fire_breath_start', cue.twister, -12, '龙卷起', { rate: 0.85 }), say('诡厄巫法/goety.fire_tornado_ambient', cue.twister, -13, '龙卷', { until: cue.split + 0.3, fade: 0.28 }),
  say('诡厄巫法/goety.updraft_blast.1', cue.split, -12, '剖开龙卷', { rate: 1.25 }), say('block.fire.extinguish', cue.split + 0.06, -19, '火散', { rate: 0.7 }),
  ...[cue.first, cue.third, cue.fourth, cue.last].map((sec, i) => say(`block.chain.hit.${i + 1}`, sec + 0.04, i === 3 ? -9 : -14, `链子抽回${i}`, { rate: i === 3 ? 0.55 : 0.75 })),
  say('诡厄巫法/goety.heavy_woosh.1', cue.last - 0.16, -12, '拽下来', { rate: 0.8 }), say('entity.dragon_fireball.explode.2', cue.last, -8, '砸中第五根', { rate: 0.7 }),
];
