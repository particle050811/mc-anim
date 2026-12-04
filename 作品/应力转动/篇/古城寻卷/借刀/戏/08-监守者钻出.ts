// 7-监守者钻出（转 1，第五轮 5.0 秒，分镜见 剧本.md 与交卷 03）：彻底清零原地发抖僵持与贴脸嗅！
// 巨爪破土仅 0.22 秒，黄叛与刘心忠即按强者求生本能 20～28 m/s 爆发暴退，跃过白羊毛急刹躲进 16 米外东南残垣石墙掩体；
// 监守者在空无一人的焦土中央轰然站直、抖落幽匿碎屑、仰头启动原版嗅探；李樱冷静无声西跃至 17.2 米外既有白羊毛准备脱身；
// 尾镜石墙后黄叛探头瞥见西边欲走的李樱、恨急攥弓蓄势。全程无台词、零穿模。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { add3, arcMoveTimed, holdAt, lerpV, mixJoints, moveTrack, nearAngle, win, yawFromTo } from '../动作/关键帧.ts';
import { movePoint, wardenChain, yawToward, type WardenMove } from '@库/生物/监守者动作.ts';
import { wardenSniff } from '@库/生物/监守者招式.ts';
import { dollyShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import { storyAt } from '../时钟.ts';
import { clearFloor, gaitTable, kneelSafe, pulseTrain, runningPose, runSample, runSteps, sprint, startB2, wardenFrameState } from './转-共用.ts';
import type { Beat, BlockPos, EnvDef, HuangPanState, LiuState, LiYingState, PressedBlockDef, PulseDef, WardenState } from './类型.ts';

const key = '7-监守者钻出';
const SEC = 5;
const W = startB2.warden;
const HP0 = startB2.hp;
const LIU0 = startB2.liu;
const LI0 = startB2.li;

// ---------- 实测场地关键坐标（游戏坐标 → G4 场景坐标，零穿模零遮挡） ----------
const HP_LAND = G4(-856.2, -51.0, 217.2); // 越过白羊毛 [-861,-51,216] 后的疾冲落点
// 东南残垣 (-855, 228..230) 东面墙面在 x=-854.0、北侧矮块 [-854,-51,227] 南面在 z=228.0；
// 站位纯向东移至 x=-852.85（保持 z=229.0 避开北侧矮块），对西墙留足 1.15m 净空，彻底消除尾镜探头时左臂与长弓穿入幽匿墙（同步由 09-借刀 继承起跑）
export const HP_COVER = G4(-852.85, -51.0, 229.0); // 距 W 16.16m
const LIU_LAND = G4(-863.2, -51.0, 223.5); // 急跃东南落点（避开地坑与感测体）
export const LIU_COVER = G4(-853.5, -51.0, 230.5); // 东南残垣 (-855, 229..230) 东后掩体（距 W 16.82m）
export const LI_SAFE = G4(-881.5, -50.0, 217.5); // 承组既有白羊毛 [-882,-51,217] 上（距 W 17.23m，无声落定）

// ---------- 时刻（段内动作秒；本段无打击停顿，动作秒 = 画面秒） ----------
/** 开始钻（段首前 0.5 秒：第四声 + 4.5 秒） */
export const emergeA = startB2.emergeStory - storyAt(key, 0);
const CUT = 1.9; // 疾退掩体 → 站起威压 切镜
const SKIP_TO = 4.3; // 切进站起威压时跳过缓慢爬身段
const STAND = 3.2; // 彻底撑起站直，立刻接原版仰头嗅探
const PRE = 0.4; // 段首已播 0.4s，供声音.ts 跨缝衔接 entity.warden.emerge
const RATE1 = (3.2 - PRE) / CUT;
const RATE2 = (6.68 - SKIP_TO) / (STAND - CUT);
/** 段内秒 → 钻出动画播到第几秒（超过 6.68 = 播完） */
export const emergeAnimAt = (a: number) => (a < 0 ? (PRE * (a - emergeA)) / -emergeA : a < CUT ? PRE + a * RATE1 : SKIP_TO + (a - CUT) * RATE2);

const HP_COIL0 = 0.22;
const HP_JUMP0 = 0.3;
const HP_JUMP1 = 0.58;
const LIU_COIL0 = 0.24;
const LIU_JUMP0 = 0.32;
const LIU_JUMP1 = 0.56;
const LI_COIL0 = 3.25;
const LI_JUMP0 = 3.32;
const LI_JUMP1 = 3.64;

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
    // 站起阶段（1.90–3.20s）循着东南逃跑动静把身子朝向转到东南掩体方向，站直即接原版嗅探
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
    const j = mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k));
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
  if (a < 4.15) {
    // 背贴 3 米厚石墙压低重心大口喘息
    const pant = Math.sin((a - hpSprint.t1) * 9.0) * Math.max(0.25, 1 - win(a, 1.5, 4.15) * 0.7);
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
  // 4.15–5.00s 掩体盯梢：探向石墙北沿直盯西边刚落定的李樱，左臂攥紧长弓、右腿蓄力准备冲出
  const spy = smoothstep01(win(a, 4.15, 4.65));
  const coil = smoothstep01(win(a, 4.68, SEC));
  const yaw = lerp(hpCoverYaw, nearAngle(hpCoverYaw, hpSpyYaw), spy);
  const look = lookAt(HP_COVER, yaw, add3(LI_SAFE, [0, 0, 1.4]));
  const base = hpCrouch(HP_COVER, yaw, lerp(0.8, 0.62, coil));
  return {
    pose: {
      ...base,
      pitch: (base.pitch ?? -6) - 10 * spy - 8 * coil,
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
  [LIU_LAND, G4(-859.2, -51.0, 224.6), G4(-855.2, -51.0, 225.0), G4(-851.8, -51.0, 226.2), G4(-851.8, -51.0, 230.4), LIU_COVER],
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
    const j = mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k));
    return { pose: clearFloor({ ...placePose(j, p, liuVaultYaw), ground: 0, pitch: -16 }, '刘心忠', LIU0[2]), afterimage: 'highSpeed' };
  }
  if (a < liuSprint.t1) {
    return { pose: runningPose(liuRunS, a), afterimage: 'highSpeed' };
  }
  if (a < liuSprint.t1 + 0.22) {
    const k = smoothstep01(win(a, liuSprint.t1, liuSprint.t1 + 0.22));
    const arriveYaw = yawFromTo(G4(-851.8, -51.0, 230.4), LIU_COVER);
    const yaw = lerp(arriveYaw, nearAngle(arriveYaw, liuCoverYaw), k);
    return { pose: liuCrouch(LIU_COVER, yaw, 0.35 + 0.45 * k) };
  }
  // 贴石墙喘息戒备；4.52s 察觉黄叛眼神不对、身子猛然一绷准备拉住他
  const pant = Math.sin((a - liuSprint.t1) * 8.4) * Math.max(0.2, 1 - win(a, 1.6, 4.4) * 0.75);
  const alarm = smoothstep01(win(a, 4.52, 4.92));
  const lookW = lookAt(LIU_COVER, liuCoverYaw, add3(W, [0, 0, 2.2]), 1.72);
  const lookHp = lookAt(LIU_COVER, liuCoverYaw, add3(HP_COVER, [0, 0, 1.4]), 1.72);
  const base = liuCrouch(LIU_COVER, liuCoverYaw, lerp(0.82, 0.72, alarm));
  return {
    pose: {
      ...base,
      pitch: (base.pitch ?? -6) - 4 + 2.8 * pant - 8 * alarm,
      headYaw: lerp(lookW.headYaw, lookHp.headYaw, alarm),
      headPitch: lerp(lookW.headPitch, lookHp.headPitch, alarm) + 3 * pant,
      armR: lerp(54, 44, alarm),
      elbowR: lerp(46, 56, alarm),
      armL: lerp(28, 52, alarm),
      elbowL: lerp(48, 26, alarm),
    },
  };
};

// ---------- 李樱（男）：冷静观望 → 3.32–3.64s 从容无声轻功西跃至既有白羊毛 LI_SAFE（零振动）→ 瞥西边 #240 再冷眼回望东场 ----------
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
    const j = mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k) * 0.85);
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
  // 站直松弛，手虚搭刀柄；3.80–4.05s 先瞥一眼西边 #240 方向，随即冷眼转回东侧场子
  const glanceWest = smoothstep01(win(a, 3.74, 3.88)) * (1 - smoothstep01(win(a, 4.02, 4.24)));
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
  // 破土拱飞白羊毛 [-863,-51,218]：低调抛起防贴镜头糊屏
  { t: 6.5 / 60, cell: [-863, -51, 218] as BlockPos, look: { from: add3(W, [0, 0, -0.6]), push: 1.2, spread: 1.2, lift: 3, dust: 0.12, particles: 8 } },
  // 站直左臂顺势扫飞西侧白羊毛 [-866,-51,217]（particles: 0 防方片掠镜）
  { t: 2.45, cell: [-866, -51, 217] as BlockPos, look: { from: add3(W, [0, 0, 0.4]), push: 4, spread: 1, lift: 1.2, dust: 0.15, particles: 0 } },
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
    t: 0.08,
    at: W,
    radius: 2.0,
    crackRadius: 3.5,
    strength: 1.3,
    keepCenterStandable: true,
    tiltRangeDeg: [10, 22],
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

// 两人疾退路过东侧通道时点亮感测体（处于第四声 10 秒警告冷却内，只亮青不尖啸，还原真实游戏机制）
const pulses: PulseDef[] = [
  { t: 0.94, sensor: [-853, -51, 222], source: add3(G4(-854.5, -51.0, 222.8), [0, 0, 0.3]) },
  { t: 1.14, sensor: [-850, -51, 226], source: add3(G4(-851.8, -51.0, 226.2), [0, 0, 0.3]) },
];

const env: EnvDef[] = [
  { kind: 'landing', t: HP_JUMP1, at: HP_LAND, strength: 0.9, cracks: false, seed: 1803 },
  { kind: 'landing', t: LIU_JUMP1, at: LIU_LAND, strength: 0.9, cracks: false, seed: 1804 },
  ...runSteps(hpRunS, hpSprint.t0, hpSprint.t1, 1801),
  ...runSteps(liuRunS, liuSprint.t0, liuSprint.t1, 1802),
];

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  woolGone: smashedWool,
  pressedBlocks,
  pulses,
  env,
  // 破土低频震地声画（无落地拍地人声）
  hits: [{ t: 0.11, at: W, kind: 'land', strength: 1.2, sound: 'quake', look: { flash: 0.25, sparkScale: 0 } }],
  // 扩大版幽匿碎屑，延至 2.65s 让站起威压镜清晰可见抖落碎屑
  crumbs: [{ t: emergeA, at: W, durationSec: 2.65 - emergeA, shade: 1, perTick: 20 }],
  shots: [
    // 镜 1 破土暴退：东南偏南低广角平滑微拉抬升，不绑人头步频，接 6-第四声 同侧不越轴
    {
      name: '破土暴退',
      t0: 0,
      t1: 0.95,
      cam: dollyShot(0, 0.95, { pos: G4(-863.2, -48.6, 223.8), tgt: G4(-863.8, -49.7, 217.6), lens: 16 }, { pos: G4(-863.8, -47.6, 225.0), tgt: G4(-862.5, -49.6, 219.5), lens: 17 }),
    },
    // 镜 2 疾退掩体：东南残垣东侧平滑横移跟刹，前景 3 米厚石墙强化掩体实感
    {
      name: '疾退掩体',
      t0: 0.95,
      t1: CUT,
      cam: dollyShot(0.95, CUT, { pos: G4(-849.6, -49.1, 226.4), tgt: G4(-853.8, -49.8, 227.6), lens: 20 }, { pos: G4(-849.8, -49.3, 229.6), tgt: G4(-853.6, -49.8, 229.6), lens: 22 }),
    },
    // 镜 3 站起威压：正南低广角缓慢上仰（机位微抬 0.7m 越过近地龟裂，确保 3.7 米巨兽破土站起 100% 清晰无遮挡）
    {
      name: '站起威压',
      t0: CUT,
      t1: 3.25,
      cam: dollyShot(CUT, 3.25, { pos: G4(-864.6, -49.4, 223.2), tgt: G4(-864.3, -49.2, 217.6), lens: 15 }, { pos: G4(-864.3, -49.2, 223.8), tgt: G4(-864.3, -48.3, 217.6), lens: 15 }),
    },
    // 镜 4 李樱退开：李樱南侧平滑横摇跟拍，从容无声西跃至 17.2m 外既有羊毛
    {
      name: '李樱退开',
      t0: 3.25,
      t1: 4.15,
      cam: dollyShot(3.25, 4.15, { pos: G4(-877.8, -48.6, 221.2), tgt: G4(-878.8, -48.7, 215.6), lens: 20 }, { pos: G4(-880.0, -48.6, 221.8), tgt: G4(-881.5, -48.6, 217.5), lens: 22 }),
    },
    // 镜 5 掩体盯梢：石墙东侧双人近景微推，黄叛探头盯西、刘心忠察觉异动猛绷
    {
      name: '掩体盯梢',
      t0: 4.15,
      t1: 99,
      cam: dollyShot(4.15, SEC, { pos: G4(-850.4, -49.3, 229.6), tgt: G4(-853.5, -49.6, 229.4), lens: 24 }, { pos: G4(-850.6, -49.3, 229.1), tgt: G4(-853.5, -49.6, 229.1), lens: 26 }),
    },
  ],
};
