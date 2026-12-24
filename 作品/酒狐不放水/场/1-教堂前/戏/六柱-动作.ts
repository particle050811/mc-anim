// 六柱的动作（纯数据）：酒狐的姿势、朝向、表情；亚波伦的招式、翅膀、表情。两个人的事按帧对着排，谁出手的时候另一个在干什么都看得见。
// 酒狐整段是一条连招轨（角色/酒狐连招轨.ts）：路过每个姿势时速度是连着的，不会一招一停。时刻都是动作的秒，慢放那半秒用 act(帧) 折过去。
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import { flowTrack, type FlowKey, type FlowKind } from '../../../角色/酒狐连招轨.ts';
import { mixPose, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { stance, type HerKey, type Stance } from '../../../角色/亚波伦招式.ts';
import type { WingKey } from '../../../角色/亚波伦翅膀.ts';
import { dualPoses as P } from './双刀-招式.ts';
import { starts } from './交接.ts';
import { act, at, cue, foxAt, slow, spots } from './六柱-走位.ts';

// ── 酒狐 ──
/** 朝哪（度，0 朝北、正 = 往左转）：关键点之间匀着转过去 */
const turns: readonly (readonly [t: number, deg: number])[] = [
  [at(0), -99.7], [at(14), -106], [at(28), -122], [at(46), -128], [at(52), -112], [at(61), -58], [at(67), -10], [at(75), 58], [cue.third, 62], [at(92), 30], [at(103), -40], [at(131), -42],
  [cue.toss, 4], [at(155), -8], [act(166), -34], [act(176), -78], [act(202), -90], [act(214), -100], [act(226), -210], [starts.finale - slow.late, -262],
];
export const foxYaw = slow.play((t: number): number => {
  let i = 0;
  while (i + 2 < turns.length && turns[i + 1]![0] <= t) i++;
  const [t0, a] = turns[i]!, [t1, z] = turns[i + 1]!;
  return lerp(a, z, smoothstep01(clamp01((t - t0) / (t1 - t0))));
});
const arms = (body: FoxPose, right: FoxPose, left: FoxPose): FoxPose => ({ ...body, armR: right.armR, aimR: right.aimR, armL: left.armL, aimL: left.aimL });
const half = mixPose(P.scissorWind, P.scissorEnd, 0.5), late = mixPose(P.scissorWind, P.scissorEnd, 0.28);
/** 右手刀正拦腰过第一根，左手还张在外头；接着左手刀过第二根，右手已经合过去了 */
const throughA: FoxPose = { ...arms(half, half, P.scissorWind), twist: 20 }, throughB: FoxPose = { ...arms(mixPose(P.scissorWind, P.scissorEnd, 0.8), P.scissorEnd, late), twist: 4 };
/** 滑停以后压得更低，背对着两根柱子不回头 */
const settled: FoxPose = { ...P.brake, bend: P.brake.bend + 5, head: [24, 4, 0], ears: 0.9 };
/** 两把刀叠在右后方，拧着腰蓄 */
const stacked: FoxPose = { ...P.riseWind, ground: 1, twist: -46, bend: 20, pitch: -26, head: [28, 40, 0], legR: [-18, 60, 18], legL: [58, 84, 14] };
const uncoiled: FoxPose = { ...mixPose(P.riseWind, P.riseEnd, 0.6), ground: 0.6, twist: 8 };
/** 踩在断桩上一蹬 */
const spring: FoxPose = { ...P.coil, pitch: -20, bend: 26 };
const k = (t: number, pose: FoxPose, kind: FlowKind = 'free'): FlowKey => ({ t, pose, kind });
const body = slow.play(flowTrack([
  k(at(0), P.glide), k(at(9), P.glide), k(at(18), P.scissorWind, 'wind'), k(cue.passA, throughA, 'hit'), k(cue.passB, throughB, 'hit'), k(at(35), P.scissorEnd, 'end'), k(at(41), P.brake), k(at(47), settled),
  k(at(56), P.glide), k(at(63), P.glide), k(at(76), P.lastWind, 'wind'), k(cue.third, mixPose(P.lastWind, P.lastEnd, 0.55), 'hit'), k(at(87), P.lastEnd, 'end'),
  k(at(97), P.brake), k(at(107), stacked, 'wind'), k(cue.waves, uncoiled, 'hit'), k(at(117), P.riseEnd, 'end'), k(at(127), P.glide), k(at(137), P.throwWind, 'wind'), k(cue.toss, mixPose(P.throwWind, P.throwEnd, 0.6), 'hit'), k(at(148), P.throwEnd, 'end'),
  k(at(156), spring), k(act(166), P.riseEnd), k(act(176), P.axeWind, 'wind'), k(cue.last - slow.late, mixPose(P.axeWind, P.axeEnd, 0.8), 'hit'), k(act(189), P.axeEnd, 'end'), k(act(202), P.axeEnd), k(act(212), P.glide), k(starts.finale - slow.late, P.brake),
]));
export const foxPoses: readonly FoxKey[] = [{ t: at(8), pose: body }, { t: starts.finale, pose: body }];
export const foxFaces: readonly FaceKey[] = [{ t: at(0), face: 'fierce' }, { t: at(36), face: 'focus' }, { t: at(76), face: 'shout' }, { t: at(92), face: 'focus' }, { t: cue.waves - 0.03, face: 'shout' }, { t: at(124), face: 'focus' }, { t: cue.toss, face: 'smug' }, { t: at(164), face: 'fierce' }, { t: at(176), face: 'shout' }, { t: at(196), face: 'fierce' }];

// ── 亚波伦：两脚钉在原地，只动上身、手、翅膀 ──
const point: Stance = { torso: { bend: 14, turn: -40 }, hip: -14, look: [0, -10], hand: [0.1, 0.64, 1.28], axis: [-0.04, 0.95, -0.3], slide: 0.5, elbow: [1, 0, -0.2], left: [-0.5, -0.2, 1.1], legs: [20, 24, -18, 16], shift: [0, 0.12, -0.03], wings: 'raised' };
/** 光束压着地扫；扫到自己柱子跟前，两手把杖往上一抬 */
const sweepLow = stance(point), heave = stance({ ...point, torso: { bend: -14, turn: -16 }, hip: -6, look: [0, 12], hand: [0.16, 0.46, 1.62], axis: [-0.02, 0.62, 0.78], slide: 0.4, hold: -0.3, left: undefined, elbowL: [-0.8, 0.2, -0.6], shift: [0, -0.06, 0.04], wings: 'flare' });
/** 一杖把陨石拨开：杖从指着他一下扬到头顶外侧 */
const flick = stance({ torso: { bend: -10, turn: 26, side: -6 }, hip: 8, look: [-4, 8], hand: [0.5, 0.08, 1.72], axis: [0.5, -0.2, 0.84], slide: 0.4, elbow: [1, -0.2, -0.3], left: [-0.5, 0.24, 1.3], elbowL: [-0.6, -0.4, -0.8], wings: 'half' });
/** 杖松开浮在身边，腾出两只手合掌 */
const floating = { grip: [0.78, -0.02, 1.36], axis: [0.15, 0.05, 1], drift: 1 } as const satisfies Stance['carry'];
const palmsOpen = stance({ torso: { bend: -8 }, look: [0, 4], hand: [0.62, 0.3, 1.46], axis: [0.15, 0.05, 1], left: [-0.62, 0.3, 1.46], elbow: [0.9, -0.3, -0.4], elbowL: [-0.9, -0.3, -0.4], carry: floating, wings: 'raised' });
const palmsShut = stance({ torso: { bend: 10 }, look: [0, -6], hand: [0.075, 0.5, 1.34], axis: [0.15, 0.05, 1], left: [-0.075, 0.5, 1.34], elbow: [1, 0.1, -0.35], elbowL: [-1, 0.1, -0.35], fronts: [[-1, 0, 0], [1, 0, 0]], legs: [8, 18, -6, 16], carry: floating, wings: 'pushed' });
/** 龙卷被剖开，合着的手给震开 */
const burst = stance({ torso: { bend: -12, turn: 10 }, look: [0, 2], hand: [0.52, 0.34, 1.4], axis: [0.15, 0.05, 1], left: [-0.56, 0.3, 1.46], elbow: [0.9, -0.3, -0.4], elbowL: [-0.9, -0.3, -0.4], tilt: [-5, 0], carry: floating, wings: 'flare' });
/** 低头数身上的链子：左手抬在胸前，只剩两条了 */
const count = stance({ torso: { bend: 13, turn: -6 }, look: [-6, -34], hand: [0.48, 0.1, 1], axis: [0.3, 0.04, 0.95], left: [-0.17, 0.36, 1.14], elbowL: [-0.9, -0.1, -0.7], wings: 'droop' });
/** 抬眼在烟里找人：先往左，再往右 */
const seek = (yaw: number) => stance({ torso: { bend: 4, turn: yaw * 0.4 }, look: [yaw, 2], hand: [0.47, 0.16, 1.06], axis: [0.3, 0.3, 0.9], left: [-0.42, 0.22, 1.12], elbowL: [-0.7, -0.4, -0.8], wings: 'half' });
const seekL = seek(-26), seekR = seek(24);
/** 单手把杖举到头顶，杖尖勾住悬着那颗；再整个人往下一沉，连着石头一起拽下来 */
const hook = stance({ torso: { bend: -16, turn: 18, side: -5 }, hip: 6, look: [2, 20], hand: [0.3, 0.2, 1.84], axis: [-0.08, 0.05, 1], slide: 0.45, elbow: [1, 0.1, -0.2], left: [-0.56, 0.2, 1.2], elbowL: [-0.6, -0.5, -0.8], legs: [10, 26, -10, 26], shift: [0, 0, 0.06], wings: 'raised' });
const haul = stance({ torso: { bend: 34, turn: -22 }, hip: -10, look: [0, 2], hand: [0.06, 0.62, 0.94], axis: [-0.05, 0.9, 0.2], slide: 0.55, hold: -0.2, elbow: [0.8, 0.1, -0.4], elbowL: [-0.8, 0, -0.4], legs: [24, 44, -20, 40], shift: [0, 0.1, -0.12], wings: 'downed' });
/** 近景那三下：愣住 → 垂下眼 → 抬一点下巴 */
const stunned = stance({ torso: { bend: -5, turn: 4 }, look: [0, 0], hand: [0.5, 0.18, 1.08], axis: [0.5, 0.44, 0.74], left: [-0.34, 0.34, 1.16], elbowL: [-1, -0.2, -0.5], wings: 'flare' });
const lowered = stance({ torso: { bend: 6 }, look: [-3, -15], hand: [0.48, 0.1, 1.02], axis: [0.34, 0.24, 0.9], left: [-0.4, 0.2, 1.02], elbowL: [-0.7, -0.4, -0.8], wings: 'half' });
const lifted = stance({ torso: { bend: 0, turn: -4 }, look: [3, -3, 4], hand: [0.47, 0.12, 1.02], axis: [0.34, 0.24, 0.9], left: [-0.38, 0.18, 1.0], elbowL: [-0.7, -0.4, -0.8], wings: 'half' });

export const herMoves: readonly HerKey[] = [
  // 拨着陨石追着砸，第三颗眼看要砸着自己的柱子，一杖拨开
  { t: at(0), pose: 'castWind' }, { t: at(8), pose: 'castWind' }, { t: cue.rockA, pose: 'castEnd', ease: 'snap' }, { t: at(16), pose: 'castEnd' }, { t: at(21), pose: flick, ease: 'snap' }, { t: at(33), pose: flick },
  // 杖尖攒黑光，压着地扫过来，到第三根跟前往上一抬
  { t: at(43), pose: 'thrustWind' }, { t: at(47), pose: 'thrustWind' }, { t: cue.beam, pose: sweepLow, ease: 'snap' }, { t: at(66), pose: sweepLow }, { t: at(73), pose: heave, ease: 'snap' }, { t: at(82), pose: heave },
  // 合掌，龙卷立起来；剖开那一下手给震开
  { t: at(87), pose: palmsOpen }, { t: cue.clap, pose: palmsShut, ease: 'snap' }, { t: at(115), pose: palmsShut }, { t: at(121), pose: burst, ease: 'snap' }, { t: at(127), pose: burst },
  // 低头一看只剩两条链子，抬眼找人，看见第五根上那点蓝光
  { t: at(134), pose: count }, { t: at(142), pose: count }, { t: at(147), pose: seekL }, { t: at(153), pose: seekR }, { t: at(158), pose: seekR },
  // 勾住悬着那颗，拽下来
  { t: at(165), pose: hook, ease: 'out' }, { t: at(173), pose: hook }, { t: cue.last, pose: haul }, { t: at(190), pose: haul },
  { t: at(199), pose: stunned, ease: 'out' }, { t: at(211), pose: stunned }, { t: at(216), pose: lowered }, { t: at(222), pose: lowered }, { t: at(229), pose: lifted },
];
export const herWings: readonly WingKey[] = [];
export const herFaces: readonly HerFaceKey[] = [
  { t: at(0), face: 'glare' }, { t: at(20), face: 'strain' }, { t: at(34), face: 'glare' }, { t: at(66), face: 'strain' }, { t: cue.third, face: 'shock' }, { t: at(88), face: 'glare' }, { t: cue.split, face: 'shock' }, { t: at(130), face: 'down' }, { t: at(144), face: 'side' }, { t: at(150), face: 'sideR' },
  { t: cue.stuck, face: 'shock' }, { t: at(161), face: 'smirk' }, { t: cue.last + 0.04, face: 'shock' }, { t: at(213), face: 'down', sec: 0.1 }, { t: at(225), face: { ...lookBack('smirk') }, sec: 0.12 },
];
function lookBack(mouth: 'smirk') { return { lid: 0.24, look: [0, 0] as const, iris: 1, slant: 4, mouth, blink: false }; }
/** 她看着谁：假剑一亮，头就从烟里转到第五根柱子上去，砸完才转回酒狐 */
export const herLooks = (t: number): V3 => {
  const f = foxAt(t), on = smoothstep01(clamp01((t - cue.stuck) / 0.12)) * (1 - smoothstep01(clamp01((t - at(192)) / 0.2))), [x, y] = [spots.p5[0], spots.p5[1]];
  return [lerp(f[0], x, on), lerp(f[1], y, on), f[2]];
};
