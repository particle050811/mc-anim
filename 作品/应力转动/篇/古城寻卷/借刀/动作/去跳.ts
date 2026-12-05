// 姿势去突跳（用户 12-05：关节角速度突跳、姿势一帧闪过去也算不自然，anim verify pose 查出来几百处）：关键帧挨得太近、snap 缓动一帧走完八成、几段姿势函数硬接，
// 关节一帧跳几十度。这里把人的关节角在前后 3 帧（1/60 秒一帧，按动作秒取）里按高斯（σ 1.2 帧）取平均：一帧跳过去的变成三四帧转过去，慢的动作几乎不变。纯函数。
// 只动关节角：位置、朝向（yaw）、着地（ground）、竖向压缩不动，走位、落地时刻、转身都不变。
// 哪些时刻要原样由调用方给（smoothWeight 的时段，见 戏/全场.ts）：那些时刻前后 6 帧不平滑、再往外 4 帧淡进来。接触帧要原样：Linker「接触帧直接进定格，
//   自动平滑会把接触糊成漂移」；刀砍那几下原样，各段按原姿势算的斩击弧（strikeArc）才对得上刀。
// 前后 3 帧里有一帧藏着（传送走、钻地）的不平滑。腿不平滑：落脚、蹬地是按这一帧的腿摆的（不少跑法 ground 填 0、自己算脚底），
//   腿一平滑小腿就插进地（碰撞体检量过，落脚那帧插进去 0.1～0.25 格）；前后 3 帧里有一帧脚撑着地（ground > 0）时前倾也不平滑。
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
