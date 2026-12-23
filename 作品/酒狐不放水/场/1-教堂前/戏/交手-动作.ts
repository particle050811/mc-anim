// 交手这一段两个人的动作：酒狐的关键姿态轨、亚波伦的悬停施法和近身招式、两个人的表情。时刻和位置取自 交手-走位.ts，姿势取自 交手-招式.ts。纯数据。
import type { V3 } from '@engine/core/坐标.ts';
import type { PerformanceBar, PoseName } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import type { HerKey } from '../../../角色/亚波伦招式.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import type { Ease, FoxKey, FoxPose } from '../../../角色/酒狐姿势.ts';
import { b } from './交接.ts';
import { moves, upperBody, whirl } from './交手-招式.ts';
import { cue, foxAt, herAt, stepSpots } from './交手-走位.ts';
import { key, runner } from './小工具.ts';
import type { Span } from './类型.ts';

const at = (t: number, pose: FoxKey['pose'], ease?: Ease) => key(t, pose, ease);
/** 一刀：蓄满、甩出去、打中那一刻刀正好在人身上、收到底。lead 提前多久蓄好，out 打中以后多久收到底 */
const strike = (t: number, wind: FoxKey['pose'], hit: FoxPose, end: FoxPose, { lead = 0.2, swing = 0.07, out = 0.1 } = {}): FoxKey[] => [at(t - lead, wind, 'out'), at(t - swing, wind, 'linear'), at(t, hit, 'in'), at(t + out, end, 'out')];

const run = runner(foxAt, 0, b(8)), legs = (pose: FoxPose) => upperBody(run, pose);
const { kick, thrust } = moves;
/** 往后翻一整圈落地：转到 330 度就是前倾 30 度，换成 brake 的写法接着走 */
const overBack: FoxPose = { ...moves.brake, ground: 0, pitch: 334 };
export const foxPoseKeys: readonly FoxKey[] = [
  at(0, run),
  // 一刀两半，从两半中间冲出来，顺手拨开两把飞剑
  at(cue.split - 0.3, run), ...strike(cue.split, legs(moves.splitWind), moves.splitHit, moves.splitEnd, { lead: 0.18 }), at(cue.split + 0.17, moves.splitEnd),
  at(cue.flickA - 0.05, legs(moves.flickHigh), 'inOut'), at(cue.flickA + 0.05, legs(moves.flickHigh)), at(cue.flickB, legs(moves.flickLow), 'inOut'), at(cue.flickB + 0.06, legs(moves.flickLow)), at(cue.flickB + 0.2, run),
  // 转身一圈抽回去，刹一下接着跑
  at(cue.bat - 0.28, run), at(cue.bat - 0.13, moves.batWind, 'out'), at(cue.bat - 0.06, moves.batWind, 'linear'), at(cue.bat, moves.batHit, 'in'), at(cue.bat + 0.1, moves.batEnd, 'out'), at(cue.bat + 0.2, moves.batEnd), at(cue.bat + 0.36, run),
  // 滑铲：躺平、纳刀、弹起来居合，再燕返
  at(cue.slide - 0.06, run), at(cue.slide + 0.08, moves.slideIn, 'out'), at(cue.slide + 0.2, moves.slideIn), at(cue.slide + 0.3, moves.slideSheath), at(cue.iai - 0.16, moves.slideSheath), at(cue.iai - 0.075, moves.iaiCoil, 'out'), at(cue.iai, moves.iaiHit, 'in'), at(cue.iai + 0.09, moves.iaiEnd, 'out'), at(cue.iai + 0.2, moves.iaiEnd),
  at(cue.swallow - 0.07, moves.iaiEnd), at(cue.swallow, moves.returnHit, 'in'), at(cue.swallow + 0.09, moves.returnEnd, 'out'), at(cue.jab - 0.12, moves.returnEnd), at(cue.jab - 0.02, moves.leanBack, 'out'), at(cue.jab + 0.07, moves.leanBack),
  // 连格四下，一下一个架法
  ...([moves.guardRight, moves.guardLeft, moves.guardHigh, moves.guardLow] as const).flatMap((pose, i) => [at(cue.stabs[i]! - 0.02, pose, 'out'), at(cue.stabs[i]! + 0.05, pose)]),
  // 起跳，翻过头顶，拧半圈落在背后
  at(cue.sweep - 0.12, moves.crouch, 'out'), at(cue.sweep, moves.vault, 'out'), at(cue.over, moves.flip, 'linear'), at(b(3, 2.4), { ...moves.land, ground: 0.6 }, 'linear'), at(b(3, 2.6), moves.land, 'out'),
  at(cue.backCut - 0.07, moves.land), at(cue.backCut, moves.backHit, 'in'), at(cue.backCut + 0.1, moves.backEnd, 'out'), at(cue.backCut + 0.22, moves.backEnd),
  // 一掌打在肚子上，倒翻一圈，插刀刹停
  at(cue.blast - 0.05, moves.guardRight), at(cue.blast + 0.03, moves.gut, 'snap'), at(cue.blast + 0.13, moves.gut), at(cue.blast + 0.24, { ...moves.flung, pitch: 170 }, 'in'), at(cue.blast + 0.36, overBack, 'linear'), at(cue.blast + 0.36, { ...overBack, pitch: -26 }), at(cue.blast + 0.42, moves.brake, 'out'),
  // 脚底下顶起来，借势跳劈，「当」的一声
  at(cue.launch + 0.02, moves.brake), at(cue.launch + 0.12, moves.tossed, 'out'), at(cue.launch + 0.2, moves.tossed), at(cue.clang - 0.16, moves.chopWind), at(cue.clang - 0.07, moves.chopWind), at(cue.clang, moves.chopHit, 'in'), at(cue.clang + 0.09, moves.recoil, 'snap'), at(cue.clang + 0.2, moves.recoil),
  at(cue.realize, moves.realizeLook), at(cue.realize + 0.24, moves.realizeTurn),
  // 一闪断第一根，蹬着往下滑的上半截折回来，一条线捅穿第二根
  at(cue.pillarA - 0.13, moves.dashWind, 'out'), at(cue.pillarA - 0.05, moves.dashWind), at(cue.pillarA, moves.hollowHit, 'in'), at(cue.pillarA + 0.07, moves.dashEnd, 'out'), at(cue.pillarA + 0.15, moves.dashEnd),
  at(cue.pillarA + 0.27, kick, 'out'), at(cue.pillarA + 0.31, kick), at(cue.pillarB - 0.06, thrust, 'out'), at(cue.pillarB + 0.05, thrust), at(cue.pillarB + 0.17, moves.waveWind, 'out'),
  // 十字刀气，隔着二十来格打烂第三根
  at(b(5, 1.42), moves.waveWind), at(b(5, 1.55), moves.waveUp, 'snap'), at(b(5, 1.72), moves.waveUp), at(b(5, 1.88), moves.waveDown, 'snap'), at(b(5, 2.2), moves.waveDown),
  // 抡刀挡箭，蹲，起跳，踩着流星往上
  at(b(5, 2.5), whirl(b(5, 2.5), 4.4)), at(b(5, 3.4), whirl(b(5, 2.5), 4.4)), at(cue.leap - 0.07, moves.crouch), at(cue.leap - 0.02, moves.crouch), at(cue.leap + 0.07, moves.spring, 'out'),
  ...cue.steps.flatMap((t, i) => [at(t - 0.07, i % 2 ? moves.corkscrew : moves.spring), at(t, moves.step, 'inOut'), at(t + 0.035, moves.step), at(t + 0.1, i % 2 ? moves.spring : moves.springL, 'out')]),
  at(b(6, 2.7), moves.corkscrew), at(b(6, 3.1), moves.skyWind), at(b(6, 3.7), moves.skyWind),
  // 从天上劈下来，压着她砸到地上
  at(cue.skyCut - 0.07, moves.skyDrop), at(cue.skyCut, moves.skyHit, 'in'), at(cue.skyCut + 0.1, moves.skyEnd, 'out'), at(cue.skyCut + 0.24, moves.press), at(cue.crash, moves.press), at(cue.crash + 0.06, moves.pressLand, 'snap'), at(cue.vanish, moves.pressLand),
  // 接着一刀横扫，只扫到烟
  at(cue.hollow - 0.07, moves.hollowWind, 'out'), at(cue.hollow, moves.hollowHit, 'in'), at(cue.hollow + 0.1, moves.hollowEnd, 'out'), at(cue.hollow + 0.2, moves.hollowEnd), at(b(8), moves.lost),
];

/** 抽骷髅头那一下整个人转一圈（往右转） */
export const foxSpin = (a: number) => {
  const from = cue.bat - 0.3, to = cue.bat + 0.02, x = Math.min(1, Math.max(0, (a - from) / (to - from)));
  return a < from || a >= to ? 0 : -360 * x * x * (3 - 2 * x);
};
/** 这几段脸一直冲着她，不顺着跑的方向转 */
export const foxEyes: readonly Span[] = [[cue.iai - 0.1, cue.pillarA - 0.24], [b(5, 1.3), cue.leap - 0.05], [b(6, 2.3), b(8)]];
/** 看着谁：默认看她；到了她头顶正上方就看着北边（脚底下那个方向没有准头），第三根柱子那两刀看着柱子 */
export const foxLook = (t: number): V3 => {
  const her = herAt(t), f = foxAt(t);
  return t > b(6, 2.3) ? [f[0] + 0.6, f[1] + 8, f[2]] : t > b(5, 1.3) && t < b(5, 2.3) ? [f[0] + 20, f[1] + 1, f[2]] : her;
};
/** 她看着谁：酒狐翻过头顶那一下她没跟上，还看着刚才那个地方 */
export const herLook = (t: number): V3 => (t > cue.sweep && t < b(3, 3.45) ? foxAt(cue.sweep) : t > cue.skyCut - 0.1 ? [herAt(t)[0], herAt(t)[1] - 8, 0] : foxAt(t));

const bar = (start: number, pose: PoseName, sec = 0.26, ease?: '线性'): PerformanceBar => ({ start, dest: start + sec, pose, ease });
export const herBars: readonly PerformanceBar[] = [
  { start: -1, pose: '悬停' }, bar(cue.fire - 0.55, '蓄势', 0.36), bar(cue.fire - 0.07, '开盘', 0.09, '线性'), bar(b(0, 3.2), '指向'), bar(b(1, 0.1), '连射', 0.16), bar(b(1, 0.9), '侧飞', 0.2), bar(b(1, 1.6), '回拉', 0.16), bar(b(1, 2.1), '开盘', 0.09, '线性'), bar(b(1, 2.9), '指向', 0.2),
  bar(cue.skullBack, '后仰闪', 0.1, '线性'), bar(cue.beam - 0.12, '指向', 0.12), bar(cue.iai - 0.15, '侧身定杖', 0.12), bar(b(3, 1.2), '回拉', 0.2), bar(cue.backCut + 0.02, '后仰闪', 0.08, '线性'), bar(cue.blast + 0.2, '站立', 0.24),
  bar(cue.pillarA - 0.2, '连射', 0.18), bar(b(5, 0.8), '指向', 0.2), bar(cue.pillarC, '后仰闪', 0.1, '线性'), bar(cue.ascend + 0.06, '升空', 0.2), bar(b(5, 3.2), '蓄势', 0.3), bar(cue.leap - 0.1, '开盘', 0.1, '线性'), bar(b(6, 0.6), '升指', 0.25), bar(b(6, 1.5), '连射', 0.2), bar(b(6, 2.6), '回拉', 0.25),
  bar(cue.skyCut, '后仰闪', 0.07, '线性'), bar(cue.crash, '后仰闪', 0.1), bar(cue.vanish - 0.16, '瞬移收', 0.12),
];
export const herMoveKeys: readonly HerKey[] = [
  // 蛛腿合拢挡住抽回来的骷髅头
  { t: cue.skullBack - 0.2, pose: 'free' }, { t: cue.skullBack - 0.07, pose: 'legShield', ease: 'out' }, { t: cue.skullBack + 0.1, pose: 'legShield' }, { t: cue.beam - 0.02, pose: 'free' },
  // 横杖架住居合、仰身让过燕返、杖尾戳
  { t: cue.iai - 0.14, pose: 'free' }, { t: cue.iai - 0.03, pose: 'block', ease: 'out' }, { t: cue.iai + 0.16, pose: 'block' }, { t: cue.swallow - 0.03, pose: 'reel', ease: 'out' }, { t: cue.swallow + 0.06, pose: 'reel' }, { t: cue.jab - 0.11, pose: 'sweepWind' }, { t: cue.jab, pose: 'butt', ease: 'snap' }, { t: cue.jab + 0.07, pose: 'butt' },
  // 蛛腿一下接一下
  ...cue.stabs.flatMap((t): HerKey[] => [{ t: t - 0.075, pose: { UpBody: { rot: [-6, 0, 0] } }, ease: 'out' }, { t, pose: 'legStab', ease: 'snap' }]),
  // 抡杖扫腿，扫空了；背后挨一刀；转身一掌
  { t: cue.sweep - 0.13, pose: 'sweepWind' }, { t: cue.sweep + 0.08, pose: 'sweepEnd', ease: 'snap' }, { t: cue.backCut - 0.02, pose: 'sweepEnd' }, { t: cue.backCut + 0.07, pose: 'reel', ease: 'snap' }, { t: cue.blast - 0.14, pose: { UpBody: { rot: [4, -30, 0] } } }, { t: cue.blast, pose: 'push', ease: 'snap' }, { t: cue.blast + 0.2, pose: 'push' },
  // 举杖、拄下去；刀砍在头上一动不动，拿杖尖把刀拨开
  { t: cue.stomp - 0.16, pose: 'slamWind' }, { t: cue.stomp, pose: 'stomp', ease: 'snap' }, { t: cue.clang + 0.08, pose: 'stomp' }, { t: cue.clang + 0.2, pose: 'dust' }, { t: cue.realize + 0.08, pose: 'dust' }, { t: cue.pillarA - 0.05, pose: 'free' },
  // 柱子没了，摊开手升上去
  { t: b(5, 2.7), pose: 'free' }, { t: b(5, 3.2), pose: 'spread' }, { t: b(6, 0.4), pose: 'spread' }, { t: b(6, 0.8), pose: 'free' },
  { t: cue.skyCut - 0.1, pose: 'free' }, { t: cue.skyCut - 0.02, pose: 'block', ease: 'out' }, { t: cue.skyCut + 0.05, pose: 'reel', ease: 'snap' }, { t: cue.crash, pose: 'reel' }, { t: cue.vanish - 0.1, pose: 'free' },
];

export const foxFaceKeys: readonly FaceKey[] = [
  { t: 0, face: 'focus' }, { t: cue.split - 0.2, face: 'fierce' }, { t: cue.bat, face: 'shout' }, { t: b(1, 3.2), face: 'fierce' }, { t: cue.slide, face: 'focus' }, { t: cue.iai - 0.03, face: 'shout' }, { t: cue.iai + 0.3, face: 'fierce' },
  { t: cue.stabs[0], face: 'focus' }, { t: cue.over, face: 'smug' }, { t: cue.backCut - 0.06, face: 'shout' }, { t: cue.blast, face: 'hurt', sec: 0.04 }, { t: cue.blast + 0.44, face: 'fierce' }, { t: cue.launch + 0.04, face: 'hurt', sec: 0.05 }, { t: cue.clang - 0.18, face: 'shout' }, { t: cue.clang + 0.05, face: 'puzzled', sec: 0.06 },
  { t: cue.realize + 0.16, face: 'smug' }, { t: cue.pillarA - 0.12, face: 'fierce' }, { t: cue.pillarB - 0.1, face: 'shout' }, { t: b(5, 2.4), face: 'focus' }, { t: cue.leap, face: 'fierce' }, { t: b(6, 3), face: 'focus' }, { t: b(6, 3.7), face: 'shout' }, { t: cue.crash + 0.1, face: 'fierce' }, { t: cue.hollow + 0.12, face: 'puzzled' },
];
export const herFaceKeys: readonly HerFaceKey[] = [
  { t: 0, face: 'calm' }, { t: cue.skullBack - 0.1, face: 'shock' }, { t: cue.beam, face: 'calm' }, { t: cue.backCut, face: 'shock', sec: 0.05 }, { t: cue.blast - 0.1, face: 'calm' }, { t: cue.stomp, face: 'smirk' }, { t: cue.clang + 0.1, face: 'side' }, { t: cue.pillarA, face: 'calm' }, { t: cue.pillarC, face: 'shock' }, { t: b(5, 3), face: 'calm' }, { t: cue.skyCut - 0.12, face: 'shock' }, { t: cue.vanish - 0.1, face: 'smirk' },
];
export { stepSpots };
