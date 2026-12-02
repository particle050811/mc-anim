// 6-追兵落城（起 2）：黄叛、刘心忠从 185 米的竖井直接砸进城心东通道（6-追进竖井 末帧两人刚跳进井）。
// 落点四周是 6-举锤砸穿 砸飞又落下的碎块（边城砸地/震地.tsx 真挪的方块，落点往北 8 格那条留空的走廊里没有），井底几只感测体被砸飞或压在碎块下。
// 刘心忠落地就往北冲（往兵营那头追），跑进尖啸体旁那只没被压住的感测体 (−709, −50, 228) 8 格内，那一步的振动按 floor(距离) 刻飞过去，
//   感测体亮、紧挨着的尖啸体 (−708, −50, 228) 叫了第一声（原版：尖啸体只听 8 格内感测体的「触须咔嗒」；警告记在弄出动静的人头上，两人在 16 格内共用一个等级）。
// 黄叛不管，一跳上传送门框墙顶（x −722～−718 那道墙，顶上一条加固深板岩 y −35，脚底 y −34），望见 370 米外兵营里的李樱（他站在羊毛上望着这边），
// 搭箭慢慢拉；刘心忠在底下拦他（「别乱射！……」），黄叛抢着回「上来正好，一起收拾！」，放箭在下一段开头。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { add3, arcMove, bump, dist3, lerpV, mixJoints, nearAngle, norm3, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { cellMid, spots } from '../地点.ts';
import type { Beat, HuangPanState, LiuState } from './类型.ts';
import { standWool } from './01-古城无声.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { bowTip, firstShot } from './风矢.ts';
import { storyAt } from '../时钟.ts';

const hpFeet = G4(-709.6, -50, 240.8);
const liuFeet = G4(-708.65, -50, 239.45);
const beamFeet = G4(-719.5, -34, 235.5);
/** 李樱这时站在 #210 前那块羊毛上（6-古城无声 末尾） */
const liYingFar = feetOnWool(standWool);

const hpLand = 0.95;
const liuLand = 1.08;
const liuRun = { t0: 1.45, t1: 1.95, from: liuFeet, to: G4(-709.3, -50, 234.0) };
const liuRunAt = (t: number): V3 => lerpV(liuRun.from, liuRun.to, smoothstep01(win(t, liuRun.t0, liuRun.t1))) as V3;
const sensorCell: [number, number, number] = [-709, -50, 228];
/** 踩响的那一步：每 0.17 秒落一脚，头一脚落进感测体中心 8 格内的那一脚 */
const footfalls = Array.from({ length: 6 }, (_, i) => liuRun.t0 + 0.08 + i * 0.17);
const stepT = footfalls.find((f) => dist3(liuRunAt(f), cellMid(sensorCell)) <= 8);
if (stepT === undefined) throw new Error('6-追兵落城：刘心忠冲到头也没进感测体 8 格');
const stepAt = liuRunAt(stepT);
const sensorOn = stepT + Math.floor(dist3(stepAt, cellMid(sensorCell))) / 20;
// 尖啸体收到感测体的「触须咔嗒」也按距离走刻（紧挨着，1 刻）
const shriekT = sensorOn + Math.floor(dist3(cellMid(sensorCell), cellMid(spots.shaft.shrieker))) / 20;

export const times = {
  hpLand,
  liuLand,
  liuRun: liuRun.t0,
  liuStop: liuRun.t1,
  sensorOn,
  shriek: shriekT,
  hpRise: 1.8,
  hpScoff: 2.6, // 扫一眼尖啸体，不当回事
  hpLookUp: 3.2, // 抬头看传送门框
  hpCrouch: 3.5,
  hpJump: 3.75,
  povIn: 5.25,
  povOut: 5.85,
  nock: 5.85, // 搭箭，慢慢拉（拉满在 黄叛开口 前）
  fullDraw: 8.2,
  liuLine: 5.9, // 「别乱射！叫满四声，底下那东西就上来了！」开口（刚搭上箭；配音 3.0 秒）
  hpLine: 8.85, // 「上来正好，一起收拾！」开口（抢着回，压着刘心忠的尾巴；配音 1.8 秒，说完段就完，放箭在下一段）
};
const hpJump = arcMove(hpFeet, beamFeet, times.hpJump, 1.5);
export const hpOnBeam = { feet: beamFeet, landT: hpJump.land };
/** 刘心忠这段末尾站的地方（冲到尖啸体跟前刹住） */
export const liuEnd = liuRun.to;
const aimYaw = yawFromTo(beamFeet, liYingFar);
// 往 370 米外瞄的俯仰（度，正 = 抬）：眼睛 1.6 米高，目标胸口
const aimPitch = (Math.atan2(liYingFar[2] + 1.1 - (beamFeet[2] + 1.6), Math.hypot(liYingFar[0] - beamFeet[0], liYingFar[1] - beamFeet[1])) * 180) / Math.PI;
/** 黄叛搭在弦上那支箭（拉满时）的箭尖，下一段放箭从这里出 */
export const nockedTip = bowTip(beamFeet, aimYaw, aimPitch);

// 竖井里自由落体到 77 米/秒（原版终端速度附近），井口 y 135 以上不画
const fallZ = (landT: number, feetZ: number, t: number) => feetZ + 77 * (landT - t);
const ceilingZ = G4(-710, -6, 240)[2];
const hpYawLand = 20;
const liuYawLand = -30;

export const huangPanAt = (t: number): HuangPanState => {
  if (t < times.hpLand) {
    const p: V3 = [hpFeet[0], hpFeet[1], fallZ(times.hpLand, hpFeet[2], t)];
    return { pose: { ...placePose(poses.airSpread, p, hpYawLand), pitch: -10, headPitch: -50, legR: 10, kneeR: 30, legL: -10, kneeL: 40 }, hidden: p[2] > ceilingZ };
  }
  if (t < times.hpCrouch) {
    // 超级英雄落地：深蹲按地，慢慢站起来；扫一眼尖啸体（不当回事），抬头看传送门框
    const rise = smoothstep01(win(t, times.hpRise, times.hpRise + 0.6));
    const j = mixJoints(full(poses.heroLand), full(poses.tense), rise);
    const scoff = bump(t, times.hpScoff, times.hpScoff + 0.55);
    const shriekerYaw = nearAngle(hpYawLand, yawFromTo(hpFeet, cellMid(spots.shaft.shrieker)));
    const up = smoothstep01(win(t, times.hpLookUp, times.hpLookUp + 0.3));
    const beamYaw = nearAngle(hpYawLand, yawFromTo(hpFeet, beamFeet));
    const headYaw = lerp((shriekerYaw - hpYawLand) * scoff, beamYaw - hpYawLand, up);
    return { pose: { ...placePose(j, hpFeet, hpYawLand), headYaw: Math.max(-70, Math.min(70, headYaw)), headPitch: lerp(j.headPitch, 40, up) } };
  }
  if (t < times.hpJump) {
    // 转向门框、压腿蓄力
    const k = smoothstep01(win(t, times.hpCrouch, times.hpJump));
    const yaw = lerp(hpYawLand, nearAngle(hpYawLand, yawFromTo(hpFeet, beamFeet)), k);
    return { pose: { ...placePose(poses.tense, hpFeet, yaw), pitch: -24 * k, headPitch: 30, kneeR: 22 + 70 * k, kneeL: 18 + 70 * k, legR: 14 + 50 * k, legL: -6 + 40 * k, armR: 25 - 45 * k, armL: 20 - 45 * k } };
  }
  const jumpYaw = yawFromTo(hpFeet, beamFeet);
  if (t < hpJump.land) {
    const u = win(t, hpJump.t0, hpJump.t1);
    const j = mixJoints(full(poses.tuck), full(poses.airSpread), bump(u, 0.25, 1.15));
    return { pose: { ...placePose(j, hpJump.at(t), jumpYaw), ground: 0 } };
  }
  const sinceBeam = t - hpJump.land;
  const yaw = lerp(jumpYaw, nearAngle(jumpYaw, aimYaw), smoothstep01(win(sinceBeam, 0.05, 0.4)));
  if (t < times.nock) {
    // 落在梁上蹲稳、站起来往西望
    const land = 1 - smoothstep01(win(sinceBeam, 0.12, 0.5));
    const j = mixJoints(full(poses.tense), full(poses.heroLand), land * 0.7);
    return { pose: { ...placePose(j, beamFeet, yaw), headPitch: lerp(j.headPitch, aimPitch, smoothstep01(win(sinceBeam, 0.3, 0.6))) }, hidden: t >= times.povIn && t < times.povOut };
  }
  // 拉弓（drawBowPose：原版 BOW_AND_ARROW 两臂平举往中间收），拉得慢，拉满前一直在加力
  const draw = smoothstep01(win(t, times.nock, times.fullDraw));
  const pose = drawBowPose(beamFeet, aimYaw, 0, aimPitch * smoothstep01(draw * 3), Math.min(1, 0.25 + draw * 0.75));
  return { pose: { ...pose, legR: 18, kneeR: 16, legL: -14, kneeL: 10 }, bowPull: draw };
};

export const liuAt = (t: number): LiuState => {
  if (t < times.liuLand) {
    const p: V3 = [liuFeet[0], liuFeet[1], fallZ(times.liuLand, liuFeet[2], t)];
    return { pose: { ...placePose(poses.airSpread, p, liuYawLand), pitch: -12, headPitch: -50 }, hidden: p[2] > ceilingZ };
  }
  const runYaw = nearAngle(liuYawLand, yawFromTo(liuRun.from, liuRun.to));
  if (t < times.liuRun) {
    // 落地按地，抬头就往北蹿
    const k = smoothstep01(win(t, times.liuRun - 0.12, times.liuRun));
    const j = mixJoints(full({ ...poses.heroLand, armR: 40, armL: 50 }), full(poses.dash), k);
    return { pose: placePose(j, liuFeet, lerp(liuYawLand, runYaw, k)) };
  }
  if (t < times.liuStop + 0.12) {
    // 冲 6 米（最快 17 米/秒），刹住
    const p = liuRunAt(t);
    const brake = smoothstep01(win(t, times.liuStop - 0.12, times.liuStop + 0.12));
    const run = runPoseAt(p, runYaw, (t - times.liuRun) * 2.6, 12 * (1 - brake) + 2);
    return { pose: { ...run, pitch: lerp(run.pitch, 6, brake) } };
  }
  // 尖啸一响：一哆嗦、僵住盯着尖啸体；黄叛跳上去以后转身仰头朝门框墙顶喊
  const at = liuRun.to;
  const shriekYaw = nearAngle(runYaw, yawFromTo(at, cellMid(spots.shaft.shrieker)));
  const stare = smoothstep01(win(t, times.shriek - 0.05, times.shriek + 0.2));
  const flinch = bump(t, times.shriek, times.shriek + 0.45);
  const shout = smoothstep01(win(t, times.liuLine - 0.5, times.liuLine - 0.05));
  const beamYaw = nearAngle(shriekYaw, yawFromTo(at, beamFeet));
  const yaw = lerp(lerp(runYaw, shriekYaw, stare), beamYaw, shout);
  const pitchUp = (Math.atan2(beamFeet[2] + 1.5 - (at[2] + 1.6), Math.hypot(beamFeet[0] - at[0], beamFeet[1] - at[1])) * 180) / Math.PI;
  const point = shout * bump(t, times.liuLine - 0.3, times.liuLine + 2.6);
  const j = full(poses.tense);
  return {
    pose: {
      ...placePose(j, at, yaw),
      pitch: j.pitch + 12 * flinch + 6 * shout,
      headPitch: lerp(j.headPitch + 8 * stare, Math.min(60, pitchUp * 0.75), shout),
      armR: lerp(j.armR, 55, flinch),
      armL: lerp(j.armL, 130, point),
      armLRoll: lerp(j.armLRoll, -12, point),
      elbowL: lerp(j.elbowL ?? 0, 8, point),
    },
  };
};

// 镜头用的几个点
const chestOf = (p: V3, h = 1.15): V3 => [p[0], p[1], p[2] + h];
const eyeOf = (p: V3): V3 => [p[0], p[1], p[2] + 1.6];
const lookDir = norm3(sub3(chestOf(liYingFar, 1.1), eyeOf(beamFeet)));

export const beat: Beat = {
  key: '6-追兵落城',
  liYing: () => ({ pose: { ...placePose(poses.tense, liYingFar, nearAngle(0, yawFromTo(liYingFar, beamFeet))), headPitch: 6 }, blade: sheathed }),
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  shots: [
    // 坠落：东通道里贴地仰拍竖井，两人从洞顶下面砸下来，落地那一刻镜头往下甩
    { name: '坠落', t0: 0, t1: hpLand + 0.02, cam: (t) => {
      const whip = smoothstep01(win(t, hpLand - 0.2, hpLand));
      return { pos: G4(-707.6, -49.55, 236.2), tgt: G4(lerp(-709.9, -709.8, whip), lerp(-27, -48.6, whip), lerp(240.6, 240.3, whip)), lens: 26 };
    } },
    // 落地：北边留空的那条走廊里，正对两人的超级英雄落地
    { name: '落地', t0: hpLand + 0.02, t1: 1.42, cam: (t) => {
      const k = smoothstep01(win(t, hpLand, 1.42));
      return { pos: G4(lerp(-709.8, -709.85, k), lerp(-48.9, -48.95, k), lerp(237.2, 237.05, k)), tgt: G4(-709.2, -49.2, 240.1), lens: 20 };
    } },
    // 跑：刘心忠右肩后跟着他往北冲，振动从他脚下飞向通道那头的感测体
    { name: '跑', t0: 1.42, t1: times.sensorOn + 0.06, cam: (t) => {
      const p = liuRunAt(Math.max(t - 0.08, times.liuRun));
      return { pos: [p[0] + 0.55, p[1] - 2.3, p[2] + 1.95], tgt: G4(-708.4, -49.4, 228.5), lens: 26 };
    } },
    // 尖啸：尖啸体北边贴地往南看，尖啸体在前景叫、声波环往上冒，刘心忠刹在它跟前僵住
    { name: '尖啸', t0: times.sensorOn + 0.06, t1: times.hpScoff, cam: (t) => {
      const k = smoothstep01(win(t, times.sensorOn, times.hpScoff));
      return { pos: G4(lerp(-707.55, -707.65, k), lerp(-49.1, -49.0, k), lerp(225.5, 225.6, k)), tgt: G4(-709.6, lerp(-48.7, -48.4, k), 234.0), lens: 22 };
    } },
    // 黄叛：正面低机位，他扫一眼尖啸体、抬头看门框、蹲下起跳，冲出画面上沿
    { name: '黄叛', t0: times.hpScoff, t1: times.hpJump + 0.22, cam: (t) => {
      const k = smoothstep01(win(t, times.hpScoff, times.hpJump));
      return { pos: G4(lerp(-709.35, -709.4, k), -48.9, lerp(237.75, 237.65, k)), tgt: G4(-709.55, lerp(-48.7, -48.3, k), 240.7), lens: 22 };
    } },
    // 上梁：门框墙顶东边的半空里，他从下面通道里擦着镜头飞上来、落在墙顶那条加固深板岩上
    { name: '上梁', t0: times.hpJump + 0.22, t1: times.povIn, cam: (t) => {
      const hp = huangPanAt(t).pose.loc as V3;
      const k = smoothstep01(win(t, times.hpJump + 0.22, hpJump.land + 0.1));
      const tgt = lerpV(chestOf(hp), chestOf(beamFeet), lerp(0.2, 0.6, k)) as V3;
      return { pos: G4(lerp(-716.4, -716.7, k), lerp(-34.2, -33.4, k), lerp(239.6, 239.0, k)), tgt, lens: 22 };
    } },
    // 远望：他眼睛前面，往西 370 米，兵营里的李樱（推镜头）
    { name: '远望', t0: times.povIn, t1: times.povOut, cam: (t) => {
      const k = smoothstep01(win(t, times.povIn + 0.05, times.povIn + 0.45));
      return { pos: add3(eyeOf(beamFeet), scale3(lookDir, 0.4)), tgt: chestOf(liYingFar, 1.05), lens: lerp(300, 1300, k) };
    } },
    // 拉弓：墙顶西边、他持弓那一侧低机位仰拍，搭箭、开始拉；刘心忠「别乱射！」从画外喊上来
    { name: '拉弓', t0: times.povOut, t1: 6.75, cam: (t) => {
      const k = smoothstep01(win(t, times.povOut, 6.75));
      return { pos: G4(lerp(-722.6, -722.75, k), lerp(-34.65, -34.55, k), lerp(237.7, 237.85, k)), tgt: G4(-719.6, lerp(-33.0, -32.8, k), 235.6), lens: 26 };
    } },
    // 别乱射：刘心忠正面（他站在通道里朝西仰头），喊、指着上面
    { name: '别乱射', t0: 6.75, t1: times.hpLine - 0.08, cam: (t) => {
      const k = smoothstep01(win(t, 6.75, times.hpLine));
      return { pos: G4(lerp(-710.8, -710.85, k), lerp(-48.95, -49.05, k), lerp(234.55, 234.5, k)), tgt: G4(-709.3, -48.8, 234.0), lens: 24 };
    } },
    // 上来正好：墙顶上，他左前方，弓拉满、弓前风扇转起来
    { name: '上来正好', t0: times.hpLine - 0.08, t1: 99, cam: (t) => {
      const k = smoothstep01(win(t, times.hpLine, times.hpLine + 1.2));
      return { pos: G4(lerp(-722.1, -722.0, k), lerp(-32.5, -32.45, k), lerp(236.9, 236.75, k)), tgt: G4(-719.6, -32.85, 235.45), lens: 30 };
    } },
  ],
  hits: [
    { t: times.hpLand, at: hpFeet, kind: 'land', strength: 1.4, dir: [0, 0, -1] },
    { t: times.liuLand, at: liuFeet, kind: 'land', strength: 1.1, dir: [0, 0, -1] },
    { t: hpJump.t0, at: hpFeet, kind: 'land', strength: 0.5, dir: [0, 0, -1] },
    { t: hpJump.land, at: beamFeet, kind: 'land', strength: 0.6, dir: [0, 0, -1] },
  ],
  pulses: [{ t: sensorOn, sensor: sensorCell, source: stepAt }],
  shrieks: [{ t: shriekT, shrieker: spots.shaft.shrieker, warning: 1 }],
  lines: [
    { id: '6-刘心忠-别乱射', t: times.liuLine, who: '刘心忠' },
    { id: '6-黄叛-上来正好', t: times.hpLine, who: '黄叛' },
  ],
  // 拉满前 0.6 秒风扇化出，一直转到下一段放箭
  bowFans: (t) => {
    const spinStart = storyAt('6-追兵落城', times.fullDraw - 0.6);
    const visibility = smoothstep01((storyAt('6-追兵落城', t) - spinStart) / 0.15);
    return visibility > 0 ? [{ tip: nockedTip, dir: norm3(sub3(chestOf(liYingFar, 1.1), nockedTip)), spinStart, windStop: firstShot.release + 0.25, seed: firstShot.seed, visibility }] : [];
  },
};
