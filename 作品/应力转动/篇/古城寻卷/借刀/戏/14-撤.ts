// 7-撤（合 3，第三版）：沟还冒着烟，监守者直起身，头慢慢转向墙头朝两个人嗅（原版嗅：认人靠气味）。刘心忠一把拽上黄叛「走！」，两人沿北墙走道往东飞跑：
//   跃过交汇处的砖垛、黄叛跳过塌掉的那一截，刘心忠往脚下砸一发炮把自己崩过去（6-迫击炮 那招）。它吼一声在墙下追，一头撞穿挡路的拱墙，沿场子北沿往东冲。
//   剪到城心东院竖井底（两人来时砸下来的地方）：两人一落地，刘心忠杖头朝下往两人脚下一砸，借爆炸把两人一起崩上竖井；它追到井底，冲着井口吼（接 7-回城报告）。纯函数。
// 竖井底那一剪是省掉的路程：场子到竖井 150 米，照疾跑要五六秒，跑的过程上一镜交代过了。井边两只感测体被爆炸点亮，离尖啸体 (−708, −50, 228) 都超过 8 格，不叫；
//   炸点 8 格内还有一只 (−707, −50, 233)，原版也会亮、再传给 5 格外那只尖啸体叫一声，这里没画（剧本没有这一声）。它冲进走廊时把那只尖啸体和旁边的感测体踩碎。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { runPoseAt } from '@库/角色/跑步.ts';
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
import { breachBreaks, DECK_FEET, WARDEN_HEAD_REACH, EAST_DECK_WEST_EDGE, JUNCTION_APEX, JUNCTION_EAST, JUNCTION_WEST, parkour, SENSOR_HOP, straightLegs, strideCycles, WALK_Z, WEST_DECK_EAST_EDGE, type ParkourTrack } from './合-走位.ts';
import type { Beat, BlockPos, BreakDef, HitEvent, HitStop, HuangPanState, LiuState, LiYingState, PulseDef, WardenState } from './类型.ts';

const key = '7-撤';
const SEC = 7;
const f = (n: number) => n / 60;
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];

// ---------- 接 7-假死 ----------
const w13 = b13.wardenAt(b13.endA);
const W = w13.p;
const wYaw13 = w13.yaw - 180;
const hp13 = b13.huangPanAt(b13.endA).pose;
const liu13 = b13.liuAt(b13.endA).pose;
const hpTop = hp13.loc as V3;
const liuTop = liu13.loc as V3;
const topMid = lerpV(hpTop, liuTop, 0.5) as V3;

// ---------- 时刻（动作秒） ----------
// 它一嗅过来两人就跑：从段头到拔腿 1.2 秒（不站着干等），「走！」是拽着黄叛转身时喊的
const sniffA = 0.1;
const grabA = 0.95;
const goA = 1.05; // 「走！」
const liuRunA = 1.2;
const hpRunA = 1.26;
const roarA = 1.4;
const wGoA = 1.85;
/** 剪到竖井底 */
const cutA = 4.0;
const castA = 4.14;
const blastA = 4.42;
const wInA = 5.15;
const wRoarA = 5.42;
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
  return straightLegs({ ...placePose(k < 0.35 ? poses.flail : poses.tuck, p, spin + 120 * k), ground: 0 });
};

// ---------- 监守者：嗅 → 吼 → 往东北冲、撞穿拱墙、沿场子北沿往东；剪过去以后从竖井底北边冲进来、冲井口吼 ----------
const ARCH_Z = 216.8;
const turnTo = G4(-918.8, -51, ARCH_Z);
const archWest = G4(-915.5, -51, ARCH_Z);
const archEast = G4(-907.4, -51, ARCH_Z);
const fieldRun = G4(-872.0, -51, ARCH_Z - 0.3);
// 竖井底北边那条走廊（x −711～−706）：x −710、−709 那两列 z 230～235 被 6-举锤砸穿 砸出好几个坑，贴东边一点（x −708.4）跑，两只脚总有一只踩在实地上；
//   右臂离西墙、左臂离 (−707, −50, 229) 那只催发体都还有半格多
const shaftIn0 = G4(-708.4, -50, 222.0);
const shaftBrake = G4(-708.4, -50, 231.5);
const shaftStop = G4(-708.4, -50, 234.3);
const W_V = 22;
const turnA = wGoA + 0.2 + dist3(W, turnTo) / (W_V * 0.6);
const archInA = turnA + dist3(turnTo, archWest) / W_V;
const archOutA = archInA + dist3(archWest, archEast) / 18;
/** 头先碰上拱墙西面（x −916）那一刻的脚底。胶囊收到东面外 0.7（它吼着跑、两臂张开，东头那排柱脚离中线将近两格也得碎） */
const archTouch = G4(-916 - WARDEN_HEAD_REACH, -51, ARCH_Z);
const archTouchA = archInA - dist3(archTouch, archWest) / W_V;
const wTrack = moveTrack([
  holdAt(W, 0, wGoA),
  lineMove(W, turnTo, wGoA, turnA, 'in'),
  lineMove(turnTo, archWest, turnA, archInA, 'linear'),
  lineMove(archWest, archEast, archInA, archOutA, 'linear'),
  lineMove(archEast, fieldRun, archOutA, cutA + 0.25, 'linear'),
  lineMove(shaftIn0, shaftBrake, wInA - 0.42, wInA - 0.02, 'linear'),
  lineMove(shaftBrake, shaftStop, wInA - 0.02, wInA + 0.3, 'out'),
]);
const faceTop = nearAngle(wYaw13, yawFromTo(W, topMid));
const faceArch = nearAngle(faceTop, yawFromTo(W, turnTo));
const faceEast = nearAngle(faceArch, yawFromTo(archWest, archEast));
const faceSouth = yawFromTo(shaftIn0, shaftStop);
export const wardenAt = (a: number): WardenState => {
  const anims: WardenState['anims'] = {};
  const p = wTrack.at(a);
  if (a >= cutA) {
    // 竖井底：冲进来刹住，仰头冲着井口吼
    if (a >= wRoarA) anims.吼叫 = a - wRoarA;
    const running = a < wInA + 0.3;
    return {
      p,
      yaw: faceSouth + 180,
      sec: storyAt(key, a),
      anims,
      walkCycle: running ? { legPhase: dist3(shaftIn0, p), amplitude: 1 } : undefined,
      lean: 12 * (1 - smoothstep01(win(a, wInA, wInA + 0.35))),
      headPitch: -40 * smoothstep01(win(a, wInA + 0.1, wRoarA + 0.3)),
      heartbeatTicks: 10,
      hidden: a < wInA - 0.42,
    };
  }
  // 接：监守者动作：嗅着找人、吼着追、撞穿墙（现在借原版嗅、吼叫动作，吼着跑）
  if (a >= sniffA && a < roarA) anims.嗅 = a - sniffA;
  if (a >= roarA) anims.吼叫 = a - roarA;
  const yaw = a < roarA ? lerp(wYaw13, faceTop, smoothstep01(win(a, 0, 1.0))) : a < archInA ? lerp(faceTop, faceArch, smoothstep01(win(a, roarA, wGoA + 0.1))) : lerp(faceArch, faceEast, smoothstep01(win(a, archInA - 0.15, archInA + 0.1)));
  // 头往墙头上仰（原版 headPitch 正 = 低头，看目标最多仰 40°），跑起来收回来
  const lookUp = smoothstep01(win(a, 0, 0.8)) * (1 - smoothstep01(win(a, wGoA - 0.2, wGoA + 0.2)));
  const moving = a > wGoA;
  return {
    p,
    yaw: yaw + 180,
    sec: storyAt(key, a),
    anims,
    walkCycle: moving ? { legPhase: dist3(W, p) + (a > archInA ? 2 : 0), amplitude: 1 } : undefined,
    lean: 14 * smoothstep01(win(a, wGoA, wGoA + 0.3)) + 10 * bump(a, archInA - 0.1, archOutA + 0.1),
    headPitch: lerp(w13.headPitch ?? 0, -36, lookUp),
    headYaw: lerp(w13.headYaw ?? 0, 0, smoothstep01(win(a, 0, 0.8))),
    tendril: Math.max(bump(a, 0.2, 1.0), 0.8 * bump(a, 0.9, 1.6)),
    heartbeatTicks: 10,
  };
};

// ---------- 两个追兵 ----------
const runner = (track: ParkourTrack, a: number, vRef: number) => {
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
    return straightLegs({ ...placePose(j, p, yaw), ground: air < 0.04 || air > 0.96 ? 1 : 0 });
  }
  return straightLegs(runPoseAt(p, yaw, strideCycles(track, a, vRef), Math.max(3, track.speed(a))));
};
export const huangPanAt = (a: number): HuangPanState => {
  if (a >= cutA) {
    if (a < blastA) {
      const pose = straightLegs(a < hpDrop.t1 ? { ...placePose(poses.airSpread, hpDrop.at(a), 180), ground: 0 } : placePose({ ...poses.tense, pitch: -14, legR: 26, legL: 2 }, hpShaft, 175));
      return { pose, bowPull: 0 };
    }
    const pose = launched(hpShaft, a, 0.02, 175);
    return { pose, bowPull: 0, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25 };
  }
  if (a < hpRunA) {
    // 它的头转过来：一僵；被一把拽住
    const freeze = smoothstep01(win(a, 0.2, 0.5));
    const yank = bump(a, grabA, grabA + 0.3);
    return { pose: straightLegs({ ...hp13, headPitch: lerp(hp13.headPitch ?? 0, -24, freeze), pitch: lerp(hp13.pitch ?? 0, -8, freeze) + 10 * yank, legR: lerp(hp13.legR ?? 0, 16, freeze), legL: lerp(hp13.legL ?? 0, 0, freeze), armR: (hp13.armR ?? 0) + 30 * yank }), bowPull: 0 };
  }
  return { pose: runner(hpRun, a, 30), bowPull: 0, afterimage: hpRun.speed(a) > 12 };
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
      if (a < liuDrop.t1) return { pose: straightLegs({ ...placePose(poses.airSpread, liuDrop.at(a), 185), ground: 0 }) };
      // 杖头朝下对着两人脚下
      const k = smoothstep01(win(a, castA, blastA - 0.1));
      return { pose: straightLegs({ ...placePose(k > 0 ? poses.castDown : poses.tense, liuShaft, 190), pitch: lerp(-14, -40, k), legR: lerp(22, 44, k), legL: lerp(6, 34, k) }) };
    }
    const pose = launched(liuShaft, a, 0, 190);
    return { pose, hidden: pose.loc[2] > shaftTopZ, hurt: a < blastA + 0.25 };
  }
  if (a < liuRunA) {
    const toHp = nearAngle(0, yawFromTo(liuTop, hpTop) - (liu13.yaw ?? 0));
    const p = liuTalk(a);
    return { pose: straightLegs({ ...placePose(p, liuTop, liu13.yaw), headYaw: toHp * 0.7 * smoothstep01(win(a, grabA - 0.3, grabA)) }) };
  }
  // 炸自己那一下：杖头朝下一砸
  if (a > rocketA - 0.14 && a < rocketA) {
    const pose = placePose(poses.castDown, liuRun.at(a), liuRun.yaw(a));
    return { pose: straightLegs({ ...pose, pitch: -36, legR: 40, legL: 30 }) };
  }
  return { pose: runner(liuRun, a, 28), afterimage: liuRun.speed(a) > 12, hurt: a > rocketA && a < rocketA + 0.2 };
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
  { t: shaftBlast.sec, at: shaftBlast.at, kind: 'explosion', strength: 1.8 },
];
const breaks: BreakDef[] = [
  // 往南多碎一条（中线南边两格）：和 7-交手 那个破口连成一片，追拍的镜头隔着它看得见钻墙的它
  ...breachBreaks({ from: archTouch, to: archEast, t0: archTouchA, t1: archOutA }, G4(-907.3, -51, ARCH_Z), { seed: 1401, push: [1, 0, 0.15], smoke: 1.2, maxDebris: 60 }, [-2.0]),
  // 竖井底那条走廊：它踩碎 z 228 那一对感测体、尖啸体冲进来（原版这两格半格高；强者不绕）
  // 胶囊中线往东挪 0.4（x −708）：那一对离它的中线一西一东各半格，都一定碎
  chargeBreaks({ from: add3(shaftIn0, [0.4, 0, 0]), to: add3(shaftBrake, [0.4, 0, 0]), t0: wInA - 0.42, t1: wInA - 0.02, radius: 1.1, height: 3.0 }, { seed: 1403, push: [0, -1, 0.2], smoke: 0.5, maxDebris: 12 }),
  { t: blastA, kind: 'sphere', center: blastAt, radius: 1.3, seed: 1402, smoke: 0.8 },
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
  shots: [
    // 嗅：它西南边贴地往上看：它直起身子，头慢慢转向墙头，朝两个人那边嗅；墙头两个人在画面上方僵着
    { name: '嗅', t0: 0, t1: grabA - 0.06, cam: dollyShot(0, grabA, { pos: add3(W, [-1.6, -3.3, 0.5]), tgt: lerpV(wHead, eyes, 0.42) as V3, lens: 18 }, { pos: add3(W, [-1.5, -3.1, 0.5]), tgt: lerpV(wHead, eyes, 0.5) as V3, lens: 19 }) },
    // 走：墙头两人东南边齐胸高：刘心忠一把拽上黄叛「走！」，两人转身往东（画右）冲，从镜头前三米擦过去，镜头跟着往右摇
    { name: '走', t0: grabA - 0.06, t1: 1.75, cam: (a) => {
      const k = smoothstep01(win(a, liuRunA, 1.75));
      return { pos: G4(-918.6, -44.0, 217.6), tgt: lerpV(up(topMid, 1.2), up(runMid(a), 1.1), 0.25 + 0.75 * k) as V3, lens: 20 };
    } },
    // 追：它西南边侧跟（离地 3 米，穿过 7-交手 撞出来的那个破口；再低，它钻拱墙那一下会被两个破口中间剩下的基座挡住）：它吼着冲，一头撞穿拱墙往东追；北墙走道上两个人在它前上方跑
    { name: '追', t0: 1.75, t1: cutA, cam: trackShot((a) => wTrack.at(a), [-2.4, -5.4, 3.0], [4.5, 2.0, 1.8], 18, 0.06) },
    // 井：城心东院竖井底，南边往北看：两人从北边一跃落地，刘心忠杖头朝下一砸，炸开，两人被崩上竖井，镜头往上甩跟着；井边感测体亮了
    { name: '井', t0: cutA, t1: wInA - 0.05, cam: (a) => {
      const whip = smoothstep01(win(a, blastA + 0.05, blastA + 0.5));
      return { pos: G4(-710.2, -48.6, 245.0), tgt: G4(lerp(-709.2, -709.4, whip), lerp(-49.0, -22, whip), lerp(239.6, 240.2, whip)), lens: 18 };
    } },
    // 吼：井底贴地仰拍：它从北边冲进来刹住，仰着头冲井口吼；井口上方两个黑点已经没了
    { name: '吼', t0: wInA - 0.05, t1: 99, cam: dollyShot(wInA, SEC, { pos: G4(-708.2, -49.5, 241.4), tgt: up(shaftStop, 2.4), lens: 18 }, { pos: G4(-708.3, -49.55, 241.6), tgt: up(shaftStop, 3.2), lens: 18 }) },
  ],
};
