// 对射里两个人的动作（纯数据、纯函数）：关键姿势和表情一条线排下来，上一下甩到哪，下一下就从哪起。时刻和走位在 对射-走位。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerpV, smoothstep01 } from '@engine/core/数学.ts';
import type { HerFaceKey } from '../../../角色/亚波伦表情.ts';
import { herPoses, stance, type HerKey, type HerPose } from '../../../角色/亚波伦招式.ts';
import { mixWing, wingShapes, type WingKey, type WingPose } from '../../../角色/亚波伦翅膀.ts';
import { foxFaces as faces, type FaceKey, type FoxFace } from '../../../角色/酒狐表情.ts';
import { foxStand, type Arm, type FoxKey, type FoxPose, type Leg } from '../../../角色/酒狐姿势.ts';
import { meteorSpot, onGround, starts } from './交接.ts';
import { arrowLoose, cue, foxAt, herAt } from './对射-走位.ts';
import { landed, rush } from './开头-动作.ts';
import { add, key, runner, swing } from './小工具.ts';
import type { Trail } from './类型.ts';

/** 段首往后数第几帧 */
const f = (n: number) => starts.salvo + n / 60;

// ── 酒狐 ──
/** 左手按鞘、右手搭柄，照鞘的位置解出来的 */
const onHilt = { armR: [-26, 73, -2, 74] as Arm, armL: [69, 17, 1, 93] as Arm };
/** 踩着地的姿势，脚踝写成跑步那种自己定的：这一段一会儿跑一会儿站，脚踝的算法半路切换，膝盖会一帧跳几十度（来由同 开头-动作.ts 的 rooted） */
const planted = (...args: Parameters<typeof foxStand>): FoxPose => { const p = foxStand(...args), leg = ([thigh, knee, out]: Leg): Leg => [thigh, knee, out, Math.max(-35, Math.min(45, thigh - knee + p.pitch)), 1]; return { ...p, legR: leg(p.legR), legL: leg(p.legL) }; };
const poses = {
  /** 压低了滑进来，手搭在柄上：箭离弦的时候人还在往前冲 */
  coil: planted(11.8, [9.4, 2.4], [-11, 2.8], { pitch: -22, bend: 20, twist: 42, head: [26, -38, 0], ...onHilt, ears: 0.5 }),
  /** 拔刀的那一下正好磕开头一支 */
  parry: planted(12.6, [10, 2.4], [-11.6, 2.8], { pitch: -12, bend: 4, twist: -6, head: [10, 6, 0], armR: [-104, -6, 14, 2], armL: [58, 10, -14, 66], aimR: [0.2, 0.86, 0.47, 0.9, -0.24, 0.1], ears: 0.4 }),
  parryEnd: planted(13, [10, 2.4], [-11.6, 3], { pitch: -6, bend: -6, twist: -34, head: [8, 30, 0], armR: [-122, -20, 40, 16], armL: [6, 0, -36, 54], aimR: [0.62, 0.1, 0.78, 0.5, 0.8, -0.2], ears: 0.4 }),
  /** 挨第二支：刀刚横过来，左手还没够到刀背 */
  meet: planted(12.8, [10.4, 2.8], [-10.6, 3.2], { pitch: -14, bend: 8, twist: -20, head: [14, 18, 0], armR: [-92, -8, 26, 54], armL: [-46, -12, -26, 62], aimR: [-0.2, 0.3, 0.86, 0.36, 0.88, -0.2], ears: 0.7 }),
  /** 刀斜横在身前，左手托着刀背，脚往后犁 */
  brace: planted(12.6, [9.6, 3], [-11.2, 3.2], { pitch: -18, bend: 12, twist: -16, head: [16, 14, 0], armR: [-86, -4, 22, 66], armL: [-104, -22, -14, 50], aimR: [-0.5, 0.34, 0.8, 0.3, 0.9, -0.2], ears: 0.7 }),
  /** 又挨一支：整个人被往后顶，胳膊压回胸前 */
  jolted: planted(11.8, [11.8, 3.2], [-8.6, 3.4], { pitch: -4, bend: 6, twist: -24, head: [12, 20, 0], armR: [-70, -2, 26, 96], armL: [-84, -24, -14, 82], aimR: [-0.42, 0.2, 0.88, 0.3, 0.9, -0.1], ears: 0.9 }),
  /** 顶不住了，顺着被顶开的劲拧身往西 */
  peel: planted(12, [-9, 3], [9.4, 3], { pitch: -22, bend: 14, twist: 24, head: [22, -30, 0], armR: [-30, 20, 44, 50], armL: [28, 0, -50, 20], aimR: [0.7, 0.1, 0.7, 0.5, 0.8, -0.3], ears: 0.6 }),
  /** 左脚钉住，人背过身去（转多少在 spin），刀藏在身后，扭头越过左肩盯着她 */
  wind: planted(13.4, [-5.6, 3], [2.4, 2.2], { pitch: -10, bend: 10, twist: -32, head: [22, 38, -4], armR: [8, -16, 62, 30], armL: [-58, -34, -8, 74], aimR: [0.56, -0.8, 0.2, -0.7, -0.6, 0], ears: 0.4 }),
  /** 横一刀：右脚跟着甩到前头踩实，刀从右往左抡平 */
  across: planted(12.4, [9.2, 3], [-10.2, 2.6], { pitch: -16, bend: 8, twist: 2, head: [14, -2, 0], armR: [-88, 4, 8, 4], armL: [-14, 0, -54, 30], aimR: [0.1, 0.99, 0.08, 0.95, -0.1, 0] }),
  acrossEnd: planted(13, [9.6, 3], [-9.6, 2.8], { pitch: -12, bend: 2, twist: 46, head: [10, -38, 0], armR: [-104, 52, -16, 24], armL: [-14, 0, -60, 36], aimR: [-0.9, 0.02, 0.44, 0.2, 0.95, 0.1] }),
  /** 刀不停，从左边接着往上抡到头顶后面，人跟着提起来 */
  over: planted(15.6, [5.4, 2.4], [-6, 2.8], { pitch: -2, bend: -14, twist: 20, head: [6, -14, 0], armR: [-166, 18, -4, 46], armL: [-76, 0, -44, 48], aimR: [-0.24, -0.72, 0.64, -0.3, 0.6, 0.72], ears: 0.3 }),
  /** 竖一刀：从头顶劈到脚前 */
  down: planted(12.6, [9.8, 2.4], [-10.6, 2.8], { pitch: -18, bend: 14, twist: 0, head: [16, 0, 0], armR: [-98, 2, -2, 6], armL: [-60, 0, -34, 20], aimR: [0, 0.98, 0.18, 0, 0.18, -0.98] }),
  downEnd: planted(11.6, [10.6, 2.4], [-12, 2.8], { pitch: -26, bend: 30, twist: -10, head: [30, 8, 0], armR: [-44, 0, 2, 6], armL: [26, 0, -52, 16], aimR: [0.14, 0.86, -0.48, 0, -0.48, -0.86] }),
  /** 闪到她跟前就是这个样子：刀已经拧在身后，前脚踩着 */
  wound: planted(11.6, [-10.6, 3.2], [10.4, 2.6], { pitch: -20, bend: 14, twist: -58, head: [18, 52, 0], armR: [26, -20, 76, 20], armL: [-66, -30, -16, 46], aimR: [0.5, -0.86, 0.12, -0.8, -0.5, 0], ears: 0.3 }),
} as const satisfies Record<string, FoxPose>;
const run = runner(foxAt, f(30), f(140)), chase = runner(foxAt, f(160), f(196)), sprintHands = { armR: [50, 0, 32, 12] as Arm, armL: [46, 0, -32, 14] as Arm, aimR: [0.34, -0.93, 0.08, 0, 0.08, -1] as FoxPose['aimR'], aimL: [-0.2, 0.75, -0.55, 0, -0.55, -0.8] as FoxPose['aimL'] };
const sprint = runner(foxAt, f(30), f(140), sprintHands);
/** 腿照跑，上身另摆几样 */
const upper = (legs: (t: number) => FoxPose, more: (t: number) => Partial<FoxPose>) => (t: number): FoxPose => ({ ...legs(t), ...more(t) });
/** 左手从腰边一路抬到肩后，剑跟着一把一把亮 */
const summon = upper(run, (t) => { const k = smoothstep01(clamp01((t - cue.lit + 0.05) / (cue.volley[0] - cue.lit - 0.06))); return { armL: [-20 - 128 * k, 0, -34 - 34 * k, 78 - 34 * k], head: [16 + 14 * k, -30 * k, 0] }; });
/** 手一挥，剑出去；胳膊一直指着她，身子转过来以后就指在正前方。头先不跟着转，只拿眼睛斜着她：这时候他正对着镜头，脸看得见 */
const point = upper(run, (t) => { const k = smoothstep01(clamp01((t - cue.volley[0]) / 0.22)); return { twist: 26.5 - 14 * k, armL: [-88, 0, -92 + 74 * k, 3], head: [30, -30 + 38 * k, 0] }; });
/** 从火里穿过去：左胳膊挡在头边上，脸别到右边。镜头在他背后，这样才看得见脸 */
const through = upper(chase, () => ({ bend: 24, twist: -34, head: [18, -66, 6], armL: [-116, 0, 8, 100], armR: [-6, 0, 44, 22], aimR: [0.8, 0.1, -0.58, 0, 0.98, 0.2] }));

export const foxPoseKeys: readonly FoxKey[] = [
  key(starts.salvo, rush), key(f(7), poses.coil, 'out'), key(f(14.5), poses.coil, 'linear'), key(cue.parry + 0.01, poses.parry, 'snap'), key(f(22), poses.parryEnd, 'out'),
  key(cue.hits[1], poses.meet), key(cue.hits[2] - 0.012, poses.brace), key(cue.hits[2] + 0.05, poses.jolted, 'out'), key(f(41), poses.peel),
  key(f(49), run), key(cue.lit - 0.02, summon), key(cue.volley[0] - 0.05, summon), key(cue.volley[0] + 0.05, point, 'snap'), key(f(92), point), key(f(103), sprint), key(f(125), sprint),
  key(f(134.5), poses.wind), key(cue.slash[0] - 0.14, poses.wind), key(cue.slash[0], poses.across, 'linear'), key(cue.slash[0] + 0.075, poses.acrossEnd, 'out'),
  key(cue.slash[1] - 0.1, poses.over), key(cue.slash[1], poses.down, 'linear'), key(cue.slash[1] + 0.055, poses.downEnd, 'out'), key(f(171), through), key(f(178), through), key(f(184), chase), key(f(191), poses.wound), key(starts.circle - 0.01, poses.wound),
];
/** 越过肩膀瞪着她：眼珠往左边斜 */
const glaring: FoxFace = { ...faces.fierce, lidR: 0.06, lidL: 0.06, squint: 0.2, look: [0.6, 0.05], shade: 0.2 };
/** 横一刀以前先背过身去，再一口气拧回来：几帧转到几度（负 = 往右）、那一帧每帧转几度 */
const turns: readonly (readonly [frame: number, deg: number, rate: number])[] = [[125, 0, 0], [133, -142, -8], [137, -156, 0], [148.3, -16, 12], [154, 8, 0], [161, 0, 0]];
export const spin = (t: number): number => {
  const at = (t - starts.salvo) * 60, i = turns.findLastIndex((x) => x[0] <= at), a = turns[i], z = turns[i + 1];
  if (!a || !z) return 0;
  const h = z[0] - a[0], x = (at - a[0]) / h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * a[1] + (x3 - 2 * x2 + x) * h * a[2] + (3 * x2 - 2 * x3) * z[1] + (x3 - x2) * h * z[2];
};
export const foxFaces: readonly FaceKey[] = [
  { t: f(2), face: 'focus' }, { t: cue.parry - 0.05, face: 'fierce', sec: 0.05 }, { t: cue.hits[1], face: 'strain', sec: 0.05 }, { t: f(42), face: 'focus' }, { t: cue.lit + 0.1, face: 'smug' },
  { t: cue.volley[0] - 0.03, face: { ...faces.shout, look: [0.9, 0.1] }, sec: 0.05 }, { t: f(94), face: 'fierce' }, { t: cue.pierced, face: 'smug', sec: 0.08 }, { t: f(131), face: glaring, sec: 0.08 }, { t: cue.slash[0] - 0.06, face: 'shout', sec: 0.05 }, { t: f(169), face: 'strain', sec: 0.06 }, { t: f(182), face: 'fierce' }, { t: cue.arrive, face: 'fierce', sec: 0.02 },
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
  swatWind: stance({ torso: { bend: -2, turn: 24, side: -5 }, hip: 10, look: [-2, 0], hand: [0.48, -0.06, 1.42], axis: [0.42, -0.5, 0.76], slide: 0.3, left: [-0.3, 0.3, 1.16], elbowL: [-0.8, -0.2, -0.8], legs: [-6, 26, 16, 30] }),
  /** 一拧身把剑拍飞，杖尖顺势指过来，开始攒火 */
  swat: stance({ torso: { bend: 8, turn: -26, side: 5 }, hip: -12, look: [2, -2], hand: [0.22, 0.5, 1.26], axis: [-0.06, 0.98, 0.16], slide: 0.5, elbow: [0.9, 0, -0.6], left: [-0.46, -0.08, 1.2], elbowL: [-0.8, -0.7, 0], legs: [18, 30, -12, 34], tilt: [4, 0] }),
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
  { t: starts.salvo, pose: landed }, { t: cue.bow, pose: bow }, { t: cue.swap - 0.03, pose: bow }, { t: cue.swap + 0.05, pose: wand.swatWind }, { t: cue.swat, pose: wand.swat, ease: 'snap' }, { t: cue.swat + 0.13, pose: wand.gather }, { t: cue.pierced - 0.01, pose: wand.gather },
  { t: cue.pierced + 0.06, pose: wand.yanked, ease: 'out' }, { t: cue.fire - 0.05, pose: wand.gather }, { t: cue.fire + 0.03, pose: wand.hurl, ease: 'snap' }, { t: f(147), pose: wand.hurl }, { t: f(157), pose: wand.reach }, { t: f(165), pose: wand.reach2 }, { t: cue.split + 0.04, pose: wand.reach }, { t: cue.block - 0.07, pose: wand.hold }, { t: cue.block, pose: wand.hold }, { t: cue.block + 0.06, pose: wand.shoved, ease: 'out' }, { t: cue.trap - 0.05, pose: wand.shoved }, { t: cue.trap + 0.03, pose: wand.plant, ease: 'snap' }, { t: starts.circle - 0.01, pose: wand.plant },
];
const { rest, half, full, raised, pushed, wrap, swept, droop } = wingShapes;
/** 挨了剑的那扇耷拉着，另一扇照旧 */
const lame = (R: WingPose): WingPose => ({ R: 'R' in R ? R.R : R, L: mixWing(droop, half, 0.45) });
const cupped: WingPose = { R: mixWing(half, wrap, 0.75), L: mixWing(droop, wrap, 0.6) };
export const herWingKeys: readonly WingKey[] = [
  { t: starts.salvo, pose: 'body' }, { t: f(8), pose: half }, { t: f(20), pose: half }, { t: cue.flap - 0.16, pose: raised }, { t: cue.flap, pose: 'downed' }, { t: cue.flap + 0.3, pose: swept }, { t: f(66), pose: swept }, { t: f(80), pose: full }, { t: f(96), pose: half },
  { t: cue.swat - 0.09, pose: { R: raised, L: half } }, { t: cue.swat, pose: { R: mixWing(raised, pushed, 1.25), L: half }, ease: 'snap' }, { t: cue.swat + 0.1, pose: { R: pushed, L: half } }, { t: cue.pierced - 0.02, pose: full },
  { t: cue.pierced + 0.05, pose: { R: full, L: mixWing(swept, droop, 0.5) }, ease: 'snap' }, { t: cue.fire, pose: lame(raised) }, { t: cue.fire + 0.12, pose: lame(pushed) }, { t: f(158), pose: lame(half) }, { t: f(176), pose: lame(rest) },
  { t: cue.block - 0.03, pose: cupped, ease: 'out' }, { t: cue.block + 0.12, pose: cupped }, { t: cue.trap, pose: lame(half) }, { t: starts.circle - 0.01, pose: lame(half) },
];
export const herFaceKeys: readonly HerFaceKey[] = [
  { t: f(3), face: 'glare' }, { t: cue.signal - 0.12, face: 'smirk' }, { t: cue.signal + 0.42, face: 'glare' }, { t: cue.pierced, face: 'hurt', sec: 0.04 }, { t: cue.fire - 0.06, face: 'strain' }, { t: f(154), face: 'side' }, { t: cue.split + 0.06, face: 'glare', sec: 0.06 },
  { t: cue.block, face: 'strain', sec: 0.03 }, { t: cue.trap + 0.02, face: 'smirk' },
];
