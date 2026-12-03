// 古城借刀第三版的招式框架：一招 = 关键帧串 + 接触时刻 + 能接下一招的时刻 + 兵器方向 + 招式自带的位移，纯数据、纯函数。
// 节奏照 Linker 打戏 skill（记忆 fight-choreography.md，60 帧）：预备 6～15 帧、出手 4～6 帧、接触 1 帧（出手段线性，接触直接进定格）、定、收；
//   出手后 18～36 帧就能接下一招（cancel），不用等收完；防守方从攻击方预备时就动，提前 4～10 帧。
// 叠法：招式只写它管的关节，applyMove 按权重盖到底下的姿势（站、疾跑、腾空）上；mask 'upper' 只盖上身（跑着射、跑着砍），腿照底下的步态。
// 招式自带的位移（root）按起手那一刻的朝向给（前、右、上，米；spin 度），编排把它加在自己的轨迹上，碰墙、受击位移由打击反馈那一路的轨迹给。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { jointNames, nearAngle, poseTrack, restJoints, type Joints, type PoseKey } from './关键帧.ts';
import type { BladeAim } from './姿势库.ts';

/** 帧 → 秒（60 帧） */
export const f = (n: number) => n / 60;

/** 弓：拉到几成（0～1，0 = 没拉，画面按 弓.tsx 的 bowTextureFor 换贴图）、搭没搭箭 */
export type BowAim = { pull: number; nocked: boolean };
/** 杖在身体坐标里的方向（同 bladeInHand 的 angle、side：angle 0 上、90 后、180 下、270 前；side 正 = 杖头往右偏）；auto = 照 追兵.tsx 的 liuStaffQuat 自动拿 */
export type StaffAim = { auto: true } | { auto?: false; angle: number; side: number };
/** 招式自带的位移：起手那一刻的朝向里往前、往右、往上（米），spin = 在起手朝向上多转多少度（正 = 往左），bank = 往左侧倾（度，库/角色/侧倾.tsx） */
export type RootOffset = { fwd: number; side: number; up: number; spin: number; bank?: number };
export const ROOT0: RootOffset = { fwd: 0, side: 0, up: 0, spin: 0 };

export type Move = {
  name: string;
  /** 起手（第一帧，秒） */
  t0: number;
  keys: PoseKey[];
  /** 每一下接触的时刻（三连斩三个、连射三个……）；没有接触的（收刀、起跳）给关键的那一刻 */
  hits: number[];
  contact: number;
  /** 从这一刻起能接下一招 */
  cancel: number;
  /** 收完（回到起手前的姿势） */
  end: number;
  /** 这一招里人离地的时段（编排按它让人腾空、关 ground） */
  air?: readonly [number, number];
  /** 这一段不是脚着地（跪、滚、躺、撑地）：编排用 库/角色/着地.ts 的 settle 让身上最低处贴地（settles 判断） */
  settle?: readonly [number, number];
  blade?: (t: number) => BladeAim;
  bow?: (t: number) => BowAim;
  staff?: (t: number) => StaffAim;
  root?: (t: number) => RootOffset;
};

/** 拼一招：hits 第一个就是 contact */
export const move = (m: Omit<Move, 'contact'>): Move => ({ ...m, contact: m.hits[0] ?? m.t0 });

const UPPER = ['armR', 'armRRoll', 'armRYaw', 'elbowR', 'armL', 'armLRoll', 'armLYaw', 'elbowL', 'twist', 'headPitch', 'headYaw'] as const;
type JointName = (typeof jointNames)[number];

const trackCache = new WeakMap<Move, { track: (t: number) => Joints; written: Set<JointName> }>();
const compiled = (m: Move) => {
  let c = trackCache.get(m);
  if (!c) {
    const written = new Set<JointName>();
    for (const k of m.keys) for (const name of jointNames) if (k.pose[name] !== undefined) written.add(name);
    c = { track: poseTrack(m.keys, restJoints), written };
    trackCache.set(m, c);
  }
  return c;
};

/** 这一招在 t 秒的关节（只含它写过的关节；没写的取站直） */
export const moveJoints = (m: Move, t: number): Joints => compiled(m).track(t);

export type ApplyOpts = {
  /** 'full' 整身（默认）；'upper' 只盖上身，腿、前倾照底下的步态（前倾混一半） */
  mask?: 'full' | 'upper';
  /** 起手前多久开始混进来、收完后多久混出去（秒），默认 3 帧、8 帧 */
  blendIn?: number;
  blendOut?: number;
  /** 这一招着地（写了 ground）而底下是腾空的疾跑（ground 0、loc 的 z 含髋的起伏）时，脚底按权重挪回这一点（一般是同一处的地面） */
  groundLoc?: readonly number[];
};
/** 把一招盖到底下的姿势上：权重在起手前 blendIn 里从 0 升到 1，收完后 blendOut 里落回 0。yaw 不盖（转身走 root.spin） */
export const applyMove = (base: FigurePose, m: Move, t: number, o: ApplyOpts = {}): FigurePose => {
  const blendIn = o.blendIn ?? f(3);
  const blendOut = o.blendOut ?? f(8);
  const w = smoothstep01(clamp01((t - (m.t0 - blendIn)) / Math.max(1e-6, blendIn))) * (1 - smoothstep01(clamp01((t - m.end) / Math.max(1e-6, blendOut))));
  if (w <= 0) return base;
  const { track, written } = compiled(m);
  const j = track(t) as Record<string, number>;
  const out = { ...base } as Record<string, unknown>;
  const upperOnly = o.mask === 'upper';
  for (const name of written) {
    if (name === 'yaw') continue;
    if (upperOnly && !(UPPER as readonly string[]).includes(name) && name !== 'pitch') continue;
    const wj = upperOnly && name === 'pitch' ? w * 0.5 : w;
    const b = (base as unknown as Record<string, number | undefined>)[name] ?? (restJoints as unknown as Record<string, number | undefined>)[name] ?? 0;
    // 前倾可能转过整圈（滚翻、后空翻），混进混出时取离底下最近的那一圈，不倒着转回去
    out[name] = lerp(b, name === 'pitch' ? nearAngle(b, j[name]!) : j[name]!, wj);
  }
  if (o.groundLoc && written.has('ground')) out.loc = base.loc.map((v, i) => lerp(v, o.groundLoc![i] ?? v, w));
  return out as FigurePose;
};

/** 招式在 t 秒盖到底下的权（0～1），同 applyMove */
export const moveWeight = (m: Move, t: number, o: ApplyOpts = {}) => {
  const blendIn = o.blendIn ?? f(3);
  const blendOut = o.blendOut ?? f(8);
  return smoothstep01(clamp01((t - (m.t0 - blendIn)) / Math.max(1e-6, blendIn))) * (1 - smoothstep01(clamp01((t - m.end) / Math.max(1e-6, blendOut))));
};

/** t 秒是不是在这一招要按最低处贴地的那一段里（Move.settle） */
export const settles = (m: Move, t: number) => !!m.settle && t >= m.settle[0] && t <= m.settle[1];

/** 招式自带的位移在 t 秒（没写 root 的是 0） */
export const rootAt = (m: Move, t: number): RootOffset => m.root?.(t) ?? ROOT0;
/** 起手位置 anchor、起手朝向 yaw0 的人，按招式自带的位移挪到哪、朝哪（编排的轨迹另算时不用这个） */
export const placeByRoot = (m: Move, t: number, anchor: V3, yaw0: number): { loc: V3; yaw: number; bank: number } => {
  const r = rootAt(m, t);
  const a = (yaw0 * Math.PI) / 180;
  // 面朝 +Y、yaw 正 = 往左转：前 = (−sin, cos)，右 = (cos, sin)
  const fwd: [number, number] = [-Math.sin(a), Math.cos(a)];
  const right: [number, number] = [Math.cos(a), Math.sin(a)];
  return { loc: [anchor[0] + fwd[0] * r.fwd + right[0] * r.side, anchor[1] + fwd[1] * r.fwd + right[1] * r.side, anchor[2] + r.up], yaw: yaw0 + r.spin, bank: r.bank ?? 0 };
};

/** 按关键点 [秒, 值] 分段插的标量轨（招式里位移、拉弓、兵器角用）；ease 默认 inOut，每段可在点上写第三个数：0 线性、1 inOut、2 out（快进慢停）、3 in */
export const scalarTrack = (pts: readonly (readonly [number, number, number?])[]) => (t: number): number => {
  if (t <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    const [t1, v1, e = 1] = pts[i]!;
    if (t <= t1) {
      const [t0, v0] = pts[i - 1]!;
      const x = clamp01((t - t0) / Math.max(1e-9, t1 - t0));
      const k = e === 0 ? x : e === 2 ? 1 - (1 - x) * (1 - x) : e === 3 ? x * x : smoothstep01(x);
      return lerp(v0, v1, k);
    }
  }
  return pts[pts.length - 1]![1];
};

/** 一段一段的兵器方向（刀、杖）：关键点 [秒, angle, side]，角度照写的数插（往哪边绕就写成连续的数，如 300 → 420），段间 inOut；出手那段线性就在点上第四个数给 0 */
export const aimTrack = (pts: readonly (readonly [number, number, number, number?])[]) => {
  const angle = scalarTrack(pts.map(([t, a, , e]) => [t, a, e] as const));
  const side = scalarTrack(pts.map(([t, , s, e]) => [t, s, e] as const));
  return (t: number) => ({ angle: angle(t), side: side(t) });
};
