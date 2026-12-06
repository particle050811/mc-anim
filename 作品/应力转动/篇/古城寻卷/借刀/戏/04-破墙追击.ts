// 6-破墙追击（起 4，3 秒，第三版）：黄叛撞穿广场西墙出来，沿石柱台南沿那条道往西疾跑；刘心忠在第一根石柱顶上一炮高抛，正落在他脚后跟，
//   把他近乎笔直地崩出去 37 米（0.28 秒），越过高台、豁口一头撞穿墙顶拱门，落上北墙顶一滑，冲到 handoffB1 的起跳点，段尾前 0.4 秒朝场子里的李樱飞扑下去；
//   刘心忠同一刻炸自己脚下，贴着柱顶平射上北墙顶，刹住、跑到交接点。不说话。纯函数。
// 分镜见 剧本.md「6-破墙追击」；路线、速度在 追逐.ts（本段动作秒 a = 追逐的钟 − A3END）。下面是实际落的秒和改动的原因：
// - 用户 12-05 看发布版第 938–1242 帧：「跳 3 次撞 3 次墙 用迫击炮加速 3 次 有点乏味了」「迫击炮加速的速度应该非常快，而不是像这样跟跳跃差不多」。
//   原来撞五根石柱、跃高台、跃豁口、撞拱门，刘心忠柱顶一弧一弧五跳，机位都是侧面跟着一个人跳或撞。现在跑一段、一炮弹射、撞一下，每样只一次，
//   机位换着来：柱顶越过刘心忠左肩的定机位、切回尖啸体、跑道尽头定机位、拱门南边侧面、反打、身后跟。全段原速，快靠真速度和剪辑（用户 12-05：不许时间缩放）。
// - 弹射那一镜是定机位：机位在跑道西头他身前 5 米、贴地，炮砸下来那一刻他朝镜头左上方崩出去，离镜头 2 米擦过，炸后一帧就出画；
//   画里留炸点、冲击环、碎块。刘心忠同一刻在柱顶炸自己那一下、平射过来那一路这一镜里都被石柱台挡着（只出声），「拱门」末尾他从画右上方贴着镜头掠过去。
// - 飞扑（起跳点 → handoffB1 打到点，0.7 秒，和 6-拆恼鬼 同一个弧，最高点比起跳点高 0.6 米）越过北墙南沿：一蹬收腿过垛，
//   右脚扫碎墙沿上那一格女墙；墙沿别的格不碎，后面几段有人站在上面（见「碎墙」）。
// - 李樱从城西跑过来不入镜：第 0.6 秒从场子西头半空里一跃落到 handoffB1 那块羊毛上（场子里四面都是感测体，他只踩羊毛）。
import type { V3 } from '@engine/core/坐标.ts';
import { softMin } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { add3, bump, lerpV, mixJoints, nearAngle, norm3, poseTrack, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot, smoothShot } from '../动作/镜头.ts';
import { full, lobCast, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { cellMid } from '../地点.ts';
import { segmentSpans } from '../时钟.ts';
import { handoffB1 } from './交接.ts';
import { A3END, catapult, CATAPULT_SHELL_T, chaseBreaks, chaseEnv, chaseHits, chasePulses, chaseStops, hpDive, hpSteps, hpTimes, HP_BURST, HP_PHASE, hpTrack, liuMortarPaths, liuRocketHits, liuTimes, liuTrack } from './追逐.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import type { Beat, BlockPos, BreakDef, EnvDef, HuangPanState, LiuState, LiYingState, PulseDef } from './类型.ts';
import { hold, leap as leapTo, track } from './起-走位.ts';
import { mixPose, moverPose } from './起-姿势.ts';
import { hpPoses, liPoses, liuPoses } from './承-姿势.ts';
import { scriptedHomingPath } from './承-走位.ts';
import { liuStaffMuzzle } from './杖头.ts';

const key = '6-破墙追击';
/** 本段动作秒 ↔ 追逐的钟 */
const C = (a: number) => A3END + a;
const A = (c: number) => c - A3END;
const SEG = segmentSpans[key].end - segmentSpans[key].start;
const holds = chaseStops.filter((s) => s.t >= A3END);
/** 本段动作秒一共多长 */
export const endA = SEG - holds.reduce((s, h) => s + h.hold, 0);

// ---------- 李樱：从场子西头半空里落到羊毛上，等着 ----------
const liWool: BlockPos = [-874, -51, 219];
const liFeet = feetOnWool(liWool);
/** 原来 2.45（段长 5.65）：段短了，他落羊毛跟着提前，「反打」那一镜（1.92 起）已经站稳 */
const LI_APPEAR = 0.6;
const liLeap = leapTo(G4(-899.5, -44.0, 219.2), liFeet, LI_APPEAR, { T: 0.85 });
const liTrack = track([liLeap, hold(liFeet, liLeap.t1, liLeap.t1 + 0.22, 'land')]);
const hpChestAt = (a: number): V3 => add3(hpTrack.at(C(a)), [0, 0, 1.3]);
const liYingAt = (a: number): LiYingState => {
  if (a < LI_APPEAR) return { pose: placePose(poses.dash, liLeap.at(LI_APPEAR)), blade: sheathed, hidden: true };
  if (a < liLeap.t1 + 0.22) return { pose: moverPose(liTrack, a, { place: true, phase0: 0.1 }), blade: sheathed, afterimage: a < liLeap.t1 };
  // 刀在鞘里，抬头看着墙顶上的两个人；黄叛起跳那一下收成居合架势（侧身闪是 6-拆恼鬼 的事）
  // 接：人物动作：风吹衣角（没有衣摆零件）
  const look = hpChestAt(Math.min(a, A(hpTimes.takeoff) + 0.1));
  const yaw = nearAngle(0, yawFromTo(liFeet, look));
  const up = (Math.atan2(look[2] - (liFeet[2] + 1.6), Math.hypot(look[0] - liFeet[0], look[1] - liFeet[1])) * 180) / Math.PI;
  //   段末收成 6-拆恼鬼 第一帧的居合架势 liPoses.iaiLoose（关节、头都一样，切过去不跳）
  const ready = smoothstep01(win(a, A(hpTimes.takeoff) - 0.1, A(hpTimes.takeoff) + 0.25));
  const j = mixJoints(full(poses.tense), full(liPoses.iaiLoose), ready);
  return { pose: { ...placePose(j, liFeet, yaw), headPitch: lerp(Math.min(40, up), j.headPitch, ready), headYaw: j.headYaw * ready }, blade: sheathed };
};

// ---------- 黄叛 ----------
const bowShoulder = { armL: 160, armLRoll: 20, elbowL: 120 };
/**
 * 被炮崩出去：一下拍平、左肩在前（同肩撞往右拧 34°，脊柱扭转不过真人常态的 35°），扛着弓的左手顺着往前伸，右臂往后甩、贴着身子外侧，两腿拖在后面，头抬着看前面。
 * 撞进拱门照样顶着左肩；出门落墙顶前 0.07 秒腿往下放、身子立起来接滑。右臂不往里收着护头：那样上臂插进胸口（姿势体检 2.7 像素）
 */
const flung = { pitch: -78, headPitch: 46, twist: -34, armR: -35, armRRoll: -15, elbowR: 25, armL: 168, armLRoll: 16, elbowL: 30, legR: 6, kneeR: 22, legL: -8, kneeL: 46, ground: 0 };
const huangPanAt = (a: number): HuangPanState => {
  const c = C(a);
  const p = moverPose(hpTrack, c, { phase0: HP_PHASE, burst: HP_BURST });
  const act = hpTrack.legAt(c).act;
  if (c >= hpTimes.takeoff) {
    // 飞踢：一蹬两腿就收上来（垛 (−861, −45, 213) 就在飞扑线上，腿收慢了扫进去），成 6-拆恼鬼 接着用的飞踢（承-姿势 的 flyingKick），
    //   朝向也和它一样顺着飞扑线，切过去不跳；擦过女墙那一下右腿往外一扫
    // 接：人物动作：飞踢（30 米/秒朝人踹下去）
    const k = smoothstep01(win(c, hpTimes.takeoff, hpTimes.takeoff + 0.05));
    //   过垛那 0.15 秒左腿再抱紧、往里收（垛在飞扑线左边，飞踢那条折着的左小腿正好低过垛顶 0.1 格）。
    //   膝只折到 115°（原来 160°：超出真人活动度、小腿插进身子，方块腿折过 110～115° 小腿就埋进大腿，姿势体检，用户 12-05 要像真人）；
    //   大腿还抬到 110°、往里收 25°，碰撞体检照旧不碰垛。大腿再抬到 115° 两条小腿就快插到一起（1.99 像素），不抬
    const sweep = bump(c, hpTimes.takeoff + KICK_T - 0.1, hpTimes.takeoff + KICK_T + 0.1);
    const tuck = 1 - smoothstep01(win(c, hpTimes.takeoff + 0.14, hpTimes.takeoff + 0.3));
    const fk = hpPoses.flyingKick;
    //   右腿照 6-拆恼鬼 的关键帧（它的 −1 秒 flyingKick → 0.3 秒踹到时 legR 70，ease in）往下压，切过去那一帧对得上
    const u05 = Math.min(1, Math.max(0, (a - endA + 1) / (handoffB1.huangPanImpact.story - handoffB1.story + 1)));
    const kick = placePose({ ...full(fk), legR: lerp(fk.legR, 70, u05 * u05), legL: lerp(fk.legL, 110, tuck), kneeL: lerp(fk.kneeL, 115, tuck), legLRoll: 25 * tuck, legRRoll: -50 * sweep }, hpTrack.at(c), diveYaw);
    //   扛弓的左臂（bowShoulder）单独 0.2 秒放成飞踢的手：原来从没扛弓的 p 混过去，起跳那一帧左臂先掉成疾跑的摆臂（armL 160 → −27，一帧 187°，
    //   姿势体检，用户 12-05 要像真人）。0.2 秒以后照旧是飞踢，段尾交接 B1 不变
    const lift = smoothstep01(win(c, hpTimes.takeoff, hpTimes.takeoff + 0.2));
    const dive = mixPose({ ...p, ...bowShoulder }, kick, k);
    const pose = lift >= 1 ? dive : { ...dive, armL: lerp(bowShoulder.armL, kick.armL, lift), armLRoll: lerp(bowShoulder.armLRoll, kick.armLRoll, lift), elbowL: lerp(bowShoulder.elbowL, kick.elbowL ?? 0, lift) };
    // 北墙顶飞扑（起跳接 6-拆恼鬼）开 5 槽高速破风残影
    return { pose: { ...pose, ground: 0 }, afterimage: 'highSpeed' };
  }
  const carry = act === 'run' || act === 'air' ? bowShoulder : {};
  const run = { ...p, ...carry };
  if (c >= hpTimes.launch && c < hpTimes.deckLand + 0.06) {
    // 炮一炸两帧拍平（从疾跑混过去）
    const k = smoothstep01(win(c, hpTimes.launch, hpTimes.launch + 0.035));
    const land = smoothstep01(win(c, hpTimes.deckLand - 0.07, hpTimes.deckLand + 0.06));
    const air = mixPose(run, placePose(full(flung), hpTrack.at(c), hpTrack.yaw(c)), k);
    return { pose: land > 0 ? mixPose(air, run, land) : air, afterimage: GHOST_SHOTS.some(([a0, a1]) => a >= a0 && a < a1) ? 'highSpeed' : false };
  }
  return { pose: run, afterimage: false };
};

// ---------- 刘心忠 ----------
// 在第一根石柱顶上放弹射那一炮：后上方举杖往前甩（姿势库 lobCast，13 帧到出手），身子朝着炮落的那一点
const lob = lobCast(A(liuTimes.fire) - 13 / 60);
const lobPose = poseTrack(lob.keys);
const lobYaw = yawFromTo(liuTrack.at(liuTimes.fire), catapult.at);
const lobWeight = (a: number) => smoothstep01(win(a, lob.keys[0]!.t - 0.08, lob.keys[0]!.t + 0.04)) * (1 - smoothstep01(win(a, lob.end, lob.end + 0.12)));
const liuAt = (a: number): LiuState => {
  const c = C(a);
  if (c >= liuTimes.settle) {
    // 跑到交接点跟前往南挪半步站上去，杖横在身前，看着场子里；两腿并着站（脚尖离女墙只有 0.15 米，一迈步就插进去），头转过去盯李樱。
    //   腿 0.06 秒就并上：他等「飞扑」的机位从他北边过去才跑过来，到这儿离段尾只剩 0.2 秒，这时在机位背后
    const look = smoothstep01(win(c, liuTimes.settle, liuTimes.settle + 0.3));
    const feet = smoothstep01(win(c, liuTimes.settle, liuTimes.settle + 0.06));
    const p = placePose(mixJoints(full(poses.tense), full(poses.castForward), 0.5 * look), liuTrack.at(c), liuTrack.yaw(c));
    const toLi = nearAngle(0, yawFromTo(liuTrack.at(c), liFeet) - liuTrack.yaw(c));
    const p04 = { ...p, legR: lerp(p.legR, 4, feet), kneeR: lerp(p.kneeR ?? 0, 8, feet), legL: lerp(p.legL, -4, feet), kneeL: lerp(p.kneeL ?? 0, 8, feet), headPitch: -18 * look, headYaw: Math.max(-60, Math.min(60, toLi)) * look };
    // 段末最后两帧收成 6-拆恼鬼 第一帧的样子（liuPoses.watch，朝着飞扑里的黄叛）：原来段末朝 160°、那边 105°，切过去身子一扭 55°。
    //   这时候他已经出了飞扑那一镜的画（体检「画里 0」），转身看不见；那个架势身子离南边女墙 (−855, −45, 213) 不到 0.15 格，
    //   只给两帧（一闪而过），早转的话体检报 20 多帧穿模
    const toHp = smoothstep01(win(a, endA - 3 / 60, endA - 2 / 60));
    if (toHp <= 0) return { pose: p04 };
    const p05 = placePose(full(liuPoses.watch), liuTrack.at(c), nearAngle(liuTrack.yaw(c), yawFromTo(liuTrack.at(c), hpTrack.at(c))));
    return { pose: mixPose(p04, p05, toHp) };
  }
  // 火箭跳：腾空阶段全开 5 槽高速残影
  const air = liuTrack.legAt(c).act === 'air';
  const p = moverPose(liuTrack, c, { armRScale: 0.5, phase0: 0.4, height: liuHeight });
  const w = lobWeight(a);
  if (w <= 0) return { pose: p, afterimage: air ? 'highSpeed' : false };
  const cast = placePose(lobPose(a), p.loc as V3, nearAngle(p.yaw ?? 0, lobYaw));
  return { pose: mixPose(p, { ...cast, ground: p.ground ?? 1 }, w), afterimage: false };
};

// ---------- 炮 ----------
// 弹射那一炮：杖头出膛，高抛越过四根柱顶，正落在黄叛脚后跟（追逐.ts 的 catapult.at）。按时刻编排的抛物线（承-走位.ts 的 scriptedHomingPath）：
//   flyHoming 积出来的落点、时刻跟着导引参数走，卡不住他崩出去那一刻。重力 90 格/秒²：最高点比杖头高 1.8 格，离第一根柱顶上的洞顶还有半格
const SHELL_G = 90;
const shellFrom = liuStaffMuzzle({ pose: liuAt(A(liuTimes.fire)).pose });
const shellV0: V3 = (() => {
  const d = sub3(catapult.at, shellFrom), T = CATAPULT_SHELL_T;
  return [d[0] / T, d[1] / T, (d[2] + 0.5 * SHELL_G * T * T) / T];
})();
const shellAt = (a: number): V3 => {
  const s = a - A(liuTimes.fire);
  return [shellFrom[0] + shellV0[0] * s, shellFrom[1] + shellV0[1] * s, shellFrom[2] + shellV0[2] * s - 0.5 * SHELL_G * s * s];
};
const shellVel = (a: number): V3 => [shellV0[0], shellV0[1], shellV0[2] - SHELL_G * (a - A(liuTimes.fire))];
const catapultShell = scriptedHomingPath({ at: shellAt, vel: shellVel }, A(liuTimes.fire), A(catapult.t), 'ground', 69);
// 刘心忠自己平射那一跳的炮：杖尖往脚边一发（追逐.ts 的 liuMortarPaths），起跳那一刻落地炸
// 接：爆炸环境：火箭跳身后拖着一道烟（炮火的光是爆炸自带的）
const mortarPaths = [catapultShell, ...liuMortarPaths(A3END, A3END, 99)];

// ---------- 碎墙、振动 ----------
// 追逐.ts 的碎墙按追逐的钟，挪到本段动作秒
const toA = (b: BreakDef): BreakDef => ('t1' in b ? { ...b, t: A(b.t), t1: A(b.t1) } : { ...b, t: A(b.t) });
// 飞扑越过北墙南沿，只扫碎飞扑线右边 1.3 米那一格女墙 (−865, −45, 213)（起跳后 KICK_T 秒离它最近，右脚往外一扫）。
//   墙沿别的格都不碎（合组查出原来的开路胶囊碎了后面有人站的格）：垛 (−861, −45, 213) 上 6-迫击炮 到 6-第四声 黄叛一直站着，
//   墙沿顶板 (−865, −46, 214)、(−863, −46, 214) 是 B3 两个追兵站的地方。飞扑的弧过墙沿时脚比顶板高 0.3 米以上；垛就在飞扑线上、离起跳点 1.35 米，靠一蹬就收腿越过去
const KICK_T = 0.25;
const parapet: BlockPos = [-865, -45, 213];
const diveDir = norm3(sub3(hpDive.at(hpTimes.takeoff + 0.38), hpDive.at(hpTimes.takeoff + 0.04)));
const diveYaw = yawFromTo(handoffB1.huangPanTakeoff.at, handoffB1.huangPanImpact.at);
// 感测体：追逐.ts 按原版算的一路（跑道上的脚步、弹射那一炮、撞拱门碎的格，刘心忠的炮炸），挪到本段动作秒；都在第二声的 10 秒警告冷却里，尖啸体不叫
const pulses: PulseDef[] = chasePulses.filter((p) => p.t >= A3END).map((p) => ({ ...p, t: A(p.t) }));
// 环境交互：追逐.ts 的撞墙、落地、踩地挪到本段动作秒；飞扑起跳那一蹬把墙顶蹬裂
const env: EnvDef[] = [
  ...chaseEnv.filter((e) => e.t >= A3END).map((e) => ({ ...e, t: A(e.t) })),
  { kind: 'steps', t: A(A3END), steps: hpSteps.filter((s) => s.t >= A3END).map((s) => ({ ...s, t: A(s.t) })), strong: true, by: '人', seed: 251 },
  { kind: 'landing', t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, strength: 1.5, cracks: false, seed: 252 },
];
/** 声音.ts 照着配声的几个时刻（本段动作秒）：弹射、刘心忠平射起跳、撞拱门、飞扑起跳 */
export const times = { launch: A(catapult.t), liuBoost: A(liuTimes.boost), arch: A(hpTimes.arch), takeoff: A(hpTimes.takeoff) };

// ---------- 镜头 ----------
const hpAt = (a: number) => hpTrack.at(C(a));
const liuAtP = (a: number) => liuTrack.at(C(a));
const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
const T = times;
const LOB_CAM = G4(-751.5, -33.6, 226.8);
const shot = {
  // 柱顶：越过刘心忠左肩，他在第一根石柱顶上举杖放那一炮，黄叛在底下跑道上往西冲
  lob: [0, 0.58],
  // 第二声（续）：叫后 0.9～1.29 秒切回尖啸体，环最大（看片甲 #5：撞墙那一镜里只看得到叫的头 0.33 秒）
  shriek: [0.58, 0.96],
  // 弹射：跑道西头定机位，他迎着镜头冲过来，炮从天上砸在他脚后跟，两帧崩出画；留到炸开的环、碎块散开，远处柱顶刘心忠那一炸
  launch: [0.96, 1.52],
  // 拱门：墙南边侧面，他从画右射进来一头撞穿门楼，从左边冲出来落墙顶一滑；刘心忠随后从拱门南边掠过去
  arch: [1.52, 1.92],
  // 反打：场子里李樱站在羊毛上，刀在鞘里，抬头看着墙顶上的人
  reverse: [1.92, T.takeoff - 0.25],
  // 飞扑：身后跟着冲到墙沿起跳（起跳前 0.25 秒切进来）
  dive: [T.takeoff - 0.25, 99],
} as const;
/** 黄叛的残影只在弹射、拱门两镜给（看片甲 #4、乙 #16：正后拍时残影夹在镜头和他中间）；这两镜他横着、斜着出画，残影拖在他身后那一路 */
const GHOST_SHOTS = [shot.launch, shot.arch] as const;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  homingMortars: [{ paths: mortarPaths }],
  shots: [
    // 柱顶：定机位，机位在第一根石柱东南、和刘心忠的头一样高，越过他左肩往西俯看那条道（16 毫米）：他举杖往前一甩，炮朝道那头高高飞出画顶；
    //   黄叛 0.2 秒从画下沿冲进来，顺着道往远处跑（机位贴着刘心忠身后往下看的话，黄叛头 0.28 秒在镜头底下出画）。
    //   看点取同一个方向上镜头前 5.5 米（画面不变）：体检按离看点最近的人认主体，这一镜的主体是刘心忠
    { name: '柱顶', t0: shot.lob[0], t1: shot.lob[1], cam: () => ({ pos: LOB_CAM, tgt: add3(LOB_CAM, scale3(norm3(sub3(G4(-768.0, -40.5, 228.0), LOB_CAM)), 5.5)), lens: 16 }) },
    // 第二声（续）：尖啸体硬保护完好无损，3.6x 声波环一圈圈往上冒
    { name: '第二声', t0: shot.shriek[0], t1: shot.shriek[1], cam: dollyShot(shot.shriek[0], shot.shriek[1], { pos: G4(-749.2, -47.2, 226.4), tgt: G4(-746.5, -49.4, 222.5), lens: 20 }, { pos: G4(-749.2, -47.2, 226.4), tgt: G4(-746.5, -49.0, 222.5), lens: 20 }) },
    // 弹射：定机位，不跟（用户 12-05：「机位跟不上」——炸那一下他两帧冲出画）；debrisCap 0.22 防贴镜头的碎块闪白
    { name: '弹射', t0: shot.launch[0], t1: shot.launch[1], debrisCap: 0.22, cam: () => ({ pos: G4(-806.3, -48.7, 228.4), tgt: G4(-781.0, -46.4, 226.4), lens: 20 }) },
    // 拱门：定机位，墙南边柱廊顶上 8.5 米外侧着拍门楼；debrisCap 0.22 防大碎块遮屏。
    //   他穿出门楼以后（1.70 起）往左摇 25°，跟着他落墙顶一滑（看片 12-05：原来不摇，他从左边出画，夹在碎块里看不见）。
    //   看点取同一方向上门楼一半远（画面不变）：他 1.62 才从画右射进来，体检按离看点最近的人认主体会把头 5 帧记成主体出画；这一镜跟原来一样不认主体
    {
      name: '拱门',
      t0: shot.arch[0],
      t1: shot.arch[1],
      debrisCap: 0.22,
      cam: dollyShot(1.7, shot.arch[1], { pos: G4(-837.8, -42.6, 219.8), tgt: G4(-838.2, -43.0, 215.55), lens: 20 }, { pos: G4(-837.8, -42.6, 219.8), tgt: G4(-840.2, -43.1, 215.55) }),
    },
    // 反打：场子里李樱站在羊毛上，刀在鞘里，抬头看着墙顶冲过来的人
    { name: '反打', t0: shot.reverse[0], t1: shot.reverse[1], cam: smoothShot(shot.reverse[0], shot.reverse[1], (a) => {
      const dir = norm3([hpAt(a)[0] - liFeet[0], hpAt(a)[1] - liFeet[1], 0]);
      return { pos: add3(liFeet, add3(scale3(dir, 2.6), [0, 0, 0.75])), tgt: add3(liFeet, [0, 0, 1.55]), lens: 22 };
    }, { posSigmaSec: 0.10, dirSigmaSec: 0.10 }) },
    // 飞扑：北墙顶起跳接 6-拆恼鬼，叠加破风锥、3D 速度流线、5 槽残影与起跳定向推冲环；B1 交接坐标与时刻不动
    { name: '飞扑', t0: shot.dive[0], t1: shot.dive[1], debrisCap: 0.22, cam: smoothShot(shot.dive[0], shot.dive[1], (a) => {
      const ca = C(a);
      const c0 = softMin(ca, hpTimes.takeoff, 0.08);
      const v = hpTrack.vel(Math.min(ca, hpTimes.takeoff) - 0.02);
      const sp = Math.max(1, Math.hypot(v[0], v[1]));
      const back: V3 = [-v[0] / sp, -v[1] / sp, 0];
      // 起跳以后机位顺着飞扑线走他路程的七成、再抬高 0.9 米（越过墙沿那个垛不贴着它），看点从他胸口往李樱挪一半
      const after = ca > hpTimes.takeoff;
      const along = after ? add3(scale3(sub3(hpTrack.at(ca), hpTrack.at(hpTimes.takeoff)), 0.7), [0, 0, 0.9 * smootherstep01(win(ca, hpTimes.takeoff, hpTimes.takeoff + 0.3))]) : ([0, 0, 0] as V3);
      const pos = add3(add3(hpTrack.at(c0), along), add3(scale3(back, 3.2), [0, 0.7, 1.45]));
      return { pos, tgt: lerpV(chest(hpAt(a), 0.9), chest(liFeet, 1.0), smootherstep01(win(ca, hpTimes.takeoff, hpTimes.takeoff + 0.35)) * 0.5) as V3, lens: 20 };
    }, { posSigmaSec: 0.14, posZSigmaSec: 0.16, dirSigmaSec: 0.16 }) },
  ],
  stops: holds.map((h) => ({ t: A(h.t), hold: h.hold })),
  hits: [
    ...chaseHits.filter((h) => h.t >= A3END).map(({ hold: _h, ...h }) => ({ ...h, t: A(h.t) })),
    // 弹射那一炮：炸在他脚后跟，爆山级炸坑、成片飞石、坑沿压斜，顺着他崩出去的方向推出三层冲击环。
    //   机位离炸点 5 米、正在他崩出去那条线上：冲击环收到半径 3.4（头一环冲前 3.7 米，不扫过镜头），环亮一半，环带的炽金灯单压到 0.1；
    //   两边深板岩被照成砂岩色的是环的灯（爆炸灯压到 0.01 照样黄，去掉环就不黄）：灯跟着环一半亮时炸后 7 帧还没退（静帧核过；看片乙 该改 11 说过同一种）
    {
      t: A(catapult.t),
      at: catapult.at,
      kind: 'explosion',
      strength: 2.0,
      dir: catapult.dir,
      look: { tier: 'mountain', size: 2.8, crater: 2.4, verticalScale: 0.6, light: { scale: 0.22 }, embers: 0.45, trails: 0.55, rimTilt: true, rocketBoost: { dir: catapult.dir, radius: 3.4, rings: 3, style: 'rocket', intensity: 0.5, light: 0.1 } },
    },
    // 刘心忠炸自己脚下平射上北墙顶（3 层炽金推冲环 + 炸碎柱顶外沿 + 近景压光杜绝洗白爆闪）
    ...liuRocketHits(A3END, A3END, 99),
    // 接：人物动作：飞踢起跳那一蹬
    { t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, kind: 'land', strength: 1.4, dir: [0, 0, -1] },
    // 踢的是女墙不是人：不出暗红碎块
    { t: A(hpTimes.takeoff + KICK_T), at: cellMid(parapet), kind: 'kick', strength: 1.4, dir: diveDir, look: { debris: false } },
  ],
  breaks: [
    ...chaseBreaks.filter((b) => b.t >= A3END).map(toA),
    // 右脚扫碎的那一格女墙（半径小到只碎这一格，底下那层墙沿不带走）
    { t: A(hpTimes.takeoff + KICK_T), kind: 'sphere', center: cellMid(parapet), radius: 0.45, push: diveDir, seed: 50, maxDebris: 3 },
  ],
  // 超高速观感：黄叛被崩出去那 0.4 秒（出膛 190 米/秒）、刘心忠平射上墙顶、黄叛北墙顶飞扑的破风锥、流线、缎带
  speedDashes: [
    {
      t0: A(catapult.t),
      t1: A(hpTimes.deckLand),
      posAt: (a) => chest(hpAt(a), 0.7),
      style: 'knockback',
      minSpeed: 30,
      fullSpeed: 150,
      cone: { radius: 1.5, length: 6.5, lead: 1.0, rings: 3, opacity: 0.9 },
      streaks: { count: 48, radiusRange: [1.0, 4.0] as const, length: 1.6, width: 0.024, alpha: 0.95 },
      ribbon: { lengthSec: 0.1, width: 0.42, opacity: 0.9 },
      intensity: 1.1,
      seed: 480,
    },
    ...liuTimes.hops
      .filter((h) => h.t >= A3END)
      .map((h, i) => ({
        t0: A(h.t),
        t1: A(h.land),
        posAt: (a: number) => chest(liuAtP(a), 1.0),
        style: 'rocket' as const,
        minSpeed: 30,
        fullSpeed: 180,
        cone: { radius: 1.6, length: 6.0, lead: 0.95, rings: 3, opacity: 0.95 },
        streaks: { count: 44, radiusRange: [1.0, 4.0] as const, length: 1.5, width: 0.024, alpha: 0.95 },
        ribbon: { lengthSec: 0.1, width: 0.44, opacity: 0.92 },
        intensity: 1.05,
        seed: 460 + i,
      })),
    {
      t0: A(hpTimes.takeoff),
      t1: endA,
      posAt: (a) => chest(hpAt(a), 1.0),
      style: 'knockback',
      minSpeed: 16,
      fullSpeed: 34,
      // 飞扑镜在黄叛身后 3.2m 斜上方，锥长 3.5m 且流线中心留空，兼顾爆炸速度感与画面通透度
      cone: { radius: 1.35, length: 3.5, lead: 0.85, rings: 3, opacity: 0.84 },
      streaks: { count: 34, radiusRange: [1.1, 3.4] as const, length: 1.0, width: 0.02, alpha: 0.88 },
      ribbon: { lengthSec: 0.14, width: 0.38, opacity: 0.86 },
      intensity: 0.95,
      seed: 482,
    },
  ],
  boostRings: [
    // 北墙顶飞扑起跳一瞬定向气爆推冲环（近距 3.2m 机位下收至 R=3.2 / intensity 0.48，干净利落不糊镜头）
    { t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, dir: diveDir, radius: 3.2, durationSec: 0.34, rings: 3, style: 'knockback', intensity: 0.48, seed: 485 },
  ],
  pulses,
  env,
  wool: [{ t: liLeap.t1 - 0.16, cell: liWool }],
};
