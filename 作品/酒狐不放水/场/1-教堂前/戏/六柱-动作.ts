// 六柱的动作（纯数据）：酒狐的姿势、朝向、表情；亚波伦的招式、翅膀、表情。两个人的事按帧对着排，谁出手的时候另一个在干什么都看得见。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import { mixPose, type FoxKey } from '../../../角色/酒狐姿势.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import type { HerKey } from '../../../角色/亚波伦招式.ts';
import type { WingKey } from '../../../角色/亚波伦翅膀.ts';
import { headingOf } from '../轨.ts';
import { dualPoses as P } from './双刀-招式.ts';
import { scene } from './抽刀.ts';
import { key } from './小工具.ts';
import { starts } from './交接.ts';
import { at, cue, foxAt, spots } from './六柱-走位.ts';

/** 朝哪（度，0 朝北、正 = 往左转）：关键点之间匀着转过去 */
const turns: readonly (readonly [t: number, deg: number])[] = [
  [at(0), -99.7], [at(14), -106], [at(28), -122], [at(46), -128], [at(51), -120], [at(59), -62], [at(65), -20], [at(72), 62], [cue.third, 66], [at(90), 40], [at(101), -42], [at(131), -42],
  [cue.toss, 2], [at(156), -28], [at(166), -12], [at(200), -10], [at(214), -75], [at(226), -200], [starts.finale, -262],
];
export const foxYaw = (t: number): number => {
  let i = 0;
  while (i + 2 < turns.length && turns[i + 1]![0] <= t) i++;
  const [t0, a] = turns[i]!, [t1, z] = turns[i + 1]!;
  return lerp(a, z, smoothstep01(clamp01((t - t0) / (t1 - t0))));
};
/** 右手那把先合过去，左手那把还张在外头 */
const rightThrough = { ...mixPose(P.scissorWind, P.scissorEnd, 0.5), twist: 26, armR: P.scissorEnd.armR, aimR: P.scissorEnd.aimR, armL: P.scissorWind.armL, aimL: P.scissorWind.aimL };
export const foxPoses: readonly FoxKey[] = [
  key(at(8), P.glide), key(at(12), P.glide), key(at(20), P.scissorWind), key(cue.passA + 0.03, rightThrough, 'snap'), key(cue.passB - 0.05, rightThrough), key(cue.passB + 0.03, P.scissorEnd, 'snap'),
  key(at(41), P.brake, 'out'), key(at(49), P.brake), key(at(56), P.glide), key(at(63), P.glide), key(at(71), P.lastWind, 'out'), key(at(78), P.lastWind), key(cue.third + 0.03, P.lastEnd, 'snap'),
  key(at(90), P.lastEnd), key(at(102), P.lowWind), key(cue.waves - 0.07, P.riseWind), key(cue.waves + 0.04, P.riseEnd, 'snap'), key(at(119), P.riseEnd), key(at(127), P.glide), key(at(134), P.glide),
  key(at(139), P.throwWind), key(cue.toss + 0.03, P.throwEnd, 'snap'), key(at(150), P.throwEnd), key(cue.step, P.coil), key(at(165), P.riseEnd, 'out'), key(at(174), P.axeWind), key(at(179), P.axeWind), key(cue.last, P.axeEnd, 'in'),
  key(at(196), P.axeEnd), key(at(210), P.glide), key(at(222), P.glide),
];
export const foxFaces: readonly FaceKey[] = [{ t: at(0), face: 'fierce' }, { t: at(44), face: 'focus' }, { t: at(76), face: 'shout' }, { t: at(92), face: 'focus' }, { t: cue.waves - 0.03, face: 'shout' }, { t: at(124), face: 'focus' }, { t: cue.toss, face: 'smug' }, { t: at(166), face: 'fierce' }, { t: at(178), face: 'shout' }, { t: at(196), face: 'fierce' }];

export const herMoves: readonly HerKey[] = [
  { t: at(0), pose: 'castWind' }, { t: cue.rockA, pose: 'castEnd', ease: 'snap' }, { t: at(18), pose: 'castWind' }, { t: cue.rockB, pose: 'castEnd', ease: 'snap' }, { t: at(30), pose: 'castEnd' },
  { t: at(40), pose: 'thrustWind' }, { t: at(47), pose: 'thrustWind' }, { t: cue.beam, pose: 'thrustEnd', ease: 'snap' }, { t: at(68), pose: 'thrustEnd' }, { t: at(74), pose: 'callHigh', ease: 'out' }, { t: at(83), pose: 'callHigh' },
  { t: at(89), pose: 'pushWind' }, { t: at(96), pose: 'spread' }, { t: at(118), pose: 'spread' }, { t: at(126), pose: 'stagger' }, { t: at(134), pose: 'wrapUp' }, { t: at(144), pose: 'wrapUp' }, { t: at(152), pose: 'spread' },
  { t: cue.stuck, pose: 'spread' }, { t: cue.grab, pose: 'callHigh', ease: 'out' }, { t: at(175), pose: 'callHigh' }, { t: cue.last, pose: 'slamEnd', ease: 'inOut' }, { t: at(188), pose: 'slamEnd' }, { t: at(199), pose: 'startle', ease: 'out' }, { t: at(212), pose: 'startle' }, { t: at(222), pose: 'stomp' },
];
export const herWings: readonly WingKey[] = [];
export const herFaces: readonly HerFaceKey[] = [{ t: at(0), face: 'glare' }, { t: cue.first, face: 'strain' }, { t: cue.lift, face: 'shock' }, { t: at(86), face: 'glare' }, { t: cue.fourth, face: 'shock' }, { t: at(134), face: 'down' }, { t: at(148), face: 'side' }, { t: cue.stuck, face: 'shock' }, { t: at(160), face: 'smirk' }, { t: cue.last + 0.05, face: 'shock' }, { t: at(214), face: 'down' }, { t: at(224), face: 'smirk' }];
/** 她看着谁：假剑一亮，头就从烟里转到第五根柱子上去 */
export const herLooks = (t: number): V3 => {
  const f = foxAt(t), k = smoothstep01(clamp01((t - cue.stuck) / 0.12)) * (1 - smoothstep01(clamp01((t - cue.last - 0.05) / 0.2))), [x, y] = [spots.p5[0], spots.p5[1]];
  return [lerp(f[0], x, k), lerp(f[1], y, k), f[2]];
};
void scene; void headingOf;
