// 6-破墙追击（起 4，7 秒，第三版）：一路撞穿到场子，不停下就打。黄叛撞穿五根石柱、跃上高台、跃过豁口、撞穿墙顶拱门，沿北墙顶冲到 handoffB1 的起跳点，
//   第 6.6 秒朝场子里的李樱飞扑下去（落下、之后归 6-拆恼鬼）；刘心忠在石柱顶上一弧一弧火箭跳跟着，最后落在北墙顶。不说话。纯函数。
// 分镜见 剧本.md「6-破墙追击」；路线、速度在 追逐.ts（本段动作秒 a = 追逐的钟 − A3END）。下面是实际落的秒和改动的原因：
// - 这一路没有成排的房子：广场西墙往西是两座带柱廊的平台（中空，只有柱子和一层顶板）和一排五根 4 格粗、14 格高的石柱（z 221～225），
//   「撞穿屋墙朝镜头冲来、再撞穿下一道墙」用石柱：机位在第一、二根之间，他从第一根里炸出来朝镜头冲，再撞进第二根。刘心忠的「屋顶」是石柱顶。
// - 起跳时刻定死在 6.6 秒（交接.ts），黄叛一路不停：石柱一根撞穿慢下来一截、高台和豁口两跃都腾空 1 秒多，落上北墙顶以后三格空洞一步跨过去，拱门出来沿墙顶 29.3 米/秒冲到起跳点。
//   剧本把撞拱门写在 2.2～3.6，这里落在 5.2（照起跳时刻倒推的路程排不进去），反打李樱挪到撞完拱门以后。
// - 飞扑的抛物线（起跳点 → handoffB1 打到点，0.7 秒，重力 32）擦过北墙南沿 x −865 那几格：他一脚踹穿墙沿下去（强者不绕方块）。
// - 李樱从城西跑过来不入镜：第 2.45 秒从场子西头半空里一跃落到 handoffB1 那块羊毛上（场子里四面都是感测体，他只踩羊毛）。
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, smoothstep01 } from '@engine/core/数学.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { feetOnWool } from '../../../../地点/古城4x/布局/换算.ts';
import { add3, dist3, lerpV, mixJoints, nearAngle, norm3, scale3, sub3, win, yawFromTo } from '../动作/关键帧.ts';
import { full, placePose, poses, sheathed } from '../动作/姿势库.ts';
import { cellMid } from '../地点.ts';
import { handoffB1 } from './交接.ts';
import { pathBlast } from '@库/特效/追踪弹道.ts';
import { A3END, charge, chaseBreaks, chaseEnv, chaseHits, chaseStops, hpDive, hpSteps, hpTimes, HP_BURST, HP_PHASE, hpTrack, liuMortarPaths, liuTimes, liuTrack } from './追逐.ts';
import { liuHeight } from '../../../../角色/追兵姿势.ts';
import type { Beat, BlockPos, BreakDef, EnvDef, HuangPanState, LiuState, LiYingState, PulseDef } from './类型.ts';
import { hold, leap as leapTo, track } from './起-走位.ts';
import { moverPose } from './起-姿势.ts';

const key = '6-破墙追击';
/** 本段动作秒 ↔ 追逐的钟 */
const C = (a: number) => A3END + a;
const A = (c: number) => c - A3END;
const SEG = 7;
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
  // 刀在鞘里，抬头看着墙顶上的两个人；黄叛起跳那一下压腰按刀（侧身闪是 6-拆恼鬼 的事）
  // 接：人物动作：风吹衣角（没有衣摆零件）
  const look = hpChestAt(Math.min(a, A(hpTimes.takeoff) + 0.1));
  const yaw = nearAngle(0, yawFromTo(liFeet, look));
  const up = (Math.atan2(look[2] - (liFeet[2] + 1.6), Math.hypot(look[0] - liFeet[0], look[1] - liFeet[1])) * 180) / Math.PI;
  const ready = smoothstep01(win(a, A(hpTimes.takeoff) - 0.1, A(hpTimes.takeoff) + 0.25));
  const j = mixJoints(full(poses.tense), full(poses.iaiReady), 0.45 * ready);
  return { pose: { ...placePose(j, liFeet, yaw), headPitch: Math.min(40, up) * (1 - 0.4 * ready) + j.headPitch * 0.4 * ready, headYaw: j.headYaw * ready }, blade: sheathed };
};

// ---------- 黄叛 ----------
const bowShoulder = { armL: 160, armLRoll: 20, elbowL: 120 };
export const huangPanAt = (a: number): HuangPanState => {
  const c = C(a);
  const p = moverPose(hpTrack, c, { phase0: HP_PHASE, burst: HP_BURST });
  const act = hpTrack.legAt(c).act;
  if (c >= hpTimes.takeoff) {
    // 飞踢：右腿蹬直往前下方踹，左腿收，弓甩在背后
    // 接：人物动作：飞踢（30 米/秒朝人踹下去）
    const k = smoothstep01(win(c, hpTimes.takeoff, hpTimes.takeoff + 0.15));
    const kick = mixJoints(full(poses.airSpread), full({ ...poses.dash, legR: 80, kneeR: 4, legL: -10, kneeL: 90, armR: 40, armL: 140, pitch: 20, ground: 0 }), k);
    return { pose: { ...placePose(kick, hpTrack.at(c), hpTrack.yaw(c)), ground: 0 }, afterimage: true };
  }
  const carry = act === 'run' || act === 'air' ? bowShoulder : {};
  return { pose: { ...p, ...carry }, afterimage: act === 'run' || act === 'crash' || act === 'air' };
};

// ---------- 刘心忠 ----------
export const liuAt = (a: number): LiuState => {
  const c = C(a);
  if (c >= liuTimes.walkEnd) {
    // 落上北墙顶，杖横在身前，看着场子里；两腿并着站（脚尖离女墙只有 0.15 米，一迈步就插进去），头转过去盯李樱
    const look = smoothstep01(win(c, liuTimes.walkEnd, liuTimes.walkEnd + 0.3));
    const p = placePose(mixJoints(full(poses.tense), full(poses.castForward), 0.5 * look), liuTrack.at(c), liuTrack.yaw(c));
    const toLi = nearAngle(0, yawFromTo(liuTrack.at(c), liFeet) - liuTrack.yaw(c));
    return { pose: { ...p, legR: lerp(p.legR, 4, look), kneeR: lerp(p.kneeR ?? 0, 8, look), legL: lerp(p.legL, -4, look), kneeL: lerp(p.kneeL ?? 0, 8, look), headPitch: -18 * look, headYaw: Math.max(-60, Math.min(60, toLi)) * look } };
  }
  // 火箭跳（招式-刘心忠.ts 的 rocketJump，起-姿势 按每一跳的起点套）
  return { pose: moverPose(liuTrack, c, { armRScale: 0.5, phase0: 0.4, height: liuHeight }) };
};

// ---------- 炮：刘心忠火箭跳，杖尖往脚边一发（追逐.ts 的 liuMortarPaths），起跳那一刻落地炸 ----------
// 接：爆炸环境：火箭跳身后拖着一道烟（炮火的光是爆炸自带的）
const mortarPaths = liuMortarPaths(A3END, A3END, 99);

// ---------- 碎墙、振动 ----------
// 追逐.ts 的碎墙按追逐的钟，挪到本段动作秒
const toA = (b: BreakDef): BreakDef => ('t1' in b ? { ...b, t: A(b.t), t1: A(b.t1) } : { ...b, t: A(b.t) });
// 飞扑踹穿北墙南沿：抛物线上 0.04～0.38 秒那一截（擦着墙沿的是 0.23～0.32 秒，路线照 chargeBreaks 的前挪往前多给一截）
const diveFrom = hpDive.at(hpTimes.takeoff + 0.04), diveTo = hpDive.at(hpTimes.takeoff + 0.38);
// 胶囊底压到脚底下 0.2 格：抛物线在墙沿上方已经比墙顶低 0.1 格，墙沿那层顶板、女墙都得踹碎
const diveBreak = charge({ from: add3(diveFrom, [0, 0, -0.4]), to: add3(diveTo, [0, 0, -0.4]), t0: A(hpTimes.takeoff + 0.04), t1: A(hpTimes.takeoff + 0.38), radius: 0.85, height: 2.6 }, { seed: 49, push: norm3(sub3(diveTo, diveFrom)), smoke: 0.4, maxDebris: 8 });
// 撞石柱、落高台、落墙顶、撞拱门时 8 格内的感测体亮（原版按 floor(距离) 刻传过去；都在第二声的 10 秒警告冷却里，尖啸体不叫）
const sensors: BlockPos[] = [[-763, -50, 223], [-762, -50, 222], [-761, -50, 227], [-763, -50, 228], [-767, -48, 221], [-795, -50, 228], [-803, -51, 215], [-802, -44, 213], [-801, -44, 218], [-821, -44, 213], [-820, -45, 214], [-840, -49, 210], [-841, -48, 213]];
const sources: { t: number; at: V3 }[] = [
  ...chaseHits.filter((h) => h.t >= A3END).map((h) => ({ t: h.t, at: h.at })),
];
const pulses: PulseDef[] = [];
{
  const last = new Map<string, number>();
  for (const s of [...sources].sort((x, y) => x.t - y.t)) {
    for (const cell of sensors) {
      const d = dist3(s.at, cellMid(cell));
      if (d > 8) continue;
      const t = A(s.t) + Math.floor(d) / 20;
      const k = cell.join(',');
      if ((last.get(k) ?? -9) > t - 2) continue; // 亮 30 刻、冷却 10 刻
      last.set(k, t);
      pulses.push({ t, sensor: cell, source: s.at });
    }
  }
}
// 环境交互：追逐.ts 的撞墙、落地、踩地挪到本段动作秒；飞扑起跳那一蹬把墙顶蹬裂
const env: EnvDef[] = [
  ...chaseEnv.filter((e) => e.t >= A3END).map((e) => ({ ...e, t: A(e.t) })),
  { kind: 'steps', t: A(A3END), steps: hpSteps.filter((s) => s.t >= A3END).map((s) => ({ ...s, t: A(s.t) })), strong: true, by: '人', seed: 251 },
  { kind: 'landing', t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, strength: 0.9, seed: 252 },
];
export const times = { pillars: hpTimes.pillars.map(A), platformJump: A(hpTimes.platformJump), platformLand: A(hpTimes.platformLand), gapJump: A(hpTimes.gapJump), gapLand: A(hpTimes.gapLand), arch: A(hpTimes.arch), takeoff: A(hpTimes.takeoff), liLand: liLeap.t1, liuLand: A(liuTimes.walkEnd) };

// ---------- 镜头 ----------
const hpAt = (a: number) => hpTrack.at(C(a));
const liuAtP = (a: number) => liuTrack.at(C(a));
const chest = (p: V3, h = 1.1): V3 => [p[0], p[1], p[2] + h];
const T = times;
/** 撞上第一根石柱以后多久从西面炸出来（开路胶囊碎到西面那一层、他身子露出来） */
const BURST_OUT = 0.21;
const shot = {
  slam: [0, T.pillars[0]! + BURST_OUT],
  burst: [T.pillars[0]! + BURST_OUT, T.pillars[1]! + 0.05],
  rocket: [T.pillars[1]! + 0.05, T.platformJump - 0.05],
  platform: [T.platformJump - 0.05, T.gapJump + 0.08],
  gap: [T.gapJump + 0.08, T.gapLand - 0.06],
  arch: [T.gapLand - 0.06, T.arch + 0.42],
  // 反打留 0.36 秒（看得清李樱抬头等着）；飞扑跟拍只要起跳前那 0.25 秒冲到墙沿
  reverse: [T.arch + 0.42, T.takeoff - 0.25],
  dive: [T.takeoff - 0.25, 99],
} as const;

export const beat: Beat = {
  key,
  liYing: liYingAt,
  huangPan: huangPanAt,
  liuXinzhong: liuAt,
  homingMortars: [{ paths: mortarPaths }],
  shots: [
    // 撞柱：第一根石柱东南边、贴着撞线南边 1 米，他从镜头左边擦过去跃上石柱台，一肩撞进第一根，停 3 帧，顺着撞出来的洞看他扎进柱子里
    //   （机位离撞线再远一点，柱子侧面就把洞里的他挡住）
    { name: '撞柱', t0: shot.slam[0], t1: shot.slam[1], cam: (a) => ({ pos: G4(-751.2, -48.7, 225.6), tgt: lerpV(chest(hpAt(a), 1.0), G4(-755.6, -48.9, 224.5), smoothstep01(win(a, T.pillars[0]! - 0.1, T.pillars[0]! + 0.05))) as V3, lens: 20 }) },
    // 撞穿：第二根石柱东面跟前贴地，第一根石柱西面炸开、他朝镜头冲出来，碎块擦着镜头飞过，再一肩撞进镜头边上的第二根
    { name: '撞穿', t0: shot.burst[0], t1: shot.burst[1], cam: (a) => {
      const k = smoothstep01(win(a, T.pillars[0]! + 0.2, T.pillars[1]!));
      return { pos: G4(-763.8, -48.6, 226.6), tgt: lerpV(G4(-759.6, -48.9, 224.6), chest(hpAt(a), 1.0), k) as V3, lens: 18 };
    } },
    // 火箭跳：石柱南边侧面跟拍，刘心忠在柱顶上一弧一弧地炸自己跳，底下黄叛接着撞穿第四、五根
    { name: '火箭跳', t0: shot.rocket[0], t1: shot.rocket[1], cam: (a) => {
      const l = liuAtP(a);
      const h = hpAt(a);
      return { pos: [l[0] + 1.5, G4(0, 0, 236.5)[1], G4(0, -38.5, 0)[2]], tgt: lerpV(chest(l, 0.8), chest(h, 1.0), 0.2) as V3, lens: 20 };
    } },
    // 高台：高处大远景（高台东南、贴着洞顶），黄叛从第五根石柱里出来一跃上高台，刘心忠从柱顶跳过来
    { name: '高台', t0: shot.platform[0], t1: shot.platform[1], cam: (a) => {
      const k = smoothstep01(win(a, shot.platform[0], shot.platform[1]));
      return { pos: G4(lerp(-794.0, -797.0, k), -37.5, 234.0), tgt: lerpV(chest(hpAt(a), 0.9), G4(-809.0, -44.5, 212.5), 0.4) as V3, lens: 22 };
    } },
    // 豁口：场子东北角贴地仰拍北墙，两人一前一后跃过豁口，落上北墙顶（墙顶铺着羊毛）
    { name: '豁口', t0: shot.gap[0], t1: shot.gap[1], cam: (a) => ({ pos: G4(-827.0, -49.5, 225.5), tgt: lerpV(G4(-817.0, -42.5, 211.5), chest(hpAt(a), 1.0), 0.6) as V3, lens: 18 }) },
    // 拱门：拱门西边墙顶上迎着他，拱脚炸开、他一肩撞出来，停 4 帧；刘心忠从头顶上飞过拱门
    { name: '拱门', t0: shot.arch[0], t1: shot.arch[1], cam: () => ({ pos: G4(-847.0, -43.6, 211.0), tgt: G4(-839.5, -43.9, 211.5), lens: 20 }) },
    // 反打：场子里李樱站在羊毛上，刀在鞘里，抬头看着墙顶冲过来的人
    { name: '反打', t0: shot.reverse[0], t1: shot.reverse[1], cam: (a) => {
      const dir = norm3([hpAt(a)[0] - liFeet[0], hpAt(a)[1] - liFeet[1], 0]);
      return { pos: add3(liFeet, add3(scale3(dir, 2.6), [0, 0, 0.75])), tgt: add3(liFeet, [0, 0, 1.55]), lens: 22 };
    } },
    // 飞扑：墙顶上跟在他身后，他冲到墙沿不停、一跃朝场子里的李樱飞踢下去；起跳以后机位停在墙沿，看着他扑下去
    { name: '飞扑', t0: shot.dive[0], t1: shot.dive[1], cam: (a) => {
      const c = Math.min(C(a), hpTimes.takeoff);
      const h = hpTrack.at(c);
      const v = hpTrack.vel(c - 0.02);
      const sp = Math.max(1, Math.hypot(v[0], v[1]));
      const back: V3 = [-v[0] / sp, -v[1] / sp, 0];
      const pos = add3(h, add3(scale3(back, 3.2), [0, 0.7, 1.45]));
      return { pos, tgt: lerpV(chest(hpAt(a), 0.9), chest(liFeet, 1.0), smoothstep01(win(C(a), hpTimes.takeoff, hpTimes.takeoff + 0.35)) * 0.5) as V3, lens: 20 };
    } },
  ],
  stops: holds.map((h) => ({ t: A(h.t), hold: h.hold })),
  hits: [
    ...chaseHits.filter((h) => h.t >= A3END).map(({ hold: _h, ...h }) => ({ ...h, t: A(h.t) })),
    ...mortarPaths.map((p) => pathBlast(p)!).map((b) => ({ t: b.sec, at: b.at, kind: 'explosion' as const, strength: 0.8, dir: [0, 0, 1] as V3 })),
    // 接：人物动作：飞踢起跳那一蹬
    { t: A(hpTimes.takeoff), at: handoffB1.huangPanTakeoff.at, kind: 'land', strength: 1.0, dir: [0, 0, -1] },
    { t: A(hpTimes.takeoff + 0.28), at: lerpV(diveFrom, diveTo, 0.5) as V3, kind: 'kick', strength: 1.4, dir: norm3(sub3(diveTo, diveFrom)) },
  ],
  breaks: [
    ...chaseBreaks.filter((b) => b.t >= A3END).map(toA),
    ...diveBreak,
    // 墙沿上那一格女墙 (−865, −45, 213) 正在踹出去的那条腿前面（开路胶囊边上按格抖，它恰好留下来），单独踹碎
    { t: A(hpTimes.takeoff + 0.24), kind: 'sphere', center: cellMid([-865, -45, 213]), radius: 0.6, push: norm3(sub3(diveTo, diveFrom)), seed: 50, smoke: 0.3, maxDebris: 3 },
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
