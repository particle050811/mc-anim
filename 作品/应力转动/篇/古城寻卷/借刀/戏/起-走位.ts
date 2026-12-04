// 起组（6-古城无声、6-追兵落城、6-风矢借道、6-破墙追击）的走位零件：疾跑、腾空、空翻、落地、翻滚、刹、站，一段段拼成一条轨，
// 每一刻给脚底（场景坐标）和「在干什么」（Act）；姿势按 Act 在 起-姿势.ts 里挑，第二阶段换「人物动作」的疾跑、招式只换那边，走位不动。纯函数。
// 速度照剧本：疾跑 25～35 米/秒（李樱到 40），起跑 3 帧到全速、到位 3～6 帧急刹（Linker：2～3 帧加到全速）；
// 腾空照真抛物线：给定时长和重力（默认 32 米/秒²，原版每刻 0.08 格/刻²）反推起跳的竖直速度，最高点由它定，不另给。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01 } from '@engine/core/数学.ts';
import { runCadence } from '@库/角色/跑步.ts';
import { sprintSteps } from '@库/角色/疾跑.ts';
import { dist3, lerpV, yawToward } from '../动作/关键帧.ts';

/** 在干什么：run 跑、air 腾空、flip 空翻、land 落地缓冲、roll 地上翻滚、skid 刹（滑）、stand 站、fall 直落、crash 撞墙（肩顶着往前） */
export type Act = 'run' | 'air' | 'flip' | 'land' | 'roll' | 'skid' | 'stand' | 'fall' | 'crash';
/** 怎么做：land 段 hero 超级英雄落地、soft 轻落（卸力浅一半），不给 = 屈膝卸力；air 段 rocket 火箭跳（刘心忠，炸在这段起点） */
export type Style = 'hero' | 'soft' | 'rocket';
/** 一段：[t0, t1] 里脚底在 at(t)；yaw 不给就顺着水平速度 */
export type Leg = { t0: number; t1: number; act: Act; at: (t: number) => V3; yaw?: number | ((t: number) => number); style?: Style };
/** 给一段标上做法（见 Style） */
export const styled = <L extends Leg>(l: L, style: Style): L => ({ ...l, style });

export const G = 32;
const RAMP = 3 / 60;

/** 沿折线跑：t0 出发，速度从 v0 起 ramp 秒加到 v，最后 brake 秒刹到 v1；路太短加不到 v 时整体降速 */
export const sprint = (pts: readonly V3[], t0: number, o: { v: number; v0?: number; v1?: number; ramp?: number; brake?: number; act?: Act }): Leg => {
  const v0 = o.v0 ?? 0, v1 = o.v1 ?? o.v, ramp = o.ramp ?? RAMP, brake = o.brake ?? (v1 < o.v ? RAMP : 0);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist3(pts[i - 1], pts[i]));
  const L = cum[cum.length - 1];
  let v = o.v;
  if ((v0 + v) / 2 * ramp + (v + v1) / 2 * brake > L) v = Math.max(0.1, (2 * L - v0 * ramp - v1 * brake) / (ramp + brake));
  const dA = ((v0 + v) / 2) * ramp, dC = ((v + v1) / 2) * brake;
  const tB = Math.max(0, (L - dA - dC) / v);
  const T = ramp + tB + brake;
  const distAt = (s: number) => {
    if (s <= 0) return 0;
    if (s < ramp) return v0 * s + ((v - v0) * s * s) / (2 * ramp);
    if (s < ramp + tB) return dA + v * (s - ramp);
    const u = Math.min(brake, s - ramp - tB);
    return dA + v * tB + v * u + ((v1 - v) * u * u) / (2 * Math.max(1e-9, brake));
  };
  const pointAt = (d: number): V3 => {
    const x = clamp(d, 0, L);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < x) i++;
    const seg = cum[i] - cum[i - 1];
    return lerpV(pts[i - 1], pts[i], seg > 0 ? (x - cum[i - 1]) / seg : 0) as V3;
  };
  return { t0, t1: t0 + T, act: o.act ?? 'run', at: (t) => pointAt(distAt(t - t0)) };
};

/** 沿折线爆发冲刺：在固定时长 T 内保持底速 vBase，并在 peakAt 附近（半宽 halfWidth）叠余弦平方脉冲，总路程精确归一化到 L，不改变终点时刻 */
export const burstSprint = (
  pts: readonly V3[],
  t0: number,
  T: number,
  o: { vBase: number; peakAt: number; halfWidth: number; act?: Act },
): Leg & { peakSpeed: number } => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist3(pts[i - 1], pts[i]));
  const L = cum[cum.length - 1];
  const N = 1000;
  const bumpAt = (s: number) => {
    const u = (s - o.peakAt) / o.halfWidth;
    if (Math.abs(u) >= 1) return 0;
    const c = Math.cos(Math.PI * 0.5 * u);
    return c * c;
  };
  let sumB = 0;
  for (let i = 0; i < N; i++) sumB += bumpAt(((i + 0.5) * T) / N) * (T / N);
  const vAdd = sumB > 0 ? Math.max(0, (L - o.vBase * T) / sumB) : 0;
  const peakSpeed = o.vBase + vAdd;
  const table = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const s = ((i - 0.5) * T) / N;
    table[i] = table[i - 1] + (o.vBase + vAdd * bumpAt(s)) * (T / N);
  }
  const distAt = (s: number) => {
    const x = clamp((s / Math.max(1e-9, T)) * N, 0, N);
    const i = Math.floor(x);
    return i >= N ? table[N] : table[i] + (table[i + 1] - table[i]) * (x - i);
  };
  const pointAt = (d: number): V3 => {
    const x = clamp(d, 0, L);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < x) i++;
    const seg = cum[i] - cum[i - 1];
    return lerpV(pts[i - 1], pts[i], seg > 0 ? (x - cum[i - 1]) / seg : 0) as V3;
  };
  return { t0, t1: t0 + T, act: o.act ?? 'run', peakSpeed, at: (t) => pointAt(distAt(t - t0)) };
};

/** 腾空：t0 从 p0 离地，T 秒（或按水平速度 vh 算）落到 p1；竖直按重力 g 的抛物线。
 *  可选 burst (> 1)：沿同一条 3D 抛物线做起爆急加速重参数化（前段以 burst 倍线速瞬时弹射，高空顺滑微顿急刹落点），几何路径与最高点、起落时刻完全不变 */
export const leap = (
  p0: V3,
  p1: V3,
  t0: number,
  o: { T?: number; vh?: number; g?: number; burst?: number; tail?: number; act?: Act; yaw?: number },
): Leg & { land: number; apex: number } => {
  const h = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const T = o.T ?? h / (o.vh ?? 30);
  const g = o.g ?? G;
  const vz = (p1[2] - p0[2]) / T + (g * T) / 2;
  const apex = p0[2] + (vz > 0 ? (vz * vz) / (2 * g) : 0);
  const burst = o.burst ?? 1;
  const tail = o.tail ?? 0.26;
  const a = 1 - tail;
  const p = burst > 1 ? 1 + (burst - 1) / Math.max(1e-6, a) : 1;
  return {
    t0, t1: t0 + T, land: t0 + T, apex, act: o.act ?? 'air', ...(o.yaw !== undefined ? { yaw: o.yaw } : {}),
    at: (t) => {
      const k = clamp01((t - t0) / T);
      const u = burst > 1 ? (1 - a) * k + a * (1 - Math.pow(1 - k, p)) : k;
      const s = u * T;
      return [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u, p0[2] + vz * s - 0.5 * g * s * s];
    },
  };
};

/** 直线滑过去（刹车、翻滚、落地往前冲的那一截）：速度从 v0 线性降到 v1（不给 v1 就刹停在 p1），时长按距离算 */
export const glide = (p0: V3, p1: V3, t0: number, v0: number, act: Act, v1 = 0, yaw?: number): Leg => {
  const L = dist3(p0, p1);
  const T = L > 0 ? (2 * L) / Math.max(0.1, v0 + v1) : 0;
  return {
    t0, t1: t0 + T, act, ...(yaw !== undefined ? { yaw } : {}),
    at: (t) => {
      const s = clamp(t - t0, 0, T);
      const d = v0 * s + ((v1 - v0) * s * s) / (2 * Math.max(1e-9, T));
      return lerpV(p0, p1, L > 0 ? d / L : 0) as V3;
    },
  };
};

/** 原地：站、落地缓冲 */
export const hold = (p: V3, t0: number, t1: number, act: Act = 'stand', yaw?: number | ((t: number) => number)): Leg => ({ t0, t1, act, at: () => p, ...(yaw !== undefined ? { yaw } : {}) });

/** 一条轨：段按时间接着排（前一段的 t1 = 后一段的 t0，接缝差不过 1 毫秒）；第一段之前停在起点、最后一段之后停在终点 */
export const track = (legs: readonly Leg[]) => {
  for (let i = 1; i < legs.length; i++) {
    if (Math.abs(legs[i].t0 - legs[i - 1].t1) > 1e-3) throw new Error(`起-走位：第 ${i} 段 ${legs[i].t0.toFixed(3)} 秒起，上一段到 ${legs[i - 1].t1.toFixed(3)} 秒，接不上`);
    const a = legs[i - 1].at(legs[i - 1].t1), b = legs[i].at(legs[i].t0);
    if (dist3(a, b) > 0.05) throw new Error(`起-走位：第 ${i} 段起点离上一段终点 ${dist3(a, b).toFixed(2)} 米`);
  }
  const legAt = (t: number) => {
    for (let i = legs.length - 1; i >= 0; i--) if (t >= legs[i].t0) return legs[i];
    return legs[0];
  };
  const at = (t: number): V3 => {
    const l = legAt(t);
    return l.at(clamp(t, l.t0, l.t1));
  };
  const D = 1 / 240;
  const vel = (t: number): V3 => {
    const a = at(t - D), b = at(t + D);
    return [(b[0] - a[0]) / (2 * D), (b[1] - a[1]) / (2 * D), (b[2] - a[2]) / (2 * D)];
  };
  const hSpeed = (t: number) => Math.hypot(...(vel(t).slice(0, 2) as [number, number]));
  // 朝向：段给了就用；没给就顺着水平速度（慢于 1 米/秒时接着前一刻的，往回找到最近一个动着的时刻）
  const yawAt = (t: number): number => {
    const l = legAt(t);
    if (l.yaw !== undefined) return typeof l.yaw === 'number' ? l.yaw : l.yaw(t);
    for (let k = 0; k < 240; k++) {
      const x = t - k / 60;
      const lx = legAt(x);
      if (lx !== l && lx.yaw !== undefined) return typeof lx.yaw === 'number' ? lx.yaw : lx.yaw(x);
      const v = vel(x);
      if (Math.hypot(v[0], v[1]) > 1) return yawToward(v[0], v[1]);
    }
    return 0;
  };
  // 步态周期数：跑、撞墙（腿照跑）的那几段按 ∫步频 dt 累计（240 格一秒，模块加载时算一遍）
  const tStart = legs[0].t0, tEnd = legs[legs.length - 1].t1;
  const n = Math.max(1, Math.ceil((tEnd - tStart) * 240));
  const cyc = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const t = tStart + (i - 0.5) / 240;
    cyc[i] = cyc[i - 1] + (legAt(t).act === 'run' || legAt(t).act === 'crash' ? runCadence(hSpeed(t)) / 240 : 0);
  }
  const cycles = (t: number) => {
    const x = clamp((t - tStart) * 240, 0, n);
    const i = Math.floor(x);
    return i >= n ? cyc[n] : cyc[i] + (cyc[i + 1] - cyc[i]) * (x - i);
  };
  /** 这一段走了几成（0～1） */
  const progress = (t: number) => {
    const l = legAt(t);
    return l.t1 > l.t0 ? clamp01((t - l.t0) / (l.t1 - l.t0)) : 1;
  };
  return { legs, legAt, at, vel, hSpeed, speed: (t: number) => Math.hypot(...vel(t)), yaw: yawAt, cycles, progress, start: tStart, end: tEnd };
};
export type Track = ReturnType<typeof track>;

/** 段落地时刻往前 sec 秒（垫羊毛：古城戏.ts 的 PLACE_BEFORE 0.22 秒，快的跳压到 0.16） */
export const woolBefore = (land: number, sec = 0.18) => land - sec;

/**
 * 疾跑落脚（给 env 的 steps：踩地的碎渣、浅坑、脚步声）：库/角色/疾跑.ts 的 sprintSteps，喂它和 起-姿势.ts 的 runPose 同一份（轨上的点、朝向、
 * phase0 + 周期数、水平速度、身高、burst）。周期数只在跑、撞墙那几段走，别的段不会记步。整段算一次存起来
 */
export const footfalls = (tr: Track, phase0: number, from: number, to: number, o: { height?: number; burst?: number } = {}) =>
  sprintSteps((t) => ({ loc: tr.at(t), yaw: tr.yaw(t), cycles: phase0 + tr.cycles(t), v: Math.max(3, tr.hSpeed(t)), opts: { height: o.height ?? 1.875, burst: o.burst ?? 0 } }), Math.max(from, tr.start), Math.min(to, tr.end));
