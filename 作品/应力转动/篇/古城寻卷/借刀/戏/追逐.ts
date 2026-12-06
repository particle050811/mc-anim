// 两个追兵从门框底梁追到北墙顶（6-风矢借道 后半 → 6-破墙追击 全段）的路线，两段共用一份，切镜、切段前后位置接得上。纯函数。
// 钟：「追逐的钟」C = 6-风矢借道 的动作秒；到 6-破墙追击 接着走，C = A3END + 那一段的动作秒（各段的打击停顿只冻各段自己的动作秒）。
// 路线（片场存档逐格量过，量法见交卷说明）：
// - 黄叛：门框底梁 [−720, −34, 235] 北头有一座塔（x −722～−718、z 221～230，比梁高），往北直跳会撞上，所以往东北一跃 1.2 秒越过塔东边、走廊西墙，
//   落在广场东北角 (−706.5, −50, 212.5)；落地就往西冲，沿 z 212.5 跑 28 米，绕过门框底座西北角斜切到广场西墙（x −746～−744）z 221 一带，一肩撞穿。
//   撞上以前 0.21 秒那一脚离墙脚感测体 (−746, −51, 219) 6.7 格，6 刻后它亮，3 格外的尖啸体 (−747, −51, 222) 再 3 刻叫第二声（撞上以后 0.24 秒）。
//   出墙一跃过墙外低一格的那条沟，落在石柱台最南边那条道上（z 229.5），沿五根石柱的南边往西疾跑到第五根西南角外；
//   刘心忠一炮落在他脚后跟，把他近乎笔直地崩出去 37 米，越过高台、豁口，一头撞穿墙顶拱门，落上北墙顶一滑、再冲到起跳点，照 交接.ts 的 handoffB1 起跳飞扑。
// - 刘心忠：走廊北头（6-追兵落城 末尾站的地方）拿迫击炮炸自己脚下，三跳：广场东、广场西、第一根石柱顶；
//   在柱顶朝跑道西头放一发高抛炮弹射黄叛，同一刻炸自己脚下，贴着几根柱顶平射过去，从拱门南边掠上北墙顶，刹住、跑到 handoffB1 那一点。
// 用户 12-05 定：原来黄叛撞穿五根石柱、跃高台、跃豁口、撞拱门，刘心忠在柱顶一弧一弧连跳五下，「跳 3 次撞 3 次墙 用迫击炮加速 3 次」，
//   加速还「跟跳跃差不多」。改成跑一段、一炮弹射、撞一下：弹射只这一下，出膛 190 米/秒，0.28 秒走完 37 米。
// 强者不绕方块（用户 12-01）：撞墙一律用 动作/开路.ts 的 chargeBreaks，碎的时刻 = 身子前沿碰上那一刻。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { chargeBreaks, type ChargeLook, type ChargeRoute } from '../动作/开路.ts';
import { arcMoveTimed, dist3, lerpV, nearAngle, norm3, sub3, yawFromTo, yawToward } from '../动作/关键帧.ts';
import { handoffB1, HP_TAKEOFF_LOCAL } from './交接.ts';
import { flyHoming, type HomingPath } from '@库/特效/追踪弹道.ts';
import type { WallCrack } from '@库/特效/环境交互计划.ts';
import type { BlockPos, BreakDef, EnvDef, HitEvent, HitStop, PulseDef } from './类型.ts';
import { burstSprint, footfalls, glide, hold, leap, sprint, styled, track, type Leg } from './起-走位.ts';
import { moverPose } from './起-姿势.ts';
import { liuStaffMuzzle } from './杖头.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import { craterCells, sensorPulses } from './起-振动.ts';
import { hpOnBeam, liuEnd as liuStart } from './02-追兵落城.ts';

// ---------- 停顿（画面秒）：6-风矢借道 里磕箭、撞广场西墙；6-破墙追击 里撞拱门 ----------
export const PARRY_HOLD = 0.1; // 6 帧（剧本：磕箭停 6 帧）
export const WALL_HOLD = 0.05; // 3 帧（剧本：撞墙停 3 帧）
export const ARCH_HOLD = 0.067; // 4 帧：被炮崩出去一头撞上拱门，这一路最重的一撞
/** 6-风矢借道 的动作秒一共多长（8 秒减去它的两次停顿） */
export const A3END = 8 - PARRY_HOLD - WALL_HOLD;
/** 6-破墙追击 里起跳以前的停顿（只有撞拱门那一下） */
const H4 = ARCH_HOLD;
/** 起跳（追逐的钟）：画面上是 6-破墙追击 第 HP_TAKEOFF_LOCAL 秒（交接.ts） */
export const TAKEOFF_C = A3END + HP_TAKEOFF_LOCAL - H4;

const P = (x: number, y: number, z: number) => G4(x, y, z);

// ---------- 黄叛 ----------
/** 从梁上起跳（追逐的钟） */
export const HP_JUMP = 4.62;
const plazaLand = P(-706.5, -50, 212.5);
const hpLeap1 = leap(hpOnBeam.feet, plazaLand, HP_JUMP, { T: 1.2 });
const hpLand1 = hold(plazaLand, hpLeap1.t1, hpLeap1.t1 + 0.1, 'land', yawFromTo(plazaLand, P(-730, -50, 212.5)));
/** 广场西墙东面：撞上那一点（往西偏南 14°，正对第一根石柱；撞线在墙芯 x −745 那一列正好穿过 z 222 的格心，免得两排格都擦边留下来） */
const wallFace = P(-742.6, -50, 221.8);
const wallOut = P(-746.9, -50, 222.9);
const plazaPts: readonly V3[] = [plazaLand, P(-730.0, -50, 212.6), P(-735.6, -50, 213.6), P(-739.4, -50, 216.6), P(-741.4, -50, 219.8), wallFace];
// 沿原广场路径与原总时长（精确保持 10 步步数、hpWall.t0 = 7.2869s 与第二声尖啸 23.625s 不偏移），撞西墙前叠出 91.0 m/s 爆发急加速前冲
const hpPlazaBase = sprint(plazaPts, hpLand1.t1, { v: 30, v1: 26, brake: 0.06 });
const hpPlaza = burstSprint(plazaPts, hpLand1.t1, hpPlazaBase.t1 - hpPlazaBase.t0, { vBase: 24.5, peakAt: 1.13, halfWidth: 0.1 });
// 撞墙那一截匀速（开路胶囊按匀速算碎的时刻，人比胶囊快就会插进还没碎的格里）
const hpWall = glide(wallFace, wallOut, hpPlaza.t1, 22, 'crash', 22);
/**
 * 出墙一跃过墙外那条低一格的沟（x −751～−747 脚底 −51），落在石柱台最南边那一排地上（z 229）往西跑：北边一排是石柱的台阶（z 226）、
 * 地上的感测体和催发体（z 227、228），南边 z 230 起没有地。z 229.5 这一线按骨架量过脚到头都不碰（石柱台上往西只有这一条直道，北边那条走廊被柱廊、塔、高台层层挡着）
 */
const laneIn = P(-753.5, -50, 229.5);
const hpHop = leap(wallOut, laneIn, hpWall.t1, { T: 0.34 });
/** 跑道西头：第五根石柱西南角外。刘心忠的炮落在他脚后跟，从这儿崩出去 */
const launchPt = P(-801.5, -50, 229.5);
const hpLane = sprint([laneIn, launchPt], hpHop.t1, { v: 36, v0: 22, v1: 30, ramp: 0.15, brake: 0.08 });
/** 弹射（追逐的钟）：炮落在他脚后跟、他崩出去那一刻 */
export const LAUNCH_C = hpLane.t1;
/**
 * 弹射那一下：从跑道西头近乎一条直线崩到拱门东面（离墙顶 1 米），越过高台、豁口、墙顶南沿的垛口（起-核对 拿球扫过这条线：弦上拱 1.6 米，离垛口顶 0.4 米）。
 * 速度按 e^(−t/τ) 衰减，出膛 CAT_V0；用户 12-05：迫击炮加速「应该非常快，而不是像这样跟跳跃差不多」，原来刘心忠一弧 0.33～0.9 秒，读出来是在跳
 */
const archIn = P(-833.4, -44.0, 212.3);
const CAT_V0 = 190, CAT_TAU = 0.35, CAT_BULGE = 1.6;
const catLen = dist3(launchPt, archIn);
const catDist = (s: number) => CAT_V0 * CAT_TAU * (1 - Math.exp(-s / CAT_TAU));
const CAT_T = -CAT_TAU * Math.log(1 - catLen / (CAT_V0 * CAT_TAU));
const hpLaunch: Leg = {
  t0: LAUNCH_C,
  t1: LAUNCH_C + CAT_T,
  act: 'air',
  at: (t) => {
    const u = catDist(clamp(t - LAUNCH_C, 0, CAT_T)) / catLen;
    const p = lerpV(launchPt, archIn, u) as V3;
    return [p[0], p[1], p[2] + 4 * CAT_BULGE * u * (1 - u)];
  },
};
/** 撞上拱门时还剩多快（米/秒） */
const ARCH_V_IN = CAT_V0 * Math.exp(-CAT_T / CAT_TAU);
// 拱门是墙顶上一座深色橡木门楼：脚底那一层是一根横木（x −840～−834），横木底下 x −839、−838、−836 是空的（通到墙肚子里的走廊）。
//   他贴着横木上方一肩撞进去，在门楼里一路减速（撞进去偏的那 28° 由撞击扳正，冲出来顺着墙顶往西），出来落到墙顶上滑一截，再冲到起跳点
const archOut = P(-841.3, -44.6, 211.5);
const hpArch = glide(archIn, archOut, hpLaunch.t1, ARCH_V_IN, 'air', 40);
const deckLand = P(-843.0, -45, 211.5);
const hpDrop = glide(archOut, deckLand, hpArch.t1, 40, 'air', 34);
const skidEnd = P(-849.0, -45, 211.6);
const hpSkid = glide(deckLand, skidEnd, hpDrop.t1, 34, 'skid', 8);
// 撞拱门的碎墙、振动、环境交互按门楼那一截算（脚底贴墙顶，同原来一肩撞穿拱门的那条线）：碎的时刻跟着他真走的这一段
const archFace = P(-833.4, -45, 212.2);
const archOutDeck = P(-841.3, -45, 211.5);
const archCrash: Leg = { t0: hpArch.t0, t1: hpArch.t1, act: 'crash', at: (t) => lerpV(archFace, archOutDeck, clamp01((t - hpArch.t0) / (hpArch.t1 - hpArch.t0))) as V3 };
/**
 * 拱门南边那一排的两根拱脚（z 212，x −835、−839，脚底 −44 起三格高的石墙）：左肩擦过去一根根撞碎，碎块往西偏北喷。
 * 看片乙 12-03 #4：原来开路胶囊只碎脚底横木和身子那一条，拱脚、木顶都没动，画面上只有一个扭曲泡。碎的时刻 = 身子中心走到那一列；
 * 胶囊截面压到只碎那一列三格（上下、两边的格都留着：边上按格抖 0.5 格，宽 0.6、高 2.9 抖不到隔壁）
 */
const archLegs = [-835, -839].map((x, i) => {
  const mid = P(x + 0.5, -42.5, 212.5);
  const t = archCrash.t0 + Math.abs(mid[0] - archFace[0]) / (dist3(archFace, archOutDeck) / (archCrash.t1 - archCrash.t0));
  return { t, mid, seed: 48 + i };
});
// 滑完沿墙顶（z 211.5，z 210 那排隔一格一块磨制深板岩）冲到起跳点：速度反推，正好在 TAKEOFF_C 到
const takeoff = handoffB1.huangPanTakeoff.at;
const lastRun = (() => {
  const span = TAKEOFF_C - hpSkid.t1;
  let lo = 5, hi = 40;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    const r = sprint([skidEnd, takeoff], hpSkid.t1, { v, v0: 8, v1: v, ramp: 0.1 });
    if (r.t1 - r.t0 > span) lo = v;
    else hi = v;
  }
  const r = sprint([skidEnd, takeoff], hpSkid.t1, { v: hi, v0: 8, v1: hi, ramp: 0.1 });
  if (hi < 15 || hi > 35) throw new Error(`追逐：滑完到起跳点要 ${hi.toFixed(1)} 米/秒才在 6-破墙追击 第 ${HP_TAKEOFF_LOCAL.toFixed(2)} 秒起跳`);
  return r;
})();
/**
 * 飞扑：起跳点 → handoffB1 打到的那一点（6-拆恼鬼 第 0.3 秒）。和 6-拆恼鬼 从半空接的那一条同一个弧（关键帧.ts 的 arcMoveTimed，
 * 最高点比起跳点高 DIVE_APEX，重力约 40），切过去不跳。原来按重力 32 走，最高点只高 0.26 米：段末比 6-拆恼鬼 那一条低 0.5 米，
 * 过墙沿顶板 (−865, −46, 214) 时脚贴着板面；现在高出板面 0.3～0.5 米
 */
const DIVE_T = handoffB1.huangPanImpact.story - handoffB1.huangPanTakeoff.story;
/** 要和 05-拆恼鬼.ts 的 arcMoveTimed(T_TAKEOFF, I, tTakeoff, tImpact, 0.6) 一样 */
const DIVE_APEX = 0.6;
export const hpDive: Leg = { ...arcMoveTimed(takeoff, handoffB1.huangPanImpact.at, TAKEOFF_C, TAKEOFF_C + DIVE_T, DIVE_APEX), act: 'air' };
export const hpTrack = track([hpLeap1, hpLand1, hpPlaza, hpWall, hpHop, hpLane, hpLaunch, hpArch, hpDrop, hpSkid, lastRun, hpDive]);

/** 黄叛的几个时刻（追逐的钟） */
export const hpTimes = {
  jump: HP_JUMP,
  plazaLand: hpLeap1.t1,
  runStart: hpLand1.t1,
  wall: hpWall.t0,
  hop: hpHop.t0,
  launch: LAUNCH_C,
  arch: hpArch.t0,
  archOut: hpArch.t1,
  deckLand: hpDrop.t1,
  takeoff: TAKEOFF_C,
  lastRunSpeed: dist3(skidEnd, takeoff) / (lastRun.t1 - lastRun.t0),
};
/** 炮落的那一点：他脚后跟东南边（他往西北崩出去，炸点在身子后下方） */
const catBlast = P(-800.9, -50, 229.75);
/** 弹射那一下（追逐的钟，交卷、声音、镜头用）：炸点、从哪到哪、多长、多久、出膛和撞上拱门时多快 */
export const catapult = { t: LAUNCH_C, at: catBlast, from: launchPt, to: archIn, len: catLen, dur: CAT_T, v0: CAT_V0, vArch: ARCH_V_IN, dir: norm3(sub3(hpLaunch.at(LAUNCH_C + 0.02), launchPt)) };

// 撞墙：每一下都是一个肩撞——打中（墙）、碎墙胶囊、停顿；落地砸一下（不碎地砖）
type ChaseHit = HitEvent & { hold?: number };
// contact：打中（闪光、停顿）和环境交互（裂纹、尘）记在身子前沿碰上墙面那一刻（腿的起点是身子中心到墙面，早 radius / v0 秒）。
//   开路胶囊本来就是前沿碰上格面那一刻碎（动作/开路.ts）：记在身子中心到墙面时，墙砖先飞三帧才闪（第三版二轮复看甲 轻，6-风矢借道 撞广场西墙）。
//   碎格、振动的时刻不动（尖啸链照旧）；拱门那一下没报，照旧
// 广场西墙（x −744，z 209～231、脚底 −50 到墙头 −45）：裂纹细、只画在墙面上；闪光、灯、冲击扭曲都压小，火星减半。
//   原来照库默认，墙上五到八条粗金缝分叉像藤蔓，他在白光球心里只剩一个带红青边的黑影，看不出肩先撞上（第三版三看甲 中 3）
const WALL_FACE = { z: [G4(0, 0, 231)[1] + 0.05, G4(0, 0, 209)[1] - 0.05], y: [G4(0, -50, 0)[2], G4(0, -45, 0)[2] - 0.05] } as const;
const onWallFace = (p: V3) => p[1] >= WALL_FACE.z[0] && p[1] <= WALL_FACE.z[1] && p[2] >= WALL_FACE.y[0] && p[2] <= WALL_FACE.y[1];
const crashes: { leg: Leg; seed: number; strength: number; hold: number; radius: number; breachRadius: number; breachHeight: number; toTrim?: number; v0: number; /** 环境交互（撞墙那份）按这个速度给，不给按 v0 */ envV?: number; up?: number; contact?: boolean; crack?: WallCrack; clip?: (p: V3) => boolean; look?: HitEvent['look'] }[] = [
  { leg: hpWall, seed: 32, strength: 2.4, hold: WALL_HOLD, radius: 0.9, breachRadius: 3.1, breachHeight: 5.0, v0: 26, contact: true, crack: { width: 0.07, glowCool: 0.05, reach: 2.6, branches: 7, rim: 0.2 }, clip: onWallFace, look: { flash: 0.25, light: { scale: 0.3 }, shock: 0.5, sparkScale: 0.5 } },
  // 拱门：被炮崩过来一头撞上，比西墙那一肩重一档。breachHeight 5.4 从脚底 +0.15 起轰塌整座深色橡木门楼与四根立柱，绝不挖穿 y=-46 北墙顶板；toTrim 1.6 防胶囊圆头侵蚀西侧跑道。
  //   环境交互那份按 25 米/秒给（他撞上时 85）：按 85 给，它的贯墙胶囊在停顿那 4 帧里就把门楼里那一截整截崩开，碎块 22 米/秒、尘柱 34 米/秒顺着他的路往西喷，
  //   他穿出来、落墙顶一路裹在里面（看片 12-05：拱门撞穿后看不见黄叛）。按 25 给，那一截改由开路胶囊在他穿过时碎：碎的格、大碎块一样多，小碎渣还多一成，震屏照样到顶（0.022），声音只跟打中那份
  { leg: archCrash, seed: 47, strength: 2.6, hold: ARCH_HOLD, radius: 0.7, breachRadius: 3.1, breachHeight: 5.4, toTrim: 1.6, v0: ARCH_V_IN, up: 0.8, envV: 25 },
];
/**
 * 撞墙开路：一条贯墙级主开路胶囊（底抬离脚底 0.15 格，脚下那层地板绝不碎）加一条贴脚的扫腿胶囊。
 * 崩碎计划的胶囊截面是椭圆、边上按格抖：脚底那一层格挨着椭圆的底，抖一下就有一成留下来，腿就插进去；
 * 扫腿胶囊的椭圆心正在脚底那层格心上（高 0.9、宽 0.9），抖多少都碎，又够不着下一层地板。
 */
export const charge = (route: ChargeRoute, look: ChargeLook): BreakDef[] => {
  const up = (p: V3, z: number): V3 => [p[0], p[1], p[2] + z];
  return [
    chargeBreaks({ ...route, from: up(route.from, 0.15), to: up(route.to, 0.15) }, look),
    chargeBreaks({ ...route, from: up(route.from, 0.05), to: up(route.to, 0.05), radius: 0.45, height: 0.9 }, { seed: look.seed + 100, push: look.push, maxDebris: 2 }),
  ];
};
const PRE = 1.8;
const dirOf = (l: Leg): V3 => {
  const a = l.at(l.t0), b = l.at(l.t1), d = dist3(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d, 0.1];
};
const hitTime = (c: (typeof crashes)[number]) => (c.contact ? c.leg.t0 - c.radius / c.v0 : c.leg.t0);
export const chaseHits: ChaseHit[] = [
  ...crashes.map((c) => ({ t: hitTime(c), at: [c.leg.at(c.leg.t0)[0], c.leg.at(c.leg.t0)[1], c.leg.at(c.leg.t0)[2] + 1.1] as V3, kind: 'wall' as const, strength: c.strength, dir: dirOf(c.leg), hold: c.hold, ...(c.look ? { look: c.look } : {}) })),
  { t: hpLeap1.t1, at: plazaLand, kind: 'land', strength: 1.6, dir: [0, 0, -1] },
  // 撞出拱门砸上墙顶（还有 34 米/秒，砸完一滑）
  { t: hpDrop.t1, at: deckLand, kind: 'land', strength: 1.4, dir: [-0.6, 0, -0.8] },
];
/**
 * 撞墙碎格的振动（原版每碎一格出一个 BLOCK_DESTROY）：沿撞线每 0.5 米一点（身子中心高），
 * 时刻 = 开路胶囊碎到那儿（胶囊前沿在身子中心前 radius + 0.5 米），起-振动.ts 拿去算感测体
 */
export const crashVibrations: { t: number; at: V3 }[] = crashes.flatMap((c) => {
  const a = c.leg.at(c.leg.t0), b = c.leg.at(c.leg.t1), d = dirOf(c.leg), len = dist3(a, b);
  const v = len / (c.leg.t1 - c.leg.t0), lead = c.radius + 0.5;
  const out: { t: number; at: V3 }[] = [];
  for (let u = 0; u <= len + lead + 1e-6; u += 0.5) out.push({ t: c.leg.t0 + Math.max(0, u - lead) / v, at: [a[0] + d[0] * u, a[1] + d[1] * u, a[2] + 1.1 + (c.up ?? 0) * 0.5] });
  return out;
});
export const chaseBreaks: BreakDef[] = [
  // 落在广场砸碎一圈地砖不冒烟（脚底那格留着）。圈往西北偏：落点东边、南边那几格离感测体 (−702, −51, 219) 在 8 格内（按格算），
  //   它连着城心东边的尖啸体 (−699, −50, 223)，碎一格（BLOCK_DESTROY）就抢在撞墙以前叫第二声；另在广场北墙脚（距感测体 > 11 格）补爆墙级震裂喷石
  ...([[-1.3, 0], [0, 1.3], [-1.5, -0.8], [0.9, 1.0]] as const).map(([dx, dy], i) => ({ t: hpLeap1.t1, kind: 'sphere' as const, center: [plazaLand[0] + dx, plazaLand[1] + dy, plazaLand[2] - 0.3] as V3, radius: 0.65, seed: 26 + i, maxDebris: 3 })),
  {
    t: hpLeap1.t1,
    kind: 'sphere',
    center: P(-707.5, -49.2, 209.2),
    radius: 2.3,
    preset: 'mortarBig',
    verticalScale: 0.72,
    maxDebris: 95,
    chips: 300,
    particles: 900,
    dust: 0,
    rimTilt: { width: 1.8, maxDeg: 26, maxLift: 0.4, density: 0.62, maxCount: 32 },
    trails: { count: 28, dur: 0.42, color: [1, 0.82, 0.38], width: 0.024, fall: 1.0, includeDebris: true },
    seed: 31,
  },
  // chargeBreaks 把整条胶囊往前挪了 radius + 0.5 + 一帧的路：路线得从撞上以前 PRE 米起，不然墙面头一层（台阶、墙皮）落在胶囊起点后面，永远不碎；
  // 第五轮全面升级为贯墙级 wallBreach 贯穿大洞（宽 5.6～6.2 × 高 4.8～5.4 格 + 洞口压斜翘块 + 连体飞石 + 金色亮线）
  ...crashes.map((c) => {
    const a = c.leg.at(c.leg.t0), b0 = c.leg.at(c.leg.t1), d = dirOf(c.leg);
    const from: V3 = [a[0] - d[0] * PRE, a[1] - d[1] * PRE, a[2]];
    const trim = c.toTrim ?? 0;
    const to: V3 = [b0[0] - d[0] * trim, b0[1] - d[1] * trim, b0[2]];
    const t1 = trim > 0 ? c.leg.t1 - trim / Math.max(1, c.v0) : c.leg.t1;
    return charge(
      { from, to, t0: c.leg.t0 - PRE / c.v0, t1, radius: c.radius, height: 2.2 + (c.up ?? 0) },
      { seed: c.seed, push: d, tier: 'mountain', breachRadius: c.breachRadius, breachHeight: c.breachHeight },
    );
  }).flat(),
  ...archLegs.map((l): BreakDef => {
    const dir: V3 = [-0.1, 0.027, 0];
    return { t: l.t, kind: 'capsule', from: [l.mid[0] - dir[0], l.mid[1] - dir[1], l.mid[2]], to: [l.mid[0] + dir[0], l.mid[1] + dir[1], l.mid[2]], t1: l.t + 0.02, radius: 0.65, height: 3.4, push: [-1, 0.27, 0.3], preset: 'wallBreach', maxDebris: 56, chips: 180, particles: 500, seed: l.seed };
  }),
  // 顺带清除撞碎深色橡木拱门后残留于 y=-41..-39、z=208..212 半空的浮空橡木木檐（胶囊底在 y=-41.7 绝不伤下方通道且不增感测体振动）。
  //   碎的时刻跟着他穿过门楼那 0.12 秒（原来一肩撞过去 0.34 秒，木檐 0.06～0.24 秒碎）
  {
    t: archCrash.t0 + 0.03,
    kind: 'capsule',
    from: P(-835.4, -39.6, 210.4),
    to: P(-839.6, -39.6, 210.4),
    t1: archCrash.t0 + 0.12,
    radius: 3.0,
    height: 4.2,
    push: [-1, 0, 0.25],
    preset: 'wallBreach',
    maxDebris: 64,
    chips: 180,
    particles: 450,
    seed: 50,
  },
];
/**
 * 环境交互（追逐的钟，库/特效/环境交互计划.ts）：贯墙级撞穿墙（碎块、大尘柱往前喷，关 2D 黑条纹改用 wallBreach 洞口压斜翘块，双层冲击扭曲）、落地（碎渣一圈、尘浪）、
 * 疾跑踩地（强者每步压一个浅坑）。撞墙中心抬至脚底 + breachHeight/2 + 0.15，确保绝不挖伤脚下地板层
 */
export const chaseEnv: EnvDef[] = [
  ...crashes.map((c): EnvDef => {
    const a = c.leg.at(c.leg.t0), b = c.leg.at(c.leg.t1), d = dirOf(c.leg);
    const n: V3 = [-d[0], -d[1], 0];
    const depth = Math.max(3.2, dist3(a, b) - (c.toTrim ?? 0));
    // at 高度保持在 a[2] + 2.4（与 chaseHits 的 a[2] + 1.1 间距 1.3 < 1.5 格），既确保 wallImpact 胶囊底面在脚底之上不挖地板，
    // 又保证 声音.ts 的 echoesHit 将其认作同一撞墙事件而不叠放双份音效（全貌宽 5.6～6.2 × 高 4.8～5.4 格贯穿巨洞由早 1 帧的 chaseBreaks 完整轰开）
    return {
      kind: 'wall',
      t: hitTime(c),
      at: [a[0], a[1], a[2] + 2.4],
      normal: n,
      velocity: [d[0] * (c.envV ?? c.v0), d[1] * (c.envV ?? c.v0), 0],
      width: c.breachRadius * 2,
      height: 4.5,
      penetrate: true,
      depth,
      tier: 'mountain',
      cracks: false,
      seed: c.seed + 200,
    };
  }),
  { kind: 'landing', t: hpLeap1.t1, at: plazaLand, strength: 1.8, cracks: false, seed: 226 },
  { kind: 'landing', t: hpDrop.t1, at: deckLand, strength: 1.5, cracks: false, seed: 227 },
];
/** 黄叛的步态起点（周期数）：起-核对 扫过 0～1，0.2～0.25 这一档跑的那几段每一脚都踩在实地上（广场、跑道、北墙顶有几个塌了的单格坑） */
export const HP_PHASE = 0.225;
/** 黄叛疾跑的冲劲（疾跑.ts 的 burst，压得最低的那一档：一路撞过去的人） */
export const HP_BURST = 1;
/** 黄叛疾跑的落脚 */
export const hpSteps = footfalls(hpTrack, HP_PHASE, 0, TAKEOFF_C, { burst: HP_BURST });

/** 停顿（追逐的钟）：撞广场西墙、撞拱门 */
export const chaseStops: HitStop[] = chaseHits.filter((h) => h.hold).map((h) => ({ t: h.t, hold: h.hold! }));

// ---------- 刘心忠：三跳追进石柱台，在柱顶一炮弹射黄叛，自己一炮平射上北墙顶 ----------
// 每一跳：杖往脚下一指、迫击炮炸在脚边（同时爆出 3 层炽金定向推冲环 + 爆坑飞石 + 坑沿压斜），沿一条抛物线走起爆急加速的样条（前段瞬时弹射、后段收住落地）。
// 广场上炸点贴北墙脚（z=209.5～209.8，轰开广场北墙但不侵蚀黄叛 z=212.5 跑道与感测体 8 格圈）。
// 最后一跳（6-破墙追击）是平射：弦长 92 米、拱 3.8 米，出膛 260 米/秒，贴着几根柱顶过去（离柱顶半米上下），从拱门南边 1.5 格外掠上墙顶，
//   落在黄叛身后不到 2 米、南边半格（墙顶南边那条走道 z 211～213：他贴北边 z 211.6 跑，刘心忠落正中 z 212.0，离南沿的垛口一米；
//   再往南，落地那一下腿扫进垛口 (−847, −45, 213)），刹住、再跑到交接点。用户 12-05 嫌原来柱顶一弧一弧五跳「跟跳跃差不多」
type HopDef = {
  to: V3;
  T: number;
  g: number;
  /** 起爆瞬时爆发倍率（重参数化同一抛物线，不改弧顶高度与起落时刻，把前段推升至 100～120 m/s） */
  burst: number;
  /** 落地收尾剩余速度比例（默认 0.26，保顺滑急刹不僵住） */
  tail: number;
  /** 落地后站多久起下一跳；下一跳给了 start 就站到那一刻 */
  rest: number;
  /** 这一跳起跳的时刻（追逐的钟）；不给就接着上一跳的 rest */
  start?: number;
  blast?: V3;
  /** 爆炸视觉威力（控光防洗白，同时通过 tier:'mountain' 产出连体飞石与压斜坑沿） */
  size: number;
  /** 安全炸坑半径（格），避开黄叛跑道与走廊感测体 */
  crater: number;
  /** 动态光压暗倍数（防近景洗白爆闪） */
  lightScale: number;
  /** 定向推冲气环半径（格）与强度 */
  boostRadius: number;
  boostIntensity: number;
};
/** 弹射黄叛那一炮从杖头出膛到落在他脚后跟的时长（秒）：高抛炮，越过四根柱顶砸下来 */
export const CATAPULT_SHELL_T = 0.85;
/** 刘心忠在柱顶放那一炮（追逐的钟） */
export const LIU_FIRE_C = LAUNCH_C - CATAPULT_SHELL_T;
/** 刘心忠炸自己脚下平射上北墙顶（追逐的钟）：和黄叛崩出去差两帧，「弹射」那一镜远处柱顶上同时炸开 */
const LIU_BOOST_C = LAUNCH_C + 0.03;
/** 平射落下来的那一点（墙顶南边那条走道正中的羊毛上） */
const liuDeckLand = P(-848.0, -45, 212.0);
const hops: HopDef[] = [
  // hop 0 (03)：走廊北口 → 广场东（c=5.52→5.86，8m 短距离出廊爆发 61.5 m/s；离感测体 >8 格，crater 1.8 保安全）
  { to: P(-711.5, -50, 211.2), T: 0.34, g: 56, burst: 3.1, tail: 0.2, rest: 0.14, size: 2.0, crater: 1.8, lightScale: 0.18, boostRadius: 4.0, boostIntensity: 0.52 },
  // hop 1 (03)：广场东 → 广场西（c=6.00→6.46，27 米一发 115.4 m/s 极限平射贯穿广场！贴北墙脚炸开广场北墙，离黄叛跑道 2.9 格）
  { to: P(-738.5, -50, 211.5), T: 0.46, g: 56, burst: 1.92, tail: 0.26, rest: 0.36, blast: P(-711.5, -50, 209.6), size: 2.1, crater: 2.3, lightScale: 0.16, boostRadius: 4.0, boostIntensity: 0.5 },
  // hop 2 (03)：广场西 → 第一根石柱顶（c=6.82→7.72，在「冲」尾 6.82 起爆跃过西墙上柱 0 顶），在柱顶上看着黄叛跑过去、放弹射那一炮
  { to: P(-757.5, -36, 223.5), T: 0.9, g: 44, burst: 2.42, tail: 0.24, rest: 0, blast: P(-738.5, -50, 209.8), size: 2.2, crater: 2.4, lightScale: 0.18, boostRadius: 4.2, boostIntensity: 0.52 },
  // hop 3 (04)：柱 0 顶 → 北墙顶（平射，见上）；炸碎柱 0 顶外沿
  { to: liuDeckLand, T: 0.76, g: 52, burst: 2.2, tail: 0.22, rest: 0, start: LIU_BOOST_C, size: 2.3, crater: 3.0, lightScale: 0.18, boostRadius: 4.6, boostIntensity: 0.58 },
];
/** 交接点离墙顶南沿的女墙 (−855, −45, 213) 只有 0.15 米：侧身对着女墙，肩宽就插进去；脸朝南（场子）往西偏 20°，身子前后薄的那一面贴着女墙，头再转过去看李樱 */
const faceArena = nearAngle(yawFromTo(handoffB1.liuXinzhong, handoffB1.liYing), yawToward(-Math.sin((20 * Math.PI) / 180), -Math.cos((20 * Math.PI) / 180)));
/** 头一跳（追逐的钟）：随黄叛俯冲同步爆出走廊，精确卡进「跳广场」→「冲」 */
export const LIU_FIRST = 5.52;
const liuLegs: Leg[] = [hold(liuStart, 0, LIU_FIRST, 'stand', yawFromTo(liuStart, hpOnBeam.feet))];
export type LiuHopInfo = {
  t: number;
  from: V3;
  to: V3;
  land: number;
  blast: V3;
  launchDir: V3;
  size: number;
  crater: number;
  lightScale: number;
  boostRadius: number;
  boostIntensity: number;
  seed: number;
};
const liuHops: LiuHopInfo[] = [];
{
  let t = LIU_FIRST, from = liuStart;
  for (let i = 0; i < hops.length; i++) {
    const h = hops[i]!;
    const l = styled(leap(from, h.to, t, { T: h.T, g: h.g, burst: h.burst, tail: h.tail }), 'rocket');
    liuLegs.push(l);
    const pNext = l.at(Math.min(l.t1, t + 0.03));
    const dv: V3 = [pNext[0] - from[0], pNext[1] - from[1], pNext[2] - from[2]];
    const dLen = Math.hypot(dv[0], dv[1], dv[2]) || 1;
    liuHops.push({
      t,
      from,
      to: h.to,
      land: l.t1,
      blast: h.blast ?? from,
      launchDir: [dv[0] / dLen, dv[1] / dLen, dv[2] / dLen],
      size: h.size,
      crater: h.crater,
      lightScale: h.lightScale,
      boostRadius: h.boostRadius,
      boostIntensity: h.boostIntensity,
      seed: 61 + i,
    });
    if (i === hops.length - 1) break;
    const next = hops[i + 1]!.start ?? l.t1 + h.rest;
    liuLegs.push(hold(h.to, l.t1, next, 'land', yawFromTo(from, h.to)));
    t = next;
    from = h.to;
  }
}
const liuEnd = handoffB1.liuXinzhong;
const liuBoost = liuLegs[liuLegs.length - 1]!;
// 落下来还有 25 米/秒：杖往后一拄，0.6 米里刹住、蹲着缓一下，「飞扑」那一镜（起跳前 0.25 秒切进来）的机位从他北边过去才起跑，顺着走道正中跑过来（一直在机位背后），
//   跑到交接点北边半米、往南挪半步站上去（交接点离垛口 (−855, −45, 213) 只有 0.15 米：跑着、斜着冲过去，腿和身子扫进垛口）。
//   不刹、顺着走道一路滑过去的话，滑在黄叛身后一米多，正贴着「飞扑」的机位过去，画面左半边整个是他
const westYaw = yawFromTo(liuBoost.at(liuBoost.t0), liuDeckLand);
const liuStop = P(-848.6, -45, 212.0);
const liuBrake = glide(liuDeckLand, liuStop, liuBoost.t1, 12, 'skid', 0, westYaw);
const LIU_RUN_C = TAKEOFF_C - 0.25;
const liuNear = P(-854.2, -45, 212.3);
const liuRun = sprint([liuStop, liuNear], LIU_RUN_C, { v: 22, v1: 6, ramp: 0.1, brake: 0.12 });
const runYaw = yawFromTo(liuStop, liuNear);
const liuStep = glide(liuNear, liuEnd, liuRun.t1, 6, 'stand', 0);
const liuStepLeg: Leg = { ...liuStep, yaw: (t) => runYaw + (nearAngle(runYaw, faceArena) - runYaw) * smoothstep01(clamp01((t - liuStep.t0) / (liuStep.t1 - liuStep.t0))) };
if (liuStep.t1 > TAKEOFF_C + 0.4 - 0.05) throw new Error(`追逐：刘心忠 ${liuStep.t1.toFixed(3)} 才站到交接点，6-破墙追击 段末两帧要在交接点上收成 6-拆恼鬼 开头的架势`);
export const liuTrack = track([...liuLegs, liuBrake, hold(liuStop, liuBrake.t1, LIU_RUN_C, 'land', westYaw), liuRun, liuStepLeg, hold(liuEnd, liuStep.t1, 99, 'stand', faceArena)]);
/** fire：在柱顶放弹射那一炮；boost：炸自己脚下平射上墙顶；settle：跑到交接点跟前、往南挪那半步（6-破墙追击 从这一刻起并腿站，杖横在身前） */
export const liuTimes = { first: LIU_FIRST, hops: liuHops, fire: LIU_FIRE_C, boost: LIU_BOOST_C, settle: liuRun.t1 };
/** 火箭跳那一下炸的炮（追逐的钟）：起跳那一刻炸在他脚边（at 炸点，feet 他站的地方） */
export const liuBlasts = liuHops.map((h) => ({ t: h.t, at: h.blast, feet: h.from, seed: h.seed, hop: h }));
/** 构造一段内的超高速火箭跳爆坑级迫击炮 HitEvent（视觉全量由 look 驱动 tier:'mountain' + 3 层定向推冲环 + 控光防洗白；strength 1.5 匹配爆坑火箭跳炮轰力度） */
export const liuRocketHits = (offset: number, from: number, to: number): HitEvent[] =>
  liuHops
    .filter((h) => h.t >= from && h.t < to)
    .map((h): HitEvent => ({
      t: h.t - offset,
      at: h.blast,
      kind: 'explosion',
      strength: 1.5,
      dir: h.launchDir,
      look: {
        tier: 'mountain',
        size: h.size,
        crater: h.crater,
        verticalScale: 0.62,
        light: { scale: h.lightScale },
        embers: 0.32,
        trails: 0.38,
        rimTilt: true,
        rocketBoost: {
          dir: h.launchDir,
          radius: h.boostRadius,
          rings: 3,
          style: 'rocket',
          intensity: h.boostIntensity,
        },
      },
    }));
/**
 * 那一发炮的弹道（库/特效/追踪弹道.ts 的 flyHoming）：杖尖（脚上 1.3 格）往炸点直打（30 格/秒，出膛就导引、撞地炸），
 * 起跳前飞完那一截出膛、正好在起跳那一刻落地。offset：段的动作秒 = 追逐的钟 − offset（6-风矢借道 是 0，6-破墙追击 是 A3END）
 */
export const liuMortarPaths = (offset: number, from: number, to: number): HomingPath[] =>
  liuBlasts
    .filter((b) => b.t >= from && b.t < to)
    .map((b) => {
      const aim: V3 = [b.at[0], b.at[1], b.at[2] + 0.05];
      // 从杖头出（戏/杖头.ts；6-风矢借道、6-破墙追击 这时都按 moverPose 画他）：出膛时刻按飞的距离反推，杖头跟着出膛那一刻的姿势，迭代两次。原来按脚底往上 1.3 估（用户 12-05：法术该从杖头发）
      let tip: V3 = [b.feet[0], b.feet[1], b.feet[2] + 1.3];
      for (let k = 0; k < 2; k++) tip = liuStaffMuzzle({ pose: moverPose(liuTrack, b.t - dist3(tip, aim) / 30, { armRScale: 0.5, phase0: 0.4, height: liuHeight }) });
      return flyHoming({ from: tip, dir: [(aim[0] - tip[0]) / dist3(tip, aim), (aim[1] - tip[1]) / dist3(tip, aim), (aim[2] - tip[2]) / dist3(tip, aim)], launchSec: b.t - offset - dist3(tip, aim) / 30, target: () => aim, speed: 30, armSec: 0, proximity: 0.1, groundZ: b.at[2], maxSec: 0.5, seed: b.seed });
    });

// ---------- 振动（追逐的钟）：两人一路踩、砸、撞、炸，哪只感测体几时亮（起-振动.ts 按原版算） ----------
// 下面这些是一路上 8 格内够得着的（拿方块数据推过：黄叛、刘心忠的脚步、落地没踩羊毛的、没被羊毛挡的）。
// 广场：落地砸碎的地砖亮东北角两只（8 格内没有尖啸体）；往西冲那几脚、撞墙碎的格亮墙脚一圈，头一只 (−746, −51, 219) 连着尖啸体 (−747, −51, 222)，第二声。
// 石柱台南沿那条道：一路的脚步亮道北边柱脚那几只和道南边的 (−754, −51, 233)，西头的 (−795, −50, 228)；刘心忠在柱 0 顶炸的坑亮柱 1 顶上那只；
//   撞穿拱门碎的格亮墙肚子里两只。第二声以后 10 秒警告冷却（到 6-拆恼鬼 里），这一路亮的都不叫
const chaseSensors: BlockPos[] = [
  [-700, -50, 208], [-699, -50, 208], [-702, -51, 219], [-701, -51, 224],
  [-746, -51, 219], [-747, -51, 217], [-745, -51, 224], [-751, -51, 216], [-748, -51, 230], [-747, -51, 230],
  [-761, -50, 227], [-763, -50, 228], [-754, -51, 233], [-762, -50, 222], [-762, -50, 223], [-763, -50, 223], [-795, -50, 228], [-766, -36, 225],
  [-840, -49, 210], [-841, -48, 213],
];
/** 北墙顶（脚底 −45）一路的落地、脚步：黄叛、刘心忠踩的都是墙顶的羊毛（不出振动），不算 */
const onWoolLevel = (at: V3) => Math.abs(at[2] - P(0, -45, 0)[2]) < 0.3;
export const chasePulses: PulseDef[] = sensorPulses(chaseSensors, [
  ...hpSteps.filter((s) => !onWoolLevel(s.at)),
  // 出墙一跃落在道上那一下（脚步表里没有它）
  { t: hpHop.t1, at: laneIn },
  ...chaseHits.filter((h) => h.kind === 'land' && !onWoolLevel(h.at)),
  ...chaseBreaks.flatMap((b) => (b.kind === 'sphere' ? [{ t: b.t, at: b.center }] : [])),
  ...crashVibrations,
  ...archLegs.flatMap((l) => [-1, 0, 1].map((dy) => ({ t: l.t, at: [l.mid[0], l.mid[1], l.mid[2] + dy] as V3 }))),
  ...liuBlasts.flatMap((b) => [b, ...craterCells(b.at).map((at) => ({ t: b.t, at }))]),
  { t: LAUNCH_C, at: catBlast },
  ...craterCells(catBlast).map((at) => ({ t: LAUNCH_C, at })),
  ...liuHops.map((h) => ({ t: h.land, at: liuTrack.at(h.land) })).filter((l) => !onWoolLevel(l.at)),
]);
