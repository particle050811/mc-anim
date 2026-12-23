// 亚波伦近身的招式（纯数据、纯函数）：架刀、抡杖、戳、推、拄地召柱子、背后的蛛腿……共用的演出系统只有悬停、施法、躲这些，近身的都在这里摆，盖在它给的姿势上面。
// 摆法写的是「右手在哪、杖尖朝哪、左手在哪、蛛腿的尖在哪」（身体坐标，格：x 往她右手边、y 往前、z 往上，肩高 1.36、帽檐高 1.8、半径 0.35），骨骼的转角由 亚波伦骨架.ts 反解。
import { clamp01, easeOutQuad, lerp, smoothstep01 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BonePose } from '@engine/model/基岩模型.tsx';
import { mulMat3 } from '@engine/anim/BVH.ts';
import { boneMatrix, boneRot, hangLoose, keepHold, limbBones, limbPose, mixLimbs, mixRot, pixel, pointLimbs, reachTo, restOf, wristTo, type Bones, type LimbGoal, type Place, type Side, type Torso } from './亚波伦骨架.ts';

export type HerPose = Bones;
type Stance = {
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
  /** 大腿往前抬、膝弯：右腿两个、左腿两个 */
  legs?: readonly [number, number, number, number];
  /** 整个身子再往前倒、往左倒（度）、挪几格，加在演出系统给的倾斜上 */
  tilt?: readonly [number, number];
  shift?: V3;
  /** 蛛腿：写右边的数，左边镜像；两边不一样就分开给 */
  limbs?: LimbGoal | Partial<Record<Side, LimbGoal>>;
};
const stance = ({ torso = {}, hip, look = [0, 0], hand, axis, slide = 0, elbow = [0.6, -0.5, -0.7], left, hold, elbowL = [-0.6, -0.5, -0.7], legs, tilt, shift, limbs }: Stance): HerPose => {
  const UpBody = { rot: [torso.bend ?? 0, torso.turn ?? 0, torso.side ?? 0] }, frame = boneMatrix(UpBody.rot), face = boneMatrix([-look[1], look[0], look[2] ?? 0]);
  const arm: Record<string, BonePose> = { UpBody, ...reachTo('R', { torso: frame, at: hand, pole: elbow }) };
  const held: HerPose = { ...arm, ...wristTo(arm, axis), slide: { pos: [slide] }, hold: { pos: hold === undefined ? [0, 0, ...elbowL] : [hold, 1, ...elbowL] } };
  return {
    ...keepHold(held), ...(left && hold === undefined ? reachTo('L', { torso: frame, at: left, pole: elbowL }) : {}),
    Head: { rot: boneRot(mulMat3([frame[0], frame[3], frame[6], frame[1], frame[4], frame[7], frame[2], frame[5], frame[8]], face)) },
    ...(hip === undefined ? {} : { DownBody: { rot: [0, hip, 0] } }),
    ...(legs ? { RightLeg: { rot: [-legs[0], 0, 4] }, RightLowerLeg: { rot: [legs[1], 0, 0] }, LeftLeg: { rot: [-legs[2], 0, -4] }, LeftLowerLeg: { rot: [legs[3], 0, 0] } } : {}),
    ...(tilt || shift ? { MAllBody: { rot: [tilt?.[0] ?? 0, 0, tilt?.[1] ?? 0], pos: shift ? [-shift[0] / pixel, shift[2] / pixel, -shift[1] / pixel] : [0, 0, 0] } } : {}),
    ...(limbs ? limbPose('knee' in limbs ? { R: limbs, L: limbs } : limbs, frame) : {}),
  };
};

// ── 蛛腿的几种摆法 ──
/** 竖起来、爪尖冲着前面：要刺了 */
const limbsCoil: LimbGoal = { knee: [0.5, -0.2, 1.72], bulge: [0.3, 0.2, 1], outer: [0.5, 0.55, 1.85], middle: [0.68, 0.38, 1.6], inner: [0.72, 0.2, 1.3] };
/** 刺出去：六根爪收成一束，尖落在身前 stabPoint 周围 */
export const stabPoint: V3 = [0, 2.4, 1.2];
const limbsStab: LimbGoal = { knee: [0.46, 0.35, 1.42], bulge: [0.4, 0, 1], outer: [0.07, 2.5, 1.24], middle: [0.2, 2.2, 1.4], inner: [0.26, 1.95, 1.02] };
/** 从两边合到身前，交错着挡住 */
const limbsShield: LimbGoal = { knee: [0.6, 0.14, 1.42], bulge: [1, 0.7, 0], outer: [-0.2, 0.74, 0.52], middle: [-0.16, 0.84, 0.98], inner: [-0.1, 0.8, 1.3] };
/** 往两边撑开 */
const limbsSpread: LimbGoal = { knee: [0.62, -0.18, 1.7], bulge: [0.2, 0, 1], outer: [1.5, -0.1, 1.75], middle: [1.25, 0, 1.25], inner: [0.95, 0.05, 0.95] };
/** 往后上方掀起来 */
const limbsRaise: LimbGoal = { knee: [0.45, -0.35, 1.75], bulge: [0.5, -0.6, 0.6], outer: [0.85, -0.5, 2.5], middle: [0.95, -0.4, 2.05], inner: [0.95, -0.3, 1.7] };

export const herPoses = {
  /** 横杖架住砍过来的刀 */
  block: stance({ torso: { bend: 4, turn: -6 }, look: [0, -4], hand: [0.31, 0.42, 1.51], axis: [1, 0.04, 0.26], slide: -0.2, hold: -0.56, elbow: [0.7, -0.2, -1], elbowL: [-0.7, -0.2, -1], legs: [14, 30, -14, 26], tilt: [-6, 0], limbs: limbsCoil }),
  /** 横抡：两手攥着杖尾那头，拉到右后，抡过身前 */
  sweepWind: stance({ torso: { bend: 6, turn: 56, side: -5 }, hip: 28, look: [6, -2], hand: [0.42, 0.06, 1.26], axis: [0.5, -0.82, 0.3], slide: 0.62, hold: -0.17, elbow: [0.6, -0.8, 0.2], elbowL: [-0.2, 0.7, -0.7], legs: [-10, 30, 18, 22] }),
  sweepEnd: stance({ torso: { bend: 8, turn: -56, side: 4 }, hip: -28, hand: [-0.26, 0.42, 1.12], axis: [-0.82, 0.38, -0.1], slide: 0.62, hold: -0.17, elbow: [0.6, 0.2, -0.6], elbowL: [-0.8, -0.6, 0], legs: [22, 26, -12, 22] }),
  /** 抡圆了往下砸 */
  slamWind: stance({ torso: { bend: -14, turn: 40, side: -6 }, hip: 14, look: [4, 2], hand: [0.48, 0.0, 1.62], axis: [0.2, -0.5, 0.84], slide: 0.62, hold: -0.17, elbow: [1, -0.4, -0.2], elbowL: [-0.1, 0.8, -1], legs: [30, 48, -14, 30], limbs: limbsRaise }),
  slamEnd: stance({ torso: { bend: 40, turn: -10 }, hip: -6, look: [0, -10], hand: [0.05, 0.72, 1.0], axis: [-0.04, 0.94, -0.3], slide: 0.62, hold: -0.17, elbow: [0.8, 0, -0.4], elbowL: [-0.8, 0, -0.4], legs: [26, 40, -20, 42], tilt: [18, 0], shift: [0, 0.32, -0.12], limbs: limbsRaise }),
  /** 杖尾往前一戳 */
  butt: stance({ torso: { bend: 10, turn: -38 }, hip: -14, hand: [0.24, 0.42, 1.12], axis: [0.22, -0.95, 0.2], slide: -0.45, hold: -0.36, elbow: [0.8, -0.6, 0.1], legs: [24, 24, -18, 24], shift: [0, 0.12, 0] }),
  /** 左手往前一推，气浪出去 */
  push: stance({ torso: { bend: 12, turn: 32 }, hip: 14, hand: [0.46, -0.14, 1.04], axis: [0.5, -0.3, 0.82], left: [-0.2, 0.62, 1.35], elbowL: [-1, 0, -0.5], legs: [-20, 26, 26, 22], tilt: [5, 0], shift: [0, 0.16, 0], limbs: limbsCoil }),
  /** 杖尾拄地，柱子从地里顶出来 */
  stomp: stance({ torso: { bend: 6, turn: -6 }, look: [0, -4], hand: [0.36, 0.3, 1.04], axis: [0.06, -0.02, 1], slide: -0.55, left: [-0.46, 0.26, 1.42], elbowL: [-0.8, -0.2, -0.8], limbs: limbsSpread }),
  /** 左手抬起来打个响指 */
  snap: stance({ torso: { bend: -2, turn: 10 }, look: [-6, 2, 4], hand: [0.42, 0.06, 1.02], axis: [0.4, 0.32, 0.86], left: [-0.34, 0.34, 1.6], elbowL: [-0.8, 0, -1] }),
  /** 两手摊开 */
  spread: stance({ torso: { bend: -8 }, look: [0, 6], hand: [0.58, 0.14, 1.24], axis: [0.5, 0.2, 0.84], left: [-0.58, 0.14, 1.24], elbow: [0.2, -0.6, -1], elbowL: [-0.2, -0.6, -1], limbs: limbsSpread }),
  /** 掸掸肩膀上的灰 */
  dust: stance({ torso: { turn: -8, side: 4 }, look: [24, -20, 8], hand: [0.42, 0.04, 1.0], axis: [0.5, 0.24, 0.84], left: [0.23, 0.2, 1.27], elbowL: [-0.3, 0.55, -1] }),
  /** 低头瞥一眼 */
  glance: { Head: { rot: [19, 6, 0] } },
  /** 冲对面勾勾手指 */
  beckon: stance({ torso: { bend: -4, turn: 16 }, look: [0, 4, 5], hand: [0.42, 0.02, 1.02], axis: [0.4, 0.32, 0.86], left: [-0.16, 0.5, 1.26], elbowL: [-0.4, 0, -1] }),
  /** 挨刀往后仰 */
  reel: stance({ torso: { bend: -26, turn: 14, side: 6 }, look: [0, 4], hand: [0.52, 0.3, 1.3], axis: [0.8, 0.3, 0.5], left: [-0.5, 0.34, 1.36], elbow: [0.4, -0.6, -0.8], elbowL: [-0.4, -0.6, -0.8], legs: [34, 30, 16, 40], tilt: [-14, 0], limbs: limbsSpread }),
  /** 蛛腿竖起来、尖冲着前面，刺出去之前先摆这个 */
  legCoil: stance({ torso: { bend: -6 }, hand: [0.44, 0.0, 1.02], axis: [0.5, -0.1, 0.86], left: [-0.36, 0.2, 1.0], limbs: limbsCoil }),
  /** 背后的蛛腿往前刺 */
  legStab: stance({ torso: { bend: 14 }, look: [0, -2], hand: [0.5, -0.12, 1.06], axis: [0.6, -0.5, 0.62], left: [-0.46, -0.06, 1.06], legs: [-10, 26, 14, 22], shift: [0, 0.12, 0], limbs: limbsStab }),
  /** 蛛腿合拢挡在身前 */
  legShield: stance({ torso: { bend: 10 }, look: [0, -6], hand: [0.3, 0.3, 1.0], axis: [0.3, 0.2, 0.93], left: [-0.2, 0.3, 1.2], legs: [14, 34, -6, 30], limbs: limbsShield }),
} as const satisfies Record<string, HerPose>;
export type HerPoseName = keyof typeof herPoses;

/** 蛛腿刺向场景里的一点（酒狐的胸口之类，给定点或者时刻的函数）：六根爪收成一束，束心正好落在那一点上，离得多远就拉多长 */
export const stabAt = (target: V3 | ((t: number) => V3), pose: HerPose = herPoses.legStab) => (t: number): HerPose => ({ ...pose, aim: { pos: [...(typeof target === 'function' ? target(t) : target), 1] } });

/** free 是交还给演出系统：按正常悬停、施法来 */
export type HerKey = { t: number; pose: HerPoseName | HerPose | ((t: number) => HerPose) | 'free'; ease?: 'inOut' | 'linear' | 'snap' | 'out' };
const eases = { inOut: smoothstep01, linear: (x: number) => x, snap: (x: number) => 1 - (1 - x) ** 4, out: easeOutQuad } as const;
const triple = (x: number | readonly number[] | undefined, none: number): readonly number[] => (x === undefined ? [none, none, none] : typeof x === 'number' ? [x, x, x] : x);
const mixList = (p: readonly number[], q: readonly number[], k: number) => p.map((v, j) => lerp(v, q[j] ?? v, k));
/** 一根骨骼在两个姿势之间：转角走近路，位移、大小匀着变 */
const mixBone = (bone: string, p: BonePose, q: BonePose, k: number): BonePose => {
  if (bone === 'limbs') return { pos: mixLimbs(p.pos, q.pos, k) };
  // 对准的那一点只有一头有：点不动，只变转几成
  if (bone === 'aim') { const [a, c] = [p.pos ?? [...q.pos!.slice(0, 3), 0], q.pos ?? [...p.pos!.slice(0, 3), 0]]; return { pos: mixList(a, c, k) }; }
  return {
    ...(p.rot || q.rot ? { rot: mixRot(triple(p.rot, 0), triple(q.rot, 0), k, restOf[bone]) } : {}),
    ...(p.pos || q.pos ? { pos: mixList(p.pos ?? q.pos!.map(() => 0), q.pos ?? p.pos!.map(() => 0), k) } : {}),
    ...(p.scale !== undefined || q.scale !== undefined ? { scale: mixList(triple(p.scale, 1), triple(q.scale, 1), k) } : {}),
  };
};
/** 给动作的钟和演出系统这一刻的骨骼，返回盖上招式以后的骨骼。place 是她这一刻的脚底和朝向，蛛腿要对准场景里的点时用 */
export const herTrack = (keys: readonly HerKey[]) => {
  for (let i = 1; i < keys.length; i++) if (keys[i]!.t < keys[i - 1]!.t) throw new Error(`亚波伦的招式没按时间排：第 ${i} 个（${keys[i]!.t} 秒）`);
  return (t: number, base: HerPose, place: Place = { loc: [0, 0, 0], yaw: 0 }): HerPose => {
    let i = -1;
    while (i + 1 < keys.length && keys[i + 1]!.t <= t) i++;
    const at = (p: HerKey['pose'] | undefined): HerPose => (p === undefined || p === 'free' ? base : typeof p === 'string' ? herPoses[p] : typeof p === 'function' ? p(t) : p);
    const now = keys[i], next = now && keys[i + 1], a = at(now?.pose), c = next ? at(next.pose) : a, k = next ? eases[next.ease ?? 'inOut'](clamp01((t - now.t) / Math.max(1e-6, next.t - now.t))) : 0;
    const out: Record<string, BonePose> = { ...base };
    for (const bone of new Set([...Object.keys(a), ...Object.keys(c)])) out[bone] = { ...base[bone], ...mixBone(bone, { ...base[bone], ...a[bone] }, { ...base[bone], ...c[bone] }, k) };
    // 整个身子的倾斜、挪动加在演出系统那份上面，不是换掉它
    const lean = (channel: 'rot' | 'pos') => { const [own, from, to] = [base, a, c].map((p) => triple(p.MAllBody?.[channel], 0)); return own!.map((v, j) => v + lerp(a === base ? 0 : from![j]!, c === base ? 0 : to![j]!, k)); };
    out.MAllBody = { rot: lean('rot'), pos: lean('pos') };
    const [x, y, z, weight = 0] = out.aim?.pos ?? [], posed = weight > 0 ? pointLimbs(out, { target: [x!, y!, z!], nominal: stabPoint, weight }, place) : out;
    return { ...keepHold(posed), ...hangLoose(posed), ...limbBones(posed.limbs?.pos) };
  };
};
