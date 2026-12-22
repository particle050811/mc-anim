// 小雪傀儡和泰坦的姿势库：全片秒 → 姿势，纯函数。摆动全建在 手书/摆动.ts 上，拍点上到位（用户 12-07「始终跟随音乐摆动」）。
// 走路照参考片 BV1TkhX6VEvz 开头：每拍往前一倾、落脚一压，枝条手两拍一个来回；对峙照它 10.5 秒起：背对镜头左右歪，头比身子晚一点。
// 角度都是度。正面朝 −y：pitch 正 = 往前倾，roll 正 = 往自己左手边歪。泰坦的手给场景坐标，肩肘由 泰坦骨架.ts 反解。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeInCubic, easeInOutSine, easeOutCubic, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { beatPulse, hitPulse } from '../手书/节拍.ts';
import { beatSquash, stepAt, sway } from '../手书/摆动.ts';
import { across, addV, crossV, dotV, lengthV, scaleV, solveArm, spinV, subV, turnBetween, unitV } from './手臂反解.ts';

/** 一条枝条手：raise 从水平往上抬几度（原版垂着是 −57），swing 绕竖轴往前摆几度（伸手用），fore 绕左右轴往前甩几度（垂着的手走路用） */
export type StickArm = { raise: number; swing: number; fore?: number };
export type GolemPose = {
  /** 往左右歪：下身、上身、头，各自比下面那节再歪多少 */
  roll?: readonly [number, number, number];
  /** 前后俯仰，同上 */
  pitch?: readonly [number, number, number];
  /** 上身连头绕竖轴拧（正 = 往自己左边） */
  twist?: number;
  /** 转头（正 = 往自己左边看） */
  headYaw?: number;
  /** 整只倒下：绕底边翻，[往前, 往左] 几度 */
  tilt?: readonly [number, number];
  /** 竖向压扁（负）或拉长 */
  squash?: number;
  /** 离地（米，未乘倍数） */
  hop?: number;
  left?: StickArm;
  right?: StickArm;
};

/** 垂着的枝条手 */
const hang = -57;
const mixArm = (a: StickArm, b: StickArm, k: number): StickArm => ({ raise: lerp(a.raise, b.raise, k), swing: lerp(a.swing, b.swing, k), fore: lerp(a.fore ?? 0, b.fore ?? 0, k) });
const mix3 = (a: readonly [number, number, number] | undefined, b: readonly [number, number, number] | undefined, k: number): [number, number, number] =>
  [0, 1, 2].map((i) => lerp(a?.[i] ?? 0, b?.[i] ?? 0, k)) as [number, number, number];
/** 两个姿势之间过渡，k 0～1 */
export const mixPose = (a: GolemPose, b: GolemPose, k: number): GolemPose => {
  const rest = { raise: hang, swing: 0 };
  return {
    roll: mix3(a.roll, b.roll, k),
    pitch: mix3(a.pitch, b.pitch, k),
    twist: lerp(a.twist ?? 0, b.twist ?? 0, k),
    headYaw: lerp(a.headYaw ?? 0, b.headYaw ?? 0, k),
    tilt: [lerp(a.tilt?.[0] ?? 0, b.tilt?.[0] ?? 0, k), lerp(a.tilt?.[1] ?? 0, b.tilt?.[1] ?? 0, k)],
    squash: lerp(a.squash ?? 0, b.squash ?? 0, k),
    hop: lerp(a.hop ?? 0, b.hop ?? 0, k),
    left: mixArm(a.left ?? rest, b.left ?? rest, k),
    right: mixArm(a.right ?? rest, b.right ?? rest, k),
  };
};

/** 走路（侧面看）。每拍踏一步：拍点上前倾最深、压扁，拍间直起来 */
export const walkPose = (film: number): GolemPose => {
  const arm = sway(film, { delay: 0.03 });
  const lean = Math.abs(sway(film)) ** 1.5, nod = Math.abs(sway(film, { delay: 0.06 })) ** 1.5;
  return {
    pitch: [0.5 + 4 * lean, 0.5 + 2.5 * lean, 0.5 + 3 * nod],
    squash: beatSquash(film, 0.055),
    hop: 0.05 * stepAt(film).lift,
    // 手垂着贴在身侧前后甩（参考片 3.6 秒），不往外平举
    left: { raise: -78, swing: 0, fore: 25 * arm },
    right: { raise: -78, swing: 0, fore: -25 * arm },
  };
};
/** 走路走了多远（米）：每拍一步，落脚停一下。和 walkPose 的压扁对得上 */
export const walkTravel = (film: number, stride = 0.42) => stepAt(film).travelled * stride;

/** 对峙（背面看）：左右歪约 8 度，两拍一个来回，头晚一点到。flip 用来让敌我反着摆 */
export const facePose = (film: number, { flip = false, amount = 1 }: { flip?: boolean; amount?: number } = {}): GolemPose => {
  const a = sway(film, { flip }) * amount, h = sway(film, { flip, delay: 0.055 }) * amount;
  return {
    roll: [3.2 * a, 2.4 * a, 3.4 * h],
    pitch: [1, 1, 0],
    squash: beatSquash(film, 0.045),
    left: { raise: -40 - 7 * h, swing: 8 },
    right: { raise: -40 + 7 * h, swing: 8 },
  };
};

/** 张开双臂挡着：k 0～1 从垂着到张开。身子后仰、头抬起来，逐拍抖一下 */
export const openArmsPose = (film: number, k = 1): GolemPose => {
  const a = sway(film), jolt = beatSquash(film, 1, 0.02);
  return mixPose(facePose(film), { roll: [1.6 * a, 1.2 * a, 1.6 * a], pitch: [-3, -4, -9 + 2 * jolt], squash: beatSquash(film, 0.05), left: { raise: 24 - 5 * jolt, swing: 14 }, right: { raise: 24 + 5 * jolt, swing: 14 } }, k);
};

/** 跌坐：靠着左手边的碎块半坐半歪，头垂在胸前，手摊着。wake 0～1 是头慢慢抬起来一点 */
export const fallenPose = (film: number, wake = 0): GolemPose => ({
  tilt: [-5, 24],
  roll: [0, 9, 15 - 8 * wake],
  pitch: [3, 9, 17 - 15 * wake],
  headYaw: 6 - 14 * wake,
  squash: -0.03 + beatSquash(film, 0.006),
  left: { raise: -16, swing: 26 },
  right: { raise: -66, swing: 0, fore: 22 },
});

/** 探手：整只往前俯下去，右手从垂着伸到身前够地上的东西，k 0～1，手稍稍发抖（拍子上） */
export const reachPose = (film: number, k = 1): GolemPose => ({
  tilt: [40 * k, 0],
  pitch: [2 * k, 8 * k, -4 * k],
  headYaw: -6 * k,
  squash: beatSquash(film, 0.012),
  left: { raise: hang, swing: 6 },
  right: mixArm({ raise: hang, swing: 0 }, { raise: 6 + 1.5 * beatSquash(film, 1), swing: 80 }, easeInOutSine(k)),
});

/** 咬：bites 是每一口落在全片第几秒。先仰头，落点上猛一低头再弹回来 */
export const bitePose = (film: number, bites: readonly number[]): GolemPose => {
  let chomp = 0, wind = 0;
  for (const at of bites) {
    chomp += hitPulse(film, at, 0.16);
    wind = Math.max(wind, smoothstep(at - 0.3, at - 0.06, film) * (film < at ? 1 : 0) * (1 - smoothstep(at - 0.06, at, film)));
  }
  return {
    pitch: [2 + 2 * chomp, 3 + 4 * chomp, -9 * wind + 15 * chomp],
    squash: -0.05 * chomp,
    left: { raise: -14 + 10 * wind, swing: 74 },
    right: { raise: -14 + 10 * wind, swing: 74 },
  };
};

/** 甩雪球：release 是脱手那一刻（全片秒）。前 0.4 秒往后蓄，0.12 秒甩出去，手在外面停 0.24 秒再收回来。用它的右手 */
export const throwPose = (film: number, release: number): GolemPose => {
  const t = film - release;
  const wind = easeInOutSine(smoothstep(-0.5, -0.12, t)), swing = easeInCubic(clamp01((t + 0.12) / 0.12)), settle = easeOutCubic(clamp01((t - 0.24) / 0.6));
  const back: StickArm = { raise: 48, swing: -72 }, out: StickArm = { raise: 36, swing: 50 }, down: StickArm = { raise: -46, swing: 30 };
  const right = t < -0.12 ? mixArm({ raise: hang, swing: 0 }, back, wind) : t < 0.24 ? mixArm(back, out, swing) : mixArm(out, down, settle);
  const lean = t < -0.12 ? -7 * wind : lerp(-7, 15, swing) * (1 - 0.7 * settle);
  const twist = t < -0.12 ? -24 * wind : lerp(-24, 26, swing) * (1 - 0.75 * settle);
  return { pitch: [lean * 0.35, lean * 0.45, lean * 0.4], twist, headYaw: -twist * 0.7, squash: -0.05 * hitPulse(film, release, 0.12), left: { raise: -30 - 12 * wind, swing: 24 * wind - 30 * swing }, right };
};

/** 枝条手的尖在场景哪（雪球从这里脱手、果子拿在这里）。身子前后左右歪的那几度不算，差几厘米 */
export const stickTip = ({ at, yaw }: Stand, pose: GolemPose, side: 'left' | 'right', scale = 1): V3 => {
  const s = side === 'left' ? 1 : -1, { raise, swing, fore = 0 } = pose[side] ?? { raise: hang, swing: 0 };
  const px = scale / 16, long = 10.5 * px, r = rad(raise), w = rad(swing), f = rad(fore);
  const flat = long * Math.cos(r), x = s * flat * Math.cos(w), y0 = -flat * Math.sin(w), z0 = long * Math.sin(r);
  const y = y0 * Math.cos(f) + z0 * Math.sin(f), z = z0 * Math.cos(f) - y0 * Math.sin(f);
  return addV(at, turnToScene(yaw + (pose.twist ?? 0), [s * 4.4 * px + x, y, 19.2 * px + z + (pose.hop ?? 0) * scale]));
};

// ———————— 泰坦 ————————

/** 泰坦上臂、前臂多长（米，1 倍大小） */
export const titanReach = { arm: 12, forearm: 13 } as const;
/** 泰坦的一条胳膊。手的位置、各方向都是场景坐标 */
export type TitanArm = {
  /** 手掌根要到哪 */
  hand: V3;
  /** 肘往哪边拐，不给就往外、往后、往下 */
  elbow?: V3;
  /** 手指朝哪，不给就顺着前臂 */
  point?: V3;
  /** 给了 point 时，手指仍顺着前臂几成 0～1。mixTitan 用，平时不写 */
  loose?: number;
  /** 手心朝哪（手指往这边弯），不给朝身子正前方 */
  palm?: V3;
  /** 三根手指张多开、弯多少，0～1 */
  spread?: number;
  curl?: number;
  /** 三根手指各自再多弯多少，要一根根扣下去时给 */
  dig?: readonly [number, number, number];
};
export type TitanPose = {
  /** 下身、上身是斜着错开的（脚底一直贴地、三节之间不露缝），头是整颗转的 */
  roll?: readonly [number, number, number];
  pitch?: readonly [number, number, number];
  /** 整只绕脚下中心倒：[往前, 往左] 几度。脚会离地，只在脚埋着或出画时用 */
  tilt?: readonly [number, number];
  twist?: number;
  headYaw?: number;
  squash?: number;
  left?: TitanArm;
  right?: TitanArm;
};
/** 泰坦站在哪、面朝哪（度，0 = 朝 −y，90 = 朝 +x） */
export type Stand = { at: V3; yaw: number };

/** 泰坦自己的坐标（+x 左手边、−y 正前方、+z 上，米）→ 场景坐标 */
export const fromTitan = ({ at, yaw }: Stand, local: readonly number[]): V3 => addV(at, turnToScene(yaw, local));
/** 同上，只转方向 */
export const turnToScene = (yaw: number, local: readonly number[]): V3 => {
  const c = Math.cos(rad(yaw)), s = Math.sin(rad(yaw));
  return [local[0]! * c - local[1]! * s, local[0]! * s + local[1]! * c, local[2]!];
};

/** 不给 elbow 时肘往哪拐：往外、往后、往下。s 是 1 左 −1 右 */
export const restElbow = (yaw: number, s: 1 | -1): V3 => unitV(turnToScene(yaw, [s, 0.6, -0.5]));
/** 肩大概在哪（站直时），混姿势时手绕着它走弧线 */
const shoulderOf = (stand: Stand, s: 1 | -1) => fromTitan(stand, [s * 7.6, -0.5, 29.2]);
/** 单位向量从 a 转到 b；k 可以超出 0～1，spare 是两头正好相反时从哪边绕 */
const swingDir = (a: V3, b: V3, k: number, spare: V3): V3 => {
  const { axis, angle } = turnBetween(a, b, crossV(a, spare));
  return spinV(a, axis, angle * k);
};
/** 手指和手心朝哪（两个垂直的单位向量）。没给 point 的顺着前臂，这里拿站直时的肩估一下 */
const handFrame = (arm: TitanArm, stand: Stand, s: 1 | -1) => {
  const front = turnToScene(stand.yaw, [0, -1, 0]), shoulder = shoulderOf(stand, s);
  const { elbow, wrist } = solveArm(shoulder, arm.hand, titanReach.arm, titanReach.forearm, arm.elbow ?? restElbow(stand.yaw, s));
  const point = unitV(arm.point ?? subV(wrist, elbow)), palm = arm.palm ?? front;
  return { point, palm: unitV(across(palm, point), unitV(across([0, 0, -1], point), front)), told: palm };
};
const mixTitanArm = (a: TitanArm | undefined, b: TitanArm | undefined, k: number, stand: Stand, s: 1 | -1): TitanArm | undefined => {
  if (!a || !b) return a ?? b;
  const one = clamp01(k), shoulder = shoulderOf(stand, s), outward = turnToScene(stand.yaw, [s, -0.4, 0]);
  const from = subV(a.hand, shoulder), to = subV(b.hand, shoulder);
  const reach = swingDir(unitV(from), unitV(to), k, outward);
  // 手掌：手指转过去的同时手心跟着转，剩下的拧转匀着给，中途不会翻面
  const f = handFrame(a, stand, s), g = handFrame(b, stand, s), swing = turnBetween(f.point, g.point, f.palm);
  const carried = spinV(f.palm, swing.axis, swing.angle), twist = Math.atan2(dotV(crossV(carried, g.palm), g.point), dotV(carried, g.palm));
  // 冲过头、往回收时手腕只跟一点，拧多了手心会和手指并到一条线上
  const q = clamp(k, -0.1, 1.1), point = spinV(f.point, swing.axis, swing.angle * q), palm = spinV(spinV(f.palm, swing.axis, swing.angle * q), point, twist * q);
  const nudge = addV(scaleV(subV(f.told, f.palm), 1 - one), scaleV(subV(g.told, g.palm), one));
  return {
    hand: addV(shoulder, scaleV(reach, lerp(lengthV(from), lengthV(to), k))),
    elbow: swingDir(unitV(a.elbow ?? restElbow(stand.yaw, s)), unitV(b.elbow ?? restElbow(stand.yaw, s)), one, outward),
    point,
    loose: lerp(a.point ? a.loose ?? 0 : 1, b.point ? b.loose ?? 0 : 1, one),
    palm: addV(palm, nudge),
    spread: clamp01(lerp(a.spread ?? 0.5, b.spread ?? 0.5, k)),
    curl: clamp01(lerp(a.curl ?? 0.3, b.curl ?? 0.3, k)),
    ...(a.dig || b.dig ? { dig: mix3(a.dig, b.dig, k) } : {}),
  };
};
/** 泰坦的两个姿势按比例混：k 0 是 a、1 是 b，负的往反方向收（蓄力）、过 1 冲过头，直接把 slamTo 的值给它。手绕着肩走弧线，不会从身子里穿过去。少一条胳膊的姿势混进来，照另一个的画 */
export const mixTitan = (a: TitanPose, b: TitanPose, k: number, stand: Stand): TitanPose => {
  const left = mixTitanArm(a.left, b.left, k, stand, 1), right = mixTitanArm(a.right, b.right, k, stand, -1);
  return {
    roll: mix3(a.roll, b.roll, k),
    pitch: mix3(a.pitch, b.pitch, k),
    tilt: [lerp(a.tilt?.[0] ?? 0, b.tilt?.[0] ?? 0, k), lerp(a.tilt?.[1] ?? 0, b.tilt?.[1] ?? 0, k)],
    twist: lerp(a.twist ?? 0, b.twist ?? 0, k),
    headYaw: lerp(a.headYaw ?? 0, b.headYaw ?? 0, k),
    squash: lerp(a.squash ?? 0, b.squash ?? 0, k),
    ...(left ? { left } : {}),
    ...(right ? { right } : {}),
  };
};

/** 大块头的摆动：起得晚、甩得快、撞到位，再慢慢晃回来 */
export const heavySway = (film: number, delay = 0, flip = false) => sway(film, { delay, flip, lead: 0.3, overshoot: 0.3 });
/** 踏在拍上的一沉 */
const heavySquash = (film: number) => beatSquash(film, 0.022);

/**
 * 大块头的一下，0 → 1：hit 那一刻到位，之前 windup 秒里越来越快，到位后冲过头 over 再晃两下收住。
 * back 给了就先往反方向收一把（拍前蓄力，值是负的），占 windup 的前六成；配 mixTitan、mixV 用，k 是负的会往反方向走
 */
export const slamTo = (film: number, hit: number, windup = 0.14, over = 0.16, back = 0) => {
  const t = film - hit;
  if (t >= 0) return 1 + over * Math.exp(-7 * t) * Math.sin(t * 19);
  const u = clamp01(1 + t / windup);
  if (back <= 0) return u ** 1.8;
  return u < 0.6 ? -back * easeInOutSine(u / 0.6) : lerp(-back, 1, ((u - 0.6) / 0.4) ** 1.7);
};
export type TitanStep = { /** 全片第几秒打到位 */ at: number; pose: TitanPose; /** 同 slamTo */ windup?: number; over?: number; back?: number };
/** 一串姿势，一个接一个打到位：拍前先往反方向收一把，正拍上到，之后收住等下一个 */
export const titanChain = (film: number, stand: Stand, start: TitanPose, steps: readonly TitanStep[]): TitanPose =>
  steps.reduce((pose, step) => mixTitan(pose, step.pose, slamTo(film, step.at, step.windup ?? 0.26, step.over ?? 0.14, step.back ?? 0.12), stand), start);
/** 使劲绷着时的抖，−1～1，每秒六到九下；乘零点几度用。再快就一帧一跳，看着是画面在闪 */
export const strain = (film: number, seed = 0) => 0.6 * Math.sin(film * 38 + seed * 2.1) + 0.4 * Math.sin(film * 57 + seed * 5.3);
/** 被拽、被撞一下：rise 秒里窜上去，hit 那一刻最大，之后衰减。和 hitPulse 的差别是不会一帧跳过去 */
export const joltAt = (film: number, hit: number, decay = 0.14, rise = 0.06) => (film < hit ? clamp01(1 + (film - hit) / rise) ** 2 : Math.exp(-(film - hit) / decay));
/** 两个姿势点之间 */
export const mixV = (a: readonly number[], b: readonly number[], k: number): V3 => addV(a, scaleV(subV(b, a), k));

/** 站着，胳膊垂着，逐拍左右摆。别的姿势都从它改 */
export const titanIdle = (film: number, stand: Stand, { flip = false, amount = 1 }: { flip?: boolean; amount?: number } = {}): TitanPose => {
  const a = heavySway(film, 0, flip) * amount, h = heavySway(film, 0.09, flip) * amount, g = heavySway(film, 0.16, flip) * amount;
  const hand = (side: 1 | -1): TitanArm => ({
    hand: fromTitan(stand, [side * (14.5 + 1.2 * a * side) + 2.4 * g, -5.5 + 1.2 * g * side, 13.5 + 1.4 * g * side]),
    palm: turnToScene(stand.yaw, [-side * 0.7, -0.7, 0]),
    spread: 0.45,
    curl: 0.35,
  });
  return { roll: [2.1 * a, 1.8 * a, 2.6 * h], pitch: [1.5, 2, 3], squash: heavySquash(film), left: hand(1), right: hand(-1) };
};

/** 亮相：两条胳膊往两边撑开、手指全张，头低下来瞪着脚下的镜头。k 0～1；每拍往外一挣 */
export const titanUnleash = (film: number, stand: Stand, k = 1): TitanPose => {
  const base = titanIdle(film, stand), a = heavySway(film), g = heavySway(film, 0.12), burst = beatPulse(film, 4);
  const arm = (s: 1 | -1): TitanArm => {
    const from = base[s === 1 ? 'left' : 'right']!;
    // 一高一低，跟着身子倒向那边换；高的那只在自己左手边
    const out = fromTitan(stand, [s * (23.5 + 1.2 * burst) + 1.5 * g, -9 - burst, (s === 1 ? 37 : 29) + 1.8 * g * s]);
    return { hand: addV(from.hand, scaleV(subV(out, from.hand), k)), elbow: turnToScene(stand.yaw, [s * 0.35, 0.5, -1]), point: turnToScene(stand.yaw, [s * 0.75, -0.45, 0.75]), palm: turnToScene(stand.yaw, [-s * 0.25, -1, -0.1]), spread: lerp(0.45, 1, k), curl: lerp(0.35, 0.34, k) };
  };
  return { ...base, roll: [2 * a, 1.6 * a, 3 * a], pitch: [2, 3, lerp(3, 13, k)], left: arm(1), right: arm(-1) };
};

/** 一只手举向天，手指朝上张开。k 0～1 */
export const titanRaise = (film: number, stand: Stand, side: 'left' | 'right', k = 1): TitanPose => {
  const base = titanIdle(film, stand), s = side === 'left' ? 1 : -1, g = heavySway(film, 0.12);
  const from = base[side]!, e = easeOutCubic(k);
  const up = fromTitan(stand, [s * (13 + g), -5, 49 + 1.2 * beatSquash(film, 1)]);
  return {
    ...base,
    pitch: [1.5 - 2 * e, 2 - 3 * e, 3 - 9 * e],
    [side]: { ...from, hand: addV(from.hand, scaleV(subV(up, from.hand), e)), elbow: turnToScene(stand.yaw, [s, 0.4, -0.2]), point: turnToScene(stand.yaw, [s * 0.12, -0.12, 1]), palm: turnToScene(stand.yaw, [0, -1, 0.2]), spread: lerp(0.45, 0.85, e), curl: lerp(0.35, 0.12, e) },
  };
};

/** 一只手朝场景里某点推、指出去：胳膊伸直，手掌立起来。k 0～1，target 可以远在够不着的地方 */
export const titanPush = (film: number, stand: Stand, side: 'left' | 'right', target: V3, k = 1): TitanPose => {
  const base = titanIdle(film, stand), s = side === 'left' ? 1 : -1, from = base[side]!;
  const shoulder = fromTitan(stand, [s * 9, 0, 29.5]);
  const dir = unitV(subV(target, shoulder)), thrust = 1 + 0.8 * beatPulse(film, 5);
  const out = addV(shoulder, scaleV(dir, 21 + thrust));
  const local = turnToScene(-stand.yaw, dir);
  return {
    ...base,
    pitch: [1.5 - 5 * local[1]! * k, 2 - 4 * local[1]! * k, 1],
    roll: [base.roll![0] + 4 * local[0]! * k, base.roll![1] + 3 * local[0]! * k, base.roll![2]],
    twist: -s * 12 * k,
    headYaw: s * 6 * k,
    [side]: { hand: addV(from.hand, scaleV(subV(out, from.hand), k)), elbow: turnToScene(stand.yaw, [s * 0.5, 0.3, -0.8]), point: unitV(addV(dir, [0, 0, 0.55])), palm: dir, spread: 0.9, curl: 0.18 },
  };
};

/** 手按在大东西上往前顶：target 是手掌按住的那一点，normal 是那里的表面朝外的方向 */
export const titanPress = (film: number, stand: Stand, side: 'left' | 'right', target: V3, normal: V3, k = 1): TitanPose => {
  const base = titanIdle(film, stand, { amount: 0.5 }), s = side === 'left' ? 1 : -1, from = base[side]!;
  const at = addV(target, scaleV(unitV(normal), 1.6));
  return {
    ...base,
    tilt: [11 * k, 0],
    pitch: [2 * k, 2 * k, 4],
    twist: -s * 16 * k,
    headYaw: s * 10 * k,
    [side]: { hand: addV(from.hand, scaleV(subV(at, from.hand), k)), elbow: turnToScene(stand.yaw, [s * 0.8, 0.2, -0.5]), point: [0, 0, 1], palm: scaleV(unitV(normal), -1), spread: 0.9, curl: 0.3 },
  };
};

/** 抱住一个圆球：center、radius 是球（米）。手绕到球的另一边扣住，身子整个压上去。only 只用哪条胳膊 */
export const titanHold = (film: number, stand: Stand, center: V3, radius: number, only?: 'left' | 'right'): TitanPose => {
  const a = heavySway(film) * 0.35;
  const toBall = unitV([center[0] - stand.at[0], center[1] - stand.at[1], 0]);
  const arm = (s: 1 | -1): TitanArm => {
    const outward = turnToScene(stand.yaw, [s, 0, 0]);
    // 胳膊从自己那侧绕过去，手扣在球的背面，手指再往回弯；两条一高一低
    const grip = unitV(addV(addV(scaleV(outward, 0.62), scaleV(toBall, 0.7)), [0, 0, s * 0.28]));
    return { hand: addV(center, scaleV(grip, radius + 1.2)), elbow: unitV(addV(scaleV(outward, 1), [0, 0, s * 0.5])), point: unitV(addV(addV(scaleV(outward, -0.7), scaleV(toBall, 0.35)), [0, 0, -s * 0.45])), palm: scaleV(grip, -1), spread: 0.9, curl: 0.5 };
  };
  return {
    roll: [a * 2, a * 2, a * 2],
    tilt: [17, 0],
    // 身子往前压，脸仰回来正贴着球
    pitch: [1, 2, -11],
    squash: heavySquash(film) * 0.6,
    ...(only === 'right' ? {} : { left: arm(1) }),
    ...(only === 'left' ? {} : { right: arm(-1) }),
  };
};

/** 往前栽倒：k 0～1，越倒越快。only 只剩哪条胳膊，手往前伸着 */
export const titanFall = (film: number, stand: Stand, k: number, only?: 'left' | 'right'): TitanPose => {
  const base = titanIdle(film, stand, { amount: 1 - k }), e = easeInCubic(k);
  const lean = 40 * e, up = Math.cos(rad(lean)), ahead = Math.sin(rad(lean));
  const arm = (s: 1 | -1): TitanArm => {
    const from = base[s === 1 ? 'left' : 'right']!;
    const out = fromTitan(stand, [s * 9, -(ahead * 30 + 21 * e + 5), up * 30 + 1 - 4 * e]);
    return { ...from, hand: addV(from.hand, scaleV(subV(out, from.hand), smoothstep(0, 0.6, k))), spread: lerp(0.45, 1, k) };
  };
  return { ...base, tilt: [lean, 0], pitch: [1.5, 2, 3 - 14 * e], left: only === 'right' ? undefined : arm(1), right: only === 'left' ? undefined : arm(-1) } as TitanPose;
};

/** 跪撑：一条胳膊撑在地上，身子往那边斜着压。ground 是手掌按的地面点 */
export const titanBrace = (film: number, stand: Stand, side: 'left' | 'right', ground: V3): TitanPose => {
  const s = side === 'left' ? 1 : -1, a = heavySway(film) * 0.3;
  return {
    tilt: [16, s * 11],
    roll: [a, a, s * 4 + a * 2],
    pitch: [1, 2, 6],
    squash: heavySquash(film),
    [side]: { hand: addV(ground, [0, 0, 1.6]), elbow: turnToScene(stand.yaw, [s, 0.5, 0.35]), point: turnToScene(stand.yaw, [s * 0.35, -1, -0.12]), palm: [0, 0, -1], spread: 1, curl: 0.25 },
  };
};
