// 红圈这一段两个人的动作（纯数据）：酒狐的关键姿态、亚波伦的招式和翅膀、两个人的表情。时刻和位置取自 红圈-走位.ts。
// 酒狐瞬步前后各一条连招轨，最后一镜套慢放的钟。刀往哪指用 aim 写：刃口总朝着刀走的方向，两个关键点之间才是平着扫过去，不会半路翻。
import { clamp01, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { PerformanceBar } from '@库/角色/亚波伦/动作/亚波伦演出.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { stance, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import { wingShapes, type WingKey, type WingPose, type WingShape } from '../../../角色/亚波伦翅膀.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import { foxPose, foxPoses, foxStand, type Aim, type Arm, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { flowTrack, type FlowKey, type FlowKind } from '../../../角色/酒狐连招轨.ts';
import { starts } from './交接.ts';
import { cue, frame as f, slow, slowest } from './红圈-走位.ts';
import type { FoxGear, Trail } from './类型.ts';

// ── 酒狐的关键姿态 ──
/** 刀尖在身前往左 az 度、往上 el 度；way 刀正往哪边扫：1 往左、−1 往右，刃口朝那边 */
const aim = (az: number, el: number, way: 1 | -1): Aim => { const [s, c, u, v] = [Math.sin(rad(az)), Math.cos(rad(az)), Math.cos(rad(el)), Math.sin(rad(el))]; return [-s * u, c * u, v, -c * way, -s * way, 0]; };
/** 左手按鞘、右手搭柄；收刀时右手离鞘口还有多远（手臂的角度和 世界斩.ts 同一套，照骨骼解的） */
const slides = { 32: [-54.9, 39.8, -4.7, 46.9], 16: [-37.3, 56.8, 2, 71.7], 0: [-28.6, 76.3, 1.5, 73.7] } as const satisfies Record<number, Arm>;
const sheathing = (out: keyof typeof slides, hip: number, p: Partial<FoxPose>): FoxPose => foxStand(hip, [6, 2.4], [-7, 2.6], { ...foxPoses.noto, armR: slides[out], aimR: [0.263, -0.902, -0.343, -0.084, 0.333, -0.939], ...p });
const moves = {
  /** 从左腰横着拉到右外侧，砍在烟上 */
  cutWind: foxStand(14.4, [5.6, 2.6], [-8.4, 2.8], { pitch: -14, bend: 12, twist: 50, head: [12, -44, 0], armR: [-60, 48, -28, 38], armL: [28, 0, -36, 18], aimR: aim(108, 2, -1), ears: 0.4 }),
  cutHit: foxStand(13.2, [8.2, 2.4], [-10.2, 2.6], { pitch: -18, bend: 10, twist: 0, head: [16, 0, 0], armR: [-84, 0, 12, 4], armL: [32, 0, -50, 16], aimR: aim(0, 2, -1), ears: 0.3 }),
  cutEnd: foxStand(13.4, [8.6, 2.4], [-10.2, 2.6], { pitch: -14, bend: 8, twist: -54, head: [6, 44, 0], armR: [-56, -20, 76, 4], armL: [34, 0, -58, 12], aimR: aim(-104, 4, -1), ears: 0.2 }),
  /** 刀还甩在右边，低头看见脚下亮了 */
  notice: foxStand(15, [4.6, 2.8], [-6, 2.8], { pitch: -4, bend: 16, twist: -40, head: [-14, 34, 0], armR: [-34, -16, 66, 10], armL: [20, 0, -48, 22], aimR: aim(-112, -8, -1), ears: 0.8 }),
  /** 圆月斩：人一到就拧在右后，转身一整圈，左手顺势往天上一指 */
  moonWind: foxStand(12.4, [-7.6, 3.4], [7.8, 3.2], { pitch: -16, bend: 16, twist: -56, head: [18, 50, 0], armR: [16, -12, 74, 14], armL: [-58, -16, -20, 46], aimR: aim(-138, -4, 1), ears: 0.5 }),
  moonHit: foxStand(11.4, [6.2, 4.2], [-6.2, 4.2], { pitch: -12, bend: 10, twist: -4, head: [12, 6, 0], armR: [-80, -8, 52, 2], armL: [-60, 0, -58, 20], aimR: aim(-40, -2, 1), ears: 0.5 }),
  moonEnd: foxStand(12.8, [7, 3.6], [-7.4, 3.6], { pitch: -6, bend: 2, twist: 30, head: [12, -26, 0], armR: [-66, 52, -14, 24], armL: [-164, 0, -12, 8], aimR: aim(88, -6, 1), ears: 0.3 }),
  /** 刀举起来，刀尖往地上一压：她头顶的剑跟着落 */
  pressWind: foxStand(15.8, [4.6, 2.4], [-5.8, 2.6], { pitch: 2, bend: -8, twist: -16, head: [6, 14, 0], armR: [-140, 0, 16, 26], armL: [-30, 0, -34, 44], aimR: [0.08, 0.3, 0.95, 0, 0.95, -0.3], ears: 0.2 }),
  pressDown: foxStand(12.2, [7.4, 2.4], [-8.4, 2.8], { pitch: -20, bend: 20, twist: 6, head: [24, -4, 0], armR: [-50, 2, 2, 6], armL: [16, 0, -46, 22], aimR: [0, 0.74, -0.67, 0, -0.67, -0.74], ears: 0.3 }),
  /** 收刀入鞘：眼睛不离她 */
  sheathOut: sheathing(32, 14.6, { pitch: -8, bend: 12, twist: 26, head: [6, -26, 0] }),
  sheathIn: sheathing(0, 14, { pitch: -10, bend: 14, twist: 30, head: [8, -30, 0] }),
  /** 压低，前脚滑出半步，手按在柄上 */
  sink: foxStand(12.6, [8.6, 2.2], [-9.6, 2.6], { ...foxPoses.iai, pitch: -20, bend: 24, twist: 36, head: [28, -34, 0], ears: 0.5 }),
  /** 压到最低。刀尖写成出鞘以后真正出来的方向：左下往右上 */
  coil: foxStand(10.6, [9.6, 2.2], [-11.4, 2.6], { ...foxPoses.iai, pitch: -28, bend: 28, twist: 48, head: [38, -44, 0], aimR: [-0.6, 0.1, -0.79, -0.09, 0.93, 0.19], ears: 0.9 }),
  /** 居合：砍进胸口、甩到右上、走过头顶、落在右后 */
  drawHit: foxPose({ pitch: -16, bend: 2, twist: -8, head: [14, 8, 0], armR: [-100, -6, 14, 2], armL: [58, 10, -10, 70], legR: [62, 58, 10], legL: [-52, 12, 10], aimR: [0.1, 0.93, 0.34, 0.86, -0.24, 0.42], ears: 0.8 }),
  drawEnd: foxPose({ pitch: -8, bend: -10, twist: -50, head: [8, 46, 0], armR: [-136, -30, 62, 0], armL: [60, 10, -14, 60], legR: [58, 48, 12], legL: [-52, 10, 12], aimR: [0.7, -0.14, 0.7, 0.56, -0.5, -0.66], ears: 0.6 }),
  overhead: foxPose({ pitch: -12, bend: 0, twist: -40, head: [14, 38, 0], armR: [-150, -10, 40, 40], armL: [40, 0, -40, 40], legR: [50, 60, 10], legL: [-40, 24, 10], aimR: [0.5, -0.76, 0.42, 0.2, -0.36, -0.9], ears: 0.5 }),
  /** 刀甩在右后往前追：和三柱开头那个姿势一样 */
  carried: foxPose({ pitch: -24, bend: 8, twist: -38, head: [28, 34, 0], armR: [14, -10, 70, 8], armL: [-34, 0, -34, 44], legR: [58, 50, 6], legL: [-18, 46, 6], aimR: [0.84, -0.52, 0.02, 0.5, 0.84, 0], ears: 0.4 }),
} as const satisfies Record<string, FoxPose>;

const at = (t: number, pose: FoxPose, kind?: FlowKind): FlowKey => ({ t, pose, kind }), hit = slow.act(cue.hit);
const before = flowTrack([
  at(starts.circle, moves.cutWind), at(cue.cut - 4 * f, moves.cutWind, 'wind'), at(cue.cut, moves.cutHit, 'hit'), at(cue.cut + 5 * f, moves.cutEnd, 'end'), at(cue.out + 2 * f, moves.notice),
]), after = flowTrack([
  at(cue.in - 2 * f, moves.moonWind), at(cue.spin, moves.moonWind, 'wind'), at(cue.spin + 8 * f, moves.moonHit, 'hit'), at(cue.sweep + 2 * f, moves.moonEnd, 'end'), at(cue.eyes + 4 * f, moves.moonEnd),
  at(cue.press - 11 * f, moves.pressWind), at(cue.wide + 5 * f, moves.pressWind, 'wind'), at(cue.pinned, moves.pressDown, 'end'), at(cue.pinned + 2 * f, moves.pressDown),
  at(cue.sheathed - 6 * f, moves.sheathOut), at(cue.sheathed + f, moves.sheathIn), at(cue.beam, moves.sink),
  at(hit - 3 * f, moves.coil, 'wind'), at(hit, moves.drawHit, 'hit'), at(hit + 5 * f, moves.drawEnd, 'end'), at(hit + 11 * f, moves.overhead), at(slow.act(cue.end), moves.carried), at(slow.act(cue.end) + 0.2, moves.carried),
]);
const foxMoves = slow.play((a: number): FoxPose => (a < cue.in ? before(a) : after(a)));
/** 头 8 帧留给上一段的最后一个姿势补过来 */
export const foxPoseKeys: readonly FoxKey[] = [{ t: starts.circle + 8 * f, pose: foxMoves }, { t: cue.end, pose: foxMoves }];

/** 脸朝哪（度，0 朝北、正 = 往左转）：砍完顺着刀的劲往右转过去，朝着飘走的烟；瞬步到了面朝她，圆月斩往左转一整圈 */
const toHer = -75;
const turnTo = (t: number, a: number, z: number, from: number, to: number) => { const u = clamp01((t - a) / (z - a)); return from + (to - from) * smoothstep01(u); };
export const foxYaw = (t: number): number => {
  if (t < cue.in) return -57 - 16 * smoothstep01(clamp01((t - cue.cut + 4 * f) / (9 * f))) + turnTo(t, cue.cut + 4 * f, cue.out + 8 * f, 0, -120);
  if (t > cue.eyes + 6 * f) return toHer;
  const wound = turnTo(t, cue.in, cue.spin - f, 0, -18);
  return toHer + wound + turnTo(t, cue.spin - 2 * f, cue.sweep + 3 * f, 0, 378);
};
const single: FoxGear = { hold: 'R', weapon: 'dual', sheaths: true, loneSheath: true, mask: true }, sheathed: FoxGear = { ...single, hold: 'none' };
/** 拇指一顶，刀出鞘的时刻 */
export const drawn = slow.real(hit - 3 * f);
export const foxGear = (t: number): FoxGear => (t >= cue.sheathed && t < drawn ? sheathed : single);
export const trails: readonly Trail[] = [
  { hand: 'R', from: cue.cut - 4 * f, to: cue.cut + 5 * f, color: '#a66bff' }, { hand: 'R', from: cue.spin, to: cue.sweep + 2 * f, color: '#a66bff' }, { hand: 'R', from: drawn, to: cue.hit + 9 * f, color: '#a66bff' },
];
export const foxFaces: readonly FaceKey[] = [
  { t: starts.circle, face: 'shout' }, { t: cue.cut + 4 * f, face: 'puzzled', sec: 0.05 }, { t: cue.in, face: 'focus' }, { t: cue.spin, face: 'shout' }, { t: cue.sweep + 4 * f, face: 'smug' },
  { t: cue.wide - 4 * f, face: 'fierce' }, { t: cue.pinned + 6 * f, face: 'focus' }, { t: cue.sheathed, face: 'cold', sec: 0.2 }, { t: drawn - f, face: 'shout', sec: 0.05 }, { t: cue.hit + 14 * f, face: 'fierce' },
];

// ── 亚波伦 ──
/** 杖尾离地 → 一点地：站住不跑了，下巴抬着 */
const plantWind = stance({ torso: { bend: -4, turn: -10 }, look: [0, 2, 3], hand: [0.38, 0.28, 1.22], axis: [0.05, -0.04, 1], slide: -0.5, left: [-0.46, 0.2, 1.16], elbowL: [-0.9, -0.4, -0.5], legs: [6, 12, -6, 14], wings: 'raised' });
const plant = stance({ torso: { bend: -4, turn: -6 }, look: [0, 5, 4], hand: [0.38, 0.28, 1.02], axis: [0.05, -0.02, 1], slide: -0.55, left: [-0.5, 0.22, 1.14], elbowL: [-0.9, -0.4, -0.5], legs: [4, 8, -4, 10], wings: 'half' });
/** 左手往前一抓、往回一收：尖牙跟着合拢 */
const seize = stance({ torso: { bend: 2, turn: 14 }, hip: 4, look: [0, 0, 2], hand: [0.4, 0.22, 1.04], axis: [0.08, -0.04, 1], slide: -0.55, left: [-0.36, 0.6, 1.4], elbowL: [-0.9, 0, -0.6], legs: [6, 12, -6, 12], wings: 'full' });
const pull = stance({ torso: { bend: -2, turn: 22 }, hip: 6, look: [0, 2, 4], hand: [0.4, 0.2, 1.04], axis: [0.08, -0.04, 1], slide: -0.55, left: [-0.34, 0.3, 1.3], elbowL: [-1, -0.3, -0.6], legs: [8, 14, -8, 14], wings: 'half' });
/** 抬头对陨石的时间 */
const gaze = stance({ torso: { bend: -10, turn: 6 }, look: [6, 40, 2], hand: [0.4, 0.22, 1.04], axis: [0.08, -0.04, 1], slide: -0.55, left: [-0.42, 0.12, 1.06], elbowL: [-1, -0.4, -0.4], legs: [6, 12, -6, 14], wings: 'half' });
/** 身子一缩要化烟走 */
const slip = stance({ torso: { bend: 16, turn: 26 }, hip: 14, look: [4, -4], hand: [0.4, 0.2, 1.3], axis: [0.5, -0.3, 0.8], left: [-0.34, 0.3, 1.24], elbowL: [-0.9, -0.2, -0.7], legs: [28, 50, -12, 46], shift: [0, -0.16, 0.06], wings: 'raised' });
/** 两扇翅膀往后摊开、被剑钉在地上：整个人被拽得往后一坐。身子前后倒的时候大臂反着抬，翅梢才留在剑底下不动 */
const nailed: WingShape = { ...wingShapes.downed, lift: -14, sweep: 46, wrist: 16, fan: 1.7, curl: 0.8, wrap: 0, shiver: 0 };
const yanked = stance({ torso: { bend: -20, turn: 6 }, look: [0, 8], hand: [0.5, 0.36, 1.44], axis: [0.5, 0.36, 0.78], slide: 0.1, left: [-0.5, 0.42, 1.5], elbow: [0.8, -0.5, -0.4], elbowL: [-0.8, -0.5, -0.4], legs: [30, 40, 12, 52], tilt: [-8, 0], shift: [0, -0.06, -0.1], wings: nailed });
/** 往前挣：身子弓下去，脖子梗着 */
const tug = stance({ torso: { bend: 34, turn: -8, side: 3 }, look: [0, 2, 3], hand: [0.42, 0.42, 1.06], axis: [0.46, 0.2, 0.86], left: [-0.4, 0.44, 1.04], elbow: [0.9, -0.3, -0.4], elbowL: [-0.9, -0.3, -0.4], legs: [34, 40, -26, 30], tilt: [8, 0], shift: [0, 0.14, -0.08], wings: { ...nailed, shiver: 4 } });
const slack = stance({ torso: { bend: 16, turn: 2 }, look: [0, 4], hand: [0.44, 0.36, 1.12], axis: [0.4, 0.2, 0.9], left: [-0.42, 0.36, 1.1], elbowL: [-0.9, -0.3, -0.5], legs: [22, 34, -12, 34], tilt: [2, 0], shift: [0, 0.02, -0.08], wings: { ...nailed, shiver: 2 } });
/** 没得选：两只手把杖举过头顶顶着天，胸前空了 */
const offer = (bend: number, up: number, shiver: number): HerPose => stance({ torso: { bend }, look: [3, up], hand: [0.14, -0.08, 2.04], axis: [0.02, 0.2, 0.98], slide: 0.36, hold: -0.14, elbow: [1, -0.3, 0.2], elbowL: [-1, -0.5, 0.2], legs: [16, 34, -8, 30], shift: [0, 0, 0.02], wings: { ...nailed, shiver } });
const raised = offer(-10, 34, 2), straining = offer(-16, 40, 5);
const holdUp = (t: number): HerPose => { const k = 0.5 + 0.5 * Math.sin(t * 34); return offer(-13 - 3 * k, 38 + 2 * k, 5); };
/** 挨刀：腰折着往后飞，杖脱开一只手 */
const struck = stance({ torso: { bend: 30, turn: 18, side: 8 }, look: [0, -10, 8], hand: [0.56, 0.44, 1.5], axis: [0.7, 0.3, 0.64], slide: 0.4, left: [-0.52, 0.5, 1.36], elbow: [0.5, -0.4, -0.8], elbowL: [-0.5, -0.4, -0.8], legs: [58, 26, 40, 40], tilt: [-20, 0], wings: 'flare' });

export const herBars: readonly PerformanceBar[] = [{ start: starts.circle, dest: starts.circle + 0.1, pose: '站立' }];
export const herMoveKeys: readonly HerKey[] = [
  { t: cue.back, pose: plantWind }, { t: cue.back + 5 * f, pose: plant, ease: 'snap' }, { t: cue.fangs - 4 * f, pose: plant }, { t: cue.fangs + 2 * f, pose: seize, ease: 'out' }, { t: cue.sweep - 4 * f, pose: pull }, { t: cue.sweep + 1 * f, pose: pull }, { t: cue.eyes, pose: gaze, ease: 'out' },
  { t: cue.wide - 3 * f, pose: gaze }, { t: cue.slip + 3 * f, pose: slip, ease: 'out' }, { t: cue.pinned - 1 * f, pose: slip }, { t: cue.pinned + 3 * f, pose: yanked, ease: 'snap' }, { t: cue.tug[0] - 4 * f, pose: yanked }, { t: cue.tug[0] + 2 * f, pose: tug, ease: 'out' }, { t: cue.tug[1] - 6 * f, pose: slack }, { t: cue.tug[1] + 1 * f, pose: tug, ease: 'out' },
  { t: cue.raise - 2 * f, pose: slack }, { t: cue.beam + 3 * f, pose: raised }, ...slow.keys([{ t: slow.act(cue.beam + 8 * f), pose: holdUp }, { t: hit, pose: holdUp }, { t: hit + 3 * f, pose: struck, ease: 'snap' as const }, { t: hit + 9 * f, pose: struck }, { t: slow.act(cue.end) - f, pose: 'reel' as const }]),
];
/** 里头那扇（右）往后多转一截：不然整扇藏在她身子后头，钉它的剑看着像从她身上穿过去 */
const held = (lift: number, shiver = 0): WingPose => ({ L: { ...nailed, lift, shiver, sweep: 38 }, R: { ...nailed, lift, shiver, sweep: 84 } });
export const herWingKeys: readonly WingKey[] = [
  { t: cue.pinned - 5 * f, pose: 'body' }, { t: cue.pinned - f, pose: held(-9), ease: 'out' }, { t: cue.tug[0] - 4 * f, pose: held(-9) }, { t: cue.tug[0] + 2 * f, pose: held(-27, 4), ease: 'out' }, { t: cue.tug[1] - 6 * f, pose: held(-21) }, { t: cue.tug[1] + f, pose: held(-33, 4), ease: 'out' }, { t: cue.raise, pose: held(-21, 2) }, { t: cue.beam, pose: held(-6, 3), ease: 'out' }, { t: cue.hit, pose: held(2, 5) }, { t: cue.hit + 7 * f, pose: 'swept', ease: 'out' }, { t: cue.end - 5 * f, pose: 'swept' }, { t: cue.end, pose: 'body', ease: 'snap' },
];
export const herFaces: readonly HerFaceKey[] = [
  { t: starts.circle, face: 'smirk' }, { t: cue.sweep + 2 * f, face: 'calm' }, { t: cue.wide - 2 * f, face: 'glare' }, { t: cue.pinned, face: 'shock', sec: 0.04 }, { t: cue.tug[0] - 2 * f, face: 'strain', sec: 0.08 }, { t: cue.raise - 2 * f, face: 'shock', sec: 0.06 }, { t: cue.beam + 4 * f, face: 'strain' }, { t: cue.hit, face: 'hurt', sec: 0.03 },
];
