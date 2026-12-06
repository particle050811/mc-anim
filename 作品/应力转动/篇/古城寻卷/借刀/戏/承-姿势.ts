// 古城借刀第三版承组的关键姿势：李樱（居合架势、闪、矮身、空中旋斩、踩、墙跑、后空翻）、黄叛（飞踢、坑里拧身抡弓、挨抽、空中翻、仰面铲地、埋在碎墙里挣）、刘心忠（召唤、甩炮、炸自己）。纯数据。
// 关节约定同 动作/姿势库.ts 文件头；招式节奏照 Linker 打戏 skill（记忆 fight-choreography.md）。疾跑用 库/角色/疾跑.ts，周期数按路上真实速度积（gaitAlong）。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintCadence } from '@库/角色/疾跑.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { bump, mixJoints, nearAngle, type Joints, type PoseKey } from '../动作/关键帧.ts';
import { full, placePose, poses, type Pose } from '../动作/姿势库.ts';
import { arcFromPoints, type SlashArc } from '@库/特效/拔刀剑剑技/斩击弧状态.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';

/** 李樱的几个架势 */
export const liPoses = {
  /** 松着的居合架势：右手虚扣左腰刀柄、左手按鞘（两手往里收多少同 姿势库 poses.iaiReady 的说明） */
  iaiLoose: { pitch: -10, headPitch: 8, legR: 18, kneeR: 24, legL: -14, kneeL: 18, legRRoll: -6, legLRoll: -8, armR: 26, armRRoll: 18, elbowR: 70, armL: 10, armLRoll: 6, elbowL: 56, twist: 18, headYaw: -14 },
  /** 侧身闪：重心甩到一边、两臂张开 */
  dodge: { pitch: -16, headPitch: 14, legR: -24, kneeR: 34, legL: 34, kneeL: 46, legLRoll: -18, legRRoll: -8, armR: 30, armRRoll: -46, elbowR: 30, armL: 36, armLRoll: -50, elbowL: 30, twist: 30, headYaw: -30 },
  /** 矮身躲过头顶那一下：深蹲、抬眼（左小腿立着撑地：小腿往后平躺就成了跪，膝盖插进地） */
  duck: { pitch: -38, headPitch: 34, legR: 96, kneeR: 138, legL: 90, kneeL: 120, legLRoll: -14, legRRoll: -10, armR: 34, armRRoll: 12, elbowR: 76, armL: 40, armLRoll: 12, elbowL: 60, twist: 10 },
  /** 起跳前压低 */
  crouch: { pitch: -30, headPitch: 30, legR: 70, kneeR: 116, legL: 54, kneeL: 104, armR: 18, armRRoll: 18, elbowR: 74, armL: -20, armLRoll: 10, elbowL: 30, twist: 24 },
  /** 空中收腿 */
  tuck: { ...poses.tuck, ground: 0 },
  /** 空中舒展（跳出去） */
  spread: { ...poses.airSpread, ground: 0 },
  /** 落地卸力 */
  land: poses.heroLand,
  /** 踩恼鬼背：右腿往下蹬直、左腿收 */
  stamp: { pitch: 6, headPitch: -26, legR: -6, kneeR: 4, legL: 84, kneeL: 116, armR: 70, armRRoll: -30, elbowR: 16, armL: 60, armLRoll: -40, elbowL: 20, ground: 0 },
  /** 墙跑一步（脸朝墙、膝抬高） */
  wallStep: { pitch: 4, headPitch: 22, legR: 96, kneeR: 110, legL: -10, kneeL: 30, armR: -40, armRRoll: 6, elbowR: 30, armL: 50, armLRoll: 6, elbowL: 40, ground: 0 },
  /** 后空翻（团身，翻转角另给）：上身略往前卷去抱膝，膝封在 110° 以内、两膝分开（方块腿的膝一过 110° 小腿就埋进大腿；真人空中几乎从不两腿团紧，docs/方块人姿势.md） */
  flipTuck: { pitch: -14, headPitch: 12, legR: 124, kneeR: 104, legL: 116, kneeL: 108, legRRoll: -8, legLRoll: -8, armR: 52, armRRoll: 10, elbowR: 102, armL: 60, armLRoll: 14, elbowL: 96, ground: 0 },
  /** 甩刀（血振）：刀往右下一甩 */
  chiburi: { pitch: -12, headPitch: 6, twist: -30, armR: 60, armRRoll: -36, elbowR: 6, armRYaw: -40, armL: 20, armLRoll: 12, elbowL: 60, legR: 26, kneeR: 34, legL: -18, kneeL: 22 },
  /** 收刀入鞘：右手把刀送回左腰 */
  noto: { pitch: -8, headPitch: 4, twist: 26, armR: 40, armRRoll: 18, elbowR: 64, armL: 14, armLRoll: 6, elbowL: 60, legR: 22, kneeR: 28, legL: -14, kneeL: 18 },
} satisfies Record<string, Pose>;

/** 黄叛（左手持弓）的几个姿势 */
export const hpPoses = {
  /** 飞踢：右腿往前下方蹬直，左腿收，身子后仰，左手拿弓往后摆 */
  flyingKick: { pitch: 22, headPitch: -18, legR: 82, kneeR: 6, legL: 74, kneeL: 132, armR: -46, armRRoll: -20, elbowR: 20, armL: 36, armLRoll: -36, elbowL: 20, ground: 0, twist: -10 },
  /** 一脚踢进地里：蹲在坑里 */
  craterCrouch: { pitch: -34, headPitch: 26, legR: 58, kneeR: 96, legL: -24, kneeL: 92, legLRoll: -14, armR: -24, armRRoll: -30, elbowR: 20, armL: 50, armLRoll: -20, elbowL: 30, twist: 8 },
  /** 拧身反手抡弓（出手末位：左臂平着甩到身体左后方） */
  bowSwing: { pitch: -10, headPitch: 6, legR: 30, kneeR: 40, legL: -10, kneeL: 30, armL: 92, armLRoll: -10, armLYaw: -70, elbowL: 4, armR: 30, armRRoll: -30, elbowR: 40, twist: -46 },
  /** 背上挨了一下：身子往前一折、四肢甩开 */
  hitBack: { pitch: 26, headPitch: 30, legR: -30, kneeR: 50, legL: -30, kneeL: 40, armR: 150, armRRoll: 36, elbowR: 30, armL: 140, armLRoll: 44, elbowL: 20, ground: 0, twist: 30 },
  /** 空中翻滚（翻转角另给） */
  tumble: { ...poses.flail, ground: 0 },
  /** 仰面贴地铲出去：背着地、两腿往前翘、两手往后扒 */
  slideBack: { pitch: 82, headPitch: -40, legR: 20, kneeR: 30, legL: 34, kneeL: 50, armR: 150, armRRoll: 30, elbowR: 20, armL: 160, armLRoll: 36, elbowL: 30, ground: 0, twist: 10 },
  /** 撞进墙：缩成一团 */
  crashCurl: { pitch: 70, headPitch: -30, legR: 100, kneeR: 120, legL: 90, kneeL: 130, armR: 80, armRRoll: 20, elbowR: 110, armL: 90, armLRoll: 30, elbowL: 100, ground: 0, twist: 20 },
  /** 埋在碎块里：侧躺、一只手往外撑 */
  buried: { pitch: 78, headPitch: -20, legR: 30, kneeR: 60, legL: 10, kneeL: 40, armR: 120, armRRoll: 24, elbowR: 40, armL: 60, armLRoll: 20, elbowL: 90, ground: 0, twist: 26 },
} satisfies Record<string, Pose>;

/** 刘心忠的几个姿势（右手拿杖） */
export const liuPoses = {
  watch: { ...poses.castForward, pitch: -8, armR: 64 },
  summonRaise: poses.castRaise,
  summonThrust: { ...poses.castForward, armR: 104, pitch: -14, twist: 26 },
  lobWind: poses.lobWind,
  lobRelease: poses.lobRelease,
  flinch: { ...poses.recoil, pitch: 10, ground: 1, legR: 20, kneeR: 30, legL: -10, kneeL: 24 },
  tense: poses.tense,
  castDown: poses.castDown,
} satisfies Record<string, Pose>;

/** 沿一条路疾跑：按路上的水平速度积步频（∫sprintCadence），t 秒时的周期数、速度交给 sprintPose，脚才钉得住地。t0～t1 外夹在两头 */
export const gaitAlong = (at: (t: number) => V3, t0: number, t1: number) => {
  const dt = 1 / 240;
  const n = Math.max(1, Math.ceil((t1 - t0) / dt));
  const speed = (t: number) => {
    const [p, q] = [at(t - dt / 2), at(t + dt / 2)];
    return Math.hypot(q[0] - p[0], q[1] - p[1]) / dt;
  };
  const v = Array.from({ length: n + 1 }, (_, i) => speed(t0 + i * dt));
  const cyc = [0];
  for (let i = 1; i <= n; i++) cyc.push(cyc[i - 1] + 0.5 * (sprintCadence(v[i - 1]) + sprintCadence(v[i])) * dt);
  return (t: number) => {
    const u = Math.min(n, Math.max(0, (t - t0) / dt));
    const i = Math.min(n - 1, Math.floor(u));
    const k = u - i;
    return { cycles: lerp(cyc[i], cyc[i + 1], k), v: lerp(v[i], v[i + 1], k) };
  };
};

/** 一跳里的姿势：起跳舒展 → 空中收腿 → 落地前伸腿；side 交替左右腿在前 */
export const boundJoints = (u: number, side: 1 | -1, lean = -24): Joints => {
  const stride = 46 * side;
  // 后腿只往后伸 28°：真人蹬地时后腿和上身差不多一条线，髋伸不过 30°（AAOS），伸 46° 加上前倾，后腿几乎平着拖在身后
  const front = 46, back = -28;
  const tuckK = bump(u, 0.15, 0.85) * 0.5;
  const j = full({ pitch: lean, headPitch: -lean - 4, legR: side > 0 ? front : back, kneeR: 30 + 50 * tuckK, legL: side > 0 ? back : front, kneeL: 30 + 60 * (1 - tuckK), armR: -stride * 0.9, armRRoll: 6, elbowR: 30, armL: stride * 0.9, armLRoll: 6, elbowL: 30, ground: 0 });
  return mixJoints(j, full(liPoses.tuck), tuckK * 0.3);
};

/** 一跳：腾空 t0～t1 秒，side 同 boundJoints（左右腿谁在前） */
export type Hop = { t0: number; t1: number; side: 1 | -1 };
/**
 * 一串跳的姿势（boundJoints），接上跳以外的姿势 base：两跳之间落脚不到 shortGap 秒的，上一跳收尾直接接下一跳起手、落脚那一下往下一压：
 * 换腿一半在上一跳最后三成半里、一半在下一跳头三成半里，落脚那两三帧姿势不动（落脚时换腿，腿一帧甩 40～60°、膝一压一弹成一闪，脚也在地上滑）；
 * 从 base 起跳的，腾空头 takeoff 秒里从起跳那一刻的 base 缓过来；落回 base 的，腾空最后 landing 秒里缓到落地那一刻的 base。
 * 只动腾空那几帧和短落脚：着地的帧（砍、磕、站着打的那几下）照 base 原样。不在这些时段给 null。
 * 用户 12-05 要方块人动作像真人：原来跳和跳以外一帧硬切，起跳、落地那一帧腿一下甩 70～110°、膝折 90°（姿势体检）
 */
export const hopJoints = (hops: readonly Hop[], base: (t: number) => Joints, a: number, o: { lean?: number; shortGap?: number; takeoff?: number; landing?: number } = {}): Joints | null => {
  const lean = o.lean ?? -24, shortGap = o.shortGap ?? 0.1, takeoff = o.takeoff ?? 0.08, landing = o.landing ?? 0.08;
  const linked = (i: number) => i + 1 < hops.length && hops[i + 1]!.t0 - hops[i]!.t1 <= shortGap;
  const bound = (h: Hop, t: number) => boundJoints(Math.min(1, Math.max(0, (t - h.t0) / (h.t1 - h.t0))), h.side, lean);
  // 两跳接着跳：换腿那一截（上一跳尾、落脚、下一跳头）
  const reach = (h: Hop) => Math.min(0.07, 0.35 * (h.t1 - h.t0));
  for (let i = 0; i + 1 < hops.length; i++) {
    if (!linked(i)) continue;
    const h = hops[i]!, n = hops[i + 1]!;
    const s = h.t1 - reach(h), e = n.t0 + reach(n);
    if (a <= s || a >= e) continue;
    const down = a < h.t1 ? smoothstep01((a - s) / (h.t1 - s)) : a <= n.t0 ? 1 : 1 - smoothstep01((a - n.t0) / (e - n.t0));
    const k = a < h.t1 ? 0.5 * down : a <= n.t0 ? 0.5 : 1 - 0.5 * down;
    return mixJoints(mixJoints(bound(h, a), bound(n, a), k), full({ ...liPoses.crouch, pitch: -40 }), 0.3 * down);
  }
  for (let i = 0; i < hops.length; i++) {
    const h = hops[i]!;
    if (!(a > h.t0 && a < h.t1)) continue;
    let j = bound(h, a);
    if (!(i > 0 && linked(i - 1))) j = mixJoints(base(h.t0), j, smoothstep01(Math.min(1, (a - h.t0) / Math.min(takeoff, 0.45 * (h.t1 - h.t0)))));
    if (!linked(i)) j = mixJoints(j, base(h.t1), smoothstep01(Math.max(0, 1 - (h.t1 - a) / Math.min(landing, 0.45 * (h.t1 - h.t0)))));
    return j;
  }
  return null;
};

const D2R = Math.PI / 180;

/** 一刀的斩击弧：刀尖在出手、中间、收刀三刻的位置定一道（同 核对/剑技/画面.tsx 的 builtOf：半径 × 1.3、至少 1.4 格，弧头扫的时间 = 出手到收刀）；
 *  lifeSec 起扫到淡完（故事秒，同 斩击弧状态.ts 的 lifeSec，不给照它默认 0.32）：赶在切镜前淡完的给 */
export const strikeArc = (at: (t: number) => { pose: FigurePose; blade: { angle: number; side: number } }, from: number, to: number, o: { intensity: number; seed: number; lifeSec?: number }): SlashArc => {
  const tip = (t: number) => {
    const st = at(t);
    return bladePoints(st.pose, st.blade).tip;
  };
  return arcFromPoints(from, tip(from), tip((from + to) / 2), tip(to), { radiusScale: 1.3, minRadius: 1.4, sweepSec: to - from, intensity: o.intensity, seed: o.seed, ...(o.lifeSec !== undefined ? { lifeSec: o.lifeSec } : {}) });
};

/** 姿势库的斩、磕（slashHorizontal、slashRising、slashDown、parryDown…）刀扫过去的那几帧：第 2 个键起手扫、第 3 个键扫完 */
export const strikeWindow = (m: { keys: readonly PoseKey[] }): [number, number] => [m.keys[1].t, m.keys[2].t];

/**
 * 方盒腿少插进地：骨架.tsx 的 hipHeight 只让脚底中心贴地，弯着腿时膝盖、斜着的腿方盒下角（腿厚 4 像素）会插进地 0.1～0.2 格。
 * 按大腿、小腿的方盒下角和膝盖算这一刻插进去多深 P，把 loc 抬 P − 0.08（最多 0.09）：插进去、脚底中心离地都不到 0.1 格（碰撞体检两边的门槛）。
 * 躺着、翻着（前倾超过 50°）不管：那时贴地的是身子
 */
export const liftFeet = (pose: FigurePose, height = 1.875): FigurePose => {
  const pitch = ((((pose.pitch + 180) % 360) + 360) % 360) - 180;
  if (Math.abs(pitch) > 50) return pose;
  const low = (leg: number, knee: number) => {
    const al = (leg + pose.pitch) * D2R;
    const be = (leg + pose.pitch - knee) * D2R;
    const zK = -6 * Math.cos(al);
    const zF = zK - 6 * Math.cos(be);
    return Math.min(zK - 2 * Math.abs(Math.sin(al)), zK - 2 * Math.abs(Math.sin(be)), zF - 2 * Math.abs(Math.sin(be)));
  };
  const reach = (leg: number, knee: number) => 6 * Math.cos((leg + pose.pitch) * D2R) + 6 * Math.cos((leg + pose.pitch - knee) * D2R);
  const grounded = Math.max(3, reach(pose.legR, pose.kneeR ?? 0), reach(pose.legL, pose.kneeL ?? 0));
  const hip = 12 + (pose.ground ?? 1) * (grounded - 12);
  const lowest = hip + Math.min(low(pose.legR, pose.kneeR ?? 0), low(pose.legL, pose.kneeL ?? 0));
  const lift = Math.min(0.09, (-lowest * height) / 32 - 0.08);
  if (lift <= 0) return pose;
  return { ...pose, loc: [pose.loc[0], pose.loc[1], pose.loc[2] + lift] };
};

/**
 * 段头接上一段末帧：头 dur 秒里关节、朝向从 prev（上一段末帧画出来的姿势）缓到这一段的 cur，位置照 cur（位置由交接站位对齐）。
 * 两段的姿势各自编，切镜那一帧胳膊、头、身子会一下跳（接缝核查出来 6-破墙追击 → 6-拆恼鬼 李樱右臂扭 74°、刘心忠身子转 55°）
 */
export const seamIn = (prev: FigurePose, cur: FigurePose, a: number, dur: number): FigurePose => {
  if (a >= dur) return cur;
  const k = smoothstep01(Math.max(0, a) / dur);
  const rest = (key: string) => (key === 'ground' || key === 'squash' ? 1 : 0);
  const P = prev as unknown as Record<string, unknown>, C = cur as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...cur };
  for (const key of new Set([...Object.keys(P), ...Object.keys(C)])) {
    if (key === 'loc') continue;
    const pv = typeof P[key] === 'number' ? (P[key] as number) : rest(key);
    const cv = typeof C[key] === 'number' ? (C[key] as number) : rest(key);
    out[key] = key === 'yaw' ? lerp(nearAngle(cv, pv), cv, k) : lerp(pv, cv, k);
  }
  return out as unknown as FigurePose;
};

/** 翻滚：在 base 上叠一个绕髋的翻转角（度，正 = 往后翻） */
export const withFlip = (pose: FigurePose, deg: number): FigurePose => ({ ...pose, pitch: pose.pitch + deg });

/** 躺地时脚底放哪：髋离地 hipUp 格（腾空的骨架髋在脚底上方 0.70 格），身子贴地 */
export const lyingLoc = (hip: V3, hipUp = 0.24): V3 => [hip[0], hip[1], hip[2] - 0.7 + hipUp];
/** 一个姿势放到脚底 loc、朝 yaw，再叠加 squash */
export const placeSquash = (pose: Pose, loc: V3, yaw: number, squash = 1): FigurePose => ({ ...placePose(pose, loc, yaw), squash });
export const lerpAngle = (a: number, b: number, k: number) => lerp(a, b, k);
