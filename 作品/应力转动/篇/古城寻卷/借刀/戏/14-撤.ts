// 7-撤（合 3，第三版）：沟还冒着烟，监守者直起身，头慢慢转向墙头朝两个人嗅（原版嗅：认人靠气味）。刘心忠一把拽上黄叛「走！」，两人沿北墙走道往东飞跑：
//   跃过交汇处的砖垛、黄叛跳过塌掉的那一截，刘心忠往脚下砸一发炮把自己崩过去（6-迫击炮 那招）。它吼一声在墙下追，一头撞穿挡路的拱墙，沿场子北沿往东冲。
//   剪到城心东院竖井底（两人来时砸下来的地方）：两人一落地，刘心忠杖头朝下往两人脚下一砸，借爆炸把两人一起崩上竖井；它追到井底，冲着井口吼（接 7-回城报告）。
//   监守者：小跳转身对着墙头 → 嗅 → 吼 → 疾冲压肩撞穿拱墙（库/生物/监守者疾冲.ts）；竖井底那条走廊地上有坑、墙边有催发体，疾冲的脚会踩进坑里，照旧用原版跑的动画冲进来。纯函数。
// 竖井底那一剪是省掉的路程：场子到竖井 150 米，照疾跑要五六秒，跑的过程上一镜交代过了。井边两只感测体被爆炸点亮，离尖啸体 (−708, −50, 228) 都超过 8 格，不叫；
//   炸点 8 格内还有一只 (−707, −50, 233)，原版也会亮、再传给 5 格外那只尖啸体叫一声，这里没画（剧本没有这一声）。它冲进走廊时把那只尖啸体和旁边的感测体踩碎。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { sprintPose, sprintSteps } from '@库/角色/疾跑.ts';
import { onGround } from '@库/角色/着地.ts';
import { READY, sumLayers, wardenChain, yawToward, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenBounds, type WardenPlacement } from '@库/生物/监守者骨架.ts';
import { wardenRoar, wardenSniff, wardenTurn } from '@库/生物/监守者招式.ts';
import { flyHoming, pathBlast } from '@库/特效/追踪弹道.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, lineMove, moveTrack, nearAngle, norm3, poseTrack, sub3, win } from '../动作/关键帧.ts';
import { placePose, poses, sheathed } from '../动作/姿势库.ts';
import { dollyShot, smoothShot, trackShot, whipShot } from '../动作/镜头.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { cellMid } from '../地点.ts';
import { storyAt } from '../时钟.ts';
import { handoffB4 } from './交接.ts';
import * as b13 from './13-传送脱身.ts';
import { chargeBreaks } from '../动作/开路.ts';
import { breachBreaks, DECK_FEET, EAST_DECK_WEST_EDGE, JUNCTION_APEX, JUNCTION_EAST, JUNCTION_WEST, leapTakeoffs, parkour, SENSOR_HOP, strideCycles, WALK_Z, WEST_DECK_EAST_EDGE, type ParkourTrack } from './合-走位.ts';
import { wardenStateOf } from './监守者帧.ts';
import { actionTime, screenTime } from './类型.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Beat, BlockPos, BreakDef, EnvDef, HitEvent, HitStop, HuangPanState, LiuState, LiYingState, PulseDef, ScreenFx, WardenState } from './类型.ts';

const key = '7-撤';
const f = (n: number) => n / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];

// ---------- 接 7-传送脱身 ----------
const FLOOR_Z = G4(0, -51, 0)[2];
const ground = (p: V3): V3 => [p[0], p[1], FLOOR_Z];
const w13 = b13.wardenAt(b13.endA);
const W = ground(w13.p);
const hp13 = b13.huangPanAt(b13.endA).pose;
const liu13 = b13.liuAt(b13.endA).pose;
// 7-传送脱身 末尾两人的姿势贴过地（onGround 把 loc 往下挪了），跑起来从走道面上起
const DECK_Z = G4(0, DECK_FEET, 0)[2];
const hpTop: V3 = [hp13.loc[0]!, hp13.loc[1]!, DECK_Z];
const liuTop: V3 = [liu13.loc[0]!, liu13.loc[1]!, DECK_Z];
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;

// ---------- 时刻（动作秒） ----------
// 剧本的先后：嗅 → 刘心忠「走！」拽上黄叛 → 两人沿墙顶疾跑 → 它吼一声沿墙下追。
// 三轮（听音）：原来吼 1.25 起、两人 1.6 起跳，「走！」（1.05～1.39）被吼和起跳的声盖住：起跳挪到 1.87（说完 0.48 秒），吼挪到 1.95（吼的声从 1.9 起）
const turnA = 0.1;
const sniffA = 0.35;
const grabA = 0.95;
const goA = 1.05; // 「走！」
const liuRunA = 1.5;
const hpRunA = 1.55;
/** 两人起跑那 0.3 秒加到全速 */
const RUN_ACCEL = 0.3;
const roarA = 1.95;
/** 吼到最响（原版吼叫第 1.3～1.5 秒肋骨张开、吼出来）才拔腿 */
const wGoA = roarA + 1.6;
/** 刘心忠往西凑到黄叛身边那几步 */
const LIU_STEP = [0.42, 0.88] as const;
/** 吼挪晚了 0.7 秒，后面整段跟着往后挪 */
const LATE = wGoA - 2.85;
/** 剪到竖井底 */
const cutA = 4.0 + LATE;
const castA = cutA + 0.14;
const blastA = cutA + 0.42;
/** 它冲进井底刹住、仰头吼 */
const wInA = cutA + 1.0;
const wRoarA = cutA + 1.2;
/** 段尾停在井底那一吼仰着脸冲镜头、触须肋骨张开的那一刻（原版吼叫第 1.38 秒，往前弓之前；静帧看过 1.3～1.5 秒，1.4 秒起头往下转、露出头顶）：
 *  三看丁，原来再吼 0.35 秒，它往前弓、从画下沿出去，全章最后一帧只剩半个头顶。段长 7.7 → 7.35（吼声在段尾被切，配声归 声音.ts） */
const ROAR_END = 1.38;
const SEC = Math.round((wRoarA + ROAR_END + 4 / 60) * 60) / 60;
/** 「井」切「俯吼」：它冲进来、刹住前 0.05 秒 */
const SHOT_LOOKDOWN = wInA - 0.05;
// 镜头：嗅 → 走（墙头拽、喊、转身起跑）→ 跑（跟着两人沿墙顶飞跑、跃过砖垛）→ 吼（它在沟头仰身吼）→ 追（拔腿前 0.1 秒切进来）
/** 「拽」切「走」：「走！」喊出来、他往东一带以后 */
const SHOT_YANK = goA + 0.25;
const SHOT_RUN = 2.0;
const SHOT_ROAR = roarA + 0.95;
const CHASE_A = wGoA - 0.1;
const stops: HitStop[] = [{ t: blastA, hold: f(4) }];
if (Math.abs(SEC - stops.reduce((s, x) => s + x.hold, 0) - (wRoarA + ROAR_END)) > 1 / 120) throw new Error('7-撤：段尾没落在 wRoarA + ROAR_END（改了顿帧就改 SEC 的算法）');
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
export const times = { sniffA, grabA, goA, roarA, cutA, blastA, endA };

// ---------- 一把拽上黄叛：刘心忠往西三步凑到他身后（东北半格），左手揪住他左肩往东一带（看片丁：原来两人隔 3 米，手没碰到）。
//   站在他东北、不站正东：「走」那一镜从东南边拍，站正东会把他整个挡住 ----------
// 再往北，刘心忠的右腿就踢进走道北沿 z 213 那排砖垛（anim verify collide 报穿模）
const liuGrab: V3 = add3(hpTop, [0.4, 0.25, 0]);
/** 抓的时候面朝西偏南（场景 yaw 90 = 朝西、180 = 朝南）：左手正好揪在他左肩后头（他往前探着身子，肩在脚前 0.4 格；拿 着地.ts 的 pointAt 逐个角度对过，差 3 毫米） */
const GRAB_YAW = 110;
const liuStep = moveTrack([holdAt(liuTop, 0, LIU_STEP[0]), lineMove(liuTop, liuGrab, LIU_STEP[0], LIU_STEP[1], 'inOut'), holdAt(liuGrab, LIU_STEP[1], liuRunA)]);

// ---------- 墙顶往东跑：跃过交汇处的砖垛 → 西段走道 → 黄叛跳过缺口、刘心忠炸自己过去 ----------
const liuRocketA = { edge: G4(WEST_DECK_EAST_EDGE - 0.35, DECK_FEET, WALK_Z - 0.1) };
const liuRun = parkour(liuGrab, liuRunA, [
  { kind: 'run', to: G4(JUNCTION_WEST - 0.1, DECK_FEET, WALK_Z - 0.1), v: 27, accel: RUN_ACCEL },
  { kind: 'leap', to: G4(JUNCTION_EAST + 0.2, DECK_FEET, WALK_Z - 0.1), v: 27, apex: JUNCTION_APEX + 0.1 },
  { kind: 'run', to: G4(SENSOR_HOP.west, DECK_FEET, WALK_Z - 0.1), v: 28 },
  { kind: 'leap', to: G4(SENSOR_HOP.east, DECK_FEET, WALK_Z - 0.1), v: 28, apex: SENSOR_HOP.apex },
  { kind: 'run', to: liuRocketA.edge, v: 28 },
  // 炮在脚下炸开，崩起来飞过 18 米的缺口
  { kind: 'leap', to: G4(EAST_DECK_WEST_EDGE + 2.6, DECK_FEET, WALK_Z - 0.1), v: 30, apex: 4.2 },
  { kind: 'run', to: G4(-826, DECK_FEET, WALK_Z - 0.1), v: 28 },
]);
const hpRun = parkour(hpTop, hpRunA, [
  { kind: 'run', to: G4(JUNCTION_WEST - 0.1, DECK_FEET, WALK_Z), v: 30, accel: RUN_ACCEL },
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
/** 24 米/秒：它在 7-传送脱身 走到沟头上，比第二版离拱墙远 5 米多，22 米/秒撞上拱墙就晚了 0.14 秒、「破墙」那一镜它出墙以后只剩 0.2 秒 */
const W_V = 24;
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
/** 「追」切「破墙」：它在拱墙里走到一半（撞上、钻出东面的正中间） */
const BREAK_OUT_SHOT = (archTouchA + archOutA) / 2;
const archEastA = whenEastOf(sprint, archEast[0]);
// 吼转疾冲那一下淡 0.2 秒（三看丁：原来照默认 0.1 秒，两臂 3 帧里从举过头顶甩到身侧、身子拧半圈，6619 那帧胳膊横戳出去）
const fieldMove = wardenChain([wardenChain([turn, sniff, roar]), sprint], 0.2);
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
// 沟头那一吼（原版 × 1.4：第 1.24 秒身子后仰 35°、头再往后仰 45.5°，脸冲天）：后仰那一下头往回扳 45°，脸冲北边墙头上的两个人（斜上 35°），
//   「仰吼」那一镜低机位看得见脸（不扳时头整个藏在胸口后头）；1.6 秒往前吼时原版头已经平了，扳的这一截收掉
const fieldRoarHeadFix = (τ: number) => 45 * smoothstep01((τ - 0.9) / 0.25) * (1 - smoothstep01((τ - 1.35) / 0.2));
// 竖井底仰头冲着井口吼（井在头顶上，「俯吼」的镜头在它南边上空、俯 71°）：刹住就抬头 40°；原版吼叫第 0.8 秒起身子、头一起往后仰，抬的这 40° 跟着收掉
//   （不收，第 1.24 秒头往后仰过了头顶、脸冲北边去了）。肋骨、触须从第 0.95 秒起就张开（原版第 1.3 秒才张）：段尾停在 1.45 秒，张开要在画里
const shaftRoarOpen = (a: number) => smoothstep01(win(a, wRoarA + 0.95, wRoarA + 1.25));
export const wardenAt = (a: number): WardenState => {
  const fr0: WardenMoveFrame = a < cutA ? fieldMove.at(a) : shaftMove.at(a);
  const look = a >= cutA ? -40 * smoothstep01(win(a, wInA + 0.1, wRoarA + 0.3)) * (1 - smoothstep01(win(a, wRoarA + 0.8, wRoarA + 1.2))) : fieldRoarHeadFix(a - roarA);
  const open = a >= wRoarA ? shaftRoarOpen(a) : 0;
  // wardenRoar 自己从第 1.3 秒起张（0.2 秒张满），这里只补它还没张到的那一截
  const extra = Math.max(0, open - smoothstep01((a - wRoarA - 1.3) / 0.2));
  const fr: WardenMoveFrame = open > 0 ? { ...fr0, props: { ...fr0.props, tendril: Math.max(fr0.props.tendril ?? 0, open), layer: sumLayers(fr0.props.layer, { right_ribcage: { rot: [0, 30 * extra, 0] }, left_ribcage: { rot: [0, -30 * extra, 0] }, right_tendril: { rot: [0, 10 * extra, 34 * extra] }, left_tendril: { rot: [0, -10 * extra, -34 * extra] } }) } } : fr0;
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
/** 「破墙」那一镜起两人不在画里（镜头在拱墙东边场子里往西看，两人在身后东边走道上）：不画。段长加了 0.7 秒，再往东跑腿会插进走道上的垛（x −840、−837） */
const offStage = (a: number) => a >= BREAK_OUT_SHOT && a < cutA;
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
    // 它的头转过来：一僵；左肩被一把揪住往东一带（身子一挺、往东拧）
    const freeze = smoothstep01(win(a, 0.2, 0.5));
    const yank = bump(a, grabA, grabA + 0.3);
    return { pose: onGround({ ...hp13, headPitch: lerp(hp13.headPitch ?? 0, -24, freeze), pitch: lerp(hp13.pitch ?? 0, -8, freeze) + 10 * yank, legR: lerp(hp13.legR ?? 0, 16, freeze), kneeR: lerp(hp13.kneeR ?? 0, 18, freeze), legL: lerp(hp13.legL ?? 0, 0, freeze), kneeL: lerp(hp13.kneeL ?? 0, 10, freeze), armL: (hp13.armL ?? 0) + 22 * yank, twist: (hp13.twist ?? 0) - 14 * yank }, DECK_Z), bowPull: 0 };
  }
  // 起跑那 0.12 秒从脸朝沟转到朝东（从南边转过去），不一下子跳过去
  const run = runner(hpRun, a, 30, 1.875);
  const turnK = smoothstep01(win(a, hpRunA, hpRunA + 0.12));
  const runYaw = hpRun.yaw(a);
  const yaw = turnK < 1 ? lerp(hp13.yaw ?? 0, (hp13.yaw ?? 0) + ((((runYaw - (hp13.yaw ?? 0)) % 360) + 360) % 360), turnK) : runYaw;
  // 「走」那一镜他们从镜头前几米擦过去，残影糊成一团灰雾（看片丁）：那一镜不出残影
  return { pose: { ...run, yaw }, bowPull: 0, afterimage: a >= CHASE_A && hpRun.speed(a) > 12, hidden: offStage(a) };
};
const liuTalk = poseTrack([
  { t: 0, pose: { ...liu13 } },
  { t: LIU_STEP[0], pose: { ...poses.tense, pitch: -6, headPitch: -18 }, ease: 'out' },
  // 凑过去，伸手
  { t: LIU_STEP[1], pose: { ...poses.tense, pitch: -8, headPitch: -8, armL: 40, armLRoll: 10, elbowL: 50, twist: 10 }, ease: 'inOut' },
  // 一把揪住他左肩（手的位置 pointAt 对过，见 GRAB_YAW）
  { t: grabA, pose: { ...poses.tense, pitch: -8, headPitch: -6, armL: 40, armLRoll: 30, elbowL: 100, twist: 15 }, ease: 'snap' },
  // 「走！」往东一带：胳膊往回拽、身子拧过去
  { t: goA + 0.1, pose: { ...poses.tense, pitch: -12, headPitch: 4, armL: 30, armLRoll: 10, elbowL: 80, twist: -16 }, ease: 'out' },
]);
/** 抓之前：脸从沟那边转过来朝西；「走！」以后从南边转 180° 朝东起跑 */
const liuYawPre = (a: number) => {
  const y0 = liu13.yaw ?? 0;
  const yg = nearAngle(y0, GRAB_YAW);
  if (a < goA) return lerp(y0, yg, smoothstep01(win(a, LIU_STEP[0] - 0.05, LIU_STEP[0] + 0.25)));
  const yr = liuRun.yaw(liuRunA + 0.05);
  return lerp(yg, yg + ((((yr - yg) % 360) + 360) % 360), smoothstep01(win(a, goA, liuRunA + 0.1)));
};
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
    const p = liuTalk(a);
    // 那三步：两腿照走路的样子摆两下
    const u = win(a, LIU_STEP[0], LIU_STEP[1]);
    const stride = u > 0 && u < 1 ? Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u) : 0;
    return { pose: onGround({ ...placePose(p, liuStep.at(a), liuYawPre(a)), legR: (p.legR ?? 0) + 30 * stride, legL: (p.legL ?? 0) - 30 * stride, kneeR: (p.kneeR ?? 0) + 18 * Math.abs(stride), kneeL: (p.kneeL ?? 0) + 18 * Math.abs(stride) }, DECK_Z, 1.95) };
  }
  // 炸自己那一下：杖头朝下一砸
  if (a > rocketA - 0.14 && a < rocketA) {
    const pose = placePose(poses.castDown, liuRun.at(a), liuRun.yaw(a));
    return { pose: { ...pose, pitch: -36, legR: 40, kneeR: 30, legL: 30, kneeL: 24 } };
  }
  const run = runner(liuRun, a, 28, 1.95);
  return { pose: a < liuRunA + 0.1 ? { ...run, yaw: liuYawPre(a) } : run, afterimage: a >= CHASE_A && liuRun.speed(a) > 12, hurt: a > rocketA && a < rocketA + 0.2, hidden: offStage(a) };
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
  // 1.4：爆炸自带的坑和烟按强度放，1.8 时那团烟把「吼」整镜糊满一秒多（1.4 以下爆炸已经是最小的那一档，再压也不变小）
  { t: shaftBlast.sec, at: shaftBlast.at, kind: 'explosion', strength: 1.4 },
];
const breaks: BreakDef[] = [
  // 往南多碎一条（中线南边两格）：和 7-交手 那个破口连成一片，追拍的镜头隔着它看得见钻墙的它；往北再多碎一条（它斜着拐进来、北边那只胳膊离中线将近两格）。
  // 整块碎块少放一些，不然它钻墙那 0.4 秒整个被碎块盖住
  ...breachBreaks({ from: wTrack.at(archTouchA), to: archEast, t0: archTouchA, t1: archEastA }, G4(-907.3, -51, ARCH_Z), { seed: 1401, push: [1, 0, 0.15], maxDebris: 35 }, [-2.0, 1.0]),
  // 竖井底那条走廊：它踩碎 z 228 那一对感测体、尖啸体冲进来（原版这两格半格高；强者不绕）
  // 胶囊中线往东挪 0.4（x −708）：那一对离它的中线一西一东各半格，都一定碎
  chargeBreaks({ from: add3(shaftIn0, [0.4, 0, 0]), to: add3(shaftBrake, [0.4, 0, 0]), t0: wInA - 0.42, t1: wInA - 0.02, radius: 1.1, height: 3.0 }, { seed: 1403, push: [0, -1, 0.2], maxDebris: 12 }),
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
// 沟还冒着烟（剧本）：7-传送脱身 那条沟里留到这一段的几缕细烟（故事秒的烟尘团，只在本段画就得本段自己挂上）
// 「仰吼」那一镜它脸前补一盏冷光（复看丁：暗场里它的脸看不清、读不出在吼）：它胸口那种幽匿青，跟着吼的那几秒亮起来
const roarLight = (t: number): FxLight[] => {
  const s0 = storyAt(key, screenTime(SHOT_ROAR, stops)), s1 = storyAt(key, screenTime(CHASE_A + 0.2, stops));
  if (t < s0 - 0.1 || t > s1) return [];
  const k = smoothstep01((t - (s0 - 0.1)) / 0.2) * (1 - smoothstep01((t - (s1 - 0.25)) / 0.25));
  return [{ at: add3(up(W, 2.4), [0.4, 1.3, -0.3]), color: '#7fe9ff', intensity: 3.2 * k, distance: 4, decay: 1.6 }];
};
/** 「俯吼」它脸上方补一盏冷光，跟着它走（三看丁：暗青的脸贴在暗青幽匿地上，平均亮度 28，望远才看得出脸纹）：
 *  挂在它头顶上方 1.5 格、往镜头那边（南）偏 0.6 格，照它仰起来冲镜头的脸；离地 4 格多，地上照到的比脸暗得多 */
const shaftFaceLight = (t: number): FxLight[] => {
  const s0 = storyAt(key, screenTime(wInA - 0.1, stops));
  if (t < s0) return [];
  const a = actionTime(t - storyAt(key, 0), stops);
  const k = smoothstep01((t - s0) / 0.3);
  return [{ at: add3(up(wTrack.at(a), 4.1), [0, -0.6, 0]), color: '#7fe9ff', intensity: 5 * k, distance: 6, decay: 1.6 }];
};
const fx = (t: number): ScreenFx => ({ puffs: b13.trenchSmoke.filter((p) => t >= p.sec - 1e-6 && t < p.sec + p.life), lights: [...roarLight(t), ...shaftFaceLight(t)] });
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
  fx,
  hits,
  // 起跳和落地（hits 里 land 0.6）同一档；刘心忠第三跳是炸自己过去，爆炸声扛着，不另配
  takeoffs: [...leapTakeoffs(hpRun, 0.6), ...leapTakeoffs(liuRun, 0.6, liuRun.leaps.slice(0, 2))],
  breaks,
  env,
  shots: [
    // 嗅：它西南边贴地往上看：它直起身子，头慢慢转向墙头，朝两个人那边嗅；墙头两个人在画面上方僵着
    //   （它在 7-传送脱身 走到沟头上，往南 2.4 格就是巷子南边那排房子的北墙，镜头贴着墙根）
    { name: '嗅', t0: 0, t1: grabA - 0.06, cam: dollyShot(0, grabA, { pos: add3(W, [-1.4, -2.4, 0.5]), tgt: lerpV(wHead, eyes, 0.42) as V3, lens: 18 }, { pos: add3(W, [-1.3, -2.3, 0.5]), tgt: lerpV(wHead, eyes, 0.5) as V3, lens: 19 }) },
    // 拽：两人西南 3.6 格、比走道面高 0.8 格（巷子上空）往东北看：两人的脸都冲着镜头（黄叛朝南偏西看沟，刘心忠朝西偏南），
    //   刘心忠一把揪住黄叛的左肩「走！」，往东一带（三看丁：「走」那一镜两人只占一成画高，拽读不出）
    { name: '拽', t0: grabA - 0.06, t1: SHOT_YANK, cam: dollyShot(grabA - 0.06, SHOT_YANK, { pos: G4(-926.75, -44.2, 217.05), tgt: G4(-924.2, -43.8, 214.5), lens: 24 }, { pos: G4(-926.55, -44.2, 216.85), tgt: G4(-924.1, -43.8, 214.5), lens: 25 }) },
    // 走：拱墙墙头上空、两人东南边高过走道 1 格往西看：画右上墙头两人转身往东（画右）冲；画左下它在沟头上直起身子嗅。
    //   镜头跟着两人往右摇一点
    { name: '走', t0: SHOT_YANK, t1: SHOT_RUN, cam: smoothShot(SHOT_YANK, SHOT_RUN, (a) => {
      const follow = 0.5 * smootherstep01(win(a, liuRunA, liuRunA + 0.3));
      const people = lerpV(up(lerpV(hpTop, liuGrab, 0.5) as V3, 1.1), up(runMid(a), 1.1), follow) as V3;
      return { pos: G4(-915.5, -44.0, 218.8), tgt: lerpV(people, up(W, 0.6), 0.32) as V3, lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.12 }) },
    // 跑：跟着两人飞（三轮问题单：机位跟着人走）：走道南边半空、比走道高一人、落后一格往东跟，两人沿墙顶疾跑、跃过感测体（残影这一镜不出：贴着镜头糊成灰雾）
    { name: '跑', t0: SHOT_RUN, t1: SHOT_ROAR, cam: trackShot((a) => runMid(a), [-1.2, -4.2, 0.9], [4.5, 0.6, 1.0], 20, 0.05) },
    // 仰吼：它东北边（它脸冲北边墙头，镜头在它右前方）低机位往上看：它在沟头仰起身、肋骨张开冲墙头吼，胸口和脸给它自己的冷光照着。
    //   三看丁：原来在它正北 3.1 格、离地 0.45，一条胳膊横在镜头前占四成画面、头和脸都挡住了。拉到 5.5 格、抬到离地 1.3：
    //   正前方低机位看后仰的它，头整个藏在胸口后头（静帧试过），挪到右前方 50°，头、张开的胸口和两臂同框（头往回扳见 fieldRoarHeadFix）
    { name: '仰吼', t0: SHOT_ROAR, t1: CHASE_A, cam: dollyShot(SHOT_ROAR, CHASE_A, { pos: add3(W, [4.21, 3.54, 1.3]), tgt: up(W, 2.3), lens: 24 }, { pos: add3(W, [4.3, 3.6, 1.25]), tgt: up(W, 2.45), lens: 25 }) },
    // 追：它西南边侧跟（离地 2.6 格，镜头一直在巷子里：再往南是那排房子，墙挡在镜头跟前）：它吼完往前冲，压肩撞上拱墙西面
    //   （复看丁：横距 2.6 时它甩起来的胳膊单帧贴到镜头上，挪到 3.2）。
    //   两个人这时在它前头 50～60 米的北墙走道上，在画右上角里，可监守者在场一直有黑暗效果（黑暗.ts），雾收到 48 格以内，他们整个在黑雾里看不见；
    //   两人逃的那一路「跑」那一镜交代过了
    { name: '追', t0: CHASE_A, t1: BREAK_OUT_SHOT, cam: trackShot((a) => wTrack.at(a), [-2.0, -3.2, 2.6], [4.5, 2.0, 1.8], 18, 0.06) },
    // 破墙：拱墙东面外的场子里、出口东南边 5 米：拱墙东面朝镜头炸开，它从碎块里钻出来、从镜头左边冲过去（全镜跨度温和球面带摇，消除贴脸狂甩尖峰；取 cutA 前一瞬 fieldMove 位置）
    { name: '破墙', t0: BREAK_OUT_SHOT, t1: cutA, cam: whipShot(BREAK_OUT_SHOT, cutA, G4(-902.5, -49.0, 220.6), G4(-908.2, -49.3, ARCH_Z), lerpV(G4(-908.2, -49.3, ARCH_Z), up(wTrack.at(cutA - 1e-3), 1.7), 0.65) as V3, 18) },
    // 井：城心东院竖井底，南边往北看：两人从北边一跃落地，刘心忠杖头朝下一砸，炸开，两人被崩上竖井，球面向上甩镜跟着（消除近距线性插看点 7,685°/s² 角加速尖峰）；井边感测体亮了
    { name: '井', t0: cutA, t1: SHOT_LOOKDOWN, cam: whipShot(blastA + 0.04, blastA + 0.56, G4(-710.2, -48.6, 245.0), G4(-709.2, -49.0, 239.6), G4(-709.4, -22, 240.2), 18) },
    // 俯吼：从两人往上飞的半空往下反打（复看丁：收尾看不到脸和井口）：它从画面上方（北边）冲进来，刹在镜头底下，仰起脸冲镜头吼，两臂张开、肋骨张开。
    //   机位在它刹住的地方往南 2.7 格、离地 10.5 格（高过它头顶 7.6 格，俯 71°；炸点在镜头身后底下，烟和飘着的发光点都在画外），慢慢往下压。
    //   冲进来刹住那 0.4 秒看见的是它头顶和两肩；仰头、举手、后仰那 1.2 秒脸冲着镜头，脸上方挂一盏冷光（shaftFaceLight）。
    //   段尾停在后仰到头、肋骨张开、还没往前弓的那一刻（ROAR_END）：再往后它整个往前弓、从画下沿出去，脸转到下面去了（俯 47° 也一样）。
    //   原来这里是井底东南墙根往上看的「吼」：离炸点 3.3 格，炸完飘着的发光点离镜头一两格，画左四成暖色大光球（复看丁），往北转 12° 也躲不开，删掉
    { name: '俯吼', t0: SHOT_LOOKDOWN, t1: 99, cam: dollyShot(SHOT_LOOKDOWN, SEC, { pos: G4(-708.2, -39.5, 237.0), tgt: G4(-708.4, -47.4, 234.3), lens: 35 }, { pos: G4(-708.25, -40.6, 236.7), tgt: G4(-708.4, -47.2, 234.3), lens: 37 }) },
  ],
};
