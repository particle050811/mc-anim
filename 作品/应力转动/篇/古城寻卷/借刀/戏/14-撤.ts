// 7-撤（合 3，第三版）：沟还冒着烟，监守者直起身，头慢慢转向墙头朝两个人嗅（原版嗅：认人靠气味）。刘心忠一把拽上黄叛「走！」，两人沿北墙走道往东飞跑：
//   跃过交汇处的砖垛、黄叛跳过塌掉的那一截，刘心忠往脚下砸一发炮把自己崩过去（6-迫击炮 那招）。它吼一声在墙下追，一头撞穿挡路的拱墙，沿场子北沿往东冲。
//   剪到城心东院竖井底（两人来时砸下来的地方）：两人一落地，刘心忠杖头朝下往两人脚下一砸，借爆炸把两人一起崩上竖井；它追到井底，冲着井口吼（接 7-回城报告）。
//   监守者：小跳转身对着墙头 → 嗅 → 吼 → 疾冲压肩撞穿拱墙（库/生物/监守者疾冲.ts）；竖井底那条走廊地上有坑、墙边有催发体，疾冲的脚会踩进坑里，照旧用原版跑的动画冲进来。纯函数。
// 竖井底那一剪是省掉的路程：场子到竖井 150 米，照疾跑要五六秒，跑的过程上一镜交代过了。井边两只感测体被爆炸点亮，离尖啸体 (−708, −50, 228) 都超过 8 格，不叫；
//   炸点 8 格内还有一只 (−707, −50, 233)，原版也会亮、再传给 5 格外那只尖啸体叫一声，这里没画（剧本没有这一声）。它冲进走廊时把那只尖啸体和旁边的感测体踩碎。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose, sprintSteps } from '@库/角色/疾跑.ts';
import { onGround } from '@库/角色/着地.ts';
import { READY, wardenChain, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenBounds, type WardenPlacement } from '@库/生物/监守者骨架.ts';
import { wardenRoar, wardenSniff, wardenTurn } from '@库/生物/监守者招式.ts';
import { flyHoming, pathBlast } from '@库/特效/追踪弹道.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, trackShot } from '../动作/镜头.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { handoffB4 } from './交接.ts';
import * as b13 from './13-假死.ts';
import { chargeBreaks } from '../动作/开路.ts';
import { breachBreaks, DECK_FEET, EAST_DECK_WEST_EDGE, JUNCTION_APEX, JUNCTION_EAST, JUNCTION_WEST, parkour, SENSOR_HOP, strideCycles, WALK_Z, WEST_DECK_EAST_EDGE, type ParkourTrack } from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import type { Beat, BlockPos, BreakDef, EnvDef, HitEvent, HitStop, HuangPanState, LiuState, LiYingState, PulseDef, WardenState } from './类型.ts';

const key = '7-撤';
const SEC = 7;
const f = (n: number) => n / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];

// ---------- 接 7-假死 ----------
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];
const w13 = b13.wardenAt(b13.endA);
const W = ground(w13.p);
const hp13 = b13.huangPanAt(b13.endA).pose;
const liu13 = b13.liuAt(b13.endA).pose;
// 7-假死 末尾两人的姿势贴过地（onGround 把 loc 往下挪了），跑起来从走道面上起
const DECK_Z = G4(0, DECK_FEET, 0)[2];
const hpTop: V3 = [hp13.loc[0]!, hp13.loc[1]!, DECK_Z];
const liuTop: V3 = [liu13.loc[0]!, liu13.loc[1]!, DECK_Z];
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;

// ---------- 时刻（动作秒） ----------
// 它一转过来嗅两人就跑：从段头到拔腿 1.2 秒（不站着干等），「走！」是拽着黄叛转身时喊的；它吼完（吼的那一下在 2.8）才追
const turnA = 0.1;
const sniffA = 0.35;
const grabA = 0.95;
const goA = 1.05; // 「走！」
const liuRunA = 1.2;
const hpRunA = 1.26;
const roarA = 1.3;
const wGoA = 2.85;
/** 剪到竖井底 */
const cutA = 4.0;
const castA = 4.14;
const blastA = 4.42;
/** 它冲进井底刹住、仰头吼（吼的那一下在 6.7，段尾前） */
const wInA = 5.0;
const wRoarA = 5.2;
const stops: HitStop[] = [{ t: blastA, hold: f(4) }];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = { sniffA, goA, roarA, cutA, blastA, endA };

// ---------- 墙顶往东跑：跃过交汇处的砖垛 → 西段走道 → 黄叛跳过缺口、刘心忠炸自己过去 ----------
const liuRocketA = { edge: G4(WEST_DECK_EAST_EDGE - 0.35, DECK_FEET, WALK_Z - 0.1) };
const liuRun = parkour(liuTop, liuRunA, [
  { kind: 'run', to: G4(JUNCTION_WEST - 0.1, DECK_FEET, WALK_Z - 0.1), v: 27, accel: 0.25 },
  { kind: 'leap', to: G4(JUNCTION_EAST + 0.2, DECK_FEET, WALK_Z - 0.1), v: 27, apex: JUNCTION_APEX + 0.1 },
  { kind: 'run', to: G4(SENSOR_HOP.west, DECK_FEET, WALK_Z - 0.1), v: 28 },
  { kind: 'leap', to: G4(SENSOR_HOP.east, DECK_FEET, WALK_Z - 0.1), v: 28, apex: SENSOR_HOP.apex },
  { kind: 'run', to: liuRocketA.edge, v: 28 },
  // 炮在脚下炸开，崩起来飞过 18 米的缺口
  { kind: 'leap', to: G4(EAST_DECK_WEST_EDGE + 2.6, DECK_FEET, WALK_Z - 0.1), v: 30, apex: 4.2 },
  { kind: 'run', to: G4(-826, DECK_FEET, WALK_Z - 0.1), v: 28 },
]);
const hpRun = parkour(hpTop, hpRunA, [
  { kind: 'run', to: G4(JUNCTION_WEST - 0.1, DECK_FEET, WALK_Z), v: 30, accel: 0.25 },
  { kind: 'leap', to: G4(JUNCTION_EAST + 0.2, DECK_FEET, WALK_Z), v: 30, apex: JUNCTION_APEX },
  { kind: 'run', to: G4(SENSOR_HOP.west, DECK_FEET, WALK_Z), v: 30 },
  { kind: 'leap', to: G4(SENSOR_HOP.east, DECK_FEET, WALK_Z), v: 30, apex: SENSOR_HOP.apex },
  { kind: 'run', to: G4(WEST_DECK_EAST_EDGE - 0.3, DECK_FEET, WALK_Z), v: 30 },
  { kind: 'leap', to: G4(EAST_DECK_WEST_EDGE + 1.4, DECK_FEET, WALK_Z), v: 30, apex: 1.9 },
  { kind: 'run', to: G4(-826, DECK_FEET, WALK_Z), v: 30 },
]);
/** 第三跳（交汇处、感测体之后）是炸自己飞过缺口那一下 */
const rocketLeap = liuRun.leaps[2];
const rocketA = rocketLeap.t0;

// ---------- 竖井底：两人从北边一跃落在来时砸下来的地方（6-追兵落城），炸起来 ----------
const hpShaft = G4(-709.6, -50, 240.6);
const liuShaft = G4(-708.6, -50, 239.3);
const blastAt = G4(-709.15, -50.3, 240.0);
const shaftTopZ = G4(handoffB4.shaftFloor[0], -6, 240)[2];
const hpDrop = arcMoveTimed(G4(-709.3, -50, 233.6), hpShaft, cutA - 0.15, cutA + 0.06, 1.4);
const liuDrop = arcMoveTimed(G4(-708.4, -50, 232.9), liuShaft, cutA - 0.13, cutA + 0.08, 1.3);
/** 崩上去：初速 28 米/秒往上，慢慢减；井口（y −6）以上不画 */
const upZ = (feetZ: number, a: number, delay: number) => {
  const s = Math.max(0, a - blastA - delay);
  return feetZ + 28 * s - 2 * s * s;
};
const launched = (feet: V3, a: number, delay: number, spin: number) => {
  const p: V3 = [feet[0], feet[1], upZ(feet[2], a, delay)];
  const k = a - blastA;
  return { ...placePose(k < 0.35 ? poses.flail : poses.tuck, p, spin + 120 * k), ground: 0 };
};

// ---------- 监守者：转身 → 嗅 → 吼 → 疾冲、压肩撞穿拱墙、沿场子北沿往东；剪过去以后从竖井底北边冲进来、冲井口吼 ----------
const ARCH_Z = 216.8;
/** 先往北、再往东北斜着拐到拱墙西面跟前，压肩正面撞进去（直角拐弯全速转不过来） */
const bend1 = G4(-917.9, -51, 218.0);
const bend2 = G4(-916.6, -51, ARCH_Z);
const archEast = G4(-907.4, -51, ARCH_Z);
const fieldRun = G4(-872.0, -51, ARCH_Z - 0.3);
// 竖井底北边那条走廊（x −711～−706）：x −710、−709 那两列 z 230～235 被 6-举锤砸穿 砸出好几个坑，贴东边一点（x −708.4）跑，两只脚总有一只踩在实地上；
//   右臂离西墙、左臂离 (−707, −50, 229) 那只催发体都还有半格多
const shaftIn0 = G4(-708.4, -50, 222.0);
const shaftBrake = G4(-708.4, -50, 231.5);
const shaftStop = G4(-708.4, -50, 234.3);
const topYaw = yawToward(W, topMid);
const turn = wardenTurn({ from: { p: W, entityYaw: w13.yaw }, lookAt: topMid, startSec: turnA });
const sniff = wardenSniff({ from: { p: W, entityYaw: topYaw }, startSec: sniffA });
/** 吼着对准墙头上往东跑的两个人（吼那一下他们刚过交汇处） */
const roar = wardenRoar({ from: { p: W, entityYaw: topYaw }, startSec: roarA, lookAt: lerpV(hpRun.at(roarA + 1.5), liuRun.at(roarA + 1.5), 0.5) as V3 });
const W_V = 22;
const sprintOf = (shoulderAt?: number, bumpAt?: number) =>
  wardenSprint({ path: [W, bend1, bend2, archEast, fieldRun], startSec: wGoA, speed: W_V, accelSec: 0.3, windupSec: 0.06, ...(shoulderAt ? { shoulder: { from: shoulderAt - 0.2, to: shoulderAt + 0.4 } } : {}), ...(bumpAt ? { bumps: [{ sec: bumpAt, slow: 0.25, dur: 0.15 }] } : {}) });
/** 身子最前那一点（含姿势层，头、身子、胳膊、腿）碰上拱墙西面 x −916 的时刻：先不压肩算一遍，压了肩再算一遍（压肩改了前沿），撞那一下在后一遍的时刻 */
const CORE = ['head', 'body', 'right_arm', 'left_arm', 'right_leg', 'left_leg'] as const;
const touchOf = (m: WardenMove) => {
  const face = G4(-916, -51, ARCH_Z)[0];
  let lo = m.t0;
  let hi = m.t1;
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
  let lo = m.t0;
  let hi = m.t1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (m.at(mid).p[0] < x) lo = mid;
    else hi = mid;
  }
  return hi;
};
const archOutA = whenEastOf(sprint, archEast[0] - 1.2);
/** 「追」切「破墙」：它在拱墙里走到一半 */
const BREAK_OUT_SHOT = 3.45;
const archEastA = whenEastOf(sprint, archEast[0]);
const fieldMove = wardenChain([turn, sniff, roar, sprint]);
// 竖井底：原版跑的动画冲进来刹住（x −708.4 那条线两边有坑，疾冲的脚会踩进去），刹住就仰头冲着井口吼
const shaftTrack = moveTrack([lineMove(shaftIn0, shaftBrake, wInA - 0.42, wInA - 0.02, 'linear'), lineMove(shaftBrake, shaftStop, wInA - 0.02, wInA + 0.3, 'out')]);
const faceSouth = yawToward(shaftIn0, shaftStop);
const shaftRun: WardenMove = {
  name: '冲进井底',
  t0: wInA - 0.42,
  t1: wRoarA,
  at: (t) => {
    const p = shaftTrack.at(t);
    const k = 1 - smoothstep01(win(t, wInA, wInA + 0.35));
    return { p, entityYaw: faceSouth, props: { sec: t, layer: { ...READY, body: { rot: [10 + 22 * k, 0, 0] } }, walkCycle: t < wInA + 0.3 ? { legPhase: dist3(shaftIn0, p), amplitude: 1 } : undefined } };
  },
  events: [],
  keys: [],
  end: { p: shaftStop, entityYaw: faceSouth },
};
const shaftRoar = wardenRoar({ from: { p: shaftStop, entityYaw: faceSouth }, startSec: wRoarA, gain: 1.5 });
const shaftMove = wardenChain([shaftRun, shaftRoar]);
const wTrack = { at: (a: number) => ground((a < cutA ? fieldMove : shaftMove).at(a).p) };
export const wardenAt = (a: number): WardenState => {
  const fr: WardenMoveFrame = a < cutA ? fieldMove.at(a) : shaftMove.at(a);
  // 竖井底仰头冲着井口吼（井在头顶上）
  const look = a >= cutA ? -40 * smoothstep01(win(a, wInA + 0.1, wRoarA + 0.3)) : 0;
  const props = { ...fr.props, headPitch: (fr.props.headPitch ?? 0) + look };
  return { ...wardenStateOf({ ...fr, props }, { heartbeatTicks: 10, hidden: a >= cutA && a < wInA - 0.42 }), sec: storyAt(key, a) };
};

// ---------- 两个追兵 ----------
const runner = (track: ParkourTrack, a: number, vRef: number, height: number) => {
  const p = track.at(a);
  const yaw = track.yaw(a);
  const air = track.air(a);
  if (air >= 0) {
    const j = poseTrack([
      { t: 0, pose: { ...poses.dash, pitch: -20 } },
      { t: 0.35, pose: { ...poses.tuck, pitch: -10 }, ease: 'out' },
      { t: 0.8, pose: { ...poses.airSpread, pitch: -16, legR: 46, kneeR: 50 }, ease: 'inOut' },
      { t: 1, pose: { ...poses.dash, pitch: -26 }, ease: 'inOut' },
    ])(air);
    return { ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 };
  }
  return sprintPose(p, yaw, strideCycles(track, a, vRef), Math.max(6, track.speed(a)), { height });
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a >= cutA) {
    if (a < blastA) {
      const pose = a < hpDrop.t1 ? { ...placePose(poses.airSpread, hpDrop.at(a), 180), ground: 0 } : onGround(placePose({ ...poses.tense, pitch: -14, legR: 26, legL: 2 }, hpShaft, 175), hpShaft[2]);
      return { pose, bowPull: 0 };
    }
    const pose = launched(hpShaft, a, 0.02, 175);
    return { pose, bowPull: 0, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25 };
  }
  if (a < hpRunA) {
    // 它的头转过来：一僵；被一把拽住
    const freeze = smoothstep01(win(a, 0.2, 0.5));
    const yank = bump(a, grabA, grabA + 0.3);
    return { pose: onGround({ ...hp13, headPitch: lerp(hp13.headPitch ?? 0, -24, freeze), pitch: lerp(hp13.pitch ?? 0, -8, freeze) + 10 * yank, legR: lerp(hp13.legR ?? 0, 16, freeze), kneeR: lerp(hp13.kneeR ?? 0, 18, freeze), legL: lerp(hp13.legL ?? 0, 0, freeze), kneeL: lerp(hp13.kneeL ?? 0, 10, freeze), armR: (hp13.armR ?? 0) + 30 * yank }, DECK_Z), bowPull: 0 };
  }
  return { pose: runner(hpRun, a, 30, 1.875), bowPull: 0, afterimage: hpRun.speed(a) > 12 };
};
const liuTalk = poseTrack([
  { t: 0, pose: { ...liu13 } },
  { t: 0.45, pose: { ...poses.tense, pitch: -6, headPitch: -18 }, ease: 'out' },
  // 一把拽住黄叛：左手伸过去
  { t: grabA, pose: { ...poses.tense, pitch: -4, headPitch: -6, armL: 70, armLRoll: 20, elbowL: 10, twist: 24 }, ease: 'snap' },
  { t: goA + 0.1, pose: { ...poses.tense, pitch: -10, headPitch: 4, armL: 40, armLRoll: 10, elbowL: 30, twist: -10 }, ease: 'out' },
]);
export const liuAt = (a: number): LiuState => {
  if (a >= cutA) {
    if (a < blastA) {
      if (a < liuDrop.t1) return { pose: { ...placePose(poses.airSpread, liuDrop.at(a), 185), ground: 0 } };
      // 杖头朝下对着两人脚下
      const k = smoothstep01(win(a, castA, blastA - 0.1));
      return { pose: onGround({ ...placePose(k > 0 ? poses.castDown : poses.tense, liuShaft, 190), pitch: lerp(-14, -40, k), legR: lerp(22, 44, k), legL: lerp(6, 34, k) }, liuShaft[2], 1.95) };
    }
    const pose = launched(liuShaft, a, 0, 190);
    return { pose, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25 };
  }
  if (a < liuRunA) {
    const toHp = nearAngle(0, yawFromTo(liuTop, hpTop) - (liu13.yaw ?? 0));
    const p = liuTalk(a);
    return { pose: onGround({ ...placePose(p, liuTop, liu13.yaw), headYaw: toHp * 0.7 * smoothstep01(win(a, grabA - 0.3, grabA)) }, DECK_Z, 1.95) };
  }
  // 炸自己那一下：杖头朝下一砸
  if (a > rocketA - 0.14 && a < rocketA) {
    const pose = placePose(poses.castDown, liuRun.at(a), liuRun.yaw(a));
    return { pose: { ...pose, pitch: -36, legR: 40, kneeR: 30, legL: 30, kneeL: 24 } };
  }
  return { pose: runner(liuRun, a, 28, 1.95), afterimage: liuRun.speed(a) > 12, hurt: a > rocketA && a < rocketA + 0.2 };
};

// ---------- 迫击炮：刘心忠杖头冒出来往脚下一砸（缺口那一下、竖井底那一下）：追踪弹道算（点对点、0.1 秒就到） ----------
const pointBlank = (from: V3, to: V3, t1: number, sec: number, seed: number) =>
  flyHoming({ from, dir: norm3(sub3(to, from)), launchSec: t1 - sec, target: () => to, speed: dist3(from, to) / sec, armSec: 0, proximity: 0.05, seed });
const rocketShell = pointBlank(up(liuRocketA.edge, 1.3), up(liuRocketA.edge, 0.1), rocketA, 0.1, 1404);
const shaftShell = pointBlank(add3(liuShaft, [-0.3, 0.3, 1.2]), blastAt, blastA, 0.12, 1405);
const rocketBlast = pathBlast(rocketShell)!;
const shaftBlast = pathBlast(shaftShell)!;

// ---------- 振动：爆炸点亮井边两只感测体（离尖啸体都超过 8 格，不叫） ----------
const shaftSensors: BlockPos[] = [[-708, -50, 237], [-707, -50, 239]];
const pulses: PulseDef[] = shaftSensors.map((sensor) => ({ t: blastA + Math.floor(dist3(blastAt, cellMid(sensor))) / 20, sensor, source: blastAt }));

const hidden: LiYingState = { pose: placePose(poses.rest, G4(-917, -51, 221.3)), blade: sheathed, hidden: true };
const hits: HitEvent[] = [
  ...hpRun.leaps.map((l) => ({ t: l.t1, at: hpRun.at(l.t1), kind: 'land' as const, strength: 0.6 })),
  ...liuRun.leaps.slice(0, 2).map((l) => ({ t: l.t1, at: liuRun.at(l.t1), kind: 'land' as const, strength: 0.6 })),
  { t: rocketBlast.sec, at: rocketBlast.at, kind: 'explosion', strength: 1.0 },
  { t: rocketLeap.t1, at: liuRun.at(rocketLeap.t1), kind: 'land', strength: 0.8 },
  { t: archTouchA, at: G4(-916, -48.6, ARCH_Z), kind: 'wall', strength: 2.2, dir: [1, 0, 0] },
  { t: archOutA, at: up(archEast, 1.8), kind: 'wall', strength: 2.0, dir: [1, 0, 0] },
  { t: hpDrop.t1, at: hpShaft, kind: 'land', strength: 0.7 },
  // 1.4：爆炸自带的坑和烟按强度放，1.8 时那团烟把「吼」整镜糊满一秒多
  { t: shaftBlast.sec, at: shaftBlast.at, kind: 'explosion', strength: 1.4 },
];
const breaks: BreakDef[] = [
  // 往南多碎一条（中线南边两格）：和 7-交手 那个破口连成一片，追拍的镜头隔着它看得见钻墙的它；往北再多碎一条（它斜着拐进来、北边那只胳膊离中线将近两格）。
  // 不冒原版烟（smoke 0）：每个碎格冒的 poof 放大 1.4 倍一颗有大半格，白底透黑窟窿，正压在钻墙的它身上；尘照旧是受光的烟尘团。整块碎块少放一些，不然它钻墙那 0.4 秒整个被碎块盖住
  ...breachBreaks({ from: wTrack.at(archTouchA), to: archEast, t0: archTouchA, t1: archEastA }, G4(-907.3, -51, ARCH_Z), { seed: 1401, push: [1, 0, 0.15], smoke: 0, maxDebris: 35 }, [-2.0, 1.0]),
  // 竖井底那条走廊：它踩碎 z 228 那一对感测体、尖啸体冲进来（原版这两格半格高；强者不绕）
  // 胶囊中线往东挪 0.4（x −708）：那一对离它的中线一西一东各半格，都一定碎
  chargeBreaks({ from: add3(shaftIn0, [0.4, 0, 0]), to: add3(shaftBrake, [0.4, 0, 0]), t0: wInA - 0.42, t1: wInA - 0.02, radius: 1.1, height: 3.0 }, { seed: 1403, push: [0, -1, 0.2], smoke: 0.5, maxDebris: 12 }),
];

// 环境（声音也按它配）：它疾冲每一步压个浅坑（拱墙里那几步不压）、小跳转身落地；两人在墙顶跑的每一步（竖井底它用原版跑的动画，自带脚步声）
const wSteps = sprint.events.flatMap((e) => (e.kind === 'footfall' && e.sec < cutA && !(e.p[0] > bend2[0] && e.p[0] < archEast[0] + 0.5) ? [{ t: e.sec, at: e.p, dir: e.dir }] : []));
// 人的落脚照 库/角色/疾跑.ts 的 sprintSteps（喂和姿势同样的几样），腾空那几段不算
const deckSteps = (track: ParkourTrack, vRef: number, height: number) =>
  sprintSteps((t) => ({ loc: track.at(t), yaw: track.yaw(t), cycles: strideCycles(track, t, vRef), v: Math.max(6, track.speed(t)), opts: { height } }), track.t0, Math.min(track.t1, cutA)).filter((st) => track.air(st.t) < 0);
const peopleSteps = [...deckSteps(hpRun, 30, 1.875), ...deckSteps(liuRun, 28, 1.95)].sort((x, y) => x.t - y.t);
const env: EnvDef[] = [
  ...turn.events.flatMap((e): EnvDef[] => (e.kind === 'land' ? [{ kind: 'landing', t: e.sec, at: e.p, strength: e.force, seed: 1406 }] : [])),
  { kind: 'steps', t: wSteps[0]!.t, steps: wSteps, strong: true, by: '监守者', seed: 1407 },
  { kind: 'steps', t: peopleSteps[0]!.t, steps: peopleSteps, by: '人', seed: 1408 },
];

// ---------- 镜头 ----------
const wHead = up(W, 2.7);
const eyes = up(topMid, 1.4);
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
  lines: [{ id: '7-刘心忠-走', t: goA, who: '刘心忠' }],
  hits,
  breaks,
  env,
  shots: [
    // 嗅：它西南边贴地往上看：它直起身子，头慢慢转向墙头，朝两个人那边嗅；墙头两个人在画面上方僵着
    { name: '嗅', t0: 0, t1: grabA - 0.06, cam: dollyShot(0, grabA, { pos: add3(W, [-1.6, -3.3, 0.5]), tgt: lerpV(wHead, eyes, 0.42) as V3, lens: 18 }, { pos: add3(W, [-1.5, -3.1, 0.5]), tgt: lerpV(wHead, eyes, 0.5) as V3, lens: 19 }) },
    // 走：墙头两人东南边齐胸高：刘心忠一把拽上黄叛「走！」，两人转身往东（画右）冲，从镜头前三米擦过去，镜头跟着往右摇
    { name: '走', t0: grabA - 0.06, t1: 1.75, cam: (a) => {
      const k = smoothstep01(win(a, liuRunA, 1.75));
      return { pos: G4(-918.6, -44.0, 217.6), tgt: lerpV(up(topMid, 1.2), up(runMid(a), 1.1), 0.25 + 0.75 * k) as V3, lens: 20 };
    } },
    // 追：它西南边侧跟（离地 3 米，穿过 7-交手 撞出来的那个破口）：它吼完往前冲，压肩撞上拱墙西面；北墙走道上两个人在它前上方跑
    { name: '追', t0: 1.75, t1: BREAK_OUT_SHOT, cam: trackShot((a) => wTrack.at(a), [-2.4, -5.4, 3.0], [4.5, 2.0, 1.8], 18, 0.06) },
    // 破墙：拱墙东面外的场子里、出口东南边 5 米：拱墙东面朝镜头炸开，它从碎块里钻出来、从镜头左边冲过去（跟拍的镜头穿着破口走，碎块全糊在镜头前）
    { name: '破墙', t0: BREAK_OUT_SHOT, t1: cutA, cam: (a) => {
      const k = smoothstep01(win(a, archOutA, cutA));
      return { pos: G4(-902.5, -49.0, 220.6), tgt: lerpV(G4(-908.2, -49.3, ARCH_Z), up(wTrack.at(a), 1.7), k) as V3, lens: 18 };
    } },
    // 井：城心东院竖井底，南边往北看：两人从北边一跃落地，刘心忠杖头朝下一砸，炸开，两人被崩上竖井，镜头往上甩跟着；井边感测体亮了
    { name: '井', t0: cutA, t1: wInA - 0.05, cam: (a) => {
      const whip = smoothstep01(win(a, blastA + 0.05, blastA + 0.5));
      return { pos: G4(-710.2, -48.6, 245.0), tgt: G4(lerp(-709.2, -709.4, whip), lerp(-49.0, -22, whip), lerp(239.6, 240.2, whip)), lens: 18 };
    } },
    // 吼：井底贴地仰拍：它从北边冲进来刹住，仰着头冲井口吼；井口上方两个黑点已经没了
    { name: '吼', t0: wInA - 0.05, t1: 99, cam: dollyShot(wInA, SEC, { pos: G4(-708.2, -49.5, 241.4), tgt: up(shaftStop, 2.4), lens: 18 }, { pos: G4(-708.3, -49.55, 241.6), tgt: up(shaftStop, 3.2), lens: 18 }) },
  ],
};
