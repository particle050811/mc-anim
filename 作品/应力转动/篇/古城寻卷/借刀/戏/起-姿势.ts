// 起组的占位姿势：照 起-走位.ts 的 Act 出 FigurePose（跑、腾空、空翻、落地、翻滚、刹、撞墙）。纯函数。
// 现在用 姿势库.ts、库/角色/跑步.ts 的 runPoseAt、古城戏.ts 的 flightPose 拼；第二阶段「人物动作」的疾跑、招式做好了只换这里（各段的 // 接：人物动作 指到这里）。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { flightPose, landPoseSec, type Leap } from '../../古城戏台/古城戏.ts';
import { bump, mixJoints, win } from '../动作/关键帧.ts';
import { full, placePose, poses } from '../动作/姿势库.ts';
import type { Track } from './起-走位.ts';

/** 腾空那一段换成 古城戏.ts 的 Leap（只给 flightPose 挑姿势用，位置照轨上的） */
const asLeap = (tr: Track, t: number): Leap => {
  const l = tr.legAt(t);
  const p0 = l.at(l.t0), p1 = l.at(l.t1);
  let tUp = 0, top = -1e9;
  for (let k = 0; k <= 40; k++) {
    const x = l.t0 + ((l.t1 - l.t0) * k) / 40;
    const z = l.at(x)[2];
    if (z > top) [top, tUp] = [z, x - l.t0];
  }
  return { p0, p1, top, f0: l.t0, T: l.t1 - l.t0, tUp, f1: l.t1, yaw: tr.yaw(t) };
};

export type MoverOpts = {
  /** 落地前往脚下垫羊毛（右手往下一挥） */
  place?: boolean;
  /** 落地缓冲压多久（秒），默认 0.22 */
  landLen?: number;
  /** 跑的步态起点（周期数），两个人别同步 */
  phase0?: number;
  /** 刘心忠拿杖：右臂摆幅压一半 */
  armRScale?: number;
  /** 追兵（黄叛、刘心忠）：腿是整根，膝角清零（见 wholeLegs） */
  wholeLegs?: boolean;
};

/**
 * 追兵的腿是整根（追兵.tsx 只填 legR、legL，没有小腿）：骨架照膝角把髋放低，直腿就插进地里（碰撞体检量出来 0.2～3 格）。
 * 膝角清零，髋高照直腿算；腿本来就不弯，画出来不变，只是不再陷地
 */
export const wholeLegs = <P extends { kneeR?: number; kneeL?: number }>(p: P): P => ({ ...p, kneeR: 0, kneeL: 0 });
/** 李樱落地缓冲压到底时小腿方盒的角比脚底低 0.11 格：缓冲那几帧整个人抬 0.04 */
const LAND_LIFT = 0.04;

const moverPoseRaw = (tr: Track, t: number, o: MoverOpts): FigurePose => {
  const l = tr.legAt(t);
  const loc = tr.at(t);
  const yaw = tr.yaw(t);
  const u = tr.progress(t);
  switch (l.act) {
    case 'run': {
      // 接：人物动作：疾跑（压身子、甩臂、步子大；现在是 runPoseAt 的占位）
      const v = Math.max(3, tr.hSpeed(t));
      return runPoseAt(loc, yaw, (o.phase0 ?? 0) + tr.cycles(t), v);
    }
    case 'crash': {
      // 接：人物动作：肩撞（侧身、左肩在前、两臂收紧顶出去）
      const v = Math.max(3, tr.hSpeed(t));
      const run = runPoseAt(loc, yaw, (o.phase0 ?? 0) + tr.cycles(t), v);
      return { ...mixJoints(run, full(poses.shoulderCharge), 0.85), loc, yaw: yaw + 20 };
    }
    case 'air':
      // 接：人物动作：跳（蹬直 → 收腿 → 舒展 → 伸腿找落点；现在是 flightPose 的占位）
      return { ...flightPose(asLeap(tr, t), t, { place: o.place ?? false, armRScale: o.armRScale ?? 1 }), loc, yaw };
    case 'flip': {
      // 接：人物动作：前空翻（团身绕髋翻一整圈）
      const spin = smoothstep01(win(u, 0.12, 0.88));
      const j = mixJoints(full(poses.airSpread), full(poses.tuck), bump(u, 0.05, 0.95));
      return { ...placePose(j, loc, yaw), pitch: -360 * spin + lerp(-20, 10, u), ground: u < 0.08 || u > 0.92 ? 1 : 0 };
    }
    case 'fall': {
      const j = full({ ...poses.airSpread, headPitch: -40, pitch: -8 });
      return { ...placePose(j, loc, yaw), ground: 0 };
    }
    case 'land':
      // 接：人物动作：落地缓冲（压低、单手按地）
      return { ...landPoseSec(loc, yaw, t - l.t0, Math.max(o.landLen ?? 0.22, l.t1 - l.t0), 0.35), loc: o.wholeLegs ? loc : [loc[0], loc[1], loc[2] + LAND_LIFT] };
    case 'roll': {
      // 接：人物动作：落地前滚翻（团身、肩先着地、绕一圈起来）；现在是绕髋转一圈的团身（翻到头朝下时髋离地 0.8 米，头才不插进地里）
      const spin = smoothstep01(u);
      const j = mixJoints(full(poses.tuck), full({ ...poses.dash, ground: 1 }), smoothstep01(win(u, 0.8, 1)));
      const low = bump(u, 0, 1);
      return { ...placePose(j, [loc[0], loc[1], loc[2] + 0.05 * low], yaw), pitch: -360 * spin, squash: lerp(1, 0.62, low), ground: u > 0.92 ? 1 : 0 };
    }
    case 'skid': {
      // 接：人物动作：急刹（身子后仰、前脚蹬出去滑，手按地）
      const j = full({ pitch: 18, headPitch: -6, legR: 62, kneeR: 12, legL: -20, kneeL: 70, armR: 30, armRRoll: -30, elbowR: 20, armL: -40, armLRoll: -20, elbowL: 10, twist: 10, squash: 0.92 });
      return { ...placePose(mixJoints(j, full(poses.tense), smoothstep01(win(u, 0.7, 1))), loc, yaw) };
    }
    case 'stand':
      return placePose(poses.tense, loc, yaw);
  }
};

/** 轨上 t 这一刻的姿势（站着那几段由各段自己给，这里给一个绷着的站姿） */
export const moverPose = (tr: Track, t: number, o: MoverOpts = {}): FigurePose => {
  const p = moverPoseRaw(tr, t, o);
  return o.wholeLegs ? wholeLegs(p) : p;
};
/** 追兵的状态函数套一层 wholeLegs（戏里 beat.huangPan、beat.liuXinzhong 用） */
export const pursuer = <S extends { pose: FigurePose }>(f: (t: number) => S) => (t: number): S => {
  const st = f(t);
  return { ...st, pose: wholeLegs(st.pose) };
};
