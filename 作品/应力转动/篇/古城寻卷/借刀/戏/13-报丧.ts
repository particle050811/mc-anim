// 7-报丧（合 2）：挨了一锤，仇恨换到她身上（Warden.hurt → increaseAngerAt 攻击者），它对着她蓄音爆（原版音爆：弓身 1.7 秒、第 34 刻出手）。
//   她不躲，换出传送石按住（Waystones：按满 32 刻传走），抬头对墙头的两个人说「回去替我报个丧吧。」——第 32 刻她走了，
//   第 34 刻音爆从它胸口打过她刚站的地方（原版从脚底上 1.6 格对着目标的眼睛打），往西南一路轰过去，越远越宽，啃出一条沟。
//   墙头上两个人只看到一条冒烟的沟：「……死了？」「正面吃了那一下，渣都不剩。」（他们信了，接 7-回城报告）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { add3, bump, lerpV, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b12 from './12-一锤.ts';
import type { Beat, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-报丧';
const SEC = 7.5;
const W = b12.wardenAt(b12.endA).p;
const wYaw = b12.wardenYawAt(b12.endA);
const her = b12.L12;
const hpTop = b12.huangPanAt(b12.endA).pose.loc as V3;
const liuTop = b12.liuAt(b12.endA).pose.loc as V3;
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);

// ---------- 时刻 ----------
const swapA = 0.45; // 锤收起来、换出传送石（快捷栏换物品是一下子的事）
const chargeA = 0.8; // 它开始蓄音爆；她同一刻按住传送石
const lineA = 0.95;
/** 32 刻按满，她走了 */
export const warpA = chargeA + 1.6;
/** 34 刻音爆出手，比她晚 2 刻（0.1 秒） */
export const fireA = chargeA + 1.7;
const deadA = 3.7;
const dustA = 4.85;
export const endA = SEC;

// ---------- 音爆和那条沟 ----------
const toHer = flat(sub3(her, W));
// 出手那一刻它的胸口：音爆 1.7 秒还弓着身子、头探向她（监守者.模型.json 一层层乘出来的）
const boomFrom = G4(-864.3, -49.6, 216.7);
// 原版对着目标的眼睛打；这里对着她腰（她已经走了），打过去往下犁进地里，轰出一条越往后越深越宽的沟
const herWaist = add3(her, [0, 0, 0.9]);
const boomDir = norm3(sub3(herWaist, boomFrom));
const boomTo = add3(herWaist, scale3(boomDir, 14));
/** 沟中间（她身后 7 格的地面），追兵往下看的地方 */
export const trenchMid = add3(her, scale3(toHer, 7));

// ---------- 监守者：对着她蓄力、出手；出完手直起来，头往墙头那边偏（下一段转过去嗅） ----------
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  if (a >= chargeA && a < chargeA + 3.0) anims.音爆 = a - chargeA;
  const listen = smoothstep01(win(a, 5.6, SEC));
  return {
    p: W,
    yaw: wYaw + 180 + 12 * listen,
    sec: storyAt(key, a),
    anims,
    // headPitch 照原版：正 = 低头。她比它矮一截，蓄力时头略低着对她；出完手往墙头那边抬
    headPitch: 10 * (1 - listen) - 24 * listen,
    headYaw: 30 * listen,
    tendril: 0.6 * bump(a, 5.9, 6.9),
    heartbeatTicks: 10,
  };
};

// ---------- 李樱：放下锤、换出传送石按住，抬头对墙头说话；第 32 刻没了 ----------
const faceW = yawFromTo(her, W);
const eye = add3(her, [0, 0, 1.62]);
const lookYaw = Math.max(-60, Math.min(60, nearAngle(0, yawFromTo(her, topMid) - faceW)));
const lookPitch = (Math.atan2(topMid[2] + 1.5 - eye[2], Math.hypot(topMid[0] - eye[0], topMid[1] - eye[1])) * 180) / Math.PI;
export const liYingAt = (a: number): LiYingState => {
  const stand = placePose(poses.warpHold, her, faceW);
  if (a >= warpA) return { pose: stand, blade: sheathed, hidden: true };
  const k = smoothstep01(win(a, swapA - 0.15, chargeA));
  const pose = mixPose(placePose(poses.hammerShoulder, her, faceW), stand, k);
  // 抬头对着墙头那两个人（头最多仰 40°，再多身子跟着往后靠一点）
  const up = smoothstep01(win(a, chargeA, lineA + 0.15));
  const pitch = lookPitch * up;
  return {
    pose: { ...pose, headYaw: lookYaw * up, headPitch: (pose.headPitch ?? 0) + Math.min(40, pitch), pitch: (pose.pitch ?? 0) + Math.max(0, pitch - 40) * 0.5 },
    blade: sheathed,
    handR: a < swapA ? 'mace' : 'warp',
    maceAngle: a < swapA ? 55 : undefined,
  };
};

// ---------- 两个追兵：盯着她；音爆一响往后一缩；趴在墙沿往下看那条沟 ----------
const pursuer = (feet: V3, side: number, speakA: number) => {
  const track = poseTrack([
    { t: 0, pose: { ...poses.tense, pitch: -12, headPitch: -34 } },
    { t: fireA, pose: { ...poses.tense, pitch: -10, headPitch: -36, armL: 30, armR: 34 }, ease: 'linear' },
    { t: fireA + 0.1, pose: { ...poses.recoil, headPitch: -24 }, ease: 'snap' },
    { t: fireA + 0.9, pose: { ...poses.tense, pitch: -16, headPitch: -40 }, ease: 'inOut' },
    { t: speakA, pose: { ...poses.tense, pitch: -14, headPitch: -34 }, ease: 'inOut' },
    { t: speakA + 1.2, pose: { ...poses.tense, pitch: -14, headPitch: -38 }, ease: 'inOut' },
  ]);
  return (a: number) => {
    const look = a < fireA ? her : trenchMid;
    return { ...placePose(track(a), feet, yawFromTo(feet, look) + side), loc: feet };
  };
};
const hpPose = pursuer(hpTop, 6, deadA);
const liuPose = pursuer(liuTop, -6, dustA);
export const huangPanAt = (a: number): HuangPanState => ({ pose: hpPose(a), bowPull: 0 });
export const liuAt = (a: number): LiuState => {
  // 说「渣都不剩」时偏过头看黄叛一眼
  const turn = bump(a, dustA + 0.2, dustA + 1.6);
  const p = liuPose(a);
  return { pose: { ...p, headYaw: (p.headYaw ?? 0) - 28 * turn } };
};

export const times = { swapA, chargeA, warpA, fireA, deadA, dustA, endA };
const mid = lerpV(W, her, 0.5) as V3;
const sePerp: V3 = [-toHer[1], toHer[0], 0];
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  booms: [{ t: chargeA, origin: boomFrom, target: boomTo, seed: 91 }],
  warps: [{ t: chargeA, feet: her, look: norm3(sub3(add3(topMid, [0, 0, 1.5]), eye)), seed: 93 }],
  breaks: [{ t: fireA + 0.015, kind: 'cone', apex: add3(herWaist, scale3(boomDir, -0.6)), to: boomTo, r0: 1.3, r1: 3.4, t1: fireA + 0.14, seed: 92, smoke: 1.6, maxDebris: 60 }],
  lines: [
    { id: '7-李樱-报丧', t: lineA, who: '李樱' },
    { id: '7-黄叛-死了', t: deadA, who: '黄叛' },
    { id: '7-刘心忠-渣都不剩', t: dustA, who: '刘心忠' },
  ],
  shots: [
    // 对：东南边侧面，它在画右、她在画左，隔着三格多对着；她把锤从肩上放下来
    { name: '对', t0: 0, t1: chargeA, cam: dollyShot(0, chargeA, { pos: add3(mid, add3(scale3(sePerp, 4.8), [0, 0, 1.5])), tgt: add3(mid, [0, 0, 1.75]), lens: 21 }, { pos: add3(mid, add3(scale3(sePerp, 4.5), [0, 0, 1.5])), tgt: add3(mid, [0, 0, 1.8]), lens: 22 }) },
    // 石：墙头两个人眼睛那么高、往前一点的半空往下看（人在镜头身后，就是他们看到的）：她举着传送石、紫光绕身，抬头对着镜头说「回去替我报个丧吧。」
    { name: '石', t0: chargeA, t1: fireA, cam: dollyShot(chargeA, fireA, { pos: G4(-863.45, -43.4, 215.3), tgt: add3(her, [0, 0, 1.05]), lens: 38 }, { pos: G4(-863.6, -43.55, 215.55), tgt: add3(her, [0, 0, 1.1]), lens: 44 }) },
    // 炸：东南边远一点的侧面：它挺身出手（画右），一串环打过她刚站的空地，镜头跟着往画左摇，一路轰出一条沟，碎块、烟往外喷
    { name: '炸', t0: fireA, t1: deadA - 0.1, cam: dollyShot(fireA, fireA + 0.7, { pos: add3(mid, add3(add3(scale3(sePerp, 7.6), scale3(toHer, 1.0)), [0, 0, 2.0])), tgt: add3(her, add3(scale3(toHer, -0.6), [0, 0, 1.0])), lens: 20 }, { pos: add3(mid, add3(add3(scale3(sePerp, 7.8), scale3(toHer, 2.6)), [0, 0, 2.6])), tgt: add3(her, add3(scale3(toHer, 4.0), [0, 0, 0.0])), lens: 20 }) },
    // 惊：黄叛脚下那么高往上仰拍（他低着头，机位高了只拍到兜帽顶），他趴在墙沿往下看：「……死了？」
    { name: '惊', t0: deadA - 0.1, t1: dustA - 0.1, cam: dollyShot(deadA - 0.1, dustA, { pos: add3(hpTop, [-0.4, -1.7, -0.3]), tgt: add3(hpTop, [0, 0, 1.45]), lens: 32 }, { pos: add3(hpTop, [-0.38, -1.6, -0.28]), tgt: add3(hpTop, [0, 0, 1.47]), lens: 34 }) },
    // 渣：刘心忠斜前方略低，「正面吃了那一下，」
    { name: '渣', t0: dustA - 0.1, t1: dustA + 1.0, cam: dollyShot(dustA - 0.1, dustA + 1.0, { pos: add3(liuTop, [-1.0, -2.0, 1.05]), tgt: add3(liuTop, [0.2, 0, 1.5]), lens: 32 }, { pos: add3(liuTop, [-0.95, -1.85, 1.08]), tgt: add3(liuTop, [0.2, 0, 1.52]), lens: 33 }) },
    // 坑：黄叛东边、比他们头高一点，顺着沟往远处看：她站的地方往西南一条越来越深、越来越宽的沟冒着烟，「渣都不剩。」
    { name: '坑', t0: dustA + 1.0, t1: 99, cam: dollyShot(dustA + 1.0, SEC, { pos: G4(-862.0, -41.6, 215.4), tgt: add3(trenchMid, [0, 0, -0.5]), lens: 24 }, { pos: G4(-862.2, -41.8, 215.5), tgt: add3(trenchMid, [0, 0, -0.6]), lens: 26 }) },
  ],
};
