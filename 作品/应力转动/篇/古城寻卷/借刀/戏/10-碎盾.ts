// 7-碎盾（转 3，第五轮 9.5 秒，分镜见 剧本.md 与交卷 09 / 07-0）：彻底删掉刘心忠三发追踪炮轰背、黄叛墙沿四支冷箭、李樱多垫两块羊毛与重复 woolGone！
// 全程严守第 9 条「谁都不主动打监守者」纯生死逃亡 + 第 7 条爆山级破坏与超高速观感：
// 监守者跳砸东侧空地（wardenSlam 爆山巨坑，黄叛 32 m/s 翻滚脱险）→ 听声 23.4 m/s 狂冲撞穿中东断墙（wallBreach 爆山贯穿）截杀西逃的刘心忠 →
// 刘心忠无退路被迫立盾被一拳轰碎（终结档停 16 帧 + 反色帧）以 38 m/s 撞断两根亭柱飞出废墟 → 李樱零新羊毛 38 m/s 高速轻功西撤 →
// 黄叛沿北墙逃上缺口墙沿攀爬蹬碎砖石惊动监守者起蓄音爆 → 刘心忠连轰两记超高速爆山火箭跳（rocketBoost + WindConeFx + 5 槽残影 + mortarBig）把两人崩上北墙东段顶 →
// 爆山音爆（sonicTrench）轰穿墙缺口与墙北整栋大楼 → 墙根歪头听、墙顶屏息（精确对齐 handoffB3）。纯函数。
import { smoothPoint, softMax, softMin, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { wardenChain, type WardenEvent, type WardenMove } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenLeap, wardenListen, wardenPunch, wardenSonicBoom, wardenTurn } from '@库/生物/监守者招式.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { dustColors, dustJet } from '@库/特效/烟尘计划.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { chargeBreaks } from '../动作/开路.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import * as b9 from './09-借刀.ts';
import { clearFloor, endB3, flat, gaitTable, kneelSafe, runningPose, runSample, runSteps, settle, sprint, tremble, wardenFrameState, wardenStepsEnv } from './转-共用.ts';
import { screenTime, type ArrowState, type Beat, type BlockPos, type BoomDef, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type ShieldState, type WardenState } from './类型.ts';

const key = '7-碎盾';
export const SEC = 9.5;
const b9End = b9.endA;
const W9 = b9.roarMove.end.p;
const HP9 = b9.huangPanAt(b9End).pose.loc as V3;
const LIU9 = b9.liuAt(b9End).pose.loc as V3;
const LI9 = b9.liYingAt(b9End).pose.loc as V3;
const MOUNTAIN_DEBRIS_CAP = 0.22;

// ---------- 实测场地坐标（承接第 3 条交卷 03 → 精确对齐 handoffB3） ----------
const SLAM = G4(-848.5, -51.0, 222.0); // 跳砸目标：东侧开阔地，距第三声尖啸体 8.2m 安全
const HP_ROLL_TO = G4(-848.2, -51.0, 216.2); // 黄叛 32 m/s 贴地翻滚脱险落点（避开东侧 -846,216 感测体与砸坑）
const HP_SLIDE_TO = G4(-849.2, -51.0, 215.5); // 滚后滑停起身点，贴北墙根 z=215.5 全开阔走廊
const L1 = G4(-868.6, -51.0, 225.4); // 刘心忠西逃被截、被迫立盾的巷口位
const P2 = G4(-865.8, -51.0, 217.2); // 轰飞刘心忠后回跳音爆安全位（避开第四声感测体与承组地坑）
const HL = G4(-867.5, -49.0, 212.1); // 北墙缺口矮墙沿（高 2 格，黄叛攀爬欲上北墙顶，踩碎砖石触发监守者音爆）
const LL = G4(-866.5, -49.0, 211.6); // 刘心忠第一发火箭跳落点
const AS = G4(-868.5, -51.0, 240.3); // 无顶南巷口（第一发超高速火箭跳起爆点）
const LEDGE_FOOT = G4(-864.9, -51.0, 215.7);

// ---------- 基础时刻（动作秒） ----------
const T0 = {
  hpStart: 0.04,
  hpRoll0: 0.72,
  hpRoll1: 0.92,
  hpSlideEnd: 1.12,
  hpRun2: 4.02, // 避过碎石浪后沿北墙根疾奔至墙缺口
  hpSlipBrick: 5.26, // 攀墙沿时脚蹬碎砖石滑落，惊动 5.6m 下的监守者
  liuRun0: 0.12,
  turnLiu0: 1.56,
  charge0: 1.84,
  shieldUp: 2.48,
  liLeave: 4.22, // 李樱零新羊毛趁乱高速西撤
  wTurnHp: 5.36,
  boom: 5.7,
  fire: 7.4, // 精确 1.70s（34 刻原版音爆蓄力）
  liuUp: 4.95,
  liuRun2: 5.42,
  rocket: 6.22,
  rocketLand: 6.96, // 28.9m / 0.74s ≈ 41 m/s 均速、50+ m/s 起爆超高速火箭跳
  blast: 7.12, // 音爆出手前 0.28s 砸出第二发爆山迫击炮
  topLand: 7.66,
};

// ---------- 监守者：跳砸东侧 → 锁声 23.4 m/s 撞穿中东断墙 → 一拳碎盾 → 回跳 → 闻墙沿碎砖声转头蓄爆山音爆 → 听墙顶 ----------
const roar10: WardenMove = { ...b9.roarMove, t0: b9.roarMove.t0 - b9End, t1: b9.roarMove.t1 - b9End, at: (x: number) => b9.roarMove.at(x + b9End), events: [], keys: [] };
// 更快更狠的 7.5 格高跳扑（gravity 120），0.95–1.00s 双拳轰砸 SLAM
const leap = wardenLeap({ from: b9.roarMove.end, to: SLAM, startSec: 0.05, apex: 7.5, gravity: 120, crouchSec: 0.14 });
const evOf = <K extends WardenEvent['kind']>(m: WardenMove, kind: K) => m.events.find((e) => e.kind === kind) as Extract<WardenEvent, { kind: K }>;
const slamEv = evOf(leap, 'slam');
const landEv = evOf(leap, 'land');
const takeoffEv = evOf(leap, 'takeoff');
const S1 = leap.end.p;

// 砸空起身立刻听见西南 12 米外正拼命西逃的刘心忠沉重脚步，拧身以 23.4 m/s（统一现片速度）压肩斜冲截杀
const turnLiu = wardenTurn({ from: leap.end, startSec: T0.turnLiu0, lookAt: L1, sec: 0.28 });
const PUNCH_DIR = flat(sub3(L1, G4(-867.26, -51.0, 224.06)));
const P1 = add3(add3(L1, scale3(PUNCH_DIR, -3.15)), scale3([-PUNCH_DIR[1], PUNCH_DIR[0], 0], -0.4));
const shieldDir = norm3(sub3(add3(P1, [0, 0, 1.8]), add3(L1, [0, 0, 1.6])));
const shieldAtP = add3(add3(L1, scale3(flat(shieldDir), 1.05)), [0, 0, 1.45]);

const chargeDir = flat(sub3(P1, S1));
const alongToX = (x: number) => (x + 720 - S1[0]) / chargeDir[0];
const sprintOpts = { path: [S1, P1], startSec: T0.charge0, speed: 23.4, accelSec: 0.12, windupSec: 0.08 };
const timeAtDist = (m: WardenMove, d: number) => {
  let lo = m.t0, hi = m.t1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (Math.hypot(m.at(mid).p[0] - S1[0], m.at(mid).p[1] - S1[1]) < d) lo = mid;
    else hi = mid;
  }
  return hi;
};
const ruinT = timeAtDist(wardenSprint(sprintOpts), alongToX(-858) - 0.9);
const charge = wardenSprint({ ...sprintOpts, lookAt: shieldAtP, shoulder: { from: ruinT - 0.1, to: ruinT + 0.12, side: 'right' }, bumps: [{ sec: ruinT, slow: 0.2, dur: 0.1 }] });
const punch = wardenPunch({ from: { p: P1, entityYaw: charge.end.entityYaw }, target: shieldAtP, startSec: charge.t1 - 0.03 });
const strikeEv = evOf(punch, 'strike');
const ramEv = evOf(charge, 'ram');

// 轰飞刘心忠后往后轻跳回安全位 P2，先听刘心忠滑出亭子，5.36s 听见头顶北墙沿黄叛攀爬踩落碎砖立刻甩头锁死起蓄音爆
const hopTo = (to: V3) => wardenLeap({ from: punch.end, to, startSec: punch.t1 - 0.12, slam: false, face: 'keep', apex: 1.2, crouchSec: 0.12 });
const hopBack = hopTo(sub3(scale3(P2, 2), hopTo(P2).end.p));
const listenLiu = wardenListen({ from: hopBack.end, startSec: hopBack.t1 - 0.05, source: add3(L1, scale3(PUNCH_DIR, 16)), sec: 1.1 });
const turnHp = wardenTurn({ from: hopBack.end, startSec: T0.wTurnHp, lookAt: HL, sec: 0.3 });
const boomAim = add3(HL, [0, 0, 0.1]);
const boom = wardenSonicBoom({ from: turnHp.end, target: boomAim, startSec: T0.boom, fireSec: T0.fire });
const topMid = lerpV(endB3.hp, endB3.liu, 0.5) as V3;
const listenTop = wardenListen({ from: boom.end, startSec: boom.t1 - 0.15, source: topMid, sec: SEC - boom.t1 + 0.6 });
export const wardenMove = wardenChain([roar10, leap, turnLiu, charge, punch, hopBack, listenLiu, turnHp, boom, listenTop], 0.1);
export const wardenAt = (a: number): WardenState => {
  const s = wardenFrameState(wardenMove, a, 10);
  // 听见刘心忠脚步与墙沿碎砖时触须高亮闪烁
  const alert = (a >= T0.turnLiu0 - 0.12 && a < T0.charge0 + 0.2) || (a >= T0.hpSlipBrick && a < T0.boom + 0.15);
  return alert ? { ...s, tendril: 1 } : s;
};
const wardenPos = (a: number): V3 => wardenMove.at(a).p;

// ---------- 碎盾打飞与时刻汇总 ----------
const tBase = {
  ...T0,
  jump: takeoffEv.sec,
  slam: slamEv.sec,
  ruin: ruinT,
  punch: strikeEv.sec,
  shatter: strikeEv.sec + 0.001,
};
// 刘心忠以 38 m/s 起速撞断两根亭柱飞出废墟（19.8m / 1.15s，初速 2.2 × 19.8 / 1.15 ≈ 37.9 m/s）
const KB_END = 19.8;
const KB_SEC = 1.15;
const kbS = (a: number) => KB_END * (1 - Math.pow(1 - Math.min(1, Math.max(0, (a - tBase.shatter) / KB_SEC)), 2.2));
const kbTimeAt = (s: number) => tBase.shatter + KB_SEC * (1 - Math.pow(1 - s / KB_END, 1 / 2.2));
const t = {
  ...tBase,
  liuPillar: kbTimeAt(10.6),
  liuLand: kbTimeAt(13.0),
  liuPillar2: kbTimeAt(15.5),
  liuStop: tBase.shatter + KB_SEC,
};

// ---------- 爆山级音爆（tier: 'mountain'，贯通北墙缺口与墙北整栋大楼） ----------
const boomOrigin = boom.chestAt(t.fire);
const boomDir = norm3(sub3(boomAim, boomOrigin));
const boomTarget = add3(boomOrigin, scale3(boomDir, (boomOrigin[1] - (240 - 198.5)) / -boomDir[1]));
const booms: BoomDef[] = [{ t: t.boom, fire: t.fire, origin: boomOrigin, target: boomTarget, tier: 'mountain', seed: 807 }];
const FIRE_HOLD = 7 / 60;
const BOOM_HIT = t.fire + dist3(boomOrigin, boomTarget) / 120 - FIRE_HOLD;

// 打击停顿总计 55 帧（0.9167s），endA = 9.50 - 55/60 = 8.5833s
const stops: HitStop[] = [
  { t: t.slam, hold: 10 / 60 },
  { t: t.ruin, hold: 6 / 60 },
  { t: t.punch, hold: 16 / 60 },
  { t: t.liuPillar, hold: 6 / 60 },
  { t: t.blast, hold: 6 / 60 },
  { t: t.fire, hold: FIRE_HOLD },
  { t: BOOM_HIT, hold: 4 / 60 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);

// ---------- 跳砸巨坑心：放在双拳前方，既让双拳落进 4.2 格爆山巨坑边缘，又保证监守者站定脚点 S1 与黄叛滚落点全踩实心边沿 ----------
const F = flat(sub3(slamEv.p, landEv.p));
const CRATER = add3(slamEv.p, scale3(F, 3.2));
const env: EnvDef[] = [
  { kind: 'landing', t: takeoffEv.sec, at: takeoffEv.p, strength: 1.5, cracks: false, seed: 2001 },
  { kind: 'landing', t: landEv.sec, at: landEv.p, strength: 2.0, cracks: false, seed: 2002 },
  // 爆山级跳砸（tier: 'mountain' 自动禁用 2D 黑条纹裂纹，改用 rimTilt 压斜翘块与成片飞石）
  { kind: 'smash', t: slamEv.sec, at: CRATER, radius: 4.2, strength: 1.5, tier: 'mountain', seed: 2003 },
  ...wardenStepsEnv(charge, 2004),
  // 23.4 m/s 爆山撞穿中东断墙
  ...charge.events.flatMap((e): EnvDef[] => (e.kind === 'ram' ? [{ kind: 'wall', t: e.sec, at: e.p, normal: scale3(e.dir, -1), velocity: scale3(e.dir, 23.4), width: 5.6, height: 4.6, penetrate: true, depth: 3.5, tier: 'mountain', seed: 2005, clip: () => false }] : [])),
];

// ---------- 黄叛：东逃惊望 → 32 m/s 翻滚脱险 → 沿北墙根狂奔 → 攀北墙缺口墙沿蹬碎砖石（零射箭！）→ 双人火箭跳崩上北墙顶 ----------
const HP_PRE = G4(-847.4, -51.0, 221.6);
const hpStartStep: MoveSeg = { t0: t.hpStart, t1: t.hpRoll0, at: (x) => lerpV(HP9, HP_PRE, smoothstep01(win(x, t.hpStart, t.hpRoll0 - 0.18))) as V3 };
// 0.20s 跨越 5.4m（27–32 m/s 爆发贴地翻滚避开砸拳！）
const hpRoll = arcMoveTimed(HP_PRE, HP_ROLL_TO, t.hpRoll0, t.hpRoll1, 0.55);
const hpSlide: MoveSeg = { t0: t.hpRoll1, t1: t.hpSlideEnd, at: (x) => lerpV(HP_ROLL_TO, HP_SLIDE_TO, 1 - Math.pow(1 - win(x, t.hpRoll1, t.hpSlideEnd), 2)) as V3 };
const hpRun2 = sprint([HP_SLIDE_TO, G4(-855.5, -51.0, 215.5), G4(-861.0, -51.0, 215.5), LEDGE_FOOT], t.hpRun2, 27, 0.05, 0.08);
const hpLedge = hpRun2.t1 + 0.34;
const hpHop = arcMoveTimed(LEDGE_FOOT, HL, hpRun2.t1, hpLedge, 1.45);
const hpBlast = arcMoveTimed(HL, endB3.hp, t.blast, t.topLand, 2.7);
const hpMove = moveTrack([
  holdAt(HP9, 0, t.hpStart),
  hpStartStep,
  hpRoll,
  hpSlide,
  holdAt(HP_SLIDE_TO, t.hpSlideEnd, hpRun2.t0),
  hpRun2,
  hpHop,
  holdAt(HL, hpLedge, t.blast),
  hpBlast,
  holdAt(endB3.hp, t.topLand, SEC),
]);
const hpRun2S = runSample(hpRun2.at, gaitTable(hpRun2.at, hpRun2.t0, hpRun2.t1));
const belly = { pitch: -86, headPitch: 62, legR: 6, legL: -10, kneeR: 0, kneeL: 0, armR: 160, armRRoll: -8, elbowR: 6, armL: 150, armLRoll: -10, elbowL: 10, ground: 0 };
const crouchAt = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '黄叛');
const rollYaw = yawFromTo(HP_PRE, HP_ROLL_TO);

export const huangPanAt = (a: number): HuangPanState => {
  const p = hpMove.at(a);
  if (a < t.hpRoll0) {
    // 刚转起跑就觉头顶天黑，惊骇抬头
    const lookUp = smoothstep01(win(a, 0.45, t.hpRoll0));
    const yaw = lerp(yawFromTo(HP9, HP_ROLL_TO), nearAngle(yawFromTo(HP9, HP_ROLL_TO), yawFromTo(p, W9)), lookUp * 0.7);
    return {
      pose: {
        ...crouchAt(p, yaw, 0.72),
        pitch: lerp(-12, 10, lookUp),
        headPitch: lerp(6, 42, lookUp),
      },
      bowPull: 0,
    };
  }
  if (a < t.hpRoll1) {
    // 32 m/s 贴地侧翻滚脱险
    const k = smoothstep01(win(a, t.hpRoll0, t.hpRoll1));
    const j = mixJoints(full(poses.tuck), full(belly), k);
    const pose = { ...placePose(j, p, rollYaw), pitch: lerp(-30, -86, k), ground: 0 };
    const lifted = clearFloor(pose, '黄叛', HP_PRE[2]);
    const flatOn = settle(pose, '黄叛', HP_PRE[2]);
    const w = smoothstep01(win(a, lerp(t.hpRoll0, t.hpRoll1, 0.6), t.hpRoll1));
    return { pose: { ...pose, loc: [p[0], p[1], lerp(lifted.loc[2], flatOn.loc[2], w)] }, bowPull: 0, afterimage: 'highSpeed' };
  }
  if (a < t.hpSlideEnd) return { pose: settle(placePose(belly, p, rollYaw), '黄叛', HP_ROLL_TO[2]), bowPull: 0 };
  if (a < hpRun2.t0) {
    // 滚过碎石浪撑起喘息，躲过冲击余波后瞄准北墙根西撤
    const up = smoothstep01(win(a, t.hpSlideEnd + 0.08, t.hpSlideEnd + 0.42));
    const yaw = lerp(rollYaw, nearAngle(rollYaw, yawFromTo(HP_SLIDE_TO, LEDGE_FOOT)), up);
    if (a < t.hpSlideEnd + 0.1) {
      const k = win(a, t.hpSlideEnd, t.hpSlideEnd + 0.1);
      return { pose: clearFloor({ ...placePose(mixJoints(full(belly), full(poses.heroLand), k), HP_SLIDE_TO, yaw), ground: k }, '黄叛', HP_SLIDE_TO[2]), bowPull: 0 };
    }
    return { pose: crouchAt(HP_SLIDE_TO, yaw, 0.35 + 0.45 * up), bowPull: 0 };
  }
  if (a < hpRun2.t1) return { pose: runningPose(hpRun2S, a), bowPull: 0, afterimage: 'highSpeed' };
  if (a < hpLedge) return { pose: { ...placePose(poses.tuck, p, yawFromTo(LEDGE_FOOT, HL)), ground: 0, pitch: -10 }, bowPull: 0, afterimage: true };
  if (a < t.blast) {
    // 彻底零冷箭！在北墙缺口矮墙沿 HL 上拼命攀扒想爬上 y=-45 北墙顶，脚踩碎砖石滑落惊动墙下监守者 → 回头见音爆蓄光大骇僵住
    const wallNorthYaw = 0; // 朝正北 (+Y) 面向墙体
    const faceWardenYaw = yawFromTo(HL, P2);
    if (a < t.wTurnHp + 0.15) {
      const scramble = Math.sin((a - hpLedge) * 14);
      const slip = bump(a, t.hpSlipBrick - 0.06, t.hpSlipBrick + 0.16);
      // 身子略后倾保持在 z=212.1 安全区内（避免穿进 z=211 北墙），双手上扒试图攀高台
      return {
        pose: kneelSafe(
          (w) => ({
            ...placePose(poses.tense, HL, wallNorthYaw),
            pitch: 6 + 6 * slip - 4 * w,
            headPitch: 32,
            armR: 136 + 14 * scramble,
            elbowR: 26,
            armL: 126 - 14 * scramble,
            elbowL: 34,
            legR: 24 + 14 * slip,
            kneeR: 34 + 18 * slip,
            legL: -8,
            kneeL: 22,
          }),
          '黄叛',
        ),
        bowPull: 0,
      };
    }
    // 听见下方巨兽猛然转身、胸口冷青强光亮起，回身大骇压低重心
    const turnK = smoothstep01(win(a, t.wTurnHp + 0.15, t.wTurnHp + 0.45));
    const yaw = lerp(wallNorthYaw, nearAngle(wallNorthYaw, faceWardenYaw), turnK);
    const dread = smoothstep01(win(a, t.boom, t.boom + 0.35));
    const base = crouchAt(HL, yaw, lerp(0.8, 0.55, dread));
    return {
      pose: {
        ...base,
        pitch: (base.pitch ?? -6) + 12 * dread,
        headPitch: lerp(12, -24, turnK),
        armL: 44 + tremble(a, 2.5 * dread, 7),
        armR: 36 + tremble(a, 2.5 * dread, 11),
      },
      bowPull: 0,
    };
  }
  if (a < t.topLand) return { pose: clearFloor({ ...placePose(a < t.blast + 0.2 ? poses.flail : poses.tuck, p, yawFromTo(HL, endB3.hp)), ground: 0 }, '黄叛', HL[2]), bowPull: 0, hurt: a < t.blast + 0.2, afterimage: 'highSpeed' };
  const up = smoothstep01(win(a, t.topLand, t.topLand + 0.45));
  const flyYaw = yawFromTo(HL, endB3.hp);
  const yaw = lerp(flyYaw, nearAngle(flyYaw, yawFromTo(endB3.hp, endB3.warden)), smoothstep01(win(a, t.topLand, t.topLand + 0.3)));
  return { pose: { ...crouchAt(endB3.hp, yaw, up), headPitch: -24 }, bowPull: 0 };
};

// ---------- 刘心忠：零还手全速西逃（沿实测全通 z=223 走廊）→ 被迫立盾碎盾 38 m/s 撞穿亭子 → 爬起连轰两记超高速爆山火箭跳崩上北墙顶 ----------
const liuRun = sprint([LIU9, G4(-855.5, -51.0, 223.8), G4(-862.5, -51.0, 223.3), G4(-867.5, -51.0, 223.3), L1], t.liuRun0, 22, 0.05, 0.1);
const liuRunS = runSample(liuRun.at, gaitTable(liuRun.at, liuRun.t0, liuRun.t1), undefined, { height: liuHeight });

const KB_DROP = 17.2;
const kbDrop = (s: number) => Math.min(1, Math.max(0, (s - KB_DROP) / 1.0)) ** 2;
const kbFloor = (s: number) => L1[2] + (s < 3.2 ? 0 : s < 4.6 ? 0.5 : s < KB_DROP ? 1 : 1 - kbDrop(s));
const KB_LAND = 13.0;
const kbAt = (s: number): V3 => {
  const flatP = add3(L1, scale3(PUNCH_DIR, s));
  if (s < KB_LAND) {
    const u = s / KB_LAND;
    return [flatP[0], flatP[1], L1[2] + u + 4 * 2.6 * u * (1 - u)];
  }
  return [flatP[0], flatP[1], L1[2] + 1 - kbDrop(s)];
};
const LS = kbAt(KB_END);
const liuFly: MoveSeg = { t0: t.shatter, t1: t.liuStop, at: (x) => kbAt(kbS(x)) };
const liuRun2 = sprint([LS, G4(-875.0, -51.0, 239.9), AS], t.liuRun2, 28, 0.05, 0.08);
const liuRun2S = runSample(liuRun2.at, gaitTable(liuRun2.at, liuRun2.t0, liuRun2.t1), undefined, { height: liuHeight });
const liuRocket = arcMoveTimed(AS, LL, t.rocket, t.rocketLand, 4.2);
const liuBlast = arcMoveTimed(LL, endB3.liu, t.blast + 0.01, t.topLand + 0.04, 2.5);
const liuMove = moveTrack([
  holdAt(LIU9, 0, liuRun.t0),
  liuRun,
  holdAt(L1, liuRun.t1, t.shatter),
  liuFly,
  holdAt(LS, t.liuStop, liuRun2.t0),
  liuRun2,
  holdAt(AS, liuRun2.t1, t.rocket),
  liuRocket,
  holdAt(LL, t.rocketLand, t.blast + 0.01),
  liuBlast,
  holdAt(endB3.liu, t.topLand + 0.04, SEC),
]);
const liuTrack = poseTrack([
  { t: liuRun.t1, pose: { ...poses.tense, pitch: -10 } },
  { t: t.shieldUp - 0.1, pose: { ...poses.tense, pitch: -8, armL: 46, elbowL: 44 }, ease: 'out' },
  { t: t.shieldUp + 0.1, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: t.shatter - 0.01, pose: { ...poses.shieldPush, pitch: -16 }, ease: 'linear' },
]);
const liuTopYaw = yawFromTo(endB3.liu, add3(endB3.liu, [-1, 0, 0]));
const liuCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '刘心忠');

export const liuAt = (a: number): LiuState => {
  const p = liuMove.at(a);
  if (a < liuRun.t0) return b9.liuAt(b9End);
  if (a < liuRun.t1) return { pose: runningPose(liuRunS, a), afterimage: 'highSpeed' };
  if (a < t.shatter) {
    // 逃抵巷口发现巨兽撞穿石墙直冲脸前无路可退，被迫回身瞬立护盾硬挡
    const yaw = yawFromTo(L1, wardenPos(a));
    return { pose: placePose(liuTrack(a), L1, yaw) };
  }
  const kbYaw = yawFromTo(L1, P1);
  if (a < t.liuLand) {
    const s = kbS(a);
    const pose = { ...placePose(poses.flail, p, kbYaw), pitch: 30 + 330 * win(a, t.shatter, t.liuLand), ground: 0 };
    return { pose: clearFloor(pose, '刘心忠', kbFloor(s)), hurt: a < t.shatter + 0.3, afterimage: 'highSpeed' };
  }
  if (a < t.liuStop) {
    const s = kbS(a);
    const k = smoothstep01(win(a, t.liuLand, t.liuLand + 0.14));
    const pose = { ...placePose(mixJoints(full(poses.flail), full(belly), k), p, kbYaw + 180 * k), ground: 0 };
    return { pose: settle(pose, '刘心忠', kbFloor(s)), hurt: false };
  }
  if (a < liuRun2.t0) {
    const up = smoothstep01(win(a, t.liuUp, t.liuRun2 - 0.05));
    const cough = bump(a, t.liuStop + 0.25, t.liuStop + 0.55);
    const yaw = lerp(kbYaw + 180, nearAngle(kbYaw + 180, yawFromTo(LS, AS)), smoothstep01(win(a, t.liuUp + 0.12, t.liuRun2)));
    if (up < 0.35) {
      const lie = { ...placePose(belly, LS, yaw), headPitch: 40 + 14 * cough, armR: 110, armL: 100 };
      return { pose: settle(mixPose(lie, placePose(poses.heroLand, LS, yaw), up / 0.35), '刘心忠', LS[2]) };
    }
    return { pose: liuCrouch(LS, yaw, (up - 0.35) / 0.65) };
  }
  if (a < liuRun2.t1) return { pose: runningPose(liuRun2S, a), afterimage: 'highSpeed' };
  if (a < t.rocket) {
    const aim = smoothstep01(win(a, liuRun2.t1, t.rocket - 0.03));
    return { pose: kneelSafe((w) => placePose(mixJoints(full(poses.tense), full(poses.castDown), aim * (1 - w)), AS, yawFromTo(AS, LL)), '刘心忠') };
  }
  if (a < t.rocketLand) {
    return {
      pose: clearFloor({ ...placePose(a < t.rocket + 0.18 ? poses.flail : poses.airSpread, p, yawFromTo(AS, LL)), ground: 0, pitch: -24 }, '刘心忠', AS[2]),
      hurt: a < t.rocket + 0.15,
      afterimage: 'highSpeed',
    };
  }
  if (a < t.blast + 0.01) {
    return {
      pose: a < t.rocketLand + 0.03 ? liuCrouch(LL, yawFromTo(LL, P2), 0) : kneelSafe((w) => placePose(mixJoints(full(poses.castDown), full(poses.tense), w), LL, yawFromTo(LL, P2)), '刘心忠'),
    };
  }
  const flyYaw = yawFromTo(LL, endB3.liu);
  const yaw = lerp(flyYaw, nearAngle(flyYaw, liuTopYaw), smoothstep01(win(a, t.blast + 0.08, t.topLand)));
  if (a < t.topLand + 0.04) return { pose: clearFloor({ ...placePose(poses.tuck, p, yaw), ground: 0 }, '刘心忠', LL[2]), hurt: a < t.blast + 0.18, afterimage: 'highSpeed' };
  const up = smoothstep01(win(a, t.topLand + 0.04, t.topLand + 0.5));
  return { pose: { ...liuCrouch(endB3.liu, yaw, up), headPitch: -26 } };
};

// ---------- 箭：只保留 7-借刀 钉在胸口的那一支，彻底删除冷箭 ----------
const chestImpale = planImpale({ sec: -10, at: [0, 0, 0], dir: b9.chestPin.dir, strength: 0 });
const arrowsAt = (a: number): ArrowState[] => [b9.pinnedArrow(wardenMove.at(a), b9.chestPin, (x) => impaleArrowDir(chestImpale, x), a)];

// ---------- 护盾 ----------
const shieldAt = (a: number): ShieldState | undefined => {
  if (a < t.shieldUp || a >= t.shatter + 0.02) return undefined;
  return { at: shieldAtP, dir: shieldDir, sec: a - t.shieldUp, fade: smoothstep01(win(a, t.shieldUp, t.shieldUp + 0.1)) };
};

// ---------- 李樱（男）：彻底零新羊毛！38 m/s 轻功两连大跃趁乱高速西撤直奔 #240 ----------
const LI_MID = G4(-894.5, -51.0, 217.5); // 实心深板岩地面（不放新羊毛）
const LI_OUT = G4(-914.0, -43.5, 220.5);
const jump1 = arcMoveTimed(LI9, LI_MID, t.liLeave, t.liLeave + 0.35, 1.5); // 13.0m / 0.35s ≈ 37.2 m/s
const jump2 = arcMoveTimed(LI_MID, LI_OUT, jump1.t1 + 0.06, jump1.t1 + 0.54, 1.8); // 21.1m / 0.48s ≈ 44 m/s
const liMove = moveTrack([holdAt(LI9, 0, jump1.t0), jump1, holdAt(LI_MID, jump1.t1, jump2.t0), jump2]);
const liLand = (loc: V3, yaw: number) => kneelSafe((w) => placePose(mixJoints(full(poses.heroLand), full(poses.tense), w), loc, yaw), '李樱');

export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const rest = { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, legR: 5, kneeR: 9, legL: -3 };
  if (a < jump1.t0) {
    const w = wardenPos(a);
    const look = Math.max(-60, Math.min(60, nearAngle(0, yawFromTo(LI9, w) - yawFromTo(LI9, HP9))));
    const set = smoothstep01(win(a, jump1.t0 - 0.22, jump1.t0));
    return { pose: { ...placePose(mixJoints(full(rest), full(poses.tense), set), LI9, yawFromTo(LI9, HP9)), headYaw: look * (1 - set) }, blade: sheathed };
  }
  const air = (s: MoveSeg) => a >= s.t0 && a < s.t1;
  if (air(jump1) || air(jump2)) {
    const seg = air(jump1) ? jump1 : jump2;
    const k = win(a, seg.t0, seg.t1);
    const yaw = yawFromTo(seg.at(seg.t0), seg.at(seg.t1));
    return {
      pose: clearFloor({ ...placePose(mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k)), p, yaw), ground: 0, pitch: -18 }, '李樱', LI_MID[2]),
      blade: sheathed,
      afterimage: 'highSpeed',
      hidden: seg === jump2 && k > 0.65,
    };
  }
  if (a >= jump2.t1) return { pose: placePose(rest, p), blade: sheathed, hidden: true };
  return { pose: liLand(p, yawFromTo(LI_MID, LI_OUT)), blade: sheathed, afterimage: 'highSpeed' };
};

// ---------- 爆山级破坏、火箭跳定向推冲环与超高速破风锥（第 7 条底座接入） ----------
const cruise0 = charge.t0 + 0.08 + 0.12;
const cruise1 = charge.t1;
const onFloor = (p: V3): V3 => [p[0], p[1], S1[2]];
const chargeRoute = { from: onFloor(charge.at(cruise0).p), to: onFloor(charge.at(cruise1).p), t0: cruise0, t1: cruise1 };
const kbRoute = (s0: number, s1: number, radius: number, height: number) => ({ from: kbAt(s0), to: kbAt(s1), t0: kbTimeAt(s0), t1: kbTimeAt(s1), radius, height });
const rocket1Dir = norm3(sub3(liuRocket.at(t.rocket + 0.05), AS));
const rocket2Dir = norm3(sub3(hpBlast.at(t.blast + 0.05), HL));

const hits: HitEvent[] = [
  // 爆山跳砸双拳砸地
  { t: t.slam, at: add3(slamEv.p, [0, 0, 0.3]), kind: 'hammer', strength: 2.4, dir: [0, 0, -1], look: { light: { distance: 26, decaySec: 0.35 } } },
  // 23.4 m/s 撞穿中东断墙
  { t: ramEv.sec, at: ramEv.p, kind: 'wall', strength: 1.8, dir: ramEv.dir },
  // 38 m/s 撞断亭子两根柱子与棚檐
  { t: t.liuPillar, at: add3(kbAt(10.6), [0, 0, 0.8]), kind: 'wall', strength: 1.0, dir: PUNCH_DIR },
  { t: t.liuLand, at: add3(kbAt(KB_LAND), [0, 0, 0.2]), kind: 'land', strength: 1.1 },
  { t: t.liuPillar2, at: add3(kbAt(15.5), [0, 0, 0.4]), kind: 'wall', strength: 1.1, dir: PUNCH_DIR },
  // 第一发超高速爆山火箭跳（南巷口 AS）：mortarBig 炸坑 + 3 层定向气爆推冲环
  {
    t: t.rocket,
    at: add3(AS, [0, 0, 0.2]),
    kind: 'explosion',
    strength: 2.2,
    look: {
      tier: 'mountain',
      size: 4.8,
      crater: 4.8,
      verticalScale: 0.62,
      rocketBoost: { dir: rocket1Dir, radius: 6.4, rings: 3, style: 'rocket', intensity: 1.15 },
    },
  },
  { t: t.rocketLand, at: LL, kind: 'land', strength: 0.9 },
  // 第二发爆山火箭跳（北墙缺口墙沿）：crater 收在 3.2、verticalScale 0.5 保护上方 y=-46 北墙顶绝不悬空，叠加定向气爆推冲环
  {
    t: t.blast,
    at: lerpV(HL, LL, 0.5) as V3,
    kind: 'explosion',
    strength: 2.0,
    look: {
      tier: 'mountain',
      size: 4.4,
      crater: 3.2,
      verticalScale: 0.5,
      rocketBoost: { dir: rocket2Dir, radius: 5.6, rings: 3, style: 'rocket', intensity: 1.1 },
    },
  },
  { t: t.topLand, at: endB3.hp, kind: 'land', strength: 0.9 },
  { t: t.topLand + 0.04, at: endB3.liu, kind: 'land', strength: 0.8 },
];

const breaks: BreakDef[] = [
  // 23.4 m/s 爆山级肩撞贯穿中东断墙（-861..-859, 221..222）与矮房墙角
  {
    t: ramEv.sec,
    kind: 'sphere',
    center: G4(-860.0, -50.2, 221.6),
    radius: 3.0,
    preset: 'wallBreach',
    maxDebris: 180,
    chips: 420,
    particles: 900,
    seed: 1014,
  },
  chargeBreaks({ ...chargeRoute, radius: 1.3, height: 3.6 }, { seed: 1002, tier: 'mountain', breachRadius: 2.4, breachHeight: 4.2, maxDebris: 160, leadSec: 0.06 }),
  // 刘心忠 38 m/s 爆山级连撞亭柱与半边棚檐
  { ...chargeBreaks(kbRoute(8.0, KB_LAND, 0.9, 2.6), { seed: 1003, tier: 'mountain', breachRadius: 1.8, breachHeight: 3.4, maxDebris: 90 }), chips: 220, particles: 450 },
  { ...chargeBreaks(kbRoute(KB_LAND, 16.3, 1.0, 2.8), { seed: 1013, tier: 'mountain', breachRadius: 1.6, breachHeight: 3.0, maxDebris: 70, leadSec: 0.08 }), chips: 160, particles: 320 },
  // 爆山级音爆贯通墙北整栋大楼南墙轰出巨型缺口（sonicTrench 预设）
  {
    t: BOOM_HIT,
    kind: 'sphere',
    center: add3(boomTarget, scale3(boomDir, -0.6)),
    radius: 4.2,
    preset: 'sonicTrench',
    maxDebris: 380,
    chips: 1100,
    particles: 2200,
    dust: 0,
    seed: 1015,
  },
];

// 超高速打斗观感（第 7 条 WindConeFx + 3D 速度流线 + 动能缎带）
const speedDashes: SpeedDashSpec[] = [
  // 监守者 23.4 m/s 压肩疾冲
  {
    t0: charge.t0 + 0.08,
    t1: charge.t1,
    posAt: (x) => add3(wardenPos(x), [0, 0, 1.5]),
    style: 'warden',
    minSpeed: 14,
    fullSpeed: 26,
    cone: { radius: 1.9, length: 5.0, rings: 2, opacity: 0.72 },
    streaks: { count: 32, radiusRange: [1.3, 4.0], length: 1.1 },
    ribbon: { lengthSec: 0.14, width: 0.55, opacity: 0.75 },
    seed: 1051,
  },
  // 刘心忠 38 m/s 被一拳轰飞穿亭
  {
    t0: t.shatter,
    t1: t.liuLand,
    posAt: (x) => add3(liuMove.at(x), [0, 0, 0.9]),
    style: 'knockback',
    minSpeed: 18,
    fullSpeed: 38,
    cone: { radius: 1.45, length: 4.4, rings: 2, opacity: 0.85 },
    streaks: { count: 34, radiusRange: [0.9, 3.2], length: 1.1 },
    ribbon: { lengthSec: 0.14, width: 0.42 },
    seed: 1052,
  },
  // 李樱零新羊毛 38 m/s 高速轻功西撤
  {
    t0: jump1.t0,
    t1: jump2.t1 - 0.12,
    posAt: (x) => add3(liMove.at(x), [0, 0, 1.0]),
    style: 'wind',
    minSpeed: 18,
    fullSpeed: 40,
    cone: { radius: 1.3, length: 4.2, rings: 2, opacity: 0.82 },
    streaks: { count: 32, radiusRange: [0.9, 3.0], length: 1.05 },
    ribbon: { lengthSec: 0.13, width: 0.36 },
    seed: 1053,
  },
  // 刘心忠第一发超高速火箭跳（南巷口 45+ m/s 掠巷救人）
  {
    t0: t.rocket,
    t1: t.rocketLand,
    posAt: (x) => add3(liuMove.at(x), [0, 0, 1.0]),
    style: 'rocket',
    minSpeed: 16,
    fullSpeed: 46,
    cone: { radius: 1.75, length: 5.8, rings: 3, opacity: 1.0 },
    streaks: { count: 44, radiusRange: [1.0, 4.2], length: 1.25 },
    ribbon: { lengthSec: 0.16, width: 0.48 },
    seed: 1054,
  },
  // 第二发爆山火箭跳把黄叛、刘心忠崩上北墙顶
  {
    t0: t.blast,
    t1: t.topLand,
    posAt: (x) => add3(hpMove.at(x), [0, 0, 1.0]),
    style: 'rocket',
    minSpeed: 12,
    fullSpeed: 32,
    cone: { radius: 1.5, length: 4.6, rings: 2, opacity: 0.9 },
    streaks: { count: 36, radiusRange: [1.0, 3.6], length: 1.1 },
    ribbon: { lengthSec: 0.14, width: 0.42 },
    seed: 1055,
  },
];

// 音爆打到墙北大楼时的青白爆闪光与沿墙双侧尘浪
const BOOM_HIT_STORY = storyAt(key, screenTime(BOOM_HIT, stops));
const boomLightAt = add3(boomTarget, scale3(boomDir, -1.4));
const boomSideDir = norm3([boomDir[1], -boomDir[0], 0]);
const boomDust = [-1, 1].flatMap((side, i) =>
  dustJet({ sec: BOOM_HIT_STORY + 0.04, at: add3(boomTarget, scale3(boomDir, -0.6)), dir: add3(scale3(boomSideDir, side), [0, 0, 0.05]), speed: 16, count: 14, cone: 0.35, size: 0.9, life: 2.0, alpha: 0.45, color: dustColors.deepslate, floor: G4(0, -51, 0)[2], seed: 1016 + i, spreadSec: 0.12 }),
);
const boomHitFx = (s: number): ScreenFx => {
  const u = Math.max(0, s - BOOM_HIT_STORY);
  const i = s < BOOM_HIT_STORY - 1 / 120 ? 0 : 170 * Math.exp(-u / 0.09) + 52 * Math.exp(-u / 0.42);
  return { lights: i > 1 ? [{ at: boomLightAt, color: '#bff3ff', intensity: i, distance: 26, decay: 2 }] : [], puffs: boomDust };
};

// 追兵逃亡脚步（+ 黄叛攀墙沿 5.26s 蹬碎砖石的轻落地触发音爆因果）
env.push(
  ...runSteps(hpRun2S, hpRun2.t0, hpRun2.t1, 2102),
  ...runSteps(liuRunS, liuRun.t0, liuRun.t1, 2103),
  ...runSteps(liuRun2S, liuRun2.t0, liuRun2.t1, 2104),
  { kind: 'landing', t: t.hpSlipBrick, at: HL, strength: 0.65, cracks: false, seed: 2105 },
);
export const times = { ...t, hpLedge, endA };

// ---------- 镜头（全部平滑原语 smoothShot / dollyShot，杜绝折角抖动） ----------
const up = (p: V3, h: number) => add3(p, [0, 0, h]);
const LEAP_CUT = 0.5;
const CHARGE_CUT = 1.68;
const PUNCH_CUT = charge.t1 - 0.16; // 撞穿断墙后约 0.15s 切进盾前，监守者正从画右杀到脸前
const shieldFront = flat(scale3(shieldDir, -1));
const rotZ = (v: V3, deg: number): V3 => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, 0];
};
const fistCam = (d: number, h: number, deg = 62) => add3(add3(shieldAtP, scale3(rotZ(shieldFront, deg), d)), [0, 0, h - 1.45]);
const fistTgt = lerpV(shieldAtP, up(P1, 1.7), 0.45) as V3;
const PULL0 = t.shatter + 0.1;
const fistIn = dollyShot(PUNCH_CUT, PULL0, { pos: fistCam(3.4, 1.5), tgt: fistTgt, lens: 18 }, { pos: fistCam(3.0, 1.5), tgt: fistTgt, lens: 18 });
const fistShotRaw = (a: number): Cam => {
  const c = fistIn(Math.min(a, PULL0));
  const k = smootherstep01(win(a, PULL0, t.shatter + 0.36));
  const z = smootherstep01(win(a, t.shatter + 0.2, kbTimeAt(12.6)));
  const pullPos = fistCam(lerp(3.0, 5.5, k), lerp(1.5, 2.2, k), lerp(62, 95, k));
  const pos = lerpV(c.pos, pullPos, smootherstep01(win(a, PULL0 - 0.08, PULL0 + 0.12))) as V3;
  const liuSm = smoothPoint((x) => liuMove.at(x), a, { sigmaSec: 0.12, zSigmaSec: 0.15, minSec: PUNCH_CUT, maxSec: kbTimeAt(12.6) });
  return { pos, tgt: lerpV(c.tgt, up(liuSm, 0.8), 0.5 * k + 0.15 * z) as V3, lens: Math.exp(lerp(Math.log(18), Math.log(25), 0.35 * k + 0.65 * z)) };
};
const fistShot = smoothShot(PUNCH_CUT, kbTimeAt(12.6), fistShotRaw, { posSigmaSec: 0.13, posZSigmaSec: 0.14, dirSigmaSec: 0.16, lensSigmaSec: 0.14 });

const toHpFromW = flat(sub3(HL, P2));
const boomSide: V3 = [toHpFromW[1], -toHpFromW[0], 0];
const boomCloseCam = (d: number, h: number): V3 => add3(add3(P2, add3(scale3(toHpFromW, d), scale3(boomSide, -1.3))), [0, 0, h]);
const LI_CUT0 = t.liLeave + 0.06;
const LI_CUT1 = jump2.t1 - 0.12;
const ROCKET_CUT = t.rocket - 0.12;
const BOOM_CLOSE = lerp(t.rocket, t.rocketLand, 0.54);
const HIT_CUT = t.fire + 1e-3;
const WALL_CUT = HIT_CUT + 0.5;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  shield: shieldAt,
  // 终结档一拳碎盾：16 帧停顿爬满裂纹 → 停完瞬间 3 帧反色 + 200 发光碎片崩飞
  shieldHits: [
    { t: t.punch, at: shieldAtP, kind: 'fist', dir: PUNCH_DIR, strength: 2.0, shatter: false, look: { uncapped: true, cracks: true, cracksSec: 0.45, cracksWidth: 2.6 } },
    { t: t.shatter, at: shieldAtP, kind: 'fist', dir: PUNCH_DIR, strength: 2.8, shatter: true, look: { uncapped: true, cracks: false, invertFrames: ['invert', 'threshold', 'threshold'] }, shards: { fine: 2.2, speed: 1.6, glow: 1, solid: 0.5, life: 1.5, drag: 4 } },
  ],
  stops,
  hits,
  breaks,
  booms,
  speedDashes,
  fx: boomHitFx,
  env,
  // 零新羊毛（彻底撤掉旧版 LW1/LW2）
  wool: [],
  // 删掉旧版对 [-859,-51,218] 的重复拆除（已由 7-借刀 暴吼掀飞），仅保留碎盾拳劲掀飞巷口残存白羊毛
  woolGone: [{ t: t.shatter, cell: [-869, -51, 221] as BlockPos, look: { from: add3(shieldAtP, [0, 0, -0.9]), push: 9, spread: 3, lift: 3, dust: 0.2 } }],
  shots: [
    // 镜 1 起跳扑杀：监守者西侧贴地广角，东侧黄叛起逃、南侧刘心忠不发一炮直接西奔，巨兽蹬地腾空扑东
    {
      name: '起跳扑杀',
      t0: 0,
      t1: LEAP_CUT,
      cam: smoothShot(
        0,
        LEAP_CUT,
        (a) => {
          const w = wardenPos(a), hp = hpMove.at(a);
          const k = smootherstep01(win(a, 0.25, LEAP_CUT));
          return { pos: G4(-869.5, -49.6, 217.6), tgt: [lerp(w[0], hp[0], 0.22 + 0.28 * k), lerp(w[1], hp[1], 0.22 + 0.28 * k), softMin(w[2] + 1.5, takeoffEv.p[2] + 1.5 + 1.5 * k, 0.35)], lens: 18 };
        },
        { posSigmaSec: 0, dirSigmaSec: 0.12 },
      ),
    },
    // 镜 2 爆山跳砸：落点西南侧贴地 16mm 广角平滑微拉，带出黄叛 32 m/s 翻滚脱险与爆山巨坑
    {
      name: '爆山跳砸',
      t0: LEAP_CUT,
      t1: CHARGE_CUT,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: smoothShot(
        LEAP_CUT,
        CHARGE_CUT,
        (a) => {
          const k = smootherstep01(win(a, t.hpRoll0 - 0.05, t.hpRoll1 + 0.12));
          const back = smootherstep01(win(a, t.hpRoll0 - 0.1, t.slam + 0.25));
          return {
            pos: lerpV(G4(-854.0, -48.6, 222.4), G4(-856.2, -48.8, 225.2), back) as V3,
            tgt: lerpV(up(HP_PRE, 1.4), up(lerpV(S1, CRATER, 0.42) as V3, 1.2), k) as V3,
            lens: 16,
          };
        },
        { posSigmaSec: 0.11, dirSigmaSec: 0.14 },
      ),
    },
    // 镜 3 锁声疾冲：中场南侧平滑横移，拍监守者 23.4 m/s 锁声拧身压肩爆山撞穿中东断墙直扑巷口刘心忠
    {
      name: '锁声疾冲',
      t0: CHARGE_CUT,
      t1: PUNCH_CUT,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: smoothShot(
        CHARGE_CUT,
        PUNCH_CUT,
        (a) => ({ pos: G4(lerp(-854.8, -860.6, win(a, CHARGE_CUT, PUNCH_CUT)), -49.2, 227.8), tgt: add3(up(wardenPos(a), 1.5), scale3(chargeDir, 0.8)), lens: 24 }),
        { posSigmaSec: 0.1, posZSigmaSec: 0, dirSigmaSec: 0.14 },
      ),
    },
    // 镜 4 被迫碎盾·穿亭：盾前 62° → 顺滑绕至 95° 退拉跟飞，记录终结档 16 帧碎盾反色与 38 m/s 撞断亭柱
    { name: '被迫碎盾·穿亭', t0: PUNCH_CUT, t1: kbTimeAt(12.6), debrisCap: MOUNTAIN_DEBRIS_CAP, cam: fistShot },
    // 镜 5 滑出废墟：亭子东南高机位平缓摇跟，刘心忠撞断第二根柱根跌出废墟咳喘爬起
    {
      name: '滑出废墟',
      t0: kbTimeAt(12.6),
      t1: LI_CUT0,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: smoothShot(kbTimeAt(12.6), LI_CUT0, (a) => ({ pos: G4(-875.3, -47.3, 234.6), tgt: up(liuMove.at(a), 0.5), lens: 20 }), { posSigmaSec: 0, dirSigmaSec: 0.14 }),
    },
    // 镜 6 李樱趁乱西撤：北墙西侧偏高平滑摇跟，彻底零新羊毛 38 m/s 破风高速掠出画西直奔 #240
    {
      name: '李樱趁乱西撤',
      t0: LI_CUT0,
      t1: LI_CUT1,
      cam: smoothShot(LI_CUT0, LI_CUT1, (a) => ({ pos: G4(-887.5, -47.0, 220.0), tgt: up(liMove.at(a), 1.2), lens: 22 }), { posSigmaSec: 0, dirSigmaSec: 0.16 }),
    },
    // 镜 7 攀墙被锁：监守者西南偏高平滑缓推，画左上黄叛攀北墙缺口踩落碎砖、画右监守者回头锁死起蓄音爆
    {
      name: '攀墙被锁',
      t0: LI_CUT1,
      t1: ROCKET_CUT,
      cam: dollyShot(LI_CUT1, ROCKET_CUT, { pos: G4(-871.6, -47.0, 218.8), tgt: lerpV(up(P2, 1.5), up(HL, 1.1), 0.48) as V3, lens: 18 }, { pos: G4(-871.3, -47.1, 218.5), tgt: lerpV(up(P2, 1.7), up(HL, 1.1), 0.45) as V3, lens: 19 }),
    },
    // 镜 8 火箭跳救场：南巷口低机位平滑跟升，爆山级迫击炮定向推冲环 + 45 m/s 破风锥掠巷直扑墙沿
    {
      name: '火箭跳救场',
      t0: ROCKET_CUT,
      t1: BOOM_CLOSE,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: smoothShot(
        ROCKET_CUT,
        BOOM_CLOSE,
        (a) => {
          const me = liuMove.at(softMax(a, t.rocket, 0.06));
          return { pos: add3(me, [3.6, -4.4, 2.5]), tgt: up(me, 0.9), lens: 18 };
        },
        { posSigmaSec: 0.13, posZSigmaSec: 0.15, dirSigmaSec: 0.12 },
      ),
    },
    // 镜 9 蓄力压迫：监守者胸口肋骨大张、碎石狂吸的近景压迫
    {
      name: '蓄力压迫',
      t0: BOOM_CLOSE,
      t1: t.rocketLand,
      cam: dollyShot(BOOM_CLOSE, t.rocketLand, { pos: boomCloseCam(3.4, 1.2), tgt: add3(boom.chestAt(BOOM_CLOSE), [0, 0, 0.2]), lens: 20 }, { pos: boomCloseCam(3.0, 1.2), tgt: add3(boom.chestAt(t.rocketLand), [0, 0, 0.2]), lens: 20 }),
    },
    // 镜 10 双人崩上墙：监守者西南贴地仰角广角，画左上刘心忠落到黄叛身旁毫秒不歇砸出第二发爆山炮把两人崩上北墙顶
    {
      name: '双人崩上墙',
      t0: t.rocketLand,
      t1: t.fire,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: smoothShot(
        t.rocketLand,
        t.fire,
        (a) => {
          const k = smootherstep01(win(a, t.blast, t.fire));
          return { pos: G4(-870.6, -50.0, 219.6), tgt: add3(lerpV(boom.chestAt(a), up(HL, 1.2), 0.5) as V3, [0, 0, 1.1 * k]), lens: 18 };
        },
        { posSigmaSec: 0, dirSigmaSec: 0.15 },
      ),
    },
    // 镜 11 爆山音爆：出手停顿 7 帧，宽大冷青声波管斜贯北墙缺口
    { name: '爆山音爆', t0: t.fire, t1: HIT_CUT, cam: () => ({ pos: G4(-879.0, -42.5, 214.5), tgt: lerpV(boomOrigin, boomTarget, 0.45) as V3, lens: 18 }) },
    // 镜 12 轰开北楼：爆山音爆贯通墙北整栋大楼南墙轰出巨型缺口
    {
      name: '轰开北楼',
      t0: HIT_CUT,
      t1: WALL_CUT,
      debrisCap: MOUNTAIN_DEBRIS_CAP,
      cam: dollyShot(HIT_CUT, WALL_CUT, { pos: G4(-872.44, -43.6, 206.0), tgt: G4(-871.6, -47.2, 199.4), lens: 22 }, { pos: G4(-872.48, -44.1, 204.9), tgt: G4(-871.7, -47.3, 199.4), lens: 24 }),
    },
    // 镜 13 墙顶屏息：监守者歪头听、北墙东段顶两人伏低屏息（精确对齐 handoffB3）
    {
      name: '墙顶屏息',
      t0: WALL_CUT,
      t1: 99,
      cam: dollyShot(WALL_CUT, endA, { pos: G4(-864.5, -49.8, 222.0), tgt: G4(-864.6, -46.6, 215.0), lens: 20 }, { pos: G4(-864.5, -49.55, 221.0), tgt: G4(-864.5, -46.2, 215.0), lens: 21 }),
    },
  ],
};
