// 7-监守者钻出（转 2，2.8 秒，分镜见 剧本.md）：地一裂监守者就炸出来——破土那一下周围一圈地面炸开、开坑、碎块掀飞（爆墙级，用户 12-05 第 3 条），
// 监守者头肩两臂一下子炸出地面、约 2 倍速爬出站直就嗅（原版慢爬那截切镜跳过）；两个追兵被气浪掀开、落地就 26～28 m/s 疾退躲进 16 米外东南残垣石墙掩体；
// 李樱无声西跃至 17.2 米外既有白羊毛；尾镜石墙后黄叛探头瞥见西边欲走的李樱、恨急攥弓蓄势。全程无台词。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { movePoint, wardenChain, yawToward, type WardenMove } from '@库/生物/监守者动作.ts';
import { wardenSniff } from '@库/生物/监守者招式.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import { storyAt } from '../时钟.ts';
import { clearFloor, flat, gaitTable, kneelSafe, pulseTrain, runningPose, runSample, runSteps, sprint, startB2, wardenFrameState } from './转-共用.ts';
import { actionTime, type Beat, type BlockPos, type BreakDef, type EnvDef, type HitEvent, type HuangPanState, type LiuState, type LiYingState, type PressedBlockDef, type PulseDef, type ScreenFx, type WardenState } from './类型.ts';

const key = '7-监守者钻出';
const SEC = 2.8;
const W = startB2.warden;
const HP0 = startB2.hp;
const LIU0 = startB2.liu;
const LI0 = startB2.li;

// ---------- 实测场地关键坐标（游戏坐标 → G4 场景坐标，零穿模零遮挡） ----------
const HP_LAND = G4(-856.2, -51.0, 217.2); // 越过白羊毛 [-861,-51,216] 后的疾冲落点
// 东南残垣 (-855, 228..230) 东面墙面在 x=-854.0、北侧矮块 [-854,-51,227] 南面在 z=228.0；
// 站位纯向东移至 x=-852.85（保持 z=229.0 避开北侧矮块），对西墙留足 1.15m 净空，彻底消除尾镜探头时左臂与长弓穿入幽匿墙（同步由 09-借刀 继承起跑）
export const HP_COVER = G4(-852.85, -51.0, 229.0); // 距 W 16.16m
const LIU_LAND = G4(-862.3, -51.0, 223.2); // 急跃东南落点（避开地坑与感测体；往东挪一格，离「破土」机位远点，不从镜头底下飞过）
// 往东北让 0.25 格：原来冲进来时头、腿擦着 (-852, -51..-50, 231)、(-855, -50, 230) 两格没碎（撞了没碎清单 12-05）
export const LIU_COVER = G4(-853.3, -51.0, 230.25); // 东南残垣 (-855, 229..230) 东后掩体（距 W 16.6m）
export const LI_SAFE = G4(-881.5, -50.0, 217.5); // 承组既有白羊毛 [-882,-51,217] 上（距 W 17.23m，无声落定）

// ---------- 时刻（段内动作秒；本段无打击停顿，动作秒 = 画面秒） ----------
/** 开始钻（段首前 0.25 秒：6-第四声 地裂以后，地底下先拱） */
export const emergeA = startB2.emergeStory - storyAt(key, 0);
const BURST = 0.08; // 破土：头、两爪顶穿地面，周围一圈炸开
// 破土那一刻钻出动画播到第几秒：原版钻出身子在 1.2～2.88 秒一直埋在地下 2 格（只露头顶），3.76 秒才拱到半身；
//   这里段首到破土 0.08 秒从 0.45 冲到 3.3，头、肩、两臂一下子炸出地面（12-05 静帧看过：停在 2 秒附近整镜只看得见尘和碎块）
const E_BURST = 3.3;
const CUT = 0.9; // 破土 → 站起威压 切镜，切的时候跳过一截原版慢爬（4.7 → 5.0）
const SKIP_FROM = 4.7;
const SKIP_TO = 5.0;
const STAND = 1.7; // 彻底撑起站直，立刻接原版仰头嗅探
// 破土以后约 2 倍速爬出、站直（用户 12-05 第 3 条「钻出来的前摇应该加速」；看片丙表 A：原来露头到站直 3 秒）
const RATE1 = (SKIP_FROM - E_BURST) / (CUT - BURST);
const RATE2 = (6.68 - SKIP_TO) / (STAND - CUT);
// 段首那一刻播到 0.45 秒：钻出的轰隆声按「段首往前推播了多久」定起点，推到上一场末尾半秒以外会落进收刀死静被掐掉（声音.ts 的 place、applySilence）
const E_HEAD = 0.45;
/** 段内秒 → 钻出动画播到第几秒（超过 6.68 = 播完） */
export const emergeAnimAt = (a: number) =>
  a < 0 ? (E_HEAD * (a - emergeA)) / -emergeA : a < BURST ? E_HEAD + ((E_BURST - E_HEAD) * a) / BURST : a < CUT ? E_BURST + (a - BURST) * RATE1 : SKIP_TO + (a - CUT) * RATE2;

// 破土那一下两人被气浪一掀，落地就跑
const HP_COIL0 = BURST + 0.02;
const HP_JUMP0 = BURST + 0.08;
const HP_JUMP1 = HP_JUMP0 + 0.28;
const LIU_COIL0 = BURST + 0.03;
const LIU_JUMP0 = BURST + 0.09;
const LIU_JUMP1 = LIU_JUMP0 + 0.24;
const LI_SHOT = 1.75; // 切去「李樱退开」
const LI_COIL0 = LI_SHOT + 0.03;
const LI_JUMP0 = LI_SHOT + 0.1;
const LI_JUMP1 = LI_JUMP0 + 0.32;
const SPY_SHOT = 2.3; // 切去「掩体盯梢」

export const times = { emergeA, cut: CUT, stand: STAND, liJump0: LI_JUMP0, liJump1: LI_JUMP1, endA: SEC };

// ---------- 监守者：破土 → 站直转向东南（追兵逃离方向）→ 空场原地仰头原版嗅探 ----------
const faceHp0E = yawToward(W, HP0);
export const wardenFaceCoverE = yawToward(W, HP_COVER);
const emerge: WardenMove = {
  name: '钻出',
  t0: -10,
  t1: STAND,
  at: (t) => {
    const e = emergeAnimAt(t);
    // 站起阶段循着东南逃跑动静把身子朝向转到东南掩体方向，站直即接原版嗅探
    const turnK = smoothstep01(win(t, CUT + 0.15, STAND - 0.1));
    const entityYaw = lerp(faceHp0E, nearAngle(faceHp0E, wardenFaceCoverE), turnK);
    return { p: W, entityYaw, props: { sec: t, ...(e < 6.68 ? { 钻出: Math.max(0, e) } : {}), tendril: pulseTrain(t, 0.72, 0.42, 0.08) } };
  },
  events: [],
  keys: [{ name: '站直', sec: STAND }],
  end: { p: W, entityYaw: wardenFaceCoverE },
};
/** 站直后的原版嗅探动作（7-借刀 接着用同一个动作，传负 startSec 跨段无缝衔接） */
export const wardenSniffMove = (startSec: number): WardenMove => wardenSniff({ from: { p: W, entityYaw: wardenFaceCoverE }, startSec });
export const wardenMove = wardenChain([emerge, wardenSniffMove(STAND)], 0.12);
export const wardenAt = (a: number): WardenState => {
  const s = wardenFrameState(wardenMove, a, 30);
  // 站直嗅探期保持高频触须闪烁，强化盲兽索敌威压
  return a >= STAND ? { ...s, tendril: 0.35 + 0.65 * pulseTrain(a, 0.38, 0.24) } : s;
};
export const wardenHeadAt = (a: number): V3 => {
  const e = emergeAnimAt(a);
  if (e < 6.64) {
    const h = e < 0.8 ? 0.2 : e < 3.22 ? lerp(0.35, 1.6, (e - 0.8) / 2.42) : lerp(1.6, 2.6, smoothstep01((e - 3.22) / 3.42));
    return add3(W, [0, 0, h]);
  }
  return movePoint(wardenMove.at(a), 'mouth');
};

// ---------- 工具：看向目标点的头转角 ----------
const lookAt = (feet: V3, yaw: number, to: V3, eye = 1.62) => {
  const headYaw = Math.max(-68, Math.min(68, nearAngle(0, yawFromTo(feet, to) - yaw)));
  const headPitch = Math.max(-42, Math.min(42, (Math.atan2(to[2] - feet[2] - eye, Math.hypot(to[0] - feet[0], to[1] - feet[1])) * 180) / Math.PI));
  return { headYaw, headPitch };
};

// ---------- 黄叛：破土 0.22s 瞬间爆发 → 23 m/s 腾空越白羊毛 → 28 m/s 疾冲急刹躲东南残垣 → 尾镜探头盯西边李樱 ----------
// 越过白羊毛 [-861,-51,216]（顶面 y=-50），弧高取 1.85m 保证团身脚底完全掠过羊毛顶零穿模
const hpVault = arcMoveTimed(HP0, HP_LAND, HP_JUMP0, HP_JUMP1, 1.85);
const hpSprint = sprint(
  [HP_LAND, G4(-855.0, -51.0, 220.5), G4(-854.5, -51.0, 224.2), G4(-851.8, -51.0, 226.2), G4(-851.8, -51.0, 228.5), HP_COVER],
  HP_JUMP1,
  28,
  0.04,
  0.14,
);
const hpMove = moveTrack([holdAt(HP0, 0, HP_JUMP0), hpVault, hpSprint, holdAt(HP_COVER, hpSprint.t1, SEC)]);
const hpRunS = runSample(hpSprint.at, gaitTable(hpSprint.at, hpSprint.t0, hpSprint.t1));
const hpYaw0 = yawFromTo(HP0, W);
const hpVaultYaw = yawFromTo(HP0, HP_LAND);
// 贴石墙背靠姿态朝东偏北（让北沿探头望西边李樱时左臂与长弓远离 x=-854 幽匿墙面零穿墙）
const hpCoverYaw = yawFromTo(HP_COVER, G4(-851.4, -51.0, 227.4));
const hpSpyYaw = yawFromTo(HP_COVER, G4(-853.6, -51.0, 225.2));
const hpCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '黄叛');

export const huangPanAt = (a: number): HuangPanState => {
  const p = hpMove.at(a);
  if (a < HP_COIL0) {
    // 破土瞬间惊缩抬眼
    const k = smoothstep01(win(a, 0, HP_COIL0));
    const look = lookAt(HP0, hpYaw0, wardenHeadAt(a));
    return {
      pose: {
        ...placePose(poses.tense, HP0, hpYaw0),
        pitch: lerp(-8, 6, k),
        headYaw: look.headYaw * k,
        headPitch: lerp(-24, look.headPitch, k),
        armL: 34,
        armR: 28,
      },
      bowPull: 0,
    };
  }
  if (a < HP_JUMP0) {
    // 80ms 极速屈膝转向蓄力
    const k = smoothstep01(win(a, HP_COIL0, HP_JUMP0));
    const yaw = lerp(hpYaw0, nearAngle(hpYaw0, hpVaultYaw), k);
    return {
      pose: kneelSafe((w) => placePose(mixJoints(full(poses.tense), full(poses.dash), k * (1 - 0.35 * w)), HP0, yaw), '黄叛'),
      bowPull: 0,
    };
  }
  if (a < HP_JUMP1) {
    // 23 m/s 腾空越白羊毛
    const k = win(a, HP_JUMP0, HP_JUMP1);
    const j = mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k));
    const pose = { ...placePose(j, p, hpVaultYaw), ground: 0, pitch: lerp(-24, -10, k) };
    return { pose: clearFloor(pose, '黄叛', HP0[2]), bowPull: 0, afterimage: 'highSpeed' };
  }
  if (a < hpSprint.t1) {
    // 28 m/s 疾冲绕入东南残垣东后
    return { pose: runningPose(hpRunS, a), bowPull: 0, afterimage: 'highSpeed' };
  }
  if (a < hpSprint.t1 + 0.22) {
    // 急刹侧滑刹进石墙掩体
    const k = smoothstep01(win(a, hpSprint.t1, hpSprint.t1 + 0.22));
    const arriveYaw = yawFromTo(G4(-851.8, -51.0, 228.5), HP_COVER);
    const yaw = lerp(arriveYaw, nearAngle(arriveYaw, hpCoverYaw), k);
    return { pose: hpCrouch(HP_COVER, yaw, 0.35 + 0.45 * k), bowPull: 0 };
  }
  if (a < SPY_SHOT) {
    // 背贴 3 米厚石墙压低重心大口喘息
    const pant = Math.sin((a - hpSprint.t1) * 9.0) * Math.max(0.25, 1 - win(a, 1.2, SPY_SHOT) * 0.7);
    const base = hpCrouch(HP_COVER, hpCoverYaw, 0.78);
    return {
      pose: {
        ...base,
        pitch: (base.pitch ?? -6) - 6 + 3.2 * pant,
        headPitch: -4 + 4.5 * pant,
        headYaw: 28,
        armL: 38 + 4 * pant,
        elbowL: 64,
        armR: 32,
        elbowR: 54,
      },
      bowPull: 0,
    };
  }
  // 掩体盯梢：探向石墙北沿直盯西边刚落定的李樱，左臂攥紧长弓、右腿蓄力准备冲出
  const spy = smoothstep01(win(a, SPY_SHOT, SPY_SHOT + 0.25));
  const coil = smoothstep01(win(a, SPY_SHOT + 0.27, SEC));
  const yaw = lerp(hpCoverYaw, nearAngle(hpCoverYaw, hpSpyYaw), spy);
  const look = lookAt(HP_COVER, yaw, add3(LI_SAFE, [0, 0, 1.4]));
  const base = hpCrouch(HP_COVER, yaw, lerp(0.8, 0.62, coil));
  // 往前探多少，两腿就往前送多少（屁股往后坐）：原来腿照蹲姿不动、只把上身往前压 18°，重心落在脚尖前 0.24 格（姿势体检：重心出脚，用户 12-05 要像真人）
  const lean = 10 * spy + 8 * coil;
  return {
    pose: {
      ...base,
      pitch: (base.pitch ?? -6) - lean,
      legR: base.legR + lean,
      legL: base.legL + lean,
      twist: 14 * spy + 10 * coil,
      headYaw: lerp(28, look.headYaw, spy),
      headPitch: lerp(-2, look.headPitch, spy),
      armL: lerp(34, 40, spy) + 3 * coil,
      armLRoll: 10 * spy,
      elbowL: lerp(64, 58, spy),
      armR: lerp(32, 46, coil),
      elbowR: lerp(54, 42, coil),
    },
    bowPull: 0,
  };
};

// ---------- 刘心忠：同步急跃 SE（20 m/s）→ 26 m/s 疾冲滑进同一石墙南端 → 察觉黄叛异动猛绷 ----------
const liuVault = arcMoveTimed(LIU0, LIU_LAND, LIU_JUMP0, LIU_JUMP1, 0.85);
const liuSprint = sprint(
  [LIU_LAND, G4(-859.2, -51.0, 224.6), G4(-855.2, -51.0, 225.0), G4(-851.8, -51.0, 226.2), G4(-851.8, -51.0, 230.1), LIU_COVER],
  LIU_JUMP1,
  26,
  0.04,
  0.14,
);
const liuMove = moveTrack([holdAt(LIU0, 0, LIU_JUMP0), liuVault, liuSprint, holdAt(LIU_COVER, liuSprint.t1, SEC)]);
const liuRunS = runSample(liuSprint.at, gaitTable(liuSprint.at, liuSprint.t0, liuSprint.t1), undefined, { height: liuHeight });
const liuYaw0 = yawFromTo(LIU0, W);
const liuVaultYaw = yawFromTo(LIU0, LIU_LAND);
const liuCoverYaw = yawFromTo(LIU_COVER, HP_COVER);
const liuCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '刘心忠');

export const liuAt = (a: number): LiuState => {
  const p = liuMove.at(a);
  if (a < LIU_COIL0) {
    const k = smoothstep01(win(a, 0, LIU_COIL0));
    const look = lookAt(LIU0, liuYaw0, wardenHeadAt(a), 1.72);
    return {
      pose: {
        ...placePose(poses.tense, LIU0, liuYaw0),
        pitch: lerp(-6, 6, k),
        headYaw: look.headYaw * k,
        headPitch: lerp(-22, look.headPitch, k),
        armR: 48,
        elbowR: 52,
      },
    };
  }
  if (a < LIU_JUMP0) {
    const k = smoothstep01(win(a, LIU_COIL0, LIU_JUMP0));
    const yaw = lerp(liuYaw0, nearAngle(liuYaw0, liuVaultYaw), k);
    return { pose: kneelSafe((w) => placePose(mixJoints(full(poses.tense), full(poses.dash), k * (1 - 0.35 * w)), LIU0, yaw), '刘心忠') };
  }
  if (a < LIU_JUMP1) {
    const k = win(a, LIU_JUMP0, LIU_JUMP1);
    const j = mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k));
    return { pose: clearFloor({ ...placePose(j, p, liuVaultYaw), ground: 0, pitch: -16 }, '刘心忠', LIU0[2]), afterimage: 'highSpeed' };
  }
  if (a < liuSprint.t1) {
    return { pose: runningPose(liuRunS, a), afterimage: 'highSpeed' };
  }
  if (a < liuSprint.t1 + 0.22) {
    const k = smoothstep01(win(a, liuSprint.t1, liuSprint.t1 + 0.22));
    const arriveYaw = yawFromTo(G4(-851.8, -51.0, 230.1), LIU_COVER);
    const yaw = lerp(arriveYaw, nearAngle(arriveYaw, liuCoverYaw), k);
    return { pose: liuCrouch(LIU_COVER, yaw, 0.35 + 0.45 * k) };
  }
  // 贴石墙喘息戒备；察觉黄叛眼神不对、身子猛然一绷准备拉住他
  const pant = Math.sin((a - liuSprint.t1) * 8.4) * Math.max(0.2, 1 - win(a, 1.2, SPY_SHOT) * 0.75);
  const alarm = smoothstep01(win(a, SPY_SHOT + 0.12, SPY_SHOT + 0.4));
  const lookW = lookAt(LIU_COVER, liuCoverYaw, add3(W, [0, 0, 2.2]), 1.72);
  const lookHp = lookAt(LIU_COVER, liuCoverYaw, add3(HP_COVER, [0, 0, 1.4]), 1.72);
  const base = liuCrouch(LIU_COVER, liuCoverYaw, lerp(0.82, 0.72, alarm));
  // 往前压多少，两腿就往前送多少（喘气那一下起伏不算）：原来腿不动、上身多压 12°，重心落在脚尖前 0.18 格（姿势体检：重心出脚）
  const lean = 4 + 8 * alarm;
  return {
    pose: {
      ...base,
      pitch: (base.pitch ?? -6) - lean + 2.8 * pant,
      legR: base.legR + lean,
      legL: base.legL + lean,
      headYaw: lerp(lookW.headYaw, lookHp.headYaw, alarm),
      headPitch: lerp(lookW.headPitch, lookHp.headPitch, alarm) + 3 * pant,
      armR: lerp(54, 44, alarm),
      elbowR: lerp(46, 56, alarm),
      armL: lerp(28, 52, alarm),
      elbowL: lerp(48, 26, alarm),
    },
  };
};

// ---------- 李樱（男）：冷静观望 → 从容无声轻功西跃至既有白羊毛 LI_SAFE（零振动）→ 瞥西边 #240 再冷眼回望东场 ----------
const liJump = arcMoveTimed(LI0, LI_SAFE, LI_JUMP0, LI_JUMP1, 1.1);
const liMove = moveTrack([holdAt(LI0, 0, LI_JUMP0), liJump, holdAt(LI_SAFE, LI_JUMP1, SEC)]);
const liYawEast0 = yawFromTo(LI0, W);
const liJumpYaw = yawFromTo(LI0, LI_SAFE);
const liYawEast1 = yawFromTo(LI_SAFE, W);

export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const restBase = { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, legR: 5, kneeR: 9, legL: -3 };
  if (a < LI_COIL0) {
    const look = lookAt(LI0, liYawEast0, wardenHeadAt(a));
    return {
      pose: {
        ...placePose(restBase, LI0, liYawEast0),
        headYaw: look.headYaw,
        headPitch: look.headPitch + 0.5 * Math.sin(a * 1.7),
        pitch: -2 + 0.3 * Math.sin(a * 1.7),
      },
      blade: sheathed,
    };
  }
  if (a < LI_JUMP0) {
    const k = smoothstep01(win(a, LI_COIL0, LI_JUMP0));
    const yaw = lerp(liYawEast0, nearAngle(liYawEast0, liJumpYaw), k);
    return { pose: kneelSafe((w) => placePose(mixJoints(full(restBase), full(poses.tense), k * (1 - 0.3 * w)), LI0, yaw), '李樱'), blade: sheathed };
  }
  if (a < LI_JUMP1) {
    // 22.5 m/s 从容无声西跃，落向既有白羊毛
    const k = win(a, LI_JUMP0, LI_JUMP1);
    const j = mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k) * 0.85);
    return {
      pose: clearFloor({ ...placePose(j, p, liJumpYaw), ground: 0, pitch: -12 }, '李樱', LI0[2]),
      blade: sheathed,
      afterimage: true,
    };
  }
  if (a < LI_JUMP1 + 0.16) {
    // 羽落无声轻缓冲并回身面向东场
    const k = smoothstep01(win(a, LI_JUMP1, LI_JUMP1 + 0.16));
    const yaw = lerp(liJumpYaw, nearAngle(liJumpYaw, liYawEast1), k);
    return {
      pose: kneelSafe((w) => placePose(mixJoints(full(poses.heroLand), full(restBase), lerp(k, 1, w * 0.7)), LI_SAFE, yaw), '李樱'),
      blade: sheathed,
    };
  }
  // 站直松弛，手虚搭刀柄；先瞥一眼西边 #240 方向，随即冷眼转回东侧场子
  const glanceWest = smoothstep01(win(a, LI_JUMP1 + 0.1, LI_JUMP1 + 0.22)) * (1 - smoothstep01(win(a, LI_JUMP1 + 0.36, LI_JUMP1 + 0.56)));
  const lookW = lookAt(LI_SAFE, liYawEast1, wardenHeadAt(a));
  return {
    pose: {
      ...placePose(restBase, LI_SAFE, liYawEast1),
      headYaw: lerp(lookW.headYaw, 62, glanceWest),
      headPitch: lerp(lookW.headPitch, 2, glanceWest) + 0.4 * Math.sin(a * 1.8),
      pitch: -2,
    },
    blade: sheathed,
  };
};

// ---------- 碎羊毛、MC 风格受压压斜方块、东侧感测体亮青、环境交互 ----------
const smashedWool = [
  // 破土拱飞紧挨着出口的两块白羊毛 [-863,-51,218]、[-866,-51,217]（particles: 0 防方片掠镜）
  { t: BURST + 0.02, cell: [-863, -51, 218] as BlockPos, look: { from: add3(W, [0, 0, -0.6]), push: 6, spread: 2, lift: 5, dust: 0.14, particles: 0 } },
  { t: BURST + 0.03, cell: [-866, -51, 217] as BlockPos, look: { from: add3(W, [0, 0, -0.6]), push: 6, spread: 2, lift: 4.5, dust: 0.14, particles: 0 } },
];

// 第 2 条 MC 风格受压方块：破土点保持低矮压斜裂砖，排除第四声感测体/尖啸体承托柱与南侧/西南机位视廊；
// 同时显式把 LIU_JUMP1 落地设为 surfaceOnly 表面龟裂，阻止 受压方块.ts 自动推导 slab 在镜 3 / 7-借刀 镜 7 镜头脸前 (-863,222..223) 掀翻高砖墙
const EMERGE_EXCLUDE: readonly V3[] = [
  [-868, -51, 218],
  [-869, -51, 218],
  [-868, -52, 218],
  [-869, -52, 218],
  // 护住监守者正南与西南一排 z=218..223 及刘心忠/黄叛脚边，防止单格被 SAT 挤抬超过 1m 挡身
  [-867, -52, 218],
  [-867, -52, 219],
  [-867, -52, 220],
  [-867, -52, 221],
  [-866, -52, 218],
  [-865, -52, 216],
  [-865, -52, 218],
  [-864, -52, 218],
  [-863, -52, 218],
  ...[219, 220, 221, 222, 223].flatMap((gz): V3[] => [-866, -865, -864, -863, -862].map((gx): V3 => [gx, -52, gz])),
];
const pressedBlocks: PressedBlockDef[] = [
  {
    t: BURST,
    at: W,
    radius: 2.2,
    crackRadius: 5.0,
    strength: 1.6,
    keepCenterStandable: true,
    tiltRangeDeg: [12, 26],
    reliefScale: 0.38,
    wedgeCount: 0,
    excludeCells: EMERGE_EXCLUDE,
    seed: 801,
  },
  {
    t: LIU_JUMP1,
    at: LIU_LAND,
    radius: 1.6,
    crackRadius: 2.6,
    surfaceOnly: true,
    crackStageRange: [3, 6],
    seed: 802,
  },
];

// 两人疾退路过东侧通道时点亮感测体（处于第四声 10 秒警告冷却内，只亮青不尖啸，还原真实游戏机制）；起跑比原来早 0.15 秒，跟着提前
const pulses: PulseDef[] = [
  { t: 0.79, sensor: [-853, -51, 222], source: add3(G4(-854.5, -51.0, 222.8), [0, 0, 0.3]) },
  { t: 0.99, sensor: [-850, -51, 226], source: add3(G4(-851.8, -51.0, 226.2), [0, 0, 0.3]) },
];

// 破土那一下周围炸开（爆墙级，用户 12-05 第 3 条「在钻出来的瞬间破坏周围大片方块」）：出口东、东南各炸一个坑，碎块往外上方掀飞，坑沿压斜翘起。
//   正南不炸：南边是两镜的机位，南坑掀起的碎块正好挡在镜头和监守者中间（12-05 静帧看过）。
//   监守者脚下那一圈不碎（站着爬出、嗅，7-借刀 中箭、吼，7-碎盾 起跳都站在这）；北边（6-第四声 地裂已塌一块、7-碎盾 黄叛沿北墙根 z 215.5 跑的路）、
//   西边（第四声感测体、7-碎盾 回跳落点 P2、7-交手 监守者站位）不碎；南坑外沿让开 7-碎盾 刘心忠西逃那条 z 223.3 的路
// lift：朝镜头那一面的坑碎块多往上掀、少往外喷，免得大块扑镜头
const burstPit = (c: V3, radius: number, seed: number, lift = false): BreakDef => ({
  t: BURST,
  kind: 'sphere',
  center: c,
  radius,
  push: norm3(add3(flat(sub3(c, W)), [0, 0, 1.1])),
  verticalScale: 0.5,
  scaleMode: 'mountain',
  ...(lift ? { push: norm3(add3(scale3(flat(sub3(c, W)), 0.45), [0, 0, 1.3])) } : {}),
  jitter: 0.25,
  ragged: 0.35,
  maxDebris: 70,
  chips: 320,
  particles: 700,
  // 尘只给一半：三个坑的尘叠上破土那股尘浪会把正中的监守者整个糊住
  dust: 0.15,
  fling: { push: 9, spread: 4, lift: 7 },
  rimTilt: { width: 1.6, maxDeg: 32, maxLift: 0.45, density: 0.7, maxCount: 30 },
  seed,
});
const breaks: BreakDef[] = [burstPit(G4(-860.9, -51.6, 218.9), 1.75, 811), burstPit(G4(-862.6, -51.6, 221.0), 1.6, 812, true)];
// 破土：地底震、震屏（声音走地底震，没有人摔落地）；不加冲击环：贴地那圈折射球读成一个透明玻璃泡罩在人身上
const hits: HitEvent[] = [{ t: BURST, at: W, kind: 'land', strength: 2.4, sound: 'quake', look: { flash: 0.3, sparkScale: 0, shock: 0 } }];

const env: EnvDef[] = [
  // 破土扬起的一圈尘浪往东、往南（三个坑那边）扑，不往西糊镜头（和上面打中同一刻同一处的落地算同一下，声音只跟打中那份）
  { kind: 'landing', t: BURST, at: W, strength: 0.7, crater: false, cracks: false, seed: 1805 },
  { kind: 'gust', t: BURST, at: W, dir: [1, 0, 0], strength: 1.4, seed: 1806 },
  { kind: 'landing', t: HP_JUMP1, at: HP_LAND, strength: 0.9, cracks: false, seed: 1803 },
  { kind: 'landing', t: LIU_JUMP1, at: LIU_LAND, strength: 0.9, cracks: false, seed: 1804 },
  ...runSteps(hpRunS, hpSprint.t0, hpSprint.t1, 1801),
  ...runSteps(liuRunS, liuSprint.t0, liuSprint.t1, 1802),
];

// 破土那一镜给它胸前挂一盏冷光（12-05 静帧：暗青的身子衬着尘和幽匿地面整镜读不出），切去「站起威压」前收掉
const s0 = storyAt(key, 0);
const fx = (t: number): ScreenFx => {
  const a = actionTime(t - s0, []);
  if (a < 0 || a > CUT) return {};
  const k = smoothstep01(win(a, 0, BURST + 0.04)) * (1 - smoothstep01(win(a, CUT - 0.12, CUT)));
  return { lights: [{ at: add3(W, [0.6, -1.6, 1.6]), color: '#bfe6ff', intensity: 5 * k, distance: 6, decay: 1.4 }] };
};

export const beat: Beat = {
  key,
  fx,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  woolGone: smashedWool,
  pressedBlocks,
  breaks,
  pulses,
  env,
  hits,
  // 扩大版幽匿碎屑，一直跳到站直以后
  crumbs: [{ t: emergeA, at: W, durationSec: STAND + 0.4 - emergeA, shade: 1, perTick: 36 }],
  shots: [
    // 镜 1 破土：正南偏西、离地 1.3 格低机位广角（看片丙必改 1、2、7：原来东南机位在刘心忠落点正上方、法杖穿镜，右边前景 (-861, 221..222) 断墙挡画，
    //   监守者又小又被羊毛挡；这一镜还要拿去当发布版开头高光）。断墙在画右外；它衬着北边灰砖墙炸出来（12-05 静帧：高处往下看它和幽匿地面一个颜色，读不出）；
    //   东、东南两个坑在它右手边炸开、碎块往画右上方掀，不挡在镜头和它中间；刘心忠在它左前、黄叛在它右后，破土一掀两人往画右飞出去；
    //   下一镜「站起威压」同一条轴收紧（20 → 24mm）；机位再近半格刘心忠被掀起来那几帧会从镜头右边擦过去（12-05 静帧）
    {
      name: '破土',
      t0: 0,
      t1: CUT,
      debrisCap: 0.14,
      cam: dollyShot(0, CUT, { pos: G4(-865.4, -49.5, 225.4), tgt: G4(-864.1, -49.3, 217.8), lens: 20 }, { pos: G4(-865.3, -49.4, 225.0), tgt: G4(-864.2, -48.5, 217.7), lens: 21 }),
    },
    // 镜 2 站起威压：正南低机位仰拍收紧（看片丙该改 7：原来 15mm 监守者在画里很小），前景是炸开的南坑，它 3 倍速撑起站直、仰头嗅
    {
      name: '站起威压',
      t0: CUT,
      t1: LI_SHOT,
      debrisCap: 0.16,
      cam: dollyShot(CUT, LI_SHOT, { pos: G4(-864.5, -49.6, 224.4), tgt: G4(-864.3, -48.9, 217.6), lens: 24 }, { pos: G4(-864.4, -49.5, 224.9), tgt: G4(-864.3, -48.2, 217.6), lens: 26 }),
    },
    // 镜 3 李樱退开：李樱南侧平滑横摇跟拍，从容无声西跃至 17.2m 外既有羊毛（起跳那块羊毛 12-05 往东挪了 2 格，开头看点跟着往东摆，不出画）
    {
      name: '李樱退开',
      t0: LI_SHOT,
      t1: SPY_SHOT,
      cam: dollyShot(LI_SHOT, SPY_SHOT, { pos: G4(-877.6, -48.6, 221.2), tgt: G4(-876.4, -48.8, 215.0), lens: 20 }, { pos: G4(-880.0, -48.6, 221.8), tgt: G4(-881.5, -48.6, 217.5), lens: 22 }),
    },
    // 镜 4 掩体盯梢：石墙东侧双人近景微推，黄叛探头盯西、刘心忠察觉异动猛绷
    {
      name: '掩体盯梢',
      t0: SPY_SHOT,
      t1: 99,
      cam: dollyShot(SPY_SHOT, SEC, { pos: G4(-850.4, -49.3, 229.6), tgt: G4(-853.5, -49.6, 229.4), lens: 24 }, { pos: G4(-850.6, -49.3, 229.1), tgt: G4(-853.5, -49.6, 229.1), lens: 26 }),
    },
  ],
};
