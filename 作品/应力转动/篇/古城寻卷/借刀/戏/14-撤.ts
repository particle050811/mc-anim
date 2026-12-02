// 7-撤（合 3）：沟还冒着烟，监守者直起身子，转过头朝墙头嗅（原版嗅：认人靠气味）。刘心忠一把拽上黄叛「走！」，两人沿墙顶往东飞跑——
//   墙顶是石头，跑起来的振动传下去，它冲着那边吼（原版吼叫 4.2 秒），可人已经跑没了。
//   剪到城心东院竖井底（两人来时砸下来的地方，6-追兵落城）：刘心忠杖头朝下往两人脚下砸一发迫击炮，借爆炸把两人一起崩上竖井（6-迫击炮 那招）；
//   井边两只感测体被爆炸的振动点亮，离尖啸体都超过 8 格，没有再叫。古城又静下来（接 7-回城报告）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, bump, dist3, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, trackShot } from '../动作/镜头.ts';
import { cellMid, spots } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import * as b13 from './13-报丧.ts';
import type { Beat, BlockPos, HitStop, HuangPanState, LiuState, LiYingState, MortarState, WardenState } from './类型.ts';

const key = '7-撤';
const SEC = 8;
const w13 = b13.wardenAt(b13.endA);
const W = w13.p;
const wYaw13 = w13.yaw - 180;
const hp13 = b13.huangPanAt(b13.endA).pose;
const liu13 = b13.liuAt(b13.endA).pose;
const hpTop = hp13.loc as V3;
const liuTop = liu13.loc as V3;
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;

// ---------- 时刻 ----------
const sniffA = 0.2; // 转头朝墙头嗅
const goA = 1.3; // 「走！」
const hpRunA = 1.55;
const liuRunA = 1.7;
const roarA = 2.2; // 墙顶的脚步振动传到它，冲着那边吼
const shaftA = 5.4; // 剪到竖井底
const castA = 5.55;
const blastA = 5.85;
const stops: HitStop[] = [{ t: blastA, hold: 0.06 }];
export const endA = SEC - 0.06;

// ---------- 墙顶往东跑：贴着墙沿那一排（z 214 一排是整的，垛口在 z 213） ----------
const RUN_V = 11;
const runTrack = (from: V3, t0: number, toX: number) => {
  const accel: V3 = add3(from, [1.2, 0, 0]);
  const to: V3 = [toX + 720, from[1], from[2]];
  return moveTrack([lineMove(from, accel, t0, t0 + 0.3, 'in'), lineMove(accel, to, t0 + 0.3, t0 + 0.3 + dist3(accel, to) / RUN_V, 'linear')]);
};
const hpRun = runTrack(hpTop, hpRunA, -838);
const liuRun = runTrack(liuTop, liuRunA, -840);
const east = yawFromTo([0, 0, 0], [1, 0, 0]);

// ---------- 竖井底：两人站在来时落地的地方（6-追兵落城） ----------
const hpShaft = G4(-709.6, -50, 240.8);
const liuShaft = G4(-708.65, -50, 239.45);
const blastAt = G4(-709.15, -50.35, 240.1);
const ceilingZ = G4(-710, -6, 240)[2];
/** 崩上去：初速 28 米/秒往上，慢慢减到 20 米/秒；井口（y −6）以上不画 */
const upZ = (feetZ: number, a: number) => {
  const s = Math.max(0, a - blastA - 0.02);
  return feetZ + 28 * s - 2 * s * s;
};

// ---------- 监守者 ----------
const faceTop = nearAngle(wYaw13, yawFromTo(W, topMid));
const faceEast = nearAngle(faceTop, yawFromTo(W, add3(topMid, [8, 0, 0])));
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  if (a >= sniffA && a < roarA) anims.嗅 = a - sniffA;
  if (a >= roarA) anims.吼叫 = a - roarA;
  const yaw = a < roarA ? lerp(wYaw13, faceTop, smoothstep01(win(a, 0, 0.9))) : lerp(faceTop, faceEast, smoothstep01(win(a, roarA - 0.2, roarA + 0.5)));
  // 头往墙头上仰（headPitch 照原版：正 = 低头，最多仰 40°）
  const look = smoothstep01(win(a, 0, 0.8));
  return {
    p: W,
    yaw: yaw + 180,
    sec: storyAt(key, a),
    anims,
    headPitch: lerp(w13.headPitch ?? 0, -36, look),
    headYaw: lerp(w13.headYaw ?? 0, 0, look),
    tendril: Math.max(bump(a, 1.6, 2.4), bump(a, 0.1, 0.7) * 0.6),
    heartbeatTicks: 10,
  };
};

// ---------- 两个追兵 ----------
const shaftPose = (feet: V3, yaw: number, a: number, delay: number) => {
  if (a < blastA) return placePose(poses.tense, feet, yaw);
  const p: V3 = [feet[0], feet[1], upZ(feet[2], a - delay)];
  const k = a - blastA;
  return { ...placePose(k < 0.5 ? poses.flail : poses.tuck, p, yaw + 90 * k), ground: 0 };
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a >= shaftA) {
    const pose = shaftPose(hpShaft, 20, a, 0.02);
    return { pose, bowPull: 0, hidden: pose.loc[2] > ceilingZ, hurt: a > blastA && a < blastA + 0.25 };
  }
  if (a < hpRunA) {
    // 它转过头来：一僵，眼睛跟着它的头
    const freeze = smoothstep01(win(a, 0.25, 0.6));
    return { pose: { ...hp13, headPitch: lerp(hp13.headPitch ?? 0, -26, freeze), pitch: lerp(hp13.pitch ?? 0, -4, freeze) }, bowPull: 0 };
  }
  const turn = smoothstep01(win(a, hpRunA - 0.15, hpRunA + 0.15));
  const yaw = lerp(hp13.yaw ?? 0, nearAngle(hp13.yaw ?? 0, east), turn);
  return { pose: runPoseAt(hpRun.at(a), yaw, (a - hpRunA) * 2.4, Math.min(RUN_V, (a - hpRunA) * 30)), bowPull: 0 };
};
const liuTalk = poseTrack([
  { t: 0, pose: { ...poses.tense, pitch: -14, headPitch: -38 } },
  { t: 0.45, pose: { ...poses.tense, pitch: -4, headPitch: -24 }, ease: 'out' },
  { t: goA - 0.1, pose: { ...poses.tense, pitch: -2, headPitch: -18, armR: 40, armRRoll: -30 }, ease: 'inOut' },
  { t: goA + 0.15, pose: { ...poses.tense, pitch: -10, headPitch: -6, twist: 30, armR: 70, armRRoll: -50, elbowR: 20 }, ease: 'out' },
]);
export const liuAt = (a: number): LiuState => {
  if (a >= shaftA) {
    // 杖头朝下对着两人脚下，炸开就崩上去
    if (a < blastA) {
      const k = win(a, castA, blastA);
      const pose = k <= 0 ? placePose(poses.tense, liuShaft, -30) : { ...placePose(poses.castDown, liuShaft, -30), pitch: lerp(-30, -40, k) };
      return { pose };
    }
    const pose = shaftPose(liuShaft, -30, a, 0);
    return { pose, hidden: pose.loc[2] > ceilingZ, hurt: a < blastA + 0.25 };
  }
  if (a < liuRunA) {
    const p = liuTalk(a);
    // 喊「走！」时扭头朝黄叛
    const toHp = nearAngle(0, yawFromTo(liuTop, hpTop) - (liu13.yaw ?? 0));
    return { pose: { ...placePose(p, liuTop, liu13.yaw), headYaw: toHp * 0.6 * smoothstep01(win(a, goA - 0.3, goA)) } };
  }
  const turn = smoothstep01(win(a, liuRunA - 0.15, liuRunA + 0.15));
  const yaw = lerp(liu13.yaw ?? 0, nearAngle(liu13.yaw ?? 0, east), turn);
  return { pose: runPoseAt(liuRun.at(a), yaw, (a - liuRunA) * 2.4, Math.min(RUN_V, (a - liuRunA) * 30)) };
};

// ---------- 迫击炮：杖头冒出来往脚下一砸 ----------
const mortarsAt = (a: number): MortarState[] =>
  a >= blastA - 0.18 && a < blastA ? [{ at: lerpV(add3(liuShaft, [0.3, 0.3, 1.2]), blastAt, win(a, blastA - 0.18, blastA)) as V3, vel: [0, 0, -8] }] : [];

// ---------- 振动：爆炸点亮井边两只感测体（离尖啸体都超过 8 格，不叫） ----------
const shaftSensors: BlockPos[] = [spots.shaft.sensor, [-707, -50, 239]];
const pulses = shaftSensors.map((sensor) => ({ t: blastA + Math.floor(dist3(blastAt, cellMid(sensor))) / 20, sensor, source: blastAt }));

const hidden: LiYingState = { pose: placePose(poses.rest, G4(-866.3, -51, 218.1)), blade: sheathed, hidden: true };
export const times = { sniffA, goA, roarA, shaftA, blastA, endA };
const runMid = (a: number) => lerpV(hpRun.at(a), liuRun.at(a), 0.5) as V3;
const wHead = add3(W, [0, 0, 2.6]);
/** 朝向（度，yawToward 的约定）→ 水平单位向量 */
const facing = (yaw: number): V3 => [-Math.sin((yaw * Math.PI) / 180), Math.cos((yaw * Math.PI) / 180), 0];
const toTop = norm3([topMid[0] - W[0], topMid[1] - W[1], 0]);
export const beat: Beat = {
  key,
  liYing: () => hidden,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  mortars: mortarsAt,
  stops,
  pulses,
  lines: [{ id: '7-刘心忠-走', t: goA, who: '刘心忠' }],
  hits: [{ t: blastA, at: blastAt, kind: 'explosion', strength: 1.8 }],
  breaks: [{ t: blastA, kind: 'sphere', center: blastAt, radius: 1.3, seed: 141, smoke: 0.8 }],
  shots: [
    // 嗅：它右后方贴地往上看：它直起身子，头慢慢转向墙头，朝两个人那边嗅
    { name: '嗅', t0: 0, t1: goA - 0.05, cam: dollyShot(0, goA, { pos: add3(W, add3(scale3(toTop, -3.2), [1.6, 0, 0.7])), tgt: lerpV(wHead, add3(topMid, [0, 0, 1.4]), 0.45) as V3, lens: 22 }, { pos: add3(W, add3(scale3(toTop, -3.0), [1.4, 0, 0.7])), tgt: lerpV(wHead, add3(topMid, [0, 0, 1.4]), 0.5) as V3, lens: 23 }) },
    // 走：墙头两人东南边齐胸高：刘心忠扭头喊「走！」，两人转身往东（往镜头这边）冲
    { name: '走', t0: goA - 0.05, t1: 2.4, cam: dollyShot(goA - 0.05, 2.4, { pos: G4(-858.6, -44.0, 217.2), tgt: add3(topMid, [0, 0, 1.2]), lens: 28 }, { pos: G4(-858.4, -44.1, 217.0), tgt: add3(lerpV(topMid, G4(-858.6, -45, 214.4), 0.4) as V3, [0, 0, 1.1]), lens: 26 }) },
    // 跑：南边墙头那么高侧跟，两人沿墙沿往东飞跑（画面里往右）
    { name: '跑', t0: 2.4, t1: 3.6, cam: trackShot(runMid, [0, -4.6, 0.6], [0.8, 0, 0.9], 24, 0.06) },
    // 吼：它正面略低：冲着墙头那边张嘴吼，旁边那条沟还冒着烟；墙头已经空了
    { name: '吼', t0: 3.6, t1: shaftA, cam: dollyShot(3.6, shaftA, { pos: add3(W, add3(scale3(facing(faceEast), 4.2), [0, 0, 1.0])), tgt: add3(W, [0, 0, 2.2]), lens: 24 }, { pos: add3(W, add3(scale3(facing(faceEast), 3.8), [0, 0, 1.0])), tgt: add3(W, [0, 0, 2.3]), lens: 25 }) },
    // 井：城心东院竖井底，北边留空的那条走廊里正对两人（同 6-追兵落城 的落地机位）：刘心忠杖头朝下一砸，炸开，两人被崩上竖井，镜头往上甩跟着；井边感测体亮了
    { name: '井', t0: shaftA, t1: 99, cam: (a) => {
      const whip = smoothstep01(win(a, blastA + 0.05, blastA + 0.45));
      return { pos: G4(-709.6, -48.9, 236.9), tgt: G4(lerp(-709.2, -709.9, whip), lerp(-49.0, -27, whip), lerp(240.1, 240.6, whip)), lens: 22 };
    } },
  ],
};
