// 起组的姿势：照 起-走位.ts 每一段的 Act（和 style）出 FigurePose。疾跑用 库/角色/疾跑.ts，腾空、落地（卸力、超级英雄落地）、前滚翻、急刹用 借刀/动作/跑跳.ts，
// 刘心忠的火箭跳用 招式-刘心忠.ts 的 rocketJump。两段交界处 5 帧混过去（落地卸力那一招在下一段开头接着走、混出去）。纯函数。
// 着地的姿势都过 库/角色/着地.ts 的 onGround（深蹲时小腿方盒的角不插进地里）；追兵四肢弯膝弯肘（追兵.tsx jointed），和李樱同一套。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { sprintPose } from '@库/角色/疾跑.ts';
import { onGround } from '@库/角色/着地.ts';
import { clamp, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { bump, lerpV, mixJoints, nearAngle, win } from '../动作/关键帧.ts';
import { airPoses, landAbsorb, landHero, landRoll, skidStop } from '../动作/跑跳.ts';
import { applyMove, f, settles, type Move } from '../动作/招式.ts';
import { rocketJump } from '../动作/招式-刘心忠.ts';
import { full, placePose, poses } from '../动作/姿势库.ts';
import type { Leg, Track } from './起-走位.ts';

export type MoverOpts = {
  /** 落地前往脚下垫羊毛（右手往前下方一挥）：李樱 */
  place?: boolean;
  /** 步态起点（周期数），两个人别同步 */
  phase0?: number;
  /** 刘心忠拿杖：右臂摆幅压到几成 */
  armRScale?: number;
  /** 身高（格）：李樱、黄叛 1.875（默认），刘心忠 1.95 */
  height?: number;
  /** 疾跑的冲劲（疾跑.ts 的 burst：多压 12°、腾空高一半），0～1 */
  burst?: number;
};

const BLEND = f(5);
const moves = new WeakMap<Leg, Map<string, Move>>();
/** 每一段要用的招式只拼一次 */
const moveOf = (l: Leg, kind: string, make: () => Move): Move => {
  let m = moves.get(l);
  if (!m) moves.set(l, (m = new Map()));
  let mv = m.get(kind);
  if (!mv) m.set(kind, (mv = make()));
  return mv;
};

/** 落地前往脚下甩一块羊毛：落地前 0.28～0.06 秒右手往前下方一挥，头低下看落点 */
const woolFlick = (p: FigurePose, t: number, land: number): FigurePose => {
  const k = bump(t, land - 0.28, land - 0.06);
  if (k <= 0) return p;
  return { ...p, armR: lerp(p.armR, 28, k), armRRoll: lerp(p.armRRoll, 8, k), elbowR: lerp(p.elbowR ?? 0, 12, k), headPitch: lerp(p.headPitch ?? 0, 30, k) };
};

/** 撑地不到 3 帧（60 帧下）就不屈膝缓冲、不蹬直（疾跑.ts 的 shortStanceSec）：黄叛 36 米/秒撑地只有 1.9 帧，每一落步膝一帧 63° → 9° 一闪、髋一帧甩 50°（姿势体检，用户 12-05 要像真人）。
 *  只动撑地和蹬离那一下的膝、髋，落地那一刻的脚不变：footfalls（脚步特效、声音）不用跟着传 */
const SHORT_STANCE_SEC = 3 / 60;
/** 疾跑（李樱、黄叛、刘心忠都用 sprintPose；刘心忠拿杖的右臂少摆） */
const runPose = (tr: Track, t: number, o: MoverOpts): FigurePose => {
  const v = Math.max(3, tr.hSpeed(t));
  const p = sprintPose(tr.at(t), tr.yaw(t), (o.phase0 ?? 0) + tr.cycles(t), v, { height: o.height ?? 1.875, burst: o.burst ?? 0, shortStanceSec: SHORT_STANCE_SEC });
  return o.armRScale !== undefined ? { ...p, armR: lerp(14, p.armR, o.armRScale) } : p;
};

/** 火箭跳（腾空那一段 l，炸在 l.t0）：之前 8 帧蹲下杖指脚下，炸了笔直崩起、收腿前探；落地前 0.22 秒腿往下探 */
const rocketPose = (tr: Track, l: Leg, t: number, o: MoverOpts): FigurePose => {
  const m = moveOf(l, 'rocket', () => rocketJump(l.t0 - f(8)));
  const tc = clamp(t, l.t0, l.t1);
  const loc = l.at(tc);
  const yaw = tr.yaw(Math.max(tc, l.t0 + 0.02));
  const h = o.height ?? 1.875;
  if (t < l.t0) return onGround(applyMove(placePose(poses.tense, loc, yaw), m, t), loc[2], h);
  const p = applyMove({ ...placePose(full(airPoses.fall), loc, yaw), ground: 0 }, m, t);
  const k = smoothstep01(win(t, l.t1 - 0.22, l.t1));
  return { ...p, ...mixJoints(p, full(airPoses.fall), k), yaw, loc, ground: 0 };
};

const legPose = (tr: Track, i: number, t: number, o: MoverOpts): FigurePose => {
  const l = tr.legs[i]!;
  const next = tr.legs[i + 1];
  const tc = clamp(t, l.t0, l.t1);
  const loc = l.at(tc);
  const yaw = tr.yaw(tc);
  const h = o.height ?? 1.875;
  const T = Math.max(1e-6, l.t1 - l.t0);
  const u = (tc - l.t0) / T;
  switch (l.act) {
    case 'run':
      return runPose(tr, tc, o);
    case 'crash': {
      // 肩撞：腿照疾跑，上身换成左肩在前（胸往右拧 56°，脊柱扭转到 60° 就到头了）、两臂收紧护头；前倾按疾跑的腿换算，腿在世界里不动。
      //   髋不往左偏：前倾 30° 头在髋前 0.4 米，髋一偏头就横出撞线、插进开路胶囊边上没碎的格（碰撞体检量过）
      const run = runPose(tr, tc, o);
      const sc = poses.shoulderCharge;
      const dp = run.pitch - sc.pitch;
      return { ...run, yaw, pitch: sc.pitch, legR: run.legR + dp, legL: run.legL + dp, twist: -56, headPitch: sc.headPitch, headYaw: 40, armR: sc.armR, armRRoll: sc.armRRoll, elbowR: sc.elbowR, armL: sc.armL, armLRoll: sc.armLRoll, elbowL: sc.elbowL };
    }
    case 'air': {
      if (l.style === 'rocket') return rocketPose(tr, l, t, o);
      // 跳远那样一前一后跨着（stride），落地前腿往下探、两手张开（fall）
      const k = smoothstep01(win(tc - l.t0, T - Math.min(0.25, T * 0.45), T));
      const p: FigurePose = { ...placePose(mixJoints(full(airPoses.stride), full(airPoses.fall), k), loc, yaw), ground: 0 };
      return o.place ? woolFlick(p, t, l.t1) : p;
    }
    case 'flip': {
      // 前空翻：团身绕髋翻一整圈，翻完伸腿找落点
      const spin = smoothstep01(win(u, 0.1, 0.85));
      const tuck = smoothstep01(win(u, 0, 0.22)) * (1 - smoothstep01(win(u, 0.72, 0.95)));
      const j = mixJoints(mixJoints(full(airPoses.spread), full(airPoses.fall), smoothstep01(win(u, 0.7, 1))), full(airPoses.tuck), tuck);
      const p: FigurePose = { ...placePose(j, loc, yaw), pitch: -360 * spin + j.pitch, ground: u < 0.06 || u > 0.94 ? 1 : 0 };
      return o.place ? woolFlick(p, t, l.t1) : p;
    }
    case 'land': {
      // 下一段是火箭跳：落地那一下直接接火箭跳的蹲
      if (next?.act === 'air' && next.style === 'rocket' && next.t0 - f(8) <= l.t0 + 0.02) return rocketPose(tr, next, t, o);
      if (l.style === 'hero') {
        const m = moveOf(l, 'hero', () => landHero(l.t0));
        return onGround(applyMove(placePose(poses.tense, loc, yaw), m, t), loc[2], h, settles(m, t));
      }
      const m = moveOf(l, 'absorb', () => landAbsorb(l.t0, { depth: l.style === 'soft' ? 0.5 : 1 }));
      const p = applyMove(placePose(poses.tense, loc, yaw), m, t);
      if (next?.act === 'air' && next.style === 'rocket') {
        // 落地缓冲压一下，再接火箭跳的蹲
        return mixPose(onGround(p, loc[2], h), rocketPose(tr, next, t, o), smoothstep01(win(t, next.t0 - f(8), next.t0 - f(5))));
      }
      return onGround(p, loc[2], h);
    }
    case 'roll': {
      // 前滚翻（跑跳.ts 的 landRoll 30 帧）压到这一段的长度里，路线照轨上的
      const m = moveOf(l, 'roll', () => landRoll(0, { height: h }));
      const p = applyMove(placePose(poses.tense, loc, yaw), m, u * m.end);
      return onGround({ ...p, loc, yaw }, loc[2], h, true);
    }
    case 'skid': {
      const m = moveOf(l, 'skid', () => skidStop(l.t0, { slide: T * 0.7, recover: Math.max(f(10), T * 0.6) }));
      return onGround(applyMove(placePose(poses.tense, loc, yaw), m, t), loc[2], h);
    }
    case 'fall':
      return { ...placePose(full(airPoses.fall), loc, yaw), ground: 0 };
    case 'stand': {
      const p = onGround(placePose(poses.tense, loc, yaw), loc[2], h);
      // 下一段是火箭跳：前 8 帧蹲下、杖指脚下
      if (next?.act === 'air' && next.style === 'rocket' && t >= next.t0 - f(11)) {
        return mixPose(p, rocketPose(tr, next, t, o), smoothstep01(win(t, next.t0 - f(11), next.t0 - f(7))));
      }
      return p;
    }
  }
};

const legIndex = (tr: Track, t: number) => {
  for (let i = tr.legs.length - 1; i >= 0; i--) if (t >= tr.legs[i]!.t0) return i;
  return 0;
};

/** 两个姿势按权混（前倾、朝向取离后一个最近的那一圈，翻完跟头不倒着转回去） */
export const mixPose = (a: FigurePose, b: FigurePose, w: number): FigurePose => {
  if (w >= 1) return b;
  const a2 = { ...a, pitch: nearAngle(b.pitch, a.pitch), yaw: nearAngle(b.yaw ?? 0, a.yaw ?? 0) };
  return { ...b, ...mixJoints(a2, b, w), loc: lerpV(a.loc, b.loc, w) };
};

/**
 * 轨上 t 这一刻的姿势（站着那几段由各段自己给，这里给一个绷着的站姿）。交界处混关节；位置不混（混了身子会落在轨后面再追上来，一帧蹿一米），
 * 只混各自姿势相对自己那段轨的偏移（疾跑髋的起伏、着地贴地抬的高度）
 */
export const moverPose = (tr: Track, t: number, o: MoverOpts = {}): FigurePose => {
  const i = legIndex(tr, t);
  const cur = legPose(tr, i, t, o);
  const l = tr.legs[i]!;
  // 火箭跳那一段从蹲到崩起是 rocketJump 一招连着的（前一段已经在走它的蹲），不另混
  if (i === 0 || t - l.t0 >= BLEND || l.style === 'rocket') return cur;
  const pl = tr.legs[i - 1]!;
  const prev = legPose(tr, i - 1, t, o);
  const w = smoothstep01((t - l.t0) / BLEND);
  const base = l.at(clamp(t, l.t0, l.t1)), pbase = pl.at(clamp(t, pl.t0, pl.t1));
  const off = (p: FigurePose, b: readonly number[]) => [0, 1, 2].map((k) => p.loc[k]! - b[k]!);
  const [oP, oC] = [off(prev, pbase), off(cur, base)];
  return { ...mixPose(prev, cur, w), loc: [0, 1, 2].map((k) => base[k]! + lerp(oP[k]!, oC[k]!, w)) };
};
