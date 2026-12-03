// 7-一锤（合 1）：两个追兵趴在北墙墙头南沿，监守者走到他们脚下，头朝墙头仰着蓄音爆（原版音爆动作：前 1.7 秒弓身埋头、胸口亮、空气往里收，34 刻挺身出手）。
//   出手前一刻，李樱从西边场子里冲过来、一跃而起，从半空一锤砸在它弓着的头上（重锤下落砸击：落得越高越狠），把它的头砸进墙脚；音爆没放出来。
//   他翻身落在它身后，锤扛上肩。它挣了两下把头从墙里拔出来，转过身对着他——仇恨换到他身上了（接 7-报丧）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, bump, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { hammerSlam, maceAngleOf, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, trackShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b10 from './10-碎盾.ts';
import type { Beat, HitStop, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-交手';
const SEC = 7;
const b10End = b10.endA;
const W0 = b10.wardenAt(b10End).p;
const hpTop = b10.huangPanAt(b10End).pose.loc as V3;
const liuTop = b10.liuAt(b10End).pose.loc as V3;
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);

// ---------- 时刻、位置 ----------
/** 它站到两人脚下仰头蓄力 */
export const WP2 = G4(-863.4, -51, 215.9);
const walkT1 = 0.95;
const chargeA = 1.0;
export const hitA = 2.45; // 一锤砸在头上（音爆 2.7 才出手）
const runT0 = 1.35;
const takeoffA = 1.85;
const runFrom = G4(-897.5, -51, 218.0);
const takeoff = G4(-879.5, -51, 218.6);
// 挨锤那一刻它弓着身子、头低在墙脚前：头方盒中心 G4(-863.44, -49.79, 214.60)、最高角 -49.35（按 监守者.模型.json 的音爆 1.45 秒 + 头仰 40° 一层层乘出来的）。
// 锤头中心对准头顶上沿；他的位置 = 锤头 − 砸下姿势里锤头相对脚底的偏移（东 1.21、上 0.43、北 0.48，按 hammerSmash + bladeInHand 算的）
const strikeAt = G4(-863.44, -49.25, 214.72);
const strikeFeet = G4(-864.65, -49.68, 215.2);
const leap = arcMoveTimed(takeoff, strikeFeet, takeoffA, hitA, 5.6);
export const L12 = G4(-866.3, -51, 218.1);
const landA = 3.05;
const bounce = arcMoveTimed(strikeFeet, L12, hitA + 0.04, landA, 1.6);
const WWall = G4(-863.4, -51.35, 214.6);
const stuckT1 = 4.6;
const WBack = G4(-863.6, -51, 216.2);
const turnT0 = 5.25;
const turnT1 = 6.4;
const stops: HitStop[] = [{ t: hitA, hold: 0.12 }];
export const endA = SEC - 0.12;

// ---------- 监守者 ----------
const wMove = moveTrack([
  lineMove(W0, WP2, 0.15, walkT1, 'inOut'),
  holdAt(WP2, walkT1, hitA),
  lineMove(WP2, WWall, hitA, hitA + 0.22, 'out'),
  holdAt(WWall, hitA + 0.22, stuckT1),
  lineMove(WWall, WBack, stuckT1, stuckT1 + 0.6, 'inOut'),
]);
const yawUp = nearAngle(yawFromTo(W0, topMid), yawFromTo(WP2, add3(topMid, [0, 0, 0])));
export const wardenYawAt = (a: number) => {
  const y0 = yawFromTo(W0, topMid);
  if (a < turnT0) return lerp(y0, yawUp, smoothstep01(win(a, 0.15, walkT1)));
  return lerp(yawUp, nearAngle(yawUp, yawFromTo(WBack, L12)), smoothstep01(win(a, turnT0, turnT1)));
};
/** 挨锤那一刻音爆动作放到哪儿（弓身埋头最深的那段，原版 1.08～1.63 秒身子前弯 47.5°～55°） */
const hitAnim = hitA - chargeA;
const yankT1 = stuckT1 + 0.6;
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  // 挨锤以后停在弓身那一刻（头扎在墙里），拔出来时把音爆动作倒着放回站直，不一帧弹直
  if (a >= chargeA && a < hitA) anims.音爆 = a - chargeA;
  else if (a >= hitA && a < stuckT1) anims.音爆 = hitAnim;
  else if (a >= stuckT1 && a < yankT1) anims.音爆 = hitAnim * (1 - smoothstep01(win(a, stuckT1, yankT1)));
  const walking = a > 0.15 && a < walkT1;
  // 头朝墙头上仰（headPitch 照原版：正 = 低头；看向目标的俯仰原版最多 40°）；挨一锤头被按进墙里；挣两下；拔出来往后一仰；转身
  const lookUp = smoothstep01(win(a, 0.2, chargeA)) * (1 - smoothstep01(win(a, hitA, hitA + 0.1)));
  const dive = smoothstep01(win(a, hitA, hitA + 0.18)) * (1 - smoothstep01(win(a, stuckT1, yankT1)));
  const tug = bump(a, 3.55, 3.85) + 0.8 * bump(a, 4.0, 4.3);
  const yank = bump(a, stuckT1 + 0.2, stuckT1 + 0.9);
  return {
    p: wMove.at(a),
    yaw: wardenYawAt(a) + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: walking ? { legPhase: (a - 0.15) * 3.2, amplitude: 0.8 } : undefined,
    lean: 14 * dive - 5 * tug - 12 * yank,
    headPitch: -40 * lookUp + 25 * dive,
    hurt: a >= hitA ? Math.max(0, 1 - (a - hitA) / 0.5) : 0,
    heartbeatTicks: 14,
  };
};

// ---------- 李樱：冲、跳、一锤、翻身落地、扛锤 ----------
const slam = hammerSlam(hitA - hammerSlam(0).contact);
const liMove = moveTrack([
  lineMove(runFrom, takeoff, runT0, takeoffA, 'linear'),
  leap,
  bounce,
  holdAt(L12, landA, SEC),
]);
const liTrack = poseTrack([
  { t: runT0, pose: { ...poses.dash } },
  { t: takeoffA, pose: { ...poses.dash, pitch: -30 }, ease: 'linear' },
  { t: takeoffA + 0.12, pose: { ...poses.hammerOverhead, pitch: 10 }, ease: 'out' },
  ...slam.keys.filter((k) => k.t > takeoffA + 0.12 && k.t <= hitA + 0.03),
  { t: hitA + 0.12, pose: { ...poses.tuck }, ease: 'out' },
  { t: landA, pose: { ...poses.heroLand }, ease: 'in' },
  { t: landA + 0.5, pose: { ...poses.hammerShoulder }, ease: 'inOut' },
]);
const backFlip = (a: number) => (a > hitA + 0.04 && a < landA ? 360 * smoothstep01(win(a, hitA + 0.06, landA - 0.1)) : 0);
export const liYingAt = (a: number): LiYingState => {
  if (a < runT0) return { pose: placePose(poses.rest, runFrom), blade: sheathed, hidden: true };
  const p = liMove.at(a);
  const pose = liTrack(a);
  const yaw = a < hitA ? yawFromTo(takeoff, strikeAt) : a < landA ? yawFromTo(L12, WP2) : yawFromTo(L12, wMove.at(a));
  const air = a > takeoffA && a < landA;
  // 落地以后锤扛上肩：锤柄从肩上往后上方斜着架（顺着前臂的话锤头会往后下方垂着）
  const along = maceAngleOf(pose);
  const shoulder = smoothstep01(win(a, landA + 0.1, landA + 0.5));
  return {
    pose: { ...placePose(pose, p, yaw), pitch: (pose.pitch ?? 0) + backFlip(a), ...(air ? { ground: 0 } : {}) },
    blade: sheathed,
    handR: 'mace',
    maceAngle: shoulder > 0 ? lerp(along, nearAngle(along, 55), shoulder) : undefined,
    afterimage: a < hitA,
  };
};

// ---------- 两个追兵：墙头上看着它蓄力，吓僵；一锤下来往后一缩；盯着他 ----------
const pursuer = (feet: V3, side: number) => {
  const track = poseTrack([
    { t: 0, pose: { ...poses.tense, pitch: -16, headPitch: -30 } },
    { t: chargeA + 0.2, pose: { ...poses.tense, pitch: -6, headPitch: -36, armL: 50, armR: 40 }, ease: 'out' },
    { t: hitA, pose: { ...poses.tense, pitch: -6, headPitch: -36, armL: 52, armR: 44 }, ease: 'linear' },
    { t: hitA + 0.12, pose: { ...poses.recoil, headPitch: -20 }, ease: 'snap' },
    { t: hitA + 0.7, pose: { ...poses.tense, pitch: -12, headPitch: -34 }, ease: 'inOut' },
  ]);
  return (a: number) => {
    const look = a < landA ? WP2 : L12;
    return { ...placePose(track(a), feet, yawFromTo(feet, look) + side), loc: feet };
  };
};
const hpPose = pursuer(hpTop, 6);
const liuPose = pursuer(liuTop, -6);
export const huangPanAt = (a: number): HuangPanState => ({ pose: hpPose(a), bowPull: 0 });
export const liuAt = (a: number): LiuState => ({ pose: liuPose(a) });

export const times = { chargeA, hitA, landA, stuckT1, turnT1, endA };
const boomTarget = add3(topMid, [0, 0, 1.3]);
const boomOrigin = add3(add3(WP2, scale3(flat(sub3(topMid, WP2)), 0.4)), [0, 0, 1.9]);
/** 头扎在墙里时它身子的中心（同 strikeAt 的算法：音爆 1.45 秒、前栽 14°、低头 25°） */
const stuckBody = G4(-863.41, -50.2, 214.18);
const faceL12 = flat(sub3(L12, WP2));
const sideL12: V3 = [faceL12[1], -faceL12[0], 0];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  stops,
  booms: [{ t: chargeA, origin: boomOrigin, target: boomTarget, cut: hitA, seed: 81 }],
  hits: [
    { t: hitA, at: strikeAt, kind: 'hammer', strength: 3.0, dir: [0, 0.6, -1] },
    { t: landA, at: L12, kind: 'land', strength: 0.9 },
  ],
  damage: [{ t: hitA + 0.06, amount: 6214, at: add3(strikeAt, [0, 0, 0.9]), crit: true }],
  // 头顺着往前下方扎进墙脚那道矮墙（z 213，两格高）：从头顶到卡住的地方（头方盒中心 G4(-863.44, -50.74, 213.52)）再往里一点
  breaks: [{ t: hitA, kind: 'capsule', from: G4(-863.0, -49.3, 214.8), to: G4(-863.0, -50.6, 213.2), t1: hitA + 0.22, radius: 1.0, height: 1.9, seed: 82, smoke: 0.4, maxDebris: 16 }],
  shots: [
    // 墙头：墙头南沿东边往西看，黄叛在前、刘心忠在后，往下看着它走到脚底下
    { name: '墙头', t0: 0, t1: chargeA, cam: dollyShot(0, chargeA, { pos: G4(-857.2, -42.6, 216.6), tgt: lerpV(add3(topMid, [0, 0, 1.0]), add3(W0, [0, 0, 1.6]), 0.45) as V3, lens: 24 }, { pos: G4(-857.4, -42.65, 216.7), tgt: lerpV(add3(topMid, [0, 0, 1.0]), add3(WP2, [0, 0, 1.6]), 0.5) as V3, lens: 25 }) },
    // 蓄：东边 6 米外、长焦、略仰（音爆动作里它双臂往前外侧伸，近了右臂会挡住身子）：它弓身埋头，胸口越来越亮、空气往里收；远处背景里他从西边冲过来
    { name: '蓄', t0: chargeA, t1: takeoffA - 0.05, cam: dollyShot(chargeA, takeoffA, { pos: G4(-857.6, -50.0, 217.0), tgt: G4(-863.4, -49.5, 215.4), lens: 30 }, { pos: G4(-858.2, -50.0, 216.85), tgt: G4(-863.4, -49.5, 215.4), lens: 32 }) },
    // 奔：南边贴地侧跟，他扛着锤从西边冲过来、起跳
    { name: '奔', t0: takeoffA - 0.05, t1: 2.12, cam: trackShot((a) => liMove.at(a), [1.4, 3.4, 1.4], [1.6, 0, 0.9], 22, 0.05) },
    // 落：东边齐头高往西看，北墙在画右，它弓着身子把头埋在墙脚前蓄力；他从左后方半空抡着锤扑下来
    { name: '落', t0: 2.12, t1: hitA, cam: dollyShot(2.12, hitA, { pos: G4(-856.6, -49.4, 216.3), tgt: G4(-866.5, -48.0, 215.3), lens: 22 }, { pos: G4(-857.0, -49.45, 216.2), tgt: G4(-866.0, -48.3, 215.2), lens: 23 }) },
    // 砸：西南边近一点，一锤下去它的头扎进墙脚，碎块、烟往外喷，冒出暴击的大红字；他翻身落在它身后
    { name: '砸', t0: hitA, t1: 3.6, cam: dollyShot(hitA, 3.6, { pos: G4(-869.4, -49.0, 222.0), tgt: add3(strikeAt, [0, 0, 0.5]), lens: 24 }, { pos: G4(-869.6, -48.95, 222.3), tgt: lerpV(add3(strikeAt, [0, 0, 0.3]), add3(L12, [0, 0, 1.2]), 0.5) as V3, lens: 24 }) },
    // 立：侧面齐胸高（墙脚那排一格高的碎砖、幽匿块会挡住低机位），他站起来、锤扛上肩；画面另一边它的头还插在墙里
    { name: '立', t0: 3.6, t1: stuckT1 + 0.1, cam: dollyShot(3.6, stuckT1, { pos: add3(L12, add3(scale3(sideL12, 3.4), add3(scale3(faceL12, 1.2), [0, 0, 1.5]))), tgt: add3(lerpV(L12, stuckBody, 0.45) as V3, [0, 0, 0.9]), lens: 22 }, { pos: add3(L12, add3(scale3(sideL12, 3.2), add3(scale3(faceL12, 1.1), [0, 0, 1.55]))), tgt: add3(lerpV(L12, stuckBody, 0.45) as V3, [0, 0, 0.95]), lens: 23 }) },
    // 转：他右肩后面，它把头从墙里拔出来，慢慢转过身对着他
    { name: '转', t0: stuckT1 + 0.1, t1: 99, cam: dollyShot(stuckT1, SEC, { pos: add3(L12, add3(scale3(faceL12, 2.0), add3(scale3(sideL12, 1.25), [0, 0, 1.6]))), tgt: add3(WBack, [0, 0, 2.0]), lens: 28 }, { pos: add3(L12, add3(scale3(faceL12, 1.8), add3(scale3(sideL12, 1.2), [0, 0, 1.6]))), tgt: add3(WBack, [0, 0, 2.2]), lens: 30 }) },
  ],
};
