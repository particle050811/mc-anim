// 6 蓄势（第 31～33 小节）：她把会的全倒出来，酒狐收刀按柄；第 32 小节鼓和低频抽空，全场停住、压到近黑。第 33 小节第一拍出刀归 世界斩.ts。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import { easeOutCubic } from '@engine/core/数学.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { moveTrack } from '../轨.ts';
import { b, perch, slashSpot, starts, toBrace, toCut } from './交接.ts';
import { add, cam, groundY, key, lift, progress, row } from './小工具.ts';
import type { Act, Cast } from './类型.ts';

const [, py] = perch, sx = slashSpot[0];
const herAt = moveTrack(lift([
  { t: toBrace.t, p: toBrace.her },
  { t: b(32, 0), p: toCut.her, ease: 'smooth' },
  { t: toCut.t, p: toCut.her },
]));
const foxAt = moveTrack(lift([{ t: toBrace.t, p: toBrace.fox }, { t: toCut.t, p: toCut.fox }]));
const bar = (bars: number, beat: number, pose: PoseName, sec = 0.28, ease?: '线性'): PerformanceBar => ({ start: b(bars, beat), dest: b(bars, beat) + sec, pose, ease });
/** 出刀前压到最低的那一下，世界斩从这个姿势甩出去 */
export const coiled: FoxPose = { ...foxPoses.iai, pitch: -20, bend: 20, twist: 42 };

/** 蓄势前她把会的全倒出来：在天上压成一大片，抽空那一小节整片停住，世界斩把它们从中间断开 */
const flood: Cast[] = [
  ...row(46, (i): Cast => {
    const id = ['fireball', 'lavaball', 'wither_skull', 'ice_spike', 'sword', 'bombardment', 'soul_bolt', 'magic_bolt', 'stellar'][i % 9]!;
    return { id, sec: b(31, 0) + (i * 0.72) / 46 + (i % 3) * 0.16, target: [sx + 3.4 - (i % 4), py + ((i * 7) % 11) - 5, groundY + 0.4 + (i % 5) * 0.9], seed: 200 + i * 3, loud: i % 4 === 0, options: i % 3 ? undefined : { highSpeed: 2 } };
  }),
  { id: 'meteor_shower', sec: b(31, 0.4), target: [sx + 12, -124, groundY], seed: 41, loud: true }, { id: 'meteor_shower', sec: b(31, 1), target: [sx + 9, -135, groundY], seed: 42 },
  { id: 'arrow_rain', sec: b(31, 1.6), target: [sx + 11, -130, groundY], seed: 43, loud: true }, { id: 'hail', sec: b(31, 0.6), target: [sx + 16, -126, groundY], seed: 44 },
  ...row(5, (i): Cast => ({ id: 'meteor_shower', sec: b(31, 0.2) + i * 0.16, target: [sx + 20 - i * 3.4, py + (i % 2 ? 9 : -9) + i, groundY], seed: 60 + i })),
  ...row(3, (i): Cast => ({ id: 'arrow_rain', sec: b(31, 1.2) + i * 0.24, target: [sx + 9 + i * 4, py + (i - 1) * 7, groundY], seed: 70 + i })),
];
const casts = flood.map((c): Cast => ({ ...c, end: toCut.t + 0.3 }));

const lights = (t: number): FxLight[] => [
  ...(t >= b(31) && t < b(32) ? [{ at: [sx + 1.6, py - 0.4, groundY + 2] as V3, color: '#c9a4ff', intensity: 9, distance: 14 }] : []),
  ...(t >= b(32) && t < toCut.t ? [{ at: [sx + 1.5, py + 0.9, groundY + 1.1] as V3, color: '#cdbcff', intensity: 9, distance: 7 }] : []),
];

export const brace: Act = {
  name: '蓄势', from: starts.brace, to: starts.worldCut,
  fox: {
    at: foxAt,
    poses: [key(b(31, 0.5), 'noto'), key(b(31, 2), 'iai'), key(b(32, 0), 'iai'), key(b(32, 3.2), coiled, 'inOut'), key(toCut.t - 0.03, coiled)],
    faces: [{ t: b(31), face: 'focus' }, { t: b(32, 2), face: 'fierce' }],
    gear: (t) => ({ hold: t < b(31, 0.7) ? 'R' : 'none', weapon: 'infinity', sheaths: true }),
    yaw: () => -90,
  },
  her: { at: herAt, bars: [bar(31, 0, '蓄势', 0.2), bar(31, 1.2, '开盘', 0.12, '线性')] },
  shots: [
    { name: '6-01', from: b(31), cam: (t) => { const k = easeOutCubic(progress(t, b(31), b(32))); return cam([sx - 2.7 - 0.9 * k, py - 1.5, groundY + 0.6 + 0.15 * k], [sx + 12, py + 0.4, groundY + 4.2 + k], 72); } },
    { name: '6-02甲', from: b(32), cam: (t) => { const k = progress(t, b(32), b(32, 2)); return cam([sx + 2.1 - 0.3 * k, py + 1.75 - 0.15 * k, groundY + 0.75], [sx + 0.15, py + 0.1, groundY + 0.85], 46, 3); } },
    { name: '6-02乙', from: b(32, 2), cam: (t) => { const k = progress(t, b(32, 2), b(33)); return cam([sx + 1.75 - 0.2 * k, py + 0.3, groundY + 0.95], [sx + 0.4, py + 0.02, groundY + 1.12], 36); } },
  ],
  casts,
  shocks: [{ at: add(slashSpot, 0, 0, groundY + 1.4), sec: b(32, 0.2), radius: 9, implode: true, strength: 0.8, ringSec: 1.1 }],
  lights,
};

/** 法术的钟：抽空那一小节慢到几乎停住，重拍一到接着走 */
const freeze = [b(32, 0.2), toCut.t] as const;
export const spellSec = (t: number): number => (t <= freeze[0] ? t : t < freeze[1] ? freeze[0] + (t - freeze[0]) * 0.04 : freeze[0] + (freeze[1] - freeze[0]) * 0.04 + (t - freeze[1]));
