// 三柱这一段自己的声音，只写跟着编排自动来的那些配不出来的：黑光束、骷髅群、链子抖和甩、化烟。纯数据。
// 打中、挥刀、柱子升起和碎、剑技、幻影剑、瞬步的声音都是自动的，别在这儿再写一遍。响度照自动声的档压在歌底下；用户没听过，数是 Agent 取的。
import { cue } from './三柱-走位.ts';
import type { SceneSound } from './类型.ts';

const at = (asset: string, sec: number, peakDb: number, name: string, rate = 1, lenSec?: number): SceneSound => ({ asset: `音效/${asset}`, 在: { sec }, peakDb, name, ...(rate === 1 ? {} : { 速率: rate }), ...(lenSec === undefined ? {} : { end: { 长秒: lenSec }, fadeOutSec: Math.min(0.25, lenSec / 2) }) });
export const sounds: readonly SceneSound[] = [
  at('诡厄巫法/goety.corrupt_beam_start.1', cue.beam - 0.02, -15, '黑光束', 1, cue.beamOff - cue.beam + 0.1),
  at('entity.wither.shoot', cue.skulls, -17, '骷髅群出手', 0.9), at('entity.wither.shoot', cue.skulls + 0.05, -21, '骷髅群出手2', 1.15),
  at('诡厄巫法/goety.whip_swing.1', cue.lash - 0.07, -16, '链子甩回来', 0.8),
  // 链子：磕柱子那一下从柱子响到她身上；断了以后抽上去
  at('block.chain.hit.2', cue.tap + 0.03, -17, '链子抖'), at('block.chain.hit.4', cue.tap + 0.09, -19, '链子抖2', 1.1), at('block.chain.hit.5', cue.click + 0.08, -18, '链子绷断', 0.8), at('block.chain.hit.1', cue.lash, -14, '链子抽上', 0.75),
  at('诡厄巫法/goety.apostle_teleport.1', cue.smoke, -15, '化烟'),
];
