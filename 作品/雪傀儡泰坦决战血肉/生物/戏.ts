// 生物的「戏」：每只写一张「第几拍到什么姿势」的表，一只一个样，摆动退到底下（用户 12-22「每个生物都有各自的动作，不只是跟随音乐单纯摇摆」）。
// 拍从这一镜的第 1 拍数起，可带小数（2.5 = 第 2 拍后的反拍）。姿势一个接一个走过去，上一个还没收完下一个就起步，中间不停；甩到位再定住等下一拍，看着是卡顿（用户 12-22）。
// perform 摆姿势；stride 走路，脚踩在地上不滑，轮到它才抬起来往前迈；waddle 是没腿的一步一挪；leap 蹦跳，起跳前压扁，落地再压扁。
import { clamp01, deg, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { beatsAt } from '../手书/节拍.ts';

/** 全片秒 → 这一镜的第几拍，start 是这一镜第 1 拍的全片秒 */
export const beatIn = (film: number, start: number) => beatsAt(film) - beatsAt(start) + 1;

export type How = {
  /** 这一段走几拍。不写就从上一个姿势起一直走过来 */
  lead?: number;
  /** 起手压着多少再放出去，默认 0.1 */
  wind?: number;
  /** 到位后顺势多走几成再回来，默认 0.1 */
  over?: number;
  /** 两头一样缓，到位就停 */
  soft?: boolean;
};
/** 一行：第几拍、到什么姿势（没写的量不动）、怎么到 */
export type Cue<P> = readonly [beat: number, pose: Partial<P>, how?: How];
type Mark = { at: number; /** 比上一个姿势多走多少 */ by: number; lead: number; how: How };

/** 一个量这一段走了几成：慢慢起步，临到位还带着一点速度，顺着冲过头一点再回来，速度前后接得上 */
const flow = (since: number, { lead, how: { wind = 0.1, over = 0.1, soft = false } }: Mark) => {
  if (since >= 0) return soft ? 1 : 1 + over * Math.exp(-3.5 * since) * Math.sin(6 * since);
  const u = clamp01(since / lead + 1), even = smoothstep(0, 1, u);
  return soft ? even : 0.7 * even + 0.3 * u * u - 28.9 * wind * u * u * (1 - u) ** 3;
};
/** 照表摆姿势。每个量各走各的，只看写了它的那几行 */
export const perform = <P extends Record<string, number>>(rest: P, cues: readonly Cue<P>[], beat: number): P =>
  Object.fromEntries(
    Object.entries(rest).map(([name, start]) => {
      const marks: Mark[] = [];
      let [here, before] = [start, Number.NaN];
      for (const [at, pose, how = {}] of cues) {
        const value = pose[name];
        if (value === undefined) continue;
        // 比两个姿势隔的时间多走两成，和上一段叠在一起；隔得远的最多走一拍出头，前面垫着的摆动还在动
        const room = Number.isNaN(before) ? Infinity : 1.2 * (at - before);
        marks.push({ at, by: value - here, lead: Math.min(how.lead ?? 1.1, room), how });
        [here, before] = [value, at];
      }
      return [name, marks.reduce((sum, mark) => sum + mark.by * flow(beat - mark.at, mark), start)];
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
  // 脚一步一步抬，身子一直在往前走，落脚时只慢一点
  const body = (k: number) => {
    const u = clamp01((beat - steps[k]![0]) / (k ? steps[k]![0] - steps[k - 1]![0] : swing * 2) + 1);
    return 0.55 * u + 0.45 * smoothstep(0, 1, u);
  };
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
  return { ahead: steps.reduce((sum, _, k) => sum + (reach(k) - reach(k - 1)) * body(k), 0), feet: [foot(0), foot(1)] };
};

/** 没有腿的走法：像挪衣柜，一次踮着一边的底角转过去。steps 是每一下转到位的拍子，half 是底座半宽（米），turn 是左右各转几度 */
export const waddle = (steps: readonly number[], beat: number, half: number, turn = 26) => {
  const lean = (k: number) => (k % 2 ? turn : -turn);
  let [x, y, yaw, rock] = [0, 0, lean(0), 0];
  steps.forEach((at, k) => {
    const u = clamp01((beat - at) / Math.min(1, k ? at - steps[k - 1]! : 0.8) + 1);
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
      out.squash -= 0.3 * smoothstep(up - 0.5, up - 0.1, beat) * (1 - smoothstep(up - 0.1, up, beat));
      break;
    }
    const u = clamp01((beat - up) / (down - up));
    out.ahead += ahead * u;
    if (u < 1) {
      out.air = u;
      out.height = 4 * height * u * (1 - u);
      out.squash += 0.22 * Math.abs(Math.cos(Math.PI * u)) * smoothstep(0, 0.2, u) * (1 - smoothstep(0.8, 1, u));
      break;
    }
    const since = beat - down;
    out.squash -= 0.55 * Math.exp(-6 * since) * Math.sin(11 * since);
  }
  return out;
};
