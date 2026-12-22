// 生物的「戏」：每只写一张「第几拍到什么姿势」的表，一只一个样，摆动退到底下（用户 12-22「每个生物都有各自的动作，不只是跟随音乐单纯摇摆」）。
// 拍从这一镜的第 1 拍数起，可带小数（2.5 = 第 2 拍后的反拍）。到位前先往反方向收一下，正拍上打到位，冲过头一点再收住，四拍一段不循环。
// perform 摆姿势；stride 走路，脚踩在地上不滑，轮到它才抬起来往前迈；waddle 是没腿的一步一挪；leap 蹦跳，起跳前压扁，落地再压扁。
import { clamp01, deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { beatsAt } from '../手书/节拍.ts';

/** 全片秒 → 这一镜的第几拍，start 是这一镜第 1 拍的全片秒 */
export const beatIn = (film: number, start: number) => beatsAt(film) - beatsAt(start) + 1;

export type How = {
  /** 提前几拍起动，默认 0.34 */
  lead?: number;
  /** 到位前往反方向收几成，默认 0.14 */
  wind?: number;
  /** 冲过头几成，默认 0.2 */
  over?: number;
  /** 慢慢挪到位：不蓄力、不冲过头 */
  soft?: boolean;
};
/** 一行：第几拍、到什么姿势（没写的量不动）、怎么到 */
export type Cue<P> = readonly [beat: number, pose: Partial<P>, how?: How];
type Mark = { at: number; value: number; how: How };

/** 一个量从一格走到下一格走了几成：先往回收，再越来越快地打过去 */
const whip = (u: number, { wind = 0.14, soft = false }: How) => (soft ? smoothstep(0, 1, u) : u < 0.4 ? -wind * Math.sin((Math.PI * u) / 0.4) : ((u - 0.4) / 0.6) ** 2);
const track = (start: number, marks: readonly Mark[], beat: number) => {
  let i = 0;
  while (i < marks.length && marks[i]!.at <= beat) i++;
  const last = marks[i - 1], next = marks[i], here = last?.value ?? start;
  let out = here;
  if (last && !last.how.soft) {
    const since = beat - last.at;
    out += (here - (marks[i - 2]?.value ?? start)) * (last.how.over ?? 0.2) * Math.exp(-5.5 * since) * Math.sin(9.5 * since);
  }
  if (next) {
    const lead = Math.min(next.how.lead ?? 0.34, last ? next.at - last.at : Infinity);
    out += (next.value - here) * whip(clamp01((beat - next.at) / lead + 1), next.how);
  }
  return out;
};
/** 照表摆姿势。每个量各走各的，只看写了它的那几行 */
export const perform = <P extends Record<string, number>>(rest: P, cues: readonly Cue<P>[], beat: number): P =>
  Object.fromEntries(
    Object.entries(rest).map(([name, start]) => {
      const marks = cues.flatMap(([at, pose, how = {}]): Mark[] => (pose[name] === undefined ? [] : [{ at, value: pose[name], how }]));
      return [name, track(start, marks, beat)];
    }),
  ) as P;

/** 落脚表：第几拍落地，这一步走完身子离起点几米。两组脚轮着迈，第一行是第一组 */
export type Steps = readonly (readonly [beat: number, ahead: number])[];
export type Foot = { /** 踩在离起点几米的地方 */ at: number; /** 抬起来多高 0～1，踩着是 0 */ lift: number };
export type Gait = { /** 身子离起点几米 */ ahead: number; feet: readonly [Foot, Foot] };
/** swing：一步在空中多少拍 */
export const stride = (steps: Steps, beat: number, swing = 0.42): Gait => {
  const reach = (k: number) => (k < 0 ? 0 : (steps[Math.min(k, steps.length - 1)]?.[1] ?? 0));
  const done = (k: number) => clamp01((beat - steps[k]![0]) / Math.min(swing, k ? steps[k]![0] - steps[k - 1]![0] : swing) + 1);
  const foot = (pair: 0 | 1): Foot => {
    let at = 0;
    for (let k = pair; k < steps.length; k += 2) {
      // 落在这一脚踩着的那段时间里身子走过的正中间，往后蹬和往前够一样远
      const u = done(k), land = (reach(k) + reach(k + 1)) / 2;
      if (u <= 0) break;
      if (u < 1) return { at: lerp(at, land, smoothstep(0, 1, u)), lift: Math.sin(Math.PI * u) };
      at = land;
    }
    return { at, lift: 0 };
  };
  return { ahead: steps.reduce((sum, _, k) => sum + (reach(k) - reach(k - 1)) * smoothstep(0, 1, done(k)), 0), feet: [foot(0), foot(1)] };
};

/** 没有腿的走法：像挪衣柜，一次踮着一边的底角转过去。steps 是每一下转到位的拍子，half 是底座半宽（米），turn 是左右各转几度 */
export const waddle = (steps: readonly number[], beat: number, half: number, turn = 26) => {
  const lean = (k: number) => (k % 2 ? turn : -turn);
  let [x, y, yaw, rock] = [0, 0, lean(0), 0];
  steps.forEach((at, k) => {
    const u = clamp01((beat - at) / 0.5 + 1);
    if (u <= 0) return;
    // 踩着的那个角不动，身子绕它转
    const side = k % 2 ? -1 : 1, from = rad(lean(k)), to = lerp(from, rad(lean(k + 1)), smoothstep(0, 1, u));
    x += side * half * (Math.cos(from) - Math.cos(to));
    y += side * half * (Math.sin(from) - Math.sin(to));
    yaw = deg(to);
    rock = side * Math.sin(Math.PI * u);
  });
  return { x, y, yaw, /** 往踩着的那边歪 −1～1 */ rock };
};

/** 蹦跳表：第几拍起跳、第几拍落地、往前几米、跳多高（米） */
export type Leaps = readonly (readonly [up: number, down: number, ahead: number, height: number])[];
export type Flight = { ahead: number; height: number; /** 这一跳走了几成，在地上是 0 */ air: number; /** 竖向压扁（负）或拉长 */ squash: number };
export const leap = (leaps: Leaps, beat: number): Flight => {
  const out = { ahead: 0, height: 0, air: 0, squash: 0 };
  for (const [up, down, ahead, height] of leaps) {
    if (beat < up) {
      // 起跳前蹲下去，越蹲越低
      out.squash -= 0.34 * smoothstep(up - 0.36, up - 0.04, beat) * (1 - smoothstep(up - 0.04, up, beat));
      break;
    }
    const u = clamp01((beat - up) / (down - up));
    out.ahead += ahead * u;
    if (u < 1) {
      out.air = u;
      out.height = 4 * height * u * (1 - u);
      out.squash += 0.26 * Math.abs(Math.cos(Math.PI * u)) * smoothstep(0, 0.12, u);
      break;
    }
    const since = beat - down;
    out.squash -= 0.4 * Math.exp(-6 * since) * Math.cos(9 * since);
  }
  return out;
};
