// 酒狐每一刻的姿势、手里拿什么、刀迹从哪拉到哪（纯数据）。时刻对 走位.ts 的打中点：预备在打中前一百多毫秒摆好，出手三四帧甩到收势。
// 打中那几帧动作定住、随后追回来（actionSec），歌的拍子不受影响。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { dualRunHands, foxPoses, foxRun, foxTrack, type Ease, type FoxKey, type FoxPose, type FoxPoseName } from '../../角色/酒狐姿势.ts';
import type { FoxHold, FoxWeapon } from '../../角色/酒狐.tsx';
import { velocity } from './轨.ts';
import { b, closeCuts, crossings, finalCross, foxAt, foxYaw, meteorSteps } from './走位.ts';

// ── 打击停顿：动作定住 hold 秒，再用 2.5 倍的时间追平 ──
const stops: readonly (readonly [sec: number, hold: number])[] = [
  [b(3, 0), 0.08], [b(3, 3), 0.07], [b(4, 0), 0.08], [b(7, 1), 0.09],
  ...crossings.map((c) => [c.t, 0.07] as const), ...closeCuts.map((c) => [c.t, 0.05] as const), [finalCross, 0.13],
];
export const actionSec = (t: number): number => {
  for (const [s, hold] of stops) {
    const u = t - s, total = hold * 2.5;
    if (u > 0 && u < total) return s + (u < hold ? u * 0.06 : lerp(hold * 0.06, total, smoothstep01((u - hold) / (total - hold)) * 0.5 + ((u - hold) / (total - hold)) * 0.5));
  }
  return t;
};

// ── 跑步的步子：按速度积分，快就倒得快 ──
const stepRate = 120;
let phases: Float32Array | undefined;
const phaseAt = (t: number) => {
  if (!phases) {
    phases = new Float32Array(Math.ceil(b(41) * stepRate) + 2);
    for (let i = 1; i < phases.length; i++) {
      const v = velocity(foxAt, i / stepRate), speed = Math.min(40, Math.hypot(v[0], v[1]));
      phases[i] = phases[i - 1]! + Math.min(4.6, 1.4 + speed * 0.1) / stepRate;
    }
  }
  const x = Math.max(0, t) * stepRate, i = Math.min(phases.length - 2, Math.floor(x));
  return lerp(phases[i]!, phases[i + 1]!, x - i);
};
const speedAt = (t: number) => {
  const v = velocity(foxAt, t);
  return Math.min(32, Math.hypot(v[0], v[1]));
};
const run = (t: number) => foxRun(phaseAt(t), speedAt(t));
const dualRun = (t: number) => foxRun(phaseAt(t), speedAt(t), dualRunHands);
/** 居合前空中：左手按鞘，右手搭柄 */
const airIai: FoxPose = { ...foxPoses.iai, ground: 0, pitch: -24, legR: [58, 80, 8], legL: [-10, 62, 8] };
/** 双刀平飞：身子放平，两把刀往后拖 */
const dart: FoxPose = { ...foxPoses.tuck, pitch: -66, bend: 6, twist: 0, head: [54, 0, 0], legR: [6, 26, 5], legL: [-14, 44, 5], ...dualRunHands };
/** 双刀落地一定、往上托起 */
const float: FoxPose = { ...foxPoses.dualOpen, ground: 0, pitch: 4, bend: -10, head: [8, 0, 0], legR: [22, 44, 6], legL: [-10, 34, 6], armR: [-24, 0, 56, 10], armL: [-24, 0, -56, 10] };
const breathe = (name: FoxPoseName, amp: number) => (t: number): FoxPose => {
  const p = foxPoses[name] as FoxPose, k = Math.sin(t * 7.2);
  return { ...p, bend: p.bend + amp * k, head: [p.head[0] - amp * 0.7 * k, p.head[1], p.head[2]], armR: [p.armR[0] + amp * 0.5 * k, p.armR[1], p.armR[2], p.armR[3]], armL: [p.armL[0] - amp * 0.5 * k, p.armL[1], p.armL[2], p.armL[3]] };
};
/** 双手撑开、把飞来的料往刀胚上引 */
const forging = (t: number): FoxPose => ({ ...foxPoses.tablet, ground: 1, bend: 4, twist: 8 * Math.sin(t * 5.5), head: [8, 0, 0], armR: [-86 + 12 * Math.sin(t * 7.4), 0, 30, 20], armL: [-86 - 12 * Math.sin(t * 7.4), 0, -30, 20] });

/** 一刀：预备摆好的时刻、打中的时刻；打中前 0.09 秒甩出去，打中那一刻走了八成 */
const cut = (hit: number, wind: FoxPoseName | FoxPose, end: FoxPoseName | FoxPose, lead = 0.2): FoxKey[] => [{ t: hit - lead, pose: wind, ease: 'out' }, { t: hit - 0.085, pose: wind, ease: 'linear' }, { t: hit + 0.05, pose: end, ease: 'snap' }];
const k = (t: number, pose: FoxKey['pose'], ease?: Ease): FoxKey => ({ t, pose, ease });
const dualPairs: readonly (readonly [FoxPoseName, FoxPoseName])[] = [['sweepWind', 'sweepEnd'], ['crossWind', 'crossEnd'], ['riseWind', 'riseEnd'], ['chopWind', 'chopEnd']];
const dualOf = (name: FoxPoseName): FoxPose => {
  const p = foxPoses[name] as FoxPose;
  // 单手的几招补上左手那把刀：预备时跟右手摆在一边，收势时甩到另一边
  return name.startsWith('cross') ? p : name.endsWith('Wind') ? { ...p, armL: [-46, 0, -30, 40], aimL: [-0.7, 0.55, 0.45, -0.4, -0.7, -0.4] } : { ...p, armL: [-24, 0, -72, 8], aimL: [-0.92, 0.3, -0.2, -0.2, -0.9, 0] };
};

const keys: FoxKey[] = [
  k(0, 'guard'), k(b(0, 1), run, 'inOut'), k(b(1, 0.45), run),
  ...cut(b(1, 1), 'sweepWind', 'sweepEnd'), k(b(1, 1.5), run),
  k(b(1, 1.75), 'slide', 'out'), k(b(1, 2.35), 'slide'), ...cut(b(1, 3), 'riseWind', 'riseEnd', 0.16), k(b(1, 3.6), run), k(b(2, 0.4), run),
  ...cut(b(2, 1), 'sweepWind', 'sweepEnd', 0.18), k(b(2, 1.6), 'tuck', 'out'), k(b(2, 2.3), 'tuck'), k(b(2, 3), airIai), k(b(3, 0) - 0.07, airIai),
  k(b(3, 0) + 0.02, 'sweepEnd', 'snap'), k(b(3, 0.9), 'sweepEnd'), k(b(3, 1.4), run), k(b(3, 1.9), 'riseWind', 'out'), k(b(3, 3) - 0.09, 'riseWind'), k(b(3, 3) + 0.05, 'riseEnd', 'snap'), k(b(3, 3.7), 'riseEnd'),
  k(b(4, 0) + 0.03, 'hurt', 'snap'), k(b(4, 1.2), 'hurt'), k(b(4, 2), 'skid', 'out'), k(b(4, 2.6), 'skid'), ...cut(b(4, 3.3), 'sweepWind', 'sweepEnd', 0.24), k(b(5, 0), 'sweepEnd'), k(b(5, 0.4), run), k(b(5, 1.5), run),
  ...meteorSteps.flatMap((m, i) => [k(m.t, { ...foxPoses.skid, armR: foxPoses.tuck.armR }, 'in'), k(m.t + 0.13, i % 2 ? 'riseEnd' : 'tuck', 'out')]),
  k(b(6, 3.6), 'chopWind'), k(b(7, 0), 'chopWind'), k(b(7, 1) - 0.08, { ...foxPoses.dive, armR: foxPoses.chopWind.armR, aimR: foxPoses.chopWind.aimR }), k(b(7, 1) + 0.05, 'chopEnd', 'snap'), k(b(7, 2), 'chopEnd'), k(b(7, 2.35), 'skid', 'out'),
  ...cut(b(7, 3), 'sweepWind', 'sweepEnd', 0.18), k(b(7, 3.8), 'sweepEnd'), k(b(8, 1), 'guard'), k(b(9, 0), breathe('guard', 1.5)),
  k(b(9, 0.5), { ...foxPoses.iai, armL: [-42, -34, 14, 62] }, 'out'), k(b(9, 1), { ...foxPoses.iai, armL: [-42, -34, 14, 62] }), k(b(9, 1.35), float, 'snap'), k(b(9, 3.3), float), k(b(9, 3.8), 'skid', 'in'), k(b(10, 0), dualRun),
  ...[b(10, 1), b(10, 2), b(10, 3), b(11, 0)].flatMap((t) => [k(t - 0.13, dualRun), k(t - 0.06, 'spin', 'out'), k(t + 0.16, 'spin'), k(t + 0.24, dualRun)]),
  k(b(11, 1.3), dualRun),
  ...crossings.flatMap((c, i) => { const [wind, end] = [dualOf(dualPairs[i % 4]![0]), dualOf(dualPairs[i % 4]![1])]; return [k(c.t - 0.13, dart), k(c.t - 0.05, { ...wind, pitch: -30, ground: 0 }, 'out'), k(c.t + 0.045, { ...end, ground: 0 }, 'snap'), k(c.t + 0.17, { ...end, ground: 0 }), k(c.t + 0.25, dart)]; }),
  ...closeCuts.flatMap((c, i) => { const [wind, end] = [dualOf(dualPairs[(i + 1) % 4]![0]), dualOf(dualPairs[(i + 1) % 4]![1])]; return [k(c.t - 0.12, { ...wind, ground: 0 }, 'out'), k(c.t - 0.07, { ...wind, ground: 0 }), k(c.t + 0.045, { ...end, ground: 0 }, 'snap'), k(c.t + 0.16, { ...end, ground: 0 }), k(c.t + 0.24, 'tuck')]; }),
  k(b(15, 0), 'tuck'), k(b(15, 0.55), 'crossWind', 'out'), k(finalCross - 0.07, 'crossWind'), k(finalCross + 0.05, 'crossEnd', 'snap'), k(finalCross + 0.22, 'crossEnd'), k(b(15, 2.2), { ...foxPoses.skid, ...dualRunHands }, 'out'), k(b(16, 0.6), { ...foxPoses.skid, ...dualRunHands }),
  k(b(16, 2.2), breathe('pant', 5)), k(b(19, 2), breathe('pant', 3)), k(b(19, 3.4), 'stare'),
  k(b(20, 0), 'stare'), ...[0, 2, 4].flatMap((n) => [k(b(20, n + 0.35), 'hopBack', 'out'), k(b(20, n + 1.4), 'hopBack'), k(b(20, n + 1.9), 'tablet', 'out')]), k(b(21, 2), 'tablet'),
  k(b(24, 0), run, 'hold'), k(b(26, 1.4), run), k(b(26, 2), forging), k(b(29, 1), forging), k(b(29, 2), 'tuck', 'out'), k(b(29, 3.3), 'reach'), k(b(30, 0), 'reach'), k(b(30, 0.3), { ...foxPoses.riseEnd, ground: 1 }, 'snap'), k(b(30, 2), { ...foxPoses.riseEnd, ground: 1 }),
  k(b(31, 0.5), 'noto'), k(b(31, 2), 'iai'), k(b(32, 0), 'iai'), k(b(32, 3.2), { ...foxPoses.iai, pitch: -20, bend: 20, twist: 42 }, 'inOut'), k(b(33, 0) - 0.03, { ...foxPoses.iai, pitch: -20, bend: 20, twist: 42 }), k(b(33, 0) + 0.07, 'worldEnd', 'snap'),
  k(b(36, 0), 'worldEnd'), k(b(36, 1), 'noto'), k(b(36, 2.4), 'noto'), k(b(37, 0), 'stare'), k(b(41), 'stare'),
];
const track = foxTrack(keys);
/** 双刀变身时托在半空多高 */
const floatLift = (t: number) => smoothstep01(clamp01((t - b(9, 1.1)) / 0.35)) * (1 - clamp01((t - b(9, 3.2)) / 0.24) ** 2) * 1.5;
/** 绞碎迎面法术时原地转的圈：每下多转一整圈 */
const spins = [b(10, 1), b(10, 2), b(10, 3), b(11, 0)];
const spinTurn = (t: number) => spins.reduce((sum, s) => sum + 360 * smoothstep01(clamp01((t - s + 0.1) / 0.26)), 0);

/** 这一刻的酒狐：a 是动作的钟（actionSec 换过的） */
export const foxStateAt = (a: number) => {
  const p = track(a), loc = foxAt(a);
  return { loc: [loc[0], loc[1], loc[2] + floatLift(a)] as [number, number, number], yaw: foxYaw(a) + spinTurn(a), pose: p };
};
export const foxGear = (t: number): { hold: FoxHold; weapon: FoxWeapon; sheaths: boolean } => {
  if (t < b(9, 1.1)) return { hold: t < b(0, 3) || (t >= b(2, 2.2) && t < b(3, 0) - 0.03) ? 'none' : 'R', weapon: 'dual', sheaths: true };
  if (t < b(20, 0.2)) return { hold: 'both', weapon: 'dual', sheaths: true };
  if (t < b(30, 0)) return { hold: 'none', weapon: 'dual', sheaths: true };
  return { hold: (t < b(31, 0.7)) || (t >= b(33, 0) - 0.02 && t < b(36, 1.4)) ? 'R' : 'none', weapon: 'infinity', sheaths: true };
};

/** 刀迹：哪只手、哪几秒（动作的钟）、什么颜色。右手泪之华紫、左手閻魔刀蓝 */
export const bladeColor = { R: '#b266ff', L: '#46b4ff', infinity: '#e8d8ff' } as const;
export type Trail = { hand: 'R' | 'L'; from: number; to: number; color: string; wide?: number };
const swing = (hit: number, hand: 'R' | 'L' = 'R', color: string = bladeColor[hand]): Trail => ({ hand, from: hit - 0.1, to: hit + 0.12, color });
export const trails: readonly Trail[] = [
  ...[b(1, 1), b(1, 3), b(2, 1), b(3, 0), b(3, 3), b(4, 3.3), b(7, 1), b(7, 3)].map((t) => swing(t)),
  { hand: 'R', from: b(10, 0), to: b(11, 1.3), color: bladeColor.R }, { hand: 'L', from: b(10, 0), to: b(11, 1.3), color: bladeColor.L },
  { hand: 'R', from: b(11, 1.3), to: b(15, 0.4), color: bladeColor.R }, { hand: 'L', from: b(11, 1.3), to: b(15, 0.4), color: bladeColor.L },
  swing(finalCross), swing(finalCross, 'L'), swing(b(33, 0), 'R', bladeColor.infinity),
];
