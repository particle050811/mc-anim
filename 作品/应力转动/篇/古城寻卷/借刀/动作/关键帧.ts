// 古城借刀的动作关键帧：姿势（关节角）按关键帧插、位置按段拼，纯函数。
// 姿势插值照 Linker 打戏 skill 的做法（记忆 fight-choreography.md「Linker 怎么 K 打戏」）：先摆关键姿态（预备、发力、接触、反应、收），
// 关键帧之间用缓动；出手那一段用 linear 或 snap（快进慢停），接触帧直接进定格，余势再慢慢停，不用自动平滑把接触糊成漂移。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
export { lerpV } from '@engine/core/数学.ts';

/** 关节角（不含位置）：FigurePose 去掉 loc */
export type Joints = Omit<FigurePose, 'loc'>;
export const jointNames = [
  'pitch', 'squash', 'headPitch', 'headYaw', 'legR', 'legL', 'armR', 'armRRoll', 'armL', 'armLRoll', 'kneeR', 'kneeL', 'elbowR', 'elbowL',
  'ground', 'yaw', 'twist', 'legRRoll', 'legLRoll', 'legRYaw', 'legLYaw', 'armRYaw', 'armLYaw',
] as const satisfies readonly (keyof Joints)[];
type JointName = (typeof jointNames)[number];

/** 站直、两手自然下垂（同 古城戏.ts 的 standAt，不带位置） */
export const restJoints: Joints = {
  pitch: 0, squash: 1, headPitch: 0, headYaw: 0, legR: 0, legL: 0, armR: 8, armRRoll: 4, armL: -10, armLRoll: 6,
  kneeR: 0, kneeL: 0, elbowR: 10, elbowL: 35, ground: 1, yaw: 0, twist: 0, legRRoll: 0, legLRoll: 0, legRYaw: 0, legLYaw: 0, armRYaw: 0, armLYaw: 0,
};

// 缓动：到这一帧怎么过去。snap = 一下就到、末尾慢停（出手）；back = 冲过头再回（落地卸力、挨打后仰）
export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'snap' | 'hold' | 'back';
const easeFns: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x,
  out: (x) => 1 - (1 - x) * (1 - x),
  inOut: smoothstep01,
  snap: (x) => 1 - (1 - x) ** 4,
  hold: (x) => (x < 1 ? 0 : 1),
  back: (x) => {
    const s = 1.7;
    const u = x - 1;
    return 1 + u * u * ((s + 1) * u + s);
  },
};
export const ease = (kind: Ease, x: number) => easeFns[kind](clamp01(x));

/** 一个姿势关键帧：t 秒到这个姿势（只写要变的关节，没写的接着前一帧），ease = 从上一帧到这一帧怎么过去（默认 inOut） */
export type PoseKey = { t: number; pose: Partial<Joints>; ease?: Ease };

/** 关键帧轨：每个关节各自找夹着 t 的两帧插值；第一帧之前取第一帧，最后一帧之后取最后一帧；哪帧都没写的关节取 base */
export const poseTrack = (keys: readonly PoseKey[], base: Joints = restJoints) => {
  for (let i = 1; i < keys.length; i++) if (!(keys[i].t >= keys[i - 1].t)) throw new Error(`姿势关键帧没按时间排：第 ${i} 帧 ${keys[i].t} 秒在 ${keys[i - 1].t} 秒前面`);
  // 每个关节：写了它的那些帧（t、值、缓动）
  const perJoint = jointNames.map((name) => {
    const list: { t: number; v: number; ease: Ease }[] = [];
    for (const k of keys) {
      const v = k.pose[name];
      if (v !== undefined) list.push({ t: k.t, v, ease: k.ease ?? 'inOut' });
    }
    return list;
  });
  return (t: number): Joints => {
    const out = { ...base } as Record<JointName, number>;
    jointNames.forEach((name, j) => {
      const list = perJoint[j];
      if (!list.length) return;
      if (t <= list[0].t) return void (out[name] = list[0].v);
      const last = list[list.length - 1];
      if (t >= last.t) return void (out[name] = last.v);
      let i = 1;
      while (list[i].t < t) i++;
      const a = list[i - 1], b = list[i];
      out[name] = b.t > a.t ? lerp(a.v, b.v, ease(b.ease, (t - a.t) / (b.t - a.t))) : b.v;
    });
    return out as Joints;
  };
};

/** 两组关节按权重混（0 = a，1 = b） */
export const mixJoints = (a: Joints, b: Joints, w: number): Joints => {
  const out = {} as Record<JointName, number>;
  for (const name of jointNames) out[name] = lerp(a[name] ?? restJoints[name] ?? 0, b[name] ?? restJoints[name] ?? 0, w);
  return out as Joints;
};
/** 在 a 上叠加 b 的增量（b 相对 restJoints 的差）× 权重：受击抖一下、喘气这类 */
export const addJoints = (a: Joints, delta: Partial<Joints>, w = 1): Joints => {
  const out = { ...a } as Record<JointName, number>;
  for (const name of jointNames) {
    const d = delta[name];
    if (d !== undefined) out[name] = (out[name] ?? 0) + d * w;
  }
  return out as Joints;
};
export const withLoc = (j: Joints, loc: V3): FigurePose => ({ ...j, loc });

// ---------- 位置：一段一段拼 ----------
/** 一段位置：t0～t1 秒里 at(t) 给脚底（场景坐标），段外不管 */
export type MoveSeg = { t0: number; t1: number; at: (t: number) => V3; yaw?: (t: number) => number };
/** 位置轨：t 落在哪段用哪段；段之间的空隙停在前一段的终点，第一段之前停在第一段起点 */
export const moveTrack = (segs: readonly MoveSeg[]) => {
  for (let i = 1; i < segs.length; i++) if (segs[i].t0 < segs[i - 1].t1 - 1e-9) throw new Error(`位置段重叠：第 ${i} 段 ${segs[i].t0} 秒起，上一段到 ${segs[i - 1].t1} 秒`);
  const find = (t: number) => {
    if (t <= segs[0].t0) return { seg: segs[0], t: segs[0].t0 };
    for (let i = segs.length - 1; i >= 0; i--) if (t >= segs[i].t0) return { seg: segs[i], t: Math.min(t, segs[i].t1) };
    return { seg: segs[0], t: segs[0].t0 };
  };
  return {
    at: (t: number): V3 => {
      const f = find(t);
      return f.seg.at(f.t);
    },
    yaw: (t: number): number | undefined => {
      const f = find(t);
      return f.seg.yaw?.(f.t);
    },
    /** 速度（米/秒），按 1/120 秒差分 */
    vel: (t: number): V3 => {
      const d = 1 / 120;
      const a = find(t - d), b = find(t + d);
      const pa = a.seg.at(a.t), pb = b.seg.at(b.t);
      return [(pb[0] - pa[0]) / (2 * d), (pb[1] - pa[1]) / (2 * d), (pb[2] - pa[2]) / (2 * d)];
    },
  };
};
export const holdAt = (p: V3, t0: number, t1: number, yaw?: number): MoveSeg => ({ t0, t1, at: () => p, ...(yaw !== undefined ? { yaw: () => yaw } : {}) });
/** 直线冲刺：t0 从 p0 出发，t1 到 p1；速度按 ease 走（冲刺用 dash：两三帧加到全速、到位前急刹） */
export const lineMove = (p0: V3, p1: V3, t0: number, t1: number, e: Ease | 'dash' = 'dash'): MoveSeg => ({
  t0, t1,
  at: (t) => {
    const x = clamp01((t - t0) / (t1 - t0));
    const k = e === 'dash' ? dashProgress(x) : ease(e, x);
    return [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k)];
  },
});
/** 冲刺的进度：前 12% 时间加速、末 15% 急刹，中间匀速（Linker：2～3 帧加到全速，到位前急刹） */
export const dashProgress = (x: number) => {
  const a = 0.12, b = 0.15;
  const vmax = 1 / (1 - a / 2 - b / 2);
  if (x < a) return (vmax * x * x) / (2 * a);
  if (x > 1 - b) {
    const r = 1 - x;
    return 1 - (vmax * r * r) / (2 * b);
  }
  return vmax * (x - a / 2);
};
/** 抛物线跳：t0 离地 p0，最高点比两头较高处高 apex，按重力 g 落到 p1；返回段和落地时刻 */
export const arcMove = (p0: V3, p1: V3, t0: number, apex: number, g = 32): MoveSeg & { tUp: number; land: number } => {
  const top = Math.max(p0[2], p1[2]) + apex;
  const tUp = Math.sqrt((2 * (top - p0[2])) / g);
  const T = tUp + Math.sqrt((2 * (top - p1[2])) / g);
  return {
    t0, t1: t0 + T, tUp, land: t0 + T,
    at: (t) => {
      const s = Math.min(T, Math.max(0, t - t0));
      const k = s / T;
      return [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), p0[2] + g * tUp * s - 0.5 * g * s * s];
    },
  };
};
/** 给定滞空时间的抛物线（不按重力定时长，时长定了反推竖直初速）：动作戏里要卡点的跳 */
export const arcMoveTimed = (p0: V3, p1: V3, t0: number, t1: number, apex: number): MoveSeg => {
  const T = t1 - t0;
  const top = Math.max(p0[2], p1[2]) + apex;
  // z(s) = p0 + v s − g s²/2 过 (T, p1) 且最高点 top：解 g、v
  const a = top - p0[2], b = top - p1[2];
  const tUp = (T * Math.sqrt(a)) / (Math.sqrt(a) + Math.sqrt(b));
  const g = (2 * a) / (tUp * tUp);
  return {
    t0, t1,
    at: (t) => {
      const s = Math.min(T, Math.max(0, t - t0));
      const k = s / T;
      return [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), p0[2] + g * tUp * s - 0.5 * g * s * s];
    },
  };
};

// ---------- 朝向 ----------
/** 骨架面朝 +Y、yaw 正 = 往左转：面朝 (dx, dy) 的 yaw（度） */
export const yawToward = (dx: number, dy: number) => (Math.atan2(-dx, dy) * 180) / Math.PI;
export const yawFromTo = (a: V3, b: V3) => yawToward(b[0] - a[0], b[1] - a[1]);
/** b 换成离 a 最近的等价角（加减 360） */
export const nearAngle = (a: number, b: number) => a + ((((b - a + 540) % 360) + 360) % 360) - 180;
/** 朝向关键帧（度，按最近的一边转） */
export const yawTrack = (keys: readonly { t: number; yaw: number; ease?: Ease }[]) => {
  const unwrapped: { t: number; yaw: number; ease?: Ease }[] = [];
  for (const k of keys) unwrapped.push({ ...k, yaw: unwrapped.length ? nearAngle(unwrapped[unwrapped.length - 1].yaw, k.yaw) : k.yaw });
  const track = poseTrack(unwrapped.map((k) => ({ t: k.t, pose: { yaw: k.yaw }, ease: k.ease })));
  return (t: number) => track(t).yaw ?? 0;
};

// ---------- 小工具 ----------
export const v3 = (x: number, y: number, z: number): V3 => [x, y, z];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const dist3 = (a: V3, b: V3) => len3(sub3(a, b));
/** 0～1 的窗：t 在 [a, b] 里从 0 到 1（夹住） */
export const win = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** 鼓包：t 在 [a, b] 里从 0 升到 1 再落回 0（正弦） */
export const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * win(t, a, b));
