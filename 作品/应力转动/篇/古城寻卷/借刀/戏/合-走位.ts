// 古城借刀第三版「合」组（7-交手、7-传送脱身、7-撤）共用的走位与实测体素坐标（第五轮，用户 12-04 第 4 / 5 / 7 / 9 条）：
// - 西巷单轴交手区（z 215～224，地面 y −51）：李樱从北侧 8 格高墙断梁东端（LI_WALL_START）避炮跃进北巷，监守者 23.4 m/s 撞穿南北拱墙（x −916～−908）；
//   李樱被迫招架 → 闪避砸地 → 次元斩·甲震退监守者 3.8m 至 W_END，退定 LI_WARP 正面低姿戒备起按传送石（32 刻对 34 刻音爆）。
// - 北墙东逃路线（彻底废除旧版西跑趴墙看戏）：刘心忠甩反借刀炮后与黄叛立刻沿北墙向东逃向竖井，越过拱门废墟（x −842..−834）奔至真实 9 米东豁口（x −820..−812）西沿平台
//   （z=212.4，x −826..−821 实测连续无垛满地板），在 7-传送脱身 急刹回望烟海，在 7-撤「走！」立刻飞跃/火箭跳冲过东豁口直奔竖井底。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { runCadence } from '@库/角色/跑步.ts';
import { add3, arcMoveTimed, dist3, lerpV, moveTrack, norm3, scale3, sub3, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { chargeBreaks, type ChargeLook } from '../动作/开路.ts';
import type { BreakDef } from './类型.ts';

// ---------- 跨组交接约定坐标（待合并时主 Agent 同步更新 交接.ts handoffB3.liYing） ----------
/** 7-趁乱取卷 末帧李樱站位：#240 北侧 8 格高墙断梁东端（实测脚下 deepslate_bricks 实心、相对北墙顶 0 遮挡、严遮 #240 箱子 12 格） */
export const LI_WALL_START = G4(-950.5, -42.0, 221.5);

// ---------- 西巷单轴交手区（李樱在西/画左，监守者在东/画右，机位全程在动作线南侧） ----------
/** 监守者撞穿拱墙的那条线（z 221.5：滑退两脚沟压在 z 220.9 / 222.1，避开段尾传送站位） */
export const BREACH_Z = 221.5;
/** 南北拱墙（底下两格基座 + 柱子，顶上走道 x −916～−908）东西面脚底 x */
export const BREACH_EAST_X = -907.5;
export const BREACH_WEST_X = -916.2;
/** 疾冲时身子最前沿比根靠前约 2.05 格，碎得早一两帧不穿模 */
export const WARDEN_HEAD_REACH = 2.05;
const BREACH_LEAD = WARDEN_HEAD_REACH + 0.15 + 0.5;
/** 监守者撞穿拱墙（支持贯墙级锯齿大洞 + 洞口压斜翘块） */
export const breachBreaks = (route: { from: V3; to: V3; t0: number; t1: number }, farFace: V3, look: Omit<ChargeLook, 'leadSec'>, extraSide: readonly number[] = []): BreakDef[] => {
  const speed = dist3(route.from, route.to) / (route.t1 - route.t0);
  const dir = norm3(sub3(route.to, route.from));
  const left: V3 = [-dir[1], dir[0], 0];
  const one = (radius: number, height: number, lift: number, side: number, seed: number, keepTier: boolean) => {
    const reach = Math.max(0.1, dist3(route.from, farFace) - BREACH_LEAD - radius + 0.5);
    const shift = (p: V3): V3 => add3(p, [left[0] * side, left[1] * side, lift]);
    const useLook: ChargeLook = {
      ...look,
      ...(keepTier ? {} : { tier: 'normal' as const }),
      seed,
      leadSec: (BREACH_LEAD - radius - 0.5) / speed,
    };
    return chargeBreaks({ from: shift(route.from), to: shift(add3(route.from, scale3(dir, reach))), t0: route.t0, t1: route.t0 + reach / speed, radius, height }, useLook);
  };
  // 主通道调用共用大破洞预设挖出贯墙级锯齿大洞与洞口压斜翘块，贴地与侧向补条用标准胶囊清净基座残茬不重复堆叠压斜块
  return [one(2.3, 4.5, 0, 0, look.seed, true), one(1.8, 1.0, 0.1, 0, look.seed + 50, false), ...extraSide.map((side, i) => one(1.6, 4.4, 0, side, look.seed + 60 + i, false))];
};

/** 避炮落北巷点（避开 [-942,-51,217] 感测体，实心平地） */
export const LAND1 = G4(-944.2, -51.0, 215.5);
/** 欲掏传送石被打断 → 仓促居合硬架点（比冲到的巨爪退后 0.7m：拳停在头前、架在高举的刀上，不砸进头里，看片丁 12-05） */
export const clashLi = G4(-923.5, -51.0, BREACH_Z);
export const clashWarden = G4(-920.5, -51.0, BREACH_Z);
/** 刀和监守者右拳在 T.clash 真正相交处（火花、震退方向都从这里算） */
export const clashPoint = G4(-922.45, -49.68, BREACH_Z - 0.4);
/** 被迫招架后顺巨力向西滑退 5.2m 停脚点 */
export const slideStop = G4(-928.0, -51.0, BREACH_Z);
/** 监守者跨步爆坑级砸地站位与砸坑心（偏西南避开 LI_WARP / W_END 脚底） */
export const wardenSlamPos = G4(-924.8, -51.0, BREACH_Z);
export const wardenSlamAt = G4(-926.2, -51.0, 222.2);
/** 李樱 105 m/s 爆发西北侧闪落定、发动次元斩·甲点（距球心 5.35m，离 R=3.8m 球壳留足 1.55m 安全距） */
export const liJcPos = G4(-929.8, -51.0, 219.6);
/** 监守者被次元斩·甲震退 3.8m 后停位（实测完好整格 (-921,-52,221)，供下段蓄音爆零悬空） */
export const wardenEndPos = G4(-921.0, -51.0, BREACH_Z);
/** 李樱段尾正面低姿戒备握传送石站位（距 W_END 8.56m 绝对近战盲区，脚下 (-930,-52,220) 远离滑沟与砸坑） */
export const liStand = G4(-929.5, -51.0, 220.5);

// ---------- 北墙东逃路线（x −864 → −835 拱门废墟 → −822 豁口西沿平台 → 跃 x −820..−812 9 米东豁口 → 东高台） ----------
export const DECK_FEET = -45;
export const DECK_Z = G4(0, DECK_FEET, 0)[2];
/** 北墙东段南沿（x −865..−828 无矮垛，z 213 隔格有矮垛）。第六轮从 214.4 往南挪 0.2：原来跑过去身子贴着 z 213 那排矮垛（0.15 格内），撞了没碎清单 12-05 记了十来条 */
export const WALK_Z = 214.6;
/** 东豁口西沿宽敞无垛平台中线（实测 x −826..−821 在 z=212、东高台 x −810..−800 在 z=211 连续全满地板且无任何 y=−45 砖垛） */
export const EAST_GAP_Z = 212.35;
/** 拱门废墟东西起落 x（一跃跨过 x −842 缺口、x −840..−834 砖垛与 x −832 缺口，落上 x −831 实心地板） */
export const EAST_ARCH_W = -843.2;
export const EAST_ARCH_E = -830.8;
/** 9 米东豁口（真实塌空 x −820..−812）西沿起跳点与东高台实测满地板落点（刘心忠 112 m/s 爆坑火箭跳跨 16.5m 直落 x=-804.85, z=211.55！） */
export const EAST_GAP_W = -821.35;
export const EAST_GAP_E_HP = -809.6;
export const EAST_GAP_E_LIU = -804.85;
/** 7-传送脱身 镜 5 追兵背对狂逃被身后音爆震停急刹的实测满地板停位（离 9 米豁口仅 1～2 格，二人沿 z 错开 1.05m 并排绝不互挡，四面避开 (-823,-45,213) 幽匿块，7-撤 喊「走！」立刻拧身起跳！） */
export const hpBrakePos = G4(-822.15, DECK_FEET, 212.5);
export const liuBrakePos = G4(-821.8, DECK_FEET, 211.45);

// ---------- 跑酷轨：一段一段跑、跳、刹（leap 支持 burstK 爆发衰减抛射，实现 100–120 m/s 初速且滞空清晰可读） ----------
export type Leg = { kind: 'run'; to: V3; v: number; accel?: number } | { kind: 'leap'; to: V3; v: number; apex: number; burstK?: number } | { kind: 'brake'; to: V3 };
export type ParkourTrack = {
  at: (t: number) => V3;
  /** 在空中：这一跳的进度 0～1；在地上 −1 */
  air: (t: number) => number;
  speed: (t: number) => number;
  yaw: (t: number) => number;
  /** 跑过的路（米），算步态相位 */
  dist: (t: number) => number;
  t0: number;
  t1: number;
  leaps: readonly { t0: number; t1: number }[];
};
export const parkour = (from: V3, t0: number, legs: readonly Leg[], v0 = 0): ParkourTrack => {
  const segs: (MoveSeg & { d0: number; len: number; leap?: boolean; v: (t: number) => number })[] = [];
  let p = from;
  let t = t0;
  let v = v0;
  let d = 0;
  for (const leg of legs) {
    const len = Math.hypot(leg.to[0] - p[0], leg.to[1] - p[1]);
    const p0 = p;
    const s0 = t;
    const d0 = d;
    if (leg.kind === 'leap') {
      const T = len / leg.v;
      const k = leg.burstK ?? 0;
      if (k > 1e-3) {
        const denom = 1 - Math.exp(-k);
        const top = Math.max(p0[2], leg.to[2]) + leg.apex;
        const upH = top - p0[2];
        const dnH = top - leg.to[2];
        const frac = (x: number) => {
          const u = Math.max(0, Math.min(1, (x - s0) / T));
          return (1 - Math.exp(-k * u)) / denom;
        };
        const at = (x: number): V3 => {
          const s = frac(x);
          const u = Math.max(0, Math.min(1, (x - s0) / T));
          const z = u < 0.35 ? p0[2] + upH * (1 - (1 - u / 0.35) ** 2) : leg.to[2] + dnH * (1 - ((u - 0.35) / 0.65) ** 2);
          return [p0[0] + (leg.to[0] - p0[0]) * s, p0[1] + (leg.to[1] - p0[1]) * s, z];
        };
        const spd = (x: number) => {
          const u = Math.max(0, Math.min(1, (x - s0) / T));
          return (len / T) * ((k * Math.exp(-k * u)) / denom);
        };
        segs.push({ t0: s0, t1: s0 + T, d0, len, leap: true, at, v: spd });
        v = spd(s0 + T);
      } else {
        const arc = arcMoveTimed(p0, leg.to, s0, s0 + T, leg.apex);
        segs.push({ ...arc, d0, len, leap: true, v: () => leg.v });
        v = leg.v;
      }
      t += T;
    } else if (leg.kind === 'run') {
      const vEnd = leg.v;
      const vStart = v;
      const ramp = Math.min(leg.accel ?? 0.22, (2 * len) / Math.max(1e-6, vStart + vEnd));
      const dRamp = ((vStart + vEnd) / 2) * ramp;
      const T = ramp + Math.max(0, len - dRamp) / vEnd;
      const distAt = (u: number) => (u < ramp ? vStart * u + ((vEnd - vStart) * u * u) / (2 * ramp) : dRamp + vEnd * (u - ramp));
      segs.push({ t0: s0, t1: s0 + T, d0, len, at: (x) => lerpV(p0, leg.to, Math.min(1, distAt(Math.max(0, Math.min(T, x - s0))) / len)) as V3, v: (x) => (x - s0 < ramp ? vStart + ((vEnd - vStart) * (x - s0)) / ramp : vEnd) });
      v = vEnd;
      t += T;
    } else {
      const vStart = Math.max(v, 1e-3);
      const T = (2 * len) / vStart;
      const distAt = (u: number) => vStart * u - (vStart * u * u) / (2 * T);
      segs.push({ t0: s0, t1: s0 + T, d0, len, at: (x) => lerpV(p0, leg.to, Math.min(1, distAt(Math.max(0, Math.min(T, x - s0))) / len)) as V3, v: (x) => vStart * (1 - Math.min(1, Math.max(0, x - s0) / T)) });
      v = 0;
      t += T;
    }
    d += len;
    p = leg.to;
  }
  const track = moveTrack(segs);
  const segAt = (x: number) => segs.find((s) => x >= s.t0 && x < s.t1);
  const end = segs[segs.length - 1];
  return {
    at: track.at,
    air: (x) => {
      const s = segAt(x);
      return s?.leap ? (x - s.t0) / (s.t1 - s.t0) : -1;
    },
    speed: (x) => segAt(x)?.v(x) ?? 0,
    yaw: (x) => {
      const s = segAt(x) ?? (x < t0 ? segs[0] : end);
      return yawFromTo(s.at(s.t0), s.at(s.t1));
    },
    dist: (x) => {
      if (x <= t0) return 0;
      const s = segAt(x);
      if (!s) return d;
      return s.d0 + Math.hypot(...([0, 1].map((i) => s.at(x)[i] - s.at(s.t0)[i]) as [number, number]));
    },
    t0,
    t1: end.t1,
    leaps: segs.filter((s) => s.leap).map((s) => ({ t0: s.t0, t1: s.t1 })),
  };
};

/** 7-交手 追兵沿北墙向东撤离的跑跳轨（头 ~1.7 秒轻步避声，听见西边破墙后提速越过拱门废墟，段尾抵达 x≈-835..-831） */
export const buildEastEscape12 = (from: V3, t0: number, zOff = 0): ParkourTrack =>
  parkour(from, t0, [
    // 头 1.7 秒低速轻步避声（距脚下监守者尚近，不敢跑太响）
    { kind: 'run', to: G4(-855.5, DECK_FEET, WALK_Z + zOff), v: 4.5, accel: 0.25 },
    // 听见西边拱墙被撞穿后加速奔至拱门废墟西沿
    { kind: 'run', to: G4(EAST_ARCH_W, DECK_FEET, WALK_Z + zOff), v: 9.5, accel: 0.35 },
    // 一跃跨过拱门废墟砖垛与两侧缺口，段尾正越过 x≈-835 落向东侧实心地板
    { kind: 'leap', to: G4(EAST_ARCH_E, DECK_FEET, WALK_Z + zOff), v: 11.5, apex: 2.35 },
    { kind: 'run', to: G4(-829.2, DECK_FEET, WALK_Z + zOff), v: 11.5 },
  ]);

/** 7-传送脱身 镜 5 追兵沿北墙狂奔冲上豁口西沿平台并急刹滑停的跑跳轨（a = 2.70 起全速冲刺，3.15s 遭身后音爆气浪冲击急刹停在 brakeTo） */
export const buildEastBrake13 = (from: V3, t0: number, brakeTo: V3, vRun: number): ParkourTrack => {
  const zMid = brakeTo[1] === hpBrakePos[1] ? 212.35 : 212.15;
  return parkour(from, t0, [
    // 先沿 z=214.4 冲到 -828.2，短跃过 -827 缺口切上 z=212 宽阔无垛满地板
    { kind: 'run', to: G4(-828.3, DECK_FEET, WALK_Z), v: vRun * 0.85, accel: 0.12 },
    { kind: 'leap', to: G4(-825.8, DECK_FEET, zMid), v: vRun, apex: 1.05 },
    // 刚落上豁口西沿平台疾冲两步，背后音爆气浪扑至、双脚犁地急刹停在豁口前
    { kind: 'brake', to: brakeTo },
  ]);
};

/** 跑跳轨每一跳起跳那一刻（给 Beat.takeoffs）；leaps 默认全部 */
export const leapTakeoffs = (track: ParkourTrack, strength: number, leaps = track.leaps) => leaps.map((l) => ({ t: l.t0, at: track.at(l.t0), strength }));
/** 跑过 dist 米时的步态周期数（步长按 v 取）：跑跳轨的相位，速度变了也连续 */
export const strideCycles = (track: ParkourTrack, t: number, vRef: number) => track.dist(t) / (vRef / runCadence(vRef));

/** 追兵直腿清零工具 */
export const straightLegs = <P extends { kneeR?: number; kneeL?: number }>(p: P): P => ({ ...p, kneeR: 0, kneeL: 0 });
