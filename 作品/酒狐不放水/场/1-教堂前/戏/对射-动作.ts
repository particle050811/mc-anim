// 对射里两个人的动作（纯数据、纯函数）：关键姿势和表情一条线排下来，上一下甩到哪，下一下就从哪起。时刻和走位在 对射-走位。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { herPoses, stance, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import { mixWing, wingShapes, type WingKey, type WingPose } from '../../../角色/亚波伦翅膀.ts';
import type { FaceKey } from '../../../角色/酒狐表情.ts';
import { foxPose, foxStand, type Arm, type FoxKey, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { meteorSpot, onGround, starts } from './交接.ts';
import { arrowLoose, cue, foxAt, herAt } from './对射-走位.ts';
import { add, key, runner } from './小工具.ts';
import type { Trail } from './类型.ts';
import { swing } from './小工具.ts';

/** 段首往后数第几帧 */
const f = (n: number) => starts.salvo + n / 60;

// ── 酒狐 ──
/** 左手按鞘、右手搭柄，照鞘的位置解出来的 */
const onHilt = { armR: [-26, 73, -2, 74] as Arm, armL: [69, 17, 1, 93] as Arm };
const poses = {
  /** 压低了滑进来，手搭在柄上：箭离弦的时候人还在往前冲 */
  coil: foxStand(11.8, [9.4, 2.4], [-11, 2.8], { pitch: -22, bend: 20, twist: 42, head: [26, -38, 0], ...onHilt, ears: 0.5 }),
  /** 拔刀的那一下正好磕开头一支 */
  parry: foxStand(12.6, [10, 2.4], [-11.6, 2.8], { pitch: -12, bend: 4, twist: -6, head: [10, 6, 0], armR: [-104, -6, 14, 2], armL: [58, 10, -14, 66], aimR: [0.2, 0.86, 0.47, 0.9, -0.24, 0.1], ears: 0.4 }),
  parryEnd: foxStand(13, [10, 2.4], [-11.6, 3], { pitch: -6, bend: -6, twist: -34, head: [8, 30, 0], armR: [-128, -24, 44, 10], armL: [40, 0, -34, 40], aimR: [0.62, 0.1, 0.78, 0.5, 0.8, -0.2], ears: 0.4 }),
  /** 刀斜横在身前，左手托着刀背，脚往后犁 */
  brace: foxStand(12.6, [9.6, 3], [-11.2, 3.2], { pitch: -18, bend: 12, twist: -16, head: [16, 14, 0], armR: [-86, -4, 22, 66], armL: [-104, -22, -14, 50], aimR: [-0.5, 0.34, 0.8, 0.3, 0.9, -0.2], ears: 0.7 }),
  /** 又挨一支：整个人被往后顶，胳膊压回胸前 */
  jolted: foxStand(11.8, [11.8, 3.2], [-8.6, 3.4], { pitch: -4, bend: 6, twist: -24, head: [12, 20, 0], armR: [-70, -2, 26, 96], armL: [-84, -24, -14, 82], aimR: [-0.42, 0.2, 0.88, 0.3, 0.9, -0.1], ears: 0.9 }),
  /** 顶不住了，顺着被顶开的劲拧身往西 */
  peel: foxStand(12, [-9, 3], [9.4, 3], { pitch: -22, bend: 14, twist: 24, head: [22, -30, 0], armR: [-30, 20, 44, 50], armL: [28, 0, -50, 20], aimR: [0.7, 0.1, 0.7, 0.5, 0.8, -0.3], ears: 0.6 }),
  /** 踩住，刀拉到右后，腰拧满 */
  wind: foxStand(12.2, [-10.4, 3], [9.8, 2.6], { pitch: -18, bend: 14, twist: -54, head: [18, 48, 0], armR: [22, -16, 72, 18], armL: [-70, -30, -14, 42], aimR: [0.56, -0.8, 0.2, -0.7, -0.6, 0], ears: 0.4 }),
  /** 横一刀：从右往左抡平 */
  across: foxStand(12.4, [-9.6, 3], [10.4, 2.6], { pitch: -16, bend: 8, twist: 8, head: [14, -6, 0], armR: [-88, 4, 8, 4], armL: [-20, 0, -52, 24], aimR: [0.1, 0.99, 0.08, 0.95, -0.1, 0] }),
  acrossEnd: foxStand(13, [-8.4, 3], [10.8, 2.8], { pitch: -12, bend: 2, twist: 58, head: [10, -48, 0], armR: [-98, 60, -20, 22], armL: [34, 0, -60, 16], aimR: [-0.9, 0.02, 0.44, 0.2, 0.95, 0.1] }),
  /** 刀不停，从左边接着往上抡到头顶后面，右脚跨上去 */
  over: foxStand(15.4, [7, 2.4], [-5.6, 2.8], { pitch: -2, bend: -16, twist: 20, head: [6, -14, 0], armR: [-172, 14, -4, 50], armL: [-120, 0, -34, 40], aimR: [-0.24, -0.72, 0.64, -0.3, 0.6, 0.72], ears: 0.3 }),
  /** 竖一刀：从头顶劈到脚前 */
  down: foxStand(12.6, [9.8, 2.4], [-10.6, 2.8], { pitch: -18, bend: 14, twist: 0, head: [16, 0, 0], armR: [-98, 2, -2, 6], armL: [-60, 0, -34, 20], aimR: [0, 0.98, 0.18, 0, 0.18, -0.98] }),
  downEnd: foxStand(11.6, [10.6, 2.4], [-12, 2.8], { pitch: -26, bend: 30, twist: -10, head: [30, 8, 0], armR: [-44, 0, 2, 6], armL: [26, 0, -52, 16], aimR: [0.14, 0.86, -0.48, 0, -0.48, -0.86] }),
  /** 闪到她跟前就是这个样子：刀已经拧在身后，前脚踩着 */
  wound: foxStand(11.6, [-10.6, 3.2], [10.4, 2.6], { pitch: -20, bend: 14, twist: -58, head: [18, 52, 0], armR: [26, -20, 76, 20], armL: [-66, -30, -16, 46], aimR: [0.5, -0.86, 0.12, -0.8, -0.5, 0], ears: 0.3 }),
} as const satisfies Record<string, FoxPose>;
const run = runner(foxAt, f(30), f(140)), chase = runner(foxAt, f(160), f(196)), sprintHands = { armR: [50, 0, 32, 12] as Arm, armL: [46, 0, -32, 14] as Arm, aimR: [0.34, -0.93, 0.08, 0, 0.08, -1] as FoxPose['aimR'], aimL: [-0.2, 0.75, -0.55, 0, -0.55, -0.8] as FoxPose['aimL'] };
const sprint = runner(foxAt, f(30), f(140), sprintHands);
/** 腿照跑，上身另摆几样 */
const upper = (legs: (t: number) => FoxPose, more: (t: number) => Partial<FoxPose>) => (t: number): FoxPose => ({ ...legs(t), ...more(t) });
/** 左手从腰边一路抬到肩后，剑跟着一把一把亮 */
const summon = upper(run, (t) => { const k = smoothstep01(clamp01((t - cue.lit + 0.05) / (cue.volley[0] - cue.lit - 0.06))); return { armL: [-20 - 128 * k, 0, -34 - 34 * k, 78 - 34 * k], head: [20, 26 * k, 0] }; });
/** 手一挥，剑出去；胳膊一直指着她，身子转过来以后就指在正前方 */
const point = upper(run, (t) => { const k = smoothstep01(clamp01((t - cue.volley[0]) / 0.22)); return { twist: 26 - 14 * k, armL: [-88, 0, -92 + 74 * k, 3], head: [18, 52 - 44 * k, 0] }; });

export const foxPoseKeys: readonly FoxKey[] = [
  key(f(8.5), poses.coil, 'out'), key(f(14.5), poses.coil, 'linear'), key(cue.parry + 0.01, poses.parry, 'snap'), key(f(22), poses.parryEnd, 'out'),
  key(cue.hits[1] - 0.012, poses.brace), key(cue.hits[1] + 0.05, poses.jolted, 'out'), key(cue.hits[2] - 0.012, poses.brace), key(cue.hits[2] + 0.05, poses.jolted, 'out'), key(f(38.5), poses.peel),
  key(f(46), run), key(cue.lit - 0.02, summon), key(cue.volley[0] - 0.05, summon), key(cue.volley[0] + 0.05, point, 'snap'), key(f(92), point), key(f(103), sprint), key(f(126), sprint),
  key(f(138), poses.wind), key(cue.slash[0] - 0.085, poses.wind), key(cue.slash[0], poses.across, 'linear'), key(cue.slash[0] + 0.055, poses.acrossEnd, 'out'),
  key(cue.slash[1] - 0.07, poses.over), key(cue.slash[1], poses.down, 'linear'), key(cue.slash[1] + 0.055, poses.downEnd, 'out'), key(f(172), chase), key(f(182), chase), key(f(191), poses.wound), key(starts.circle - 0.01, poses.wound),
];
export const foxFaces: readonly FaceKey[] = [
  { t: f(2), face: 'focus' }, { t: cue.parry - 0.05, face: 'fierce', sec: 0.05 }, { t: cue.hits[1], face: 'strain', sec: 0.05 }, { t: f(42), face: 'focus' }, { t: cue.lit + 0.1, face: 'smug' },
  { t: cue.volley[0] - 0.03, face: 'shout', sec: 0.05 }, { t: f(94), face: 'fierce' }, { t: cue.slash[0] - 0.06, face: 'shout', sec: 0.05 }, { t: f(170), face: 'focus' }, { t: cue.arrive, face: 'fierce', sec: 0.02 },
];
export const trails: readonly Trail[] = [
  { hand: 'R', from: cue.parry - 0.05, to: cue.parry + 0.08, color: swing(0).color }, { hand: 'R', from: cue.slash[0] - 0.07, to: cue.slash[0] + 0.09, color: swing(0).color }, { hand: 'R', from: cue.slash[1] - 0.07, to: cue.slash[1] + 0.09, color: swing(0).color },
];

// ── 亚波伦 ──
/** 弓朝哪：先压着酒狐射，慢半拍，所以箭老差半步；中间朝天射一支；再放下来打剑 */
const bowTarget = (t: number): V3 => {
  const p = herAt(t), low = add(foxAt(t - 0.05), 0, 0, 0.95), way = onGround(meteorSpot), sky: V3 = [p[0] + (way[0] - p[0]) * 0.32, p[1] + (way[1] - p[1]) * 0.32, p[2] + 16];
  const up = smoothstep01(clamp01((t - cue.signal + 0.24) / 0.2)) * (1 - smoothstep01(clamp01((t - cue.signal - 0.1) / 0.24)));
  // 从平着转到朝天走圆弧：两头的方向先归一再混
  const unit = (q: V3): V3 => { const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2] - 1.35], n = Math.hypot(...d); return [d[0] / n, d[1] / n, d[2] / n]; }, d = lerpV(unit(low), unit(sky), up);
  return [p[0] + d[0] * 12, p[1] + d[1] * 12, p[2] + 1.35 + d[2] * 12];
};
/** 拉弓：松弦那一下弦回去，再慢慢拉满等下一支 */
const bow = (t: number): HerPose => {
  const last = arrowLoose.findLast((r) => r <= t), next = arrowLoose.find((r) => r > t), u = last === undefined ? 1 : t - last, draw = u < 0.022 ? 1 - u / 0.022 : next === undefined ? 0 : last === undefined ? 1 : smoothstep01(clamp01((u - 0.022) / Math.min(0.2, next - last - 0.024)));
  return { ...herPoses.bowDraw, string: { pos: [draw, 0] }, bow: { pos: [...bowTarget(t), 1] } };
};
const wand = {
  /** 右边身子往后拧，翅膀扬起来 */
  swatWind: stance({ torso: { bend: -2, turn: 34, side: -5 }, hip: 14, look: [-4, 0], hand: [0.48, -0.06, 1.42], axis: [0.42, -0.5, 0.76], slide: 0.3, left: [-0.3, 0.3, 1.16], elbowL: [-0.8, -0.2, -0.8], legs: [-6, 26, 16, 30] }),
  /** 一拧身把剑拍飞，杖尖顺势指过来，开始攒火 */
  swat: stance({ torso: { bend: 8, turn: -34, side: 5 }, hip: -14, look: [2, -2], hand: [0.22, 0.5, 1.26], axis: [-0.06, 0.98, 0.16], slide: 0.5, elbow: [0.9, 0, -0.6], left: [-0.46, -0.08, 1.2], elbowL: [-0.8, -0.7, 0], legs: [18, 30, -12, 34], tilt: [4, 0] }),
  gather: stance({ torso: { bend: 2, turn: -16, side: 2 }, hip: -6, look: [0, -2], hand: [0.34, 0.26, 1.3], axis: [0.06, 0.9, 0.42], slide: 0.4, elbow: [0.9, -0.3, -0.6], left: [-0.42, 0.22, 1.24], elbowL: [-0.9, -0.2, -0.6], legs: [10, 30, -8, 34] }),
  /** 左翅膀挨了一剑，人被带得一歪 */
  yanked: stance({ torso: { bend: -14, turn: -40, side: 14 }, hip: -16, look: [-26, -4, 8], hand: [0.36, 0.42, 1.46], axis: [0.3, 0.82, 0.5], slide: 0.4, left: [-0.6, -0.1, 1.4], elbowL: [-0.4, -0.8, -0.4], legs: [26, 34, 4, 46], tilt: [-10, 8] }),
  /** 顾不上，先把火球推出去 */
  hurl: stance({ torso: { bend: 14, turn: -30, side: 2 }, hip: -10, look: [0, -4], hand: [0.12, 0.66, 1.26], axis: [-0.04, 0.99, 0.06], slide: 0.52, elbow: [0.9, 0, -0.5], left: [-0.5, -0.12, 1.12], elbowL: [-0.6, -0.8, 0], legs: [26, 30, -20, 26], tilt: [7, 0], shift: [0, 0.2, 0] }),
  /** 反手去够翅膀上那把剑，差一截 */
  reach: stance({ torso: { bend: -4, turn: -44, side: 10 }, hip: -12, look: [-58, 6, 6], hand: [0.44, 0.14, 1.1], axis: [0.4, 0.5, 0.76], left: [-0.5, -0.36, 1.52], elbowL: [-0.8, 0.3, 0.5], legs: [10, 30, -4, 40], tilt: [-4, 5] }),
  reach2: stance({ torso: { bend: -8, turn: -54, side: 15 }, hip: -16, look: [-66, 10, 8], hand: [0.42, 0.18, 1.12], axis: [0.42, 0.5, 0.74], left: [-0.48, -0.46, 1.6], elbowL: [-0.9, 0.3, 0.4], legs: [14, 34, -6, 44], tilt: [-6, 8] }),
  /** 两手横杖架住 */
  hold: stance({ torso: { bend: 10, turn: -4 }, look: [0, -6], hand: [0.32, 0.46, 1.4], axis: [1, 0.04, 0.16], slide: -0.2, hold: -0.58, elbow: [0.8, -0.3, -0.8], elbowL: [-0.8, -0.3, -0.8], legs: [26, 34, -14, 30], tilt: [6, 0] }),
  /** 被十字推着往后滑，杖压到胸前 */
  shoved: stance({ torso: { bend: 26, turn: -8 }, look: [0, -10], hand: [0.31, 0.34, 1.3], axis: [1, 0.04, 0.2], slide: -0.2, hold: -0.58, elbow: [0.9, -0.5, -0.5], elbowL: [-0.9, -0.5, -0.5], legs: [36, 20, 18, 34], tilt: [-14, 0], shift: [0, -0.1, -0.06] }),
  /** 杖还横着，尾巴那头往地上一顿：火陷阱埋下了 */
  plant: stance({ torso: { bend: 16, turn: 10, side: -4 }, look: [0, -8], hand: [0.36, 0.36, 1.12], axis: [0.66, 0.1, 0.74], slide: -0.4, hold: -0.4, elbow: [0.9, -0.4, -0.6], elbowL: [-0.6, 0.3, -0.9], legs: [24, 34, -6, 36], tilt: [-4, 0] }),
} as const satisfies Record<string, HerPose>;
export const herMoveKeys: readonly HerKey[] = [
  { t: f(1), pose: 'free' }, { t: cue.bow, pose: bow }, { t: cue.swap - 0.03, pose: bow }, { t: cue.swap + 0.05, pose: wand.swatWind }, { t: cue.swat, pose: wand.swat, ease: 'snap' }, { t: cue.swat + 0.13, pose: wand.gather }, { t: cue.pierced - 0.01, pose: wand.gather },
  { t: cue.pierced + 0.06, pose: wand.yanked, ease: 'out' }, { t: cue.fire - 0.05, pose: wand.gather }, { t: cue.fire + 0.03, pose: wand.hurl, ease: 'snap' }, { t: f(147), pose: wand.hurl }, { t: f(157), pose: wand.reach }, { t: f(165), pose: wand.reach2 }, { t: cue.split + 0.04, pose: wand.reach }, { t: cue.block - 0.07, pose: wand.hold }, { t: cue.block, pose: wand.hold }, { t: cue.block + 0.06, pose: wand.shoved, ease: 'out' }, { t: cue.trap - 0.05, pose: wand.shoved }, { t: cue.trap + 0.03, pose: wand.plant, ease: 'snap' }, { t: starts.circle - 0.01, pose: wand.plant },
];
const { rest, half, full, raised, pushed, wrap, swept, droop } = wingShapes;
/** 挨了剑的那扇耷拉着，另一扇照旧 */
const lame = (R: WingPose): WingPose => ({ R: 'R' in R ? R.R : R, L: mixWing(droop, half, 0.45) });
const cupped: WingPose = { R: mixWing(half, wrap, 0.75), L: mixWing(droop, wrap, 0.6) };
export const herWingKeys: readonly WingKey[] = [
  { t: f(4), pose: half }, { t: f(20), pose: half }, { t: cue.flap - 0.16, pose: raised }, { t: cue.flap, pose: 'downed' }, { t: cue.flap + 0.3, pose: swept }, { t: f(66), pose: swept }, { t: f(80), pose: full }, { t: f(96), pose: half },
  { t: cue.swat - 0.09, pose: { R: raised, L: half } }, { t: cue.swat, pose: { R: mixWing(raised, pushed, 1.25), L: half }, ease: 'snap' }, { t: cue.swat + 0.1, pose: { R: pushed, L: half } }, { t: cue.pierced - 0.02, pose: full },
  { t: cue.pierced + 0.05, pose: { R: full, L: mixWing(swept, droop, 0.5) }, ease: 'snap' }, { t: cue.fire, pose: lame(raised) }, { t: cue.fire + 0.12, pose: lame(pushed) }, { t: f(158), pose: lame(half) }, { t: f(176), pose: lame(rest) },
  { t: cue.block - 0.03, pose: cupped, ease: 'out' }, { t: cue.block + 0.12, pose: cupped }, { t: cue.trap, pose: lame(half) }, { t: starts.circle - 0.01, pose: lame(half) },
];
export const herFaceKeys: readonly HerFaceKey[] = [
  { t: f(3), face: 'glare' }, { t: cue.signal - 0.12, face: 'smirk' }, { t: cue.signal + 0.42, face: 'glare' }, { t: cue.pierced, face: 'hurt', sec: 0.04 }, { t: cue.fire - 0.06, face: 'strain' }, { t: f(154), face: 'side' }, { t: cue.split + 0.06, face: 'glare', sec: 0.06 },
  { t: cue.block, face: 'strain', sec: 0.03 }, { t: cue.trap + 0.02, face: 'smirk' },
];
