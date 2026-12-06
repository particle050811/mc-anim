// 7-碎盾（转 3，第五轮 9.5 秒，分镜见 剧本.md 与交卷 09 / 07-0）：彻底删掉刘心忠三发追踪炮轰背、黄叛墙沿四支冷箭、李樱多垫两块羊毛与重复 woolGone！
// 全程严守第 9 条「谁都不主动打监守者」纯生死逃亡 + 第 7 条爆坑/爆墙/爆楼级破坏与 100–120 m/s 极限爆发观感：
// 监守者跳砸东侧空地（wardenSlam 爆坑级巨坑，黄叛 79 m/s 翻滚脱险）→ 听声 23.4 m/s 狂冲撞穿中东断墙（wallBreach 贯墙级破壁）截杀西逃的刘心忠 →
// 刘心忠无退路被迫立盾被一拳轰碎（终结档停 16 帧 + 反色帧）以 109 m/s 峰速撞断两根亭柱飞出废墟 → 李樱零新羊毛 86–92 m/s 爆发轻功西撤 →
// 黄叛沿北墙逃上缺口墙沿攀爬蹬碎砖石惊动监守者起蓄音爆 → 刘心忠连轰两记 103–114 m/s 超高速火箭跳（rocketBoost + WindConeFx + 5 槽残影 + mortarBig）把两人崩上北墙东段顶 →
// 爆楼级音爆（sonicTrench）轰穿墙缺口与墙北整栋大楼 → 墙根歪头听、墙顶屏息（精确对齐 handoffB3）。纯函数。
import { smoothRigSpline, softMin, type Cam, type SplineKey } from '@engine/core/机位.ts';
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
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { easeSeams } from '../动作/去跳.ts';
import { storyAt } from '../时钟.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import * as b9 from './09-借刀.ts';
import { clearFloor, endB3, flat, gaitTable, kneelSafe, runningPose, runSample, runSteps, settle, sprint, tremble, wardenFrameState, wardenStepsEnv } from './转-共用.ts';
import { actionTime, screenTime, type ArrowState, type Beat, type BlockPos, type BoomDef, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type ShieldState, type WardenState } from './类型.ts';

const key = '7-碎盾';
export const SEC = 9.3;
const b9End = b9.endA;
const W9 = b9.roarMove.end.p;
const HP9 = b9.huangPanAt(b9End).pose.loc as V3;
const LIU9 = b9.liuAt(b9End).pose.loc as V3;
const LI9 = b9.liYingAt(b9End).pose.loc as V3;
const HEAVY_DEBRIS_CAP = 0.22;

/** 爆发弧线：保持与原抛物弧完全一致的空间轨迹与安全弧顶（不撞洞顶、零穿模），用 1-(1-u)^power 压缩起爆段实现 80–120 m/s 瞬时峰速并自然急刹落定 */
const burstArcTimed = (p0: V3, p1: V3, t0: number, t1: number, apex: number, power = 2.0): MoveSeg => ({
  t0,
  t1,
  at: (t) => {
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const w = 1 - Math.pow(1 - u, power);
    const p = lerpV(p0, p1, w) as V3;
    return [p[0], p[1], p[2] + 4 * apex * w * (1 - w)];
  },
});

// ---------- 实测场地坐标（承接第 3 条交卷 03 → 精确对齐 handoffB3） ----------
const SLAM = G4(-848.5, -51.0, 222.0); // 跳砸目标：东侧开阔地，距第三声尖啸体 8.2m 安全
const HP_ROLL_TO = G4(-848.2, -51.0, 216.2); // 黄叛 79 m/s 贴地爆发翻滚脱险落点（避开东侧 -846,216 感测体与砸坑）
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
  hpRoll0: 0.74,
  hpRoll1: 0.9,
  hpSlideEnd: 1.12,
  hpRun2: 4.02, // 避过碎石浪后沿北墙根疾奔至墙缺口
  hpSlipBrick: 5.26, // 攀墙沿时脚蹬碎砖石滑落，惊动 5.6m 下的监守者
  liuRun0: 0.12,
  turnLiu0: 1.56,
  charge0: 1.84,
  shieldUp: 2.48,
  liLeave: 4.22, // 李樱零新羊毛趁乱爆发西撤
  wTurnHp: 5.36,
  boom: 5.7,
  fire: 7.4, // 精确 1.70s（34 刻原版音爆蓄力）
  liuUp: 4.95,
  liuRun2: 5.42,
  rocket: 6.32,
  rocketLand: 6.94, // 0.62s 爆发火箭跳（q=2.05），起爆瞬时峰速 113.6 m/s（水平 95.1 m/s）
  blast: 7.12, // 音爆出手前 0.28s 砸出第二发爆坑迫击炮
  topLand: 7.48, // 0.36s 爆发崩上北墙顶（q=2.46/2.65），起爆瞬时峰速 108.0 / 103.3 m/s
};

// ---------- 监守者：跳砸东侧 → 锁声 23.4 m/s 撞穿中东断墙 → 一拳碎盾 → 回跳 → 闻墙沿碎砖声转头蓄爆楼级音爆 → 听墙顶 ----------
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
// 停在离他 2.6 格：直拳最多够 2.7 格（库/生物/监守者招式.ts），拳头穿过护盾打到他本人（用户 12-05，3535：「手越过护盾打到本体击飞」；原来 3.15 格只够到盾面）
const P1 = add3(add3(L1, scale3(PUNCH_DIR, -2.6)), scale3([-PUNCH_DIR[1], PUNCH_DIR[0], 0], -0.4));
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
/** 拳头打到的地方：他胸口 */
const LIU_CHEST = add3(L1, [0, 0, 1.25]);
const punch = wardenPunch({ from: { p: P1, entityYaw: charge.end.entityYaw }, target: LIU_CHEST, startSec: charge.t1 - 0.03 });
/** 拳头穿过盾面那一点（盾心往下挪到胸口高） */
const FIST_ON_SHIELD = add3(LIU_CHEST, scale3(flat(shieldDir), 1.05));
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
// 直拳拉拳时左臂往前送的那一份（比 READY 的 −8° 更往前的部分）只留三成：盾面离它根只有 1.6 格，照招式往前甩 54°，
//   左拳 181～188 帧穿过还没裂的盾、伸到刘心忠脸前（看片 12-05：拳头穿过完好的盾）；留三成时左臂方盒离盾面最近 0.05 格。出拳的右手、裂碎的时刻不动
const PUNCH_OFF_ARM = 0.3;
const punchOffArm = (s: WardenState, a: number): WardenState => {
  const arm = s.layer?.left_arm?.rot;
  if (!arm || a < punch.t0 - 0.1 || a > strikeEv.sec || arm[0] >= -8) return s;
  return { ...s, layer: { ...s.layer, left_arm: { ...s.layer!.left_arm, rot: [-8 + (arm[0] + 8) * PUNCH_OFF_ARM, arm[1], arm[2]] } } };
};
export const wardenAt = (a: number): WardenState => {
  const s = punchOffArm(wardenFrameState(wardenMove, a, 10), a);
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
  // 拳头碰上盾面裂、下一帧碎，紧跟着打到他本人、他飞出去（拳不在盾面停）。直拳的 strike 是出拳姿势摆满那一刻，拳头早 1.5 帧就到他胸口（逐帧量过拳面位置）
  shieldCrack: strikeEv.sec - 3 / 60,
  shieldBreak: strikeEv.sec - 2 / 60,
  shatter: strikeEv.sec - 1.5 / 60,
};
// 刘心忠以 109.2 m/s 3D 爆发初速（水平 82.1 m/s）撞断两根亭柱飞出废墟，撞柱骤减后滑停
const KB_END = 19.8;
const KB_SEC = 0.82;
const KB_POW = 3.4;
const kbS = (a: number) => KB_END * (1 - Math.pow(1 - Math.min(1, Math.max(0, (a - tBase.shatter) / KB_SEC)), KB_POW));
const kbTimeAt = (s: number) => tBase.shatter + KB_SEC * (1 - Math.pow(1 - s / KB_END, 1 / KB_POW));
// 撞穿那一下：飞到离 (-874, -49..-48, 233) 那面幽匿墙最近的地方（他右手边 2.3 格，画面上就是撞上它，用户 12-05 第 12 条报的 4962）
const CRASH_S = 9.2;
const toWall: V3 = [-PUNCH_DIR[1], PUNCH_DIR[0], 0];
const t = {
  ...tBase,
  liuPillar: kbTimeAt(CRASH_S),
  liuLand: kbTimeAt(13.0),
  liuPillar2: kbTimeAt(15.5),
  liuStop: tBase.shatter + KB_SEC,
};

// ---------- 爆楼级音爆（tier: 'mountain' 档位，贯通北墙缺口与墙北整栋大楼） ----------
const boomOrigin = boom.chestAt(t.fire);
const boomDir = norm3(sub3(boomAim, boomOrigin));
const boomTarget = add3(boomOrigin, scale3(boomDir, (boomOrigin[1] - (240 - 198.5)) / -boomDir[1]));
const booms: BoomDef[] = [{ t: t.boom, fire: t.fire, origin: boomOrigin, target: boomTarget, tier: 'mountain', seed: 807 }];
const FIRE_HOLD = 7 / 60;
const BOOM_HIT = t.fire + dist3(boomOrigin, boomTarget) / 120 - FIRE_HOLD;

// 打击停顿总计 43 帧（0.7167s），endA = 9.30 - 43/60 = 8.5833s（碎盾那一顿压短 12 帧，段长跟着减，段尾动作秒不变）
const stops: HitStop[] = [
  { t: t.slam, hold: 10 / 60 },
  { t: t.ruin, hold: 6 / 60 },
  // 打中他本人那一下只顿 4 帧（用户 12-05，3535：原来拳停在盾面顿 16 帧，要力大砖飞）
  { t: t.shatter, hold: 4 / 60 },
  { t: t.liuPillar, hold: 6 / 60 },
  { t: t.blast, hold: 6 / 60 },
  { t: t.fire, hold: FIRE_HOLD },
  { t: BOOM_HIT, hold: 4 / 60 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);

// ---------- 跳砸巨坑心：放在双拳前方，既让双拳落进 4.2 格爆坑级巨坑边缘，又保证监守者站定脚点 S1 与黄叛滚落点全踩实心边沿 ----------
const F = flat(sub3(slamEv.p, landEv.p));
const CRATER = add3(slamEv.p, scale3(F, 3.2));
const env: EnvDef[] = [
  { kind: 'landing', t: takeoffEv.sec, at: takeoffEv.p, strength: 1.5, cracks: false, seed: 2001 },
  { kind: 'landing', t: landEv.sec, at: landEv.p, strength: 2.0, cracks: false, seed: 2002 },
  // 跳砸震地尘浪与压斜由 env 承接，爆坑级巨坑由 breaks 显式配置并收敛亮黄长条火花密度（避免 env tier:'mountain' 叠出 88 条粗黄长条盖住监守者，f=68-74）
  { kind: 'smash', t: slamEv.sec, at: CRATER, radius: 4.2, strength: 1.5, cracks: false, seed: 2003 },
  ...wardenStepsEnv(charge, 2004),
  // 23.4 m/s 贯墙级撞穿中东断墙
  ...charge.events.flatMap((e): EnvDef[] => (e.kind === 'ram' ? [{ kind: 'wall', t: e.sec, at: e.p, normal: scale3(e.dir, -1), velocity: scale3(e.dir, 23.4), width: 5.6, height: 4.6, penetrate: true, depth: 3.5, tier: 'mountain', seed: 2005, clip: () => false }] : [])),
];

// ---------- 黄叛：东逃惊望 → 79 m/s 爆发翻滚脱险 → 沿北墙根狂奔 → 攀北墙缺口墙沿蹬碎砖石（零射箭！）→ 108 m/s 双人火箭跳崩上北墙顶 ----------
const HP_PRE = G4(-847.4, -51.0, 221.6);
const hpStartStep: MoveSeg = { t0: t.hpStart, t1: t.hpRoll0, at: (x) => lerpV(HP9, HP_PRE, smoothstep01(win(x, t.hpStart, t.hpRoll0 - 0.18))) as V3 };
// 0.16s 爆发贴地翻滚避开砸拳（q=2.15，瞬时峰速 79.1 m/s）
const hpRoll = burstArcTimed(HP_PRE, HP_ROLL_TO, t.hpRoll0, t.hpRoll1, 0.55, 2.15);
const hpSlide: MoveSeg = { t0: t.hpRoll1, t1: t.hpSlideEnd, at: (x) => lerpV(HP_ROLL_TO, HP_SLIDE_TO, 1 - Math.pow(1 - win(x, t.hpRoll1, t.hpSlideEnd), 2)) as V3 };
const hpRun2 = sprint([HP_SLIDE_TO, G4(-855.5, -51.0, 215.5), G4(-861.0, -51.0, 215.5), LEDGE_FOOT], t.hpRun2, 27, 0.05, 0.08);
const hpLedge = hpRun2.t1 + 0.34;
const hpHop = arcMoveTimed(LEDGE_FOOT, HL, hpRun2.t1, hpLedge, 1.45);
// 0.36s 爆发崩上北墙顶（q=2.46，起爆峰速 108.0 m/s）
const hpBlast = burstArcTimed(HL, endB3.hp, t.blast, t.topLand, 2.7, 2.46);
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
const hpRun2S = runSample(hpRun2.at, gaitTable(hpRun2.at, hpRun2.t0, hpRun2.t1), undefined, { shortStanceSec: 3 / 60 });
const belly = { pitch: -86, headPitch: 62, legR: 6, legL: -10, kneeR: 0, kneeL: 0, armR: 160, armRRoll: -8, elbowR: 6, armL: 150, armLRoll: -10, elbowL: 10, ground: 0 };
const crouchAt = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '黄叛');
const rollYaw = yawFromTo(HP_PRE, HP_ROLL_TO);

const huangPanRaw = (a: number): HuangPanState => {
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
// 几段姿势接缝处缓过去（原来一帧换：起滚、滚完撑起、起跳上墙沿、攀扒回身、炸飞、团身，腿一帧甩 75～105°、胳膊 80～120°，姿势体检）。
//   落上墙沿、墙顶缓在落地前、落地前 2 帧缓完（脚离地还远时摆好；落地以后再缓，脚踩着地跟着腿一起滑）；落墙顶的赶在音爆出手那一顿前缓完
//   （停在半路，两条大腿一齐抬着、小腿垂着，定 7 帧像坐在空中）。炸飞那一下朝向也跟着缓（一下转 46°，脚还贴着地就拧着滑）
const LAND_LEAD = 2 / 60;
export const huangPanAt = easeSeams(huangPanRaw, [
  { t: t.hpRoll0 }, { t: t.hpSlideEnd + 0.1, dur: 0.1 }, { t: hpRun2.t0 }, { t: hpRun2.t1 }, { t: hpLedge, before: true, lead: LAND_LEAD }, { t: t.wTurnHp + 0.15, dur: 0.1 },
  { t: t.blast, yaw: true }, { t: t.blast + 0.2 }, { t: t.topLand, before: true, lead: t.topLand - t.fire, dur: 0.1 },
]);

// ---------- 刘心忠：零还手全速西逃（沿实测全通 z=223 走廊）→ 被迫立盾碎盾 109 m/s 撞穿亭子 → 爬起连轰两记 114 / 103 m/s 超高速火箭跳崩上北墙顶 ----------
// 过 (-861, 221..222) 断墙那一截往南让 0.35 格：原来身子擦着断墙南面 (-861, -51..-50, 222) 跑过去、墙没碎（撞了没碎清单 12-05）
const liuRun = sprint([LIU9, G4(-855.5, -51.0, 223.9), G4(-862.5, -51.0, 223.65), G4(-867.5, -51.0, 223.4), L1], t.liuRun0, 22, 0.05, 0.1);
// 撑地不到 3 帧就不屈膝缓冲、不蹬直（疾跑.ts 的 shortStanceSec，同 起-姿势.ts）：原来每一落步膝一帧折 40° 又弹回去（姿势体检）
const SHORT_STANCE = 3 / 60;
const liuRunS = runSample(liuRun.at, gaitTable(liuRun.at, liuRun.t0, liuRun.t1), undefined, { height: liuHeight, shortStanceSec: SHORT_STANCE });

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
const liuRun2S = runSample(liuRun2.at, gaitTable(liuRun2.at, liuRun2.t0, liuRun2.t1), undefined, { height: liuHeight, shortStanceSec: SHORT_STANCE });
// 第一发救场火箭跳：q=2.05 瞬时峰速 113.6 m/s（水平 95.1 m/s），弧顶 4.2m 绝不撞洞顶
const liuRocket = burstArcTimed(AS, LL, t.rocket, t.rocketLand, 4.2, 2.05);
// 第二发双人崩上墙：q=2.65 瞬时峰速 103.3 m/s，精准落定 endB3.liu
const liuBlast = burstArcTimed(LL, endB3.liu, t.blast + 0.01, t.topLand + 0.02, 2.5, 2.65);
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
  holdAt(endB3.liu, t.topLand + 0.02, SEC),
]);
const liuTrack = poseTrack([
  { t: liuRun.t1, pose: { ...poses.tense, pitch: -10 } },
  { t: t.shieldUp - 0.1, pose: { ...poses.tense, pitch: -8, armL: 46, elbowL: 44 }, ease: 'out' },
  { t: t.shieldUp + 0.1, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: t.shatter - 0.01, pose: { ...poses.shieldPush, pitch: -16 }, ease: 'linear' },
]);
const liuTopYaw = yawFromTo(endB3.liu, add3(endB3.liu, [-1, 0, 0]));
const liuCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw), '刘心忠');

const liuRaw = (a: number): LiuState => {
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
    // 翻到落地正好转满到 380°（= flail 的 20°），接下一段从 flail 缓成趴着不跳（原来转到 360° 再一帧跳回 20°，姿势体检）
    const pose = { ...placePose(poses.flail, p, kbYaw), pitch: 30 + 350 * win(a, t.shatter, t.liuLand), ground: 0 };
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
  if (a < t.topLand + 0.02) return { pose: clearFloor({ ...placePose(poses.tuck, p, yaw), ground: 0 }, '刘心忠', LL[2]), hurt: a < t.blast + 0.16, afterimage: 'highSpeed' };
  const up = smoothstep01(win(a, t.topLand + 0.02, t.topLand + 0.5));
  return { pose: { ...liuCrouch(endB3.liu, yaw, up), headPitch: -26 } };
};
// 同黄叛：起跑、跑到巷口站住、挨拳飞出去、趴着撑起、再跑、蹲下指脚下、两发火箭跳炸飞和团身，接缝处缓过去；两次落地缓在落地前。
//   两次跑停（巷口回身对着监守者、墙根转向火箭跳的方向）朝向也跟着 0.1 秒转过去：原来一帧转 128°、90°，腿缓过去以后脚贴着地，转那一帧脚跟着拧着滑（姿势体检 28、24 格/秒）
export const liuAt = easeSeams(liuRaw, [
  { t: liuRun.t0 }, { t: liuRun.t1, yaw: true, dur: 0.1 }, { t: t.shatter }, { t: t.liuStop }, { t: liuRun2.t0 }, { t: liuRun2.t1, yaw: true, dur: 0.1 },
  { t: t.rocket }, { t: t.rocket + 0.18 }, { t: t.rocketLand, before: true, lead: LAND_LEAD }, { t: t.rocketLand + 0.03 }, { t: t.blast + 0.01, yaw: true }, { t: t.topLand + 0.02, before: true, lead: t.topLand + 0.02 - t.fire, dur: 0.1 },
]);

// ---------- 箭：只保留 7-借刀 钉在胸口的那一支，彻底删除冷箭 ----------
const chestImpale = planImpale({ sec: -10, at: [0, 0, 0], dir: b9.chestPin.dir, strength: 0 });
const arrowsAt = (a: number): ArrowState[] => [b9.pinnedArrow(wardenMove.at(a), b9.chestPin, (x) => impaleArrowDir(chestImpale, x), a)];

// ---------- 护盾 ----------
const shieldAt = (a: number): ShieldState | undefined => {
  if (a < t.shieldUp || a >= t.shieldBreak + 0.02) return undefined;
  return { at: shieldAtP, dir: shieldDir, sec: a - t.shieldUp, fade: smoothstep01(win(a, t.shieldUp, t.shieldUp + 0.1)) };
};

// ---------- 李樱（男）：彻底零新羊毛！86–92 m/s 爆发轻功两连大跃趁乱西撤直奔 #240 ----------
const LI_MID = G4(-894.5, -51.0, 217.5); // 实心深板岩地面（不放新羊毛）
const LI_OUT = G4(-914.0, -43.5, 220.5);
const jump1 = burstArcTimed(LI9, LI_MID, t.liLeave, t.liLeave + 0.3, 1.5, 1.85); // 0.30s q=1.85，瞬时峰速 85.9 m/s
const jump2 = burstArcTimed(LI_MID, LI_OUT, jump1.t1 + 0.04, jump1.t1 + 0.48, 1.8, 1.65); // 0.44s q=1.65，瞬时峰速 92.3 m/s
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
      pose: clearFloor({ ...placePose(mixJoints(full(poses.airSpread), full(poses.leap), Math.sin(Math.PI * k)), p, yaw), ground: 0, pitch: -18 }, '李樱', LI_MID[2]),
      blade: sheathed,
      afterimage: 'highSpeed',
      hidden: seg === jump2 && k > 0.65,
    };
  }
  if (a >= jump2.t1) return { pose: placePose(rest, p), blade: sheathed, hidden: true };
  return { pose: liLand(p, yawFromTo(LI_MID, LI_OUT)), blade: sheathed, afterimage: 'highSpeed' };
};

// ---------- 爆坑/贯墙/爆楼级破坏、火箭跳定向推冲环与 80–120 m/s 破风锥（第 7 条底座接入） ----------
const cruise0 = charge.t0 + 0.08 + 0.12;
const cruise1 = charge.t1;
const onFloor = (p: V3): V3 => [p[0], p[1], S1[2]];
const chargeRoute = { from: onFloor(charge.at(cruise0).p), to: onFloor(charge.at(cruise1).p), t0: cruise0, t1: cruise1 };
const kbRoute = (s0: number, s1: number, radius: number, height: number) => ({ from: kbAt(s0), to: kbAt(s1), t0: kbTimeAt(s0), t1: kbTimeAt(s1), radius, height });
const rocket1Dir = norm3(sub3(liuRocket.at(t.rocket + 0.03), AS));
const rocket2Dir = norm3(sub3(hpBlast.at(t.blast + 0.03), HL));

const hits: HitEvent[] = [
  // 拳头穿过碎盾打在他胸口：轰飞（后面接撞穿亭柱、撞墙）
  { t: t.shatter, at: LIU_CHEST, kind: 'punch', strength: 2.4, dir: PUNCH_DIR },
  // 爆坑级跳砸双拳砸地（压低近景锤击火花防粗亮黄长条遮挡坑口与监守者，f=68-74）
  { t: t.slam, at: add3(slamEv.p, [0, 0, 0.3]), kind: 'hammer', strength: 2.4, dir: [0, 0, -1], look: { sparkScale: 0.16, light: { distance: 26, decaySec: 0.35 } } },
  // 23.4 m/s 贯墙级撞穿中东断墙（压低命中火花防粗亮黄长条盖死贯墙洞口，f=144-162）
  { t: ramEv.sec, at: ramEv.p, kind: 'wall', strength: 1.8, dir: ramEv.dir, look: { sparkScale: 0.32 } },
  // 109 m/s 爆发轰飞撞断亭子两根柱子与棚檐（头一下撞穿墙角，打中挪到墙上、下面 breaks 那个洞；火星收小，读的是墙碎不是冒金星）
  { t: t.liuPillar, at: add3(kbAt(CRASH_S), add3(scale3(toWall, 1.8), [0, 0, 0.9])), kind: 'wall', strength: 1.6, dir: PUNCH_DIR, look: { sparkScale: 0.35 } },
  { t: t.liuLand, at: add3(kbAt(KB_LAND), [0, 0, 0.2]), kind: 'land', strength: 1.1 },
  { t: t.liuPillar2, at: add3(kbAt(15.5), [0, 0, 0.4]), kind: 'wall', strength: 1.1, dir: PUNCH_DIR },
  // 第一发 113.6 m/s 超高速火箭跳（南巷口 AS）：mortarBig 爆坑 + 3 层定向气爆推冲环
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
      rocketBoost: { dir: rocket1Dir, radius: 6.6, rings: 3, style: 'rocket', intensity: 1.2 },
    },
  },
  { t: t.rocketLand, at: LL, kind: 'land', strength: 0.9 },
  // 第二发 108/103 m/s 火箭跳（北墙缺口墙沿）：crater 收在 3.2、verticalScale 0.5 保护上方 y=-46 北墙顶绝不悬空，叠加定向气爆推冲环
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
      rocketBoost: { dir: rocket2Dir, radius: 5.8, rings: 3, style: 'rocket', intensity: 1.15 },
    },
  },
  { t: t.topLand, at: endB3.hp, kind: 'land', strength: 0.9 },
  { t: t.topLand + 0.02, at: endB3.liu, kind: 'land', strength: 0.8 },
];

const breaks: BreakDef[] = [
  // 爆坑级跳砸巨坑（wardenSlam 预设保留完整大坑、成片飞石与坑沿翘块，仅把亮黄长条火花从 88 条 width 0.03 收窄至 20 条 width 0.015，免在 f=68-74 盖死监守者）
  {
    t: slamEv.sec,
    kind: 'sphere',
    center: [CRATER[0], CRATER[1], CRATER[2] - 0.5],
    radius: 4.2,
    verticalScale: 0.55,
    preset: 'wardenSlam',
    trails: { count: 20, dur: 0.34, color: [1, 0.82, 0.38], width: 0.015, fall: 1.1, includeDebris: true },
    seed: 1011,
  },
  // 23.4 m/s 贯墙级肩撞贯穿中东断墙（-861..-859, 221..222）与矮房墙角；收窄亮黄长条拖尾免与 env/chargeBreaks 叠成金网盖住洞口（f=144-162）
  {
    t: ramEv.sec,
    kind: 'sphere',
    center: G4(-860.0, -50.2, 221.6),
    radius: 3.0,
    preset: 'wallBreach',
    maxDebris: 180,
    chips: 420,
    particles: 900,
    trails: { count: 22, dur: 0.32, color: [1, 0.82, 0.38], width: 0.017, fall: 1.15, includeDebris: true },
    seed: 1014,
  },
  {
    ...chargeBreaks({ ...chargeRoute, radius: 1.3, height: 3.6 }, { seed: 1002, tier: 'mountain', breachRadius: 2.4, breachHeight: 4.2, maxDebris: 160, leadSec: 0.06 }),
    trails: { count: 14, dur: 0.28, color: [1, 0.82, 0.38], width: 0.015, fall: 1.2 },
  },
  // 疾冲急刹出拳时左臂扫过巷口那块幽匿催发体 (-866, -51, 224)（画面 ·175～178，32 格/秒），原来擦过去没碎（撞了没碎清单 12-05）：扫碎
  {
    t: actionTime(175 / 60, stops),
    kind: 'sphere',
    center: G4(-865.5, -50.5, 224.5),
    radius: 0.8,
    push: norm3(add3(PUNCH_DIR, [0, 0, 0.5])),
    maxDebris: 12,
    chips: 60,
    particles: 120,
    seed: 1017,
  },
  // 刘心忠 109 m/s 被轰飞撞上去的那一下撞穿（用户 12-05 第 12 条「撞了方块为什么不撞碎」，看片丙必改 6：原来 ·218 撞上只冒金色火星、墙完好，
  //   下一镜他却在一地碎石里滑）：他和那面墙中间炸出比身子大一圈的洞，墙角连他飞过的地方一起碎，碎块顺着他飞的方向往外喷，停顿那 6 帧里碎块照飞
  {
    t: t.liuPillar,
    kind: 'sphere',
    center: add3(kbAt(CRASH_S), add3(scale3(toWall, 1.2), [0, 0, 0.4])),
    radius: 2.1,
    push: norm3(add3(PUNCH_DIR, [0, 0, 0.35])),
    preset: 'wallBreach',
    maxDebris: 110,
    chips: 300,
    particles: 520,
    trails: { count: 10, dur: 0.26, color: [1, 0.82, 0.38], width: 0.014, fall: 1.2 },
    seed: 1016,
  },
  // 刘心忠 109 m/s 爆墙级连撞亭柱与半边棚檐
  { ...chargeBreaks(kbRoute(8.0, KB_LAND, 0.9, 2.6), { seed: 1003, tier: 'mountain', breachRadius: 1.8, breachHeight: 3.4, maxDebris: 90 }), chips: 220, particles: 450 },
  { ...chargeBreaks(kbRoute(KB_LAND, 16.3, 1.0, 2.8), { seed: 1013, tier: 'mountain', breachRadius: 1.6, breachHeight: 3.0, maxDebris: 70, leadSec: 0.08 }), chips: 160, particles: 320 },
  // 爆楼级音爆贯通墙北整栋大楼南墙轰出巨型缺口（sonicTrench 预设）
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

// 100–120 m/s 极限爆发观感（第 7 条 WindConeFx + 3D 速度流线 + 动能缎带）
const speedDashes: SpeedDashSpec[] = [
  // 黄叛 79 m/s 躲跳砸爆发贴地翻滚
  {
    t0: t.hpRoll0,
    t1: t.hpRoll1,
    posAt: (x) => add3(hpMove.at(x), [0, 0, 0.7]),
    style: 'wind',
    minSpeed: 22,
    fullSpeed: 76,
    cone: { radius: 1.15, length: 3.4, rings: 2, opacity: 0.72 },
    streaks: { count: 24, radiusRange: [0.8, 2.6], length: 0.95 },
    ribbon: { lengthSec: 0.1, width: 0.3 },
    seed: 1050,
  },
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
  // 刘心忠 109.2 m/s 被一拳轰飞穿亭
  {
    t0: t.shatter,
    t1: t.liuLand,
    posAt: (x) => add3(liuMove.at(x), [0, 0, 0.9]),
    style: 'knockback',
    minSpeed: 24,
    fullSpeed: 105,
    cone: { radius: 1.55, length: 5.0, rings: 3, opacity: 0.92 },
    streaks: { count: 40, radiusRange: [0.95, 3.5], length: 1.25 },
    ribbon: { lengthSec: 0.12, width: 0.45 },
    seed: 1052,
  },
  // 李樱零新羊毛 86–92 m/s 爆发轻功西撤
  {
    t0: jump1.t0,
    t1: jump2.t1 - 0.08,
    posAt: (x) => add3(liMove.at(x), [0, 0, 1.0]),
    style: 'wind',
    minSpeed: 22,
    fullSpeed: 88,
    cone: { radius: 1.35, length: 4.6, rings: 2, opacity: 0.86 },
    streaks: { count: 36, radiusRange: [0.9, 3.2], length: 1.15 },
    ribbon: { lengthSec: 0.12, width: 0.38 },
    seed: 1053,
  },
  // 刘心忠第一发 113.6 m/s 超高速火箭跳（南巷口爆冲掠巷救人）
  {
    t0: t.rocket,
    t1: t.rocketLand,
    posAt: (x) => add3(liuMove.at(x), [0, 0, 1.0]),
    style: 'rocket',
    minSpeed: 24,
    fullSpeed: 110,
    cone: { radius: 1.85, length: 6.2, rings: 3, opacity: 1.0 },
    streaks: { count: 48, radiusRange: [1.0, 4.4], length: 1.35 },
    ribbon: { lengthSec: 0.14, width: 0.5 },
    seed: 1054,
  },
  // 第二发 108 / 103 m/s 火箭跳把黄叛、刘心忠崩上北墙顶
  {
    t0: t.blast,
    t1: t.topLand,
    posAt: (x) => add3(hpMove.at(x), [0, 0, 1.0]),
    style: 'rocket',
    minSpeed: 22,
    fullSpeed: 104,
    cone: { radius: 1.6, length: 5.2, rings: 3, opacity: 0.95 },
    streaks: { count: 40, radiusRange: [1.0, 3.8], length: 1.2 },
    ribbon: { lengthSec: 0.12, width: 0.44 },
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
const PULL0 = t.shatter + 0.03;
const FIST_END = kbTimeAt(12.6);
// 均匀外弧带势样条：从盾前 62° 顺势匀绕至 95° 退拉，均匀分摊变焦与转角，消除 52.8° 折角、压平 16 帧碎盾后段角加速度并确保刘心忠穿亭 0 出画
const fistKeys: readonly SplineKey[] = [
  [PUNCH_CUT, { pos: fistCam(3.25, 1.5, 62), tgt: fistTgt, lens: 18.5 }],
  [PULL0, { pos: fistCam(4.05, 1.75, 74), tgt: lerpV(fistTgt, up(liuMove.at(PULL0), 0.9), 0.22) as V3, lens: 19.6 }],
  [lerp(PULL0, FIST_END, 0.5), { pos: fistCam(4.85, 1.98, 85), tgt: lerpV(fistTgt, up(liuMove.at(lerp(PULL0, FIST_END, 0.5)), 0.85), 0.62) as V3, lens: 20.8 }],
  [FIST_END, { pos: fistCam(5.5, 2.2, 95), tgt: lerpV(fistTgt, up(liuMove.at(FIST_END), 0.8), 0.78) as V3, lens: 21.8 }],
];
const fistShot = smoothShot(
  PUNCH_CUT,
  FIST_END,
  (a): Cam => smoothRigSpline(fistKeys, a, { startMode: 'moving', endMode: 'moving', tangentMode: 'monotone' }),
  { posSigmaSec: 0.2, posZSigmaSec: 0.22, dirSigmaSec: 0.22, lensSigmaSec: 0.22 },
);

const toHpFromW = flat(sub3(HL, P2));
const boomSide: V3 = [toHpFromW[1], -toHpFromW[0], 0];
const boomCloseCam = (d: number, h: number): V3 => add3(add3(P2, add3(scale3(toHpFromW, d), scale3(boomSide, -1.3))), [0, 0, h]);
const LI_CUT0 = t.liLeave + 0.04;
// 提前至 jump2 隐藏帧（k=0.65，a=4.846）之前切镜 7，消灭镜 6 末 5 帧李樱已隐身导致的黑雾空镜
const LI_CUT1 = jump2.t1 - 0.16;
const ROCKET_CUT = t.rocket - 0.12;
const BOOM_CLOSE = lerp(t.rocket, t.rocketLand, 0.56);
// 打击停顿期间 actionTime 因浮点减法落在 7.3999999999999995 < 7.40；镜 11 起点前挪 1e-4 让 7 帧停顿完整落进爆楼音爆发射镜，
// 终点放宽至 t.fire + 0.025（仍在 BOOM_HIT 7.441 前 1 帧切入镜 12 轰开北楼），彻底消除 lf=495 单帧闪屏鬼影切镜
const FIRE_CUT = t.fire - 1e-4;
const HIT_CUT = t.fire + 0.025;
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
    // 裂纹从拳头砸中盾面那一点往外裂、画在盾上（护盾裂纹.ts），不出整屏裂纹叠层（用户 12-05，3542：「裂纹长在了画面上而不是护盾上」）
    { t: t.shieldCrack, at: FIST_ON_SHIELD, kind: 'fist', dir: PUNCH_DIR, strength: 2.0, shatter: false, look: { uncapped: true, cracks: false } },
    { t: t.shieldBreak, at: FIST_ON_SHIELD, kind: 'fist', dir: PUNCH_DIR, strength: 2.8, shatter: true, look: { uncapped: true, cracks: false, invertFrames: ['invert', 'threshold', 'threshold'] }, shards: { fine: 2.2, speed: 1.6, glow: 1, solid: 0.5, life: 1.5, drag: 4 } },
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
    // 镜 2 爆坑跳砸：落点西南侧贴地 16mm 广角平滑微拉，带出黄叛 79 m/s 爆发翻滚脱险与爆坑级巨坑
    {
      name: '爆坑跳砸',
      t0: LEAP_CUT,
      t1: CHARGE_CUT,
      debrisCap: HEAVY_DEBRIS_CAP,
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
    // 镜 3 锁声疾冲：中场南侧带势云台大圆横移，拍监守者 23.4 m/s 锁声拧身压肩贯墙撞穿中东断墙直扑巷口刘心忠（消除撞墙顿挫偏航反号）
    {
      name: '锁声疾冲',
      t0: CHARGE_CUT,
      t1: PUNCH_CUT,
      debrisCap: HEAVY_DEBRIS_CAP,
      cam: glideShot(
        CHARGE_CUT,
        PUNCH_CUT,
        { pos: G4(-854.8, -49.2, 227.8), tgt: add3(up(wardenPos(CHARGE_CUT), 1.5), scale3(chargeDir, 0.8)), lens: 24 },
        { pos: G4(-860.6, -49.2, 227.8), tgt: add3(up(wardenPos(PUNCH_CUT), 1.5), scale3(chargeDir, 0.8)), lens: 24 },
        0.2,
      ),
    },
    // 镜 4 被迫碎盾·穿亭：盾前 62° → 顺滑绕至 95° 退拉跟飞，记录终结档 16 帧碎盾反色与 109 m/s 撞断亭柱
    { name: '被迫碎盾·穿亭', t0: PUNCH_CUT, t1: kbTimeAt(12.6), debrisCap: HEAVY_DEBRIS_CAP, cam: fistShot },
    // 镜 5 滑出废墟：无顶南巷开阔位平缓摇跟（避开亭檐前景挡屏），刘心忠撞断第二根柱根跌出废墟咳喘爬起
    {
      name: '滑出废墟',
      t0: kbTimeAt(12.6),
      t1: LI_CUT0,
      debrisCap: HEAVY_DEBRIS_CAP,
      cam: smoothShot(kbTimeAt(12.6), LI_CUT0, (a) => ({ pos: G4(-875.0, -48.2, 239.6), tgt: up(liuMove.at(a), 0.6), lens: 20 }), { posSigmaSec: 0, dirSigmaSec: 0.14 }),
    },
    // 镜 6 李樱趁乱西撤：东偏南偏高广角带势跟移追拍 + 缓推焦，全程稳锁 86–92 m/s 两连轻功西撤破风掠向 #240（全镜偏轴 ≤13° 零出画、消除近距贴脸 6,760°/s² 尖峰）
    {
      name: '李樱趁乱西撤',
      t0: LI_CUT0,
      t1: LI_CUT1,
      cam: glideShot(
        LI_CUT0,
        LI_CUT1,
        { pos: G4(-880.0, -46.0, 223.0), tgt: up(liMove.at(LI_CUT0 + 0.03), 1.2), lens: 20 },
        { pos: G4(-886.0, -45.5, 223.5), tgt: up(liMove.at(LI_CUT1 - 0.1), 1.2), lens: 23 },
        0.12,
      ),
    },
    // 镜 7 攀墙被锁：监守者西南偏高平滑缓推，画左上黄叛攀北墙缺口踩落碎砖、画右监守者回头锁死起蓄音爆
    {
      name: '攀墙被锁',
      t0: LI_CUT1,
      t1: ROCKET_CUT,
      cam: dollyShot(LI_CUT1, ROCKET_CUT, { pos: G4(-871.6, -47.0, 218.8), tgt: lerpV(up(P2, 1.5), up(HL, 1.1), 0.48) as V3, lens: 18 }, { pos: G4(-871.3, -47.1, 218.5), tgt: lerpV(up(P2, 1.7), up(HL, 1.1), 0.45) as V3, lens: 19 }),
    },
    // 镜 8 火箭跳救场：南巷口低机位带势平滑斜升，稳跟 113.6 m/s 爆坑迫击炮定向推冲环掠巷直扑墙沿（消除瞬时爆射 394 m/s² 机位加速尖峰）
    {
      name: '火箭跳救场',
      t0: ROCKET_CUT,
      t1: BOOM_CLOSE,
      debrisCap: HEAVY_DEBRIS_CAP,
      cam: glideShot(
        ROCKET_CUT,
        BOOM_CLOSE,
        { pos: add3(liuMove.at(t.rocket), [4.0, -5.0, 2.7]), tgt: up(liuMove.at(t.rocket), 0.9), lens: 17 },
        { pos: add3(liuMove.at(BOOM_CLOSE), [4.0, -5.0, 2.7]), tgt: up(liuMove.at(BOOM_CLOSE), 0.9), lens: 17 },
        0.25,
      ),
    },
    // 镜 9 蓄力压迫：监守者胸口肋骨大张、碎石狂吸的近景压迫
    {
      name: '蓄力压迫',
      t0: BOOM_CLOSE,
      t1: t.rocketLand,
      cam: dollyShot(BOOM_CLOSE, t.rocketLand, { pos: boomCloseCam(3.4, 1.2), tgt: add3(boom.chestAt(BOOM_CLOSE), [0, 0, 0.2]), lens: 20 }, { pos: boomCloseCam(3.0, 1.2), tgt: add3(boom.chestAt(t.rocketLand), [0, 0, 0.2]), lens: 20 }),
    },
    // 镜 10 双人崩上墙：监守者西南贴地仰角广角，画左上刘心忠落到黄叛身旁毫秒不歇砸出第二发爆坑炮以 108/103 m/s 崩上北墙顶
    {
      name: '双人崩上墙',
      t0: t.rocketLand,
      t1: FIRE_CUT,
      debrisCap: HEAVY_DEBRIS_CAP,
      cam: smoothShot(
        t.rocketLand,
        FIRE_CUT,
        (a) => {
          const k = smootherstep01(win(a, t.blast, t.fire));
          return { pos: G4(-870.6, -50.0, 219.6), tgt: add3(lerpV(boom.chestAt(a), up(HL, 1.2), 0.5) as V3, [0, 0, 1.3 * k]), lens: 18 };
        },
        { posSigmaSec: 0, dirSigmaSec: 0.14 },
      ),
    },
    // 镜 11 爆楼音爆：出手停顿 7 帧完整落在本镜（lf=488..496），宽大冷青声波管斜贯北墙缺口、零单帧闪屏
    { name: '爆楼音爆', t0: FIRE_CUT, t1: HIT_CUT, cam: () => ({ pos: G4(-879.0, -42.5, 214.5), tgt: lerpV(boomOrigin, boomTarget, 0.45) as V3, lens: 18 }) },
    // 镜 12 轰开北楼：爆楼级音爆贯通墙北整栋大楼南墙轰出巨型缺口
    {
      name: '轰开北楼',
      t0: HIT_CUT,
      t1: WALL_CUT,
      debrisCap: HEAVY_DEBRIS_CAP,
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
