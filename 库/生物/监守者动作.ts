// 监守者动作库（纯模块，戏里直接用）：让它像会跳着扑过来、撞穿墙的怪物，不是直直走过来（用户 12-01「坚守者就是直直走过来追着打」「音波攻击是瞬时完成，应该也有个攻击过程」）。
// 每个动作是一个工厂：给起点、目标、开始时刻，返回 WardenMove——at(秒) 给这一刻的 WardenMoveFrame（脚底、朝向、画模型的参数：姿势层 layer、原版动作、触须），
// events 给落脚、砸地、出拳、吼的冲击这些时刻和位置（爆炸环境、声音、震屏那几路接），keys 给关键时刻（接触表、编排对拍子）。
// 姿势层叠在原版动作上（库/生物/监守者骨架.ts），不给就是原版；正向运动学、碰撞箱也在那里。疾冲、肩撞在 监守者疾冲.ts。
// 画法：<group position={f.p} rotation={[0, 0, rad(f.entityYaw)]}><Warden {...f.props} /></group>（f.props 就是 WardenProps 的一部分）。
// 动作接动作用 wardenChain（交界处淡入淡出）；每个动作从 READY（站定的架势）起、回到 READY，接起来不跳。
// 力度 force 0～1：1 = 跳起来双拳砸地那一下，疾冲全速一步约 0.7，肩撞撞墙 0.9。方向 dir 是水平单位向量。时间都是秒，和调用方给的钟一样。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp, clamp01, lerp, smoothstep01 } from '../../engine/core/数学.ts';
import {
  lerpLayers, scaleLayer, sumLayers, wardenBox, wardenChestPoint, wardenPartMatrices, wardenPointOn, WARDEN_POINTS,
  type WardenBox, type WardenLayer, type WardenPlacement, type WardenPointName, type WardenPoseInput,
} from './监守者骨架.ts';

// ======================= 形状 =======================
/** 原版关键帧动画播到第几秒（同 WardenProps 的同名字段）和倍数 */
export type WardenVanilla = { 吼叫?: number; 嗅?: number; 攻击?: number; 音爆?: number; 钻出?: number; 挖地?: number };
export type WardenVanillaGain = Partial<Record<keyof WardenVanilla, number>>;
/** 一帧：脚底、朝向（度，模型正面 −Y 绕 Z 转）、画模型的参数。结构上就是 监守者.tsx 的 WardenFrame，可以直接交给 wardenBodyPinAt、wardenChest */
export type WardenMoveFrame = { p: V3; entityYaw: number; props: WardenPoseInput & WardenVanilla & { animGain?: WardenVanillaGain } };

export type WardenEvent =
  /** 一只脚落地：脚底中心（地面上）、力度、跑的方向 */
  | { kind: 'footfall'; sec: number; foot: 'left' | 'right'; p: V3; force: number; dir: V3 }
  /** 蹬地起跳、疾冲第一步蹬出去：脚下（两脚中间） */
  | { kind: 'takeoff'; sec: number; p: V3; force: number; dir: V3 }
  /** 两脚一起落地（跳完落地、急停） */
  | { kind: 'land'; sec: number; p: V3; force: number; dir: V3 }
  /** 急停时两脚在地上滑：从哪到哪、几秒 */
  | { kind: 'skid'; sec: number; endSec: number; from: V3; to: V3; force: number }
  /** 双拳砸地：砸点（两拳中间的地面）、力度、半径（建议的坑和裂纹大小，格） */
  | { kind: 'slam'; sec: number; p: V3; force: number; dir: V3; radius: number }
  /** 一拳、一扫打到：拳面位置、拳走的方向 */
  | { kind: 'strike'; sec: number; hand: 'left' | 'right'; move: 'sweep' | 'punch'; p: V3; dir: V3; force: number }
  /** 肩撞上东西（墙）：肩头位置 */
  | { kind: 'ram'; sec: number; p: V3; dir: V3; force: number }
  /** 吼：冲击波从嘴往外推（推开尘土碎渣），持续 durSec，方向是嘴朝的水平方向，往两边张 spreadDeg */
  | { kind: 'roar'; sec: number; origin: V3; dir: V3; force: number; durSec: number; spreadDeg: number }
  /** 音爆出手：胸口、朝向 */
  | { kind: 'sonicFire'; sec: number; origin: V3; dir: V3 }
  /** 挨打那一下（踉跄的起点）：打在哪、从哪个方向来 */
  | { kind: 'flinch'; sec: number; p: V3; dir: V3; force: number };

export type WardenMove = {
  name: string;
  t0: number;
  t1: number;
  /** 这一刻的样子；t0 之前停在开头、t1 之后停在结尾 */
  at: (t: number) => WardenMoveFrame;
  events: readonly WardenEvent[];
  /** 关键时刻（名字、秒）：接触表、编排对拍子用 */
  keys: readonly { name: string; sec: number }[];
  /** 结束时站在哪、朝哪（接下一个动作） */
  end: { p: V3; entityYaw: number };
};

// ======================= 小工具 =======================
export const add3 = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
export const sub3 = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const scale3 = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
export const lerp3 = (a: readonly number[], b: readonly number[], k: number): V3 => [lerp(a[0]!, b[0]!, k), lerp(a[1]!, b[1]!, k), lerp(a[2]!, b[2]!, k)];
export const flatDist = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
/** 从 from 看向 to 的实体朝向（度）：模型正面 −Y 绕 Z 转多少正好对着 to（同 监守者音爆过程计划.ts 的 wardenYawToward） */
export const yawToward = (from: readonly number[], to: readonly number[]) => (Math.atan2(to[0]! - from[0]!, -(to[1]! - from[1]!)) * 180) / Math.PI;
/** 朝向 → 正前方、右手边（水平单位向量） */
export const forwardOf = (entityYaw: number): V3 => [Math.sin((entityYaw * Math.PI) / 180), -Math.cos((entityYaw * Math.PI) / 180), 0];
export const rightOf = (entityYaw: number): V3 => [-Math.cos((entityYaw * Math.PI) / 180), -Math.sin((entityYaw * Math.PI) / 180), 0];
/** 角度差取到 −180～180 */
export const angleDiff = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

// 缓动：到这一帧怎么过去（同 借刀/动作/关键帧.ts 的那套名字）。snap = 一下就到、末尾慢停（出手）；back = 冲过头再回
export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'snap' | 'hold' | 'back';
const easeFns: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: (x) => x * x,
  out: (x) => 1 - (1 - x) * (1 - x),
  inOut: smoothstep01,
  snap: (x) => 1 - (1 - x) ** 4,
  hold: (x) => (x < 1 ? 0 : 1),
  back: (x) => {
    const u = x - 1;
    return 1 + u * u * (2.7 * u + 1.7);
  },
};
export const ease = (kind: Ease, x: number) => easeFns[kind](clamp01(x));

/** 冲一下再落回 0：dt 秒后到顶（rise 秒升、decay 秒的时间常数落），峰值 1；dt < 0 为 0 */
export const pulse = (dt: number, rise: number, decay: number) => {
  if (dt <= 0) return 0;
  const raw = (x: number) => (1 - Math.exp(-x / rise)) * Math.exp(-x / decay);
  const peakAt = rise * Math.log(1 + decay / rise);
  return raw(dt) / raw(peakAt);
};
/** 衰减的抖：freq 赫兹、decay 秒的时间常数 */
export const wobble = (dt: number, freq: number, decay: number) => (dt <= 0 ? 0 : Math.exp(-dt / decay) * Math.sin(2 * Math.PI * freq * dt));

// ---------- 姿势关键帧 ----------
/** 一个姿势关键帧：t 秒到这个姿势（只写要变的部件、字段；没写的接着前一帧），ease = 从上一帧到这一帧怎么过去（默认 inOut） */
export type LayerKey = { t: number; layer: WardenLayer; ease?: Ease };
type Channel = { part: string; field: 'rot' | 'pos' | 'scale'; axis: number; keys: { t: number; v: number; ease: Ease }[] };
/** 姿势轨：每个通道（部件 × 字段 × 轴）各自在写了它的关键帧之间插；头一帧之前取头一帧、末一帧之后取末一帧 */
export const layerTrack = (keys: readonly LayerKey[]) => {
  for (let i = 1; i < keys.length; i++) if (!(keys[i]!.t >= keys[i - 1]!.t)) throw new Error(`监守者姿势关键帧没按时间排：第 ${i} 帧 ${keys[i]!.t} 秒在 ${keys[i - 1]!.t} 秒前面`);
  const channels = new Map<string, Channel>();
  for (const k of keys)
    for (const [part, d] of Object.entries(k.layer))
      for (const f of ['rot', 'pos', 'scale'] as const) {
        const v = d?.[f];
        if (!v) continue;
        for (let axis = 0; axis < 3; axis++) {
          const id = `${part}.${f}.${axis}`;
          const ch = channels.get(id) ?? { part, field: f, axis, keys: [] };
          ch.keys.push({ t: k.t, v: v[axis]!, ease: k.ease ?? 'inOut' });
          channels.set(id, ch);
        }
      }
  const list = [...channels.values()];
  return (t: number): WardenLayer => {
    const out: Record<string, { rot?: number[]; pos?: number[]; scale?: number[] }> = {};
    for (const ch of list) {
      const ks = ch.keys;
      let v: number;
      if (t <= ks[0]!.t) v = ks[0]!.v;
      else if (t >= ks[ks.length - 1]!.t) v = ks[ks.length - 1]!.v;
      else {
        let i = 1;
        while (ks[i]!.t < t) i++;
        const a = ks[i - 1]!;
        const b = ks[i]!;
        v = b.t > a.t ? lerp(a.v, b.v, ease(b.ease, (t - a.t) / (b.t - a.t))) : b.v;
      }
      const o = (out[ch.part] ??= {});
      const arr = (o[ch.field] ??= ch.field === 'scale' ? [1, 1, 1] : [0, 0, 0]);
      arr[ch.axis] = v;
    }
    return out as WardenLayer;
  };
};

/** 一维关键帧轨（位置的一个分量、速度这类）：同 layerTrack 的规则 */
export const numberTrack = (keys: readonly { t: number; v: number; ease?: Ease }[]) => (t: number) => {
  if (t <= keys[0]!.t) return keys[0]!.v;
  const last = keys[keys.length - 1]!;
  if (t >= last.t) return last.v;
  let i = 1;
  while (keys[i]!.t < t) i++;
  const a = keys[i - 1]!;
  const b = keys[i]!;
  return b.t > a.t ? lerp(a.v, b.v, ease(b.ease ?? 'inOut', (t - a.t) / (b.t - a.t))) : b.v;
};

/** 抛物线（场景坐标，Z 朝上）：t0 从 from 出发、t1 到 to，重力 g 格/秒²；返回位置和速度 */
export const ballistic = (from: readonly number[], to: readonly number[], t0: number, t1: number, g: number) => {
  const T = t1 - t0;
  const v: V3 = [(to[0]! - from[0]!) / T, (to[1]! - from[1]!) / T, (to[2]! - from[2]! + 0.5 * g * T * T) / T];
  return {
    v0: v,
    at: (t: number): V3 => {
      const u = clamp(t, t0, t1) - t0;
      return [from[0]! + v[0] * u, from[1]! + v[1] * u, from[2]! + v[2] * u - 0.5 * g * u * u];
    },
    vel: (t: number): V3 => [v[0], v[1], v[2] - g * (clamp(t, t0, t1) - t0)],
    apex: from[2]! + (v[2] > 0 ? (v[2] * v[2]) / (2 * g) : 0),
  };
};

// ======================= 架势 =======================
/** 站定的架势：微弓身、头抬起看前面、两臂稍往前往外张、触须微翘。各动作从它起、回到它 */
export const READY: WardenLayer = {
  body: { rot: [10, 0, 0] },
  head: { rot: [-8, 0, 0] },
  right_arm: { rot: [-8, 0, 9] },
  left_arm: { rot: [-8, 0, -9] },
  right_tendril: { rot: [0, 0, 8] },
  left_tendril: { rot: [0, 0, -8] },
};

/** 站着不动（架势），可选扭头看 lookAt */
export const wardenStand = (o: { p: V3; entityYaw: number; t0: number; t1: number; lookAt?: V3 }): WardenMove => {
  const look = o.lookAt ? clamp(angleDiff(o.entityYaw, yawToward(o.p, o.lookAt)), -60, 60) : 0;
  return {
    name: '站',
    t0: o.t0,
    t1: o.t1,
    at: (t) => ({ p: o.p, entityYaw: o.entityYaw, props: { sec: t, layer: sumLayers(READY, { head: { rot: [0, look, 0] } }) } }),
    events: [],
    keys: [],
    end: { p: o.p, entityYaw: o.entityYaw },
  };
};

// ======================= 接动作 =======================
const lerpFrame = (a: WardenMoveFrame, b: WardenMoveFrame, k: number): WardenMoveFrame => {
  const anims: WardenVanilla = {};
  const gain: WardenVanillaGain = {};
  for (const [src, w] of [[a, 1 - k], [b, k]] as const)
    for (const name of ['吼叫', '嗅', '攻击', '音爆', '钻出', '挖地'] as const) {
      const sec = src.props[name];
      if (sec === undefined) continue;
      if (anims[name] === undefined || w > 0.5) anims[name] = sec;
      gain[name] = (gain[name] ?? 0) + (src.props.animGain?.[name] ?? 1) * w;
    }
  return {
    p: lerp3(a.p, b.p, k),
    entityYaw: a.entityYaw + angleDiff(a.entityYaw, b.entityYaw) * k,
    props: {
      sec: lerp(a.props.sec, b.props.sec, k),
      layer: lerpLayers(a.props.layer ?? {}, b.props.layer ?? {}, k),
      headYaw: lerp(a.props.headYaw ?? 0, b.props.headYaw ?? 0, k),
      headPitch: lerp(a.props.headPitch ?? 0, b.props.headPitch ?? 0, k),
      tendril: lerp(a.props.tendril ?? 0, b.props.tendril ?? 0, k),
      ...anims,
      animGain: gain,
    },
  };
};
/** 几个动作接成一个：按各自的 [t0, t1) 取，交界前后 blendSec/2 里淡入淡出（姿势层、位置、朝向一起插；原版动作按权重乘倍数淡）。事件、关键时刻并起来 */
export const wardenChain = (moves: readonly WardenMove[], blendSec = 0.1): WardenMove => {
  if (!moves.length) throw new Error('wardenChain 至少要一个动作');
  for (let i = 1; i < moves.length; i++) if (moves[i]!.t0 < moves[i - 1]!.t0) throw new Error(`wardenChain：第 ${i} 个动作（${moves[i]!.name}）比前一个开始得早`);
  const half = blendSec / 2;
  const at = (t: number): WardenMoveFrame => {
    let i = moves.length - 1;
    while (i > 0 && t < moves[i]!.t0) i--;
    const cur = moves[i]!;
    const next = moves[i + 1];
    if (next && t > next.t0 - half) return lerpFrame(cur.at(t), next.at(t), smoothstep01((t - (next.t0 - half)) / blendSec));
    const prev = moves[i - 1];
    if (prev && t < cur.t0 + half) return lerpFrame(prev.at(t), cur.at(t), smoothstep01((t - (cur.t0 - half)) / blendSec));
    return cur.at(t);
  };
  const last = moves[moves.length - 1]!;
  return {
    name: moves.map((m) => m.name).join(' → '),
    t0: moves[0]!.t0,
    t1: last.t1,
    at,
    events: moves.flatMap((m) => m.events).sort((x, y) => x.sec - y.sec),
    keys: moves.flatMap((m) => m.keys.map((k) => ({ name: `${m.name}·${k.name}`, sec: k.sec }))),
    end: last.end,
  };
};

// ======================= 取点 =======================
/** 一帧的正向运动学（不含原版关键帧动画；带 吼叫、嗅 的帧要准用 监守者.tsx 的 wardenBodyPinAt） */
export const moveMatrices = (f: WardenMoveFrame) => wardenPartMatrices(f as WardenPlacement);
export const movePoint = (f: WardenMoveFrame, name: WardenPointName) => wardenPointOn(moveMatrices(f), WARDEN_POINTS[name].part, WARDEN_POINTS[name].p);
/** 胸口前方 forward 格（音爆的光、往里收的能量对准这里；同 监守者音爆过程.tsx 的 wardenChest） */
export const moveChest = (f: WardenMoveFrame, forward = 0.5) => wardenChestPoint(f as WardenPlacement, forward);
/** 碰撞箱（规则见 监守者骨架.ts 的 wardenBox） */
export const moveBox = (f: WardenMoveFrame): WardenBox => wardenBox(f as WardenPlacement);
export { scaleLayer, sumLayers, lerpLayers };
