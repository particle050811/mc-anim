// 亚波伦近身的招式（纯数据、纯函数）：架刀、抡杖、戳、推、拄地召柱子……共用的演出系统只有悬停、施法、躲这些，近身的都在这里摆，盖在它给的姿势上面。
// 摆法写的是「右手在哪、杖尖朝哪、左手在哪」（身体坐标，格：x 往她右手边、y 往前、z 往上，肩高 1.36、帽檐高 1.8、半径 0.35），骨骼的转角由 亚波伦骨架.ts 反解。
// 背后那几根是翅膀（用户 12-24：「那个是翅膀，不是蜘蛛脚」），一招里写 wings 选一副样子，怎么动在 亚波伦翅膀.ts。limbs 那几样（刺、当盾）是早先当腿用的摆法，等用到它们的两段打戏重排完就删，新的戏不要用。
import { clamp01, easeOutQuad, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { mulMat3 } from '@engine/anim/BVH.ts';
import { vScale, vSub } from '@库/特效/拔刀剑剑技/共用.ts';
import { alongFace, boneMatrix, boneRot, carryAt, dirIntoTorso, driftWand, fromScene, hangLoose, keepHold, limbBones, limbPose, mixLimbs, mixRot, onFace, pixel, pointArms, pointLimbs, poleFor, reachTo, restOf, stirLimbs, torsoOf, wristTo, type Bones, type LimbGoal, type Place, type Side, type Torso } from './亚波伦骨架.ts';
import { aimBow, archer, arrowAlong, holding } from './亚波伦拉弓.ts';
import { restWing, wingJoints, wingKeysAt, wingNumbers, wingShapes, type WingKey, type WingName, type WingNumbers, type WingPose } from './亚波伦翅膀.ts';

export type HerPose = Bones;
export type Stance = {
  /** 上身往前弯、往右拧、往左歪（度） */
  torso?: Torso;
  /** 下身跟着往右拧多少 */
  hip?: number;
  /** 脸朝哪：往右、往上、往左歪（度，身体坐标，不管上身怎么拧）；默认正对着前面 */
  look?: readonly [number, number, number?];
  /** 右手心、杖尖的方向、握点往杖尾挪多少（0 = 握正中，0.6 = 握在靠杖尾那头）、右肘往哪边拐 */
  hand: V3;
  axis: V3;
  slide?: number;
  elbow?: V3;
  /** 左手心；或者左手也攥着杖，离右手几格（正 = 往杖尖那边） */
  left?: V3;
  hold?: number;
  elbowL?: V3;
  /** 手是个方块，正面朝哪：右手、左手。拿棱、拿角对着什么的时候才用，不写就随小臂 */
  fronts?: readonly [V3, V3];
  /** 大腿往前抬、膝弯：右腿两个、左腿两个 */
  legs?: readonly [number, number, number, number];
  /** 整个身子再往前倒、往左倒（度）、挪几格，加在演出系统给的倾斜上 */
  tilt?: readonly [number, number];
  shift?: V3;
  /** 翅膀张成什么样，不写就是模型原样 */
  wings?: WingName | WingPose;
  /** 旧：把翅骨当腿摆，写右边的数，左边镜像；两边不一样就分开给 */
  limbs?: LimbGoal | Partial<Record<Side, LimbGoal>>;
  /** 帽子往前压几度；头往领口里缩几格 */
  hat?: number;
  tuck?: number;
  /** 杖脱手浮在身边：握点在哪、杖尖朝哪、一上一下地飘几成；右手就空出来了，axis 不起作用 */
  carry?: { grip: V3; axis: V3; drift?: number };
};
const facing = (look: NonNullable<Stance['look']>) => boneMatrix([-look[1], look[0], look[2] ?? 0]);
export const stance = ({ torso = {}, hip, look = [0, 0], hand, axis, slide = 0, elbow = [0.6, -0.5, -0.7], left, hold, elbowL = [-0.6, -0.5, -0.7], fronts, legs, tilt, shift, wings, limbs, hat, tuck, carry }: Stance): HerPose => {
  const UpBody = { rot: [torso.bend ?? 0, torso.turn ?? 0, torso.side ?? 0] }, frame = boneMatrix(UpBody.rot), face = facing(look);
  const arm: Record<string, BonePose> = { UpBody, ...reachTo('R', { torso: frame, at: hand, pole: elbow, front: fronts?.[0] }) };
  const held: HerPose = { ...arm, ...wristTo(arm, axis), slide: { pos: [slide] }, hold: { pos: hold === undefined ? [0, 0, ...elbowL] : [hold, 1, ...elbowL] } };
  return {
    ...keepHold(held), ...(left && hold === undefined ? reachTo('L', { torso: frame, at: left, pole: elbowL, front: fronts?.[1] }) : {}),
    Head: { rot: boneRot(mulMat3([frame[0], frame[3], frame[6], frame[1], frame[4], frame[7], frame[2], frame[5], frame[8]], face)), ...(tuck ? { pos: [0, -tuck / pixel, 0] } : {}) },
    ...(hip === undefined ? {} : { DownBody: { rot: [0, hip, 0] } }),
    ...(legs ? { RightLeg: { rot: [-legs[0], 0, 4] }, RightLowerLeg: { rot: [legs[1], 0, 0] }, LeftLeg: { rot: [-legs[2], 0, -4] }, LeftLowerLeg: { rot: [legs[3], 0, 0] } } : {}),
    ...(tilt || shift ? { MAllBody: { rot: [tilt?.[0] ?? 0, 0, tilt?.[1] ?? 0], pos: shift ? [-shift[0] / pixel, shift[2] / pixel, -shift[1] / pixel] : [0, 0, 0] } } : {}),
    ...(wings ? { wing: { pos: [...wingNumbers(wings)] } } : {}),
    ...(limbs ? limbPose('knee' in limbs ? { R: limbs, L: limbs } : limbs, frame) : {}),
    ...(hat ? { mao: { rot: [-hat, 0, 0] } } : {}),
    ...(carry ? carryAt(frame, carry.grip, carry.axis, carry.drift) : {}),
  };
};

/** 两手举到嘴角两边时方块怎么拿：手心在脸上哪儿（离正中往外、往前、往上，从脖子根量，格）、小臂往哪伸、方块的正面朝哪。照脸自己的方向写右手的，左手镜像 */
type CheekHold = Readonly<Record<'hand' | 'fore' | 'front', V3>>;
export const cheekHolds = {
  /** 一条棱冲着嘴角：正面看是个菱形，尖正对着嘴角 */
  edge: { hand: [0.145, 0.195, 0.037], fore: [-0.57, 0.2, 0.8], front: [0, 1, 0] },
  /** 一个角冲着嘴角：看得见三个面 */
  corner: { hand: [0.157, 0.2, 0.045], fore: [-0.45, 0.25, 0.85], front: [-1, 1, 0.2] },
  /** 平面贴着腮 */
  flat: { hand: [0.139, 0.198, 0.012], fore: [0.05, 0.15, 1], front: [-0.15, 1, 0] },
} as const satisfies Record<string, CheekHold>;
/** 杖浮在身边，两手举到嘴角两边，方块挨着脸颊把腮往上顶；下巴往领口里缩，像耸着肩；手染成脸的肤色。头怎么歪手就怎么跟 */
export const cheekPose = (look: NonNullable<Stance['look']>, hold: CheekHold = cheekHolds.edge): HerPose => {
  const torso: Torso = { bend: 2, side: (look[2] ?? 0) * 0.3 }, frame = boneMatrix([torso.bend!, 0, torso.side!]), face = facing(look), tuck = 0.026;
  const own = (side: Side, [x, y, z]: V3): V3 => [side === 'R' ? x : -x, y, z], at = (side: Side) => { const [x, y, z] = own(side, hold.hand); return onFace(frame, face, [x, y, z - tuck]); };
  const elbow = (side: Side) => poleFor(side, frame, at(side), alongFace(face, own(side, hold.fore))), front = (side: Side) => alongFace(face, own(side, hold.front));
  return { bare: { pos: [1] }, ...stance({ torso, look, tuck, hand: at('R'), axis: floatSpot.axis, elbow: elbow('R'), left: at('L'), elbowL: elbow('L'), fronts: [front('R'), front('L')], wings: 'half', carry: floatSpot }) };
};

/** 杖在哪松的手：身子右侧，手伸直了正好够到。松开以后自己往上往外飘一点，停在 floatSpot */
const releaseSpot = { grip: [0.62, -0.04, 1.2], axis: [0.08, -0.03, 1] } as const satisfies Stance['carry'], floatSpot = { grip: [0.74, 0.02, 1.34], axis: [0.15, 0.05, 1], drift: 1 } as const satisfies Stance['carry'];

// ── 旧：翅骨当腿用的几种摆法 ──
/** 竖起来、爪尖冲着前面：要刺了 */
const limbsCoil: LimbGoal = { knee: [0.5, -0.2, 1.72], bulge: [0.3, 0.2, 1], outer: [0.5, 0.55, 1.85], middle: [0.68, 0.38, 1.6], inner: [0.72, 0.2, 1.3] };
/** 刺出去：六根爪收成一束，尖落在身前 stabPoint 周围 */
export const stabPoint: V3 = [0, 2.4, 1.2];
const limbsStab: LimbGoal = { knee: [0.46, 0.35, 1.42], bulge: [0.4, 0, 1], outer: [0.07, 2.5, 1.24], middle: [0.2, 2.2, 1.4], inner: [0.26, 1.95, 1.02] };
/** 从两边合到身前，交错着挡住 */
const limbsShield: LimbGoal = { knee: [0.6, 0.14, 1.42], bulge: [1, 0.7, 0], outer: [-0.2, 0.74, 0.52], middle: [-0.16, 0.84, 0.98], inner: [-0.1, 0.8, 1.3] };

/** 拉弓时两边翅膀都收到身后，从哪边看都不挡弓、不挡推弓的那条手臂；上身拧得多，左边那扇收得更靠背后正中 */
const wingsAim: WingPose = { R: wingShapes.rest, L: { ...wingShapes.rest, sweep: 74 } };
/** 天启长弓在手，对着正前方，弦拉开几成 */
const bowStance = (draw: number): HerPose => {
  const ahead: V3 = [0, 1, 0], pose = archer(ahead, draw);
  return holding({ ...stance({ ...pose, axis: ahead, legs: [-16, 26, 22, 16] }), wing: { pos: [...wingNumbers(wingsAim)] }, ...arrowAlong(ahead, boneMatrix([pose.torso.bend!, pose.torso.turn!, 0])), string: { pos: [draw, 0] } }, 'bow');
};
const givingWand: Stance = { torso: { turn: 16 }, look: [10, -4], hand: releaseSpot.grip, axis: releaseSpot.axis, left: [-0.32, 0.16, 1.04] };
export const herPoses = {
  /** 横杖架住砍过来的刀 */
  block: stance({ torso: { bend: 4, turn: -6 }, look: [0, -4], hand: [0.31, 0.42, 1.51], axis: [1, 0.04, 0.26], slide: -0.2, hold: -0.56, elbow: [0.7, -0.2, -1], elbowL: [-0.7, -0.2, -1], legs: [14, 30, -14, 26], tilt: [-6, 0], wings: 'half' }),
  /** 横抡：两手攥着杖尾那头，拉到右后，抡过身前 */
  sweepWind: stance({ torso: { bend: 6, turn: 56, side: -5 }, hip: 28, look: [6, -2], hand: [0.42, 0.06, 1.26], axis: [0.5, -0.82, 0.3], slide: 0.62, hold: -0.17, elbow: [0.6, -0.8, 0.2], elbowL: [-0.2, 0.7, -0.7], legs: [-10, 30, 18, 22] }),
  sweepEnd: stance({ torso: { bend: 8, turn: -56, side: 4 }, hip: -28, hand: [-0.26, 0.42, 1.12], axis: [-0.82, 0.38, -0.1], slide: 0.62, hold: -0.17, elbow: [0.6, 0.2, -0.6], elbowL: [-0.8, -0.6, 0], legs: [22, 26, -12, 22] }),
  /** 抡圆了往下砸 */
  slamWind: stance({ torso: { bend: -14, turn: 40, side: -6 }, hip: 14, look: [4, 2], hand: [0.48, 0.0, 1.62], axis: [0.2, -0.5, 0.84], slide: 0.62, hold: -0.17, elbow: [1, -0.4, -0.2], elbowL: [-0.1, 0.8, -1], legs: [30, 48, -14, 30], wings: 'raised' }),
  slamEnd: stance({ torso: { bend: 40, turn: -10 }, hip: -6, look: [0, -10], hand: [0.05, 0.72, 1.0], axis: [-0.04, 0.94, -0.3], slide: 0.62, hold: -0.17, elbow: [0.8, 0, -0.4], elbowL: [-0.8, 0, -0.4], legs: [26, 40, -20, 42], tilt: [18, 0], shift: [0, 0.32, -0.12], wings: 'raised' }),
  /** 杖尾往前一戳 */
  butt: stance({ torso: { bend: 10, turn: -38 }, hip: -14, hand: [0.3, 0.42, 1.12], axis: [0.22, -0.95, 0.2], slide: -0.45, hold: -0.36, elbow: [0.8, -0.6, 0.1], legs: [24, 24, -18, 24], shift: [0, 0.12, 0] }),
  /** 左手往前一推，气浪出去：先收回来、翅膀扬到身后，再连手带翅膀一起往前扇 */
  pushWind: stance({ torso: { bend: -4, turn: -20 }, hip: -8, look: [0, -2], hand: [0.47, 0, 1.06], axis: [0.34, -0.2, 0.92], left: [-0.36, 0.06, 1.28], elbowL: [-0.9, -0.8, -0.4], legs: [16, 24, -12, 26], tilt: [-4, 0], wings: 'raised' }),
  push: stance({ torso: { bend: 12, turn: 32 }, hip: 14, hand: [0.46, -0.14, 1.04], axis: [0.3, -0.36, 0.88], left: [-0.2, 0.62, 1.35], elbowL: [-1, 0, -0.5], legs: [-20, 26, 26, 22], tilt: [5, 0], shift: [0, 0.16, 0], wings: 'pushed' }),
  /** 杖尾拄地，柱子从地里顶出来 */
  stomp: stance({ torso: { bend: 6, turn: -6 }, look: [0, -4], hand: [0.36, 0.3, 1.04], axis: [0.06, -0.02, 1], slide: -0.55, left: [-0.46, 0.26, 1.42], elbowL: [-0.8, -0.2, -0.8], wings: 'full' }),
  /** 左手抬起来打个响指 */
  snap: stance({ torso: { bend: -2, turn: 10 }, look: [-6, 2, 4], hand: [0.46, 0.06, 1.02], axis: [0.34, 0.32, 0.88], left: [-0.34, 0.34, 1.6], elbowL: [-0.8, 0, -1] }),
  /** 两手摊开 */
  spread: stance({ torso: { bend: -8 }, look: [0, 6], hand: [0.58, 0.14, 1.24], axis: [0.5, 0.2, 0.84], left: [-0.58, 0.14, 1.24], elbow: [0.2, -0.6, -1], elbowL: [-0.2, -0.6, -1], wings: 'full' }),
  /** 掸掸肩膀上的灰 */
  dust: stance({ torso: { turn: -8, side: 4 }, look: [24, -20, 8], hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89], left: [0.23, 0.2, 1.27], elbowL: [-0.3, 0.55, -1] }),
  /** 低头瞥一眼 */
  glance: { Head: { rot: [19, 6, 0] } },
  /** 冲对面勾勾手指 */
  beckon: stance({ torso: { bend: -4, turn: 16 }, look: [0, 4, 5], hand: [0.46, 0.02, 1.02], axis: [0.32, 0.32, 0.89], left: [-0.16, 0.5, 1.26], elbowL: [-0.4, 0, -1] }),
  /** 挨刀往后仰 */
  reel: stance({ torso: { bend: -26, turn: 14, side: 6 }, look: [0, 4], hand: [0.56, 0.3, 1.32], axis: [0.74, 0.32, 0.6], slide: 0.4, left: [-0.5, 0.34, 1.36], elbow: [0.4, -0.6, -0.8], elbowL: [-0.4, -0.6, -0.8], legs: [34, 30, 16, 40], tilt: [-14, 0], wings: 'full' }),
  /** 旧：翅骨竖起来、尖冲着前面，刺出去之前先摆这个 */
  legCoil: stance({ torso: { bend: -6 }, hand: [0.46, 0.0, 1.02], axis: [0.3, -0.18, 0.94], left: [-0.36, 0.2, 1.0], limbs: limbsCoil }),
  /** 旧：翅骨往前刺 */
  legStab: stance({ torso: { bend: 14 }, look: [0, -2], hand: [0.5, -0.12, 1.06], axis: [0.6, -0.5, 0.62], left: [-0.46, -0.06, 1.06], legs: [-10, 26, 14, 22], shift: [0, 0.12, 0], limbs: limbsStab }),
  /** 旧：翅骨合拢挡在身前。翅膀往前合拢、裹住自己是 wrapUp */
  legShield: stance({ torso: { bend: 10 }, look: [0, -6], hand: [0.3, 0.3, 1.0], axis: [0.3, 0.2, 0.93], left: [-0.2, 0.3, 1.2], legs: [14, 34, -6, 30], limbs: limbsShield }),
  /** 缩起身子、低头，翅膀往前合拢裹住自己 */
  wrapUp: stance({ torso: { bend: 14 }, look: [0, -14], hand: [0.5, 0.14, 0.98], axis: [0.3, 0, 0.95], left: [-0.2, 0.28, 1.12], elbow: [0.9, -0.2, -0.8], elbowL: [-0.9, -0.2, -0.8], legs: [18, 36, 6, 34], shift: [0, 0, -0.05], tuck: 0.02, wings: 'wrap' }),
  /** 两手举杖横在头前，接从上往下劈的 */
  blockHigh: stance({ torso: { bend: -8 }, look: [0, 12], hand: [0.28, 0.36, 1.7], axis: [1, 0.04, 0.14], slide: -0.2, hold: -0.56, elbow: [0.9, 0.1, -0.6], elbowL: [-0.9, 0.1, -0.6], legs: [18, 44, -10, 36], shift: [0, 0, -0.1], wings: 'full' }),
  /** 杖竖在右边、左边，拨开横着来的 */
  blockRight: stance({ torso: { bend: 4, turn: 40 }, hip: 14, look: [20, 0], hand: [0.38, 0.22, 1.0], axis: [0.1, 0.1, 1], hold: 0.36, elbow: [0.8, -0.6, -0.2], elbowL: [-0.4, 0.8, -0.6], legs: [12, 28, -12, 26] }),
  blockLeft: stance({ torso: { bend: 4, turn: -38 }, hip: -14, look: [-20, 0], hand: [-0.26, 0.3, 1.02], axis: [-0.12, 0.06, 1], hold: 0.36, elbow: [0.4, 0.8, -0.6], elbowL: [-0.8, -0.4, -0.4], legs: [-12, 26, 12, 28] }),
  /** 反手把杖背在身后，挡背后来的那一刀，脸还朝着前面 */
  guardBack: stance({ torso: { bend: -4, turn: 34 }, hip: 10, look: [4, -4], hand: [0.42, -0.26, 1.5], axis: [-0.62, -0.58, -0.52], elbow: [1, 0.3, 0.3], left: [-0.3, 0.2, 1.02] }),
  /** 侧过半个身子，让刀从身前过去：slipRight 转向右手边，slipLeft 转向左手边 */
  slipRight: stance({ torso: { bend: -6, turn: 66, side: -4 }, hip: 46, look: [8, -14], hand: [0.36, -0.26, 1.04], axis: [0.08, -0.38, 0.92], left: [0.02, 0.3, 1.0], elbowL: [-0.6, 0.5, -0.8], legs: [-10, 20, 10, 16], shift: [0.24, -0.1, 0] }),
  slipLeft: stance({ torso: { bend: -6, turn: -62, side: 4 }, hip: -44, look: [-8, -14], hand: [0.2, 0.36, 1.06], axis: [0.4, 0.1, 0.92], left: [-0.36, -0.2, 1.0], legs: [10, 16, -10, 20], shift: [-0.24, -0.1, 0] }),
  /** 杖当枪使：两手端平了往后收，单手送出去 */
  thrustWind: stance({ torso: { bend: 8, turn: 54 }, hip: 26, look: [0, -2], hand: [0.4, -0.12, 1.06], axis: [-0.14, 0.98, 0.08], hold: 0.36, elbow: [0.5, -1, 0.1], elbowL: [-0.2, 0.6, -1], legs: [-16, 30, 20, 26], shift: [0, -0.1, 0], wings: 'swept' }),
  thrustEnd: stance({ torso: { bend: 22, turn: -48 }, hip: -20, look: [0, -4], hand: [0.08, 0.68, 1.2], axis: [-0.05, 1, -0.06], slide: 0.5, elbow: [1, 0, -0.2], left: [-0.5, -0.26, 1.12], legs: [32, 30, -28, 16], tilt: [8, 0], shift: [0, 0.3, -0.06], wings: 'raised' }),
  /** 从左往右反着抡回来 */
  backhandWind: stance({ torso: { bend: 6, turn: -62, side: 5 }, hip: -30, look: [-4, -2], hand: [-0.3, 0.3, 1.28], axis: [-0.56, -0.78, 0.28], slide: 0.62, hold: -0.17, elbow: [0.3, 1, -0.3], elbowL: [-0.8, -0.6, 0], legs: [20, 24, -10, 28] }),
  backhandEnd: stance({ torso: { bend: 8, turn: 54, side: -4 }, hip: 26, hand: [0.42, 0.34, 1.14], axis: [0.84, 0.42, -0.06], slide: 0.62, hold: -0.17, elbow: [0.9, -0.4, -0.1], elbowL: [-0.2, 0.9, -0.5], legs: [-12, 24, 22, 26] }),
  /** 从左下往右上撩，收势时右臂甩开，脸不挡 */
  riseWind: stance({ torso: { bend: 24, turn: -46, side: 8 }, hip: -20, look: [-4, 4], hand: [-0.16, 0.36, 0.96], axis: [-0.62, -0.36, -0.7], slide: 0.62, hold: -0.17, elbow: [0.4, 0.9, 0], elbowL: [-0.9, -0.4, 0], legs: [-10, 40, 20, 46], shift: [0, 0, -0.14] }),
  riseEnd: stance({ torso: { bend: -14, turn: 26, side: -6 }, hip: 10, look: [4, 8], hand: [0.52, 0.2, 1.64], axis: [0.46, 0.16, 0.86], slide: 0.62, elbow: [0.6, -0.8, -0.2], left: [-0.44, 0.16, 1.04], legs: [-18, 20, 26, 32], shift: [0, 0.06, 0.12], wings: 'raised' }),
  /** 两手把杖举过头顶，引雷 */
  callHigh: stance({ torso: { bend: -12 }, look: [6, 20], hand: [0.22, 0.32, 1.74], axis: [0.06, 0, 1], slide: 0.45, hold: -0.22, elbow: [1, 0.2, -0.3], elbowL: [-1, 0.3, -0.3], legs: [10, 32, -8, 26], shift: [0, 0, 0.06], wings: 'raised' }),
  /** 一手叉腰，一手把法术挥出去：先扬起来，再往前一点 */
  castWind: stance({ torso: { bend: -4, turn: 20, side: -4 }, hip: -8, look: [-2, 2, 3], hand: [0.46, 0.0, 1.56], axis: [0.36, -0.42, 0.84], slide: 0.4, elbow: [0.8, -0.4, -0.8], left: [-0.26, 0.05, 0.98], elbowL: [-1, -0.4, 0.1], legs: [2, 8, 10, 22] }),
  castEnd: stance({ torso: { bend: 6, turn: -24, side: 3 }, hip: 6, look: [0, -3, 3], hand: [0.2, 0.52, 1.24], axis: [-0.06, 0.99, -0.04], slide: 0.55, elbow: [0.8, 0, -0.8], left: [-0.27, 0, 0.98], elbowL: [-1, -0.4, 0.1], legs: [10, 18, -4, 16] }),
  /** 从半空踩下来：先收腿，再一脚跺直 */
  dropWind: stance({ torso: { bend: 14 }, look: [0, -18], hand: [0.52, 0.12, 1.5], axis: [0.66, -0.2, 0.72], left: [-0.52, 0.12, 1.5], elbowL: [-0.4, -0.4, -0.9], legs: [40, 88, 28, 92], shift: [0, 0, 0.12], wings: 'raised' }),
  dropEnd: stance({ torso: { bend: -4, turn: -8 }, look: [0, -28], hand: [0.56, -0.04, 1.24], axis: [0.8, -0.3, 0.52], left: [-0.52, -0.04, 1.3], elbowL: [-0.4, -0.5, -0.9], legs: [6, 4, 40, 96], shift: [0, 0.06, -0.1], wings: 'raised' }),
  /** 被震退，贴着地往后滑，翅膀撑开兜住风刹住 */
  skid: stance({ torso: { bend: 30, turn: -10 }, look: [0, -8], hand: [0.3, 0.44, 1.16], axis: [0.94, 0.12, 0.32], slide: -0.1, left: [-0.32, 0.4, 1.06], legs: [34, 14, 16, 30], tilt: [-16, 0], shift: [0, -0.1, -0.1], wings: 'full' }),
  /** 打空了收不住，往前一个趔趄 */
  stagger: stance({ torso: { bend: 26, turn: -54, side: 12 }, hip: -30, look: [-8, -18, 6], hand: [-0.2, 0.5, 0.98], axis: [-0.76, 0.42, -0.5], slide: 0.5, elbow: [0.6, 0.6, -0.5], left: [-0.52, -0.3, 1.3], elbowL: [-0.4, -0.8, 0], legs: [36, 40, -28, 52], tilt: [8, 10], shift: [-0.1, 0.12, -0.04], wings: 'flare' }),
  /** 左手接住飞过来的东西，攥住捏碎 */
  catch: stance({ torso: { bend: 2, turn: 24 }, hip: 8, look: [-8, 2], hand: [0.46, 0.0, 1.04], axis: [0.3, 0.14, 0.94], left: [-0.32, 0.54, 1.36], elbowL: [-0.8, 0.1, -0.8], legs: [-8, 16, 12, 18] }),
  crush: stance({ torso: { bend: -3, turn: 14 }, hip: 6, look: [-12, -8, 3], hand: [0.46, 0.02, 1.02], axis: [0.32, 0.24, 0.92], left: [-0.3, 0.42, 1.24], elbowL: [-0.5, -0.1, -1], legs: [-6, 12, 10, 16] }),
  /** 惊住：身子往后一缩，翅膀全炸开 */
  startle: stance({ torso: { bend: -10, turn: 8 }, look: [0, 0], hand: [0.5, 0.18, 1.12], axis: [0.62, 0.5, 0.6], left: [-0.36, 0.36, 1.3], elbowL: [-1, -0.2, -0.5], legs: [10, 22, -10, 26], tilt: [-6, 0], shift: [0, -0.1, 0.02], wings: 'flare' }),
  /** 把杖递到身侧一松手，杖自己浮着；handedOver 是杖已经浮住、手还没收走。再接 cheeks 或者别的两手空着的姿势 */
  handOver: stance(givingWand),
  handedOver: stance({ ...givingWand, carry: releaseSpot }),
  /** 呲牙：两手举到嘴角两边，杖浮在身边。头往她自己右肩歪一点（照用户指的那张表情包） */
  cheeks: cheekPose([0, 0, -5]),
  /** 天启长弓：弦拉满、弦松开，对着正前方。连着射、换弓的一整套在 亚波伦机枪箭.ts */
  bowDraw: bowStance(1),
  bowLoose: bowStance(0),
  // ── 挨着砍也不当回事的小动作（一整套带表情的在 亚波伦小动作.ts） ──
  /** 杖尖点住对方的刀，另一只手背在身后 */
  pinBlade: stance({ torso: { bend: 6, turn: -26 }, hip: -10, look: [0, -16, 4], hand: [0.2, 0.5, 1.16], axis: [-0.12, 0.8, -0.6], slide: 0.3, left: [-0.14, -0.24, 0.98], elbowL: [-1, -0.4, 0] }),
  /** 捏着帽檐 */
  brim: stance({ torso: { turn: 8, side: 2 }, look: [0, -10, -4], hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89], left: [-0.22, 0.29, 1.7], elbowL: [-1, 0.2, -0.5] }),
  /** 把手举到眼前看指甲 */
  nails: stance({ torso: { bend: -3, turn: 12 }, look: [-12, -14, -5], hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89], left: [-0.2, 0.38, 1.3], elbowL: [-0.6, -0.3, -1] }),
  /** 仰头打哈欠，手在嘴边 */
  yawn: stance({ torso: { bend: -10, turn: 6 }, look: [4, 12, 7], hand: [0.47, 0.04, 1.02], axis: [0.34, 0.3, 0.89], left: [-0.17, 0.27, 1.4], elbowL: [-0.9, 0, -0.8] }),
  /** 撩头发 */
  hairFlip: stance({ torso: { bend: -4, turn: -8 }, look: [10, 2, 8], hand: [0.46, 0.04, 1.02], axis: [0.34, 0.3, 0.89], left: [-0.36, 0.02, 1.56], elbowL: [-1, 0.2, 0] }),
} as const satisfies Record<string, HerPose>;
export type HerPoseName = keyof typeof herPoses;

/** 场景里的一点：定点，或者时刻的函数 */
export type Spot = V3 | ((t: number) => V3);
export const spotAt = (spot: Spot, t: number): V3 => (typeof spot === 'function' ? spot(t) : spot);
/** 旧：翅骨刺向场景里的一点（酒狐的胸口之类）：爪收成一束，束心正好落在那一点上，离得多远就拉多长。side 只用一边刺，另一边照 pose 摆着，左右轮着来用它 */
export const stabAt = (target: Spot, pose: HerPose = herPoses.legStab, side?: Side) => (t: number): HerPose => ({ ...pose, aim: { pos: [...spotAt(target, t), 1, side === 'R' ? 1 : side === 'L' ? -1 : 0] } });
/** 杖尖点到场景里的一点（对方的刀、额头）：离脚底约 0.8～1.6 格够得着，够不着就伸直了指着它 */
export const touchAt = (target: Spot, pose: HerPose = herPoses.pinBlade) => (t: number): HerPose => ({ ...pose, touch: { pos: [...spotAt(target, t), 1] } });
/** 左手够到场景里的一点（接住飞过来的东西、捏住刀尖）：离左肩半格以内 */
export const grabAt = (target: Spot, pose: HerPose = herPoses.catch) => (t: number): HerPose => ({ ...pose, grab: { pos: [...spotAt(target, t), 1] } });

/** free 是交还给演出系统：按正常悬停、施法来 */
export type HerKey = { t: number; pose: HerPoseName | HerPose | ((t: number) => HerPose) | 'free'; ease?: 'inOut' | 'linear' | 'snap' | 'out' };
const eases = { inOut: smoothstep01, linear: (x: number) => x, snap: (x: number) => 1 - (1 - x) ** 4, out: easeOutQuad } as const;
const triple = (x: number | readonly number[] | undefined, none: number): readonly number[] => (x === undefined ? [none, none, none] : typeof x === 'number' ? [x, x, x] : x);
const mixList = (p: readonly number[], q: readonly number[], k: number) => p.map((v, j) => lerp(v, q[j] ?? v, k));
/** 这几样记的是一个地方加「几成」，几成在第几个数 */
const shareAt: Readonly<Record<string, readonly number[]>> = { aim: [3], touch: [3], grab: [3], carry: [6, 7], bow: [3], arrow: [3] };
/** 一根骨骼在两个姿势之间：转角走近路，位移、大小匀着变 */
const mixBone = (bone: string, p: BonePose, q: BonePose, k: number): BonePose => {
  if (bone === 'limbs') return { pos: mixLimbs(p.pos ?? q.pos, q.pos ?? p.pos, k) };
  // 对准的那一点只有一头有：点不动，只变挪几成
  const weights = shareAt[bone];
  if (weights) { const none = (r: BonePose) => r.pos!.map((v, i) => (weights.includes(i) ? 0 : v)); return { pos: mixList(p.pos ?? none(q), q.pos ?? none(p), k) }; }
  return {
    ...(p.rot || q.rot ? { rot: mixRot(triple(p.rot, 0), triple(q.rot, 0), k, restOf[bone]) } : {}),
    ...(p.pos || q.pos ? { pos: mixList(p.pos ?? q.pos!.map(() => 0), q.pos ?? p.pos!.map(() => 0), k) } : {}),
    ...(p.scale !== undefined || q.scale !== undefined ? { scale: mixList(triple(p.scale, 1), triple(q.scale, 1), k) } : {}),
  };
};
/** snap 甩到位以后顺着劲多过去一点再回来：甩到四成就开始，四分之一秒里定住。后面跟着定住不动的那一段才有，那一段快完时收干净 */
const followThrough = (sec: number) => { const u = sec / 0.26; return u <= 0 || u >= 1 ? 0 : 0.05 * Math.sin(2 * Math.PI * u) * (1 - u); };
/** 定住的姿势也喘气，手跟着起伏；amount 是招式占几成 */
const breathing = (t: number, amount: number): Record<string, V3> => {
  const wave = (speed: number, phase: number, size: number) => size * amount * Math.sin(speed * t + phase);
  return { UpBody: [wave(2.3, 0, 0.8), wave(1.1, 1, 0.7), wave(1.4, 2, 0.3)], Head: [wave(2.3, 0.7, -0.5), wave(0.9, 0.4, 0.9), wave(1.2, 3, 0.4)], RightArm: [wave(2.3, 0.9, 0.9), 0, wave(1.7, 0.2, 0.6)], LeftArm: [wave(2.3, 1.4, 0.9), 0, wave(1.7, 1.9, 0.6)] };
};
/** 给动作的钟和演出系统这一刻的骨骼，返回盖上招式以后的骨骼。place 是她这一刻的脚底和朝向，要对准场景里的点时用；moving 是她这一刻往哪飞、多快（场景坐标，格/秒），翅膀迎着风弯。
 * wingKeys 是另外给翅膀排的动作（亚波伦翅膀.ts），不给就照每一招自己带的那副 */
export const herTrack = (keys: readonly HerKey[], wingKeys: readonly WingKey[] = []) => {
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`亚波伦的招式没按时间排：第 ${i} 个（${keys[i]!.t} 秒）`);
  const held = (i: number) => keys[i] !== undefined && keys[i]!.pose === keys[i + 1]?.pose, wingsAt = wingKeysAt(wingKeys);
  /** t 这一刻在哪两个姿势之间、走了几成 */
  const between = (t: number): { from?: HerKey; to?: HerKey; k: number } => {
    let i = -1;
    while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
    // 甩到位以后定住的那一段里余劲还没收完，照样从上一个姿势算
    const back = i > 0 && keys[i]!.ease === 'snap' && held(i) && t - keys[i]!.t < 0.26 ? i - 1 : i, now = keys[back], next = now && keys[back + 1];
    if (!next) return { from: now, k: 0 };
    const sec = Math.max(1e-6, next.t - now.t), u = (t - now.t) / sec;
    return { from: now, to: next, k: eases[next.ease ?? 'inOut'](clamp01(u)) + (next.ease === 'snap' && held(back + 1) ? followThrough((u - 0.4) * sec) * smoothstep01(clamp01((keys[back + 2]!.t - t) / 0.06)) : 0) };
  };
  const poseOf = (key: HerKey | undefined, t: number): HerPose | undefined => { const p = key?.pose; return p === undefined || p === 'free' ? undefined : typeof p === 'string' ? herPoses[p] : typeof p === 'function' ? p(t) : p; };
  return (t: number, base: HerPose, place: Place = { loc: [0, 0, 0], yaw: 0 }, moving?: V3): HerPose => {
    const { from, to, k } = between(t), a = poseOf(from, t) ?? base, c = to ? poseOf(to, t) ?? base : a;
    const out: Record<string, BonePose> = { ...base };
    for (const bone of new Set([...Object.keys(a), ...Object.keys(c)])) out[bone] = { ...base[bone], ...mixBone(bone, { ...base[bone], ...a[bone] }, { ...base[bone], ...c[bone] }, k) };
    // 整个身子的倾斜、挪动加在演出系统那份上面，不是换掉它
    const lean = (channel: 'rot' | 'pos') => { const [own, start, end] = [base, a, c].map((p) => triple(p.MAllBody?.[channel], 0)); return own!.map((v, j) => v + lerp(a === base ? 0 : start![j]!, c === base ? 0 : end![j]!, k)); };
    out.MAllBody = { rot: lean('rot'), pos: lean('pos') };
    for (const [bone, sway] of Object.entries(breathing(t, clamp01((a === base ? 0 : 1 - k) + (c === base ? 0 : k))))) out[bone] = { ...out[bone], rot: triple(out[bone]?.rot, 0).map((v, j) => v + sway[j]!) };
    if (out.carry?.pos) out.carry = { pos: driftWand(out.carry.pos, t) };
    // 翅膀：每一节都照过去半秒里身子和翅膀怎么动来算，所以得问得出前面几刻
    const past = (s: number) => {
      const step = between(s), p = poseOf(step.from, s) ?? base, q = step.to ? poseOf(step.to, s) ?? base : p, mixed = (bone: string, none: WingNumbers, of: (b?: BonePose) => WingNumbers | undefined) => mixList(of(p[bone]) ?? none, of(q[bone]) ?? none, step.k);
      return { wing: wingsAt(s, mixed('wing', restWing, (b) => b?.pos)), torso: mixed('UpBody', triple(base.UpBody?.rot, 0), (b) => triple(b?.rot, 0)) };
    };
    const wind = moving && vSub(fromScene(vSub(place.loc as V3, moving), out, place), fromScene(place.loc as V3, out, place)), wings = wingJoints(past, t, wind && vScale(dirIntoTorso(wind, torsoOf(out)), pixel));
    // 旧的当腿用的摆法（limbs）占几成
    const legs = lerp(a.limbs ? 1 : 0, c.limbs ? 1 : 0, k), [x, y, z, weight = 0, only] = out.aim?.pos ?? [];
    out.limbs = { pos: legs > 0 ? mixLimbs(wings, stirLimbs(out.limbs?.pos, t, 1 - 0.8 * clamp01(weight)), legs) : wings };
    // 拉弓会把上身拧过去，先算它，旧的刺才对得准
    const drawn = aimBow(out, place), aimed = weight > 0 ? pointLimbs(drawn, { target: [x!, y!, z!], nominal: stabPoint, weight, only }, place) : drawn, posed = keepHold(pointArms(aimed, place));
    return { ...posed, ...hangLoose(posed), ...limbBones(posed.limbs?.pos) };
  };
};
