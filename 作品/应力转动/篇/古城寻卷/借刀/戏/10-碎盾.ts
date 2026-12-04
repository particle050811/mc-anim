// 7-碎盾（转 3，第三版）：监守者打追兵，乱、狠，没有台词。场子东北角北墙根下那条通道（z 215～220）、它南边的空地、西南的亭子（x −882～−872 的一层高台、柱子、顶）、亭子东边那条南北的巷子。
//   黄叛往东窜，它蹲身跳起十格多追过去，双拳砸在他刚才站的地方（坑在拳头底下、它脚前）；黄叛贴地扑开。刘心忠在巷口甩出三发追踪炮拐着弯砸在它背上，它几乎没晃，
//   转身 18 米/秒冲他，一路撞穿断墙，一拳打碎他刚立起的护盾，把他打飞：翻滚着撞穿亭子两根柱子、滑出亭子南边。李樱趁乱从羊毛上跳走往西。
//   黄叛绕到北墙缺口东头的墙沿（脚底 −49，头上没顶）往它背上连射，它转身蓄音爆；刘心忠跑到巷子南口炸自己，顺着巷子扑到黄叛身边，往两人脚下砸一炮把两人崩上北墙顶；
//   音爆从墙沿轰过去，在墙缺口和墙北那栋楼上轰出一条沟。跟剧本不一样（场地定的）：刘心忠撞穿的「屋子」是亭子的柱子；音爆轰穿的是北墙和墙北那栋楼。纯函数。
import { smoothPoint, softMax, softMin, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { wardenChain, type WardenEvent, type WardenMove, type WardenMoveFrame } from '@库/生物/监守者动作.ts';
import { wardenSprint } from '@库/生物/监守者疾冲.ts';
import { wardenLeap, wardenListen, wardenPunch, wardenSonicBoom, wardenStagger, wardenTurn } from '@库/生物/监守者招式.ts';
import { impaleArrowDir, planImpale } from '@库/特效/交锋.ts';
import { homingVolley, pathBlast } from '@库/特效/追踪弹道.ts';
import { dustColors, dustJet } from '@库/特效/烟尘计划.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose, liuHeight } from '../../../../角色/追兵姿势.ts';
import { mixPose } from '../../古城戏台/古城戏.ts';
import { chargeBreaks } from '../动作/开路.ts';
import { add3, arcMoveTimed, bump, dist3, holdAt, lerpV, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import { full, lobCast, placePose, poses, sheathed } from '../动作/姿势库.ts';
import * as b9 from './09-借刀.ts';
import { bowTip } from './风矢.ts';
import { bodyPinAt, clearFloor, endB3, flat, forwardOf, gaitTable, kneelSafe, pinToBody, rightOf, runningPose, runSample, runSteps, settle, sprint, tremble, wardenFrameState, wardenStepsEnv, type BodyPin } from './转-共用.ts';
import { actionTime, screenTime, type ArrowState, type Beat, type BlockPos, type BoomDef, type BreakDef, type EnvDef, type HitEvent, type HitStop, type HuangPanState, type LiuState, type LiYingState, type ScreenFx, type ShieldState, type WardenState } from './类型.ts';

const key = '7-碎盾';
export const SEC = 11;
const b9End = b9.endA;
const W9 = b9.roarMove.end.p; // 吼完站的地方（脚底）
const HP9 = b9.huangPanAt(b9End).pose.loc as V3;
const LIU9 = b9.liuAt(b9End).pose.loc as V3;
const LI9 = b9.liYingAt(b9End).pose.loc as V3;
const deg = 180 / Math.PI;

// ---------- 地方（游戏坐标量的，见文件头） ----------
const SLAM = G4(-851.76, -51, 219.08); // 跳砸两拳砸的地方：黄叛刚才站的地方
const L1 = G4(-868.6, -51, 225.4); // 刘心忠立盾的地方（巷口）
const HL = G4(-867.5, -49, 212.1); // 北墙缺口东头的墙沿（羊毛上，脚底 −49，头上没顶），黄叛往它背上射的地方
const LL = G4(-866.5, -49, 211.6); // 刘心忠扑到黄叛身边
const AS = G4(-868.5, -51, 240.3); // 巷子南口：刘心忠在这炸自己，顺着巷子往北扑（巷子 x −869～−868 一路到北墙都没有顶）

// ---------- 时刻（动作秒） ----------
const T0 = {
  hpRun: 0.06, hpDive: 0.98, hpDiveEnd: 1.2, hpSlideEnd: 1.46, hpUp: 1.8, hpRun2: 2.62,
  lob: 1.86,
  turn0: 2.56, charge0: 2.85, shieldUp: 3.05,
  liLeave: 4.72,
  arrowRel: [5.78, 6.03, 6.28, 6.53],
  wTurnHp: 6.62, boom: 7.0, fire: 8.7,
  liuUp: 5.85, liuRun: 6.35, rocket: 7.3, rocketLand: 8.3, blast: 8.45, topLand: 9.12,
};

// ---------- 监守者（库/生物/监守者招式.ts、监守者疾冲.ts） ----------
// 吼（接 7-借刀，同一个吼叫换到这段的钟上）→ 跳扑砸地（蹲 0.2 秒、跳 10.5 格高、双拳砸在黄叛刚才站的地方）→ 三发炮砸在背上几乎没晃（被炸，力度 0.3）→ 转身甩头对着刘心忠
// → 18 米/秒疾冲、压低右肩撞穿断墙（bumps 一磕）→ 冲到跟前急刹、一拳打在盾上 → 歪头听他滑出去 → 冷箭扎背一顿 → 转身对着墙沿上的黄叛 → 蓄音爆 1.7 秒出手
// → 重步跑到北墙根下滑停 → 抬头看墙顶
const roar10: WardenMove = { ...b9.roarMove, t0: b9.roarMove.t0 - b9End, t1: b9.roarMove.t1 - b9End, at: (x: number) => b9.roarMove.at(x + b9End), events: [], keys: [] };
const leap = wardenLeap({ from: b9.roarMove.end, to: SLAM, startSec: 0.05, apex: 10.5, gravity: 85, crouchSec: 0.2 });
const evOf = <K extends WardenEvent['kind']>(m: WardenMove, kind: K) => m.events.find((e) => e.kind === kind) as Extract<WardenEvent, { kind: K }>;
const slamEv = evOf(leap, 'slam');
const landEv = evOf(leap, 'land');
const takeoffEv = evOf(leap, 'takeoff');
const S1 = leap.end.p; // 落地起身后站的地方

// 追踪迫击炮（库/特效/追踪弹道.ts）：三发从杖头散开再拐着弯咬上它的背（接：投射物：画面照路径画苦力怕头、烟带、绿光）。
// 刘心忠这时站在巷口对着它；目标是它背上那一点（跳扑站定以后它不动）；三发都要打中，打中时刻就是它挨炮晃那一下
const liuFaceLob = yawFromTo(L1, S1);
const staffTip0 = add3(L1, add3(scale3(forwardOf(liuFaceLob), 0.9), add3(scale3(rightOf(liuFaceLob), 0.35), [0, 0, 1.55])));
const backAt = (f: WardenMoveFrame) => bodyPinAt(f, { p: [0, -4, 7.5], dir: [0, 0, 1] }).p;
const volley = homingVolley({
  from: staffTip0,
  launchSec: T0.lob,
  target: () => backAt(leap.at(leap.t1)),
  // 它离杖头只有 16 米，默认的 50 米/秒、200°/秒拐不回来（散开就失锁）：放慢一点、拐得急一点，三发都咬得上
  count: 3, fanDeg: 160, spreadDeg: 30, elevDeg: 28, intervalSec: 0.07, speed: 40, maxTurnDegPerSec: 700, navGain: 5, armSec: 0.08, groundZ: S1[2], seed: 31,
});
const MORTAR_HITS = volley.map((p) => p.end.sec);
const mortarBlasts = volley.flatMap((p) => pathBlast(p) ?? []);
const mortarHit = wardenStagger({ from: leap.end, startSec: MORTAR_HITS[0]!, kind: 'blast', source: mortarBlasts[0]?.at ?? staffTip0, strength: 0.3 });
const W1 = mortarHit.end.p; // 挨炮往前滑了一点
const turnLiu = wardenTurn({ from: mortarHit.end, startSec: T0.turn0, lookAt: L1, sec: 0.3 });
// 一拳往西南（打飞他那条线照第二版逐格量过的：穿亭子两根柱子、滑出台南边）；巷口东北角是一座矮房（x −866～−864、z 224～228），
// 它只能从北边（z 222～223 那条空地）冲过来，在巷口东北 3.15 处急刹（离盾心 2.1，拳面正好够得着，不用往前垫）
const PUNCH_DIR = flat(sub3(L1, G4(-867.26, -51, 224.06)));
// 再往西北让 0.4（巷口东北角那只催发体 (−866, −51, 224) 离它出拳时护在前面的左臂太近）
const P1 = add3(add3(L1, scale3(PUNCH_DIR, -3.15)), scale3([-PUNCH_DIR[1], PUNCH_DIR[0], 0], -0.4));
const shieldDir = norm3(sub3(add3(P1, [0, 0, 1.8]), add3(L1, [0, 0, 1.6])));
const shieldAtP = add3(add3(L1, scale3(flat(shieldDir), 1.05)), [0, 0, 1.45]);
// 断墙 (−861～−859, 221～222)：冲的方向上从起点量到墙东面（x −858）、最西那截的西面（x −860），肩头在根前 0.9
const chargeDir = flat(sub3(P1, W1));
const alongToX = (x: number) => (x + 720 - W1[0]) / chargeDir[0];
const sprintOpts = { path: [W1, P1], startSec: T0.charge0, speed: 18, accelSec: 0.15, windupSec: 0.1 };
const timeAtDist = (m: WardenMove, d: number) => {
  let lo = m.t0, hi = m.t1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (Math.hypot(m.at(mid).p[0] - W1[0], m.at(mid).p[1] - W1[1]) < d) lo = mid;
    else hi = mid;
  }
  return hi;
};
const ruinT = timeAtDist(wardenSprint(sprintOpts), alongToX(-858) - 0.9);
const charge = wardenSprint({ ...sprintOpts, lookAt: shieldAtP, shoulder: { from: ruinT - 0.12, to: ruinT + 0.14, side: 'right' }, bumps: [{ sec: ruinT, slow: 0.25, dur: 0.12 }] });
// 疾冲 'run' 到头还是全速：接直拳那一下就钉住（急刹），拉拳 0.18 秒、0.07 秒打到
const punch = wardenPunch({ from: { p: P1, entityYaw: charge.end.entityYaw }, target: shieldAtP, startSec: charge.t1 - 0.03 });
const strikeEv = evOf(punch, 'strike');
// 打完往后一跳（朝向不变）落到墙沿东南、第四声感测体 (−868, −51, 218) 东北 1.4 格，在这转身对着墙沿上的黄叛蓄音爆（再近，转身、蓄力时甩开的左臂扫进感测体）。
// 出手冲一步，站在交接点 handoffB3 东边 1.4 格，7-趁乱取卷 里走过去。不从交接点正南打：那样转身前它面朝西南站在感测体北边，左臂扫进感测体；
// 从西南、正南更远处打，沟会挖过交接点。一跳从第二版 6-拆恼鬼 炸的坑（x −871～−867、z 219～223）东边掠过
const P2 = G4(-865.8, -51, 217.2);
// 跳完站定的地方比给的落点偏一点（落地缓冲那一步）：先按 P2 跳一次量出偏多少，落点反着挪回去
const hopTo = (to: V3) => wardenLeap({ from: punch.end, to, startSec: punch.t1 - 0.12, slam: false, face: 'keep', apex: 1.2, crouchSec: 0.12 });
const hopBack = hopTo(sub3(scale3(P2, 2), hopTo(P2).end.p));
const listenLiu = wardenListen({ from: hopBack.end, startSec: hopBack.t1 - 0.05, source: add3(L1, scale3(PUNCH_DIR, 16)), sec: 1.3 });
const arrowHitStagger = wardenStagger({ from: hopBack.end, startSec: T0.arrowRel[0]! + 0.2, kind: 'arrow', source: HL, strength: 0.6 });
const turnHp = wardenTurn({ from: hopBack.end, startSec: T0.wTurnHp, lookAt: HL, sec: 0.32 });
const hpChestAtFire = add3(HL, [0, 0, 1.4]);
const boom = wardenSonicBoom({ from: turnHp.end, target: hpChestAtFire, startSec: T0.boom, fireSec: T0.fire });
// 音爆以后不追：它前面就是自己轰出来的沟（音爆.ts 从它面前 3 格起沿地挖到北边那栋楼），歪头听墙顶上那两人的动静
const topMid = lerpV(endB3.hp, endB3.liu, 0.5) as V3;
const listenTop = wardenListen({ from: boom.end, startSec: boom.t1 - 0.15, source: topMid, sec: SEC - boom.t1 + 0.3 });
export const wardenMove = wardenChain([roar10, leap, mortarHit, turnLiu, charge, punch, hopBack, listenLiu, arrowHitStagger, turnHp, boom, listenTop], 0.1);
// 挨炮：每一发打中都从那一刻起变红 0.5 秒（原版 hurtTime 10 刻），不跟着招式链走（第一发的受击演 0.09 秒就被转身接走，后两发没变红，看片丙 M3）
const mortarHurt = (a: number) => MORTAR_HITS.some((h) => a >= h && a < h + 0.5);
export const wardenAt = (a: number): WardenState => {
  const s = wardenFrameState(wardenMove, a, 10);
  return mortarHurt(a) ? { ...s, hurt: 1 } : s;
};
const wardenPos = (a: number): V3 => wardenMove.at(a).p;

const tBase = {
  ...T0,
  jump: takeoffEv.sec,
  slam: slamEv.sec,
  ruin: ruinT,
  // 冲撞胶囊（下面 chargeBreaks，比脚前 2.5 米）走到断墙最西那截才碎：镜头切到正面要等它碎了
  ruinCut: timeAtDist(charge, alongToX(-860) - 2.5),
  punch: strikeEv.sec,
  // 拳面贴上盾那一下定住（打击停顿），裂纹在定格里爬满整面；停完那一下才整面碎、刘心忠才飞（动作秒晚一毫秒，画面上晚一整个停顿）
  shatter: strikeEv.sec + 0.001,
};
// 刘心忠被打飞：沿出拳方向（离巷口 s 米）先飞、落在亭子高台上滑、从南边掉下来滑到 LS。s 随时间按 1 − (1 − x)^2.2 衰减，起速 32 米/秒
const KB_END = 19.8;
const KB_SEC = 1.35;
const kbS = (a: number) => KB_END * (1 - Math.pow(1 - Math.min(1, Math.max(0, (a - tBase.shatter) / KB_SEC)), 2.2));
const kbTimeAt = (s: number) => tBase.shatter + KB_SEC * (1 - Math.pow(1 - s / KB_END, 1 / 2.2));
const t = {
  ...tBase,
  liuPillar: kbTimeAt(10.6), // 亭子柱子 (−877, 233)
  liuLand: kbTimeAt(13.0),
  liuPillar2: kbTimeAt(15.5), // 柱子 (−880, 236) 根上
  liuStop: tBase.shatter + KB_SEC,
};
// ---------- 音爆 ----------
// 胸口跟着蓄力往后仰、出手往前顶（wardenSonicBoom 的 chestAt）；打到北边那栋楼的南墙（z ≈ 198.5），沟由 音爆.ts 自带（沿地一条、打到点一条）
// 管子贴着墙沿（他刚才脚下）轰过去：两人已经被刘心忠那一炮崩起来，管子从他们脚底下过去，打进墙北那栋楼南墙的上半截、轰出一个口子。
// 原来照他胸口那么高打，往上斜 30°，过了那栋楼的楼顶还高 5 格，打到点在半空、什么也没碎（看片丙复看 S-B）
const boomAim = add3(HL, [0, 0, 0.1]);
const boomOrigin = boom.chestAt(t.fire);
const boomDir = norm3(sub3(boomAim, boomOrigin));
const boomTarget = add3(boomOrigin, scale3(boomDir, (boomOrigin[1] - (240 - 198.5)) / -boomDir[1]));
const booms: BoomDef[] = [{ t: t.boom, fire: t.fire, origin: boomOrigin, target: boomTarget, seed: 807 }];
// 出手停 7 帧（管子在停的这几帧里飞过去八成），停完切到打到点近景（轰开，头两帧管子从画右扎过来）；管子扎进楼那一刻再停 6 帧，灯、碎块、尘在定住的画面里炸开。
// 原来出手停 10 帧、管子在停顿里就打到了，切到近景时打到那一下已经过去，没有停顿（看片丙三看 中1）。管子飞多久按波前 120 格/秒（音爆过程计划的默认）
const FIRE_HOLD = 7 / 60;
const BOOM_HIT = t.fire + dist3(boomOrigin, boomTarget) / 120 - FIRE_HOLD;

// 打击停顿按档（打击.ts：轻 3、中 6、重 10、终结 16 帧）：跳砸重、撞墙中、一拳碎盾是全场的终结那一下、撞柱子中、脚下那一炮中、音爆出手 7 帧 + 打到 6 帧
const stops: HitStop[] = [
  { t: t.slam, hold: 10 / 60 },
  { t: t.ruin, hold: 6 / 60 },
  { t: t.punch, hold: 16 / 60 },
  { t: t.liuPillar, hold: 6 / 60 },
  { t: t.blast, hold: 6 / 60 },
  { t: t.fire, hold: FIRE_HOLD },
  { t: BOOM_HIT, hold: 6 / 60 },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
// 跳扑、疾冲、肩撞、跑到墙根的环境交互（类型.ts 的 EnvDef）：蹬地、重落地、砸地（坑在拳头前面，后沿到不了它脚下）、每一步压个浅坑、撞墙
const F = flat(sub3(slamEv.p, landEv.p));
/** 坑心（拳头前 0.86：坑的后沿到不了它脚下） */
const CRATER = add3(slamEv.p, scale3(F, 0.86));
const env: EnvDef[] = [
  // 蹬地：十格多高的一跳，蹬起一圈尘（原来 0.8 只起一点，看片丙 M7）
  { kind: 'landing', t: takeoffEv.sec, at: takeoffEv.p, strength: 1.5, seed: 2001 },
  { kind: 'landing', t: landEv.sec, at: landEv.p, strength: 2, seed: 2002 },
  { kind: 'smash', t: slamEv.sec, at: CRATER, radius: 3.5, strength: 1.25, seed: 2003 },
  ...wardenStepsEnv(charge, 2004),
  // 撞断墙：这截断墙整截被下面 1014 那个碎球炸掉，墙上的裂纹没处贴（原来一大丛裂纹浮在半空、伸到墙顶以上的黑天里，看片丙 M5）
  ...charge.events.flatMap((e): EnvDef[] => (e.kind === 'ram' ? [{ kind: 'wall', t: e.sec, at: e.p, normal: scale3(e.dir, -1), velocity: scale3(e.dir, 18), width: 1.6, height: 2.2, penetrate: true, depth: 1.2, seed: 2005, clip: () => false }] : [])),
];

// ---------- 黄叛：往东窜 → 刹住回头 → 贴地扑开、滑 → 撑起来蹲着搭箭 → 绕到北墙根往西窜 → 跳上墙沿 → 连射 → 僵 → 被崩上墙顶 ----------
const R1 = G4(-853.0, -51, 217.8);
const D1 = G4(-847.6, -51, 222.9);
const diveDir = flat(sub3(D1, R1));
const D2 = add3(D1, scale3(diveDir, 1.6));
const hpDash = sprint([HP9, lerpV(HP9, R1, 0.5) as V3, R1], t.hpRun, 30, 0.05, 0.1);
const hpDive = arcMoveTimed(R1, D1, t.hpDive, t.hpDiveEnd, 0.5);
const hpSlide: MoveSeg = { t0: t.hpDiveEnd, t1: t.hpSlideEnd, at: (x) => lerpV(D1, D2, 1 - Math.pow(1 - win(x, t.hpDiveEnd, t.hpSlideEnd), 2)) as V3 };
const LEDGE_FOOT = G4(-864.9, -51, 215.7);
// 绕开砸坑（坑心 CRATER，半径 1.6 ± 0.8）的东边、北边，贴着北墙根往西
const hpRun2 = sprint([D2, G4(-848.6, -51, 220.6), G4(-849.6, -51, 215.7), G4(-856.0, -51, 215.6), LEDGE_FOOT], t.hpRun2, 27, 0.05, 0.08);
const hpLedge = hpRun2.t1 + 0.36;
const hpHop = arcMoveTimed(LEDGE_FOOT, HL, hpRun2.t1, hpLedge, 1.4);
const hpBlast = arcMoveTimed(HL, endB3.hp, t.blast, t.topLand, 2.6);
const hpMove = moveTrack([holdAt(HP9, 0, t.hpRun), hpDash, holdAt(R1, hpDash.t1, t.hpDive), hpDive, hpSlide, holdAt(D2, t.hpSlideEnd, hpRun2.t0), hpRun2, hpHop, holdAt(HL, hpLedge, t.blast), hpBlast, holdAt(endB3.hp, t.topLand, SEC)]);
const hpRun1S = runSample(hpDash.at, gaitTable(hpDash.at, hpDash.t0, hpDash.t1));
const hpRun2S = runSample(hpRun2.at, gaitTable(hpRun2.at, hpRun2.t0, hpRun2.t1));
const aimP = (k: number) => add3(P2, [0, 0, 1.5 + 0.12 * k]);
const hpAimYaw = yawFromTo(HL, P2);
const hpAimPitch = Math.atan2(aimP(0)[2] - (HL[2] + 1.55), Math.hypot(P2[0] - HL[0], P2[1] - HL[1])) * deg;
// 贴地扑：身子放平、两手往前伸
const belly = { pitch: -86, headPitch: 62, legR: 6, legL: -10, kneeR: 0, kneeL: 0, armR: 160, armRRoll: -8, elbowR: 6, armL: 150, armLRoll: -10, elbowL: 10, ground: 0 };
const crouchAt = (loc: V3, yaw: number, up: number) => kneelSafe((w) => (placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw)), '黄叛');
export const huangPanAt = (a: number): HuangPanState => {
  const p = hpMove.at(a);
  if (a < t.hpRun) return { ...b9.huangPanAt(b9End), pose: ({ ...b9.huangPanAt(b9End).pose, loc: p }) };
  if (a < hpDash.t1) return { pose: (runningPose(hpRun1S, a)), bowPull: 0, afterimage: true };
  if (a < t.hpDive) {
    // 刹住、回头：它已经在头顶上了
    const k = smoothstep01(win(a, hpDash.t1, hpDash.t1 + 0.2));
    const yaw = lerp(yawFromTo(HP9, R1), nearAngle(yawFromTo(HP9, R1), yawFromTo(R1, W9)), k);
    return { pose: kneelSafe((w) => ({ ...placePose(mixJoints(full(poses.dash), full(poses.tense), lerp(k, 1, w)), p, yaw), headPitch: 20 + 25 * k, ground: 1 }), '黄叛'), bowPull: 0 };
  }
  const diveYaw = yawFromTo(R1, D1);
  if (a < t.hpDiveEnd) {
    const k = smoothstep01(win(a, t.hpDive, t.hpDiveEnd));
    const j = mixJoints(full(poses.dash), full(belly), k);
    const pose = ({ ...placePose(j, p, diveYaw), pitch: lerp(-40, -86, k), ground: 0 });
    // 扑到最后贴到地上（接下来贴地滑），落点前 40% 从「不插地」混到「贴地」
    const lifted = clearFloor(pose, '黄叛', R1[2]);
    const flatOn = settle(pose, '黄叛', R1[2]);
    const w = smoothstep01(win(a, lerp(t.hpDive, t.hpDiveEnd, 0.6), t.hpDiveEnd));
    return { pose: { ...pose, loc: [p[0], p[1], lerp(lifted.loc[2], flatOn.loc[2], w)] }, bowPull: 0, afterimage: true };
  }
  if (a < t.hpSlideEnd) return { pose: settle((placePose(belly, p, diveYaw)), '黄叛', D1[2]), bowPull: 0 };
  if (a < hpRun2.t0) {
    // 撑起来蹲着，扭头看它挨炮、转身冲刘心忠去，手上搭箭
    const up = smoothstep01(win(a, t.hpSlideEnd + 0.12, t.hpUp));
    const yaw = lerp(diveYaw, nearAngle(diveYaw, yawFromTo(D2, S1)), up);
    if (a < t.hpSlideEnd + 0.12) {
      const k = win(a, t.hpSlideEnd, t.hpSlideEnd + 0.12);
      return { pose: clearFloor(({ ...placePose(mixJoints(full(belly), full(poses.heroLand), k), D2, yaw), ground: k }), '黄叛', D2[2]), bowPull: 0 };
    }
    return { pose: { ...crouchAt(D2, yaw, up), headPitch: 6 + tremble(a, 1.5, 3) }, bowPull: 0.25 * smoothstep01(win(a, t.hpUp, t.hpUp + 0.4)) };
  }
  if (a < hpRun2.t1) return { pose: (runningPose(hpRun2S, a)), bowPull: 0, afterimage: true };
  if (a < hpLedge) return { pose: ({ ...placePose(poses.tuck, p, yawFromTo(LEDGE_FOOT, HL)), ground: 0, pitch: -10 }), bowPull: 0 };
  if (a < t.blast) {
    // 墙沿上：蹲落 → 搭箭 → 连射四箭（每箭 0.25 秒：拉、放）→ 它转身，僵住，弓垂下来、手抖
    const rel = t.arrowRel;
    const draw = a < rel[0] - 0.5 ? smoothstep01(win(a, hpLedge + 0.4, hpLedge + 0.9)) * 0.4 : (() => {
      for (let i = 0; i < rel.length; i++) {
        if (a < rel[i]) return i === 0 ? smoothstep01(win(a, rel[0] - 0.5, rel[0] - 0.05)) : smoothstep01(win(a, rel[i - 1] + 0.05, rel[i] - 0.03));
      }
      return 0;
    })();
    const after = a > rel[rel.length - 1];
    const frozen = smoothstep01(win(a, t.wTurnHp + 0.2, t.wTurnHp + 0.6));
    const aimK = smoothstep01(win(a, hpLedge + 0.3, hpLedge + 0.7));
    const pose = drawBowPose(HL, lerp(yawFromTo(HL, P2) + 30, hpAimYaw, aimK), 0, lerp(-10, hpAimPitch, aimK) + 10 * frozen, after ? lerp(1, 0.35, frozen) : aimK);
    return {
      pose: ({ ...pose, legR: 16, legL: -8, pitch: (pose.pitch ?? 0) + 8 * frozen, armL: (pose.armL ?? 0) + tremble(a, 2.5 * frozen, 7) }),
      bowPull: after ? 0 : draw,
    };
  }
  if (a < t.topLand) return { pose: clearFloor(({ ...placePose(a < t.blast + 0.25 ? poses.flail : poses.tuck, p, yawFromTo(HL, endB3.hp)), ground: 0 }), '黄叛', HL[2]), bowPull: 0, hurt: a < t.blast + 0.2 };
  // 墙顶上蹲着回头看墙下的它（落地 0.35 秒里从飞的朝向转过去）
  const up = smoothstep01(win(a, t.topLand, t.topLand + 0.5));
  const flyYaw = yawFromTo(HL, endB3.hp);
  const yaw = lerp(flyYaw, nearAngle(flyYaw, yawFromTo(endB3.hp, endB3.warden)), smoothstep01(win(a, t.topLand, t.topLand + 0.35)));
  return { pose: { ...crouchAt(endB3.hp, yaw, up), headPitch: -24 }, bowPull: 0 };
};
// 四支冷箭：放箭时箭尖 → 它背上那一点（扎上以后钉在身上，跟着它走）
const ARROW_V = 80;
// 背上扎的地方：身子方盒背面（模型坐标 z 7 像素是背面，y 往下），散开一点
const backPins: V3[] = [[4.5, -6, 7], [1, -1.5, 7], [6, -9.5, 7], [-2.5, -4, 7]];

// ---------- 刘心忠：退进巷口 → 甩三发追踪炮 → 立盾 → 盾碎、被打飞撞穿亭子两根柱子 → 咳着爬起来 → 跑到巷子南口炸自己 → 扑到墙沿 → 崩上墙顶 ----------
// 贴东边绕到巷口（第二版 6-拆恼鬼 在 (−869, −52, 221) 炸过一个坑，第三版别组的坑还不知道在哪，贴东边走两边都踩得到地）
const liuRun = sprint([LIU9, G4(-866.0, -51, 221.6), G4(-867.3, -51, 223.9), L1], 0.1, 16, 0.06, 0.1);
const liuRunS = runSample(liuRun.at, gaitTable(liuRun.at, liuRun.t0, liuRun.t1), undefined, { height: liuHeight });
const lob = lobCast(t.lob - 13 / 60);
// 打飞那条线上的地面（离巷口 s 米，场景 z）：巷口地面 −51，亭子东台阶 3.4～4.6，高台顶 −50 到 16.4，再往南掉回 −51。
// 他是头朝前趴着滑的，腿在髋后面 0.8 米：髋过了台边 0.8 米（腿也出了台边）才往下掉，掉一格用 1 米
const KB_DROP = 17.2;
const kbDrop = (s: number) => Math.min(1, Math.max(0, (s - KB_DROP) / 1.0)) ** 2;
const kbFloor = (s: number) => L1[2] + (s < 3.2 ? 0 : s < 4.6 ? 0.5 : s < KB_DROP ? 1 : 1 - kbDrop(s));
const KB_LAND = 13.0;
const kbAt = (s: number): V3 => {
  const flatP = add3(L1, scale3(PUNCH_DIR, s));
  // 飞：抛物线从巷口地面到高台顶（拱 2.6），落了以后贴着台面滑；滑出台边掉一格
  if (s < KB_LAND) {
    const u = s / KB_LAND;
    return [flatP[0], flatP[1], L1[2] + u + 4 * 2.6 * u * (1 - u)];
  }
  return [flatP[0], flatP[1], L1[2] + 1 - kbDrop(s)];
};
const LS = kbAt(KB_END);
const liuFly: MoveSeg = { t0: t.shatter, t1: t.liuStop, at: (x) => kbAt(kbS(x)) };
const liuRun2 = sprint([LS, G4(-875.0, -51, 239.9), AS], t.liuRun, 26, 0.06, 0.1);
const liuRun2S = runSample(liuRun2.at, gaitTable(liuRun2.at, liuRun2.t0, liuRun2.t1), undefined, { height: liuHeight });
const liuRocket = arcMoveTimed(AS, LL, t.rocket, t.rocketLand, 4.0);
const liuBlast = arcMoveTimed(LL, endB3.liu, t.blast + 0.01, t.topLand + 0.05, 2.4);
const liuMove = moveTrack([holdAt(LIU9, 0, liuRun.t0), liuRun, holdAt(L1, liuRun.t1, t.shatter), liuFly, holdAt(LS, t.liuStop, liuRun2.t0), liuRun2, holdAt(AS, liuRun2.t1, t.rocket), liuRocket, holdAt(LL, t.rocketLand, t.blast + 0.01), liuBlast, holdAt(endB3.liu, t.topLand + 0.05, SEC)]);
const liuTrack = poseTrack([
  { t: 0, pose: { ...poses.recoil, ground: 1 } },
  { t: liuRun.t1 + 0.05, pose: { ...poses.tense }, ease: 'out' },
  ...lob.keys,
  { t: lob.end + 0.25, pose: { ...poses.castForward }, ease: 'inOut' },
  { t: t.shieldUp - 0.08, pose: { ...poses.castForward }, ease: 'out' },
  { t: t.shieldUp + 0.12, pose: { ...poses.shieldPush }, ease: 'snap' },
  { t: t.shatter - 0.01, pose: { ...poses.shieldPush, pitch: -14 }, ease: 'linear' },
]);
const liuTopYaw = yawFromTo(endB3.liu, add3(endB3.liu, [-1, 0, 0]));
const liuCrouch = (loc: V3, yaw: number, up: number) => kneelSafe((w) => (placePose(mixJoints(mixJoints(full(poses.heroLand), full(poses.tense), up), full(poses.tense), w), loc, yaw)), '刘心忠');
export const liuAt = (a: number): LiuState => {
  const p = liuMove.at(a);
  if (a < liuRun.t0) return { pose: ({ ...placePose(poses.recoil, p, yawFromTo(LIU9, W9)), ground: 1 }) };
  if (a < liuRun.t1) return { pose: runningPose(liuRunS, a) };
  if (a < t.shatter) {
    // 巷口：转身对着它甩炮、立盾
    const yaw = a < t.turn0 ? yawFromTo(L1, S1) : yawFromTo(L1, wardenPos(a));
    return { pose: (placePose(liuTrack(a), L1, yaw)) };
  }
  const kbYaw = yawFromTo(L1, P1); // 脸朝着它倒飞出去
  if (a < t.liuLand) {
    const s = kbS(a);
    const pose = ({ ...placePose(poses.flail, p, kbYaw), pitch: 30 + 330 * win(a, t.shatter, t.liuLand), ground: 0 });
    return { pose: clearFloor(pose, '刘心忠', kbFloor(s)), hurt: a < t.shatter + 0.3 };
  }
  if (a < t.liuStop) {
    // 落在台上贴着滑，撞断柱子根，滑出台边掉下来，脸朝下趴着滑停
    const s = kbS(a);
    const k = smoothstep01(win(a, t.liuLand, t.liuLand + 0.15));
    const pose = ({ ...placePose(mixJoints(full(poses.flail), full(belly), k), p, kbYaw + 180 * k), ground: 0 });
    return { pose: settle(pose, '刘心忠', kbFloor(s)), hurt: false };
  }
  if (a < liuRun2.t0) {
    // 趴着咳两下 → 撑起来 → 往东看巷子
    const up = smoothstep01(win(a, t.liuUp, t.liuRun - 0.05));
    const cough = bump(a, 5.25, 5.5) + bump(a, 5.6, 5.85);
    const yaw = lerp(kbYaw + 180, nearAngle(kbYaw + 180, yawFromTo(LS, AS)), smoothstep01(win(a, t.liuUp + 0.2, t.liuRun)));
    if (up < 0.35) {
      const lie = ({ ...placePose(belly, LS, yaw), headPitch: 40 + 14 * cough, armR: 110, armL: 100 });
      return { pose: settle((mixPose(lie, (placePose(poses.heroLand, LS, yaw)), up / 0.35)), '刘心忠', LS[2]) };
    }
    return { pose: liuCrouch(LS, yaw, (up - 0.35) / 0.65) };
  }
  if (a < liuRun2.t1) return { pose: runningPose(liuRun2S, a) };
  if (a < t.rocket) {
    // 杖往脚下一指
    const aim = smoothstep01(win(a, liuRun2.t1, t.rocket - 0.04));
    return { pose: kneelSafe((w) => placePose(mixJoints(full(poses.tense), full(poses.castDown), aim * (1 - w)), AS, yawFromTo(AS, LL)), '刘心忠') };
  }
  if (a < t.rocketLand) return { pose: clearFloor(({ ...placePose(a < t.rocket + 0.2 ? poses.flail : poses.airSpread, p, yawFromTo(AS, LL)), ground: 0, pitch: -20 }), '刘心忠', AS[2]), hurt: a < t.rocket + 0.15 };
  if (a < t.blast + 0.01) return { pose: a < t.rocketLand + 0.04 ? liuCrouch(LL, yawFromTo(LL, P2), 0) : kneelSafe((w) => placePose(mixJoints(full(poses.castDown), full(poses.tense), w), LL, yawFromTo(LL, P2)), '刘心忠') };
  // 崩上去的半空里转到朝西：落地蹲下时后腿往东伸（他正北 0.35 格就是垛口 (−865, −45, 213)，朝别处后腿会扫进去），低头看墙下的它
  const flyYaw = yawFromTo(LL, endB3.liu);
  const yaw = lerp(flyYaw, nearAngle(flyYaw, liuTopYaw), smoothstep01(win(a, t.blast + 0.1, t.topLand)));
  if (a < t.topLand + 0.05) return { pose: clearFloor(({ ...placePose(poses.tuck, p, yaw), ground: 0 }), '刘心忠', LL[2]), hurt: a < t.blast + 0.2 };
  const up = smoothstep01(win(a, t.topLand + 0.05, t.topLand + 0.6));
  return { pose: { ...liuCrouch(endB3.liu, yaw, up), headPitch: -26 } };
};
/** 刘心忠的杖头（甩炮、立盾的出手点，大概：右手往前伸 0.9、肩高 1.55） */
const staffTip = (a: number): V3 => {
  const st = liuAt(a);
  return add3(st.pose.loc as V3, add3(scale3(forwardOf(st.pose.yaw ?? 0), 0.9), add3(scale3(rightOf(st.pose.yaw ?? 0), 0.35), [0, 0, 1.55])));
};

// ---------- 箭 ----------
// 胸口那支（7-借刀 挑回去扎上的，钉在身子上跟着它走）；背上四支冷箭：放箭时箭尖 → 它背上那一点，扎上以后钉在身子上、箭杆抖（交锋.ts 的 planImpale）
type Pin = { rel: number; hit: number; from: V3; to: V3; pin: BodyPin; impale: ReturnType<typeof planImpale> };
const pins: Pin[] = t.arrowRel.map((rel, i) => {
  // 先按放箭后 0.18 秒估它的姿势定落点，再按飞的距离定扎上的时刻
  let hit = rel + 0.18;
  let to: V3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    to = bodyPinAt(wardenMove.at(hit), { p: backPins[i]!, dir: [0, 0, -1] }).p;
    const from0 = bowTip(HL, yawFromTo(HL, to), Math.atan2(to[2] - (HL[2] + 1.55), Math.hypot(to[0] - HL[0], to[1] - HL[1])) * deg);
    hit = rel + dist3(from0, to) / ARROW_V;
  }
  const from = bowTip(HL, yawFromTo(HL, to), Math.atan2(to[2] - (HL[2] + 1.55), Math.hypot(to[0] - HL[0], to[1] - HL[1])) * deg);
  const pin = pinToBody(wardenMove.at(hit), to, norm3(sub3(to, from)));
  return { rel, hit, from, to, pin, impale: planImpale({ sec: hit, at: to, dir: pin.dir, strength: 0.7 }) };
});
const chestImpale = planImpale({ sec: -10, at: [0, 0, 0], dir: b9.chestPin.dir, strength: 0 });
const arrowsAt = (a: number): ArrowState[] => {
  const f = wardenMove.at(a);
  const out: ArrowState[] = [b9.pinnedArrow(f, b9.chestPin, (x) => impaleArrowDir(chestImpale, x), a)];
  for (const pn of pins) {
    if (a < pn.rel) continue;
    if (a < pn.hit) {
      out.push({ p: lerpV(pn.from, pn.to, (a - pn.rel) / (pn.hit - pn.rel)) as V3, dir: norm3(sub3(pn.to, pn.from)) });
      continue;
    }
    out.push(b9.pinnedArrow(f, pn.pin, (x) => impaleArrowDir(pn.impale, x), a));
  }
  return out;
};

// ---------- 护盾：巷口立起来，挨一拳整面碎掉（裂纹、碎片在 shieldHits） ----------
const shieldAt = (a: number): ShieldState | undefined => {
  if (a < t.shieldUp || a >= t.shatter + 0.02) return undefined;
  return { at: shieldAtP, dir: shieldDir, sec: a - t.shieldUp, fade: smoothstep01(win(a, t.shieldUp, t.shieldUp + 0.1)) };
};

// ---------- 李樱：一直站在羊毛上看；它一拳把刘心忠打飞以后，他从羊毛上跳走，一块羊毛一块羊毛往西（接 7-趁乱取卷） ----------
const LW1: BlockPos = [-883, -51, 216];
const LW2: BlockPos = [-895, -51, 218];
const F1 = G4(-882.5, -50, 216.5);
const F2 = G4(-894.5, -50, 218.5);
const jump1 = arcMoveTimed(LI9, F1, t.liLeave, t.liLeave + 0.3, 1.3);
const jump2 = arcMoveTimed(F1, F2, jump1.t1 + 0.07, jump1.t1 + 0.44, 2.0);
const jump3 = arcMoveTimed(F2, G4(-913.0, -43.5, 220.5), jump2.t1 + 0.07, jump2.t1 + 0.87, 1.5);
const liMove = moveTrack([holdAt(LI9, 0, jump1.t0), jump1, holdAt(F1, jump1.t1, jump2.t0), jump2, holdAt(F2, jump2.t1, jump3.t0), jump3]);
const liLand = (loc: V3, yaw: number) => kneelSafe((w) => placePose(mixJoints(full(poses.heroLand), full(poses.tense), w), loc, yaw), '李樱');
export const liYingAt = (a: number): LiYingState => {
  const p = liMove.at(a);
  const rest = { ...poses.rest, armR: 30, armRRoll: 10, elbowR: 40, legR: 5, kneeR: 9, legL: -3 };
  if (a < jump1.t0) {
    // 看着：头跟着它转；它冲过去的时候身子一沉（准备走）
    const w = wardenPos(a);
    const look = Math.max(-60, Math.min(60, nearAngle(0, yawFromTo(LI9, w) - yawFromTo(LI9, HP9))));
    const set = smoothstep01(win(a, jump1.t0 - 0.25, jump1.t0));
    return { pose: { ...placePose(mixJoints(full(rest), full(poses.tense), set), LI9, yawFromTo(LI9, HP9)), headYaw: look * (1 - set) }, blade: sheathed };
  }
  const air = (s: MoveSeg) => a >= s.t0 && a < s.t1;
  if (air(jump1) || air(jump2) || air(jump3)) {
    const seg = air(jump1) ? jump1 : air(jump2) ? jump2 : jump3;
    const k = win(a, seg.t0, seg.t1);
    const yaw = yawFromTo(seg.at(seg.t0), seg.at(seg.t1));
    return { pose: { ...placePose(mixJoints(full(poses.airSpread), full(poses.tuck), Math.sin(Math.PI * k)), p, yaw), ground: 0, pitch: -16 }, blade: sheathed, handR: k > 0.55 ? 'wool' : undefined, afterimage: true, hidden: seg === jump3 && k > 0.62 };
  }
  if (a >= jump3.t1) return { pose: placePose(rest, p), blade: sheathed, hidden: true };
  // 落在羊毛上一点头就蹬出去
  return { pose: liLand(p, yawFromTo(F1, F2)), blade: sheathed, afterimage: true };
};

// ---------- 打中、碎方块 ----------
// 冲：匀速那一段（全速以后到急刹）给 chargeBreaks：身子连两臂一个胶囊（两臂甩开到身子中线 1.2，断墙最高那截离冲的线 1.1）、
// 贴地再宽的一个（断墙脚、它跟前的催发体离冲的线 1.1，胶囊边按格抖 ±0.5，放到 1.9 才碎得稳）。撞上那一下的烟尘、裂纹、震屏在 env 的 wall
const cruise0 = charge.t0 + 0.1 + 0.15;
const cruise1 = charge.t1;
// 疾冲的根两步之间腾空（上下起伏），胶囊按地面高放（截面的底在脚底）
const onFloor = (p: V3): V3 => [p[0], p[1], S1[2]];
const chargeRoute = { from: onFloor(charge.at(cruise0).p), to: onFloor(charge.at(cruise1).p), t0: cruise0, t1: cruise1 };
const kbRoute = (s0: number, s1: number, radius: number, height: number) => ({ from: kbAt(s0), to: kbAt(s1), t0: kbTimeAt(s0), t1: kbTimeAt(s1), radius, height });
const ramEv = evOf(charge, 'ram');
const hits: HitEvent[] = [
  // 跳砸：双拳砸地那一下（强度按档，打击.ts：重；终结留给一拳碎盾，那一下记在 shieldHits）。坑、裂纹、尘浪在 env 的 smash。
  // 灯照得远、褪得慢（重档 12 格、0.14 秒，砸下去四周只亮一点，看片丙 L2）
  { t: t.slam, at: add3(slamEv.p, [0, 0, 0.3]), kind: 'hammer', strength: 2.4, dir: [0, 0, -1], look: { light: { distance: 20, decaySec: 0.3 } } },
  // 三发炮的爆炸（自带炸坑：炸在它背上 1.6 格高，坑够不着地）。半空里炸在背上，不出贴地的尘柱、黑烟、尘浪（原来三团粉褐烟盖满画面，它几乎没晃、转身、起步冲都看不清，看片丙 M4）。
  // 三发 0.07 秒一发炸在同一处：余烬、发光小点只留头一发的三成（三发叠起来一两百颗金色光点铺满上半画面、带进「冲」头 0.2 秒，看片丙复看 M-1）
  ...mortarBlasts.map((b, i): HitEvent => ({ t: b.sec, at: b.at, kind: 'explosion', strength: 1.2, look: { smoke: false, embers: i === 0 ? 0.3 : 0 } })),
  { t: ramEv.sec, at: ramEv.p, kind: 'wall', strength: 1.4, dir: ramEv.dir },
  // 撞断亭子柱子：轻档（闪光小）：中档那一团闪光把柱子盖住，断没断看不出（看片丙 L5）
  { t: t.liuPillar, at: add3(kbAt(10.6), [0, 0, 0.8]), kind: 'wall', strength: 0.7, dir: PUNCH_DIR },
  { t: t.liuLand, at: add3(kbAt(KB_LAND), [0, 0, 0.3]), kind: 'land', strength: 1.0 },
  { t: t.liuPillar2, at: add3(kbAt(15.5), [0, 0, 0.4]), kind: 'wall', strength: 0.9, dir: PUNCH_DIR },
  ...pins.map((pn): HitEvent => ({ t: pn.hit, at: pn.to, kind: 'impale', strength: 0.7, dir: norm3(sub3(pn.to, pn.from)) })),
  // 炸自己、墙沿上那一炮：爆炸自带炸坑（打击.ts → 爆炸计划.ts），不另记碎方块
  { t: t.rocket, at: add3(AS, [0, 0, 0.2]), kind: 'explosion', strength: 1.5 },
  { t: t.rocketLand, at: LL, kind: 'land', strength: 0.8 },
  { t: t.blast, at: lerpV(HL, LL, 0.5) as V3, kind: 'explosion', strength: 1.4 },
  { t: t.topLand, at: endB3.hp, kind: 'land', strength: 0.9 },
  { t: t.topLand + 0.05, at: endB3.liu, kind: 'land', strength: 0.8 },
];
const breaks: BreakDef[] = [
  // 落地右脚正踩在 (−853, −51, 219) 那只感测体上：一脚踩碎
  { t: landEv.sec, kind: 'sphere', center: G4(-852.5, -50.5, 219.5), radius: 0.55, seed: 1001, maxDebris: 10 },
  // 肩头撞上断墙那一下整截崩开（断墙 x −861～−859、z 221～222、两格高；冲撞胶囊擦着它西南角过去，碎不干净）。
  // 碎渣、原版破坏粒子、初速度压小：冲那一镜在冲撞线南边，这一球原来一百五十来块碎渣、五百来颗破坏粒子朝四面 22 格/秒崩，连同两条胶囊的把它整个埋掉（看片丙 S3）
  { t: ramEv.sec, kind: 'sphere', center: G4(-860.0, -50.5, 221.6), radius: 1.7, seed: 1014, maxDebris: 30, chips: 30, fling: { push: 14, spread: 4, lift: 6 }, shatter: 18, particles: 160 },
  // 一路撞过去：断墙、脚下凸起的幽匿块、它跟前那只催发体（肩撞时上身压低、往前探，胶囊多提前 0.04 秒）
  chargeBreaks({ ...chargeRoute, radius: 1.25, height: 3.4 }, { seed: 1002, maxDebris: 40, leadSec: 0.06 }),
  chargeBreaks({ ...chargeRoute, radius: 1.9, height: 1.6 }, { seed: 1012, maxDebris: 24, leadSec: 0.04 }),
  // 刘心忠翻滚着撞断亭子的柱子、滑过去铲掉感测体、撞断另一根柱子的根
  // 撞断的头一根柱子：大块少一点、往前推得慢一点（落在他身后），碎渣、原版破坏粒子少，往两边散得慢；原来九格五百多颗破坏粒子连同四十来块碎渣跟着他飞，
  // 滑出那一镜开头他埋在里面（看片丙 L5、M6）
  { ...chargeBreaks(kbRoute(8.0, KB_LAND, 0.5, 1.6), { seed: 1003, maxDebris: 8 }), chips: 10, fling: { push: 7, spread: 2.5 }, shatter: 20, particles: 80 },
  // 头朝前趴着滑，头在脚前 1.2 米；胶囊放大，边缘按格抖也碎得到柱子 −49 那格。碎块往两边散得慢一点：滑出那一镜离这条线不到 2 米，原来大碎块贴着镜头飞（看片丙 M6）
  { ...chargeBreaks(kbRoute(KB_LAND, 16.3, 0.8, 2.4), { seed: 1013, maxDebris: 18, leadSec: 0.08 }), chips: 10, fling: { spread: 2.5 }, shatter: 20, particles: 40 },
  // 音爆打到那一下墙上轰开一圈：打到点往回半格一个球，碎块往外、往两边翻（原来只有顺着线那条锥碎了十四格、几十块碎块，看片丙三看 中1）
  { t: BOOM_HIT, kind: 'sphere', center: add3(boomTarget, scale3(boomDir, -0.5)), radius: 2.4, seed: 1015, maxDebris: 240, chips: 700, fling: { push: 10, spread: 9, lift: 5 }, shatter: 14, particles: 800, dust: 0 },
];
// 音爆打到那一下照亮楼和地：青白一盏，照 20 格，一闪（0.08 秒褪）再留一截余光（0.4 秒褪）；音爆自带的那盏 0.04 秒就褪，还放在打到点上、在墙里头，朝外的墙面背着它照不亮。
// 灯放在打到点往回 1.4 格的墙面外头；余光再亮，打到点那团尘就是一团白。尘顺着墙往两边推成两道（原来只有一团往上冒的灰烟）。都在故事秒上，打到那 6 帧停顿里照走（看片丙三看 中1）
const BOOM_HIT_STORY = storyAt(key, screenTime(BOOM_HIT, stops));
const boomLightAt = add3(boomTarget, scale3(boomDir, -1.4));
const boomSideDir = norm3([boomDir[1], -boomDir[0], 0]);
const boomDust = [-1, 1].flatMap((side, i) =>
  dustJet({ sec: BOOM_HIT_STORY + 0.04, at: add3(boomTarget, scale3(boomDir, -0.6)), dir: add3(scale3(boomSideDir, side), [0, 0, 0.05]), speed: 14, count: 10, cone: 0.3, size: 0.75, life: 1.8, alpha: 0.4, color: dustColors.deepslate, floor: G4(0, -51, 0)[2], seed: 1016 + i, spreadSec: 0.12 }),
);
const boomHitFx = (s: number): ScreenFx => {
  const u = Math.max(0, s - BOOM_HIT_STORY);
  const i = s < BOOM_HIT_STORY - 1 / 120 ? 0 : 140 * Math.exp(-u / 0.08) + 40 * Math.exp(-u / 0.4);
  return { lights: i > 1 ? [{ at: boomLightAt, color: '#bff3ff', intensity: i, distance: 20, decay: 2 }] : [], puffs: boomDust };
};

// 两个追兵疾跑的落脚（配深板岩砖脚步、踢土；李樱轻功，落在羊毛上没声）
env.push(...runSteps(hpRun1S, hpDash.t0, hpDash.t1, 2101), ...runSteps(hpRun2S, hpRun2.t0, hpRun2.t1, 2102), ...runSteps(liuRunS, liuRun.t0, liuRun.t1, 2103), ...runSteps(liuRun2S, liuRun2.t0, liuRun2.t1, 2104));
export const times = { ...t, hpLedge, endA, mortarHits: MORTAR_HITS };

// ---------- 镜头 ----------
const up = (p: V3, h: number) => add3(p, [0, 0, h]);
const southOf = (d: V3): V3 => {
  const s: V3 = [d[1], -d[0], 0];
  return s[1] < 0 ? s : scale3(s, -1);
};
const chargeSide = southOf(chargeDir);
// 起跳 → 砸：它冲出起跳那一镜的画顶（离地 6 米多）就切
const LEAP_CUT = 0.5;
// 挨炮 → 冲 → 拳 两个切点：冲那一镜从它全速冲向断墙起（撞墙在里面），撞穿断墙 0.2 秒、离刹住还有 6.6 米时切进拳那一镜（打中前约 0.6 秒，它从画右冲进来）。
// 再往后它埋在撞碎的砖块和碎渣里
const CHARGE_CUT = 3.0;
const PUNCH_CUT = 3.45;
// 拳那一镜：从盾正面（朝刘心忠那面）的法线往东南转 62°，离盾 d 米、离地 h 米；看点是盾心往它胸口挪四成半。
// 转 48° 时它整个在盾后面（盾宽 2.4 米、高 2.6 米，比它的身子宽），隔着蓝光只剩一团黑；62° 它从盾右边露出来，盾面还斜着看得见
const shieldFront = flat(scale3(shieldDir, -1));
const rotZ = (v: V3, deg: number): V3 => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, 0];
};
const fistCam = (d: number, h: number, deg = 62) => add3(add3(shieldAtP, scale3(rotZ(shieldFront, deg), d)), [0, 0, h - 1.45]);
const fistTgt = lerpV(shieldAtP, up(P1, 1.7), 0.45) as V3;
// 碎了以后这一镜接着拍到他落上亭子：头 0.1 秒照旧对着盾（碎片朝镜头崩、反色帧）；之后绕着盾往东南转到 95°、退到 5.5 米、抬高，看点挪向他，
// 碎片悬在画右半边（护盾碎片加了空气阻力），他翻滚着飞进亭子、撞断柱子、落上高台；最后 0.17 秒往他推近一点（18→26 毫米）。
// 原来碎后 13 帧就切，他被碎片淹掉、这一镜看不到他被打飞，切到「穿房」又是一根柱子占画左四成（看片丙复看 M-2、L-5）
const PULL0 = t.shatter + 0.1;
const fistIn = dollyShot(PUNCH_CUT, PULL0, { pos: fistCam(3.4, 1.5), tgt: fistTgt, lens: 18 }, { pos: fistCam(3.0, 1.5), tgt: fistTgt, lens: 18 });
const fistShotRaw = (a: number): Cam => {
  const c = fistIn(Math.min(a, PULL0));
  const k = smootherstep01(win(a, PULL0, t.shatter + 0.42));
  const z = smootherstep01(win(a, t.shatter + 0.22, kbTimeAt(12.6)));
  const pullPos = fistCam(lerp(3.0, 5.5, k), lerp(1.5, 2.2, k), lerp(62, 95, k));
  const pos = lerpV(c.pos, pullPos, smootherstep01(win(a, PULL0 - 0.08, PULL0 + 0.14))) as V3;
  const liuSm = smoothPoint((x) => liuMove.at(x), a, { sigmaSec: 0.13, zSigmaSec: 0.16, minSec: PUNCH_CUT, maxSec: kbTimeAt(12.6) });
  return { pos, tgt: lerpV(c.tgt, up(liuSm, 0.8), 0.5 * k + 0.15 * z) as V3, lens: Math.exp(lerp(Math.log(18), Math.log(26), 0.35 * k + 0.65 * z)) };
};
const fistShot = smoothShot(PUNCH_CUT, kbTimeAt(12.6), fistShotRaw, { posSigmaSec: 0.14, posZSigmaSec: 0.14, dirSigmaSec: 0.18, lensSigmaSec: 0.14 });
const toHpFromW = flat(sub3(HL, P2));
const boomSide: V3 = [toHpFromW[1], -toHpFromW[0], 0]; // 音爆线的东侧
// 火箭跳 → 蓄力 → 崩：刘心忠扑到一半切蓄力近景，他落到黄叛身边（rocketLand）切崩；轰 → 轰开 → 墙顶：打到点近景 0.5 秒，两人这时已经落上墙顶
const BOOM_CLOSE = 7.7;
// 冷箭 → 蓄爆：它在冷箭那一镜里转过身来，蓄爆只留 0.3 秒（胸口亮起来、碎渣往身上吸；它在这一镜只占画高三成，后面「蓄力」近景接着拍，看片丙复看 L-8）
const XU_CUT = t.rocket - 0.05 - 0.3;
const HIT_CUT = t.fire + 1e-3; // 轰（出手停的那 7 帧里管子飞过去八成）→ 轰开：停完就切到打到点，管子再飞两帧扎进楼
const WALL_CUT = HIT_CUT + 0.5;
// 蓄力近景机位：它面朝黄叛那条线往前 d 米、往西让 1.3 米，离地 h 米（它跟前是墙缺口里一两格高的台子，再低就钻进 (−868, 213～214) 那几格）
const boomCloseCam = (d: number, h: number): V3 => add3(add3(P2, add3(scale3(toHpFromW, d), scale3(boomSide, -1.3))), [0, 0, h]);

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  warden: wardenAt,
  arrows: arrowsAt,
  homingMortars: [{ paths: volley }],
  shield: shieldAt,
  // 一拳打在盾上：全场的终结那一下（库/特效/护盾裂纹.ts）。拳面贴上去：重档闪光、裂纹从拳心爬满整面、屏幕裂纹（定格那 16 帧里爬）；
  // 停完那一下整面碎：终结档（反色帧三帧、一翻；看片乙嫌磕箭六帧黑白频闪），切成两百来块、飞得快、沿边发光，朝镜头崩（看片丙 S2：原来封顶在重档，没反色没裂屏，碎片几片）
  shieldHits: [
    { t: t.punch, at: shieldAtP, kind: 'fist', dir: PUNCH_DIR, strength: 2.0, shatter: false, look: { uncapped: true, cracks: true, cracksSec: 0.45, cracksWidth: 2.6 } },
    { t: t.shatter, at: shieldAtP, kind: 'fist', dir: PUNCH_DIR, strength: 2.8, shatter: true, look: { uncapped: true, cracks: false, invertFrames: ['invert', 'threshold', 'threshold'] }, shards: { fine: 2.2, speed: 1.6, glow: 1, solid: 0.5, life: 1.5, drag: 4 } },
  ],
  stops,
  hits,
  breaks,
  booms,
  fx: boomHitFx,
  env,
  wool: [
    { t: jump1.t1 - 0.12, cell: LW1 },
    { t: jump2.t1 - 0.12, cell: LW2 },
  ],
  // 挨炮那一晃，右臂甩进 6-拆恼鬼 铺在它身边的那块羊毛，撞碎（强者不绕方块，直接撞碎，用户 12-01）；第 212 帧碰上
  // 盾碎那一下拳劲顺着打出去，掀飞巷口西北那块羊毛（−869, 221），和盾的碎片一起飞（拳那一镜盾心后面就是它）。原来急刹那一下就刮飞，
  // 拳还没到、盾后面先炸一团白，抢了一拳的预备（看片丙三看 中5）
  woolGone: [
    { t: actionTime((212 - 0.5) / 60, stops), cell: [-859, -51, 218] },
    { t: t.shatter, cell: [-869, -51, 221], look: { from: add3(shieldAtP, [0, 0, -0.9]), push: 9, spread: 3, lift: 3, dust: 0.2 } },
  ],
  shots: [
    // 起跳：它西边 6 米贴地（离地 1.4 米），顺着北墙往东看（墙和墙上的灯在画左）：黄叛从它身边往东窜，它蹲身一蹬、蹬起一圈尘追上去，
    // 镜头只抬到 3 米高，它冲出画顶就切（原来机位在东南 9 米高处，它小，跳到最高是贴着暗青洞顶的一个黑剪影，看片丙 M7）。
    // 南边机位一往东摇，断墙（−861～−859, 221～222）就是画右半边一整块黑
    { name: '起跳', t0: 0, t1: LEAP_CUT, cam: smoothShot(0, LEAP_CUT, (a) => {
      const w = wardenPos(a), hp = hpMove.at(a);
      const k = smootherstep01(win(a, 0.3, 0.7));
      return { pos: G4(-869.5, -49.6, 217.6), tgt: [lerp(w[0], hp[0], 0.2 + 0.3 * k), lerp(w[1], hp[1], 0.2 + 0.3 * k), softMin(w[2] + 1.5, takeoffEv.p[2] + 1.5 + 1.5 * k, 0.35)], lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.12 }) },
    // 砸：落点西南贴地广角：先离落点上的黄叛 4 米（刹住回头往上看它），他往东南扑开，镜头往后退、看点带过去（停在坑和他滑出去那一路中间），
    // 它从画顶砸下来：坑、冲击环、碎块、尘浪。原来开头 0.4 秒对着天等它掉下来，黄叛扑开在画外（看片丙 M7）。
    // 机位抬高 0.9 米：离地 1 米时镜头前 2 米那块幽匿块（−854, −51, 221）正好挡住他扑出去那一路（看片丙复看 M-3）
    { name: '砸', t0: LEAP_CUT, t1: 1.8, cam: smoothShot(LEAP_CUT, 1.8, (a) => {
      const k = smootherstep01(win(a, t.hpDive - 0.05, t.hpDiveEnd + 0.04));
      const back = smootherstep01(win(a, t.hpDive - 0.1, t.hpDiveEnd + 0.1));
      return { pos: lerpV(G4(-855.4, -48.9, 221.2), G4(-857.0, -49.3, 223.5), back) as V3, tgt: lerpV(up(R1, 1.6), up(lerpV(lerpV(S1, CRATER, 0.4) as V3, D1, 0.35) as V3, 1.2), k) as V3, lens: 16 };
    }, { posSigmaSec: 0.11, dirSigmaSec: 0.15 }) },
    // 甩炮：刘心忠巷口近景，他右后方 2 米（对着它那条线的南边）：一甩杖三发炮带着绿光朝画右远处的它飞出去。
    // 原来机位在他右前方，炮从镜头边 1.2 米擦过，绿光糊住他（看片丙 L4）
    { name: '甩炮', t0: 1.8, t1: 2.08, cam: dollyShot(1.8, 2.08, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), -1.2), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.6), [0, 0, 1.6]))), tgt: lerpV(up(L1, 1.8), up(S1, 1.5), 0.2) as V3, lens: 20 }, { pos: add3(L1, add3(scale3(forwardOf(yawFromTo(L1, S1)), -1.1), add3(scale3(rightOf(yawFromTo(L1, S1)), 1.5), [0, 0, 1.55]))), tgt: lerpV(up(L1, 2.0), up(S1, 1.5), 0.2) as V3, lens: 20 }) },
    // 挨炮：它南边侧面高一点、远到 8 米（原来 5.2 米贴着，三团火和尘糊满画面，看片丙 M4），三发炮拐着弯砸在背上三团火，它几乎没晃，转过身来，起步冲（镜头跟着摇）
    { name: '挨炮', t0: 2.08, t1: CHARGE_CUT, cam: smoothShot(2.08, CHARGE_CUT, (a) => ({ pos: add3(S1, add3(scale3(chargeSide, 8), add3(scale3(chargeDir, 1.2), [0, 0, 3.4]))), tgt: up(lerpV(S1, wardenPos(a), 0.85) as V3, 1.8), lens: 22 }), { posSigmaSec: 0, dirSigmaSec: 0.12 }) },
    // 冲：冲撞线南边侧面、离断墙 6 米多、离地 1.6 米，跟着它往西平移（11 米/秒，比它慢，它还是从画右冲到画左）、跟着它摇：18 米/秒冲过来、一肩撞碎断墙、碎砖往前喷（刘心忠在下一镜）。
    // 原来机位在刘心忠背后，他和盾占左半屏，它在盾后远处只有指甲大（看片丙 S3）；挪到线边 4 米时断墙就在镜头前 3.7 米，撞碎的砖块糊满镜头。
    // 原来机位不动只摇（复看共同：参考片机位跟着人走）；起点不往东再挪：(−855, 228) 那根柱子到 −49
    { name: '冲', t0: CHARGE_CUT, t1: PUNCH_CUT, cam: smoothShot(CHARGE_CUT, PUNCH_CUT, (a) => ({ pos: G4(lerp(-855.2, -860.2, win(a, CHARGE_CUT, PUNCH_CUT)), -49.4, 227.9), tgt: add3(up(wardenPos(a), 1.5), scale3(chargeDir, 0.6)), lens: 28 }), { posSigmaSec: 0.10, posZSigmaSec: 0, dirSigmaSec: 0.14 }) },
    // 拳：盾正面那一边（刘心忠一侧）往东南转 62°、离盾 3 米多、齐胸高：它从画右冲进来刹住、拉拳、一拳砸在盾上，定格里裂纹爬满整面，停完整面碎成发光碎片朝镜头崩，
    // 刘心忠被打飞出去，镜头绕开跟着他（fistShot），一直拍到他撞断亭子柱子、落上高台（原来另切一镜「穿房」）。
    // 原来机位正好垂直出拳线，盾侧着只是一道竖蓝光（看片丙 S2）；离地 1 米时画底右边贴着一块幽匿块（−866, −51, 225），抬到 1.5 米它落到画外
    { name: '拳', t0: PUNCH_CUT, t1: kbTimeAt(12.6), cam: fistShot },
    // 滑出：亭子里他落点东南（两排柱子中间）、离台面 2.7 米往下看，他背朝镜头贴着台面滑出去、撞断另一根柱子的根、滑出台边掉下去。
    // 原来离台面 1.4 米，撞碎的大碎块贴着镜头飞（看片丙 M6）；往东南挪不开：南边那排柱子挡着他，往东北退：近处的柱子占画左三成
    { name: '滑出', t0: kbTimeAt(12.6), t1: t.liLeave + 0.16, cam: smoothShot(kbTimeAt(12.6), t.liLeave + 0.16, (a) => ({ pos: G4(-875.3, -47.3, 234.6), tgt: up(liuMove.at(a), 0.5), lens: 20 }), { posSigmaSec: 0, dirSigmaSec: 0.14 }) },
    // 李樱：北墙根，他从羊毛上跳下来，落在一块新冒出来的羊毛上，一点头又蹿出去往西（接：人物动作：跳着走的步子）
    // 原来离地 0.8 米，前景两块羊毛挡住画面下面三分之一到一半：抬到离地 2 米、往南挪 2 米（看片丙 M9）。再往北挪近 2.8 米、抬到离地 4 米、看点抬到他头顶上：
    // 6-拆恼鬼 铺在这一路的十几块白羊毛从画底出去，白的从一到两成压到一成上下（他落脚那两块躲不开），看片丙复看 S-A
    { name: '李樱', t0: t.liLeave + 0.16, t1: t.liLeave + 0.98, cam: smoothShot(t.liLeave + 0.16, t.liLeave + 0.98, (a) => ({ pos: G4(-887.5, -47.0, 220.0), tgt: up(liMove.at(a), 1.2), lens: 22 }), { posSigmaSec: 0, dirSigmaSec: 0.16 }) },
    // 冷箭：黄叛左肩后头（墙沿上往南看，他在画左下），一箭一箭扎在它背上；它转过身来
    { name: '冷箭', t0: t.liLeave + 0.98, t1: XU_CUT, cam: dollyShot(t.liLeave + 0.98, XU_CUT, { pos: G4(-868.5, -46.55, 211.4), tgt: up(P2, 1.6), lens: 24 }, { pos: G4(-868.48, -46.5, 211.35), tgt: up(P2, 1.9), lens: 26 }) },
    // 蓄爆：它西南边 6 米、高 4 米：它在画右转过来对着画左墙沿上的黄叛，胸口越来越亮，碎渣往它身上吸；黄叛僵在线上。
    // 从冷箭起这几镜都在它和黄叛那条线的西边（冷箭在黄叛左肩后头），接下来音爆从画右往画左上轰。
    // 原来机位在东边高处往西看，十几块羊毛（6-拆恼鬼 铺的）全在它身后，它只占画高两成多（看片丙 S4、M9）
    { name: '蓄爆', t0: XU_CUT, t1: t.rocket - 0.05, cam: dollyShot(XU_CUT, t.rocket, { pos: G4(-871.6, -47.0, 218.8), tgt: lerpV(up(P2, 1.6), up(HL, 1.2), 0.45) as V3, lens: 18 }, { pos: G4(-871.4, -47.1, 218.6), tgt: lerpV(up(P2, 1.7), up(HL, 1.2), 0.45) as V3, lens: 18 }) },
    // 火箭跳：巷子南口，刘心忠往脚下砸一炮把自己崩起来，镜头在他东边身后跟着他顺着巷子往北扑（扑到一半切去蓄力）
    { name: '火箭跳', t0: t.rocket - 0.05, t1: BOOM_CLOSE, cam: smoothShot(t.rocket - 0.05, BOOM_CLOSE, (a) => {
      const me = liuMove.at(softMax(a, t.rocket, 0.07));
      return { pos: add3(me, [3.6, -4.2, 2.4]), tgt: up(me, 0.9), lens: 18 };
    }, { posSigmaSec: 0.14, posZSigmaSec: 0.16, dirSigmaSec: 0.12 }) },
    // 蓄力：它面前偏西 3 米多、离地 1.2 米仰拍胸口（胸口占画三成上下），肋骨张开越来越亮，往里收的环和碎渣吸进胸口；刘心忠落到黄叛身边的那一下在画外。
    // 原来蓄力散在蓄爆、火箭跳、崩三镜里，它要么小、要么在画角、要么在画外（看片丙 S4）
    { name: '蓄力', t0: BOOM_CLOSE, t1: t.rocketLand, cam: dollyShot(BOOM_CLOSE, t.rocketLand, { pos: boomCloseCam(3.4, 1.2), tgt: add3(boom.chestAt(BOOM_CLOSE), [0, 0, 0.2]), lens: 20 }, { pos: boomCloseCam(3.0, 1.2), tgt: add3(boom.chestAt(t.rocketLand), [0, 0, 0.2]), lens: 20 }) },
    // 崩：它西南边 5 米贴地往东北仰着看：胸口在画右下，往里收的线收进胸口；画左上墙沿上刘心忠往两人脚下一砸，两人被崩上墙顶，看点跟着往上带；
    // 出手那一刻切。平滑视线滤除 boom.chestAt 带来的高频胸口颤动
    { name: '崩', t0: t.rocketLand, t1: t.fire, cam: smoothShot(t.rocketLand, t.fire, (a) => {
      const k = smootherstep01(win(a, t.blast, t.fire));
      return { pos: G4(-870.6, -50.0, 219.6), tgt: add3(lerpV(boom.chestAt(a), up(HL, 1.2), 0.5) as V3, [0, 0, 1.0 * k]), lens: 18 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.15 }) },
    // 轰：出手停顿那 7 帧（它定着、管子照飞），停完就切。音爆线西边 11 米、离地 8 米（西边那片残墙上头）往东看：冲击管从画右下它那边斜着横穿到画左上，
    // 两人被崩到画右上。原来机位在东南高处顺着管子往里看，管子只是右上角钻进黑天的一小串（看片丙 S4）；再往北 2 米，北边那截残墙就是画左一大块
    { name: '轰', t0: t.fire, t1: HIT_CUT, cam: () => ({ pos: G4(-879.0, -42.5, 214.5), tgt: lerpV(boomOrigin, boomTarget, 0.45) as V3, lens: 18 }) },
    // 轰开：打到点近景，北墙顶上头（离地 7 米）往北推近：管子从画右扎进那栋楼南墙的上半截、停 6 帧，一圈圈环和火星炸开、墙上轰开一圈、碎块往外翻，
    // 地上那条沟从画下一路进楼。原来轰那一镜打到的那头在画外、最后 0.15 秒几乎不动（看片丙复看 S-B）。
    // 机位在音爆线西边 2.5～2.8 米，和冷箭到轰那几镜同一边：原来在线东边，管子从画左下往画右上飞，和轰那一镜反着，读成又来了一道（看片丙三看 中2）。
    // 再往南 1.7 米就在北墙顶正上头，(−870, −45, 207) 那格离镜头不到 2 米，是画右下一大块糊的砖
    { name: '轰开', t0: HIT_CUT, t1: WALL_CUT, cam: dollyShot(HIT_CUT, WALL_CUT, { pos: G4(-872.44, -43.6, 206.0), tgt: G4(-871.6, -47.2, 199.4), lens: 22 }, { pos: G4(-872.48, -44.1, 204.9), tgt: G4(-871.7, -47.3, 199.4), lens: 24 }) },
    // 墙顶：它身后南边 5 米贴地往北仰看，往前推 1 米、往上抬一点：它在画左下歪着头听，面前是自己轰出来的沟，两人落在墙沿上蹲稳
    // （原来轰那一镜后 0.85 秒几乎不动，看片丙 S4；这一镜不推也几乎不动，看片丙三看 轻12）
    { name: '墙顶', t0: WALL_CUT, t1: 99, cam: dollyShot(WALL_CUT, endA, { pos: G4(-864.5, -49.8, 222.0), tgt: G4(-864.6, -46.6, 215.0), lens: 20 }, { pos: G4(-864.5, -49.55, 221.0), tgt: G4(-864.5, -46.2, 215.0), lens: 21 }) },
  ],
};
