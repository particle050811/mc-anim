// 6-迫击炮（承 2，9 秒）：贴身。黄叛从西墙碎块里炸出来，边冲边连射三箭（80 米/秒），李樱一记横斩劈断三支；黄叛抡弓当棍砸，他拿刀架住；回旋踢，他矮身从腿下钻到黄叛西南边；
//   三连斩前两刀黄叛拿弓身挡、一下一下被推开，第三刀砍上刘心忠隔空张开的护盾（裂），第四刀紧跟、整面碎，黄叛被碎盾掀飞。他扑向刘心忠，刘心忠往脚下一炮把自己崩上天，
//   最高点甩出两发追踪炮，他从两发中间穿过去，两发在他身后撞在一起炸开。乱战：黄叛踩墙蹿上北墙东段边走边射，刘心忠落在第四声那对感测体、尖啸体旁边，他一块羊毛一块羊毛折线穿插；
//   拉满：黄叛跳上一根垛柱、鼓风机起转拉满风矢，弓一路跟着他转；刘心忠又甩一发炮冲他站的那块，他迎着炮纵过去、炮从头顶过去在他身后半空炸开；
//   他手按刀柄在现成的羊毛上来回纵、不让黄叛瞄死；刘心忠沉不住气再甩一发，他居合一刀劈开、收刀（三看乙 Z1：拉满到磕 2.98 秒没一下攻击）；
//   纵回去抬眼盯着垛柱，段尾最后 0.3 秒往刘心忠脚边那只感测体一瞟，段缝直接接 6-第四声「他看见」。
// 整段在第三声的 10 秒冷却里（故事秒 39.59 → 49.59）：炸、踩、落地只亮感测体；刘心忠落地以后不再挪脚（冷却一过，他一动第四声就先叫了）。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothPoint, softMax, softMin } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4, toGame4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { drawBowPose } from '../../../../角色/追兵姿势.ts';
import { add3, arcMoveTimed, dist3, lerpV, lineMove, mixJoints, moveTrack, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo, type MoveSeg, type PoseKey } from '../动作/关键帧.ts';
import { blade, full, parryDown, parryFlick, placePose, poses, roundhouseKick, sheathed, slashHorizontal, slashRising, type BladeAim, type MoveKeys } from '../动作/姿势库.ts';
import { easeSeams } from '../动作/去跳.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { storyAt } from '../时钟.ts';
import * as b5 from './05-拆恼鬼.ts';
import { bowTip } from './风矢.ts';
import { bowAimAt, groundBlend, onWool, scriptedHomingPath, segmentVibrations, smoothYaw, timedSpline, trackPoint, woolAtOf, woolSpans } from './承-走位.ts';
import { craterCells } from './起-振动.ts';
import { gaitAlong, hopJoints, hpPoses, liftFeet, liPoses, liuPoses, lyingLoc, strikeArc, strikeWindow, withFlip, type Hop } from './承-姿势.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import { sprintPose, sprintSteps, type SprintOpts, type SprintSample } from '@库/角色/疾跑.ts';
import { cutShell, flyHoming, homingStateAt, homingVolley, pathBlast, type HomingPath } from '@库/特效/追踪弹道.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { pointAt } from '@库/角色/着地.ts';
import type { SpeedDashSpec } from '@库/特效/高速观感计划.ts';
import { actionTime } from './类型.ts';
import { liuStaffMuzzle } from './杖头.ts';
import type { ArrowState, Beat, BlockPos, BoostRingDef, BowFanSpec, BreakDef, EnvDef, HitEvent, HitStop, HomingVolleyDef, HuangPanState, LiuState, LiYingState, PressedBlockDef, ShieldHitDef, ShieldState, ShotDef } from './类型.ts';

// 对齐 借刀/画面.tsx 的 MOUNTAIN_DEBRIS_SCREEN_CAP（戏文件纯模块不反向 import 画面.tsx），防爆墙级 1.4 格大碎块贴镜头爆闪
const BLAST_DEBRIS_CAP = 0.22;

/** 爆发闪冲抛物线：起落贴羊毛不滑步，中段瞬时峰值速度 = power × 均速（80～96 m/s 级） */
const burstArc = (p0: V3, p1: V3, t0: number, t1: number, apex: number, power = 2.5): MoveSeg => ({
  t0,
  t1,
  at: (t) => {
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const s = u < 0.5 ? 0.5 * Math.pow(2 * u, power) : 1 - 0.5 * Math.pow(2 * (1 - u), power);
    const p = lerpV(p0, p1, s) as V3;
    return [p[0], p[1], p[2] + 4 * apex * u * (1 - u)];
  },
});

const key = '6-迫击炮';
const SEC = 9;
const fr = (n: number) => n / 60;
const g = (x: number, y: number, z: number) => G4(x, y, z);
const up = (p: V3, h: number): V3 => [p[0], p[1], p[2] + h];
const flat = (v: V3): V3 => norm3([v[0], v[1], 0]);
const dot = (u: V3, v: V3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
/** 回手横斩（左往右）：接着横斩收住的架势直接往回扫，不再扭回右后预备（第四刀紧跟第三刀，姿势、刀位都从上一刀的收势接） */
const slashBack = (t0: number, { wind = fr(3), strike = fr(5), holdFrames = 6 } = {}): MoveKeys => {
  const c = t0 + wind + strike;
  const keys: PoseKey[] = [
    { t: t0, pose: { twist: 50, armR: 90, armRYaw: 80, elbowR: 8, pitch: -16, headYaw: -30 }, ease: 'out' },
    { t: t0 + wind, pose: { twist: 56, armR: 94, armRYaw: 86, elbowR: 14, headYaw: -34 }, ease: 'inOut' },
    { t: c, pose: { twist: -46, armR: 88, armRYaw: -76, elbowR: 4, armL: 30, armLRoll: 24, elbowL: 40, pitch: -18, headYaw: 28 }, ease: 'linear' },
    { t: c + fr(holdFrames), pose: { twist: -52, armRYaw: -82, pitch: -16 }, ease: 'out' },
  ];
  const bladeAt = (t: number): BladeAim => {
    if (t <= t0 + wind) return { drawn: true, angle: 272, side: -104 };
    if (t <= c) return { drawn: true, angle: 270, side: -104 + (208 * (t - t0 - wind)) / strike };
    return { drawn: true, angle: 270, side: 104 };
  };
  return { keys, blade: bladeAt, contact: c - strike * 0.45, end: c + fr(holdFrames) };
};
/** 两个刀位之间缓过去（角度走近的那边） */
const lerpAim = (x: BladeAim, y: BladeAim, u: number): BladeAim => {
  if (!x.drawn || !y.drawn) return u < 0.5 ? x : y;
  const k = smoothstep01(Math.min(1, Math.max(0, u)));
  const d = ((((y.angle - x.angle) % 360) + 540) % 360) - 180;
  return { drawn: true, angle: x.angle + d * k, side: lerp(x.side, y.side, k) };
};
/** 招与招之间刀不跳（用户 12-05，3329→3330 刀一帧从脑后甩到左边）：上一招收住的刀位在下一招起手（wind）里缓到预备刀位 */
const bridgeAim = (from: BladeAim, fromT: number, next: MoveKeys, a: number): BladeAim | undefined => {
  const w1 = next.keys[1]!.t;
  if (a < fromT || a >= w1) return undefined;
  return lerpAim(from, next.blade!(w1 - 1e-6), (a - fromT) / (w1 - fromT));
};

// ---------- 时刻（动作秒） ----------
const BURST = 0; // 黄叛从碎块里炸出来：段头那一帧就炸（6-拆恼鬼 压在他身上的横梁碎块早落没了；看片乙 15：原来晚炸那几帧他光躺在空地上）
const CUT3 = 0.82; // 一刀三箭：中间那支碰刀
const CLUB = 1.3; // 抡弓砸，刀架住
const KICK2 = 1.62; // 回旋踢扫过他头顶
const S1 = 2.05, S2 = 2.35, S3 = 2.65, S4 = 2.88; // 横、撩挨弓挡；横斩砍上护盾（裂）、回手横斩（碎）：两刀都是刀尖扫进盾面那一刻（下面核）
const SHIELD_CAST = 2.45;
const M0_THROW = 1.92; // 三连斩里刘心忠从侧面甩一发（0.43 秒飞 20 米扎到他刀上，平均 48 米/秒）
const LUNGE0 = 3.05;
const ROCKET2 = 3.45;
const APEX_THROW = 4.15;
const COLLIDE = 4.45; // 两发在他身后上方对撞（追踪弹道积出来的 4.446、4.447，下面核；停顿压在炸开那一帧上）
const M3_THROW = 5.42, M3_HIT = 5.85;
const LIU_LAND = 4.95;
const HP_POST = 6.2;
// 拉满时刘心忠又甩一发，冲着他站的那块。甩炮的动静让他脚边第四声那只感测体亮一下（冷却里，尖啸体不叫）：那只 44.74 亮过、到 46.74 才收得下，
//   所以甩在故事秒 46.92（它 47.07 亮，49.07 就又收得下，第四声那一箭 50.95 扎进去照叫）
const M4_THROW = 6.47;
const A2_PARRY = 5.27; // 墙顶第二支箭，他一刀磕飞
const FAN_ON = 6.6; // 风扇化出、开转
// 对峙里刘心忠再甩一发，冲他站的那块（Z[1]），0.24 秒扎到，他居合一刀劈开（停 2 帧）、收刀。振动：甩在故事秒 47.83，第四声那只感测体 47.07 亮过、
//   49.07 才收得下，不收；劈开那半个 48.26 在他身后半空炸，只有西边那只（-875,-51,219）亮（它连着的尖啸体这会儿在警告冷却里，振动也传不过去），第四声照旧（原版承.ts 核过）
const M5_THROW = 7.38;
const CUT5 = 7.62;
/** 6-第四声 里放风矢的动作秒（那一段放箭前没有停顿，= 画面秒）：磕出去到钉进感测体留 0.2 秒（看片乙：钉那一镜要看得见箭） */
export const RELEASE_A7 = 1.56;

const stops: HitStop[] = [
  { t: CUT3, hold: fr(3) },
  { t: CLUB, hold: fr(3) },
  { t: KICK2, hold: fr(2) },
  { t: S1, hold: fr(2) },
  { t: S2, hold: fr(2) },
  { t: S3, hold: fr(4) },
  { t: S4, hold: fr(6) },
  { t: COLLIDE, hold: fr(3) },
  { t: A2_PARRY, hold: fr(2) },
  { t: CUT5, hold: fr(2) },
];
export const endA = SEC - stops.reduce((s, x) => s + x.hold, 0);
const screenOf = (a: number) => a + stops.filter((s) => s.t < a).reduce((s, x) => s + x.hold, 0);

// ---------- 李樱的羊毛 ----------
const L3 = b5.handoff.li.feet; // [-890, -51, 219]
// 西南边 [-893, −51..−50, 221] 是一根两格高的柱子：钻到它南边，再往东一步对着黄叛砍（黄叛被一刀刀往北推）
const C1cell: BlockPos = [-893, -51, 222]; // 从回旋踢底下钻到黄叛南边
const C2cell: BlockPos = [-891, -51, 221]; // 上一步接着砍
const lungeCells: BlockPos[] = [[-886, -51, 221], [-880, -51, 221]];
// 扑到刘心忠跟前，他已经往脚下一炮崩上天：落在炸坑西边（坑半径 1.4，再近脚下那块地砖就炸没了），脚一沾羊毛就往上纵追他
const RcellLi: BlockPos = [-874, -51, 221];
// 折线穿插：先往东追刘心忠，被墙头的箭逼得一折一折往西北（Z[7] 北墙门洞前那块 6-第四声 才垫：冷却一过他落上去站定）
const Z: BlockPos[] = [[-869, -51, 221], [-872, -51, 218], [-878, -51, 217], [-873, -51, 216], [-879, -51, 215], [-884, -51, 218], [-879, -51, 219], [-874, -51, 214]];
// 拉满对峙：在现成的羊毛上来回纵（不再垫新的：新羊毛会留进后面几段的画里；Z[2]、Z[3] 上扎着箭，不落）
const FEINT_CELL: BlockPos = [-876, -51, 219]; // 6-拆恼鬼 垫的
/** 段尾他站的那块（6-第四声 从这里纵到门洞前） */
export const LI_END_CELL: BlockPos = FEINT_CELL;
/** 他接风矢站的那块：北墙门洞前（6-第四声 垫） */
export const LI_PARRY_CELL: BlockPos = Z[7];
const C1 = onWool(C1cell), C2 = onWool(C2cell), R = onWool(RcellLi);
const Zp = Z.map(onWool);
const lunge1 = burstArc(C2, onWool(lungeCells[0]), LUNGE0, LUNGE0 + 0.15, 0.45, 2.5);
const lunge2 = burstArc(onWool(lungeCells[0]), onWool(lungeCells[1]), LUNGE0 + 0.19, LUNGE0 + 0.34, 0.45, 2.4);
const leapR = burstArc(onWool(lungeCells[1]), R, 3.43, 3.66, 0.9, 3.0);
const slipC1 = arcMoveTimed(L3, C1, 1.66, 1.86, 0.35);
const stepC2 = arcMoveTimed(C1, C2, 1.9, 2.0, 0.2);
// 第一跳升级为爆发追跳样条：起跳瞬时爆发 94 m/s 飙上 9.0 格高空（y=-41.0）紧追 117 m/s 火箭跳冲天的刘心忠，半空拧身闪过 104 m/s 双炮后再疾速落回 Z[0]
const liChaseSpline = timedSpline([
  { t: 3.74, p: R },
  { t: 3.81, p: g(-872.8, -44.2, 221.5) },
  { t: 3.91, p: g(-871.9, -41.4, 221.5) },
  { t: 4.1, p: g(-871.0, -41.0, 221.5) },
  { t: 4.28, p: g(-870.1, -43.8, 221.5) },
  { t: 4.41, p: g(-869.0, -48.0, 221.5) },
  { t: 4.5, p: Zp[0] },
]);
// 每一跳 [起, 落, 高]；折线穿插各跳升级 80～92 m/s 瞬时闪冲（起落时刻与垫羊毛帧原封不动）
const zigT: [number, number, number][] = [[3.74, 4.5, 9.0], [4.55, 4.72, 0.45], [4.76, 4.94, 0.5], [4.98, 5.16, 0.5], [5.5, 5.68, 0.5], [5.74, 5.92, 0.5], [6.0, 6.2, 0.5]];
const zigs: MoveSeg[] = zigT.map(([t0, t1, h], i) => (i === 0 ? { t0, t1, at: liChaseSpline.at } : burstArc(Zp[i - 1], Zp[i], t0, t1, h, 2.6)));
// 迎着刘心忠那一炮往东纵（炮从头顶三格过去）；再往东一块、退回来（每块站不到一秒，80 m/s 级闪冲）
const feintA = burstArc(Zp[6], onWool(FEINT_CELL), 6.7, 6.88, 0.55, 2.8);
const feintB = burstArc(onWool(FEINT_CELL), Zp[1], 7.15, 7.33, 0.6, 2.8);
const feintC = burstArc(Zp[1], onWool(FEINT_CELL), 7.88, 8.06, 0.6, 2.8);
const feints = [feintA, feintB, feintC];
const liHops: MoveSeg[] = [slipC1, stepC2, lunge1, lunge2, leapR, ...zigs, ...feints];
const liMove = moveTrack(liHops);
const liPos = (a: number): V3 => (a < slipC1.t0 ? L3 : liMove.at(a));
const liChest = (a: number) => up(liPos(a), 1.2);
const liAir = (a: number) => liHops.some((s) => a > s.t0 && a < s.t1);

// ---------- 黄叛 ----------
const H3 = b5.handoff.hpHip;
const HP_RUN0 = g(-907.4, -51.0, 219.4);
const HP_SHOOT = g(-899.6, -51.0, 219.4);
const HP_A = g(-891.3, -51.0, 219.3); // 抡弓那一下站的地方
// 第一刀只把他推开一点（原来推到 2.9 格外，第二刀刀尖离弓身还差半格，火星闪在半空；刀尖最远到他身前 1.8 格），第二刀上撩再把他掀退一格
const HP_B = g(-891.0, -51.0, 219.2);
// 回旋踢往他跟前跨半步（不跨，脚离他的刀还差一格多）
const HP_KICK = add3(HP_A, scale3(flat(sub3(b5.handoff.li.feet, HP_A)), 0.55));
const HP_C = g(-890.9, -51.0, 218.1);
// 被碎盾掀飞砸进地里（北墙根）：砸出的沟里低半格，仰面犁过去、滑停在沟外完好的地砖上爬起来
const HP_D = g(-888.4, -51.4, 215.6);
const HP_E = g(-886.4, -51.0, 215.3); // 仰面滑停
const HP_E2 = g(-880.0, -51.0, 216.3); // 斜出去躲开 z 215 那两只感测体，再沿 z 216.3 直冲（路上他的羊毛一块块撞碎）
const HP_F = g(-863.2, -51.0, 216.0); // 跑到北墙东段脚下
const HP_WALK = g(-862.6, -45.0, 214.5); // 蹿上墙顶走道
const HP_WALK2 = g(-861.4, -45.0, 214.5);
/** 垛柱顶（[-861, -45, 213] 那根，顶 −44）：离连着尖啸体的感测体都超过 8 格，在这里放箭不出动静 */
export const HP_POST_FEET = g(-860.5, -44.0, 213.5);
const hpClimb = timedSpline([
  { t: 4.52, p: HP_F },
  { t: 4.6, p: g(-863.0, -49.7, 214.35) }, // 矮墙脸（z 214）
  { t: 4.67, p: g(-862.9, -47.4, 215.35) }, // 顶板前脸（z 215）
  { t: 4.73, p: g(-862.85, -44.55, 215.3) }, // 先翻过顶板沿（不擦着沿口）
  { t: 4.8, p: g(-862.8, -45.0, 214.7) },
  { t: 4.84, p: HP_WALK },
]);
const hpSegs: MoveSeg[] = [
  lineMove(lyingLoc(H3), HP_RUN0, BURST, 0.2, 'out'),
  lineMove(HP_RUN0, HP_SHOOT, 0.2, 0.5, 'linear'),
  lineMove(HP_SHOOT, g(-898.0, -51.0, 219.4), 0.5, 0.62, 'linear'),
  lineMove(g(-898.0, -51.0, 219.4), HP_A, 0.62, 1.15, 'out'),
  lineMove(HP_A, HP_KICK, 1.45, 1.6, 'out'),
  lineMove(HP_KICK, HP_B, S1, S1 + 0.1, 'out'),
  lineMove(HP_B, HP_C, S2, S2 + 0.1, 'out'),
  arcMoveTimed(HP_C, HP_D, S4, 3.2, 0.7),
  lineMove(HP_D, HP_E, 3.2, 3.4, 'out'),
  lineMove(HP_E, HP_E2, 3.62, 3.9, 'in'),
  lineMove(HP_E2, HP_F, 3.9, 4.52, 'linear'),
  { t0: 4.52, t1: 4.84, at: hpClimb.at },
  lineMove(HP_WALK, HP_WALK2, 4.9, 5.6, 'inOut'),
  arcMoveTimed(HP_WALK2, HP_POST_FEET, 6.05, HP_POST, 0.5),
];
const hpMove = moveTrack(hpSegs);
// 前沿（身子半宽 0.24）碰到羊毛西面那一刻撞碎
const smashCells: BlockPos[] = [[-877, -51, 216], [-875, -51, 216], [-867, -51, 216]];
const smashAt = smashCells.map((c) => 3.9 + ((G4(c[0] - 0.24, -51, 216.3)[0] - HP_E2[0]) / (HP_F[0] - HP_E2[0])) * (4.52 - 3.9));
const hpLoc = (a: number): V3 => (a < BURST ? lyingLoc(H3) : hpMove.at(a));
const hpGait1 = gaitAlong(hpLoc, 0.2, 1.15);
const hpGait2 = gaitAlong(hpLoc, 3.62, 4.52);
// 边冲边射压一半劲；被碎盾掀翻爬起来那一冲压满（动漫冲刺：多压 12°、腾空高一半）
// 撑地不到 3 帧就不屈膝缓冲、不蹬直（疾跑.ts 的 shortStanceSec，同 起-姿势.ts）：原来每一落步膝一帧 50° → 12° 一闪（姿势体检）
const HP_RUN1: SprintOpts = { burst: 0.5, shortStanceSec: 3 / 60 };
const HP_RUN2: SprintOpts = { burst: 1, shortStanceSec: 3 / 60 };
const hpChest = (a: number) => up(hpLoc(a), 1.2);

// ---------- 刘心忠 ----------
const LIU_R0 = b5.liuRocket.at(b5.liuRocket.t1); // 6-拆恼鬼 炸自己落进场子的地方
/** 第四声那只感测体东边两格多（交接 handoffB2 的站位往前半步；6-第四声 地裂时往后退回去） */
export const LIU_PLANT = g(-865.3, -51.0, 219.35); // 离第四声那只感测体 2.3 格
// 落地以后往东挪几步、换个角度给黄叛张盾（冷却里，踩出来的动静只亮感测体）
const LIU_CAST = g(-871.2, -51.0, 221.6);
const liuWalk = lineMove(LIU_R0, LIU_CAST, 1.25, 1.8, 'inOut');
// 105～120 m/s 地面极限爆发火箭跳轨（对标用户 12-04 复核指正：超越原版静止激流 III 的 60 m/s，推至 116.9 m/s 峰值）：
// 起爆 0.17s 内瞬时飙升至 116.9 m/s（紧跨「扑刘」尾→「仰拍」前段），直贯空旷中庭天井 19.8 格高空（y=-31.2，距洞顶余量 >4 格零碰顶），
// 滞空最高点瞬甩 104 m/s 双追踪炮，随后 95.8 m/s 反冲高速急降砸落 LIU_PLANT；三个关键时刻 ROCKET2 / APEX_THROW / LIU_LAND 与落点原封不动，护住第三/第四声冷却链
const liuJumpSpline = timedSpline([
  { t: ROCKET2, p: LIU_CAST },
  { t: ROCKET2 + 0.08, p: g(-870.9, -43.6, 221.0) },
  { t: ROCKET2 + 0.17, p: g(-870.0, -34.5, 220.2) },
  { t: ROCKET2 + 0.28, p: g(-868.8, -31.6, 219.6) },
  { t: ROCKET2 + 0.48, p: g(-867.9, -31.2, 219.4) },
  { t: APEX_THROW, p: g(-867.5, -31.3, 219.35) },
  { t: 4.54, p: g(-867.0, -32.4, 219.35) },
  { t: 4.72, p: g(-866.4, -37.5, 219.35) },
  { t: 4.86, p: g(-865.55, -48.9, 219.35) },
  { t: LIU_LAND, p: LIU_PLANT },
]);
const liuJump: MoveSeg = { t0: ROCKET2, t1: LIU_LAND, at: liuJumpSpline.at };
const liuLaunchDir = norm3(liuJumpSpline.vel(ROCKET2 + 0.02));
const liuLanded = Math.max(0, b5.liuRocket.t1 - b5.endA); // 本段第几秒落地
const liuPos = (a: number): V3 => (a < liuLanded ? b5.liuRocket.at(b5.endA + a) : a < ROCKET2 ? liuWalk.at(Math.max(liuWalk.t0, Math.min(liuWalk.t1, a))) : a < LIU_LAND ? liuJump.at(a) : LIU_PLANT);
// ---------- 刘心忠的姿势 ----------
/** 站着的腿（liuPoses.watch 那一套） */
const STAND_LEGS = { legR: 18, kneeR: 16, legL: -14, kneeL: 14 };
const liuTrack = poseTrack([
  { t: 0, pose: b5.liuEndJoints },
  { t: Math.max(0.05, liuLanded - 0.12), pose: { ...liPoses.spread, armR: 60 }, ease: 'inOut' },
  { t: liuLanded, pose: { ...poses.heroLand, headYaw: 0 }, ease: 'in' }, // 头在 6-拆恼鬼 里一直往旁边扭着 20°，落地转回来
  { t: liuLanded + 0.3, pose: liuPoses.watch, ease: 'out' },
  // 走着从侧面甩一发进三连斩（看片乙 10）
  { t: 1.74, pose: liuPoses.lobWind, ease: 'inOut' },
  { t: M0_THROW, pose: liuPoses.lobRelease, ease: 'snap' },
  { t: 2.25, pose: liuPoses.summonRaise, ease: 'inOut' },
  { t: SHIELD_CAST, pose: liuPoses.summonThrust, ease: 'snap' },
  { t: 2.95, pose: { ...liuPoses.watch, armR: 80 }, ease: 'inOut' },
  { t: ROCKET2 - 0.1, pose: liuPoses.castDown, ease: 'inOut' },
  { t: ROCKET2 + 0.08, pose: { ...liuPoses.flinch, ground: 0 }, ease: 'snap' },
  { t: 3.9, pose: { ...liuPoses.lobWind, ground: 0 }, ease: 'inOut' },
  { t: APEX_THROW, pose: { ...liuPoses.lobRelease, ground: 0 }, ease: 'snap' },
  { t: LIU_LAND - 0.12, pose: { ...liPoses.spread, armR: 60 }, ease: 'inOut' },
  { t: LIU_LAND, pose: poses.heroLand, ease: 'in' },
  { t: 5.2, pose: liuPoses.lobWind, ease: 'out' },
  { t: M3_THROW, pose: liuPoses.lobRelease, ease: 'snap' },
  { t: 5.9, pose: { ...liuPoses.watch, armR: 80 }, ease: 'inOut' },
  // 拉满时又甩一发；炮落空，拿杖指着他、跟着他转（他纵近一块往后一仰，退回去再往前探）。
  //   脚边那只感测体那一镜拍得到他的脚：这一发腿不动（站着的跨度）、胸口只往回拧一点、不往后仰（复看乙 L5：腿一摆脚不挪，胸口来回拧 48°，像原地转半圈，头顶仰出画）
  { t: 6.22, pose: { ...liuPoses.lobWind, ...STAND_LEGS, twist: 4, pitch: 0, headPitch: 8 }, ease: 'inOut' },
  { t: M4_THROW, pose: { ...liuPoses.lobRelease, ...STAND_LEGS }, ease: 'snap' },
  { t: 6.75, pose: { ...liuPoses.watch, armR: 80, headPitch: 8 }, ease: 'inOut' },
  { t: 7.02, pose: { ...liuPoses.summonThrust, headPitch: 4 }, ease: 'inOut' },
  // 对峙里沉不住气又甩一发（腿照站着的跨度不挪），被劈开在他身后炸，一缩，再拿杖指着他
  { t: M5_THROW - 0.2, pose: { ...liuPoses.lobWind, ...STAND_LEGS, twist: 4, pitch: 0, headPitch: 8 }, ease: 'inOut' },
  { t: M5_THROW, pose: { ...liuPoses.lobRelease, ...STAND_LEGS }, ease: 'snap' },
  { t: CUT5 + 0.12, pose: { ...liuPoses.watch, armR: 80, headPitch: 8 }, ease: 'inOut' },
  { t: CUT5 + 0.2, pose: { ...liuPoses.watch, armR: 74, pitch: 4, headPitch: 12 }, ease: 'snap' },
  { t: 8.1, pose: { ...liuPoses.summonThrust, pitch: -6, armR: 98, headPitch: 8 }, ease: 'inOut' },
  { t: 8.38, pose: { ...liuPoses.summonThrust, pitch: -16, armR: 108, headPitch: 2 }, ease: 'inOut' },
]);
const liuYawRaw = (a: number) => yawFromTo(liuPos(a), a < SHIELD_CAST + 0.2 ? HP_C : liPos(a));
export const liuAt = (a: number): LiuState => {
  const p = liuPos(a);
  const walking = a > liuWalk.t0 && a < liuWalk.t1;
  const air = a < liuLanded || (a > ROCKET2 && a < LIU_LAND);
  // 落地以后一直盯着他；他纵来纵去，身子跟着转（慢半拍：smoothYaw，他 5.16～5.5 站着，那会儿换过去接得上）
  const yaw = a < liuLanded ? yawFromTo(b5.liuRocket.at(b5.liuRocket.t0), LIU_R0) : a < 5.47 ? liuYawRaw(a) : smoothYaw(liuYawRaw, a, 0.2);
  let j = liuTrack(a);
  if (walking) {
    const s = Math.sin((a - liuWalk.t0) * 16) * 26;
    j = { ...j, legR: s, legL: -s, kneeR: Math.max(0, -s) * 0.8 + 8, kneeL: Math.max(0, s) * 0.8 + 8 };
  }
  // 走路时抬 0.09 格：方盒腿斜着时下角插进地（同 6-拆恼鬼）；两次火箭跳腾空均启用 5 槽高速残影
  return { pose: liftFeet({ ...placePose(j, up(p, walking ? 0.09 : 0), yaw), ground: groundBlend(a, (t) => t < liuLanded || (t > ROCKET2 && t < LIU_LAND)) }, 1.95), hurt: a > ROCKET2 && a < ROCKET2 + 0.2, afterimage: air ? 'highSpeed' : false };
};

/** 杖头：炮、法术都从这里出（画面上那根杖的真位置，戏/杖头.ts；用户 12-05 发布版 2587：原来按脚底往上 2.4 格估，绿光冒在头顶上方） */
const liuStaffTip = (a: number): V3 => liuStaffMuzzle(liuAt(a));

// ---------- 箭（80 米/秒，直线；砍断的打着转往两边飞开，扎地的留在地上） ----------
const ARROW_V = 80;
const flat3 = (p: V3): V3 => [p[0], p[1], 0];
const pitchTo = (feet: V3, aim: V3) => (Math.atan2(aim[2] - feet[2] - 1.24, dist3(flat3(aim), flat3(feet))) * 180) / Math.PI;
const tipAt = (a: number, aim: V3) => bowTip(hpLoc(a), yawFromTo(hpLoc(a), aim), pitchTo(hpLoc(a), aim));
type ArrowPlan = { release: number; from: V3; to: V3; arrive: number; after: 'cut' | 'stick' | 'parry'; outDir?: V3 };
// 放箭时刻按到达时刻反推（黄叛在跑，出手点跟着动：迭代三次）
const planArrow = (arrive: number, to: V3, after: ArrowPlan['after'], outDir?: V3): ArrowPlan => {
  let r = arrive - 0.12;
  for (let k = 0; k < 3; k++) r = arrive - dist3(tipAt(r, to), to) / ARROW_V;
  return { release: r, from: tipAt(r, to), to, arrive, after, outDir };
};
// 三支箭在他胸前一字排开，刀从右往左扫过去依次碰上
const cutPts = [0.45, 0, -0.45].map((k) => add3(add3(liChest(CUT3), scale3(flat(sub3(hpChest(0.55), liChest(CUT3))), 0.85)), scale3([0, 1, 0], k)));
const arrowPlans: ArrowPlan[] = [
  planArrow(CUT3 - 0.025, cutPts[0], 'cut', [0.3, 1, 0.5]),
  planArrow(CUT3, cutPts[1], 'cut', [0.5, -0.2, 0.9]),
  planArrow(CUT3 + 0.025, cutPts[2], 'cut', [0.3, -1, 0.4]),
  // 墙顶射的三箭：第一、三支扎在他刚离开的羊毛上，第二支他一刀磕飞
  planArrow(5.16, up(Zp[2], 0.15), 'stick'),
  planArrow(5.27, add3(liChest(5.27), scale3(flat(sub3(HP_WALK, liPos(5.27))), 0.8)), 'parry', [-0.6, 0.4, 0.7]),
  planArrow(5.57, up(Zp[3], 0.15), 'stick'),
];
/** 扎在地上的箭（6-第四声 接着画） */
const arrowVelOf = (p: ArrowPlan): V3 => scale3(norm3(sub3(p.to, p.from)), ARROW_V);
// 刀身（近似，画面里按骨架求的那条线这里拿不到）：横斩扫过时刀身横在箭前、和来箭垂直；上磕时刀身斜着往上
const acrossOf = (p: ArrowPlan): V3 => {
  const d = norm3(sub3(p.to, p.from));
  return norm3([-d[1], d[0], 0]);
};
const bladeAcross = (p: ArrowPlan) => ({ root: add3(p.to, scale3(acrossOf(p), -0.5)), tip: add3(p.to, scale3(acrossOf(p), 0.5)) });
const bladeUp = (p: ArrowPlan) => {
  const b = norm3(add3(scale3(acrossOf(p), 0.5), [0, 0, 0.85]));
  return { root: add3(p.to, scale3(b, -0.5)), tip: add3(p.to, scale3(b, 0.5)) };
};
export const stuckArrows06: ArrowState[] = arrowPlans.filter((p) => p.after === 'stick').map((p) => ({ p: p.to, dir: norm3(sub3(p.to, p.from)) }));
const arrowsAt = (a: number): ArrowState[] => {
  const out: ArrowState[] = [];
  for (const p of arrowPlans) {
    if (a < p.release) continue;
    const dir = norm3(sub3(p.to, p.from));
    if (a < p.arrive) {
      out.push({ p: lerpV(p.from, p.to, (a - p.release) / (p.arrive - p.release)) as V3, dir });
      continue;
    }
    // 扎地的留在地上；砍断、磕飞的从碰上那一刻起由画面按 parry 的 arrowVel 画打着转弹飞
    if (p.after === 'stick') out.push({ p: p.to, dir });
  }
  return out;
};

// ---------- 护盾（刘心忠隔空张在黄叛身前；第三刀砍裂，第四刀碎） ----------
const shieldDir = flat(sub3(C2, HP_C));
// 盾面立在他身前 1.5 格（刘心忠隔空张的，离黄叛 1.9 格）：他站在羊毛上不挪，横斩、回手刀尖最远扫到身前 1.8 格，扫进盾面那一刻裂、碎。
//   用户 12-05（3329）：原来盾离他 2.6 格、第三刀是往身后劈的下劈，刀够不着盾就按写死的时刻先裂先碎
const SHIELD_FROM_LI = 1.5;
const SHIELD_AT = add3(up(HP_C, 1.35), scale3(shieldDir, Math.hypot(C2[0] - HP_C[0], C2[1] - HP_C[1]) - SHIELD_FROM_LI));
export const shieldAt = (a: number): ShieldState | undefined =>
  a >= SHIELD_CAST && a < S4 + 0.05 ? { at: SHIELD_AT, dir: shieldDir, sec: a - SHIELD_CAST, fade: smoothstep01(win(a, SHIELD_CAST, SHIELD_CAST + 0.06)) * (1 - win(a, S4, S4 + 0.05)) } : undefined;

// ---------- 追踪炮（库/特效/追踪弹道.ts 积的导引弹道） ----------
// 两发对撞从 19.8 格高空以 104 米/秒呼啸俯冲兜弯（呼应 117 m/s 火箭跳极限速度，转向率 3400°/s 精准卡死 COLLIDE = 4.45）
// 两发：刘心忠在最高点甩出去，往上往两边张开再拐回来，都咬着他站的那一点（胸口往后半格）；他最后一刻往东蹿出去，两发在那一点对撞炸开
const GROUND = g(0, -51, 0)[2];
// 咬着他 4.3 秒那一刻胸口往后上半格：两发从两边兜回来，他从中间落下去，两发在他身后上方撞上
const K = add3(up(liMove.at(4.3), 1.2), [-0.5, 0, 0.3]);
const apexTip = liuStaffTip(APEX_THROW);
const pair = homingVolley({ from: apexTip, launchSec: APEX_THROW, target: () => K, count: 2, spreadDeg: 76, fanDeg: 180, elevDeg: 20, armSec: 0.095, intervalSec: 0.008, speedJitter: 0.005, speed: 104, maxTurnDegPerSec: 3400, seekerHalfAngleDeg: 170, groundZ: GROUND, seed: 61 });
// 刘心忠落地以后甩的一发：往上抛、拐下来扎在他刚离开的那块羊毛上（他 5.74 起跳，炮 5.85 扎进去）
const m3Path = flyHoming({ from: liuStaffTip(M3_THROW), dir: norm3(add3(flat(sub3(Zp[4], LIU_PLANT)), [0, 0, 2.6])), launchSec: M3_THROW, target: () => up(Zp[4], 0.3), speed: 48, maxTurnDegPerSec: 800, seekerHalfAngleDeg: 150, groundZ: GROUND, seed: 63 });
// 拉满时又甩一发：冲着他站的那块（Z[6]）胸口高，他迎着炮往东纵，炮从他头顶三格过去、在他刚离开的地方半空炸开（离羊毛顶一格半，不炸坑、不拆羊毛：7-交手 监守者还要撞碎 Z[6]）
const M4_AT = up(Zp[6], 1.5);
const m4Path = flyHoming({ from: liuStaffTip(M4_THROW), dir: norm3(add3(flat(sub3(Zp[6], LIU_PLANT)), [0, 0, 2])), launchSec: M4_THROW, target: () => M4_AT, speed: 48, maxTurnDegPerSec: 500, seekerHalfAngleDeg: 150, groundZ: GROUND, seed: 609 });
const homingMortars: HomingVolleyDef[] = [{ paths: [...pair, m3Path, m4Path] }];
/** 跟炮的机位落后炮几秒（48 米/秒时 3.6 格） */
const M3_CAM_LAG = 0.075;
/** 炮这一刻在哪（没出膛按出膛点、炸了按炸点） */
const shellAt = (path: HomingPath, a: number): V3 => (a < path.launchSec ? path.samples[0]!.p : (homingStateAt(path, a)?.p ?? path.end.at)) as V3;
const pairBlasts = pair.map((p) => pathBlast(p, 2.4)!);
const m3Blast = pathBlast(m3Path, 2.4)!;
const m4Blast = pathBlast(m4Path, 2.4)!;
if (m4Path.end.kind !== 'hit' || m4Blast.sec < feintA.t1) throw new Error(`6-迫击炮：第二发应在他纵开以后半空炸，积出来 ${m4Path.end.kind}@${m4Blast.sec.toFixed(3)}`);
// 停顿、羊毛、镜头按这两个时刻排（常数写在上面）：弹道改了这里会报
if (pair.some((p) => Math.abs(p.end.sec - COLLIDE) > 0.03) || dist3(pair[0].end.at, pair[1].end.at) > 1.6) throw new Error(`6-迫击炮：两发对撞应在 ${COLLIDE}，积出来 ${pair.map((p) => `${p.end.kind}@${p.end.sec.toFixed(3)} ${p.end.at.map((x) => x.toFixed(1))}`)}`);
if (Math.abs(m3Blast.sec - M3_HIT) > 0.03) throw new Error(`6-迫击炮：那一发应在 ${M3_HIT} 炸，积出来 ${m3Path.end.kind}@${m3Blast.sec.toFixed(3)}`);

// ---------- 李樱的姿势 ----------
const cutMove = slashHorizontal(CUT3 - 0.179, { holdFrames: 12 });
// 他站在一格高的羊毛上，黄叛抡弓扫他小腿：刀尖朝前下一架，CLUB 那一刻刀身斜在前下方（看片乙 8：原来往上磕，闪光悬在头顶、弓够不着刀）
const clubParry = parryDown(CLUB - 0.108, -30, { holdFrames: 6 });
// 回旋踢扫过来那一刻他矮身钻下去，同时往上撩一刀，刀和踢过来的那条腿撞在一起（看片乙 10：回旋踢和第一刀同时出）
const kickCut = slashRising(KICK2 - 0.1547, { holdFrames: 3 });
const pick = (pose: PoseKey['pose'], keep: (j: string) => boolean) => Object.fromEntries(Object.entries(pose).filter(([j]) => keep(j))) as PoseKey['pose'];
const isArm = (j: string) => /^(arm|elbow|twist)/.test(j);
// 矮身那几帧：身子、腿照矮身，手上照撩
const duckUnderKick: PoseKey[] = ([
  { t: 1.48, pose: pick(liPoses.crouch, (j) => !isArm(j)), ease: 'in' },
  { t: 1.56, pose: pick(liPoses.duck, (j) => !isArm(j)), ease: 'snap' },
  { t: 1.66, pose: { ...pick(liPoses.duck, (j) => !isArm(j)), pitch: -44 }, ease: 'inOut' },
  ...kickCut.keys.map((k) => ({ ...k, pose: pick(k.pose, isArm) })),
] as PoseKey[]).sort((x, y) => x.t - y.t);
// 招与招之间留 3～5 帧挥过去（原来定住的帧数排满，下一招起手前 1 帧内整个人一甩）
const s1 = slashHorizontal(S1 - 0.179, { holdFrames: 2 });
const s2 = slashRising(S2 - 0.1667, { holdFrames: 1 });
// 第三刀横斩扫进盾面（原来是下劈，刀往他身后下方走，碰不到盾），第四刀从横斩收势直接回手
const s3 = slashHorizontal(S3 - 0.179, { holdFrames: 1 });
const s4 = slashBack(S4 - (fr(3) + fr(5) * 0.55), { holdFrames: 6 });
const a2Parry = parryFlick(A2_PARRY - 0.092, 30, { holdFrames: 8 });
const NOTO = 6.3; // 折线跑着收刀
// 落地时右手虚扣刀柄：同 poses.iaiReady 只往里收 18°（原来收 48° 去够左腰刀柄，右上臂插进身子 2.6 像素，姿势体检）
const LAND_HILT = { armR: 22, armRRoll: 18, elbowR: 72 };
const cut5 = slashRising(CUT5 - 0.1667, { holdFrames: 6 });
const NOTO5 = feintC.t0 + 0.06; // 往回纵、半空里收刀
const GLANCE = endA - 0.3;
const liKeys: PoseKey[] = [
  { t: 0, pose: b5.liEndJoints }, // 接 6-拆恼鬼 段尾落在羊毛上那一下（不接各关节差出 10～30°）
  { t: 0.5, pose: { ...poses.iaiReady, pitch: -26, kneeR: 80, headYaw: 0 }, ease: 'inOut' },
  ...cutMove.keys,
  ...clubParry.keys,
  ...duckUnderKick,
  // 钻过去、落到 C1 这两键只管身子和腿：手从撩完那一下（头顶）直接接三连第一刀的起手（右后），
  //   原来中间两键手先收到身前、0.01 秒后又甩到右后，一帧甩 40～80°（姿势体检）
  { t: 1.76, pose: pick(liPoses.tuck, (j) => !isArm(j)), ease: 'out' },
  { t: 1.86, pose: pick(liPoses.land, (j) => !isArm(j)), ease: 'in' },
  ...s1.keys,
  ...s2.keys,
  ...s3.keys,
  ...s4.keys,
  // 扑：两跳加一纵（跳的腿在 liJoints 里覆盖）
  // 起跳舒展用 out 不用 snap：snap 4～6 帧里头一帧就走五六成，蹲着一帧蹬直（姿势体检）
  { t: 3.43, pose: { ...liPoses.crouch, pitch: -40 }, ease: 'in' },
  { t: 3.5, pose: { ...liPoses.spread, pitch: -20, armR: 30, armRRoll: -40 }, ease: 'out' },
  { t: 3.66, pose: { ...liPoses.land, armRYaw: 0 }, ease: 'in' },
  // 往上纵追崩上天的刘心忠：起跳舒展、收腿往上蹿，两发炮从两边兜回来时半空一拧身，从中间落下去
  { t: 3.76, pose: { ...liPoses.spread, pitch: 8, headPitch: 40, armR: 40, armRRoll: -20, elbowR: 30, legR: -10, legL: -20 }, ease: 'out' },
  { t: 4.02, pose: { ...liPoses.tuck, headPitch: 44, armR: 60, armRRoll: 10, elbowR: 60 }, ease: 'out' },
  { t: 4.26, pose: { ...liPoses.tuck, twist: -50, pitch: -20, headPitch: 20, headYaw: 30, armR: 30, armRRoll: 40, elbowR: 90, armL: 30, armLRoll: 40, elbowL: 90 }, ease: 'inOut' },
  { t: 4.42, pose: { ...liPoses.spread, pitch: -14, twist: 0, headYaw: 0, legR: 30, kneeR: 40, legL: 10, kneeL: 30 }, ease: 'inOut' },
  { t: 4.5, pose: { ...liPoses.land, armRYaw: 0 }, ease: 'in' },
  ...a2Parry.keys,
  { t: NOTO, pose: liPoses.noto, ease: 'inOut' },
  // 拉满对峙：手按刀柄来回纵（腿在 liJoints 里换成跳的），每落一块压低一下再起
  { t: 6.45, pose: { ...poses.iaiReady, headPitch: 14 }, ease: 'inOut' },
  { t: 6.62, pose: { ...poses.iaiReady, headPitch: 22, pitch: -26 }, ease: 'inOut' }, // 看着炮过来，一沉
  { t: feintA.t1, pose: { ...liPoses.land, ...LAND_HILT }, ease: 'in' },
  { t: 6.98, pose: { ...poses.iaiReady, headPitch: 14, headYaw: -8 }, ease: 'out' }, // 身后炸开那一下，头往后一偏
  { t: 7.12, pose: { ...poses.iaiReady, headPitch: 12 }, ease: 'inOut' },
  { t: feintB.t1, pose: { ...liPoses.land, ...LAND_HILT }, ease: 'in' },
  // 刘心忠又甩一发：落地一起身就盯着炮，居合逆袈裟一刀劈开（停 2 帧），刀还没收完就往回纵、半空里收刀入鞘
  { t: cut5.keys[0].t - 0.06, pose: { ...poses.iaiReady, headPitch: 24, pitch: -18 }, ease: 'out' },
  ...cut5.keys,
  { t: NOTO5, pose: { ...liPoses.noto, headPitch: 20 }, ease: 'inOut' },
  { t: feintC.t1, pose: { ...liPoses.land, ...LAND_HILT }, ease: 'in' },
  // 起身抬眼盯着垛柱顶的黄叛（他高出六格：身子前倾 22°，头再仰 40°）；段尾最后 0.3 秒往刘心忠脚边那只感测体一瞟（头往右下：
  //   从这块看它在黄叛右手 15°、往下 15°），瞟着切 6-第四声「他看见」（三看乙 Z1：原来一瞟和「他看见」中间夹着黄叛的「瞄」）
  //   头只仰 15°（看片乙 12-05 #2：前倾 22° 再仰 40°、机位在下巴高往上拍，头和身子中间一道大缝）
  { t: GLANCE - 0.08, pose: { ...poses.iaiReady, headPitch: 15 }, ease: 'out' },
  { t: GLANCE, pose: { ...poses.iaiReady, headPitch: 15 } },
  { t: GLANCE + 0.08, pose: { ...poses.iaiReady, headPitch: 6, headYaw: -42 }, ease: 'snap' },
  { t: endA, pose: { ...poses.iaiReady, headPitch: 5, headYaw: -41 } },
];
const liTrack = poseTrack(liKeys);
// 按跳的进度摆腿、手的那几跳（钻腿、扑刘那一纵、追刘心忠那一纵照关键帧；落 C1 再纵上 C2 那一下只有 0.14 秒，在 liBase 里另排）
const liBounds: Hop[] = liHops.flatMap((s, i) => (s === slipC1 || s === stepC2 || s === leapR || s === zigs[0] ? [] : [{ t0: s.t0, t1: s.t1, side: (i % 2 ? 1 : -1) as 1 | -1 }]));
// 三连、砍盾那几刀站成弓步（右腿在前弯、左腿往后蹬直），不是落在 C2 那一蹲（姿势库的斩只写上身）
const SLASH_STANCE = { legR: 46, kneeR: 58, legL: -32, kneeL: 22, legRRoll: -4, legLRoll: -8 } as const;
// 钻过回旋踢落 C1、一蹬纵上 C2、落成三连的弓步（复看 12-06：原来腿一直是落地那一深蹲，人悬在两块羊毛中间蹲着平移过去，像坐在空中的椅子上）：
//   左脚落 C1 就蹬直、右膝往前提，空中右腿往前伸去够 C2、左腿蹬完往后收，右脚落 C2 屈膝缓冲、第一刀砍中时最深，再起成弓步。
//   坑：落 C1 只着地 0.04 秒，ground 只到 0.07～0.26，髋差不多照腾空的高度放，撑地那条腿膝过 40 脚就够不着羊毛；
//   撑地那几帧脚相对髋前后挪不到 1 像素，不然脚在羊毛上滑。只管腿和前倾：手照三连第一刀的起手，砍中那一刻前倾照关键帧
const LEAP_T0 = 1.8, LEAP_T1 = stepC2.t1 + 0.08;
const isLeapJoint = (j: string) => /^(pitch|leg|knee)/.test(j);
/** 前倾 pitch 下两条大腿在世界里离竖直往前转多少（= 髋角 + pitch）、两膝 */
const leapLegs = (pitch: number, thighR: number, kneeR: number, thighL: number, kneeL: number) => ({ pitch, legR: thighR - pitch, kneeR, legL: thighL - pitch, kneeL, legRRoll: -4, legLRoll: -8 });
const leapTrack = poseTrack([
  { t: LEAP_T0, pose: pick(liTrack(LEAP_T0), isLeapJoint) },
  // 左腿伸下去够 C1：上身压着往前（钻过来是往后退着落，上身直着两腿往前下伸就是坐姿）
  { t: slipC1.t1 - 0.01, pose: leapLegs(-32, 60, 95, 22, 60) },
  { t: slipC1.t1, pose: leapLegs(-28, 57, 92, 8, 38), ease: 'linear' }, // 左脚落 C1
  { t: stepC2.t0, pose: leapLegs(-23, 50, 85, -8, 14), ease: 'linear' }, // 蹬直、右膝往前提
  { t: 1.94, pose: leapLegs(-20, 42, 52, -21, 45), ease: 'linear' },
  { t: 1.975, pose: leapLegs(-17, 31, 31, -22, 58), ease: 'linear' }, // 右腿伸出去够 C2、左腿收
  { t: stepC2.t1, pose: leapLegs(-16, 22, 40, -20, 58), ease: 'linear' }, // 右脚落 C2
  { t: S1, pose: leapLegs(liTrack(S1).pitch, 40, 80, -42, 28) }, // 缓冲最深：髋高同改前（刀砍在弓上那一下刀位不动）
  { t: LEAP_T1, pose: { ...SLASH_STANCE, pitch: liTrack(LEAP_T1).pitch } },
]);
const liBase = (a: number) => {
  const j = liTrack(a);
  if (a > LEAP_T0 && a < LEAP_T1) return { ...j, ...pick(leapTrack(a), isLeapJoint) };
  if (!(a > stepC2.t1 && a < LUNGE0)) return j;
  const w = smoothstep01(win(a, stepC2.t1, stepC2.t1 + 0.08)) * (1 - smoothstep01(win(a, LUNGE0 - 0.12, LUNGE0)));
  const jj = j as Record<string, number>;
  return { ...j, ...Object.fromEntries(Object.entries(SLASH_STANCE).map(([k, v]) => [k, lerp(jj[k] ?? 0, v, w)])) };
};
// 跳着砍、跳着收刀时手上照关键帧的动作，腿换成跳的；进出这几段前后 0.06 秒缓过去（原来一帧换：6.0 秒那一跳右臂一帧甩 104°），段里照原样
const ARM_SPANS: [number, number][] = [[s1.keys[0].t, s4.end], [a2Parry.keys[0].t, a2Parry.end], [NOTO - 0.3, SEC]];
const armsFromTrack = (a: number) => Math.max(...ARM_SPANS.map(([t0, t1]) => smoothstep01(win(a, t0 - 0.06, t0)) * (1 - smoothstep01(win(a, t1, t1 + 0.06)))));
const liJoints = (a: number) => {
  const j = liBase(a);
  const legs = hopJoints(liBounds, liBase, a, { lean: -28 });
  if (!legs) return j;
  const w = armsFromTrack(a);
  return w > 0 ? mixJoints(legs, { ...legs, armR: j.armR, armRRoll: j.armRRoll, armRYaw: j.armRYaw, elbowR: j.elbowR, armL: j.armL, armLRoll: j.armLRoll, elbowL: j.elbowL, twist: j.twist }, w) : legs;
};
const bladeAt = (a: number): BladeAim => {
  // 6-拆恼鬼 段尾刀还拔着：「第三声」这一镜接着拿着，切走以后（画外）才入鞘（看片乙 12-05：原来 6-拆恼鬼 里一帧入鞘）
  if (a < 0.3) return b5.endBladeAim;
  if (a < cutMove.keys[0].t) return sheathed;
  if (a < cutMove.end) return cutMove.blade!(a);
  // 招与招之间刀位都缓过去（原来收招一帧跳回 guard / low、下一招起手又一帧跳到预备刀位）
  if (a < clubParry.end) return bridgeAim(cutMove.blade!(cutMove.end), cutMove.end, clubParry, a) ?? clubParry.blade!(a);
  if (a < kickCut.end) return bridgeAim(clubParry.blade!(clubParry.end), clubParry.end, kickCut, a) ?? kickCut.blade!(a);
  if (a < s1.end) return bridgeAim(kickCut.blade!(kickCut.end), kickCut.end, s1, a) ?? s1.blade!(a);
  if (a < s2.end) return bridgeAim(s1.blade!(s1.end), s1.end, s2, a) ?? s2.blade!(a);
  if (a < s3.end) return bridgeAim(s2.blade!(s2.end), s2.end, s3, a) ?? s3.blade!(a);
  if (a < s4.end) return bridgeAim(s3.blade!(s3.end), s3.end, s4, a) ?? s4.blade!(a);
  if (a < a2Parry.keys[0].t) return lerpAim(s4.blade!(s4.end), blade.low, (a - s4.end) / 0.12);
  if (a < a2Parry.end) return bridgeAim(blade.low, a2Parry.keys[0].t, a2Parry, a) ?? a2Parry.blade!(a);
  if (a < NOTO) return lerpAim(a2Parry.blade!(a2Parry.end), blade.low, (a - a2Parry.end) / 0.12);
  if (a >= cut5.keys[0].t && a < cut5.end) return cut5.blade!(a);
  if (a >= cut5.end && a < NOTO5) return lerpAim(cut5.blade!(cut5.end), blade.low, (a - cut5.end) / Math.max(1e-3, NOTO5 - cut5.end));
  return sheathed;
};
const ZIG_END = zigs[zigs.length - 1].t1;
const liLook = (a: number): V3 => {
  if (a < LUNGE0) return hpLoc(a);
  if (a < 4.33) return liuPos(a);
  if (a < ZIG_END) return add3(liPos(a), flat(sub3(liMove.at(Math.min(a + 0.12, ZIG_END)), liMove.at(Math.max(a - 0.05, 4.33)))));
  if (a > feintB.t1 - 0.05 && a < cut5.end) return LIU_PLANT; // 刘心忠又甩一发：转过去对着来炮劈
  return HP_POST_FEET; // 拉满对峙：一直对着垛柱顶的黄叛，横着纵
};
const liYaw = (a: number) => {
  const p = liPos(a);
  const look = liLook(a);
  const d = sub3(look, p);
  return Math.hypot(d[0], d[1]) < 0.2 ? yawFromTo(p, HP_POST_FEET) : yawFromTo(p, look);
};
const liYawSmooth = (a: number) => smoothYaw(liYaw, a);
export const liYingAt = (a: number): LiYingState => {
  const pose = liftFeet({ ...placePose(liJoints(a), liPos(a), liYawSmooth(a)), ground: groundBlend(a, liAir) });
  return {
    pose,
    blade: bladeAt(a),
    handL: liHops.some((s) => !feints.includes(s) && a > s.t1 - 0.14 && a < s.t1 - 0.04) ? 'wool' : undefined,
    // 贴身钻腿、扑刘高跳与全场折线穿插升级 5 槽高速残影（低速自动隐藏）
    afterimage:
      (a > slipC1.t0 && a < slipC1.t1) ||
      (a > LUNGE0 && a < ZIG_END + 0.04) ||
      feints.some((f) => a > f.t0 && a < f.t1 + 0.03)
        ? 'highSpeed'
        : false,
    trail: [
      { start: CUT3 - 0.08, end: cutMove.end },
      { start: CLUB - 0.06, end: clubParry.end },
      { start: KICK2 - 0.06, end: kickCut.end },
      { start: S1 - 0.06, end: s1.end },
      { start: S2 - 0.06, end: s2.end },
      { start: S3 - 0.06, end: s3.end },
      { start: S4 - 0.06, end: s4.end },
      { start: A2_PARRY - 0.06, end: a2Parry.end },
      { start: CUT5 - 0.06, end: cut5.end },
    ],
  };
};

// ---------- 拔刀剑剑技：一刀三箭一道；三连斩、砍盾一道比一道淡，碎盾那一刀最亮（刀尖三点用 刀位.ts 的 bladePoints，承-姿势.ts 的 strikeArc） ----------
const swordArts: SwordArt[] = [cutMove, s1, s2, s3, s4, cut5].map((m, i): SwordArt => ({ kind: 'arc', arc: strikeArc(liYingAt, ...strikeWindow(m), { intensity: [1, 1, 0.75, 0.55, 1, 0.9][i], seed: 64 + i }) }));

// ---------- 黄叛的姿势 ----------
const hpBlock = { pitch: -10, headPitch: 8, armL: 98, armLRoll: 26, armLYaw: 34, elbowL: 24, armR: 92, armRRoll: -26, armRYaw: -30, elbowR: 30, legR: 34, kneeR: 44, legL: -18, kneeL: 30, twist: 8 };
const kick = roundhouseKick(KICK2 - 0.1467, { holdFrames: 6 });
const CLUB_WIND = { pitch: 6, headPitch: 12, armL: 184, armLRoll: 14, elbowL: 20, armR: 120, armRRoll: 10, elbowR: 60, twist: 34, legR: 34, kneeR: 40, legL: -20, kneeL: 26 };
const hpKeys: PoseKey[] = [
  { t: 0, pose: b5.hpEndJoints },
  { t: 0.07, pose: { ...hpPoses.buried, armR: 160, legL: 40 }, ease: 'out' },
  { t: 0.2, pose: { ...hpPoses.craterCrouch, twist: 0 }, ease: 'snap' },
  // 0.2～1.15 跑、边跑边射：腿在 huangPanAt 里覆盖。弓抡到头顶以后越砸越快（in）：到顶那两三帧几乎不动，砸到刀上那一帧最快、一帧不过 20°
  //   （复看 12-06：原来顶上定 3 帧再 snap，头一帧就甩完一半、身子一帧从侧对转成背对）；
  //   左臂举过头往外张（roll +14、肘弯 20）：原来往里收 16°、肘弯 30，前臂插进头 4.6 像素（姿势体检）
  { t: 1.15, pose: CLUB_WIND, ease: 'out' },
  // 弓梢正砸在他刀身中段（弓.tsx 的 bowPointWorld 量的：左臂压到 90°、往外翻 20°）
  { t: CLUB, pose: { pitch: -20, headPitch: 18, armL: 90, armLRoll: -20, elbowL: 6, armR: 40, armRRoll: -20, elbowR: 40, twist: -30, legR: 46, kneeR: 60, legL: -24, kneeL: 30 }, ease: 'in' },
  // armLYaw 上一键在段头（抡到头顶那一键没写它）：照原来 snap 过来，段头炸出来那几帧、抡弓时这一转都不变
  { t: CLUB, pose: { armLYaw: 29 }, ease: 'snap' },
  { t: CLUB + 0.1, pose: { pitch: -14, armL: 70, twist: -40 }, ease: 'out' },
  // 踢完收腿（最后一键 1.94）直接抬弓挡：原来 1.95 再给一键，0.6 帧里右臂外展 36°、左肘 46° 一帧甩过去（姿势体检）
  ...kick.keys,
  { t: S1 - 0.04, pose: hpBlock, ease: 'out' },
  { t: S1 + 0.05, pose: { ...hpBlock, pitch: 8, headPitch: -4 }, ease: 'snap' },
  { t: S2 - 0.04, pose: { ...hpBlock, armL: 120, armR: 116 }, ease: 'inOut' },
  { t: S2 + 0.05, pose: { ...hpBlock, armL: 132, armR: 126, pitch: 12 }, ease: 'snap' },
  { t: S3 - 0.05, pose: { ...hpBlock, armL: 60, armR: 50, pitch: -4 }, ease: 'inOut' },
  { t: S4, pose: { ...hpBlock, armL: 40, armR: 30, pitch: 4 }, ease: 'inOut' },
  { t: S4 + 0.04, pose: { ...hpPoses.hitBack, pitch: 30 }, ease: 'snap' },
  { t: 3.1, pose: hpPoses.tumble, ease: 'out' },
  { t: 3.2, pose: hpPoses.slideBack, ease: 'in' },
  { t: 3.4, pose: { ...hpPoses.slideBack, legR: 60, legL: 70 } },
  { t: 3.52, pose: hpPoses.craterCrouch, ease: 'snap' },
  // 3.62～4.52 疾跑、4.52～4.84 踩墙：覆盖
  { t: 4.84, pose: { ...hpPoses.craterCrouch, pitch: -20 }, ease: 'in' },
];
const hpTrack = poseTrack(hpKeys);
// 拉弓几成
const shotRel = arrowPlans.slice(0, 3).map((p) => p.release);
const wallRel = arrowPlans.slice(3).map((p) => p.release);
const DRAW_FULL = 7.0;
const bowPull = (a: number) => {
  if (a < 0.25) return 0;
  if (a < shotRel[0]) return smoothstep01(win(a, 0.25, shotRel[0] - 0.02));
  if (a < shotRel[2] + 0.03) return shotRel.some((r) => a >= r && a < r + 0.012) ? 0.2 : 1; // 连射：一放就搭下一支
  if (a < 4.9) return 0;
  if (a < wallRel[2] + 0.05) {
    const next = wallRel.find((r) => r + 0.05 > a)!;
    return a >= next ? 0.1 : smoothstep01(win(a, next - 0.25, next - 0.03));
  }
  if (a < 6.35) return 0;
  return smoothstep01(win(a, 6.35, DRAW_FULL));
};
/** 举弓的胳膊举几成（和弦拉几成分开：放箭那一帧弦一松，胳膊不跟着掉下来再举起来；原来按拉弦摆，每放一箭两臂一帧掉 70°，姿势体检）。
 *  边冲边射：举到射完一直举着，接抡弓那一下（easeSeams）；墙顶边走边射：三箭射完放到一成五，6.35 起跟着拉满举起来 */
const bowRaise = (a: number) => {
  if (a < 1.15) return smoothstep01(win(a, 0.25, shotRel[0] - 0.02));
  if (a < wallRel[2] + 0.05) return lerp(0.15, 1, smoothstep01(win(a, 4.9, wallRel[0] - 0.03)));
  if (a < 6.35) return lerp(1, 0.15, smoothstep01(win(a, wallRel[2] + 0.05, wallRel[2] + 0.25)));
  return Math.max(0.15, bowPull(a));
};
const hpYawRaw = (a: number) => {
  if (a < BURST) return 90; // 埋着：脸朝西（6-拆恼鬼 末）
  if (a < 0.2) return lerp(90, -90 + 360, smoothstep01(win(a, BURST, 0.2))) - 360; // 拧过来朝东
  if (a < 1.36) return yawFromTo(hpLoc(a), L3);
  if (a < 1.75) return yawFromTo(HP_A, L3) + 200 * smoothstep01(win(a, 1.36, 1.7)); // 回旋踢转一圈多
  if (a < S4) return nearAngle(yawFromTo(HP_A, L3) + 200, yawFromTo(hpLoc(a), liPos(a)));
  if (a < 3.52) return nearAngle(yawFromTo(HP_A, L3) + 200, yawFromTo(HP_D, C2)); // 背朝东北飞出去、仰面朝西南滑
  if (a < 3.9) return yawFromTo(HP_E, HP_E2);
  if (a < 4.52) return yawFromTo(HP_E2, HP_F);
  if (a < 4.84) return 0; // 脸朝北墙踩上去
  return yawFromTo(hpLoc(a), liPos(a));
};
// 黄叛不贴地的时候：埋着、被碎盾掀飞、蹿墙、跳上垛柱，还有两段疾跑（疾跑.ts 的姿势自己算髋高，ground 0）
const hpOffGround = (t: number) => t < BURST || (t > S4 && t < 3.2) || (t >= 4.52 && t < 4.84) || (t > 6.05 && t < HP_POST) || (t >= 0.2 && t < 1.15) || (t >= 3.62 && t < 4.52);
// 回旋踢那一圈要快，追得紧些
const hpYaw = (a: number) => smoothYaw(hpYawRaw, a, a > 1.36 && a < 1.75 ? 0.6 : 0.3);
// 站上垛柱以后拉弓瞄他：瞄点跟着他胸口（承-走位.ts 的 trackPoint，6-第四声 接着用同一套），弓、弓前风扇都按瞄点转（看片乙：边蓄风扇边挪着瞄）；落上去那 0.2 秒从走道上的瞄法缓过来
const hpAimPt = (a: number) => trackPoint(liChest, a);
const hpAim = (a: number) => {
  const p = hpLoc(a);
  const before = { yaw: hpYaw(a), pitch: pitchTo(p, liChest(a)) };
  if (a < HP_POST) return before;
  const now = bowAimAt(p, hpAimPt(a));
  const k = smoothstep01(win(a, HP_POST, HP_POST + 0.2));
  return { yaw: lerp(before.yaw, nearAngle(before.yaw, now.yaw), k), pitch: lerp(before.pitch, now.pitch, k) };
};
const huangPanRaw = (a: number): HuangPanState => {
  const p = hpLoc(a);
  const yaw = hpYaw(a);
  let pose;
  if (a >= 0.2 && a < 1.15) {
    // 疾跑拉弓：腿用跑步、两臂照拉弓
    const gait = hpGait1(a);
    const run = sprintPose(p, yaw, gait.cycles, gait.v, HP_RUN1);
    const d = drawBowPose(p, yaw, 0, 0, bowRaise(a));
    pose = { ...run, armL: d.armL, armLYaw: d.armLYaw, armLRoll: 0, armR: d.armR, armRYaw: d.armRYaw, armRRoll: 0, headYaw: 0 };
  } else if (a >= 3.62 && a < 4.52) {
    const gait = hpGait2(a);
    pose = sprintPose(p, yaw, gait.cycles, gait.v, HP_RUN2);
  } else if (a >= 4.52 && a < 4.84) {
    const k = ((a - 4.52) % 0.08) / 0.08;
    const s = Math.floor((a - 4.52) / 0.08) % 2 ? 1 : -1;
    pose = placePose(full({ ...liPoses.wallStep, legR: s > 0 ? 96 - 80 * k : -10 + 60 * k, legL: s > 0 ? -10 + 60 * k : 96 - 80 * k, armR: -40 * s, armL: 40 * s }), p, yaw);
  } else if (a >= 4.9) {
    const aim = hpAim(a);
    pose = drawBowPose(p, aim.yaw, 0, aim.pitch, bowRaise(a));
    if (a > 4.9 && a < 5.6) {
      const s = Math.sin((a - 4.9) * 18) * 24;
      pose = { ...pose, legR: s, legL: -s, kneeR: 10 + Math.max(0, -s), kneeL: 10 + Math.max(0, s) };
    }
  } else pose = placePose(hpTrack(a), p, yaw);
  const air = (a > S4 && a < 3.2) || (a >= 4.52 && a < 4.84) || (a > 6.05 && a < HP_POST);
  const flip = a > S4 && a < 3.2 ? -40 * smoothstep01(win(a, S4, 3.2)) : 0;
  const lying = a < BURST ? lyingLoc(H3) : null;
  return {
    pose: liftFeet(withFlip({ ...pose, ...(lying ? { loc: lying } : {}), ground: groundBlend(a, hpOffGround) }, flip)),
    bowPull: bowPull(a),
    hurt: a >= S4 && a < S4 + 0.25,
    afterimage: (a > 0.2 && a < 1.15) || (a > S4 && a < 3.22) || (a > 3.62 && a < 4.84) ? 'highSpeed' : false,
  };
};
// 几段姿势接缝处缓过去（原来一帧换：起跑、收住抡弓、爬起来疾跑、蹿墙、上墙站起、边走边射，腿一帧甩 50～70°、胳膊 100～200°，姿势体检）：
//   收住抡弓那一下缓在接缝前（抡弓从 1.15 那一键起照原样，砸刀那一下不动），别的缓在接缝后
export const huangPanAt = easeSeams(huangPanRaw, [{ t: 0.2 }, { t: 1.15, before: true, dur: 0.1 }, { t: 3.62 }, { t: 4.52 }, { t: 4.84 }, { t: 4.9, dur: 0.1 }]);

// ---------- 弓前鼓风机（黄叛拉满风矢；6-第四声 放箭，同一个种子接着转） ----------
/** 风扇开始转的故事秒、种子（6-第四声 接着转、放箭后 0.25 秒不再出风） */
export const windArrow = { spinStart: storyAt(key, screenOf(FAN_ON)), windStop: storyAt('6-第四声', RELEASE_A7 + 0.25), seed: 81 };
// 放箭那一刻瞄的是门洞前那块上他的胸口（6-第四声 他落上去以后黄叛的瞄点停在这里）
const releaseAim = bowAimAt(HP_POST_FEET, up(onWool(LI_PARRY_CELL), 1.2));
/** 放箭时箭尖（6-第四声 放箭从这里起） */
export const windTip = releaseAim.tip;
export const windAim = { yaw: releaseAim.yaw, pitch: releaseAim.pitch };
/** 拉满以后弓前风扇跟着弓转：这一刻的箭尖、朝向 */
const fanAt = (a: number) => bowAimAt(HP_POST_FEET, hpAimPt(a));

// ---------- 停顿、打中、碎方块 ----------
// 抡弓砸在刀身中段（刀位.ts 的 bladePoints 按骨架求刀根、刀尖）
const bladeOf = (a: number) => bladePoints(liYingAt(a).pose, bladeAt(a));
// ---------- 护盾（刘心忠隔空张在黄叛身前；第三刀砍裂，第四刀碎）：刀尖扫进盾面那一刻 ----------
/** 刀尖进盾面多深（正 = 还在他这边） */
const tipDepth = (a: number) => dot(sub3(bladeOf(a).tip, SHIELD_AT), shieldDir);
/** 刀尖投到盾面上那一点（裂纹从这里起） */
const tipOnShield = (a: number): V3 => sub3(bladeOf(a).tip, scale3(shieldDir, tipDepth(a)));
for (const t of [S3, S4]) {
  const side = Math.abs(dot(sub3(tipOnShield(t), SHIELD_AT), [-shieldDir[1], shieldDir[0], 0]));
  if (tipDepth(t) > 0.04 || tipDepth(t - fr(2)) <= 0 || side > 1.1) throw new Error(`6-迫击炮：${t} 那一刀刀尖该正扫进盾面，算出来深 ${tipDepth(t).toFixed(2)}、两帧前 ${tipDepth(t - fr(2)).toFixed(2)}、离盾心横 ${side.toFixed(2)}`);
}
// 第三刀砍裂、第四刀碎（护盾裂纹.ts 画裂纹、碎片、闪光；这两下不再记成 hits）。
//   第三刀只出裂纹和少量火星，大闪光、灯留给碎的那一下（复看乙 M5：两下都是一大团闪光，#187 才看清他）
const shieldHits: ShieldHitDef[] = [
  { t: S3, at: tipOnShield(S3), kind: 'blade', dir: norm3(sub3(bladeOf(S3 + fr(1)).tip, bladeOf(S3 - fr(1)).tip)), strength: 1.8, look: { flash: 0.2, sparkScale: 0.2, light: { scale: 0.3 } } },
  // 碎盾碎块放大并拉快飞散速度、补亮边与实心片质感，配合下方 S4 定向气浪环强化碎盾冲击感
  { t: S4, at: tipOnShield(S4), kind: 'blade', dir: norm3(sub3(bladeOf(S4 + fr(1)).tip, bladeOf(S4 - fr(1)).tip)), strength: 2.4, shatter: true, shards: { fine: 1.35, speed: 1.55, glow: 1.1, solid: 0.35, life: 1.25 } },
];
const clubBlade = bladeOf(CLUB);
const clubContact = lerpV(clubBlade.root, clubBlade.tip, 0.47) as V3;
// 回旋踢：刀尖和他右脚碰上的那一点
const kickContact = lerpV(bladeOf(KICK2).tip, pointAt(huangPanAt(KICK2).pose, 'footR'), 0.5) as V3;
// 三连斩里刘心忠从侧面甩一发进来（看片乙 10：刘心忠只张了一次盾）：他走到 LIU_CAST 那一下甩，炮兜一个弯从东北上方扎向他，
//   他第二刀上撩顺手劈开，两半往两边飞开、半空炸（离地两格多，不炸坑），黄叛被掀得退一步；刘心忠接着给黄叛张盾
const s2Blade = bladeOf(S2);
const M0_CUT_AT = lerpV(s2Blade.root, s2Blade.tip, 0.75) as V3;
const m0Pts = [
  { t: M0_THROW, p: liuStaffTip(M0_THROW) },
  { t: 2.115, p: up(lerpV(liuStaffTip(M0_THROW), M0_CUT_AT, 0.5) as V3, 2.6) },
  { t: 2.287, p: add3(M0_CUT_AT, [2.3, 1.2, 0.9]) },
  { t: S2, p: M0_CUT_AT },
];
// 劈中以后接着往前飞一截：cutShell 要它在劈的那一刻还在飞
const m0 = timedSpline([...m0Pts, { t: S2 + 0.3, p: add3(M0_CUT_AT, scale3(timedSpline(m0Pts).vel(S2 - 0.004), 0.3)) }]);
const m0Path = scriptedHomingPath(m0, M0_THROW, S2 + 0.3, 'timeout', 605);
const s2Sweep = norm3(sub3(bladeOf(S2 + 1 / 120).tip, bladeOf(S2 - 1 / 120).tip));
// 劈中当场炸（用户 12-05，3303：「被打倒还往前飞？不应该是立刻爆炸吗」），两半都在刀上炸开（还在「三连」里，小一号）
const m0Cut = cutShell({ path: m0Path, sec: S2, bladeDir: s2Sweep, splitSpeed: 7, keep: 0.5, fates: [{ kind: 'explode', afterSec: 0.002, size: 1.0 }, { kind: 'explode', afterSec: fr(1), size: 0.7 }], groundZ: GROUND, seed: 605 });
// 对峙里那一发：杖头往上一抛、从东边上方扎向他（0.24 秒），他逆袈裟（左下往右上）一刀劈开：两半往他左右两边擦过去，
//   北边那半个在他身后半空炸开（离羊毛顶一格多，不炸坑），南边那半个哑火掉在地上
const cut5Blade = bladeOf(CUT5);
const M5_CUT_AT = lerpV(cut5Blade.root, cut5Blade.tip, 0.75) as V3;
// 劈中那一刻炮正冲着他脖子平着扎过来（劈在肩高）：两半各往两边张开，从他左右两边擦过去；平着进来，北边那半个才炸得在半空
const m5In = norm3(sub3(up(liPos(CUT5), 1.6), M5_CUT_AT));
const m5Pts = [
  { t: M5_THROW, p: liuStaffTip(M5_THROW) },
  { t: M5_THROW + 0.1, p: up(lerpV(liuStaffTip(M5_THROW), M5_CUT_AT, 0.35) as V3, 2.8) },
  { t: CUT5 - 0.05, p: add3(M5_CUT_AT, add3(scale3(m5In, -1.6), [0, 0, 0.2])) },
  { t: CUT5, p: M5_CUT_AT },
];
const m5 = timedSpline([...m5Pts, { t: CUT5 + 0.3, p: add3(M5_CUT_AT, scale3(timedSpline(m5Pts).vel(CUT5 - 0.004), 0.3)) }]);
const m5Path = scriptedHomingPath(m5, M5_THROW, CUT5 + 0.3, 'timeout', 651);
const cut5Sweep = norm3(sub3(bladeOf(CUT5 + 1 / 120).tip, bladeOf(CUT5 - 1 / 120).tip));
// 劈中当场炸（同 m0，用户 12-05 说片内同类一起改）
const m5Cut = cutShell({ path: m5Path, sec: CUT5, bladeDir: cut5Sweep, splitSpeed: 9, keep: 0.5, fates: [{ kind: 'explode', afterSec: 0.002, size: 1.2 }, { kind: 'explode', afterSec: fr(1), size: 0.8 }], groundZ: GROUND, seed: 651 });
const bowContact = (a: number) => add3(up(hpLoc(a), 1.3), scale3(flat(sub3(liPos(a), hpLoc(a))), 0.55));
const hits: HitEvent[] = [
  { t: BURST, at: up(H3, 0.3), kind: 'wall', strength: 1.6, dir: [1, 0, 0.3] }, // 从碎块里炸出来
  // 一刀三箭：火星沿刀刃一溜、箭打着转弹飞（画面画；刀身按横斩扫过的那条线近似）
  ...arrowPlans.slice(0, 3).map((p): HitEvent => ({ t: p.arrive, at: p.to, kind: 'parry', strength: 1.1, dir: flat(sub3(p.to, p.from)), blade: bladeAcross(p), arrowVel: arrowVelOf(p), deflect: p.outDir })),
  // 弓身对刀：两边硬碰、各往后一推
  { t: CLUB, at: clubContact, kind: 'clash', strength: 1.6, dir: [0, 0, -1], push: flat(sub3(liPos(CLUB), hpLoc(CLUB))) },
  { t: S1, at: bowContact(S1), kind: 'clash', strength: 1.3, dir: flat(sub3(hpLoc(S1), liPos(S1))), push: flat(sub3(hpLoc(S1), liPos(S1))) },
  { t: KICK2, at: kickContact, kind: 'clash', strength: 1.5, dir: flat(sub3(hpLoc(KICK2), liPos(KICK2))), push: flat(sub3(hpLoc(KICK2), liPos(KICK2))) }, // 撩上去的刀磕在踢过来的脚上
  { t: S2, at: m0Cut.at, kind: 'cleave', strength: 1.8, dir: flat(sub3(M0_CUT_AT, liPos(S2))), sweep: s2Sweep, cutNormal: m0Cut.normal }, // 顺手劈开侧面飞来那一发
  // 劈开的那半个在半空、贴着两个人炸：照半个的大小（1.0），不出尘柱、黑烟，余烬、金线留三成（火团活 0.24～0.53 秒，一定拖进「盾」头几帧，压小了才不挡他）
  ...m0Cut.blasts.map((b): HitEvent => ({ t: b.sec, at: b.at, kind: 'explosion', strength: 1.2, look: { size: b.size, smoke: false, embers: 0.3, trails: 0.3 } })),
  { t: S4 + 0.02, at: up(HP_C, 1.0), kind: 'boom', strength: 1.4, dir: scale3(shieldDir, -1) },
  { t: 3.2, at: HP_D, kind: 'land', strength: 1.6, dir: [0, 0, -1] },
  ...smashCells.map((c, i): HitEvent => ({ t: smashAt[i], at: G4(c[0] + 0.1, -50.4, c[2] + 0.5), kind: 'wall', strength: 0.7, dir: [1, 0, 0] })), // 接：撞碎羊毛（白絮）
  // 刘心忠 117 m/s 超高速火箭跳起爆：保留满血 3 层炽金定向推冲气环 + 爆坑级大坑；收敛火球与浮尘圆球（size 3.5 / embers 0.35）保证「仰拍」镜清澈通透不糊主体
  {
    t: ROCKET2,
    at: up(LIU_CAST, 0.2),
    kind: 'explosion',
    strength: 2.0,
    look: {
      tier: 'mountain',
      size: 3.5,
      crater: 0,
      trails: 0.4,
      embers: 0.35,
      light: { scale: 0.7 },
      rocketBoost: { dir: liuLaunchDir, radius: 6.4, rings: 3, style: 'rocket', intensity: 1.05 },
    },
  },
  // 两发高空 104 m/s 追踪炮对撞：爆墙级空中双爆火浪与折射冲击波（不炸坑；双光各压 0.62 防叠加洗白）
  ...pairBlasts.map((b): HitEvent => ({ t: b.sec, at: b.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 3.4, crater: 0, trails: 0.45, embers: 0.4, light: { scale: 0.62 } } })),
  // 从 19.8 格高空以 96 m/s 高速俯冲砸落，加重落地冲击档位（配合下方 pressedBlocks 砸出压斜地砖）
  { t: LIU_LAND, at: LIU_PLANT, kind: 'land', strength: 1.5, dir: [0, 0, -1] },
  { t: A2_PARRY, at: arrowPlans[4].to, kind: 'parry', strength: 1.2, dir: norm3(arrowPlans[4].outDir!), blade: bladeUp(arrowPlans[4]), arrowVel: arrowVelOf(arrowPlans[4]), deflect: arrowPlans[4].outDir },
  // 乱战第三发扎在李樱刚离开的羊毛：实心巨石与贯墙级北墙大坑（breaks）担纲主角，压低近景动态光强与火球尺度防白羊毛过曝洗白（f=384）
  { t: m3Blast.sec, at: m3Blast.at, kind: 'explosion', strength: 2.0, look: { tier: 'mountain', size: 2.4, crater: 0, trails: 0.3, embers: 0.35, light: { scale: 0.06 } } },
  // 拉满对峙半空爆炸：爆墙级火浪与折射波，crater: 0 保护 Z[6] 羊毛留给后段，压低近景局部动态光强防白羊毛洗白（f=444）
  { t: m4Blast.sec, at: m4Blast.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: 2.4, crater: 0, trails: 0.35, embers: 0.4, light: { scale: 0.05 } } },
  { t: CUT5, at: m5Cut.at, kind: 'cleave', strength: 1.8, dir: flat(sub3(M5_CUT_AT, liPos(CUT5))), sweep: cut5Sweep, cutNormal: m5Cut.normal }, // 对峙里劈开那一发
  // 居合劈开当场在刀上炸：火团照半个的大小，不挡他
  ...m5Cut.blasts.map((b): HitEvent => ({ t: b.sec, at: b.at, kind: 'explosion', strength: 1.8, look: { tier: 'mountain', size: b.size * 1.3, crater: 0, trails: 0.35, embers: 0.38, light: { scale: 0.12 } } })),
  // 墙顶射下来那两支扎进他刚离开的羊毛
  ...arrowPlans.filter((p) => p.after === 'stick').map((p): HitEvent => ({ t: p.arrive, at: p.to, kind: 'impale', strength: 0.5, dir: norm3(sub3(p.to, p.from)) })),
];
// 环境交互：黄叛两段疾跑每一步一声、一噗（强者踩出浅坑细裂纹），刘心忠落进场子、挪步，黄叛落上垛柱。他踩的都是羊毛，不记
const liuSteps = [1.35, 1.55, 1.75];
const hpRun = (gait: typeof hpGait1, opts: SprintOpts) => (t: number): SprintSample => ({ loc: hpLoc(t), yaw: hpYaw(t), ...gait(t), opts });
const env: EnvDef[] = [
  { kind: 'steps', t: 0.2, steps: sprintSteps(hpRun(hpGait1, HP_RUN1), 0.2, 1.15), strong: true, by: '人', seed: 621 },
  { kind: 'steps', t: 3.62, steps: sprintSteps(hpRun(hpGait2, HP_RUN2), 3.62, 4.52), strong: true, by: '人', seed: 622 },
  { kind: 'landing', t: liuLanded, at: LIU_R0, strength: 1.2, cracks: false, seed: 623 }, // 6-拆恼鬼 段尾从墙顶炸自己崩下来
  { kind: 'steps', t: liuSteps[0], steps: liuSteps.map((t) => ({ t, at: liuPos(t), dir: flat(sub3(LIU_CAST, LIU_R0)) })), by: '人', seed: 624 },
  { kind: 'landing', t: HP_POST, at: HP_POST_FEET, strength: 0.6, seed: 625 },
];
// 刘心忠从 19.8 格高空俯冲砸落 LIU_PLANT：改用 surfaceOnly 原版挖掘裂纹表现重落龟裂，
// 避免在 (-866..-864, -52, 218..220) 顶起 1.2～1.55m 高压斜块活埋 6-第四声 刘心忠并跨四段遮死监守者南侧视廊
const pressedBlocks: PressedBlockDef[] = [
  {
    t: LIU_LAND,
    at: LIU_PLANT,
    radius: 2.2,
    crackRadius: 3.6,
    surfaceOnly: true,
    crackStageRange: [4, 8],
    seed: 626,
  },
];
const breaks: BreakDef[] = [
  // 黄叛从前段塌墙坑里二次震碎残砖冲出：爆墙级连体飞石与金色亮线喷涌而出，中心在墙内不挖穿 x=-907 地板
  {
    t: BURST,
    kind: 'sphere',
    center: g(-909.6, -48.8, 219.5),
    radius: 3.4,
    verticalScale: 0.6,
    preset: 'mortarBig',
    maxDebris: 200,
    chips: 650,
    rimTilt: { width: 1.8, maxDeg: 24, maxLift: 0.36, maxCount: 45 },
    fling: { push: 32, spread: 14, lift: 12 },
    seed: 601,
  },
  // 火箭跳脚下爆坑级炸地大坑：坑心贴着 LIU_CAST 脚后偏西，轰出大坑 + 宽阔压斜坑沿（跨段留痕），同时留足安全距护住 7-碎盾 刘心忠立盾点 (-869,-52,225)
  {
    t: ROCKET2,
    kind: 'sphere',
    center: g(-872.8, -51.0, 221.8),
    radius: 3.7,
    verticalScale: 0.6,
    preset: 'mortarBig',
    ragged: 0.55,
    maxDebris: 420,
    chips: 1200,
    rimTilt: { width: 2.2, maxDeg: 28, maxLift: 0.48, density: 0.68, maxCount: 90 },
    seed: 602,
  },
  // 乱战第三发贯墙级轰炸：扎进北墙根与 Z[4]，轰塌矮墙并留永久大坑，同时安全避开 6-第四声 门洞口站位 [-876,-51,213] 与 Z[6]
  {
    t: m3Blast.sec,
    kind: 'sphere',
    center: g(-879.8, -50.6, 214.0),
    radius: 4.4,
    verticalScale: 0.62,
    preset: 'mortarBig',
    maxDebris: 420,
    chips: 1200,
    seed: 603,
  },
  // 撞了没碎（12-05 自查，帧是第五轮段内帧）：他从回旋踢底下钻过去，身子蹭着西南那根柱子的上半格（116～123 帧，23 米/秒），蹭掉那一格；
  //   往上纵追刘心忠，头擦过北边墙角那一格深板岩砖（249 帧，84 米/秒），擦掉
  { t: actionTime(116 / 60, stops), kind: 'sphere', center: g(-892.5, -49.5, 221.5), radius: 0.55, push: flat(sub3(C1, L3)), maxDebris: 6, chips: 60, seed: 609 },
  { t: actionTime(249 / 60, stops), kind: 'sphere', center: g(-873.5, -44.5, 222.5), radius: 0.55, push: norm3(liChaseSpline.vel(actionTime(249 / 60, stops))), maxDebris: 6, chips: 60, seed: 610 },
  // 掀翻：黄叛被碎盾掀飞砸在路边深板岩地上（用户 12-05，3367：「撞了方块，为什么不撞碎方块」）：落地砸出浅坑、坑沿地砖掀起，仰面滑过去犁开一道沟（爆墙级）
  { t: 3.16, kind: 'sphere', center: g(-888.6, -51.45, 215.7), radius: 1.4, verticalScale: 0.5, preset: 'mortarBig', maxDebris: 40, chips: 220, rimTilt: { width: 1.2, maxDeg: 26, maxLift: 0.4, maxCount: 14 }, fling: { push: 8, spread: 6, lift: 7 }, seed: 607 },
  { t: 3.17, t1: 3.24, kind: 'capsule', from: g(-888.8, -51.5, 215.6), to: g(-887.0, -51.5, 215.4), radius: 0.55, push: flat(sub3(HP_E, HP_D)), seed: 608 },
];
// 超高速破风锥、3D 速度流线与动能缎带：刘心忠 117 m/s 火箭跳（远超原版激流 III 60 m/s 静止冲刺）、李樱 94 m/s 追跳与 80～96 m/s 全场折线闪冲、黄叛冲出/掀飞/疾跑踩墙
const speedDashes: SpeedDashSpec[] = [
  // 刘心忠接前段火箭跳高空下坠
  {
    t0: 0,
    t1: liuLanded,
    posAt: (a) => up(liuPos(a), 1.0),
    style: 'rocket',
    minSpeed: 15,
    fullSpeed: 42,
    cone: { radius: 1.5, length: 4.8, rings: 2, opacity: 0.88 },
    streaks: { count: 32, radiusRange: [1.0, 3.6], alpha: 0.9 },
    ribbon: { lengthSec: 0.14, width: 0.42 },
    seed: 671,
  },
  // 刘心忠仰拍 117 m/s 火箭跳（116.9 m/s 爆冲 19.8 格高空 + 95.8 m/s 反冲急降）：满配马赫破风锥 + 48 条 3D 流线 + 炽金缎带
  {
    t0: ROCKET2,
    t1: LIU_LAND,
    posAt: (a) => up(liuPos(a), 1.0),
    style: 'rocket',
    minSpeed: 16,
    fullSpeed: 96,
    cone: { radius: 1.85, length: 6.2, lead: 1.05, rings: 3, opacity: 1.0 },
    streaks: { count: 48, radiusRange: [1.0, 4.4], length: 1.35, width: 0.025, alpha: 1.0 },
    ribbon: { lengthSec: 0.16, width: 0.5, opacity: 1.0 },
    seed: 672,
  },
  // 李樱扑刘（83～96 m/s）+ 94 m/s 9.0 格爆发追跳 + 82～92 m/s 全场羊毛折线闪冲
  {
    t0: LUNGE0,
    t1: ZIG_END,
    posAt: liChest,
    style: 'wind',
    minSpeed: 18,
    fullSpeed: 80,
    cone: { radius: 1.4, length: 4.8, rings: 2, opacity: 0.88 },
    streaks: { count: 38, radiusRange: [1.0, 3.8], alpha: 0.92 },
    ribbon: { lengthSec: 0.14, width: 0.4 },
    seed: 673,
  },
  // 李樱拉满对峙中迎炮 75～85 m/s 来回闪冲
  {
    t0: feintA.t0,
    t1: feintC.t1,
    posAt: liChest,
    style: 'wind',
    minSpeed: 18,
    fullSpeed: 74,
    cone: { radius: 1.25, length: 4.0, rings: 2, opacity: 0.8 },
    streaks: { count: 30, radiusRange: [0.9, 3.2], alpha: 0.86 },
    ribbon: { lengthSec: 0.12, width: 0.36 },
    seed: 674,
  },
  // 黄叛破壁冲出连射
  {
    t0: 0.2,
    t1: 1.15,
    posAt: hpChest,
    style: 'knockback',
    minSpeed: 16,
    fullSpeed: 32,
    cone: { radius: 1.2, length: 3.8, rings: 2, opacity: 0.8 },
    streaks: { count: 26, radiusRange: [0.9, 2.8], alpha: 0.82 },
    ribbon: { lengthSec: 0.12, width: 0.34 },
    seed: 675,
  },
  // 黄叛被碎盾掀飞
  {
    t0: S4,
    t1: 3.22,
    posAt: hpChest,
    style: 'knockback',
    minSpeed: 12,
    fullSpeed: 28,
    cone: { radius: 1.25, length: 3.8, rings: 2, opacity: 0.85 },
    streaks: { count: 26, radiusRange: [0.9, 2.8], alpha: 0.85 },
    ribbon: { lengthSec: 0.12, width: 0.36 },
    seed: 676,
  },
  // 黄叛爬起全力疾冲 + 踩墙蹿上北墙东段
  {
    t0: 3.62,
    t1: 4.84,
    posAt: hpChest,
    style: 'knockback',
    minSpeed: 18,
    fullSpeed: 36,
    cone: { radius: 1.3, length: 4.2, rings: 2, opacity: 0.85 },
    streaks: { count: 32, radiusRange: [1.0, 3.2], alpha: 0.88 },
    ribbon: { lengthSec: 0.14, width: 0.38 },
    seed: 677,
  },
];
// 定向冲击推冲环：黄叛破墙残砖炸出 + 刀劈碎盾爆裂气浪（ROCKET2 火箭跳推冲环已挂在 hits.look.rocketBoost 上）
const boostRings: BoostRingDef[] = [
  { t: BURST, at: g(-908.2, -49.8, 219.5), dir: [1, 0, 0.15], radius: 4.8, rings: 2, style: 'knockback', intensity: 0.78, seed: 681 },
  { t: S4, at: SHIELD_AT, dir: scale3(shieldDir, -1), radius: 5.4, rings: 3, style: 'wind', intensity: 0.88, seed: 682 },
];

// ---------- 羊毛（李樱落脚垫的；黄叛冲过去撞飞、炮炸飞的） ----------
const woolPlaced = [
  { t: slipC1.t1 - 0.07, cell: C1cell },
  { t: stepC2.t1 - 0.07, cell: C2cell },
  { t: lunge1.t1 - 0.07, cell: lungeCells[0] },
  { t: lunge2.t1 - 0.07, cell: lungeCells[1] },
  { t: leapR.t1 - 0.07, cell: RcellLi },
  ...zigs.map((s, i) => ({ t: s.t1 - 0.07, cell: Z[i] })),
];
const woolGoneList = [
  ...smashCells.map((cell, i) => ({ t: smashAt[i], cell })),
  { t: M3_HIT - fr(0.5), cell: Z[4] }, // 错开半帧：M3_HIT 正落整帧，那一帧 PlacedWool 不画了、碎块还没出来，空一帧（同 7-监守者钻出）
];
/** 到本段为止放着的羊毛（故事秒） */
export const woolSpans06 = woolSpans(key, stops, woolPlaced, woolGoneList, b5.woolSpans05);

// ---------- 振动（照原版，承-走位.ts；全在第三声的冷却里：只亮感测体）：脚步、落地按 env 的逐步落脚，踩在羊毛上的不出。
// 黄叛在西边墙洞里炸出碎块、出洞那一步（x −905 以西）：到西边 x −915 那几只感测体的线都被墙里的灰羊毛挡着，别的感测体又不在 8 格里（核对脚本拿方块数据推的），戏里不算 ----------
const inWestWall = (at: V3) => toGame4(at)[0] < -905;
const vibSources = [
  { t: BURST, at: H3, byPlayer: true, what: '黄叛炸出碎块' },
  ...env.flatMap((e) => (e.kind === 'steps' ? e.steps.map((st) => ({ t: st.t, at: st.at, byPlayer: true, what: '脚步', onBlock: true })) : e.kind === 'landing' ? [{ t: e.t, at: e.at, byPlayer: true, what: '落地', onBlock: true }] : [])),
  ...arrowPlans.map((p) => ({ t: p.release, at: p.from, byPlayer: true, what: '黄叛放箭' })),
  ...arrowPlans.filter((p) => p.after === 'stick').map((p) => ({ t: p.arrive, at: p.to, byPlayer: true, what: '箭扎地' })),
  ...arrowPlans.filter((p) => p.after !== 'stick').map((p) => ({ t: p.arrive + 0.4, at: add3(p.to, scale3(norm3(p.outDir!), 3)), byPlayer: true, what: '断箭落地' })),
  { t: M0_THROW, at: liuStaffTip(M0_THROW), byPlayer: true, what: '刘心忠甩炮（三连斩里）' },
  ...m0Cut.blasts.map((b) => ({ t: b.sec, at: b.at, byPlayer: true, what: '劈开的半个炮炸' })),
  { t: ROCKET2, at: LIU_CAST, byPlayer: true, what: '刘心忠炸自己' },
  ...craterCells(LIU_CAST).map((at) => ({ t: ROCKET2, at, byPlayer: true, what: '刘心忠炸自己的坑' })),
  ...pairBlasts.map((b) => ({ t: b.sec, at: b.at, byPlayer: true, what: '两发对撞' })),
  { t: LIU_LAND, at: LIU_PLANT, byPlayer: true, what: '刘心忠落在感测体旁', onBlock: true },
  { t: M3_THROW, at: liuStaffTip(M3_THROW), byPlayer: true, what: '刘心忠甩炮' },
  { t: m3Blast.sec, at: m3Blast.at, byPlayer: true, what: '炮炸' },
  ...craterCells(m3Blast.at).map((at) => ({ t: m3Blast.sec, at, byPlayer: true, what: '炮炸的坑' })),
  { t: M4_THROW, at: liuStaffTip(M4_THROW), byPlayer: true, what: '刘心忠甩第二发' },
  { t: m4Blast.sec, at: m4Blast.at, byPlayer: true, what: '第二发半空炸' },
  { t: M5_THROW, at: liuStaffTip(M5_THROW), byPlayer: true, what: '刘心忠对峙里又甩一发' },
  ...m5Cut.blasts.map((b) => ({ t: b.sec, at: b.at, byPlayer: true, what: '对峙里劈开的半个炮炸' })),
];
/** 这一段的动静（动作秒），核对脚本拿去照原版另推 */
export const vibrationSources = vibSources;
const vib = segmentVibrations(key, stops, vibSources.filter((s) => !inWestWall(s.at)), b5.vibState, woolAtOf(woolSpans06));
export const vibState = vib.state;
if (vib.shriekStories.length) throw new Error(`6-迫击炮：整段在冷却里，不该叫，算出来 ${JSON.stringify(vib.shriekStories)}`);
if (liuPos(SEC) !== LIU_PLANT) throw new Error('6-迫击炮：刘心忠段尾得站在感测体旁');

// ---------- 镜头 ----------
// 劈炮：刘心忠右肩后头（东北边）往西看他：两半往南北张开，画面上一左一右；第四声那对感测体、尖啸体在两人中间的地上
const P5_CAM0 = g(-862.4, -47.8, 216.9);
const P5_CAM1 = g(-862.6, -47.85, 217.0);
const P5_TGT0 = g(-868.8, -48.9, 218.7);
const P5_TGT1 = g(-869.4, -49.0, 218.6);
// 眼神：他在 FEINT_CELL，面朝垛柱（东偏北 22°）；机位在他正前偏右 6°（垛柱和感测体两个方向中间）、两格多远
// 机位抬到眼睛高（看片乙 12-05 #2：原来比眼睛低 0.9，往上拍正好看见头颈之间的缝）
const EYE_CAM0 = g(-872.8, -48.45, 218.75);
const EYE_CAM1 = g(-872.95, -48.45, 218.8);
const EYE_TGT = g(-875.4, -48.55, 219.45);
const shots: ShotDef[] = [
  // 第三声接着看 0.3 秒（6-拆恼鬼 末镜原样停着；看片乙 11：第三声叫 0.4 秒就切走了）。黄叛在西边段头那一下炸出碎块，切过去他已经冲出来了（看片乙 15）
  { name: '第三声', t0: -1, t1: 0.3, cam: dollyShot(0, 0.3, { pos: g(-866.4, -49.95, 221.4), tgt: g(-869.3, -49.45, 218.0), lens: 18 }, { pos: g(-866.55, -49.95, 221.25), tgt: g(-869.3, -49.4, 218.0), lens: 18 }) },
  // 回来：南边贴着跟拍，碎块里冲出来、边冲边连射三箭（箭往画右飞出画）
  { name: '回来', t0: 0.3, t1: 0.64, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(0.3, 0.64, (a) => {
    const p = hpLoc(Math.max(0, a));
    return { pos: [softMax(p[0], hpLoc(0.12)[0], 0.3) + 1.6, 240 - 222.8, -49.6 + 50] as V3, tgt: add3(up(p, 1.0), [1.4, 0, 0]), lens: 18 };
  }, { posSigmaSec: 0.13, posZSigmaSec: 0, dirSigmaSec: 0.12 }) },
  // 一刀三箭：他东南边近景，三支从画左一字飞来，一刀扫过（停 3 帧）
  { name: '一刀三箭', t0: 0.64, t1: 1.12, cam: dollyShot(0.64, 1.12, { pos: g(-887.0, -49.0, 222.7), tgt: add3(liChest(CUT3), [-0.7, 0, 0]), lens: 20 }, { pos: g(-887.3, -49.05, 222.5), tgt: add3(liChest(CUT3), [-0.9, 0, -0.1]), lens: 20 }) },
  // 棍：南边，两人都在画里，弓抡下来、刀架住
  { name: '棍', t0: 1.12, t1: 1.45, cam: dollyShot(1.12, 1.45, { pos: g(-889.9, -48.6, 223.1), tgt: lerpV(liChest(CLUB), hpChest(CLUB), 0.5) as V3, lens: 20 }, { pos: g(-890.1, -48.7, 223.0), tgt: up(lerpV(liChest(CLUB), hpChest(CLUB), 0.5) as V3, 0.2), lens: 20 }) },
  // 踢：东南边贴地，回旋踢从他头顶扫过，他从腿底下钻到黄叛南边（那根柱子在后面）
  { name: '踢', t0: 1.45, t1: 1.92, cam: dollyShot(1.45, 1.92, { pos: g(-886.8, -49.8, 222.6), tgt: g(-891.0, -49.4, 220.4), lens: 18 }, { pos: g(-886.9, -49.8, 222.8), tgt: g(-891.6, -49.3, 221.2), lens: 18 }) },
  // 三连：他在画左、黄叛在画右，横、撩两刀砍在弓身上，一下一下推开；机位从东南绕到东边、跟着平滑后的两人中点走，顺着下一镜「盾」（东北）的方向转
  //   （三看乙：近身那一串 0.3～0.5 秒一镜、机位挪零点几米，不跟着刀和弓走）
  { name: '三连', t0: 1.92, t1: 2.55, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(1.92, 2.55, (a) => {
    const u = win(a, 1.92, 2.55);
    const k = lerp(u, smootherstep01(u), 0.35);
    const mid = smoothPoint((x) => lerpV(liChest(x), hpChest(x), 0.5) as V3, a, { sigmaSec: 0.3, zSigmaSec: 0.35, minSec: 1.92, maxSec: 2.55 });
    const ang = (lerp(-44, -16, k) * Math.PI) / 180;
    const r = lerp(5.0, 4.5, k);
    return { pos: [mid[0] + r * Math.cos(ang), mid[1] + r * Math.sin(ang), -48.8 + 50 + 0.15 * k] as V3, tgt: mid, lens: 20 };
  }, { posSigmaSec: 0.2, posZSigmaSec: 0.2, dirSigmaSec: 0.22 }) },
  // 盾：黄叛右肩后头（东北边，和三连、掀翻同在两人连线东边，不越轴；三连已经从东南拍过），隔着护盾正对他：第三刀砍上护盾（停 4 帧，裂），第四刀紧跟（停 6 帧，碎）。
  //   看片乙 9：原来机位在他身后偏东，开头他只露画左一条后背；复看乙 M5：贴在黄叛肩后护盾占满画，再往东北退一格半，黄叛、护盾、他三样都在画里
  { name: '盾', t0: 2.55, t1: 2.98, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(2.55, 2.98, { pos: g(-887.6, -48.3, 216.9), tgt: lerpV(SHIELD_AT, liChest(S3), 0.35) as V3, lens: 18 }, { pos: g(-887.45, -48.35, 216.75), tgt: lerpV(SHIELD_AT, liChest(S4), 0.4) as V3, lens: 18 }) },
  // 掀翻：东边带势摇镜，黄叛被碎盾掀得往北墙根飞、仰面滑到跟前；画左他已经朝刘心忠扑出去
  { name: '掀翻', t0: 2.98, t1: 3.36, debrisCap: BLAST_DEBRIS_CAP, cam: glideShot(2.98, 3.36, { pos: g(-884.6, -49.4, 216.9), tgt: hpChest(3.0), lens: 18 }, { pos: g(-884.4, -49.5, 217.1), tgt: up(HP_E, 0.6), lens: 18 }, 0.25) },
  // 扑刘：0.19s 短镜带势滑轨横移跟拍，消除 94 m/s 爆发扑刘带来的 363 m/s² 瞬时加速度尖峰，直承下一镜仰拍 117 m/s 高速破空
  {
    name: '扑刘',
    t0: 3.36,
    t1: 3.55,
    debrisCap: BLAST_DEBRIS_CAP,
    cam: glideShot(
      3.36,
      3.55,
      { pos: [liPos(3.36)[0] + 1.0, 240 - 218.0, -48.8 + 50] as V3, tgt: lerpV(up(liPos(3.36), 1.2), up(liuPos(3.36), 1.4), 0.14) as V3, lens: 16 },
      { pos: [liPos(3.55)[0] + 1.0, 240 - 218.0, -48.8 + 50] as V3, tgt: lerpV(up(liPos(3.55), 1.2), up(liuPos(3.55), 1.4), 0.14) as V3, lens: 16 },
      0,
    ),
  },
  // 仰拍：东南外侧 16mm 超广角丝滑仰拍（100% 视线净空，完整收住脚下爆坑级大坑、94 m/s 飙升 9.0 格的李樱与拖着炽金马赫破风锥以 117 m/s 直冲 19.8 格高空的刘心忠）
  { name: '仰拍', t0: 3.55, t1: 4.32, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(3.55, 4.32, (a) => {
    const k = smootherstep01(win(a, 3.55, 4.32));
    return { pos: lerpV(g(-857.4, -47.2, 226.4), g(-858.2, -47.4, 225.8), k) as V3, tgt: lerpV(up(liPos(a), 1.0), up(liuPos(a), 1.0), 0.44) as V3, lens: 16 };
  }, { posSigmaSec: 0.09, dirSigmaSec: 0.14 }) },
  // 穿：东边，他从两发 104 m/s 追踪炮中间落下来朝镜头扑过来，两发在他身后上方撞在一起炸开（停 3 帧）
  { name: '穿', t0: 4.32, t1: 4.78, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(4.32, 4.78, (a) => {
    const k = smootherstep01(win(a, 4.32, 4.78));
    return { pos: lerpV(g(-863.5, -49.4, 219.6), g(-863.7, -49.5, 219.8), k) as V3, tgt: lerpV(liChest(softMin(a, 4.6, 0.08)), K, 0.3) as V3, lens: 20 };
  }, { posSigmaSec: 0.08, dirSigmaSec: 0.16 }) },
  // 乱战：东南边高处远景，墙顶黄叛边走边射、刘心忠 96 m/s 高速俯冲砸落感测体旁、他一块羊毛一块羊毛折线闪冲穿插
  { name: '乱战', t0: 4.78, t1: 5.45, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(4.78, 5.45, { pos: g(-862.0, -45.5, 224.5), tgt: g(-867.8, -47.8, 216.8), lens: 18 }, { pos: g(-862.6, -45.4, 224.3), tgt: g(-869.0, -47.9, 216.6), lens: 18 }) },
  // 折线：机位贴地跟着刘心忠甩出的那一发飞，炮往上一抛、拐下来咬他落脚那块，他前一刻纵开，
  //   炮扎进羊毛炸开，机位光滑停住，看点顺滑切回他落到下一块又纵（放大滤波窗消除 2 次俯仰反号）
  { name: '折线', t0: 5.45, t1: 6.1, debrisCap: BLAST_DEBRIS_CAP, cam: smoothShot(5.45, 6.1, (a) => {
    const q = shellAt(m3Path, softMin(a, M3_HIT, 0.14) - M3_CAM_LAG);
    const pos: V3 = [q[0], q[1] - 2.5, GROUND + 2.2 + 0.6 * smootherstep01(win(a, 5.45, M3_HIT))];
    const post = smootherstep01(win(a, M3_HIT - 0.18, M3_HIT + 0.18));
    const shellMix = lerpV(shellAt(m3Path, softMin(a, M3_HIT, 0.1)), liChest(a), 0.6) as V3;
    return { pos, tgt: lerpV(shellMix, liChest(a), post) as V3, lens: 18 };
  }, { posSigmaSec: 0.18, posZSigmaSec: 0.2, dirSigmaSec: 0.24 }) },
  // 甩炮：刘心忠正南，他在第四声那对感测体、尖啸体旁边（画左）又甩一发；甩的那一下脚边那只感测体亮了（冷却里，尖啸体不叫；他不知道。看片乙：感测体那镜要亮、要有他的脚）
  { name: '甩炮', t0: 6.1, t1: 6.78, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(6.1, 6.78, { pos: g(-866.4, -49.35, 222.6), tgt: g(-866.7, -49.75, 218.9), lens: 18 }, { pos: g(-866.5, -49.4, 222.4), tgt: g(-866.8, -49.7, 218.9), lens: 18 }) },
  // 躲：东南边，他迎着炮往东纵（切进来时人在半空），炮从头顶过去，在他身后半空炸开
  { name: '躲', t0: 6.78, t1: 7.05, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(6.78, 7.05, { pos: g(-875.3, -48.4, 223.2), tgt: g(-877.0, -49.1, 219.5), lens: 18 }, { pos: g(-875.25, -48.42, 223.1), tgt: g(-876.8, -49.12, 219.5), lens: 18 }) },
  // 拉满：垛柱上黄叛背后过肩，拉满风矢、弓前鼓风机越转越快，弓跟着远处纵来纵去的他转（复看乙 M3：原来 0.5 秒，对峙链空等太久）
  { name: '拉满', t0: 7.05, t1: 7.35, cam: dollyShot(7.05, 7.35, { pos: g(-858.6, -41.5, 214.2), tgt: lerpV(up(HP_POST_FEET, 1.3), up(Zp[1], 1.2), 0.35) as V3, lens: 22 }, { pos: g(-858.9, -41.6, 214.3), tgt: lerpV(up(HP_POST_FEET, 1.3), up(Zp[1], 1.2), 0.45) as V3, lens: 24 }) },
  // 劈炮：刘心忠右肩后头往西看他，刘心忠杖头一抛，炮兜上去扎向他，他居合一刀劈开，两半从他两边擦过去、北边那半个在他右手边（画右）炸开，
  //   他往回纵（三看乙 Z1：对峙里补一下攻击）
  { name: '劈炮', t0: 7.35, t1: 7.9, debrisCap: BLAST_DEBRIS_CAP, cam: dollyShot(7.35, 7.9, { pos: P5_CAM0, tgt: P5_TGT0, lens: 24 }, { pos: P5_CAM1, tgt: P5_TGT1, lens: 26 }) },
  // 瞄：贴着箭的来路往回看（偏开箭线半格多），弓前鼓风机、箭尖正对着镜头，他往回纵那一下弓跟着转过去
  { name: '瞄', t0: 7.9, t1: 8.1, cam: dollyShot(7.9, 8.1, { pos: g(-862.95, -43.05, 215.05), tgt: g(-860.75, -42.55, 213.6), lens: 26 }, { pos: g(-862.85, -43.03, 214.98), tgt: g(-860.75, -42.5, 213.58), lens: 28 }) },
  // 眼神：他正前偏右，机位和眼睛一样高：手按刀柄抬眼盯着垛柱，段尾最后 0.3 秒眼睛往右下刘心忠脚边那只感测体一瞟，瞟着切 6-第四声「他看见」
  //   （看片乙：按刀从背后拍看不到眼神；复看乙 S1：机位在眼睛高度时一低头只露帽顶护目镜；三看乙 Z1：瞄挪到眼神前，一瞟直接接他看见）
  { name: '眼神', t0: 8.1, t1: 99, cam: dollyShot(8.1, endA, { pos: EYE_CAM0, tgt: EYE_TGT, lens: 30 }, { pos: EYE_CAM1, tgt: EYE_TGT, lens: 32 }) },
];

/** 段尾三人站位、护盾 */
export const standoff = { li: onWool(LI_END_CELL), liu: LIU_PLANT, hp: HP_POST_FEET, shield: { at: SHIELD_AT, dir: shieldDir, sec: 0, fade: 0 } };
/** 段尾李樱、刘心忠的关节（6-第四声 头一帧从这里接） */
export const liEndJoints = liTrack(endA);
export const liuEndJoints = liuTrack(endA);
export const times = { CUT3, CLUB, S1, S2, S3, S4, ROCKET2, APEX_THROW, COLLIDE, LIU_LAND, HP_POST, M4_THROW, M5_THROW, CUT5, endA };

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  arrows: arrowsAt,
  homingMortars: [{ paths: [m0Path], cuts: [m0Cut] }, ...homingMortars, { paths: [m5Path], cuts: [m5Cut] }],
  swordArts,
  env,
  pressedBlocks,
  speedDashes,
  boostRings,
  shieldHits,
  shield: shieldAt,
  bowFans: (a): readonly BowFanSpec[] => {
    if (a < FAN_ON) return [];
    const f = fanAt(a);
    return [{ tip: f.tip, dir: f.dir, spinStart: windArrow.spinStart, windStop: windArrow.windStop, seed: windArrow.seed, visibility: smoothstep01(win(a, FAN_ON, FAN_ON + 0.4)) }];
  },
  shots,
  stops,
  hits,
  breaks,
  pulses: vib.pulses,
  shrieks: vib.shrieks,
  wool: woolPlaced,
  woolGone: woolGoneList,
};
