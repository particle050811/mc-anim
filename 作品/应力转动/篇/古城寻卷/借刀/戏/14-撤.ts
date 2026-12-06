// 7-撤（合 3，第五轮重构，用户 12-04 第 5 / 7 条 + 100–120 m/s 爆发速度基准）：
// - 扑空转恨·震天怒吼（0.00–1.30s）：西巷焦烟沟头监守者扑空狠嗅，依原版 Warden 多目标仇恨机制猛然转身正东锁回未脱身的追兵，爆出震天怒吼推散焦烟！
// - 揪肩·跃东豁口 112 m/s 爆坑火箭跳：百米外北墙东豁口西沿（x≈-822, z=211.5..212.5）听见远处震天怒吼，
//   刘心忠跨半步一把揪住黄叛肩头往东一带（不喊话）→ 黄叛先冲、刘心忠等他让开再拧身，两人冲过眼前真实 9 米东豁口（x=-820..-812）：
//   黄叛暴跃飞越豁口，刘心忠杖头砸脚轰出爆坑级迫击炮火箭跳（起爆瞬时初速 112 m/s + rocketBoost + 炽金破风锥 + 5 槽高速残影），凌空 16.5m 反超黄叛飞落东高台！
// - 贯墙狂追·井底 115 m/s 炮轰·俯吼定格（4.15–7.20s）：监守者 24 m/s 贯墙级撞穿多层拱墙追杀向东 → 城心东院竖井底爆坑级迫击炮以 115 m/s 初速轰飞二人升井（顿 4 帧）→
//   监守者狂冲进井底急刹，保留冷光照脸与仰脸肋骨全张 ROAR_END 巅峰定格！
// 第六轮（用户 12-05 删生成配音、砍站桩）：删「走！」；嗅 0.68 → 0.23 秒、吼那一镜 0.75 → 0.5 秒、揪肩到起跑 0.66 → 0.24 秒，段长 7.2 → 6.2 秒。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { liuStaffMuzzle } from './杖头.ts';
import { smoothPoint, softMin } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose, sprintSteps } from '@库/角色/疾跑.ts';
import { onGround } from '@库/角色/着地.ts';
import { READY, sumLayers, wardenChain, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenBounds, type WardenPlacement } from '@库/生物/监守者骨架.ts';
import { wardenRoar, wardenSniff, wardenTurn } from '@库/生物/监守者招式.ts';
import { flyHoming, pathBlast } from '@库/特效/追踪弹道.ts';
import { rocketJumpFxSpec, type SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { easeSeams } from '../动作/去跳.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { handoffB4 } from './交接.ts';
import * as b13 from './13-传送脱身.ts';
import { chargeBreaks } from '../动作/开路.ts';
import {
  breachBreaks,
  DECK_FEET,
  DECK_Z,
  EAST_GAP_E_HP,
  EAST_GAP_E_LIU,
  EAST_GAP_W,
  EAST_GAP_Z,
  hpBrakePos,
  leapTakeoffs,
  liuBrakePos,
  parkour,
  strideCycles,
  type ParkourTrack,
} from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime, type Beat, type BlockPos, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HuangPanState, type LiuState, type LiYingState, type PulseDef, type ScreenFx, type WardenState } from './类型.ts';

const key = '7-撤';
const f = (n: number) => n / 60;
const SEC = 6.2;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];

// ---------- 接 7-传送脱身 段尾 ----------
const w13 = b13.wardenAt(b13.endA);
const W = ground(w13.p);
const hp13 = b13.huangPanAt(b13.endA).pose;
const liu13 = b13.liuAt(b13.endA).pose;
const hpTop: V3 = [hpBrakePos[0], hpBrakePos[1], DECK_Z];
const liuTop: V3 = [liuBrakePos[0], liuBrakePos[1], DECK_Z];

// ---------- 精确时刻（动作秒，SEC = 6.20s，仅井底炮轰顿 4 帧 → endA = 6.1333s） ----------
const sniffA = 0.0;
/** 第六轮砍掉的嗅（第五轮 turnA 0.68） */
const CUT_SNIFF = 0.45;
/** 第六轮跃豁口起往后整体提前（第五轮 SHOT_LEAP_GAP 2.93） */
const CUT_GO = 1.0;
const turnA = 0.68 - CUT_SNIFF; // 扑空一嗅，猛转正东锁回东边逃跑的追兵
const roarA = 0.98 - CUT_SNIFF; // 从原版第 0.48s 切入，后仰→震天怒吼高潮落在镜 2
const ROAR_FROM = 0.48;
const grabA = 1.38; // 刘心忠跨半步一把揪住黄叛肩头（声音.ts 揪肩衣料响同步）
const goA = grabA + 0.05; // 揪住往东一带
const hpRunA = grabA + 0.24; // 黄叛先冲
// 刘心忠等黄叛让开 0.2 秒再拧身起跑：第五轮两人同时转身，杖从黄叛胸前、头盔顶扫过（看片丁 12-05 必改 2）
const liuRunA = hpRunA + 0.2;
const wGoA = 3.22 - CUT_GO; // 监守者 24 m/s 压肩东追，于镜 5 贯墙级撞穿拱墙杀出东面！
const cutA = 5.15 - CUT_GO; // 切至城心东院竖井底
const castA = cutA + 0.14;
const blastA = cutA + 0.36; // 5.51s 井底爆坑级迫击炮以 115 m/s 初速轰飞二人升井（顿 4 帧）

const stops: HitStop[] = [{ t: blastA, hold: f(4) }];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
/** 段尾精准定格在原版井底仰吼双臂 V 字大开巅峰 ROAR_END = 0.98s（全脸、触须与张开肋骨完整暴露，尚未前扣或下砸） */
const ROAR_END = 0.98;
const wRoarA = endA - ROAR_END; // 5.9533s
const wInA = wRoarA - 0.16; // 5.7933s 从北走廊狂冲进井底急刹
const SHOT_ROAR = 1.25 - CUT_SNIFF;
const SHOT_GO = SHOT_ROAR + 0.5;
const SHOT_LEAP_GAP = liuRunA + 0.11;
if (Math.abs(SHOT_LEAP_GAP - (2.93 - CUT_GO)) > 1e-6) throw new Error(`7-撤：跃豁口切点 ${SHOT_LEAP_GAP} 和后半整体提前量对不上`);
const SHOT_BREAK_WALL = 4.0 - CUT_GO;
const SHOT_LOOKDOWN = 5.88 - CUT_GO; // 切进井底俯吼

export const times = { sniffA, grabA, goA, roarA, cutA, blastA, endA, shotGo: SHOT_GO };

// ---------- 刘心忠跨半步一把揪住黄叛肩头 ----------
const LIU_STEP = [grabA - 0.28, grabA - 0.03] as const;
/** 与黄叛（z=212.5）保持 ~0.95m 横向间距且略偏西，保证正西偏北机位下刘心忠全脸无遮挡、右手法杖绝不穿黄叛头 */
const liuGrab: V3 = G4(-822.25, DECK_FEET, 211.55);
const westRuins = G4(-934.0, -44.0, 221.5);
const GRAB_YAW = yawFromTo(liuGrab, westRuins) + 24;
const liuStep = moveTrack([holdAt(liuTop, 0, LIU_STEP[0]), lineMove(liuTop, liuGrab, LIU_STEP[0], LIU_STEP[1], 'inOut'), holdAt(liuGrab, LIU_STEP[1], liuRunA)]);

// ---------- 跃过眼前 9 米东豁口（x=-820..-812）：黄叛暴跃 + 刘心忠 112 m/s 爆坑火箭跳跨 16.5m 反超，落地分道持续东飙至切镜绝不重合罚站 ----------
const gapTakeoffHp = G4(EAST_GAP_W, DECK_FEET, 212.35);
const gapTakeoffLiu = G4(EAST_GAP_W, DECK_FEET, 211.55);
const hpRun = parkour(hpTop, hpRunA, [
  { kind: 'run', to: gapTakeoffHp, v: 11, accel: 0.22 },
  // 爆发暴跃 11.8m（起跳瞬时初速 ~50 m/s、滞空 0.51s），稳落东高台实测满地板 x=-809.6, z=212.15
  { kind: 'leap', to: G4(EAST_GAP_E_HP, DECK_FEET, 212.15), v: 23, apex: 2.6, burstK: 1.8 },
  // 沿 z=212.15 实测满地板（-810..-799）持续东奔，再轻跃 -798 缺口保持全速离场，与北侧刘心忠始终错开 4–6m
  { kind: 'run', to: G4(-799.2, DECK_FEET, 212.15), v: 16 },
  { kind: 'leap', to: G4(-795.8, DECK_FEET, 212.15), v: 18, apex: 1.2 },
]);
/** 刘心忠东高台跑道（第五轮 211.4 身子贴着北侧 z 210 那排矮垛跑，撞了没碎清单 12-05 记了；往南挪 0.15） */
const LIU_LANE_Z = 211.55;
const liuRun = parkour(liuGrab, liuRunA, [
  { kind: 'run', to: gapTakeoffLiu, v: 11, accel: 0.24 },
  // 反手杖头砸脚轰出爆坑级迫击炮火箭跳：起爆瞬时初速 112 m/s（burstK=3.15, 滞空 0.485s 清晰可读），凌空 4.1m 反超黄叛跨 16.5m 直落东高台满地板 x=-804.85, z=211.55
  { kind: 'leap', to: G4(EAST_GAP_E_LIU, DECK_FEET, LIU_LANE_Z), v: 34, apex: 4.1, burstK: 3.15 },
  // 沿实测满地板（-805..-798.5）领先疾奔，再凌空跃过 -797..-796 矮垛持续东冲出画，全程不停脚不重合
  { kind: 'run', to: G4(-798.6, DECK_FEET, LIU_LANE_Z), v: 20 },
  { kind: 'leap', to: G4(-793.5, DECK_FEET, LIU_LANE_Z), v: 21, apex: 1.55 },
]);
const rocketLeap = liuRun.leaps[0]!;
/** 刘心忠跑过 x −798 那一刻（那里北侧挂着一架梯子） */
const LADDER_HIT_A = (() => {
  let lo = liuRunA, hi = liuRun.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (liuRun.at(mid)[0] < G4(-798.3, 0, 0)[0]) lo = mid;
    else hi = mid;
  }
  return hi;
})();
const rocketA = rocketLeap.t0;
const rocketLaunchDir = norm3([EAST_GAP_E_LIU - EAST_GAP_W, 0, 5.2]);

// ---------- 城心东院竖井底：疾掠落地 → 爆坑级迫击炮以 115 m/s 初速轰飞二人直冲 185 米高竖井 ----------
const hpShaft = G4(-709.6, -50, 240.6);
const liuShaft = G4(-708.6, -50, 239.3);
const blastAt = G4(-709.15, -50.3, 240.0);
const shaftTopZ = G4(handoffB4.shaftFloor[0], -6, 240)[2];
const hpDrop = arcMoveTimed(G4(-709.3, -50, 233.6), hpShaft, cutA - 0.14, cutA + 0.06, 1.4);
const liuDrop = arcMoveTimed(G4(-708.4, -50, 232.9), liuShaft, cutA - 0.12, cutA + 0.08, 1.3);
/** 起爆瞬时垂直初速 115 m/s（指数气阻衰减，5 帧冲出火球 9m，21 帧升至 30.5m 全程在竖井视野内丝滑可追！） */
const SHAFT_V0 = 115;
const SHAFT_DRAG = 1.65;
const upZ = (feetZ: number, a: number, delay: number) => {
  const s = Math.max(0, a - blastA - delay);
  return feetZ + (SHAFT_V0 / SHAFT_DRAG) * (1 - Math.exp(-SHAFT_DRAG * s));
};
const launched = (feet: V3, a: number, delay: number, spin: number) => {
  const p: V3 = [feet[0], feet[1], upZ(feet[2], a, delay)];
  const k = a - blastA;
  return { ...placePose(k < 0.32 ? poses.flail : poses.tuck, p, spin + 135 * k), ground: 0 };
};

// ---------- 监守者：沟头狠嗅扑空 → 猛转正东 → 震天狂暴怒吼 → 24 m/s 贯墙破拱墙狂追 → 井底冲进仰吼定格 ----------
const ARCH_Z = 217.6;
const eastTarget = G4(-822.0, -45.0, EAST_GAP_Z);
const bend1 = G4(-918.2, -51, 218.4);
const bend2 = G4(-916.6, -51, ARCH_Z);
const archEast = G4(-907.4, -51, ARCH_Z);
const fieldMid = G4(-898.0, -51, 219.6);
const fieldRun = G4(-872.0, -51, 219.6);

const eastYaw = yawToward(W, eastTarget);
const sniff = wardenSniff({ from: { p: W, entityYaw: w13.yaw }, startSec: sniffA });
const turn = wardenTurn({ from: { p: W, entityYaw: w13.yaw }, toYaw: eastYaw, startSec: turnA, sec: 0.3 });
const roarFull = wardenRoar({ from: { p: W, entityYaw: eastYaw }, startSec: roarA - ROAR_FROM, lookAt: eastTarget });
const roar: WardenMove = { ...roarFull, t0: roarA };

const W_V = 24;
const sprintOf = (shoulderAt?: number, bumpAt?: number) =>
  wardenSprint({
    path: [W, bend1, bend2, archEast, fieldMid, fieldRun],
    startSec: wGoA,
    speed: W_V,
    accelSec: 0.28,
    windupSec: 0.06,
    ...(shoulderAt ? { shoulder: { from: shoulderAt - 0.2, to: shoulderAt + 0.4 } } : {}),
    ...(bumpAt ? { bumps: [{ sec: bumpAt, slow: 0.25, dur: 0.15 }] } : {}),
  });
const CORE = ['head', 'body', 'right_arm', 'left_arm', 'right_leg', 'left_leg'] as const;
const touchOf = (m: WardenMove) => {
  const face = G4(-916, -51, ARCH_Z)[0];
  let lo = m.t0, hi = m.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (wardenBounds(m.at(mid) as WardenPlacement, undefined, CORE).max[0] < face) lo = mid;
    else hi = mid;
  }
  return hi;
};
const archTouchA = touchOf(sprintOf(touchOf(sprintOf())));
const sprint = sprintOf(archTouchA, archTouchA);
const whenEastOf = (m: WardenMove, x: number) => {
  let lo = m.t0, hi = m.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (m.at(mid).p[0] < x) lo = mid;
    else hi = mid;
  }
  return hi;
};
const archOutA = whenEastOf(sprint, archEast[0] - 1.2);
const archEastA = whenEastOf(sprint, archEast[0]);
const fieldMove = wardenChain([wardenChain([sniff, turn, roar]), sprint], 0.18);

// 竖井底北走廊冲进急刹 → 仰头冲漆黑井口巅峰俯吼定格（从 z=229.2 起冲，绕开第 7 条硬保护区锁定的 z=228 第一声感测体与尖啸体，零穿模零陷地）
const shaftIn0 = G4(-708.4, -50, 229.2);
const shaftBrake = G4(-708.4, -50, 232.6);
const shaftStop = G4(-708.4, -50, 234.3);
const shaftTrack = moveTrack([lineMove(shaftIn0, shaftBrake, wInA - 0.42, wInA - 0.02, 'linear'), lineMove(shaftBrake, shaftStop, wInA - 0.02, wInA + 0.24, 'out')]);
const faceSouth = yawToward(shaftIn0, shaftStop);
const shaftRun: WardenMove = {
  name: '冲进井底',
  t0: wInA - 0.42,
  t1: wRoarA,
  at: (t) => {
    const p = shaftTrack.at(t);
    const k = 1 - smoothstep01(win(t, wInA, wInA + 0.24));
    return { p, entityYaw: faceSouth, props: { sec: t, layer: { ...READY, body: { rot: [10 + 22 * k, 0, 0] } }, walkCycle: t < wInA + 0.24 ? { legPhase: dist3(shaftIn0, p), amplitude: 1 } : undefined } };
  },
  events: [],
  keys: [],
  end: { p: shaftStop, entityYaw: faceSouth },
};
const shaftRoar = wardenRoar({ from: { p: shaftStop, entityYaw: faceSouth }, startSec: wRoarA, gain: 1.5 });
const shaftMove = wardenChain([shaftRun, shaftRoar]);
const wTrack = { at: (a: number) => ground((a < cutA ? fieldMove : shaftMove).at(a).p) };

// 保留 fieldRoarHeadFix；井底仰吼于 ROAR_END=0.98s 稳停在双臂 V 字高举外张、仰脸、肋骨全张的巅峰定格
const fieldRoarHeadFix = (τ: number) => 45 * smoothstep01((τ - 0.9) / 0.25) * (1 - smoothstep01((τ - 1.35) / 0.2));
const shaftRoarOpen = (a: number) => smoothstep01(win(a, wRoarA + 0.56, wRoarA + 0.90));
export const wardenAt = (a: number): WardenState => {
  const fr0: WardenMoveFrame = a < cutA ? fieldMove.at(a) : shaftMove.at(a);
  const open = a >= wRoarA ? shaftRoarOpen(a) : 0;
  const look = a >= cutA ? -40 * smoothstep01(win(a, wInA + 0.08, wRoarA + 0.26)) * (1 - 0.45 * open) : fieldRoarHeadFix(a - (roarA - ROAR_FROM));
  const fr: WardenMoveFrame =
    open > 0
      ? {
          ...fr0,
          props: {
            ...fr0.props,
            tendril: Math.max(fr0.props.tendril ?? 0, open),
            layer: sumLayers(fr0.props.layer, {
              right_arm: { rot: [-10 * open, 0, -32 * open] },
              left_arm: { rot: [-10 * open, 0, 32 * open] },
              right_ribcage: { rot: [0, 36 * open, 0] },
              left_ribcage: { rot: [0, -36 * open, 0] },
              right_tendril: { rot: [0, 12 * open, 36 * open] },
              left_tendril: { rot: [0, -12 * open, -36 * open] },
            }),
          },
        }
      : fr0;
  const props = { ...fr.props, headPitch: (fr.props.headPitch ?? 0) + look };
  return { ...wardenStateOf({ ...fr, props }, { heartbeatTicks: 10, hidden: a >= cutA && a < wInA - 0.42 }), sec: storyAt(key, a) };
};

// ---------- 两个追兵：东豁口西沿听吼「走！」 → 暴跃 / 112 m/s 爆坑火箭跳飞过 9 米豁口 → 井底 115 m/s 炮轰升井 ----------
const runner = (track: ParkourTrack, a: number, vRef: number, height: number) => {
  const p = track.at(a);
  const yaw = track.yaw(a);
  const air = track.air(a);
  if (air >= 0) {
    const j = poseTrack([
      { t: 0, pose: { ...poses.dash, pitch: -20 } },
      { t: 0.35, pose: { ...poses.leap, pitch: -10 }, ease: 'out' },
      { t: 0.8, pose: { ...poses.airSpread, pitch: -16, legR: 46, kneeR: 50 }, ease: 'inOut' },
      { t: 1, pose: { ...poses.dash, pitch: -26 }, ease: 'inOut' },
    ])(air);
    return { ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 };
  }
  // 撑地不到 3 帧就不屈膝缓冲、不蹬直（疾跑.ts 的 shortStanceSec，同 起-姿势.ts）：原来每一落步膝一帧 25° → 53° 又弹回去（姿势体检）
  return sprintPose(p, yaw, strideCycles(track, a, vRef), Math.max(6, track.speed(a)), { height, shortStanceSec: 3 / 60 });
};
const offStage = (a: number) => a >= SHOT_BREAK_WALL && a < cutA;

const huangPanRaw = (a: number): HuangPanState => {
  if (a >= cutA) {
    if (a < blastA) {
      const pose = a < hpDrop.t1 ? { ...placePose(poses.airSpread, hpDrop.at(a), 180), ground: 0 } : onGround(placePose({ ...poses.tense, pitch: -14, legR: 26, legL: 2 }, hpShaft, 175), hpShaft[2]);
      return { pose, bowPull: 0 };
    }
    const pose = launched(hpShaft, a, 0.02, 175);
    return { pose, bowPull: 0, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25, afterimage: 'highSpeed' };
  }
  if (a < hpRunA) {
    const freeze = smoothstep01(win(a, grabA - 0.28, grabA));
    const yank = bump(a, grabA, grabA + 0.3);
    return {
      pose: onGround(
        {
          ...hp13,
          headPitch: lerp(hp13.headPitch ?? 0, -10, freeze),
          pitch: lerp(hp13.pitch ?? 0, -8, freeze) + 12 * yank,
          armL: (hp13.armL ?? 0) + 22 * yank,
          twist: (hp13.twist ?? 0) - 18 * yank,
        },
        DECK_Z,
      ),
      bowPull: 0,
    };
  }
  const run = runner(hpRun, a, 30, 1.875);
  const turnK = smoothstep01(win(a, hpRunA, hpRunA + 0.14));
  const runYaw = hpRun.yaw(a);
  const y0 = hp13.yaw ?? 0;
  const yaw = turnK < 1 ? lerp(y0, y0 + ((((runYaw - y0) % 360) + 360) % 360), turnK) : runYaw;
  return { pose: { ...run, yaw }, bowPull: 0, afterimage: a >= SHOT_LEAP_GAP && hpRun.speed(a) > 16 ? 'highSpeed' : false, hidden: offStage(a) };
};
// 几段姿势接缝处缓过去（原来一帧换：起跑、跑着起跳、落地接着跑、落进井底、炸飞，腿一帧甩 50～95°、胳膊 30～120°，姿势体检）：
//   落地缓在落地前、落地前 2 帧缓完（脚离地还远时摆好，落地以后不跟着腿滑），别的缓在接缝后。切镜那一下（进井底）不缓
const LAND_LEAD = 2 / 60;
const leapSeams = (track: ParkourTrack) => track.leaps.flatMap((l) => [{ t: l.t0 }, { t: l.t1, before: true, lead: LAND_LEAD }]);
export const huangPanAt = easeSeams(huangPanRaw, [{ t: hpRunA }, ...leapSeams(hpRun), { t: hpDrop.t1, before: true, lead: LAND_LEAD }, { t: blastA }]);

// 揪肩时右臂持杖顺右手外侧（画左，正 armRRoll / 正 staffSide）立在肩外，不挡刘心忠自己全脸、不穿黄叛头颅；左臂自然探南揪住黄叛肩头
const liuTalk = poseTrack([
  { t: 0, pose: { ...liu13 } },
  { t: LIU_STEP[0], pose: { ...poses.tense, pitch: -8, headPitch: -2, armR: 40, armRYaw: 8, armRRoll: 14, elbowR: 32 }, ease: 'out' },
  { t: LIU_STEP[1], pose: { ...poses.tense, pitch: -10, headPitch: 0, armR: 38, armRYaw: 12, armRRoll: 18, elbowR: 32, armL: 48, armLYaw: 20, armLRoll: 18, elbowL: 40, twist: 8 }, ease: 'inOut' },
  { t: grabA, pose: { ...poses.tense, pitch: -10, headPitch: 2, armR: 38, armRYaw: 14, armRRoll: 20, elbowR: 30, armL: 56, armLYaw: 24, armLRoll: 20, elbowL: 36, twist: 10 }, ease: 'snap' },
  { t: hpRunA, pose: { ...poses.tense, pitch: -12, headPitch: 2, armR: 38, armRYaw: 12, armRRoll: 18, elbowR: 32, armL: 50, armLYaw: 20, armLRoll: 16, elbowL: 42, twist: 4 }, ease: 'out' },
  { t: liuRunA, pose: { ...poses.tense, pitch: -16, headPitch: 4, armR: 36, armRYaw: 8, armRRoll: 12, elbowR: 30, armL: 34, armLRoll: 10, elbowL: 64, twist: -16 }, ease: 'inOut' },
]);
const liuYawPre = (a: number) => {
  const y0 = liu13.yaw ?? 0;
  const yg = nearAngle(y0, GRAB_YAW);
  // 黄叛冲出去 0.1 秒前始终偏脸面向黄叛与机位，之后再拧身向东起冲（拧完正好接上跑步朝向）
  const turn0 = hpRunA + 0.1;
  if (a < turn0) return lerp(y0, yg, smoothstep01(win(a, LIU_STEP[0] - 0.05, LIU_STEP[0] + 0.2)));
  const yr = liuRun.yaw(liuRunA + 0.05);
  return lerp(yg, yg + ((((yr - yg) % 360) + 360) % 360), smoothstep01(win(a, turn0, liuRunA + 0.1)));
};
const liuRaw = (a: number): LiuState => {
  if (a >= cutA) {
    if (a < blastA) {
      if (a < liuDrop.t1) return { pose: { ...placePose(poses.airSpread, liuDrop.at(a), 185), ground: 0 } };
      const k = smoothstep01(win(a, castA, blastA - 0.08));
      // 杖指脚下蹲得更深、少弯腰（原来前倾 40°、大腿竖着，重心在脚前 0.5 格，炸开前定住那几帧要往前栽，姿势体检）
      return { pose: onGround({ ...placePose(k > 0 ? poses.castDown : poses.tense, liuShaft, 190), pitch: lerp(-14, -32, k), legR: lerp(22, 58, k), legL: lerp(6, 40, k) }, liuShaft[2], 1.95) };
    }
    const pose = launched(liuShaft, a, 0, 190);
    return { pose, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25, afterimage: 'highSpeed' };
  }
  if (a < liuRunA) {
    const p = liuTalk(a);
    const u = win(a, LIU_STEP[0], LIU_STEP[1]);
    const stride = u > 0 && u < 1 ? Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u) : 0;
    return {
      pose: onGround({ ...placePose(p, liuStep.at(a), liuYawPre(a)), legR: (p.legR ?? 0) + 26 * stride, legL: (p.legL ?? 0) - 26 * stride, kneeR: (p.kneeR ?? 0) + 16 * Math.abs(stride), kneeL: (p.kneeL ?? 0) + 16 * Math.abs(stride) }, DECK_Z, 1.95),
      staffSide: 16,
    };
  }
  if (a > rocketA - 0.12 && a < rocketA) {
    const pose = placePose(poses.castDown, liuRun.at(a), liuRun.yaw(a));
    return { pose: { ...pose, pitch: -36, legR: 40, kneeR: 30, legL: 30, kneeL: 24 } };
  }
  const run = runner(liuRun, a, 32, 1.95);
  return {
    pose: a < liuRunA + 0.1 ? { ...run, yaw: liuYawPre(a) } : run,
    afterimage: a >= SHOT_LEAP_GAP && liuRun.speed(a) > 16 ? 'highSpeed' : false,
    hurt: a > rocketA && a < rocketA + 0.2,
    hidden: offStage(a),
  };
};
// 同黄叛；另有起跑前蹲下杖指脚下、井底举杖那两下。杖指脚下那一下缓在接缝前：火箭跳那发按 rocketA − 0.1 的杖头出膛，缓在接缝后杖头就挪了，炸的时刻跟着差 2 毫秒。
//   这一处连朝向缓、拉长到 0.15 秒：拧身向东（liuYawPre，到 liuRunA + 0.1 才拧完）被杖指脚下截断，不缓就一帧补转 42°，近景占画面六成（看片 12-05）
export const liuAt = easeSeams(liuRaw, [
  { t: liuRunA }, { t: rocketA - 0.12, before: true, yaw: true, dur: 0.15 }, ...leapSeams(liuRun), { t: liuDrop.t1, before: true, lead: LAND_LEAD }, { t: castA, dur: 0.1 }, { t: blastA },
]);

// ---------- 迫击炮与 100–120 m/s 超高速火箭跳特效（爆坑级 + 破风锥 + 定向推冲环！） ----------
const pointBlank = (from: V3, to: V3, t1: number, sec: number, seed: number) =>
  flyHoming({ from, dir: norm3(sub3(to, from)), launchSec: t1 - sec, target: () => to, speed: dist3(from, to) / sec, armSec: 0, proximity: 0.05, seed });
// 两发都从杖头出（戏/杖头.ts，按出膛那一刻的姿势；用户 12-05：法术该从杖头发，原来按脚底往上估）
const rocketShell = pointBlank(liuStaffMuzzle(liuAt(rocketA - 0.1)), up(gapTakeoffLiu, 0.1), rocketA, 0.1, 1404);
const shaftShell = pointBlank(liuStaffMuzzle(liuAt(blastA - 0.12)), blastAt, blastA, 0.12, 1405);
const rocketBlast = pathBlast(rocketShell)!;
const shaftBlast = pathBlast(shaftShell)!;

const gapRocketFx = rocketJumpFxSpec({
  t0: rocketA,
  t1: rocketLeap.t1,
  blastAt: rocketBlast.at,
  launchDir: rocketLaunchDir,
  posAt: (t) => up(liuRun.at(t), 1.0),
  radius: 5.8,
  intensity: 1.1,
  seed: 1471,
});
const speedDashes: SpeedDashSpec[] = [
  { ...gapRocketFx.dash, minSpeed: 24, fullSpeed: 112 },
  // 竖井底 115 m/s 爆坑升井超高速破风锥
  {
    t0: blastA,
    t1: blastA + 0.5,
    posAt: (t) => [liuShaft[0], liuShaft[1], upZ(liuShaft[2], t, 0) + 1.0],
    minSpeed: 28,
    fullSpeed: 115,
    style: 'rocket',
    cone: { radius: 1.7, length: 5.8, rings: 3, opacity: 0.95 },
    streaks: { count: 40, radiusRange: [0.9, 3.6], length: 1.25, alpha: 0.95 },
    ribbon: { lengthSec: 0.14, width: 0.44 },
    seed: 1472,
  },
  // 监守者 24 m/s 贯墙东追幽匿青破风
  {
    t0: wGoA + 0.15,
    t1: cutA - 0.05,
    posAt: (t) => up(wTrack.at(t), 1.6),
    minSpeed: 18,
    fullSpeed: 30,
    style: 'warden',
    cone: { radius: 2.1, length: 5.0, rings: 2, opacity: 0.5 },
    streaks: { count: 26, radiusRange: [1.6, 4.0], length: 1.0, alpha: 0.65 },
    ribbon: false,
    seed: 1473,
  },
];

// ---------- 振动、事件与爆坑/贯墙级破坏 ----------
const shaftSensors: BlockPos[] = [[-708, -50, 237], [-707, -50, 239]];
const pulses: PulseDef[] = shaftSensors.map((sensor) => ({ t: blastA + Math.floor(dist3(blastAt, cellMid(sensor))) / 20, sensor, source: blastAt }));
const hidden: LiYingState = { pose: placePose(poses.rest, G4(-917, -51, 221.3)), blade: sheathed, hidden: true };

const hits: HitEvent[] = [
  ...hpRun.leaps.map((l) => ({ t: l.t1, at: hpRun.at(l.t1), kind: 'land' as const, strength: 0.7 })),
  // 东豁口 112 m/s 爆坑火箭跳起爆（rocketBoost 定向气爆推冲环）
  {
    t: rocketBlast.sec,
    at: rocketBlast.at,
    kind: 'explosion',
    strength: 1.8,
    look: {
      tier: 'mountain',
      size: 4.2,
      crater: 2.6,
      verticalScale: 0.6,
      rocketBoost: { dir: rocketLaunchDir, radius: 5.8, rings: 3, style: 'rocket', intensity: 1.1 },
    },
  },
  { t: rocketLeap.t1, at: liuRun.at(rocketLeap.t1), kind: 'land', strength: 0.9 },
  { t: archTouchA, at: G4(-916, -48.6, ARCH_Z), kind: 'wall', strength: 2.4, dir: [1, 0, 0] },
  { t: archOutA, at: up(archEast, 1.8), kind: 'wall', strength: 2.2, dir: [1, 0, 0], look: { shock: 0.55 } },
  { t: hpDrop.t1, at: hpShaft, kind: 'land', strength: 0.75 },
  // 竖井底 115 m/s 爆坑迫击炮升井：保留火球、冲击扭曲与向上推冲环，炸坑碎块改由下方可控高度 breaks 生成，避免 54 m/s 巨石直冲竖井并在镜 7 俯拍时回落糊镜/挡胸
  {
    t: shaftBlast.sec,
    at: shaftBlast.at,
    kind: 'explosion',
    strength: 1.9,
    look: {
      tier: 'mountain',
      size: 3.1,
      crater: 0,
      verticalScale: 0.55,
      smoke: false,
      rocketBoost: { dir: [0, 0, 1], radius: 4.6, rings: 3, style: 'rocket', intensity: 0.95 },
    },
  },
];

const breaks: BreakDef[] = [
  // 贯墙级整片撞穿多层深板岩拱墙（连拱顶走道一并清净，不留浮空拱石）
  ...breachBreaks({ from: wTrack.at(archTouchA), to: archEast, t0: archTouchA, t1: archEastA }, G4(-907.3, -51, ARCH_Z), { seed: 1401, push: [1, 0, 0.18], maxDebris: 220, tier: 'mountain', breachRadius: 3.1, breachHeight: 7.6 }, [-2.0, 1.0]),
  // 钻出拱墙东面那一下打中处脚下地砖崩一圈（第五轮打中冒在半空，离最近的实心 2.3 格没碎；撞了没碎清单 12-05）
  { t: archOutA, kind: 'sphere', center: add3(up(archEast, 1.0), [0.4, 0, 0]), radius: 2.4, verticalScale: 0.75, push: [1, 0, 0.25], scaleMode: 'mountain', maxDebris: 50, chips: 140, dust: 0.5, seed: 1411 },
  // 刘心忠 30 m/s 冲过东高台撞上的那架梯子撞碎（撞了没碎清单 12-05）
  { t: LADDER_HIT_A, kind: 'sphere', center: G4(-797.5, -44.5, 211.5), radius: 0.75, push: [1, 0, 0.3], maxDebris: 6, chips: 24, dust: 0.3, seed: 1412 },
  // 竖井底北走廊冲进踩碎阻挡物
  chargeBreaks({ from: add3(shaftIn0, [0.4, 0, 0]), to: add3(shaftBrake, [0.4, 0, 0]), t0: wInA - 0.42, t1: wInA - 0.02, radius: 1.2, height: 3.1 }, { seed: 1403, push: [0, -1, 0.2], maxDebris: 18 }),
  // 竖井底炮轰炸坑：限制抛射初速上限 16 m/s（最高抛高 ≤ 4m，始终低于镜 7 y=-39.5 机位且在 6.5s 前全部落回 z=240 坑底），杜绝镜 7 贴脸巨石糊屏与尾帧挡胸
  {
    t: shaftBlast.sec,
    kind: 'sphere',
    center: add3(blastAt, [0, 0, -0.3]),
    radius: 2.6,
    verticalScale: 0.52,
    scaleMode: 'normal',
    maxDebris: 80,
    chips: 220,
    dust: 0,
    fling: { push: 11, spread: 7, lift: 7 },
    maxSpeed: 16,
    rimTilt: { width: 1.4, maxDeg: 22, maxLift: 0.3 },
    trails: { count: 32, includeDebris: true, color: [1, 0.82, 0.38] },
    seed: 1409,
  },
];

const wSteps = sprint.events.flatMap((e) => (e.kind === 'footfall' && e.sec < cutA && !(e.p[0] > bend2[0] && e.p[0] < archEast[0] + 0.5) ? [{ t: e.sec, at: e.p, dir: e.dir }] : []));
const deckSteps = (track: ParkourTrack, vRef: number, height: number) =>
  sprintSteps((t) => ({ loc: track.at(t), yaw: track.yaw(t), cycles: strideCycles(track, t, vRef), v: Math.max(6, track.speed(t)), opts: { height } }), track.t0, Math.min(track.t1, SHOT_BREAK_WALL)).filter((st) => track.air(st.t) < 0);
const peopleSteps = [...deckSteps(hpRun, 30, 1.875), ...deckSteps(liuRun, 32, 1.95)].sort((x, y) => x.t - y.t);
const env: EnvDef[] = [
  ...turn.events.flatMap((e): EnvDef[] => (e.kind === 'land' ? [{ kind: 'landing', t: e.sec, at: e.p, strength: e.force, cracks: false, seed: 1406 }] : [])),
  // 震天怒吼推散沟头焦烟气浪
  { kind: 'gust', t: roarA + 0.67, at: W, dir: [1, 0, 0], strength: 1.8, seed: 1409 },
  ...(wSteps.length ? [{ kind: 'steps' as const, t: wSteps[0]!.t, steps: wSteps, strong: true, by: '监守者' as const, seed: 1407 }] : []),
  ...(peopleSteps.length ? [{ kind: 'steps' as const, t: peopleSteps[0]!.t, steps: peopleSteps, by: '人' as const, seed: 1408 }] : []),
];

// ---------- 补光与烟尘（保留第四轮冷光照脸与井底仰吼照明） ----------
const roarLight = (t: number): FxLight[] => {
  const s0 = storyAt(key, screenTime(SHOT_ROAR, stops)), s1 = storyAt(key, screenTime(SHOT_GO, stops));
  if (t < s0 - 0.1 || t > s1 + 0.1) return [];
  const k = smoothstep01((t - (s0 - 0.1)) / 0.18) * (1 - smoothstep01((t - (s1 - 0.2)) / 0.25));
  return [{ at: add3(up(W, 2.4), [1.8, -0.8, 0.2]), color: '#7fe9ff', intensity: 4.5 * k, distance: 6, decay: 1.5 }];
};
const eastGoLight = (t: number): FxLight[] => {
  const s0 = storyAt(key, screenTime(SHOT_GO, stops)), s1 = storyAt(key, screenTime(SHOT_LEAP_GAP, stops));
  if (t < s0 - 0.05 || t > s1 + 0.05) return [];
  return [{ at: G4(-824.8, -43.0, 213.8), color: '#82e2ff', intensity: 4.2, distance: 6.5, decay: 1.5 }];
};
const breachOutLight = (t: number): FxLight[] => {
  const u = t - storyAt(key, screenTime(archOutA, stops));
  if (u < -0.05 || u > 0.75) return [];
  const k = u < 0 ? smoothstep01((u + 0.05) / 0.05) : (1 - u / 0.75) ** 1.4;
  const a = actionTime(t - storyAt(key, 0), stops);
  return [
    { at: G4(-906.2, -49.2, ARCH_Z + 0.8), color: '#ffb468', intensity: 20 * k, distance: 11, decay: 1.45 },
    // 随身正面冷青高光让 24 m/s 撞破石墙东追的监守者从碎石雨里一眼跳脱
    { at: add3(up(wTrack.at(a), 2.2), [1.4, -0.6, 0]), color: '#6be8ff', intensity: 9.0 * k, distance: 8, decay: 1.45 },
  ];
};
const shaftFaceLight = (t: number): FxLight[] => {
  const s0 = storyAt(key, screenTime(wInA - 0.1, stops));
  if (t < s0) return [];
  const a = actionTime(t - storyAt(key, 0), stops);
  const k = smoothstep01((t - s0) / 0.28);
  return [{ at: add3(up(wTrack.at(a), 4.1), [0, -0.6, 0]), color: '#7fe9ff', intensity: 5.5 * k, distance: 6.5, decay: 1.55 }];
};
const fx = (t: number): ScreenFx => ({
  puffs: b13.trenchSmoke.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life),
  lights: [...roarLight(t), ...eastGoLight(t), ...breachOutLight(t), ...shaftFaceLight(t)],
});

const runMid = (a: number) => lerpV(hpRun.at(a), liuRun.at(a), 0.5) as V3;

export const beat: Beat = {
  key,
  liYing: () => hidden,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  homingMortars: [{ paths: [rocketShell] }, { paths: [shaftShell] }],
  stops,
  pulses,
  fx,
  hits,
  takeoffs: [...leapTakeoffs(hpRun, 0.7)],
  breaks,
  env,
  speedDashes,
  shots: [
    // 1. 扑空转恨：西巷焦烟沟头贴地低机位缓推，监守者狠嗅沟头空无一物，触须暴闪猛转正东！
    { name: '扑空转恨', t0: 0, t1: SHOT_ROAR, cam: dollyShot(0, SHOT_ROAR, { pos: G4(-925.2, -50.2, 222.6), tgt: G4(-923.5, -48.5, 219.2), lens: 20 }, { pos: G4(-924.8, -50.1, 222.2), tgt: G4(-923.3, -48.3, 219.2), lens: 21.5 }) },
    // 2. 震天怒吼：监守者右前方 50° 低机位（头、张开肋骨与冷青胸口同框），冲正东爆出震彻洞厅怒吼！
    { name: '震天怒吼', t0: SHOT_ROAR, t1: SHOT_GO, cam: dollyShot(SHOT_ROAR, SHOT_GO, { pos: G4(-919.2, -49.5, 222.8), tgt: G4(-923.5, -48.6, 219.2), lens: 24 }, { pos: G4(-919.0, -49.4, 222.9), tgt: G4(-923.5, -48.4, 219.2), lens: 25 }) },
    // 3. 揪肩：东豁口西沿正西偏北高机位双人前侧近景（避开南沿感测体），刘心忠一把揪住黄叛往东带，黄叛先冲、刘心忠拧身跟上
    { name: '揪肩', t0: SHOT_GO, t1: SHOT_LEAP_GAP, cam: dollyShot(SHOT_GO, SHOT_LEAP_GAP, { pos: G4(-825.6, -42.2, 212.2), tgt: G4(-822.1, -43.3, 212.0), lens: 25 }, { pos: G4(-825.2, -42.2, 212.0), tgt: G4(-822.1, -43.3, 212.0), lens: 26 }) },
    // 4. 跃东豁口：南侧抬高至 y=-38.8 纯空气走廊平稳横移侧俯全景——清晰越过 z=214 幽匿矮沿，完整收进 9 米大豁口、112 m/s 爆坑火箭跳与二人分道持续东飙
    { name: '跃东豁口', t0: SHOT_LEAP_GAP, t1: SHOT_BREAK_WALL, debrisCap: 0.22, cam: smoothShot(SHOT_LEAP_GAP, SHOT_BREAK_WALL, (a) => {
      const mid = smoothPoint(runMid, a, { sigmaSec: 0.14, zSigmaSec: 0.2, minSec: SHOT_LEAP_GAP, maxSec: SHOT_BREAK_WALL });
      const u = win(a, SHOT_LEAP_GAP, SHOT_BREAK_WALL);
      const k = lerp(u, smootherstep01(u), 0.35);
      return {
        pos: G4(lerp(-820.2, -801.5, k), -38.8, 220.6),
        tgt: [mid[0] + 0.6, G4(0, 0, 211.7)[1], softMin(mid[2] + 0.5, G4(0, -42.4, 0)[2], 0.8)],
        lens: 20,
      };
    }, { posSigmaSec: 0.13, posZSigmaSec: 0.16, dirSigmaSec: 0.15 }) },
    // 5. 贯墙狂追：南侧开阔场子（z=227.6..228.4 全空气）顺滑侧跟，让 24 m/s 破墙狂奔的监守者从撞穿拱墙至冲越场心全程稳居画内，杜绝机位被超车空拍北墙
    {
      name: '贯墙狂追',
      t0: SHOT_BREAK_WALL,
      t1: cutA,
      debrisCap: 0.22,
      cam: smoothShot(
        SHOT_BREAK_WALL,
        cutA,
        (a) => {
          const u = win(a, SHOT_BREAK_WALL, cutA);
          const k = lerp(u, smootherstep01(u), 0.3);
          const wPos = up(wTrack.at(a), 1.85);
          return {
            pos: G4(lerp(-901.5, -883.5, k), -47.2, lerp(227.0, 227.4, k)),
            tgt: add3(wPos, [0.4, 0, 0]),
            lens: 20,
          };
        },
        { posSigmaSec: 0.12, posZSigmaSec: 0.14, dirSigmaSec: 0.10 },
      ),
    },
    // 6. 井底炮轰：城心东院竖井底正中偏南纯空气位（x=-708.5 远离西竖井墙消除左侧 1/3 墙体挡屏）带势球面云台顺滑上仰，看清爆坑金火球与 115 m/s 升井二人
    {
      name: '井底炮轰',
      t0: cutA,
      t1: SHOT_LOOKDOWN,
      debrisCap: 0.22,
      cam: smoothShot(
        cutA,
        SHOT_LOOKDOWN,
        glideShot(
          blastA - 0.14,
          SHOT_LOOKDOWN,
          { pos: G4(-708.5, -46.8, 247.0), tgt: G4(-709.0, -48.6, 240.0), lens: 17 },
          { pos: G4(-708.5, -46.8, 247.0), tgt: G4(-709.0, -13.0, 240.0), lens: 17 },
          0.2,
        ),
        { posSigmaSec: 0, dirSigmaSec: 0.12 },
      ),
    },
    // 7. 井底俯吼：竖井上方 71° 俯拍缓降（叠加 debrisCap: 0.14 彻底杜绝散落碎石贴脸遮挡），尾帧稳停双臂高举外张、肋骨全张的 ROAR_END 巅峰定格
    { name: '井底俯吼', t0: SHOT_LOOKDOWN, t1: 99, debrisCap: 0.14, cam: dollyShot(SHOT_LOOKDOWN, SEC, { pos: G4(-708.2, -39.5, 237.0), tgt: G4(-708.4, -47.4, 234.3), lens: 35 }, { pos: G4(-708.25, -40.6, 236.7), tgt: G4(-708.4, -47.2, 234.3), lens: 37 }) },
  ],
};
