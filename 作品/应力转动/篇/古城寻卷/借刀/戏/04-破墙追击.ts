// 6-破墙追击（起 4，7 秒，第三版）：一路撞穿到场子，不停下就打。黄叛撞穿五根石柱、跃上高台、跃过豁口、撞穿墙顶拱门，沿北墙顶冲到 handoffB1 的起跳点，
//   第 6.6 秒朝场子里的李樱飞扑下去（落下、之后归 6-拆恼鬼）；刘心忠在石柱顶上一弧一弧火箭跳跟着，最后落在北墙顶。不说话。纯函数。
// 分镜见 剧本.md「6-破墙追击」；路线、速度在 追逐.ts（本段动作秒 a = 追逐的钟 − A3END）。下面是实际落的秒和改动的原因：
// - 这一路没有成排的房子：广场西墙往西是两座带柱廊的平台（中空，只有柱子和一层顶板）和一排五根 4 格粗、14 格高的石柱（z 221～225），
//   「撞穿屋墙朝镜头冲来、再撞穿下一道墙」用石柱：机位在第一、二根之间，他从第一根里炸出来朝镜头冲，再撞进第二根。刘心忠的「屋顶」是石柱顶。
// - 起跳时刻定死在 6.6 秒（交接.ts），黄叛一路不停：石柱一根撞穿慢下来一截、高台和豁口两跃都腾空 1 秒多，落上北墙顶以后三格空洞一步跨过去，拱门出来沿墙顶 29.3 米/秒冲到起跳点。
//   剧本把撞拱门写在 2.2～3.6，这里落在 5.2（照起跳时刻倒推的路程排不进去），反打李樱挪到撞完拱门以后。
// - 飞扑（起跳点 → handoffB1 打到点，0.7 秒，和 6-拆恼鬼 同一个弧，最高点比起跳点高 0.6 米）越过北墙南沿：一蹬收腿过垛，
//   右脚扫碎墙沿上那一格女墙；墙沿别的格不碎，后面几段有人站在上面（见「碎墙」）。
// - 李樱从城西跑过来不入镜：第 2.45 秒从场子西头半空里一跃落到 handoffB1 那块羊毛上（场子里四面都是感测体，他只踩羊毛）。
import type { V3 } from '@engine/core/坐标.ts';
import { smoothPoint, softMax, softMin, type Cam } from '@engine/core/机位.ts';
import { lerp, smootherstep01, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { add3, bump, lerpV, mixJoints, nearAngle, norm3, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { dollyShot, glideShot, smoothShot } from '../动作/镜头.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { cellMid } from '../地点.ts';
import { segmentSpans } from '../时钟.ts';
import { handoffB1 } from './交接.ts';
import { A3END, chaseBreaks, chaseEnv, chaseHits, chasePulses, chaseStops, hpDive, hpSteps, hpTimes, HP_BURST, HP_PHASE, hpTrack, liuMortarPaths, liuRocketHits, liuTimes, liuTrack } from './追逐.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import type { Beat, BlockPos, BreakDef, EnvDef, HuangPanState, LiuState, LiYingState, PulseDef } from './类型.ts';
import { hold, leap as leapTo, track } from './起-走位.ts';
import { mixPose, moverPose } from './起-姿势.ts';
import { hpPoses, liPoses, liuPoses } from './承-姿势.ts';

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
const LI_APPEAR = 2.45;
const liLeap = leapTo(G4(-899.5, -44.0, 219.2), liFeet, LI_APPEAR, { T: 0.85 });
export const liTrack = track([liLeap, hold(liFeet, liLeap.t1, liLeap.t1 + 0.22, 'land')]);
const hpChestAt = (a: number): V3 => add3(hpTrack.at(C(a)), [0, 0, 1.3]);
export const liYingAt = (a: number): LiYingState => {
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
export const huangPanAt = (a: number): HuangPanState => {
  const c = C(a);
  const p = moverPose(hpTrack, c, { phase0: HP_PHASE, burst: HP_BURST });
  const act = hpTrack.legAt(c).act;
  if (c >= hpTimes.takeoff) {
    // 飞踢：一蹬两腿就收上来（垛 (−861, −45, 213) 就在飞扑线上，腿收慢了扫进去），成 6-拆恼鬼 接着用的飞踢（承-姿势 的 flyingKick），
    //   朝向也和它一样顺着飞扑线，切过去不跳；擦过女墙那一下右腿往外一扫
    // 接：人物动作：飞踢（30 米/秒朝人踹下去）
    const k = smoothstep01(win(c, hpTimes.takeoff, hpTimes.takeoff + 0.05));
    //   过垛那 0.15 秒左腿再抱紧、往里收（垛在飞扑线左边，飞踢那条折着的左小腿正好低过垛顶 0.1 格）
    const sweep = bump(c, hpTimes.takeoff + KICK_T - 0.1, hpTimes.takeoff + KICK_T + 0.1);
    const tuck = 1 - smoothstep01(win(c, hpTimes.takeoff + 0.14, hpTimes.takeoff + 0.3));
    const fk = hpPoses.flyingKick;
    //   右腿照 6-拆恼鬼 的关键帧（它的 −1 秒 flyingKick → 0.3 秒踹到时 legR 70，ease in）往下压，切过去那一帧对得上
    const u05 = Math.min(1, Math.max(0, (a - endA + 1) / (handoffB1.huangPanImpact.story - handoffB1.story + 1)));
    const kick = placePose({ ...full(fk), legR: lerp(fk.legR, 70, u05 * u05), legL: lerp(fk.legL, 110, tuck), kneeL: lerp(fk.kneeL, 160, tuck), legLRoll: 25 * tuck, legRRoll: -50 * sweep }, hpTrack.at(c), diveYaw);
    // 北墙顶飞扑（6.6s 起跳接 6-拆恼鬼）开 5 槽高速破风残影
    return { pose: { ...mixPose(p, kick, k), ground: 0 }, afterimage: 'highSpeed' };
  }
  const carry = act === 'run' || act === 'air' ? bowShoulder : {};
  return { pose: { ...p, ...carry }, afterimage: GHOST_SHOTS.some(([a0, a1]) => a >= a0 && a < a1) && (act === 'run' || act === 'crash' || act === 'air') ? 'highSpeed' : false };
};

// ---------- 刘心忠 ----------
export const liuAt = (a: number): LiuState => {
  const c = C(a);
  if (c >= liuTimes.walkEnd) {
    // 落上北墙顶，杖横在身前，看着场子里；两腿并着站（脚尖离女墙只有 0.15 米，一迈步就插进去），头转过去盯李樱
    const look = smoothstep01(win(c, liuTimes.walkEnd, liuTimes.walkEnd + 0.3));
    const p = placePose(mixJoints(full(poses.tense), full(poses.castForward), 0.5 * look), liuTrack.at(c), liuTrack.yaw(c));
    const toLi = nearAngle(0, yawFromTo(liuTrack.at(c), liFeet) - liuTrack.yaw(c));
    const p04 = { ...p, legR: lerp(p.legR, 4, look), kneeR: lerp(p.kneeR ?? 0, 8, look), legL: lerp(p.legL, -4, look), kneeL: lerp(p.kneeL ?? 0, 8, look), headPitch: -18 * look, headYaw: Math.max(-60, Math.min(60, toLi)) * look };
    // 段末最后两帧收成 6-拆恼鬼 第一帧的样子（liuPoses.watch，朝着飞扑里的黄叛）：原来段末朝 160°、那边 105°，切过去身子一扭 55°。
    //   这时候他已经出了飞扑那一镜的画（体检「画里 0」），转身看不见；那个架势身子离南边女墙 (−855, −45, 213) 不到 0.15 格，
    //   只给两帧（一闪而过），早转的话体检报 20 多帧穿模
    const toHp = smoothstep01(win(a, endA - 3 / 60, endA - 2 / 60));
    if (toHp <= 0) return { pose: p04 };
    const p05 = placePose(full(liuPoses.watch), liuTrack.at(c), nearAngle(liuTrack.yaw(c), yawFromTo(liuTrack.at(c), hpTrack.at(c))));
    return { pose: mixPose(p04, p05, toHp) };
  }
  // 超高速火箭跳：腾空阶段全开 5 槽高速残影
  const air = liuTrack.legAt(c).act === 'air';
  return { pose: moverPose(liuTrack, c, { armRScale: 0.5, phase0: 0.4, height: liuHeight }), afterimage: air ? 'highSpeed' : false };
};

// ---------- 炮：刘心忠火箭跳，杖尖往脚边一发（追逐.ts 的 liuMortarPaths），起跳那一刻落地炸 ----------
// 接：爆炸环境：火箭跳身后拖着一道烟（炮火的光是爆炸自带的）
const mortarPaths = liuMortarPaths(A3END, A3END, 99);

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
// 感测体：追逐.ts 按原版算的一路（撞石柱、落高台、落墙顶、撞拱门碎的格，刘心忠的炮炸、落地），挪到本段动作秒；都在第二声的 10 秒警告冷却里，尖啸体不叫
const pulses: PulseDef[] = chasePulses.filter((p) => p.t >= A3END).map((p) => ({ ...p, t: A(p.t) }));
// 环境交互：追逐.ts 的撞墙、落地、踩地挪到本段动作秒；飞扑起跳那一蹬把墙顶蹬裂
const env: EnvDef[] = [
  ...chaseEnv.filter((e) => e.t >= A3END).map((e) => ({ ...e, t: A(e.t) })),
  { kind: 'steps', t: A(A3END), steps: hpSteps.filter((s) => s.t >= A3END).map((s) => ({ ...s, t: A(s.t) })), strong: true, by: '人', seed: 251 },
  { kind: 'landing', t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, strength: 1.5, cracks: false, seed: 252 },
];
export const times = { pillars: hpTimes.pillars.map(A), platformJump: A(hpTimes.platformJump), platformLand: A(hpTimes.platformLand), gapJump: A(hpTimes.gapJump), gapLand: A(hpTimes.gapLand), arch: A(hpTimes.arch), takeoff: A(hpTimes.takeoff), liLand: liLeap.t1, liuLand: A(liuTimes.walkEnd) };

// ---------- 镜头 ----------
const hpAt = (a: number) => hpTrack.at(C(a));
const scrapeCell: BlockPos = [-852, -45, 210];
/** 他身子中心走到那一格东西中线的时刻（墙顶往西冲，x 越来越小） */
const scrapeAt = (() => {
  const x = cellMid(scrapeCell)[0];
  let lo = A(hpTimes.archOut), hi = A(hpTimes.takeoff);
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (hpAt(m)[0] > x) lo = m;
    else hi = m;
  }
  return hi;
})();
const liuAtP = (a: number) => liuTrack.at(C(a));
const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
const T = times;
/** 撞上第一根石柱以后多久从西面炸出来（开路胶囊碎到西面那一层、他身子露出来） */
const BURST_OUT = 0.21;
// 看片乙 12-03 #4：高台、豁口、拱门三镜远、暗、人太小（高台 1.5 秒贴洞顶大远景，人只有画高 7%），改成离他 4 米左右的跟拍、拱门切在撞上前 0.1 秒；
//   #21 火箭跳 1.8 秒、刘心忠只占 12%：压到 1 秒、贴着他拍；看片甲 #5 第二声叫的那一镜太短：撞穿第一根石柱以后切回尖啸体 0.38 秒（叫后 0.9～1.3 秒，环最大）
const shot = {
  slam: [0, T.pillars[0]! + BURST_OUT],
  burst: [T.pillars[0]! + BURST_OUT, T.pillars[1]! + 0.05],
  shriek: [T.pillars[1]! + 0.05, 0.96],
  // 高台那一镜从第五根石柱西面炸开、露出他来那一刻起（再早他还在柱子里，机位对着一面墙）
  rocket: [0.96, 2.085],
  platform: [2.085, T.platformLand + 0.1],
  // 撞拱门那一下（撞上、停 4 帧、扎进去）留在豁口的侧面跟拍里，拱门那一镜切在他快从西面撞出来那一刻（撞上后 0.12 秒）：
  //   原来切在撞上前 2 帧，迎着拍前 0.3 秒只看得见黑亭子里一个黑影、一团冲击球（他一身幽匿色，背后是黑的墙顶，复看乙 M8）
  //   （用户 12-05 定撞拱门提速到 0.34 秒以后，切点照同一处路程挪：撞上后 0.09 秒切进、出拱门 0.02 秒后切走）
  gap: [T.platformLand + 0.1, T.arch + 0.09],
  arch: [T.arch + 0.09, T.arch + 0.36],
  // 反打留 0.36 秒（看得清李樱抬头等着）；飞扑跟拍只要起跳前那 0.25 秒冲到墙沿
  reverse: [T.arch + 0.36, T.takeoff - 0.25],
  dive: [T.takeoff - 0.25, 99],
} as const;
/** 黄叛的残影只在侧着跟拍的两镜给（看片甲 #4、乙 #16：正前、正后拍时残影夹在镜头和他中间，撞柱开头那几帧还贴着镜头） */
const GHOST_SHOTS = [shot.platform, shot.gap] as const;
/**
 * 跟拍：机位在他这一刻的脚底加一个世界里的偏移（off，游戏坐标的 x 东、y 上、z 南），看着他胸口；偏移、看点都按前后 0.12 秒平均，
 * 跑步一步一步的起伏、落地那一顿不传到机位上
 */
const follow = (a: number, off: readonly [number, number, number], lens: number, lead: readonly [number, number, number] = [0, 0, 0], sigmaSec = 0.16, zSigmaSec = 0.15): Cam => {
  const p = smoothPoint((x) => hpAt(x), a, { sigmaSec, zSigmaSec });
  return { pos: add3(p, [off[0], off[2] * -1, off[1]]), tgt: add3(add3(p, [0, 0, 1.0]), [lead[0], lead[2] * -1, lead[1]]), lens };
};

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  homingMortars: [{ paths: mortarPaths }],
  shots: [
    // 撞柱：全镜匀速大圆云台摇拍贯墙级撞穿第一根石柱（延满 shot.slam[1] 消除 f=11 急刹折点）；debrisCap 0.22 防贴镜头巨石闪白
    {
      name: '撞柱',
      t0: shot.slam[0],
      t1: shot.slam[1],
      debrisCap: 0.22,
      cam: glideShot(
        shot.slam[0],
        shot.slam[1],
        { pos: G4(-751.2, -48.7, 225.6), tgt: lerpV(chest(hpAt(shot.slam[0]), 1.0), G4(-755.6, -48.9, 224.5), 0.36) as V3, lens: 20 },
        { pos: G4(-751.2, -48.7, 225.6), tgt: G4(-755.6, -48.9, 224.5), lens: 20 },
        0,
      ),
    },
    // 撞穿：匀速大圆云台摇镜拍第一根石柱西面贯穿大洞喷涌砖石、迎面撞进第二根（保持 0.78 跟摇 0 出画）；debrisCap 0.22 防飞砖占屏
    {
      name: '撞穿',
      t0: shot.burst[0],
      t1: shot.burst[1],
      debrisCap: 0.22,
      cam: glideShot(
        shot.burst[0],
        shot.burst[1],
        { pos: G4(-763.8, -48.6, 226.6), tgt: G4(-759.6, -48.9, 224.6), lens: 18 },
        { pos: G4(-763.8, -48.6, 226.6), tgt: lerpV(G4(-759.6, -48.9, 224.6), chest(hpAt(shot.burst[1]), 1.0), 0.78) as V3, lens: 18 },
        0,
      ),
    },
    // 第二声（续）：尖啸体硬保护完好无损，3.6x 声波环一圈圈往上冒
    { name: '第二声', t0: shot.shriek[0], t1: shot.shriek[1], cam: dollyShot(shot.shriek[0], shot.shriek[1], { pos: G4(-749.2, -47.2, 226.4), tgt: G4(-746.5, -49.4, 222.5), lens: 20 }, { pos: G4(-749.2, -47.2, 226.4), tgt: G4(-746.5, -49.0, 222.5), lens: 20 }) },
    // 火箭跳：贴石柱顶南侧 8 米（z=231.5）匀速带势滑轨横移 + 宽窗云台跟拍三连 104.7～118.9 m/s 爆坑火箭跳，消除瞬时爆射脉冲与偏航反号
    { name: '火箭跳', t0: shot.rocket[0], t1: shot.rocket[1], debrisCap: 0.22, cam: smoothShot(shot.rocket[0], shot.rocket[1], (a) => {
      const u = win(a, shot.rocket[0], shot.rocket[1]);
      const kx = lerp(u, smootherstep01(u), 0.22);
      const x0 = liuAtP(shot.rocket[0])[0] + 1.4;
      const x1 = liuAtP(shot.rocket[1])[0] + 1.4;
      const l = smoothPoint(liuAtP, a, { sigmaSec: 0.28, zSigmaSec: 0.34, minSec: shot.rocket[0], maxSec: shot.rocket[1] });
      return { pos: [lerp(x0, x1, kx), G4(0, 0, 231.5)[1], G4(0, -34.6, 0)[2]], tgt: chest(l, 0.9), lens: 20 };
    }, { posSigmaSec: 0.14, posZSigmaSec: 0, dirSigmaSec: 0.22 }) },
    // 高台：第五根石柱西面贯墙级炸开冲出，一跃上高台（压低 zSigmaSec 并抬高垂直 lead，消除跃起弧顶切头）。
    //   一跃压到 0.5 秒以后（用户 12-05 定）平滑窗收到 0.09 / 0.08 秒：原来 0.16 秒的窗把起跳后的路程平均进来，机位跑到他前头，开头那 0.2 秒他在镜头后面；
    //   看点再贴紧一档（0.04 秒）：起跳那一蹬 0.1 秒蹿高 4 米，机位跟不上，看点跟上，他不出画顶；看点往前（西北）只领 0.6 米（原来 1.5 米，提速后起跳那几帧他贴在画右边上）
    { name: '高台', t0: shot.platform[0], t1: shot.platform[1], debrisCap: 0.22, cam: (a) => {
      const at = softMax(a, T.platformJump - 0.04, 0.09);
      const c = follow(at, [-3.5, 1.55, 2.2], 20, [-1.0, 0.45, -1.5], 0.09, 0.08);
      const q = smoothPoint((x) => hpAt(x), Math.max(a, T.platformJump - 0.04), { sigmaSec: 0.04, zSigmaSec: 0.04 });
      return { ...c, tgt: add3(q, [-0.6, 0.6, 1.45]) };
    } },
    // 豁口：侧面跟拍高速跃豁口、压肩撞穿北墙顶拱门（zSigmaSec 0.15 + 抬高垂直 lead 消除跃豁口弧顶切头）
    { name: '豁口', t0: shot.gap[0], t1: shot.gap[1], debrisCap: 0.22, cam: (a) => follow(a, [1.2, 1.65, 4.2], 20, [-1.2, 0.55, 0], 0.22, 0.15) },
    // 拱门：整座深色橡木拱门贯墙级贯穿炸飞朝镜头喷涌；debrisCap 0.22 防大碎块遮屏
    { name: '拱门', t0: shot.arch[0], t1: shot.arch[1], debrisCap: 0.22, cam: smoothShot(shot.arch[0], shot.arch[1], (a) => {
      const k = smootherstep01(win(a, T.arch + 0.11, shot.arch[1]));
      return { pos: G4(-844.0, -42.8, 209.9), tgt: lerpV(G4(-838.2, -43.6, 211.6), chest(hpAt(a), 1.0), k) as V3, lens: 20 };
    }, { posSigmaSec: 0, dirSigmaSec: 0.14 }) },
    // 反打：场子里李樱站在羊毛上，刀在鞘里，抬头看着墙顶冲过来的人
    { name: '反打', t0: shot.reverse[0], t1: shot.reverse[1], cam: smoothShot(shot.reverse[0], shot.reverse[1], (a) => {
      const dir = norm3([hpAt(a)[0] - liFeet[0], hpAt(a)[1] - liFeet[1], 0]);
      return { pos: add3(liFeet, add3(scale3(dir, 2.6), [0, 0, 0.75])), tgt: add3(liFeet, [0, 0, 1.55]), lens: 22 };
    }, { posSigmaSec: 0.10, dirSigmaSec: 0.10 }) },
    // 飞扑：北墙顶 6.6s 起跳接 6-拆恼鬼，叠加破风锥、3D 速度流线、5 槽残影与起跳定向推冲环；B1 交接坐标与时刻不动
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
    // 刘心忠柱顶与北墙超高速连环火箭跳爆坑级迫击炮（3 层炽金推冲环 + 炸塌柱顶外沿 + 近景压光杜绝洗白爆闪）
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
    // 撞了没碎（12-05 自查）：出拱门沿墙顶冲（30 米/秒），右肩蹭过墙沿那一格磨制深板岩 (−852, −45, 210)，蹭飞
    { t: scrapeAt, kind: 'sphere', center: cellMid(scrapeCell), radius: 0.5, push: norm3([-1, 0, 0.15]), seed: 53, maxDebris: 6, chips: 50 },
  ],
  // 超高速观感：刘心忠 104.7～118.9 m/s 柱顶与北墙炽金火箭跳破风锥/3D流线 + 黄叛高台/豁口/北墙顶飞扑破风锥与起跳推冲环
  speedDashes: [
    ...liuTimes.hops
      .filter((h) => h.land > A3END)
      .map((h, i) => ({
        t0: Math.max(0, A(h.t)),
        t1: A(h.land),
        posAt: (a: number) => chest(liuAtP(a), 1.0),
        style: 'rocket' as const,
        minSpeed: 16,
        fullSpeed: 98,
        cone: { radius: 1.75, length: 5.8, lead: 0.95, rings: 3, opacity: 1.02 },
        streaks: { count: 44, radiusRange: [1.0, 4.2] as const, length: 1.25, width: 0.024, alpha: 1.02 },
        ribbon: { lengthSec: 0.16, width: 0.46, opacity: 0.98 },
        intensity: 1.08,
        seed: 460 + i,
      })),
    {
      t0: shot.platform[0],
      t1: shot.gap[1],
      posAt: (a) => chest(hpAt(a), 1.0),
      style: 'knockback',
      minSpeed: 18,
      fullSpeed: 36,
      cone: { radius: 1.28, length: 4.0, lead: 0.8, rings: 3, opacity: 0.76 },
      streaks: { count: 30, radiusRange: [1.0, 3.4] as const, length: 1.05, width: 0.02, alpha: 0.8 },
      ribbon: { lengthSec: 0.13, width: 0.36, opacity: 0.76 },
      intensity: 0.88,
      seed: 481,
    },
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
    // 北墙顶飞扑 6.6s 起跳一瞬定向气爆推冲环（近距 3.2m 机位下收至 R=3.2 / intensity 0.48，干净利落不糊镜头）
    { t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, dir: diveDir, radius: 3.2, durationSec: 0.34, rings: 3, style: 'knockback', intensity: 0.48, seed: 485 },
  ],
  pulses,
  env,
  wool: [{ t: liLeap.t1 - 0.16, cell: liWool }],
};

// ---------- 兼容旧 6-拆恼鬼（承组换掉以后删）：旧版本段末李樱从羊毛上跳起来迎、恼鬼从刘心忠杖上飞出 ----------
export const leap = liLeap;
export const meetPoint = handoffB1.huangPanImpact.at;
export const meetA = endA + 0.12;
export const vexPathAt = (_i: number, _a: number): V3 => handoffB1.liuXinzhong;
