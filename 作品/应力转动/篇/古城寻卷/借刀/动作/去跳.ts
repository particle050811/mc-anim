// 姿势去突跳（用户 12-05：关节角速度突跳、姿势一帧闪过去也算不自然，anim verify pose 查出来几百处）：关键帧挨得太近、snap 缓动一帧走完八成、几段姿势函数硬接，
// 关节一帧跳几十度。这里把人的关节角在前后 3 帧（1/60 秒一帧，按动作秒取）里按高斯（σ 1.2 帧）取平均：一帧跳过去的变成三四帧转过去，慢的动作几乎不变。纯函数。
// 只动关节角：位置、朝向（yaw）、着地（ground）、竖向压缩不动，走位、落地时刻、转身都不变。
// 哪些时刻要原样由调用方给（smoothWeight 的时段，见 戏/全场.ts）：那些时刻前后 6 帧不平滑、再往外 4 帧淡进来。接触帧要原样：Linker「接触帧直接进定格，
//   自动平滑会把接触糊成漂移」；刀砍那几下原样，各段按原姿势算的斩击弧（strikeArc）才对得上刀。
// 前后 3 帧里有一帧藏着（传送走、钻地）的不平滑。腿不平滑：落脚、蹬地是按这一帧的腿摆的（不少跑法 ground 填 0、自己算脚底），
//   腿一平滑小腿就插进地（碰撞体检量过，落脚那帧插进去 0.1～0.25 格）；前后 3 帧里有一帧脚撑着地（ground > 0）时前倾也不平滑。
// 分段拼起来的姿势函数（起跳、炸飞、落地各换一段）在接缝处一帧换姿势，由各段戏自己用 easeSeams 在接缝一侧缓过去（连腿），不靠这里的平滑。
import type { FigurePose } from '@库/角色/骨架姿势.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { nearAngle } from './关键帧.ts';

const STEP = 1 / 60;
const SIGMA = 1.2;
const KERNEL = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ k, w: Math.exp(-(k * k) / (2 * SIGMA * SIGMA)) }));
const KERNEL_SUM = KERNEL.reduce((s, x) => s + x.w, 0);
const JOINTS = ['pitch', 'headPitch', 'headYaw', 'legR', 'legL', 'armR', 'armRRoll', 'armL', 'armLRoll', 'kneeR', 'kneeL', 'elbowR', 'elbowL', 'twist', 'legRRoll', 'legLRoll', 'legRYaw', 'legLYaw', 'armRYaw', 'armLYaw'] as const satisfies readonly (keyof FigurePose)[];
const LEGS: ReadonlySet<string> = new Set(['legR', 'legL', 'kneeR', 'kneeL', 'legRRoll', 'legLRoll', 'legRYaw', 'legLYaw']);
/** 出刀那一刻前后多少秒原样、再往外多少秒淡进来 */
const HOLD = 6 / 60, FADE = 4 / 60;

/** 平滑的权（0 = 原样，1 = 全平滑）：这些时段（动作秒，[起, 止]；打中那一刻起止相同）前后 HOLD 以内原样，再往外 FADE 里淡进来 */
export const smoothWeight = (guard: readonly (readonly [number, number])[]) => (a: number) => {
  let w = 1;
  for (const [t0, t1] of guard) w = Math.min(w, smoothstep01((Math.max(t0 - a, a - t1, 0) - HOLD) / FADE));
  return w;
};

/** 一处接缝：分段拼起来的姿势函数（if (a < T) return 甲; return 乙）在动作秒 t 换一段。
 *  before：缓在接缝前，lead 秒前缓完、之后定在接缝后那一帧（落地：腾空时腿先摆成着地那一帧，脚离地还远时就摆好，着地以后照原样）；
 *  不给缓在接缝后（起跳、炸飞、挨打：从接缝前那一帧缓进去）。yaw：朝向也跟着缓（炸飞那一刻朝向一下转过去、脚还在地上时，不缓脚就在地上拧着滑）。dur 秒，不给用 easeSeams 的默认 */
export type Seam = { t: number; before?: boolean; lead?: number; dur?: number; yaw?: boolean };
/**
 * 分段的姿势函数在接缝处一帧换姿势（姿势体检：一帧腿甩 90°、胳膊甩 120°，用户 12-05 要像真人）：关节角（连腿）在接缝一侧 dur 秒里按 smoothstep
 * 从接缝另一侧那一帧缓过去。位置照这一刻原样，只把两段在接缝上差的那一点（疾跑的脚底按髋起伏算、站着的贴地，差零点几格）跟着缓掉；着地（ground）、
 * 竖向压缩照这一刻原样：腾空那一侧照旧腾空，炸飞那一帧脚就离地、落地那一帧才着地（着地跟着缓，脚在落地前就贴地，跟着身子滑）。
 * 走位、起跳落地、炸开的时刻都不变。接缝前后有藏着的不缓。两处接缝挨着、窗口叠着时，后一处在前一处缓过的样子上接着缓
 */
export const easeSeams = <S extends { pose: FigurePose; hidden?: boolean }>(at: (a: number) => S, seams: readonly Seam[], dur = 5 / 60) => {
  const list = [...seams].sort((x, y) => x.t - y.t);
  // 缓过前 n 处接缝的样子：每一处在前几处缓过的样子上接着缓（窗口叠着时不跳）
  const upTo = (n: number, a: number): S => {
    if (n === 0) return at(a);
    const s = list[n - 1]!;
    const st = upTo(n - 1, a);
    const d = s.dur ?? dur, lead = s.before ? (s.lead ?? 0) : 0;
    if (st.hidden || (s.before ? a < s.t - lead - d || a >= s.t : a < s.t || a >= s.t + d)) return st;
    const prev = upTo(n - 1, s.t - 1e-6), next = upTo(n - 1, s.t + 1e-6);
    if (prev.hidden || next.hidden) return st;
    const w = smoothstep01(Math.min(1, s.before ? (a - s.t + lead + d) / d : (a - s.t) / d));
    const [from, to] = s.before ? [st.pose, next.pose] : [prev.pose, st.pose];
    const pose = { ...st.pose } as Record<string, unknown>;
    const names = s.yaw ? [...JOINTS, 'yaw' as const] : JOINTS;
    for (const name of names) {
      const x = from[name] ?? 0, y = to[name] ?? 0;
      pose[name] = name === 'pitch' || name === 'yaw' ? y + (nearAngle(y, x) - y) * (1 - w) : x + (y - x) * w;
    }
    const gap = prev.pose.loc.map((v, j) => v - next.pose.loc[j]!);
    pose.loc = st.pose.loc.map((v, j) => v + gap[j]! * (s.before ? -w : 1 - w));
    return { ...st, pose: pose as FigurePose };
  };
  return (a: number): S => upTo(list.length, a);
};

/** 人在动作秒 a 的状态，关节角按前后 3 帧平滑（weight 0～1） */
export const smoothedState = <S extends { pose: FigurePose; hidden?: boolean }>(at: (a: number) => S, a: number, weight: number): S => {
  const st = at(a);
  if (st.hidden || weight <= 0) return st;
  const samples = KERNEL.map(({ k, w }) => ({ s: k === 0 ? st : at(a + k * STEP), w }));
  if (samples.some((x) => x.s.hidden)) return st;
  const pose = { ...st.pose } as Record<string, unknown>;
  const planted = samples.some((x) => (x.s.pose.ground ?? 1) > 0);
  for (const name of JOINTS) {
    if (LEGS.has(name) || (planted && name === 'pitch')) continue;
    const c = st.pose[name] ?? 0;
    let sum = 0;
    // 前倾翻过整圈（翻跟头）：取离这一帧最近的那一圈再平均
    for (const x of samples) sum += x.w * (name === 'pitch' ? nearAngle(c, x.s.pose.pitch) : (x.s.pose[name] ?? 0));
    pose[name] = c + (sum / KERNEL_SUM - c) * weight;
  }
  return { ...st, pose: pose as FigurePose };
};
