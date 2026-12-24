// 三柱这一段两个人的动作（纯数据）：酒狐的关键姿态、亚波伦的招式和翅膀、两个人的表情。时刻和位置取自 三柱-走位.ts。
// 酒狐从头到尾是一条连招轨：甩剑、横斩、磕柱子、横扫、收刀、居合，每一招都从上一招甩到头的地方起，中间不回架子；跑着出手的时候上身照招式、两条腿照跑步。
import type { PerformanceBar } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import { lerp } from '@engine/core/数学.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { herPoses, stance, touchAt, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import { wingBeat, type WingKey } from '../../../角色/亚波伦翅膀.ts';
import { foxFaces, type FaceKey } from '../../../角色/酒狐表情.ts';
import { foxPose, foxPoses, foxStand, mixPose, type FoxKey, type FoxPose, type Leg } from '../../../角色/酒狐姿势.ts';
import { flowTrack, type FlowKey, type FlowKind } from '../../../角色/酒狐连招轨.ts';
import { b, starts } from './交接.ts';
import { beamSpot, cue, flow, foxAt, slow } from './三柱-走位.ts';
import { blue, key, purple, runner } from './小工具.ts';
import type { FoxGear, Trail } from './类型.ts';

const f = 1 / 60;
const run = runner(foxAt, starts.trio, cue.end, { armR: [34, 0, 52, 10], armL: [-22, 0, -18, 72], aimR: [0.6, -0.78, -0.12, 0.1, -0.1, -1], aimL: [-0.2, 0.75, -0.55, 0, -0.55, -0.8] });
/** 冲过去那几步另起一条，换腿最快的那一下正好落在切镜上 */
const dash = runner(foxAt, cue.split, cue.end);

// ── 酒狐的关键姿态 ──
const slides = { 32: [-54.9, 39.8, -4.7, 46.9], 16: [-37.3, 56.8, 2, 71.7], 8: [-32.7, 66.5, 3.2, 75.2], 0: [-28.6, 76.3, 1.5, 73.7] } as const;
/** 收刀：刀还有几厘米在鞘外（手臂的角度和 世界斩.ts 同一套，照骨骼解的）。背对着她，低头看鞘口 */
const sheathing = (out: keyof typeof slides, p: Partial<FoxPose> = {}): FoxPose => foxStand(17, [5.4, 2.6], [-6, 2.6], { ...foxPoses.noto, pitch: -4, bend: 8, twist: 30, head: [-6, -16, 0], armR: slides[out], aimR: [0.263, -0.902, -0.343, -0.084, 0.333, -0.939], ears: 0.1, ...p });
const moves = {
  /** 刀甩在右后，人往前冲。甩完一刀、追人都是这个样子 */
  carried: foxPose({ pitch: -24, bend: 8, twist: -38, head: [28, 34, 0], armR: [14, -10, 70, 8], armL: [-34, 0, -34, 44], aimR: [0.84, -0.52, 0.02, 0.5, 0.84, 0], ears: 0.4 }),
  /** 左手抡到肩后，往前一甩，剑跟着手出去；右手的刀顺势拖到身后，就是下一刀的预备 */
  tossWind: foxPose({ pitch: -18, bend: 0, twist: 4, head: [18, 0, 0], armR: [24, 0, 54, 10], armL: [-158, 0, -42, 70], aimR: [0.66, -0.74, -0.12, 0.2, 0.2, -1], ears: 0.4 }),
  tossHit: foxPose({ pitch: -22, bend: 10, twist: -30, head: [22, 26, 0], armR: [26, 0, 60, 10], armL: [-112, -10, -4, 14], aimR: [0.7, -0.7, -0.1, 0.3, 0.3, -0.9], ears: 0.5 }),
  tossEnd: foxPose({ pitch: -22, roll: -6, bend: 12, twist: -44, head: [20, 38, 0], armR: [22, -8, 66, 12], armL: [-66, -14, -6, 14], aimR: [0.72, -0.68, -0.1, 0.5, 0.5, -0.7], ears: 0.6 }),
  /** 横着甩一道刀气：拧着腰从右往左带过去 */
  waveWind: foxPose({ pitch: -20, roll: -8, bend: 14, twist: -58, head: [16, 50, 0], armR: [14, -14, 74, 16], armL: [-60, -20, -12, 44], aimR: [0.68, -0.72, -0.1, -0.7, -0.68, 0], ears: 0.5 }),
  waveHit: foxPose({ pitch: -16, bend: 6, twist: 6, head: [14, -4, 0], armR: [-84, 6, 10, 4], armL: [-6, 0, -52, 30], aimR: [0.06, 0.99, 0.06, 0.95, -0.06, 0.2], ears: 0.4 }),
  waveEnd: foxPose({ pitch: -14, bend: 6, twist: 54, head: [12, -48, 0], armR: [-86, 54, -18, 22], armL: [36, 0, -62, 12], aimR: [-0.92, 0.2, 0.26, 0.2, 0.95, 0], ears: 0.4 }),
  /** 滑停：左脚顶在前头，刀横在左边慢慢垂下去，看着她身上的烟散开 */
  halt: foxStand(13, [-8, 3], [9.5, 3.2], { pitch: 2, bend: 14, twist: 34, head: [-2, -32, 6], armR: [-54, 60, -20, 40], armL: [24, 0, -48, 20], aimR: [-0.86, 0.3, -0.36, 0.3, 0.92, 0], ears: 0.1 }),
  /** 光束来了：一矮身，拧过去就跑 */
  bolt: foxStand(11.4, [6, 3], [-7, 3], { pitch: -26, bend: 18, twist: 14, head: [32, -20, 0], armR: [-14, 24, 20, 30], armL: [24, 0, -42, 20], aimR: [0.1, 0.5, -0.8, 0.9, 0.3, 0.2], ears: 0.8 }),
  /** 闪到柱子边上：蹲在那把剑底下，刀垂在右手边 */
  hide: foxStand(10.6, [6.4, 3.2], [-7.4, 3.4], { pitch: -16, bend: 24, twist: -14, head: [22, 12, 0], armR: [2, 0, 40, 30], armL: [-54, 0, -16, 60], aimR: [0.5, 0.5, -0.7, 0.4, -0.7, -0.4], ears: 0.8 }),
  /** 仰头看光束从头顶上甩过去 */
  gaze: foxStand(13.4, [4.6, 2.8], [-6, 3], { pitch: -6, bend: 4, twist: -16, head: [30, 10, 0], armR: [-14, 0, 38, 40], armL: [-30, 0, -18, 44], aimR: [0.5, 0.72, -0.46, 0.3, -0.6, -0.6], ears: 0.4 }),
  /** 刀尖往柱子上一磕：手腕一带一送 */
  tapWind: foxStand(14.6, [5, 2.6], [-5.8, 2.8], { pitch: -6, bend: 8, twist: -30, head: [0, 20, 0], armR: [-44, -10, 44, 52], armL: [2, 0, -26, 34], aimR: [0.5, 0.7, 0.5, 0.7, -0.7, 0], ears: 0 }),
  tapHit: foxStand(14.8, [7, 2.6], [-6.4, 2.8], { pitch: -10, bend: 8, twist: -6, head: [4, 0, 0], armR: [-86, 4, 14, 26], armL: [6, 0, -30, 30], aimR: [-0.1, 0.87, 0.48, -0.97, -0.1, 0], ears: 0 }),
  tapEnd: foxStand(13.6, [7, 2.6], [-6.4, 2.8], { pitch: -10, bend: 10, twist: -12, head: [8, 4, 0], armR: [-78, 0, 22, 38], armL: [2, 0, -34, 34], aimR: [0.16, 0.9, 0.42, -0.97, 0.16, 0], ears: 0 }),
  /** 蹬着柱脚往后跳开，刀拖回右边，落地就是横斩的预备 */
  spring: foxStand(10, [7, 2.4], [-3, 2.6], { pitch: -14, bend: 24, twist: -24, head: [16, 18, 0], armR: [-26, 0, 50, 36], armL: [-20, 0, -46, 24], aimR: [0.6, 0.7, 0.2, 0.7, -0.6, 0], ears: 0.4 }),
  aloft: foxPose({ ground: 0, pitch: 10, bend: 8, twist: -30, head: [-4, 26, 0], armR: [-20, -6, 66, 24], armL: [-60, 0, -40, 40], legR: [56, 64, 8], legL: [20, 74, 8], aimR: [0.84, 0.3, 0.3, 0.3, -0.9, 0], ears: 0.7 }),
  landWind: foxStand(10.8, [-8.4, 3.4], [8, 3], { pitch: -12, bend: 22, twist: -56, head: [16, 50, 0], armR: [16, -12, 74, 14], armL: [-56, -10, -26, 40], aimR: [0.72, -0.68, -0.08, -0.68, -0.72, 0], ears: 0.4 }),
  sweepHit: foxStand(12, [-6.6, 3.2], [8.6, 2.8], { pitch: -14, bend: 10, twist: 6, head: [14, -4, 0], armR: [-84, 6, 8, 4], armL: [-4, 0, -54, 26], aimR: [0.06, 0.99, 0.04, 0.95, -0.06, 0.2], ears: 0.2 }),
  sweepEnd: foxStand(13.4, [-4, 3.4], [6, 3], { pitch: -10, bend: 6, twist: 56, head: [8, -40, 0], armR: [-86, 56, -18, 24], armL: [34, 0, -58, 14], aimR: [-0.94, 0.06, 0.2, 0.06, 0.95, 0], ears: 0.1 }),
  /** 手不离柄，往下沉到底 */
  sink: foxStand(12.2, [8.4, 2.2], [-10.4, 2.6], { ...foxPoses.iai, pitch: -22, bend: 24, twist: 34, head: [30, -20, 0], ears: 0.2 }),
  /** 居合：从左腰横着抽到右外侧 */
  drawHit: foxStand(11.6, [9.4, 2.4], [-11.4, 2.6], { pitch: -18, bend: 10, twist: 2, head: [18, 0, 0], armR: [-86, 0, 16, 4], armL: [30, 0, -44, 20], aimR: [0.04, 0.99, 0.04, -0.99, 0.04, 0], ears: 0.6 }),
  drawEnd: foxStand(12, [9.6, 2.4], [-11.6, 2.6], { pitch: -18, bend: 8, twist: -48, head: [18, 44, 0], armR: [-56, -20, 74, 4], armL: [34, 0, -56, 12], aimR: [0.95, -0.24, 0.1, 0.24, 0.95, 0], ears: 0.6 }),
  /** 砍空了：滑停，刀还甩在左边，转头找人 */
  search: foxStand(12, [-8.6, 3.4], [9.6, 3], { pitch: 4, bend: 14, twist: 30, head: [-2, 30, 0], armR: [-50, 58, -20, 40], armL: [20, 0, -52, 18], aimR: [-0.86, 0.2, -0.36, 0.2, 0.95, 0], ears: 0.1 }),
} as const satisfies Record<string, FoxPose>;

/** 上身照旧，脚踩成一前一后的弓步：换到跑步、从跑步换回来的那几帧，两条腿才有地方落 */
const lunging = (p: FoxPose, R: readonly [number, number], L: readonly [number, number]): FoxPose => foxStand(12, R, L, p);
const pushOff = (p: FoxPose) => lunging(p, [9.6, 2.4], [-11.6, 2.6]), skidding = (p: FoxPose) => lunging(p, [-8.6, 3.4], [9.6, 3]);

/** 时刻写场里的秒，换成动作的秒 */
const at = (t: number, pose: FoxPose, kind?: FlowKind): FlowKey => ({ t: slow(t), pose, kind });
const before = flowTrack([
  at(b(6, 2) - 0.1, moves.carried), at(cue.bare - 2 * f, moves.carried), at(cue.toss - 4 * f, moves.tossWind, 'wind'), at(cue.toss, moves.tossHit, 'hit'), at(cue.toss + 6 * f, moves.tossEnd, 'end'),
  at(cue.slash - 7 * f, moves.waveWind, 'wind'), at(cue.slash, moves.waveHit, 'hit'), at(cue.slash + 7 * f, moves.waveEnd, 'end'), at(b(7, 0.24), moves.halt), at(cue.beam - 2 * f, moves.halt), at(cue.beam + 5 * f, moves.bolt), at(cue.out, moves.bolt),
]), after = flowTrack([
  at(cue.in - 0.02, moves.hide), at(b(7, 2.02), moves.hide), at(b(7, 2.38), moves.gaze), at(cue.tap - 5 * f, moves.tapWind, 'wind'), at(cue.tap, moves.tapHit, 'hit'), at(cue.tap + 3 * f, moves.tapEnd, 'end'), at(cue.hop, moves.spring), at(cue.far + 1 * f, moves.aloft),
  at(cue.sweep - 6 * f, moves.landWind, 'wind'), at(cue.sweep, moves.sweepHit, 'hit'), at(cue.sweep + 5 * f, moves.sweepEnd, 'end'),
  at(b(8, 0.52), sheathing(32)), at(b(8, 0.76), sheathing(16)), at(b(8, 0.9), sheathing(8)), at(cue.click, sheathing(0)), at(b(8, 1.68), moves.sink, 'wind'), at(cue.split, moves.drawHit, 'hit'), at(cue.split + 5 * f, moves.drawEnd, 'end'),
  at(b(8, 2.75), pushOff(moves.carried)), at(cue.hollow - 7 * f, skidding(moves.waveWind), 'wind'), at(cue.hollow, skidding(moves.waveHit), 'hit'), at(cue.hollow + 7 * f, skidding(moves.waveEnd), 'end'), at(cue.end + 0.02, moves.search), at(cue.end + 0.2, moves.search),
]);
/** 腿照跑步的几成、整个人照跑步的几成。居合以后先保持弓步贴地滑出去，切到她脸上那一帧才换成跑：半路换腿会抽一下 */
const legsRun = flow([[b(6, 2) - 0.1, 1], [cue.slash + 6 * f, 1], [b(7, 0.3), 0], [cue.beam + 3 * f, 0], [cue.beam + 12 * f, 1], [cue.out, 1], [cue.in, 0], [cue.close - 0.1 * f, 0], [cue.close, 1], [cue.hollow, 1], [b(8, 3.95), 0], [cue.end + 0.1, 0]]);
const allRun = flow([[b(6, 2), 0], [cue.beam + 4 * f, 0], [cue.beam + 18 * f, 1], [cue.out, 1], [cue.in, 0], [cue.end, 0]]);
const foxMoves = (t: number): FoxPose => {
  const p = t < cue.in ? before(slow(t)) : after(slow(t)), k = legsRun(t)[0]!;
  if (k <= 0) return p;
  // 上身和跑步的前倾不一样，大腿补回来，脚还踩在原处
  // 脚踝早早交给跑步定：自动踩地的那一套只掺一半，膝盖会猛地弹一下
  const r = (t < cue.in ? run : dash)(t), own = Math.min(1, k * 5), leg = (l: Leg, stood: Leg): Leg => [lerp(stood[0], l[0] + r.pitch - p.pitch, k), lerp(stood[1], l[1], k), lerp(stood[2], l[2], k), (l[3] ?? 0) * own, (l[4] ?? 0) * own];
  return mixPose({ ...p, ground: lerp(p.ground, r.ground, k), lift: lerp(p.lift, r.lift, k), legR: leg(r.legR, p.legR), legL: leg(r.legL, p.legL) }, r, allRun(t)[0]!);
};
/** 头 8 帧留给上一段的最后一个姿势补过来 */
export const foxPoseKeys: readonly FoxKey[] = [key(b(6, 2) + 8 * f, foxMoves), key(cue.end, foxMoves)];
const gear: FoxGear = { hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }, sheathed: FoxGear = { ...gear, hold: 'none' };
export const foxGear = (t: number): FoxGear => (t >= cue.click && t < cue.split - 4 * f ? sheathed : gear);
const swept = (hit: number, color: string = '#a66bff'): Trail => ({ hand: 'R', from: hit - 4 * f, to: hit + 5 * f, color });
export const trails: readonly Trail[] = [swept(cue.slash), swept(cue.sweep), swept(cue.split), swept(cue.hollow)];
export const foxFaceKeys: readonly FaceKey[] = [
  { t: b(6, 2), face: 'fierce' }, { t: cue.stomp + 2 * f, face: 'shock', sec: 0.06 }, { t: b(6, 3.2), face: 'focus' }, { t: cue.slash - 0.1, face: 'shout' }, { t: b(7, 0.26), face: 'puzzled' }, { t: cue.beam + 1 * f, face: 'shock', sec: 0.05 }, { t: b(7, 1), face: 'strain' },
  { t: cue.in, face: 'focus' }, { t: b(7, 2.1), face: 'puzzled' }, { t: cue.tap + 4 * f, face: 'smug', sec: 0.08 }, { t: cue.sweep - 0.1, face: 'cold' }, { t: b(8, 0.4), face: { ...foxFaces.calm, look: [0.3, -0.4] }, sec: 0.2 }, { t: b(8, 1.5), face: 'fierce' }, { t: cue.split - 0.05, face: 'shout' }, { t: cue.dash, face: 'fierce' }, { t: b(8, 3.78), face: 'puzzled', sec: 0.08 },
];

// ── 亚波伦 ──
/** 低头看伤口，左手捂在胸前 */
const wounded: HerPose = stance({ torso: { bend: 26, turn: -8 }, look: [0, -26], hand: [0.42, 0.2, 1.12], axis: [0.5, 0.1, 0.86], left: [-0.02, 0.26, 1.22], elbowL: [-0.9, 0, -0.5], legs: [30, 22, 10, 30], tilt: [-12, 0], shift: [0, -0.08, -0.08], wings: 'full' });
/** 杖提起来，再连人带杖往下一墩 */
const lifted: HerPose = stance({ torso: { bend: -8, turn: 10 }, look: [0, -2], hand: [0.4, 0.22, 1.5], axis: [0.05, -0.12, 1], slide: -0.4, left: [-0.4, 0.2, 1.1], elbowL: [-0.9, -0.4, -0.5], legs: [18, 40, -8, 30], tilt: [-8, 0], wings: 'raised' });
/** 左手往上一抬，二三根柱子跟着起来 */
const summon: HerPose = stance({ torso: { bend: -4, turn: 6 }, look: [0, 4], hand: [0.38, 0.28, 1.04], axis: [0.06, -0.02, 1], slide: -0.55, left: [-0.5, 0.3, 1.74], elbowL: [-0.9, -0.2, -0.6], wings: 'full' });
/** 杖端平了对着他，黑光往杖尖收；刀气来了不躲 */
const gather: HerPose = stance({ torso: { bend: 0, turn: 20 }, hip: 8, look: [-2, 4], hand: [0.36, 0.1, 1.24], axis: [0.02, 0.98, 0.02], slide: 0.3, elbow: [0.8, -0.8, -0.2], left: [-0.46, 0.06, 1.02], elbowL: [-1, -0.5, -0.2], legs: [8, 20, -6, 20], wings: 'half' });
const nudged: HerPose = stance({ torso: { bend: -8, turn: 26 }, hip: 8, look: [-2, 6], hand: [0.4, 0, 1.28], axis: [0.04, 0.96, 0.16], slide: 0.3, elbow: [0.8, -0.8, -0.2], left: [-0.52, 0, 1.06], elbowL: [-1, -0.5, -0.2], legs: [14, 22, -4, 24], tilt: [-5, 0], shift: [0, -0.1, 0], wings: 'full' });
const pouring: HerPose = stance({ torso: { bend: 8, turn: -20 }, hip: -6, look: [0, -8], hand: [0.18, 0.56, 1.3], axis: [-0.04, 0.98, -0.16], slide: 0.4, elbow: [0.8, 0, -0.8], left: [-0.4, -0.02, 1.06], elbowL: [-1, -0.4, -0.2], legs: [22, 26, -16, 18], wings: 'raised' });
/** 猛地往上一抬：整个人都往后仰 */
const yanked: HerPose = stance({ torso: { bend: -20, turn: 12 }, look: [0, 2], hand: [0.34, 0.34, 1.78], axis: [0.06, 0.3, 0.95], slide: 0.4, elbow: [1, -0.1, -0.4], left: [-0.5, 0.14, 1.3], elbowL: [-1, -0.4, -0.3], legs: [26, 34, -4, 30], tilt: [-8, 0], shift: [0, -0.14, 0], wings: 'flare' });
/** 左手往身侧一抓，骷髅头一个个从手里冒出来 */
const seize: HerPose = stance({ torso: { bend: 2, turn: 26, side: 4 }, hip: 8, look: [-14, 0], hand: [0.46, 0.02, 1.04], axis: [0.3, 0.1, 0.95], left: [-0.5, 0.4, 1.42], elbowL: [-1, -0.1, -0.8], legs: [-6, 18, 12, 20], wings: 'half' });
/** 往前走，杖尖又攒上了 */
const stalk: HerPose = stance({ torso: { bend: 6, turn: 16 }, hip: 6, look: [-2, -2], hand: [0.4, 0.14, 1.3], axis: [0.04, 0.94, 0.3], slide: 0.3, elbow: [0.8, -0.8, -0.2], left: [-0.44, 0.2, 1.1], elbowL: [-1, -0.4, -0.4], legs: [20, 26, -14, 26], tilt: [8, 0], wings: 'raised' });
/** 链子从背后抽上来：胸口往前一挺，头甩起来，两手撒开 */
const lashed: HerPose = stance({ torso: { bend: -26, turn: -10, side: -6 }, look: [0, 18, 8], hand: [0.56, -0.1, 1.24], axis: [0.7, -0.1, 0.7], left: [-0.56, -0.06, 1.34], elbow: [0.6, -0.8, -0.3], elbowL: [-0.6, -0.8, -0.3], legs: [-18, 24, 26, 40], tilt: [14, 0], shift: [0, 0.2, 0], wings: 'flare' });
/** 拄着杖撑住 */
const propped: HerPose = stance({ torso: { bend: 30, turn: -8 }, look: [0, -14], hand: [0.24, 0.5, 1.06], axis: [0.04, -0.1, 1], slide: -0.2, left: [-0.2, 0.34, 0.86], elbowL: [-0.9, -0.2, -0.6], legs: [30, 48, -20, 50], tilt: [6, 0], shift: [0, 0.06, -0.12], wings: 'droop' });
/** 拔起手边的剑，举到脸旁边看 */
const pull: HerPose = stance({ torso: { bend: 16, turn: 20 }, look: [-20, -16], hand: [0.44, 0.1, 1], axis: [0.26, 0.1, 0.96], left: [-0.42, 0.46, 1.0], elbowL: [-0.9, -0.2, -0.6], legs: [16, 30, -6, 28], wings: 'folded' });
const studying: HerPose = stance({ torso: { bend: 2, turn: 18 }, hip: 4, look: [-26, -4, 4], hand: [0.46, 0.02, 1.02], axis: [0.3, 0.16, 0.94], left: [-0.34, 0.42, 1.36], elbowL: [-0.8, -0.1, -0.9], wings: 'folded' });

/** 抬起眼来，下巴一扬 */
const knowing: HerPose = stance({ torso: { bend: -2, turn: 14 }, hip: 4, look: [-6, 6, 6], hand: [0.46, 0.02, 1.02], axis: [0.3, 0.16, 0.94], left: [-0.38, 0.4, 1.3], elbowL: [-0.8, -0.1, -0.9], wings: 'folded' });

export const herBars: readonly PerformanceBar[] = [{ start: b(6, 2) - 0.2, dest: b(6, 2) - 0.1, pose: '站立' }];
export const herMoveKeys: readonly HerKey[] = [
  // 往后飞出去，脚一沾地就刹住，低头看一眼伤口；看见剑又来了，杖往地上一砸
  { t: b(6, 2) + 5 * f, pose: 'reel' }, { t: b(6, 2.42), pose: wounded, ease: 'out' }, { t: b(6, 2.56), pose: wounded }, { t: cue.stomp - 4 * f, pose: lifted, ease: 'out' }, { t: cue.stomp, pose: 'stomp', ease: 'snap' }, { t: cue.riseB - 5 * f, pose: 'stomp' },
  { t: cue.riseB, pose: summon, ease: 'out' }, { t: cue.riseC + 3 * f, pose: summon }, { t: b(6, 3.9), pose: gather }, { t: cue.clang - 1 * f, pose: gather }, { t: cue.clang + 3 * f, pose: nudged, ease: 'out' }, { t: b(7, 0.36), pose: gather }, { t: cue.beam - 5 * f, pose: gather },
  { t: cue.beam + 4 * f, pose: touchAt(beamSpot, pouring) }, { t: cue.yank - 2 * f, pose: touchAt(beamSpot, pouring) }, { t: cue.yank + 5 * f, pose: yanked, ease: 'out' }, { t: b(7, 2.3), pose: yanked },
  { t: b(7, 2.62), pose: seize }, { t: b(7, 3.3), pose: seize }, { t: cue.skulls - 6 * f, pose: 'pushWind' }, { t: cue.skulls - 3 * f, pose: 'pushWind' }, { t: cue.skulls + 3 * f, pose: 'push', ease: 'snap' }, { t: b(8, 0), pose: 'push' },
  { t: b(8, 0.45), pose: stalk }, { t: cue.lash - 1 * f, pose: stalk }, { t: cue.lash + 11 * f, pose: lashed, ease: 'out' }, { t: b(8, 2.12), pose: propped }, { t: cue.taken, pose: pull }, { t: cue.close + 3 * f, pose: studying }, { t: cue.raise - 2 * f, pose: studying }, { t: cue.smirk, pose: knowing }, { t: cue.smoke, pose: knowing },
];
export const herWingKeys: readonly WingKey[] = [...wingBeat('push', cue.skulls, 0.9)];
export const herFaceKeys: readonly HerFaceKey[] = [
  { t: b(6, 2), face: 'hurt' }, { t: b(6, 2.36), face: 'down', sec: 0.08 }, { t: b(6, 2.6), face: 'glare', sec: 0.08 }, { t: b(6, 3.7), face: 'calm' }, { t: b(7, 0.24), face: 'smirk' }, { t: cue.beam, face: 'glare' }, { t: cue.yank - 2 * f, face: 'shock', sec: 0.05 },
  { t: b(7, 2.3), face: 'sideR', sec: 0.08 }, { t: b(7, 2.6), face: 'glare' }, { t: b(8, 0.2), face: 'smirk' }, { t: cue.lash, face: 'hurt', sec: 0.04 }, { t: b(8, 2.05), face: 'strain' }, { t: cue.taken - 2 * f, face: 'down' }, { t: cue.raise, face: 'side', sec: 0.09 }, { t: cue.smirk, face: 'smirk', sec: 0.1 },
];
export { blue, purple };
