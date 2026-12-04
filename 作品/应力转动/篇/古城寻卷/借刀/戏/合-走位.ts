// 古城借刀第三版「合」组（7-交手、7-传送脱身、7-撤）共用的走位：交手那一块地方、墙顶那条路、两个追兵蹲着看的地方，和跑酷一样的跑跳轨（跑、跳、刹）。纯函数。
// 地形（片场存档的动作区方块逐格量的）：北墙是一条九格宽的高架走道（z 206～214，顶面脚底 −45，下面是拱），x −883～−866 那一截塌了、只剩北边几块（18 米的缺口）；
//   北墙和西边那道南北向拱墙（x −916～−908，同样是高架走道、底下两格高的基座 + 柱子）在 x −916～−908 交汇，交汇处 z 213～214 一排有一格高的砖垛、z 208～212 是个小亭子。
//   拱墙西边是一条东西向的空巷子（z 215～224，地面脚底 −51），#240 那间没顶的小屋在巷子南边，隔着一道 8 格高的墙（z 221）。
// 所以：监守者从场子里往西冲，一头撞穿拱墙出来；李樱从小屋里跃过那道高墙落进巷子，迎上去；两个追兵沿北墙走道往西赶到交汇处西边，蹲在走道南沿往下看。
import type { V3 } from '@engine/core/坐标.ts';
import { G4 } from '../../../../地点/古城4x/古城4x坐标.ts';
import { runCadence } from '@库/角色/跑步.ts';
import { add3, arcMoveTimed, dist3, lerpV, moveTrack, norm3, scale3, sub3, yawFromTo, type MoveSeg } from '../动作/关键帧.ts';
import { chargeBreaks, type ChargeLook } from '../动作/开路.ts';
import type { BreakDef } from './类型.ts';

// ---------- 交手那一块（巷子东头、拱墙西面外） ----------
/** 监守者撞穿拱墙的那条线（z 221.5：两只脚滑退的沟正好压在 z 220、222 两排格子上，中间 z 221 那排留着） */
export const BREACH_Z = 221.5;
/** 拱墙（底下两格高的基座 x −915～−909、上面柱子，顶上走道 x −916～−908）：监守者身子前沿碰上基座东面、钻出走道西面时的脚底 x */
export const BREACH_EAST_X = -907.5;
export const BREACH_WEST_X = -916.2;
/** 疾冲时身子最前那一点（甩到前面的胳膊、头）比根靠前 1.3～2.3 格，压肩撞墙时 1.4（监守者骨架.ts 的 wardenBounds 含姿势层量的）：取 2.05，碎得早一两帧、不会穿 */
export const WARDEN_HEAD_REACH = 2.05;
/** 监守者撞穿拱墙：照 开路.ts 的 chargeBreaks（前沿碰上那一刻碎），两个胶囊：
 *  拱墙是两格高的灰羊毛基座 + 三根柱子 + 头顶 y −46 的走道。胶囊边缘按格抖半格（BreakDef 改不了），两只胳膊甩出去离中线一格多、手垂到脚底上 0.75，
 *  所以一个高的（宽 4.4、高 4.4，碎身子、头、胳膊那一片，走道不碎）+ 一个贴地的（宽 3.4、高 1，胶囊轴在脚底上 0.6：基座最底下那排离中线一格也一定碎、地砖一定不碎）。
 *  from 是头碰上墙那一刻的脚底；胶囊（连圆头）收到 farFace（拱墙另一面）为止，穿出去以后巷子里、场子里的东西不碎。chargeBreaks 按 radius 当前沿往前提，这里用 leadSec 改成按头 */
const BREACH_LEAD = WARDEN_HEAD_REACH + 0.15 + 0.5;
export const breachBreaks = (route: { from: V3; to: V3; t0: number; t1: number }, farFace: V3, look: Omit<ChargeLook, 'leadSec'>, extraSide: readonly number[] = []): BreakDef[] => {
  const speed = dist3(route.from, route.to) / (route.t1 - route.t0);
  const dir = norm3(sub3(route.to, route.from));
  /** 朝前进方向的左手边（水平） */
  const left: V3 = [-dir[1], dir[0], 0];
  const one = (radius: number, height: number, lift: number, side: number, seed: number) => {
    // 胶囊中心走到 farFace 往回 radius 就停（圆头正好碰到另一面）
    const reach = Math.max(0.1, dist3(route.from, farFace) - BREACH_LEAD - radius + 0.5);
    const shift = (p: V3): V3 => add3(p, [left[0] * side, left[1] * side, lift]);
    return chargeBreaks({ from: shift(route.from), to: shift(add3(route.from, scale3(dir, reach))), t0: route.t0, t1: route.t0 + reach / speed, radius, height }, { ...look, seed, leadSec: (BREACH_LEAD - radius - 0.5) / speed });
  };
  // extraSide：往左（正）、右（负）再挪几格多碎一条（两个破口中间剩下的基座、柱子挡镜头时用）
  return [one(2.2, 4.4, 0, 0, look.seed), one(1.7, 1.0, 0.1, 0, look.seed + 50), ...extraSide.map((side, i) => one(1.6, 4.4, 0, side, look.seed + 60 + i))];
};
/** 爪对刀：监守者、李樱的脚底，碰上那一点 */
export const clashWarden = G4(-920.2, -51, BREACH_Z);
export const clashLi = G4(-922.6, -51, BREACH_Z);
export const clashPoint = G4(-921.5, -49.55, BREACH_Z + 0.35);
/** 滑退六米停在这里 */
export const slideStop = G4(-928.6, -51, BREACH_Z);
/** 翻过它落在它身后（东边，离拱墙西面的走道还有 2.4 格；离它 2.5 米：次元斩那一团罩不到他） */
export const behindLand = G4(-918.4, -51, BREACH_Z - 0.15);
/** 它扑回来那一爪，他贴着它的右肋（南边）蹿过去：过它身侧那一点（离它中线 1.5 格，它甩下来的右臂外沿离他还有半格；
 *  巷子东南角 (−918, −51, 223) 那只感测体在这条线南边，蹿的线从它北边过） */
export const dodgeFlank = G4(-920.3, -51, BREACH_Z + 1.65);
/** 蹿到它西边 7 米站定（7-交手 尾、7-传送脱身 他按传送石、音爆打过去的地方）：正在墙头两人底下（他们往南探出去就看得见），身后往西是空巷子，音爆的沟、尘墙都落在开阔地上。
 *  脚落在 (−928, −52, 221) 那一格整格上：往东 (−926)、(−924) 两格被 7-交手 滑退铲的北边那道沟啃掉了，南边 z 222 一排是南边那道沟（anim verify collide 报悬空） */
export const liStand = G4(-927.2, -51, BREACH_Z - 0.2);

// ---------- 北墙走道 ----------
/** 走道南沿那一排（z 214 一整排没有砖垛；z 213 隔一格一个垛） */
export const WALK_Z = 214.4;
export const DECK_FEET = -45;
/** 东段走道西头（x −865 那一格的西面）、西段走道东头（x −884 那一格的东面）：中间 18 米塌了 */
export const EAST_DECK_WEST_EDGE = -865.0;
export const WEST_DECK_EAST_EDGE = -883.0;
/** 交汇处那排一格高的砖垛（z 214 一排 x −916、−915、−912、−909 有，顶面 −44）：东、西两头外面起跳、落脚的地方，跳的最高点要 2.4 才不擦着垛 */
export const JUNCTION_EAST = -906.5;
export const JUNCTION_WEST = -918.0;
export const JUNCTION_APEX = 2.4;
/** 两个追兵趴在走道南沿往下看的地方（黄叛在西、刘心忠在东；下面 7 米就是交手那一块）。身后 z 213 那排 x −924、−922 各有个垛，站到 214.6 往前压时屁股、腿才不插进去 */
export const hpWatch = G4(-923.6, DECK_FEET, 214.65);
export const liuWatch = G4(-921.3, DECK_FEET, 214.62);
/** 走道南沿 x −899～−897 那三格是感测体、尖啸体、感测体（半格高，尖啸体 can_summon）：跑到这里要跳过去，不能踩上去。东西两头起落的脚底 x */
export const SENSOR_HOP = { east: -895.2, west: -899.8, apex: 0.9 };

// ---------- 跑酷轨：一段一段跑、跳、刹 ----------
/** 一段：跑到 to（匀加速到 v 再匀速）、跳到 to（抛物线，最高点比两头高 apex，水平速度 v）、刹到 to（匀减速到 0） */
export type Leg = { kind: 'run'; to: V3; v: number; accel?: number } | { kind: 'leap'; to: V3; v: number; apex: number } | { kind: 'brake'; to: V3 };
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
      const arc = arcMoveTimed(p0, leg.to, s0, s0 + T, leg.apex);
      segs.push({ ...arc, d0, len, leap: true, v: () => leg.v });
      v = leg.v;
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
/** 跑跳轨每一跳起跳那一刻（给 Beat.takeoffs）；leaps 默认全部 */
export const leapTakeoffs = (track: ParkourTrack, strength: number, leaps = track.leaps) => leaps.map((l) => ({ t: l.t0, at: track.at(l.t0), strength }));
/** 跑过 dist 米时的步态周期数（步长按 v 取）：跑跳轨的相位，速度变了也连续 */
export const strideCycles = (track: ParkourTrack, t: number, vRef: number) => track.dist(t) / (vRef / runCadence(vRef));

/** 追兵的腿是整根的（作品/应力转动/角色/追兵.tsx 不画膝盖），骨架却按膝盖弯算髋高（骨架.tsx 的 hipHeight）：膝盖一弯，画出来的直腿就插进地里。
 *  追兵的姿势一律把膝盖清零（蹲、趴就靠前倾和两腿前后叉开） */
export const straightLegs = <P extends { kneeR?: number; kneeL?: number }>(p: P): P => ({ ...p, kneeR: 0, kneeL: 0 });
