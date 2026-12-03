// 7-羊毛罩（转 4，第三版）：李樱从北边那道缺口（x −949，z 221～226）冲下来，翻过 #240 那间没顶小屋的东北角，落地前脚下甩一块羊毛（踩羊毛落地不出振动）。
//   站在羊毛上两手连放，在箱子和西墙里那几只感测体中间码一面 5×4 的羊毛墙（x −955，z 228～232，y −50～−47）。这面墙照第二版逐格量过的挡法：
//   原版 VibrationSystem.isOccluded 两头取方块中心、六个偏移的射线全穿过羊毛才算挡住，箱子到西墙三只感测体 (−956, −47, 229)、(−956, −47, 230)、(−956, −48, 231)
//   和墙外 (−957, −50, 233) 那一只都挡住了（放羊毛本身不出振动）。墙码好他才从羊毛上下来（这时候脚步声也传不过去），蹲到箱子前开箱：古卷 · 保护，
//   拿出来收进怀里。嘴角一松，头顶一声尖啸的破空声（7-交手 刘心忠那一炮），他抬头。没有台词。
//   画面外：两个追兵蹲在北墙顶南沿看墙下的它，它站在音爆出手的地方听墙顶的动静（都接 7-碎盾 段尾不动）。段尾四人站位照 交接.ts handoffB3。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { wardenChain, wardenStand, type WardenMove } from '@库/生物/监守者动作.ts';
import { landPoseSec, lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import { arcMoveTimed, holdAt, lerpV, mixJoints, moveTrack, nearAngle, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { spots } from '../地点.ts';
import * as b10 from './10-碎盾.ts';
import { endB3, gaitTable, kneelSafe, runningPose, runSample, sprint, wardenFrameState } from './转-共用.ts';
import type { Beat, BlockPos, HuangPanState, LiuState, LiYingState, WardenState } from './类型.ts';

const key = '7-羊毛罩';
const SEC = 6;
const { chest, chestId } = spots.tomeChest;
/** 落脚的羊毛：屋子正中偏东南（箱子南边那格留给他下来开箱站） */
export const padWool: BlockPos = [-952, -50, 230];
const PAD = feetOnWool(padWool);
/** 挡振动的羊毛墙：西边 x −955，z 228～232、y −50～−47（先下后上、由北往南码） */
export const wallWool: BlockPos[] = [];
for (let y = -50; y <= -47; y++) for (let z = 228; z <= 232; z++) wallWool.push([-955, y, z]);
const STAND = endB3.li; // 箱子南边那格的地面（handoffB3）

export const times = {
  run0: 0,
  hop: 0.3,
  land: 0.86,
  wall0: 1.12,
  wallStep: 0.07,
  stepDown: 2.6,
  open: 2.84,
  uiIn: 2.98,
  hoverTome: 3.42,
  take: 3.9,
  uiOut: 4.22,
  close: 4.36,
  tuck: 4.45,
  ease: 4.95,
  hear: 5.3,
  endA: SEC,
};
const wallDone = times.wall0 + times.wallStep * (wallWool.length - 1);
// 从缺口冲下来，翻过东北角落进屋（东北角墙顶 −47，跳的最高点要过 −46）
const run = sprint([G4(-948.5, -51, 219.6), G4(-948.5, -51, 222.4), G4(-948.6, -51, 224.4)], 0, 34, 0.05, 0.06);
const runS = runSample(run.at, gaitTable(run.at, run.t0, run.t1));
const hopFrom = G4(-948.6, -51, 224.4);
const hop = arcMoveTimed(hopFrom, PAD, times.hop, times.land, 3.3);
const stepDown = arcMoveTimed(PAD, STAND, times.stepDown, times.stepDown + 0.22, 0.25);
const move = moveTrack([run, holdAt(hopFrom, run.t1, times.hop), hop, holdAt(PAD, times.land, times.stepDown), stepDown, holdAt(STAND, stepDown.t1, SEC)]);
const chestMid = G4(chest[0] + 0.5, chest[1] + 0.5, chest[2] + 0.5);
const faceWall = yawFromTo(PAD, G4(-954.5, -48.5, 230.5));
const faceChest = nearAngle(faceWall, yawFromTo(STAND, chestMid));

// 码墙：两手轮流往西甩（一块 0.07 秒），身子跟着由北往南、由下往上扫
const blockCenter = (c: BlockPos): V3 => G4(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5);
const placeYaw = (i: number) => yawFromTo(PAD, blockCenter(wallWool[Math.max(0, Math.min(wallWool.length - 1, i))]));
export const liYingAt = (a: number): LiYingState => {
  const p = move.at(a);
  if (a < run.t1) return { pose: runningPose(runS, a), blade: sheathed, afterimage: true };
  if (a < times.hop) return { pose: { ...placePose(poses.dash, p, yawFromTo(hopFrom, PAD)), pitch: -30 }, blade: sheathed };
  if (a < times.land) {
    // 半空往脚下一甩：羊毛落地前 0.16 秒冒出来
    const k = win(a, times.hop, times.land);
    const j = mixJoints(full(poses.tuck), full(poses.airSpread), smoothstep01(win(k, 0.35, 0.8)));
    return { pose: { ...placePose(j, p, yawFromTo(hopFrom, PAD)), ground: 0, armR: k > 0.62 ? 40 : 90 }, blade: sheathed, handR: k > 0.5 && k < 0.75 ? 'wool' : undefined, afterimage: k < 0.4 };
  }
  if (a < times.wall0 - 0.04) return { pose: kneelSafe((w) => mixPose(landPoseSec(PAD, faceWall, a - times.land, 0.24, 0.12), placePose(poses.tense, PAD, faceWall), w), '李樱'), blade: sheathed };
  if (a < times.stepDown) {
    // 码墙
    const x = (a - times.wall0) / times.wallStep;
    const i = Math.floor(x);
    const frac = x - i;
    const flick = a < wallDone + 0.06 && a >= times.wall0 ? Math.sin(Math.PI * Math.min(1, frac * 1.4)) : 0;
    const right = i % 2 === 0;
    const yaw = a < wallDone + 0.06 ? lerp(placeYaw(i), placeYaw(i + 1), frac) : lerp(placeYaw(wallWool.length - 1), faceChest, smoothstep01(win(a, wallDone + 0.06, times.stepDown)));
    const row = Math.floor(Math.max(0, i) / 5); // 0 = 最下一排
    const base = full(poses.placeFront);
    const armUp = -18 + 14 * row; // 低处的往下甩、高处的平甩
    return {
      pose: {
        ...placePose(base, p, yaw),
        armR: right ? 70 + armUp + 22 * flick : 20,
        armL: right ? 10 : 70 + armUp + 22 * flick,
        armLRoll: right ? -6 : 10,
        elbowR: right ? 10 : 30,
        elbowL: right ? 30 : 10,
        pitch: -8 - 3 * (3 - row),
        headPitch: -14 + 9 * row,
        kneeR: 14,
        kneeL: 12,
      },
      blade: sheathed,
      handR: right && a < wallDone + 0.06 ? 'wool' : undefined,
      handL: !right && a < wallDone + 0.06 ? 'wool' : undefined,
    };
  }
  if (a < stepDown.t1) return { pose: { ...placePose(poses.tense, p, faceChest), ground: 0.4 }, blade: sheathed };
  if (a < times.ease) {
    // 蹲到箱子前：掀盖、伸手、拿出古卷，收进怀里（接：人物动作：手里的古卷带附魔光泽，收进怀里）
    const k = win(a, times.stepDown + 0.22, times.close);
    const loot = lootPose(STAND, faceChest, Math.min(0.62, k * 1.25), 1);
    const crouch = placePose(poses.tense, STAND, faceChest);
    const pose = mixPose(crouch, loot, smoothstep01(win(a, stepDown.t1, times.open + 0.12)));
    const tuck = smoothstep01(win(a, times.tuck, times.ease));
    return {
      pose: { ...pose, armL: lerp(pose.armL ?? 0, 70, tuck), armLRoll: lerp(pose.armLRoll ?? 0, 40, tuck), elbowL: lerp(pose.elbowL ?? 0, 110, tuck), headPitch: (pose.headPitch ?? 0) + 18 * tuck },
      blade: sheathed,
      handL: a > times.take && a < times.ease - 0.1 ? 'tome' : undefined,
    };
  }
  // 站起来，肩一松；头顶一声破空，猛地抬头
  const stand = smoothstep01(win(a, times.ease, times.ease + 0.3));
  const look = smoothstep01(win(a, times.hear, times.hear + 0.18));
  const loot = lootPose(STAND, faceChest, 0.62, 1);
  const pose = mixPose(loot, placePose({ ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40 }, STAND, faceChest), stand);
  return { pose: { ...pose, headPitch: lerp(pose.headPitch ?? 0, 56, look), headYaw: -12 * look, pitch: (pose.pitch ?? 0) + 6 * look }, blade: sheathed };
};

// 画面外的三个：接 7-碎盾 段尾。它听完墙顶的动静，顺着墙根往西慢慢走到交接点（7-碎盾 段尾在交接点东边 1.4 格，见那边），转回去面朝北墙站着、
// 头偏向墙顶上那两人（面朝他们时左臂扫进西北那块墙基 (−868, −51, 214)）；按 7-碎盾 的钟往下走，待机、心跳接得上。两人蹲在墙顶不动
const b10End = b10.endA;
const topMid = lerpV(endB3.hp, endB3.liu, 0.5) as V3;
/** 原版走路（walkCycle）慢慢挪过去，朝着走的方向 */
const walkTo = (from: WardenMove['end'], to: V3, startSec: number, speed: number): WardenMove => {
  const T = Math.hypot(to[0] - from.p[0], to[1] - from.p[1]) / speed;
  const entityYaw = yawFromTo(from.p, to) + 180;
  return {
    name: '走',
    t0: startSec,
    t1: startSec + T,
    at: (x) => {
      const s = Math.min(T, Math.max(0, x - startSec));
      return { p: lerpV(from.p, to, s / T) as V3, entityYaw, props: { sec: x, walkCycle: { legPhase: 4.5 * s, amplitude: 0.6 } } };
    },
    events: [],
    keys: [],
    end: { p: to, entityYaw },
  };
};
const walk = walkTo(b10.wardenMove.end, endB3.warden, b10.wardenMove.t1 + 0.1, 1.2);
const settleAt = wardenStand({ p: endB3.warden, entityYaw: b10.wardenMove.end.entityYaw, t0: walk.t1 + 0.2, t1: b10End + SEC, lookAt: topMid });
const wardenTail = wardenChain([b10.wardenMove, walk, settleAt], 0.5);
export const wardenAt = (a: number): WardenState => wardenFrameState(wardenTail, b10End + a, 10);
export const huangPanAt = (_a: number): HuangPanState => b10.huangPanAt(b10End);
export const liuAt = (_a: number): LiuState => b10.liuAt(b10End);
export const endA = SEC;
export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  wool: [{ t: times.land - 0.16, cell: padWool }, ...wallWool.map((cell, i) => ({ t: times.wall0 + i * times.wallStep, cell }))],
  chests: [{ chestId, open: times.open, close: times.close }],
  shots: [
    // 落：屋外西北高处（北墙南边、小屋西北角上头）俯看，他从墙缺口冲下来翻过小屋东北角，脚下甩一块羊毛落下（屋子没顶）
    { name: '落', t0: 0, t1: times.wall0, cam: dollyShot(0, times.wall0, { pos: G4(-954.6, -44.2, 223.6), tgt: G4(-950.1, -47.5, 225.4), lens: 17 }, { pos: G4(-954.65, -44.1, 223.55), tgt: G4(-951.1, -48.0, 228.6), lens: 18 }) },
    // 围：他身后头顶斜俯，一块块羊毛沿西墙噗噗码起来，他两手轮流甩，码完从羊毛上下来
    { name: '围', t0: times.wall0, t1: stepDown.t1, cam: dollyShot(times.wall0, stepDown.t1, { pos: G4(-950.4, -45.4, 232.6), tgt: G4(-953.8, -48.6, 229.9), lens: 22 }, { pos: G4(-950.6, -45.6, 232.4), tgt: G4(-953.7, -48.5, 229.8), lens: 23 }) },
    // 开：他东北边、箱子旁边稍高处的近景（看得见脸和掀开的箱子；从箱子正北往下看，盖子掀起来正好挡住他的脸），他蹲到箱子前掀盖：古卷 · 保护，拿出来收进怀里
    { name: '开', t0: stepDown.t1, t1: times.ease, cam: dollyShot(stepDown.t1, times.ease, { pos: G4(-951.2, -48.05, 228.35), tgt: G4(-952.55, -49.05, 229.3), lens: 24 }, { pos: G4(-951.3, -48.1, 228.4), tgt: G4(-952.55, -49.0, 229.3), lens: 26 }) },
    // 抬眼：箱子上方他脸前，嘴角一松，头顶一声破空，他抬头（抬头正好对着镜头）
    { name: '抬眼', t0: times.ease, t1: 99, cam: dollyShot(times.ease, SEC, { pos: G4(-951.9, -47.35, 228.3), tgt: G4(-952.5, -48.45, 229.45), lens: 28 }, { pos: G4(-951.95, -47.3, 228.35), tgt: G4(-952.5, -48.3, 229.45), lens: 30 }) },
  ],
};
