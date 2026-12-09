// 7-趁乱取卷（转 4，第五轮 3.8 秒、第六轮抓卷提前 0.6 秒 → 3.2 秒，分镜见 剧本.md 与交卷 04）：彻底删除全部 21 块羊毛（1 块脚下 padWool + 20 块 wallWool）与原地站桩叹气！
// 趁东边爆楼级音爆刚落之乱，李樱以 72–85 m/s 破风爆发残影冲入并凌空翻入 #240 残屋 → 零羊毛硬落踏裂深板岩起火星石屑、斜滑急刹至箱前 →
// 一把掀盖箱子立刻变白蓝（Lootr 已开贴图），清晰露出两行「古卷 / +I 保护（最高为V）」（无顶边裁字），2.05s 抓出附魔紫光古卷并同帧清空槽位压入怀中 →
// 不等箱盖合严，二段借力东北残墙角以 78–80 m/s 爆发跃上北侧 z=221 8 格高墙断梁东端 (-950.5, -42.0, 221.5) 半蹲欲撤，精准对接 7-交手「瞥见 / 炸屋」。
// 画面外：监守者慢步至北墙根 handoffB3.warden 歪头听墙顶，黄叛与刘心忠伏低屏息于北墙东段顶。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { pointAt } from '@库/角色/着地.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { wardenChain, wardenStand, type WardenMove } from '@库/生物/监守者动作.ts';
import { sparksGlows, type SparkEmitter } from '@库/特效/火星.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { lootPose, mixPose } from '../../古城戏台/古城戏.ts';
import { add3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, sub3, win, yawFromTo, yawTrack, type MoveSeg } from '../动作/关键帧.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { scalarTrack } from '../动作/招式.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { bodyOf, footPath, hipPxOf, legTo, placeFeet, type Body } from '../动作/迈步.ts';
import { spots } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import * as b10 from './10-碎盾.ts';
import { clearFloor, endB3, endB3LiWall, forwardOf, gaitTable, kneelSafe, rightOf, runningPose, runSample, runSteps, sprint, tomeChestStand, wardenFrameState } from './转-共用.ts';
import type { Beat, BreakDef, EnvDef, HuangPanState, LiuState, LiYingState, PressedBlockDef, ScreenFx, WardenState } from './类型.ts';

const key = '7-趁乱取卷';
/** 第六轮抓卷提前 0.6 秒（手悬在古卷上 1.5 秒，整段只有这里慢，看片丙 12-05 第 17 条），后面跟着前移，段长 3.8 → 3.2 秒 */
const TAKE_EARLIER = 0.6;
const SEC = 3.8 - TAKE_EARLIER;
const { chest, chestId } = spots.tomeChest;

/** 爆发弧线：保持与原抛物弧完全一致的空间轨迹与安全弧顶（零穿墙、不撞顶），起跳瞬间拉升至 75–85 m/s 并在落点自然急刹 */
const burstArcTimed = (p0: V3, p1: V3, t0: number, t1: number, apex: number, power = 1.8): MoveSeg => ({
  t0,
  t1,
  at: (t) => {
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const w = 1 - Math.pow(1 - u, power);
    const p = lerpV(p0, p1, w) as V3;
    return [p[0], p[1], p[2] + 4 * apex * w * (1 - w)];
  },
});

// ---------- 实测坐标（交卷 04 §1.2 & §3.1，全实心底、零穿模） ----------
const ENTRY_START = G4(-948.5, -51.0, 217.2);
const HOP_FROM = G4(-948.6, -51.0, 224.4); // 蹬地翻越 #240 东北墙头起跳点
const LAND_SPOT = G4(-951.4, -50.0, 231.0); // 屋内零羊毛硬落硬刹点（实心深板岩）
const STAND = tomeChestStand; // (-952.5, -50.0, 229.5) #240 箱南开箱站位
const WALL_STEP = G4(-950.5, -47.0, 227.5); // #240 东北残墙角二段借力轻点（脚下 cracked_deepslate_bricks 实心）
export const HANDOFF_WALL = endB3LiWall; // (-950.5, -42.0, 221.5) z=221 8 格高墙断梁东端（相对北墙顶 0 遮挡，挡死箱子 12 格）

// ---------- 关键时间轴（精确对齐 借刀/界面.ts 与 借刀/声音.ts 契约，open/uiIn/take/tuck/uiOut 零漂移） ----------
export const times = {
  run0: 0,
  hop: 0.14,
  vaultCut: 0.24,
  land: 0.56,
  slideEnd: 0.86,
  open: 0.9,
  lidOpen: 0.9, // 抬盖瞬间 Lootr 切换已开白蓝贴图 old_chest_opened
  uiIn: 1.04, // 原版箱子界面弹出（0.15s 渐入）
  hoverTome: 1.16, // 格 11 悬停高亮，古卷说明框出齐后稳停 0.6s+ 清晰可读
  take: 2.65 - TAKE_EARLIER, // 左手抓出附魔紫光古卷，界面格 11 同帧变空、说明框收回
  tuck: 2.8 - TAKE_EARLIER, // 压入怀中（tuck → tuck + 0.18 收没）
  uiOut: 2.83 - TAKE_EARLIER, // 箱子界面 0.15s 淡出收起
  wallCut: 3.05 - TAKE_EARLIER, // 切镜 4「上墙」
  jump1Start: 3.08 - TAKE_EARLIER, // 不等箱盖合严直接起跳
  lidClose: 3.15 - TAKE_EARLIER, // 箱盖自然回落合上
  wallKick: 3.28 - TAKE_EARLIER, // 脚尖轻点东北残墙角借力（77.5 m/s 第一跃）
  jump2Start: 3.32 - TAKE_EARLIER, // 二段蹬出 80.4 m/s 爆发跃上 8 格高墙
  wallLand: 3.62 - TAKE_EARLIER, // 轻巧落定 z=221 断梁东端半蹲收势
  endA: SEC,
};

// ---------- 李樱（男）位移轨：72 m/s 冲入 → 84.5 m/s 翻越残墙 → 零羊毛硬落斜滑急刹 → 开箱抢卷 → 78/80 m/s 二段借力跃上 8 格高墙 ----------
const run = sprint([ENTRY_START, G4(-948.5, -51.0, 221.0), HOP_FROM], 0, 72, 0.02, 0.02);
/** 冲到 z 223.6（路边那格幽匿块跟前）的时刻 */
const RUN_SCRAPE_A = (() => {
  let lo = run.t0, hi = run.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (run.at(mid)[1] > G4(0, 0, 223.6)[1]) lo = mid;
    else hi = mid;
  }
  return Math.max(0, hi - 0.02);
})();
const runS = runSample(run.at, gaitTable(run.at, run.t0, run.t1));
// 飞越 #240 东北墙头（墙顶 y=-47），弧顶过 y=-45.8，脚底留足余量零穿墙，0.42s q=1.85 起跳峰速 84.5 m/s
const vault = burstArcTimed(HOP_FROM, LAND_SPOT, times.hop, times.land, 4.2, 1.85);
// 落地以后：落点蹲下卸力，PUSH 起朝箱子一窜，STOP 停在箱前。落点在箱前站位顺着来势再往前 1 米、往东 1.6 米，从落点直接滑过去就是倒着往回滑，
//   落点、站位、抓卷时刻又不挪：空中转身朝箱子、落地蹲稳，再顺着这一窜铲地滑停（用户 12-05：方块人肢体要像真人）
const PUSH = 0.6;
const STOP = 0.855;
const toChest: MoveSeg = { t0: times.land, t1: times.slideEnd, at: (a) => lerpV(LAND_SPOT, STAND, smootherstep01(win(a, PUSH, STOP))) as V3 };
// 第一跳：箱前 77.5 m/s 斜窜上东北残墙角；第二跳：脚尖轻点借力 80.4 m/s 跃上北侧 8 格高墙断梁东端
const hopCorner = burstArcTimed(STAND, WALL_STEP, times.jump1Start, times.wallKick, 1.35, 1.75);
const hopWall = burstArcTimed(WALL_STEP, HANDOFF_WALL, times.jump2Start, times.wallLand, 1.85, 1.75);
const move = moveTrack([
  run,
  holdAt(HOP_FROM, run.t1, times.hop),
  vault,
  toChest,
  holdAt(STAND, times.slideEnd, times.jump1Start),
  hopCorner,
  holdAt(WALL_STEP, times.wallKick, times.jump2Start),
  hopWall,
  holdAt(HANDOFF_WALL, times.wallLand, SEC),
]);

const chestMid = G4(chest[0] + 0.5, chest[1] + 0.5, chest[2] + 0.5);
const vaultYaw = yawFromTo(HOP_FROM, LAND_SPOT);
const slideYaw = yawFromTo(LAND_SPOT, STAND);
const faceChest = yawFromTo(STAND, chestMid);
const cornerYaw = yawFromTo(STAND, WALL_STEP);
const wallYaw = yawFromTo(WALL_STEP, HANDOFF_WALL);
const wallEastYaw = yawFromTo(HANDOFF_WALL, G4(-867.5, -45.0, 216.2)); // 落墙半蹲冷眼瞥向东边战场

const lootLow = (p: FigurePose, w: number): FigurePose => ({
  ...p,
  pitch: p.pitch * (1 - 0.5 * w),
  headPitch: (p.headPitch ?? 0) + 22 * w,
  headYaw: (p.headYaw ?? 0) + 14 * w,
  legR: p.legR + 44 * w,
  kneeR: (p.kneeR ?? 0) + 70 * w,
  legL: p.legL + 44 * w,
  kneeL: (p.kneeL ?? 0) + 70 * w,
});
const tucked = (p: FigurePose, w: number): FigurePose => ({
  ...p,
  armL: lerp(p.armL ?? 0, 20, w),
  armLRoll: lerp(p.armLRoll ?? 0, 50, w),
  elbowL: lerp(p.elbowL ?? 0, 105, w),
  headPitch: (p.headPitch ?? 0) + 18 * w,
});
/** 开箱蹲下（掀盖到抓卷）：openK 混进来的那一份 */
const lootAt = (a: number) => lootLow(lootPose(STAND, faceChest, Math.min(0.62, win(a, times.slideEnd, times.uiOut) * 1.3), 1), smoothstep01(win(a, times.slideEnd, times.open + 0.14)));

// ---------- 翻进残屋：左脚起跳 → 右膝领着跨过墙角、左腿收过来 → 下落那半截空中转身朝箱子、两腿往下探 → 落地 ----------
// 不两腿一齐抬平（上身直、大腿平、小腿垂，像坐在空中的椅子上，用户 12-05 说像伪人）：跨的时候一腿收一腿伸（.agents/memory/画面/方块人姿势.md）
const FLOOR = LAND_SPOT[2];
const flightJoints = poseTrack([
  { t: times.hop, pose: { pitch: -18, headPitch: 16, headYaw: 0, twist: -4, legR: 34, kneeR: 104, legL: 36, kneeL: 44, armR: -8, armRRoll: 0, elbowR: 66, armL: 38, armLRoll: 0, elbowL: 72 } },
  { t: 0.155, pose: { pitch: -20, headPitch: 18, twist: -6, legR: 56, kneeR: 98, legL: 10, kneeL: 20, armR: 10, armRRoll: -6, elbowR: 60, armL: 64, armLRoll: -6, elbowL: 54 } },
  { t: 0.19, pose: { pitch: -18, headPitch: 14, twist: -4, legR: 80, kneeR: 94, legL: -8, kneeL: 46, armR: 34, armRRoll: -18, elbowR: 48, armL: 84, armLRoll: -14, elbowL: 38 } },
  { t: 0.255, pose: { pitch: -10, headPitch: -4, twist: 0, legR: 58, kneeR: 36, legL: 34, kneeL: 92, armR: 66, armRRoll: -36, elbowR: 26, armL: 76, armLRoll: -40, elbowL: 24 } },
  { t: 0.31, pose: { pitch: -8, headPitch: -14, twist: 2, legR: 40, kneeR: 28, legL: 46, kneeL: 74, armR: 74, armRRoll: -42, elbowR: 22, armL: 82, armLRoll: -46, elbowL: 22 } },
  // 转身：头先、胸跟着往右转（twist 负），两腿往下伸着去接地
  { t: 0.39, pose: { pitch: -6, headPitch: -18, headYaw: -18, twist: -10, legR: 28, kneeR: 24, legL: 30, kneeL: 52, armR: 66, armRRoll: -38, elbowR: 26, armL: 74, armLRoll: -42, elbowL: 24 } },
  { t: 0.47, pose: { pitch: -8, headPitch: -20, headYaw: -10, twist: -6, legR: 22, kneeR: 22, legL: 18, kneeL: 36, armR: 58, armRRoll: -32, elbowR: 30, armL: 64, armLRoll: -36, elbowL: 28 } },
  { t: 0.545, pose: { pitch: -10, headPitch: -20, headYaw: 0, twist: 0, legR: 20, kneeR: 24, legL: 14, kneeL: 30, armR: 52, armRRoll: -28, elbowR: 34, armL: 58, armLRoll: -30, elbowL: 32 } },
]);
const flightYaw = yawTrack([{ t: times.hop, yaw: vaultYaw }, { t: 0.32, yaw: vaultYaw }, { t: 0.55, yaw: slideYaw }]);
const flightPose = (a: number): FigurePose => {
  const j = flightJoints(a);
  if (a < times.hop) {
    // 跑步最后一步左脚一落就蹬：起跳这一帧两脚已离地 0.13 格（停在地上的话，左脚得从跑步的落脚点平挪到身子底下，体检算脚滑）
    const p = placePose(j, HOP_FROM, flightYaw(a));
    return { ...p, ground: 0, loc: [HOP_FROM[0], HOP_FROM[1], HOP_FROM[2] + 0.13 - ((12 - hipPxOf({ ...p, ground: 1 })) * 1.875) / 32] };
  }
  return clearFloor({ ...placePose(j, move.at(a), flightYaw(a)), ground: 0 }, '李樱', FLOOR);
};

// ---------- 落地 → 蹲稳 → 左脚蹬、右脚迈出去落地铲着滑 → 左脚落在箱前 → 右脚挪一步、身子转正对箱子 ----------
// 两脚轮着来（左蹬、右落、左落、右挪），同真人跑两步急停；铲地的脚滑完要抬一下再踩实，一直不抬就成了站着往前飘
const goF = forwardOf(slideYaw), goR = rightOf(slideYaw);
const onFloor = (p: readonly number[], fwd: number, right: number): V3 => [p[0]! + goF[0] * fwd + goR[0] * right, p[1]! + goF[1] * fwd + goR[1] * right, FLOOR];
/** 下落末尾两脚往落脚点伸：REACH 起往落脚点挪，REACH_XY 挪到正上方，之后只往下 */
const REACH = 0.5;
const REACH_XY = 0.53;
const R_LIFT = 0.62; // 右脚先离地往前迈
const L_LIFT = 0.655; // 左脚蹬完离地
const TOUCH = 0.74; // 右脚着地开始铲
const SKID_END = 0.82;
const L_PLANT = 0.835; // 左脚落在箱前
const R_RESET = 0.825; // 右脚抬起来挪一步
/** 右脚挪好、身子转正对箱子到这一刻；开箱蹲下从这一路混过去 */
const SETTLE = 0.95;
const landR = onFloor(LAND_SPOT, 0.1, 0.13);
const landL = onFloor(LAND_SPOT, -0.07, -0.13);
// 停在箱前两脚照开箱蹲到底那一刻的脚，开箱蹲下、抓卷、起跳前转身都钉在这两点；右脚往前、左脚往后各错开一点（并排蹲两腿一模一样，体检算两腿对称）
const lootFull = lootAt(times.open + 0.14);
const toFace = forwardOf(faceChest);
const onStand = (side: 'footR' | 'footL', fwd: number): V3 => {
  const s = pointAt(lootFull, side);
  return [s[0]! + toFace[0] * fwd, s[1]! + toFace[1] * fwd, FLOOR];
};
const standR = onStand('footR', 0.05);
const standL = onStand('footL', -0.06);
// 起跳前身子转向东北墙角 45°：右脚跟着往右前挪一步（钉着不挪，转过去右腿收到身子中线上，两条小腿插在一起）
const [cornerR, cornerF] = [rightOf(cornerYaw), forwardOf(cornerYaw)];
const standR2: V3 = [STAND[0] + cornerR[0] * 0.14 + cornerF[0] * 0.08, STAND[1] + cornerR[1] * 0.14 + cornerF[1] * 0.08, FLOOR];
// 铲到最后脚停在身子稍后、离箱子留出一拳（膝盖往前顶着蹭上箱子，体检算撞了没碎）
const skidR = (a: number) => onFloor(toChest.at(a), lerp(0.18, -0.05, smoothstep01(win(a, TOUCH, SKID_END))), 0.1);
const footR = footPath([
  { t0: times.land, t1: R_LIFT, at: landR },
  { t0: TOUCH, t1: R_RESET, at: landR, slide: (a) => skidR(Math.min(a, SKID_END)) },
  { t0: SETTLE, t1: times.jump1Start - 0.15, at: standR, lift: 0.13 },
  { t0: times.jump1Start - 0.05, t1: 9, at: standR2, lift: 0.13 },
], 0.15, toChest.at);
// 左脚蹬完从身后摆上来
const footL = footPath([{ t0: times.land, t1: L_LIFT, at: landL }, { t0: L_PLANT, t1: 9, at: standL }], 0.14, toChest.at);
// 髋离地多高（像素）：蹬地那只脚在身后时髋不能高过腿够得着的（伸直了还够不着，脚就离了地）
const hipPx = scalarTrack([[times.land, 11.4], [0.575, 10.3], [0.59, 9.1], [0.605, 8.5], [0.615, 8.3], [R_LIFT, 8.4], [L_LIFT, 9.4], [0.7, 10.2], [TOUCH, 9.9], [0.77, 9.5], [0.8, 9.4], [L_PLANT, 9.3], [0.86, 9.4], [SETTLE, 9.6]]);
const landYaw = yawTrack([{ t: SKID_END, yaw: slideYaw }, { t: SETTLE, yaw: faceChest }]);
// 上身：落地前倾压低、抬头看箱子；左腿蹬右腿迈，左手往前右手往后摆；铲地上身往后靠、两手张开；停下右手伸向箱盖
const landUpper = poseTrack([
  { t: times.land, pose: { pitch: -10, headPitch: -20, headYaw: 0, twist: 0, armR: 52, armRRoll: -28, elbowR: 34, armL: 58, armLRoll: -30, elbowL: 32 } },
  { t: 0.6, pose: { pitch: -30, headPitch: 16, armR: 34, armRRoll: -16, elbowR: 46, armL: 42, armLRoll: -20, elbowL: 42 } },
  { t: 0.615, pose: { pitch: -32, headPitch: 18, twist: 0 } },
  { t: L_LIFT, pose: { pitch: -24, headPitch: 14, twist: -8, armR: -14, armRRoll: -6, elbowR: 52, armL: 62, armLRoll: -10, elbowL: 44 } },
  { t: TOUCH, pose: { pitch: -12, headPitch: 2, twist: -2, armR: 40, armRRoll: -30, elbowR: 34, armL: 50, armLRoll: -24, elbowL: 36 } },
  { t: 0.79, pose: { pitch: -4, headPitch: -8, twist: 0, armR: 52, armRRoll: -20, elbowR: 30, armL: 36, armLRoll: -22, elbowL: 36 } },
  { t: SETTLE, pose: { pitch: -14, headPitch: -18, headYaw: 0, twist: 0, armR: 34, armRRoll: 2, elbowR: 18, armL: 14, armLRoll: 2, elbowL: 24 } },
]);
const landPose = (a: number): FigurePose => {
  const j = landUpper(a);
  const body: Body = { loc: toChest.at(a), yaw: landYaw(a), pitch: j.pitch, hipPx: hipPx(a) };
  return placeFeet(placePose(j, toChest.at(a)), body, footR(a), footL(a));
};
/** 停在箱前（开箱蹲下从它混过去）：ground 1 才和开箱姿势接得上 */
const arriveAt = (a: number): FigurePose => ({ ...landPose(Math.min(a, SETTLE)), loc: STAND, ground: 1 });

/**
 * 箱前：一把掀盖 → 扫描保护古卷 → take 左手快手抓出附魔紫光古卷 → tuck 起 0.18s 压入怀中收起 → 眼神转向东北蓄力起跳。
 * 两脚钉在箱前（蹲下、起跳前转身时脚不滑），腿按这一刻的髋高重解；起跳前最后几帧髋往上顶、两腿蹬直（不蹬就飞起来像被吊起来）
 */
const atChest = (a: number): LiYingState => {
  const openK = smoothstep01(win(a, times.slideEnd, times.open + 0.14));
  const base = mixPose(arriveAt(a), lootAt(a), openK);
  const tuckEnd = times.tuck + 0.18;
  const tuckW = smoothstep01(win(a, times.tuck, tuckEnd));
  const turnPrep = smoothstep01(win(a, times.jump1Start - 0.12, times.jump1Start));
  const pose = tucked(base, tuckW);
  const yaw = lerp(faceChest, nearAngle(faceChest, cornerYaw), turnPrep);
  const mixed = turnPrep > 0 ? mixPose({ ...pose, yaw }, placePose({ ...poses.dash, pitch: -24 }, STAND, yaw), turnPrep * 0.75) : pose;
  const body = bodyOf(mixed, FLOOR);
  const push = smoothstep01(win(a, times.jump1Start - 0.07, times.jump1Start));
  const finalPose = placeFeet(mixed, { ...body, hipPx: lerp(body.hipPx, 11.8, push) }, footR(a), footL(a));
  return {
    pose: { ...finalPose, headYaw: (finalPose.headYaw ?? 0) - 24 * turnPrep },
    blade: sheathed,
    // 与 界面.ts 统一取 >= take - 1e-4，杜绝抓卷那一帧因浮点边界差 1e-15 出现 1 帧双卷或空手交错
    handL: a >= times.take - 1e-4 && a < tuckEnd ? 'tome' : undefined,
    handLScale: 1 - smoothstep01(win(a, tuckEnd - 0.12, tuckEnd)),
  };
};
/** 蹬离地那一刻的姿势 */
const takeoffPose = atChest(times.jump1Start - 1e-6).pose;
export const liYingAt = (a: number): LiYingState => {
  const p = move.at(a);
  if (a < run.t1) return { pose: runningPose(runS, a), blade: sheathed, afterimage: 'highSpeed' };
  if (a < REACH) return { pose: flightPose(a), blade: sheathed, afterimage: 'highSpeed' };
  if (a < times.land) {
    // 下落末尾两脚往落脚点伸：先挪到落脚点正上方，再只往下（贴着地平挪体检算脚滑）
    const air = flightPose(a);
    const w = smoothstep01(win(a, REACH, REACH_XY));
    const toward = (s: readonly number[], g: V3) => [lerp(s[0]!, g[0], w), lerp(s[1]!, g[1], w), Math.max(FLOOR, s[2]!)];
    return { pose: placeFeet(air, bodyOf(air, FLOOR), toward(pointAt(air, 'footR'), landR), toward(pointAt(air, 'footL'), landL)), blade: sheathed, afterimage: 'highSpeed' };
  }
  // 零羊毛硬落深板岩，蹲稳了朝箱子一窜，鞋底铲着地滑到箱前、伸手探向箱盖
  if (a < times.slideEnd) return { pose: landPose(a), blade: sheathed, afterimage: smoothstep01(win(a, times.land, times.slideEnd)) < 0.65 };
  if (a < times.jump1Start) return atChest(a);
  if (a < times.wallKick) {
    const k = win(a, times.jump1Start, times.wallKick);
    const air = { ...mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k)), ground: 0, pitch: -16 };
    // 蹬离地那几帧从蹬直的起跳姿势收成腾空姿势（一帧换过去，腿、手一下就跳到别处）：两腿先还伸向蹬地的那两点（够不着，伸直了指过去），再收起来
    const tk = smoothstep01(win(a, times.jump1Start, times.jump1Start + 0.08));
    const j = { ...mixJoints(full(takeoffPose), air, tk), ground: 0 };
    const body: Body = { loc: [p[0], p[1], FLOOR], yaw: cornerYaw, pitch: j.pitch, hipPx: 12 + ((p[2] - FLOOR) * 32) / 1.875 };
    const [r, l] = [legTo(body, 'R', standR2), legTo(body, 'L', standL)];
    const legs = { legR: lerp(r.leg, air.legR, tk), kneeR: lerp(r.knee, air.kneeR ?? 0, tk), legRRoll: lerp(r.roll, air.legRRoll ?? 0, tk), legL: lerp(l.leg, air.legL, tk), kneeL: lerp(l.knee, air.kneeL ?? 0, tk), legLRoll: lerp(l.roll, air.legLRoll ?? 0, tk) };
    return { pose: clearFloor(placePose({ ...j, ...legs }, p, cornerYaw), '李樱', STAND[2]), blade: sheathed, afterimage: 'highSpeed' };
  }
  if (a < times.jump2Start) {
    // 0.05s 脚尖轻点东北残墙角瞬间借力蹬出（窄墙顶保持微蹲不深跪，防止小腿擦边）
    const k = smoothstep01(win(a, times.wallKick, times.jump2Start));
    const yaw = lerp(cornerYaw, nearAngle(cornerYaw, wallYaw), k);
    return { pose: kneelSafe((w) => placePose(mixJoints(full(poses.tense), full(poses.dash), k * (1 - 0.4 * w)), WALL_STEP, yaw), '李樱', 0.01), blade: sheathed, afterimage: 'highSpeed' };
  }
  if (a < times.wallLand) {
    // 30 m/s 二段斜跃直扑北侧 8 格高墙断梁东端
    const k = win(a, times.jump2Start, times.wallLand);
    const j = mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k));
    return { pose: clearFloor({ ...placePose(j, p, wallYaw), ground: 0, pitch: -14 }, '李樱', WALL_STEP[2]), blade: sheathed, afterimage: 'highSpeed' };
  }
  // 轻巧落定 z=221 高墙断梁东端半蹲收势，头微转向东边战场准备脱身（完美对接 7-交手「瞥见」）
  const settleK = smoothstep01(win(a, times.wallLand, SEC));
  const yaw = lerp(wallYaw, nearAngle(wallYaw, wallEastYaw), settleK);
  const wallCrouch = { ...poses.tense, pitch: -16, legR: 28, kneeR: 38, legL: -14, kneeL: 24, armR: 24, armRRoll: 40, elbowR: 68 };
  const crouchEnd = kneelSafe((w) => placePose(mixJoints(full(wallCrouch), full(poses.tense), w * 0.6), HANDOFF_WALL, yaw), '李樱', 0.01);
  return {
    pose: {
      ...crouchEnd,
      headYaw: lerp(0, -14, settleK),
      headPitch: lerp(-10, 2, settleK),
    },
    blade: sheathed,
  };
};

// ---------- 画面外三者：精确接续 7-碎盾 段尾并落位 handoffB3 ----------
const b10End = b10.endA;
const topMid = lerpV(endB3.hp, endB3.liu, 0.5) as V3;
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

// ---------- 零羊毛硬落踏裂深板岩、鞋底摩擦火星、破风残影 ----------
const pressedBlocks: PressedBlockDef[] = [
  {
    t: times.land,
    at: LAND_SPOT,
    radius: 1.15,
    crackRadius: 2.0,
    strength: 0.9,
    keepCenterStandable: true,
    tiltRangeDeg: [6, 14],
    reliefScale: 0.38,
    crackStageRange: [4, 7],
    // 严格保护 #240 箱底、开箱站位，并避让西南近机位 (-953,-51,231) 与李樱左腰刀鞘尾伸入格 (-953,-51,230)（防挡滑刹火星与刀鞘尾穿压斜块）
    excludeCells: [
      [-953, -51, 228],
      [-953, -50, 228],
      [-953, -51, 229],
      [-953, -50, 229],
      [-953, -51, 230],
      [-953, -51, 231],
    ],
    seed: 2205,
  },
];

// 硬落踏地、右脚铲地鞋底摩擦溅起一小簇亮橙火星（故事秒）：落地一下，铲地那几帧跟着右脚
const slideDirBack = norm3(sub3(LAND_SPOT, STAND));
const slideSparks: SparkEmitter[] = [times.land, TOUCH + 0.005, TOUCH + 0.03, TOUCH + 0.055].map((t, i) => ({
  sec: storyAt(key, t),
  at: add3(i ? (footR(t) as V3) : LAND_SPOT, [0, 0, 0.08]),
  dir: norm3(add3(slideDirBack, [0, 0, 0.35])),
  count: 7,
  speed: [2.8, 5.8],
  spread: 32,
  life: [0.16, 0.34],
  width: 0.012,
  intensity: 1.35,
  ground: LAND_SPOT[2],
  seed: 2230 + i,
}));
const slideFx = (storySec: number): ScreenFx => ({ glows: sparksGlows(slideSparks, storySec) });

const env: EnvDef[] = [
  ...runSteps(runS, run.t0, run.t1, 2204),
  { kind: 'landing', t: times.land, at: LAND_SPOT, strength: 1.0, cracks: false, seed: 2201 },
  { kind: 'landing', t: times.wallKick, at: WALL_STEP, strength: 0.45, cracks: false, seed: 2202 },
  { kind: 'landing', t: times.wallLand, at: HANDOFF_WALL, strength: 0.55, cracks: false, seed: 2203 },
];

const speedDashes: SpeedDashSpec[] = [
  // 72–84.5 m/s 破风冲入与凌空翻越残墙
  {
    t0: 0,
    t1: times.land,
    posAt: (x) => add3(move.at(x), [0, 0, 1.0]),
    style: 'wind',
    minSpeed: 22,
    fullSpeed: 80,
    cone: { radius: 1.35, length: 4.5, rings: 2, opacity: 0.84 },
    streaks: { count: 34, radiusRange: [0.85, 3.0], length: 1.15 },
    ribbon: { lengthSec: 0.12, width: 0.36 },
    seed: 2251,
  },
  // 二段借力 78–80.4 m/s 爆发跃上北侧 8 格高墙
  {
    t0: times.jump1Start,
    t1: times.wallLand,
    posAt: (x) => add3(move.at(x), [0, 0, 1.0]),
    style: 'wind',
    minSpeed: 22,
    fullSpeed: 78,
    cone: { radius: 1.25, length: 4.0, rings: 2, opacity: 0.78 },
    streaks: { count: 28, radiusRange: [0.8, 2.8], length: 1.05 },
    ribbon: { lengthSec: 0.11, width: 0.32 },
    seed: 2252,
  },
];

// 72 m/s 冲入时右半身擦上路边那格幽匿块（-950, -51, 224），撞出一个坑（撞了没碎清单 12-05）
const breaks: BreakDef[] = [
  { t: RUN_SCRAPE_A, kind: 'sphere', center: G4(-949.6, -50.4, 224.0), radius: 1.15, push: [0.6, -0.8, 0.3], scaleMode: 'mountain', maxDebris: 14, chips: 60, dust: 0.4, seed: 2207 },
];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  // 彻底零羊毛（原 1 块 padWool + 20 块 wallWool 全部删除）
  wool: [],
  chests: [{ chestId, open: times.lidOpen, close: times.lidClose }],
  pressedBlocks,
  breaks,
  env,
  speedDashes,
  fx: slideFx,
  shots: [
    // 镜 1 冲入：沿北巷中轴 x=-948.4 略退至残屋南侧开阔高点，匀速大圆云台平滑跟摇（总转角收敛至 ~24°），彻底消除 15,077°/s² 贴脸暴甩，稳稳框住 72–85 m/s 破风疾冲跃向墙头全过程
    {
      name: '冲入',
      t0: 0,
      t1: times.vaultCut,
      cam: glideShot(
        0,
        times.vaultCut,
        { pos: G4(-948.4, -45.6, 231.2), tgt: lerpV(add3(move.at(0), [0, 0, 1.0]), add3(move.at(times.vaultCut * 0.5), [0, 0, 1.0]), 0.35) as V3, lens: 18 },
        { pos: G4(-948.4, -45.0, 230.6), tgt: add3(move.at(times.vaultCut), [0, 0, 1.0]), lens: 18 },
        0,
      ),
    },
    // 镜 2 翻刹：屋内西南低角平滑微推，凌空翻入无羊毛残屋硬落踏裂深板岩起火星斜滑急刹至箱前
    {
      name: '翻刹',
      t0: times.vaultCut,
      t1: times.open,
      cam: dollyShot(times.vaultCut, times.open, { pos: G4(-954.2, -48.6, 232.2), tgt: G4(-950.6, -46.8, 227.5), lens: 20 }, { pos: G4(-953.9, -48.7, 231.6), tgt: G4(-952.5, -49.0, 229.6), lens: 20 }),
    },
    // 镜 3 抢卷：箱子西偏南上方后退 0.35m（x=-954.45，西墙在 -956 安全净空）并微抬看点不裁李樱头顶，兼顾顶部古卷提示不裁字与手中紫光古卷入画
    {
      name: '抢卷',
      t0: times.open,
      t1: times.wallCut,
      cam: dollyShot(times.open, times.wallCut, { pos: G4(-954.45, -48.35, 228.9), tgt: G4(-952.6, -49.15, 229.1), lens: 19 }, { pos: G4(-954.35, -48.25, 229.1), tgt: G4(-952.5, -49.0, 229.3), lens: 19 }),
    },
    // 镜 4 上墙：残屋东侧高机位大圆平滑跟升至落墙顶时刻 wallLand 顺滑收停，消除二段蹬墙 3 次俯仰反号并全程居中 0 出画
    {
      name: '上墙',
      t0: times.wallCut,
      t1: 99,
      cam: smoothShot(
        times.wallCut,
        SEC,
        glideShot(
          times.wallCut,
          times.wallLand + 0.02,
          { pos: G4(-946.8, -44.0, 229.2), tgt: add3(move.at(times.wallCut), [0, 0, 1.3]), lens: 18 },
          { pos: G4(-946.0, -40.8, 224.8), tgt: add3(move.at(SEC), [0, 0, 1.0]), lens: 18 },
          0.25,
        ),
        { posSigmaSec: 0.08, posZSigmaSec: 0.08, dirSigmaSec: 0.09 },
      ),
    },
  ],
};
