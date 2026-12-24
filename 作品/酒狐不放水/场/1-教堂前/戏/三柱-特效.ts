// 三柱这一段的打中、柱子、幻影剑、剑技、灯（纯数据、纯函数）。时刻和位置取自 三柱-走位.ts；骷髅群、甩链子、烟画在 三柱-画面.tsx。
import type { Pillar } from '../../../特效/柱群项.ts';
import { blades, starts } from './交接.ts';
import { cue, foxAt, herAt, herStop, pillarA, pillarB, pillarC, stuckAt } from './三柱-走位.ts';
import { add, chest, groundY } from './小工具.ts';
import type { Blow, Phantom } from './类型.ts';

export const pillars: readonly Pillar[] = [
  { at: pillarA, riseAt: cue.stomp, breakAt: cue.click, breakDir: [0.8, 0.6, 0], style: 'slice', seed: 21 },
  { at: pillarB, riseAt: cue.riseB, breakAt: cue.click, breakDir: [-0.6, 0.8, 0], style: 'split', seed: 22 },
  { at: pillarC, riseAt: cue.riseC, breakAt: cue.click, breakDir: [0.9, -0.3, 0], style: 'dice', seed: 23 },
];
export const blows: readonly Blow[] = [
  { t: cue.clang, who: 'her', kind: 'smoke', strength: 1.4, at: chest(herAt(cue.clang), 1.15), dir: [-0.5, 0.8, 0.2] },
  { t: cue.lash, who: 'her', kind: 'hurt', strength: 1.3, plain: true },
];
/** 甩出去、扎在第一根柱子上、柱子断了掉下来、插在她手边、被她拔起来 */
export const phantoms: readonly Phantom[] = [{
  id: '诱饵', born: cue.bare, end: starts.dual, gone: 'handover', glints: [blades.bait.glints[0]!],
  stages: [
    { from: cue.bare, how: 'free', pose: (t) => { const p = foxAt(t); return { at: add(p, 0.75, 0.55, 2.05), dir: [1, 0.05, -0.1] }; } },
    { from: cue.toss, how: 'fly' }, { from: cue.caught, how: 'stuck', at: stuckAt, dir: [1, 0.05, -0.05] },
    { from: cue.planted, how: 'stuck', at: [herStop[0] - 0.55, herStop[1] + 0.75, groundY], dir: [0.12, -0.1, -1] },
    { from: cue.taken, how: 'hand' },
    // 她化了烟，剑跟着烟往地里钻、往南去
    { from: cue.smoke, how: 'free', pose: (t) => { const u = (t - cue.smoke) / (starts.dual - cue.smoke); return { at: add(herStop, -0.3 - 1.2 * u, 0.3 - 3.4 * u * u, 1.2 - 2.6 * u), dir: [-0.2, -0.5, -0.8] }; } },
  ],
}];
