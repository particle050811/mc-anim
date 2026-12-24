// 慢放（纯函数）：一只只管一小段的钟。这一小段里动作走慢，头发、尾巴、花瓣、火星、歌照走真的时间。全片只有三处用它，各不超过半秒。
// 用法：走位、姿势都按「动作的秒」写，交出去的时候套一下——
//   const slow = slowMotion({ from: b(5, 3.3), slowest: b(6, 0), to: b(6, 0.4) });      三个都是场里的秒
//   const hit = slow.act(b(6, 1));                                                     打中那一刻折成动作的秒，别的关键点都从它往前数
//   fox.at = slow.play(moveTrack([...]))，fox.poses = slow.poses(段头, 段尾, [...])，her.moves = slow.keys([...])
// 慢放完动作比真的时间晚 late 秒，不追：后面的关键点照样从 slow.act(拍点) 数，自然落在拍上。和 stops 不冲突，那只钟套在外头。
// 怎么进、怎么出照参考片量的：进去先快后缓，出来一路加速，中间没有平台；打中放在 to 前后，人还在加速的时候。
import { clamp01, hermite, lerp } from '@engine/core/数学.ts';
import { foxTrack, type FoxKey } from '../../../角色/酒狐姿势.ts';

export type SlowMotion = {
  /** 开始慢、最慢、回到原速，都是场里的秒。平常进 18 帧、出 10 帧 */
  from: number; slowest: number; to: number;
  /** 最慢的时候走几倍速：0.2～0.25 */
  low?: number;
};
/** 每一头切成几小块算走了多远 */
const pieces = 48;

export const slowMotion = ({ from, slowest, to, low = 0.22 }: SlowMotion) => {
  if (!(from < slowest && slowest < to && low > 0 && low < 1)) throw new Error(`慢放的时刻要从早到晚、倍速在 0 和 1 之间：${from}、${slowest}、${to}，${low}`);
  /** 这一刻走几倍速。按倍数（对数）插值：从 1 降到一半和从一半降到四分之一看着一样快 */
  const rate = (t: number): number => {
    if (t <= from || t >= to) return 1;
    return low ** (t < slowest ? hermite(0, 1, 1, 0, (t - from) / (slowest - from)) : 1 - ((t - slowest) / (to - slowest)) ** 2);
  };
  // 每一小块两头的时刻、走到动作的第几秒
  const edges = Array.from({ length: pieces * 2 + 1 }, (_, i) => (i <= pieces ? lerp(from, slowest, i / pieces) : lerp(slowest, to, i / pieces - 1))), acted = [from];
  for (let i = 1; i < edges.length; i++) { const a = edges[i - 1]!, z = edges[i]!; acted.push(acted[i - 1]! + ((z - a) / 6) * (rate(a) + 4 * rate((a + z) / 2) + rate(z))); }
  const late = to - acted.at(-1)!;
  const inPiece = (i: number, x: number) => { const a = edges[i]!, z = edges[i + 1]!, h = z - a; return hermite(acted[i]!, rate(a) * h, acted[i + 1]!, rate(z) * h, x); };
  const pieceOf = (list: readonly number[], v: number) => { let i = 0, j = list.length - 2; while (i < j) { const m = (i + j + 1) >> 1; if (list[m]! <= v) i = m; else j = m - 1; } return i; };
  /** 场里的秒 → 动作的秒 */
  const act = (t: number): number => {
    if (t <= from) return t;
    if (t >= to) return t - late;
    const i = pieceOf(edges, t);
    return inPiece(i, (t - edges[i]!) / (edges[i + 1]! - edges[i]!));
  };
  /** 动作的秒 → 场里的秒 */
  const real = (a: number): number => {
    if (a <= from) return a;
    if (a >= acted.at(-1)!) return a + late;
    const i = pieceOf(acted, a);
    let [lo, hi] = [0, 1];
    for (let n = 0; n < 40; n++) { const x = (lo + hi) / 2; if (inPiece(i, x) < a) lo = x; else hi = x; }
    return lerp(edges[i]!, edges[i + 1]!, (lo + hi) / 2);
  };
  /** 按动作的秒写的走位、朝向……套成按场里的秒问的 */
  const play = <T,>(f: (a: number) => T) => (t: number): T => f(act(t));
  return {
    rate, act, real, play,
    /** 慢放完动作比真的时间晚几秒 */
    late,
    /** 只慢 k 成的钟：镜头跟着慢一点，但不停 */
    partly: (k: number) => (t: number): number => t + (act(t) - t) * clamp01(k),
    /** 按动作的秒写的一串关键姿态，套成两条交给 fox.poses：中间每一帧都照这只钟走，不只是关键点挪了时刻 */
    poses: (start: number, end: number, keys: readonly FoxKey[]): FoxKey[] => { const pose = play(foxTrack(keys)); return [{ t: start, pose }, { t: end, pose }]; },
    /** 一串带时刻的东西（她的招式、翅膀、表情）只挪时刻：两点之间还是各走各的，慢的那一段里关键点要密一点 */
    keys: <K extends { t: number }>(list: readonly K[]): K[] => list.map((k) => ({ ...k, t: real(k.t) })),
  };
};
export type SlowClock = ReturnType<typeof slowMotion>;
