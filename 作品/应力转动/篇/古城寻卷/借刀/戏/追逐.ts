// 两个追兵从门框底梁追到北墙顶（6-风矢借道 后半 → 6-破墙追击 全段）的路线，两段共用一份，切镜、切段前后位置接得上。纯函数。
// 钟：「追逐的钟」C = 6-风矢借道 的动作秒；到 6-破墙追击 接着走，C = A3END + 那一段的动作秒（各段的打击停顿只冻各段自己的动作秒）。
// 路线（片场存档逐格量过，量法见交卷说明）：
// - 黄叛：门框底梁 [−720, −34, 235] 北头有一座塔（x −722～−718、z 221～230，比梁高），往北直跳会撞上，所以往东北一跃 1.2 秒越过塔东边、走廊西墙，
//   落在广场东北角 (−706.5, −50, 212.5)；落地就往西冲，沿 z 212.5 跑 28 米，绕过门框底座西北角斜切到广场西墙（x −746～−744）z 221 一带，一肩撞穿。
//   撞上以前 0.21 秒那一脚离墙脚感测体 (−746, −51, 219) 6.7 格，6 刻后它亮，3 格外的尖啸体 (−747, −51, 222) 再 3 刻叫第二声（撞上以后 0.24 秒；离第一声 14 秒，过了 10 秒的警告冷却）。
//   出墙一跃过墙外低一格的那条沟，落上石柱台（脚底 −50），沿 z 224.5 一根根撞穿五根 4 格粗的石柱（x −759～−756、−769～−766…−799～−796，高到 y −37）；
//   第五根出来一跃 1 秒上高台（脚底 −45），跑到西头、跃过豁口落上北墙顶，墙顶拱门（x −840～−834）不绕、撞穿，沿墙顶冲到起跳点，照 交接.ts 的 handoffB1 起跳飞扑。
// - 刘心忠：走廊北头（6-追兵落城 末尾站的地方）拿迫击炮炸自己脚下，一弧一弧火箭跳：广场 → 石柱顶（脚底 −36～−35.5，五根） → 高台 → 越过豁口、拱门 → 北墙顶 handoffB1 那一点。
// 强者不绕方块（用户 12-01）：撞墙一律用 动作/开路.ts 的 chargeBreaks，碎的时刻 = 身子前沿碰上那一刻。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { chargeBreaks, type ChargeLook, type ChargeRoute } from '../动作/开路.ts';
import { arcMoveTimed, dist3, nearAngle, yawFromTo, yawToward } from '../动作/关键帧.ts';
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

// ---------- 停顿（画面秒）：6-风矢借道 里磕箭、撞广场西墙；6-破墙追击 里撞五根石柱、撞拱门 ----------
export const PARRY_HOLD = 0.1; // 6 帧（剧本：磕箭停 6 帧）
export const WALL_HOLD = 0.05; // 3 帧（剧本：撞墙停 3 帧）
export const ARCH_HOLD = 0.067; // 4 帧：拱门是这一路最重的一撞
/** 6-风矢借道 的动作秒一共多长（8 秒减去它的两次停顿） */
export const A3END = 8 - PARRY_HOLD - WALL_HOLD;
/** 6-破墙追击 里起跳以前的停顿（五根石柱、拱门） */
const H4 = 5 * WALL_HOLD + ARCH_HOLD;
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
/** 出墙一跃过墙外那条低一格的沟（x −751～−747 脚底 −51），落上石柱台 */
const ledge = P(-752.4, -50, 224.0);
const hpHop = leap(wallOut, ledge, hpWall.t1, { T: 0.34 });
// 石柱 k（0～4）：实心 x −759−10k ～ −755−10k（带两边的台阶就是 −760−10k ～ −754−10k），沿 z 224.5 撞穿
const pillarEast = (k: number) => P(-754.3 - 10 * k, -50, 224.5);
const pillarWest = (k: number) => P(-760.7 - 10 * k, -50, 224.5);
const hpToP0 = sprint([ledge, pillarEast(0)], hpHop.t1, { v: 26, v0: 22, v1: 26 });
/** 撞进石柱 26 米/秒，一撞掉到 19 米/秒匀速穿过去，出来再加速 */
const CRASH_IN = 26, CRASH_V = 19;
const hpPillars: Leg[] = [];
{
  let t = hpToP0.t1;
  for (let k = 0; k < 5; k++) {
    const c = glide(pillarEast(k), pillarWest(k), t, CRASH_V, 'crash', CRASH_V);
    hpPillars.push(c);
    t = c.t1;
    if (k < 4) {
      const r = sprint([pillarWest(k), pillarEast(k + 1)], t, { v: 30, v0: CRASH_V, v1: CRASH_IN, ramp: 0.06, brake: 0.02 });
      hpPillars.push(r);
      t = r.t1;
    }
  }
}
const lastPillar = hpPillars[hpPillars.length - 1]!;
/**
 * 第五根石柱西边出来，一跃上高台（越过高台南翼西南角：(−802, −46, 219～220)、(−801, −46～−45, 220)，飞到四分之一就得高过顶板）。
 * 用户 12-05 定（第 7 条）：原来 1.1 秒、水平 12.7 米/秒，跳得比全片慢一大截；压到 0.5 秒（28 米/秒），重力 150（刘心忠火箭跳那一档）
 * 才在前四分之一里蹿上 5 米、越过翼角，最高点比高台高 2.5 米，落下来砸在台面上
 */
const platformLand = P(-805.8, -45, 211.5);
const hpLeap2 = leap(pillarWest(4), platformLand, lastPillar.t1, { T: 0.5, g: 150 });
const hpLand2 = hold(platformLand, hpLeap2.t1, hpLeap2.t1 + 0.06, 'land', yawFromTo(platformLand, P(-812, -45, 211.5)));
const platformEdge = P(-810.6, -45, 211.5);
const hpPlatform = sprint([platformLand, platformEdge], hpLand2.t1, { v: 24, v0: 8, v1: 24 });
/** 跃过豁口（x −820～−812），落在墙顶羊毛上（x −823 那格是洞，落在它西边）。原来 1.15 秒、11.5 米/秒、弧高 5.3 米；压成 0.46 秒平扑（28.7 米/秒，弧高 1.7 米，用户 12-05 定） */
const roofLand = P(-823.8, -45, 211.5);
const hpGap = leap(platformEdge, roofLand, hpPlatform.t1, { T: 0.46, g: 64 });
const hpLand3 = hold(roofLand, hpGap.t1, hpGap.t1 + 0.05, 'land', yawFromTo(roofLand, P(-830, -45, 211.5)));
const archFace = P(-833.4, -45, 211.5);
const archOut = P(-841.3, -45, 211.5);
// 墙顶 z 211 那一排 x −832～−830 三格只剩幽匿脉（底下是空的），跑到跟前一步跨过去（3.9 米，0.16 秒）
const holeEast = P(-828.85, -45, 211.5), holeWest = P(-832.7, -45, 211.5);
const hpToHole = sprint([roofLand, holeEast], hpLand3.t1, { v: 28, v0: 10, v1: 26 });
const hpHole = leap(holeEast, holeWest, hpToHole.t1, { T: 0.16 });
const hpToArch = sprint([holeWest, archFace], hpHole.t1, { v: 26, v0: 24, v1: 26 });
// 拱门是墙顶上一座深色橡木门楼：脚底那一层是一根横木（x −840～−834），横木底下 x −839、−838、−836 是空的（通到墙肚子里的走廊），
//   所以他是腾空一肩撞进去的（离地 0.7 米的一跃），不落在那几个洞上
//   原来 0.44 秒（18 米/秒）；跟着两跃一起提到 0.34 秒（23 米/秒），重力 48 保住离地 0.7 米（用户 12-05 定：跳跃、冲撞都提到快招那一档）
const ARCH_T = 0.34;
const hpArch = leap(archFace, archOut, hpToArch.t1, { T: ARCH_T, g: 48, act: 'crash' });
const ARCH_V = dist3(archFace, archOut) / ARCH_T;
/**
 * 拱门南边那一排的两根拱脚（z 212，x −835、−839，脚底 −44 起三格高的石墙）：左肩擦过去一根根撞碎，碎块往西偏北喷（6-破墙追击 拱门那一镜在西边迎着拍）。
 * 看片乙 12-03 #4：原来开路胶囊只碎脚底横木和身子那一条，拱脚、木顶都没动，画面上只有一个扭曲泡。碎的时刻 = 身子中心走到那一列；
 * 胶囊截面压到只碎那一列三格（上下、两边的格都留着：边上按格抖 0.5 格，宽 0.6、高 2.9 抖不到隔壁）
 */
const archLegs = [-835, -839].map((x, i) => {
  const mid = P(x + 0.5, -42.5, 212.5);
  const t = hpArch.t0 + Math.abs(mid[0] - archFace[0]) / (dist3(archFace, archOut) / (hpArch.t1 - hpArch.t0));
  return { t, mid, seed: 48 + i };
});
// 出拱门沿墙顶（z 211.5，z 210 那排隔一格一块磨制深板岩）冲到起跳点：速度反推，正好在 TAKEOFF_C 到
const takeoff = handoffB1.huangPanTakeoff.at;
const lastRunPts = [archOut, P(-852.0, -45, 211.4), takeoff];
const lastRun = (() => {
  const span = TAKEOFF_C - hpArch.t1;
  let lo = 5, hi = 40;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    const r = sprint(lastRunPts, hpArch.t1, { v, v0: 16, v1: v, ramp: 0.1 });
    if (r.t1 - r.t0 > span) lo = v;
    else hi = v;
  }
  const r = sprint(lastRunPts, hpArch.t1, { v: hi, v0: 16, v1: hi, ramp: 0.1 });
  if (hi < 18 || hi > 35) throw new Error(`追逐：拱门到起跳点要 ${hi.toFixed(1)} 米/秒才在 6-破墙追击 第 6.6 秒起跳`);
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
export const hpTrack = track([hpLeap1, hpLand1, hpPlaza, hpWall, hpHop, hpToP0, ...hpPillars, hpLeap2, hpLand2, hpPlatform, hpGap, hpLand3, hpToHole, hpHole, hpToArch, hpArch, lastRun, hpDive]);

/** 黄叛的几个时刻（追逐的钟） */
export const hpTimes = {
  jump: HP_JUMP,
  plazaLand: hpLeap1.t1,
  runStart: hpLand1.t1,
  wall: hpWall.t0,
  hop: hpHop.t0,
  pillars: hpPillars.filter((l) => l.act === 'crash').map((l) => l.t0),
  platformJump: hpLeap2.t0,
  platformLand: hpLeap2.t1,
  gapJump: hpGap.t0,
  gapLand: hpGap.t1,
  arch: hpArch.t0,
  archOut: hpArch.t1,
  takeoff: TAKEOFF_C,
  lastRunSpeed: lastRun.t1 > lastRun.t0 ? dist3(archOut, takeoff) / (lastRun.t1 - lastRun.t0) : 0,
};

// 撞墙：每一下都是一个肩撞——打中（墙）、碎墙胶囊、停顿；落地砸一下（不碎地砖）
type ChaseHit = HitEvent & { hold?: number };
// contact：打中（闪光、停顿）和环境交互（裂纹、尘）记在身子前沿碰上墙面那一刻（腿的起点是身子中心到墙面，早 radius / v0 秒）。
//   开路胶囊本来就是前沿碰上格面那一刻碎（动作/开路.ts）：记在身子中心到墙面时，墙砖先飞三帧才闪（第三版二轮复看甲 轻，6-风矢借道 撞广场西墙）。
//   碎格、振动的时刻不动（尖啸链照旧）；石柱、拱门那几下没报，照旧
// 石柱：洞口那圈裂纹只画在柱子东面上（z 222～226、脚底 −50 到柱头 −37），缝宽减半、热光 0.05 秒褪完。原来没裁，四格宽的柱子上裂纹伸出柱边 1～2 格悬在半空，
//   加上粗缝、一路橙光，读成一根根藤蔓（第三版二轮复看乙 L1）
const PILLAR_FACE = { z: [G4(0, 0, 226)[1] + 0.05, G4(0, 0, 222)[1] - 0.05], y: [G4(0, -50, 0)[2], G4(0, -37, 0)[2] - 0.05] } as const;
const onPillarFace = (p: V3) => p[1] >= PILLAR_FACE.z[0] && p[1] <= PILLAR_FACE.z[1] && p[2] >= PILLAR_FACE.y[0] && p[2] <= PILLAR_FACE.y[1];
// 广场西墙（x −744，z 209～231、脚底 −50 到墙头 −45）：裂纹照石柱那样细、只画在墙面上；闪光、灯、冲击扭曲都压小，火星减半。
//   原来照库默认，墙上五到八条粗金缝分叉像藤蔓，他在白光球心里只剩一个带红青边的黑影，看不出肩先撞上（第三版三看甲 中 3）
const WALL_FACE = { z: [G4(0, 0, 231)[1] + 0.05, G4(0, 0, 209)[1] - 0.05], y: [G4(0, -50, 0)[2], G4(0, -45, 0)[2] - 0.05] } as const;
const onWallFace = (p: V3) => p[1] >= WALL_FACE.z[0] && p[1] <= WALL_FACE.z[1] && p[2] >= WALL_FACE.y[0] && p[2] <= WALL_FACE.y[1];
const crashes: { leg: Leg; seed: number; strength: number; hold: number; radius: number; breachRadius: number; breachHeight: number; toTrim?: number; v0: number; up?: number; contact?: boolean; crack?: WallCrack; clip?: (p: V3) => boolean; look?: HitEvent['look'] }[] = [
  { leg: hpWall, seed: 32, strength: 2.4, hold: WALL_HOLD, radius: 0.9, breachRadius: 3.1, breachHeight: 5.0, v0: 26, contact: true, crack: { width: 0.07, glowCool: 0.05, reach: 2.6, branches: 7, rim: 0.2 }, clip: onWallFace, look: { flash: 0.25, light: { scale: 0.3 }, shock: 0.5, sparkScale: 0.5 } },
  ...hpPillars.filter((l) => l.act === 'crash').map((leg, k) => ({ leg, seed: 41 + k, strength: 2.1, hold: WALL_HOLD, radius: 0.75, breachRadius: 2.8, breachHeight: 4.8, v0: CRASH_IN, crack: { width: 0.06, glowCool: 0.05 }, clip: onPillarFace })),
  // 拱门：breachHeight 5.4 从脚底 +0.15 起轰塌整座深色橡木门楼与四根立柱，绝不挖穿 y=-46 北墙顶板；toTrim 1.6 防胶囊圆头侵蚀西侧跑道
  { leg: hpArch, seed: 47, strength: 2.3, hold: ARCH_HOLD, radius: 0.7, breachRadius: 3.1, breachHeight: 5.4, toTrim: 1.6, v0: ARCH_V, up: 0.8 },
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
  // 两跃提速以后落得更重（跃高台落下时竖直 27 米/秒）：打中、落地都加一档（用户 12-05 第 7 条）
  { t: hpLeap2.t1, at: platformLand, kind: 'land', strength: 1.5, dir: [0, 0, -1] },
  { t: hpGap.t1, at: roofLand, kind: 'land', strength: 1.3, dir: [0, 0, -1] },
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
  // 顺带清除撞碎深色橡木拱门后残留于 y=-41..-39、z=208..212 半空的浮空橡木木檐（胶囊底在 y=-41.7 绝不伤下方通道且不增感测体振动）
  {
    t: hpArch.t0 + 0.06,
    kind: 'capsule',
    from: P(-835.4, -39.6, 210.4),
    to: P(-839.6, -39.6, 210.4),
    t1: hpArch.t0 + 0.24,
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
      velocity: [d[0] * c.v0, d[1] * c.v0, 0],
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
  { kind: 'landing', t: hpLeap2.t1, at: platformLand, strength: 1.5, cracks: false, seed: 227 },
  { kind: 'landing', t: hpGap.t1, at: roofLand, strength: 1.3, cracks: false, seed: 228 },
];
/** 黄叛的步态起点（周期数）：起-核对 扫过 0～1，0.2～0.25 这一档跑的那几段每一脚都踩在实地上（广场、石柱间、北墙顶有几个塌了的单格坑） */
export const HP_PHASE = 0.225;
/** 黄叛疾跑的冲劲（疾跑.ts 的 burst，压得最低的那一档：一路撞过去的人） */
export const HP_BURST = 1;
/** 黄叛疾跑的落脚 */
export const hpSteps = footfalls(hpTrack, HP_PHASE, 0, TAKEOFF_C, { burst: HP_BURST });

/** 停顿（追逐的钟）：撞墙那几下 */
export const chaseStops: HitStop[] = chaseHits.filter((h) => h.hold).map((h) => ({ t: h.t, hold: h.hold! }));

// ---------- 刘心忠：超高速爆坑级连环火箭跳（爆发峰速 103～119 m/s，远超原版激流 III 三叉戟 60 m/s 静止冲刺） ----------
// 每一跳：杖往脚下一指、迫击炮炸在脚边（同时爆出 3 层炽金定向推冲环 + 爆坑飞石 + 坑沿压斜），沿同一条安全抛物线走起爆急加速爆发样条（前 0.12～0.22s 瞬时拉出 103～119 m/s 极速弹射，随后高空微顿急刹落柱）；
// 广场上炸点贴北墙脚（z=209.5～209.8，轰开广场北墙但不侵蚀黄叛 z=212.5 跑道与感测体 8 格圈）；
// 石柱顶三连跳精确卡进 6-破墙追击 镜「火箭跳」（c=8.81～9.94），104.7～118.9 m/s 贴顶平射掠过巨柱，弧顶仅 0.85m 绝不擦洞顶，且起跳后炸碎身后柱顶外沿绝不伤后续落脚；
// 越过拱门一跳用 g=148 / T=0.68s / burst=1.82（118.1 m/s 爆发高抛，弧顶 y=-36.4 居中于拱门顶 -39 与洞顶 -32 之间），最终平稳站上 handoffB1.liuXinzhong
type HopDef = {
  to: V3;
  T: number;
  g: number;
  /** 起爆瞬时爆发倍率（重参数化同一抛物线，不改弧顶高度与起落时刻，把前段推升至 100～120 m/s） */
  burst: number;
  /** 落地收尾剩余速度比例（默认 0.26，保顺滑急刹不僵住） */
  tail: number;
  rest: number;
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
const hops: HopDef[] = [
  // 精确保持 8 跳（03 里 3 跳、04 里 5 跳，与全场 allHits 序号及各段声音表逐位对齐不产生连锁漂移）；
  // size/lightScale/boostIntensity 经 4K 静帧二轮收敛：在 5～8 米近景跟拍下既保留完整爆坑级炸坑（crater 2.3～3.6 + 成片连体飞石 + 压斜坑沿 + 3 层定向推冲环），又彻底杜绝起爆首帧过曝洗白与彩虹色散
  // hop 0 (03)：走廊北口 → 广场东（c=5.52→5.86，8m 短距离出廊爆发 61.5 m/s；离感测体 >8 格，crater 1.8 保安全）
  { to: P(-711.5, -50, 211.2), T: 0.34, g: 56, burst: 3.1, tail: 0.2, rest: 0.14, size: 2.0, crater: 1.8, lightScale: 0.18, boostRadius: 4.0, boostIntensity: 0.52 },
  // hop 1 (03)：广场东 → 广场西（c=6.00→6.46，27 米一发 115.4 m/s 极限平射贯穿广场！贴北墙脚炸开广场北墙，离黄叛跑道 2.9 格）
  { to: P(-738.5, -50, 211.5), T: 0.46, g: 56, burst: 1.92, tail: 0.26, rest: 0.36, blast: P(-711.5, -50, 209.6), size: 2.1, crater: 2.3, lightScale: 0.16, boostRadius: 4.0, boostIntensity: 0.5 },
  // hop 2 (03)：广场西 → 第一根石柱顶（c=6.82→7.72，在「冲」尾 6.82 轰然起爆 104.8 m/s 跃过西墙上柱 0 顶；7.72→8.83 画外蓄势，切进 04「火箭跳」首帧即爆）
  { to: P(-757.5, -36, 223.5), T: 0.9, g: 44, burst: 2.42, tail: 0.24, rest: 1.11, blast: P(-738.5, -50, 209.8), size: 2.2, crater: 2.4, lightScale: 0.18, boostRadius: 4.2, boostIntensity: 0.52 },
  // hop 3 (04)：柱 0 顶 → 柱 2 顶（c=8.83→9.16，115.3 m/s 爆发平射！轰碎柱 0 顶外沿，低平贴顶 0.8m 弧高）
  { to: P(-777.5, -36, 223.5), T: 0.33, g: 56, burst: 1.88, tail: 0.26, rest: 0.12, size: 2.1, crater: 3.6, lightScale: 0.16, boostRadius: 4.1, boostIntensity: 0.48 },
  // hop 4 (04)：柱 2 顶 → 柱 4 顶（c=9.28→9.62，118.9 m/s 极速弹射！轰碎柱 2 顶外沿，远超激流 III 三叉戟 60 m/s 基准）
  { to: P(-798.5, -36, 224.5), T: 0.34, g: 56, burst: 1.9, tail: 0.26, rest: 0.12, size: 2.1, crater: 3.6, lightScale: 0.16, boostRadius: 4.1, boostIntensity: 0.48 },
  // hop 5 (04)：柱 4 顶 → 高台北沿（c=9.74→10.12，103.6 m/s！g=148 使起跳初速微昂 +4.4 m/s、弧顶 y=-35.9，完全越过柱 4 西北檐零穿模，在「火箭跳」尾段炸塌柱 4 顶俯冲掠入高台）
  { to: P(-803.5, -45, 208.6), T: 0.38, g: 148, burst: 2.35, tail: 0.26, rest: 0.12, size: 2.1, crater: 3.6, lightScale: 0.16, boostRadius: 4.1, boostIntensity: 0.48 },
  // hop 6 (04)：高台北沿 → 北墙顶北沿（c=10.24→10.66，112.1 m/s！炸点偏北 z=207.8 不伤黄叛高台落点 z=211.5）
  { to: P(-826.5, -45, 209.4), T: 0.42, g: 56, burst: 2.0, tail: 0.26, rest: 0.12, blast: P(-803.5, -45, 207.8), size: 2.2, crater: 2.3, lightScale: 0.2, boostRadius: 4.4, boostIntensity: 0.55 },
  // hop 7 (04)：北墙顶北沿 → 越过拱门落交接点北 0.3m（c=10.78→11.46，118.1 m/s 高抛弧顶 y=-36.4 完美越拱门不撞洞顶；炸点保留原 z=209.4 保持感测体链不变，crater 1.6 保北墙通道完整）
  { to: [handoffB1.liuXinzhong[0], handoffB1.liuXinzhong[1] + 0.3, handoffB1.liuXinzhong[2]], T: 0.68, g: 148, burst: 1.82, tail: 0.26, rest: 0.12, size: 2.2, crater: 1.6, lightScale: 0.2, boostRadius: 4.4, boostIntensity: 0.55 },
];
/** 交接点离墙顶南沿的女墙 (−855, −45, 213) 只有 0.15 米：侧身对着女墙，肩宽就插进去；脸朝南（场子）往西偏 20°，身子前后薄的那一面贴着女墙，头再转过去看李樱 */
const faceArena = nearAngle(yawFromTo(handoffB1.liuXinzhong, handoffB1.liYing), yawToward(-Math.sin((20 * Math.PI) / 180), -Math.cos((20 * Math.PI) / 180)));
/** 头一跳（追逐的钟）：随黄叛俯冲同步爆出走廊，精确卡进「跳广场」→「冲」→「火箭跳」 */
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
    // 最后一跳落地就转过来朝场子、轻落（深蹲一迈腿就插进女墙）
    const last = i === hops.length - 1;
    const land = hold(h.to, l.t1, l.t1 + h.rest, 'land', last ? faceArena : yawFromTo(from, h.to));
    liuLegs.push(last ? styled(land, 'soft') : land);
    t = l.t1 + h.rest;
    from = h.to;
  }
}
const liuEnd = handoffB1.liuXinzhong;
const liuLastLand = liuLegs[liuLegs.length - 1]!;
// 缓完那一下往女墙跟前挪半步站到交接点（0.3 米，0.25 秒）
const liuStep = glide(liuLastLand.at(liuLastLand.t1), liuEnd, liuLastLand.t1, 2.4, 'stand', 0, faceArena);
export const liuTrack = track([...liuLegs, liuStep, hold(liuEnd, liuStep.t1, 99, 'stand', faceArena)]);
/** walkEnd：站到交接点那一刻（之后站着，6-破墙追击 里杖横在身前） */
export const liuTimes = { first: LIU_FIRST, hops: liuHops, walkEnd: liuStep.t1 };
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
// 下面这些是一路上 8 格内够得着的（起-核对 拿方块数据推过：黄叛、刘心忠的脚步、落地没踩羊毛的、没被羊毛挡的）。
// 广场：落地砸碎的地砖亮东北角两只（8 格内没有尖啸体）；往西冲那几脚、撞墙碎的格亮墙脚一圈，头一只 (−746, −51, 219) 连着尖啸体 (−747, −51, 222)，第二声。
// 第二声以后 10 秒警告冷却（到 6-拆恼鬼 里），石柱、高台、墙顶一路亮的都不叫
const chaseSensors: BlockPos[] = [
  [-700, -50, 208], [-699, -50, 208], [-702, -51, 219], [-701, -51, 224],
  [-746, -51, 219], [-747, -51, 217], [-745, -51, 224], [-751, -51, 216], [-748, -51, 230], [-747, -51, 230],
  [-761, -50, 227], [-762, -50, 222], [-762, -50, 223], [-763, -50, 223], [-763, -50, 228], [-761, -49, 216], [-767, -48, 221], [-766, -36, 225], [-795, -50, 228],
  [-802, -44, 213], [-802, -45, 214], [-801, -44, 214], [-829, -51, 206], [-821, -44, 213], [-821, -45, 214], [-820, -45, 214], [-840, -49, 210], [-841, -48, 213],
];
/**
 * 高台、北墙顶（脚底 −45）一路的落地、脚步：踩的多是羊毛（不出振动），没踩羊毛的那几脚 8 格内也没有感测体，不算。
 * 推过不亮、不在上面的表里的：(−801, −44, 218)（第五根石柱碎的格到它的六条线都穿过羊毛）、(−803, −51, 215)（高台上那一炮真碎的只有面上两格，够不着它；
 * 下面 craterCells 按半径估的坑比真坑大）
 */
const onWoolLevel = (at: V3) => Math.abs(at[2] - P(0, -45, 0)[2]) < 0.3;
export const chasePulses: PulseDef[] = sensorPulses(chaseSensors, [
  ...hpSteps.filter((s) => !onWoolLevel(s.at)),
  ...chaseHits.filter((h) => h.kind === 'land' && !onWoolLevel(h.at)),
  ...chaseBreaks.flatMap((b) => (b.kind === 'sphere' ? [{ t: b.t, at: b.center }] : [])),
  ...crashVibrations,
  ...archLegs.flatMap((l) => [-1, 0, 1].map((dy) => ({ t: l.t, at: [l.mid[0], l.mid[1], l.mid[2] + dy] as V3 }))),
  ...liuBlasts.flatMap((b) => [b, ...craterCells(b.at).map((at) => ({ t: b.t, at }))]),
  ...liuHops.map((h) => ({ t: h.land, at: liuTrack.at(h.land) })).filter((l) => !onWoolLevel(l.at)),
]);

// ---------- 兼容旧 6-拆恼鬼、6-迫击炮（承组换掉以后删）：旧版两人刹在墙顶站着 ----------
export const hpStopAt = takeoff;
export const liuChase = { at: (_s: number): V3 => liuEnd, stop: 0 };
