// 用流光带拼的几样现成的（纯函数）：长直的斩线、大圆弧刀光、跑起来拖的两缕细光。给场里的秒，返回这一刻的带子，直接放进 ribbons。颜色照 颜色.ts，不给就是酒狐的冷白和蓝。
// 照参考片（可灵那条 26～30 秒）砍中那几帧：一条直线穿过整个画面，一道大圆弧扫过去，边上跟着几缕细的，烧掉的时候从尾巴往头散。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { vBasis, vCross, vMad, vNorm } from '@库/特效/向量.ts';
import type { Ribbon } from './流光项.ts';
import { hues, type Hue } from './颜色.ts';

export { hues, type Hue };

export type CutLine = {
  /** 砍中的时刻、砍在哪、往哪个方向 */
  sec: number;
  at: V3;
  dir: V3;
  /** 从砍中的点往两头各多长（格）；要穿过整个画面就往长了给 */
  reach?: number;
  /** 半宽（格） */
  width?: number;
  /** 主的一条和跟着的几条细的；都不给就是酒狐的：冷白一条，细的蓝。只给 hue 就全用它 */
  hue?: Hue;
  thin?: Hue;
  /** 亮多久（秒） */
  life?: number;
  seed?: number;
};
/** 长直的斩线：一两帧从这头划到那头，亮住，再变细、从起手那头散掉。旁边跟着几条细的 */
export const cutLine = ({ sec, at, dir, reach = 16, width = 0.2, hue, thin = hue ?? hues.blue, life = 0.42, seed = Math.round(sec * 97) }: CutLine, t: number): Ribbon[] => {
  const age = t - sec + 0.035, u = age / life;
  if (u <= 0 || u >= 1) return [];
  const d = vNorm(dir), [side, up] = vBasis(d), rand = mulberry32(seed), head = easeOutCubic(age / 0.06), fade = 1 - easeInQuad(u);
  const line = (w: number, off: V3, from: number, to: number, alpha: number, k: number): Ribbon => {
    const a = vMad(vMad(at, off, 1), d, lerp(-reach, reach, from)), b = vMad(vMad(at, off, 1), d, lerp(-reach, reach, lerp(from, to, head)));
    return { path: [a, b], width: w * (0.25 + 0.75 * fade), look: 'beam', ...(hue ?? hues.white), alpha, seed: seed + k, burn: clamp01((u - 0.45) / 0.6) };
  };
  const out = [line(width, [0, 0, 0], 0, 1, Math.min(1, fade * 1.6), 0)];
  for (let i = 1; i <= 4; i++) {
    const r = width * (1.1 + 2.4 * rand()), a = rand() * Math.PI * 2, from = rand() * 0.45;
    out.push({ ...line(width * (0.12 + 0.14 * rand()), [0, 1, 2].map((k) => (side[k]! * Math.cos(a) + up[k]! * Math.sin(a)) * r) as V3, from, from + 0.35 + 0.3 * rand(), fade * 0.8, i), ...thin, core: thin.body, glow: 0.5 });
  }
  return out;
};

export type CutArc = {
  /** 扫到一半（最亮）的时刻 */
  sec: number;
  center: V3;
  /** 圆弧从哪个方向起、绕哪根轴转、转多少度 */
  from: V3;
  axis: V3;
  sweepDeg: number;
  radius: number;
  /** 最宽处的半宽（格），默认半径的 0.17 */
  width?: number;
  /** 都不给就是酒狐的：冷白的弧、蓝的尾巴 */
  hue?: Hue;
  /** 尾巴换一套颜色；给了 hue 又不给它就一色 */
  tail?: Hue;
  /** 扫过去用几秒、扫完再亮多久 */
  swing?: number;
  linger?: number;
  seed?: number;
};
/** 大圆弧刀光：头扫过去，后面拖着整段弧，扫完从尾巴往头烧掉；里外各跟几缕细的 */
export const cutArc = ({ sec, center, from, axis, sweepDeg, radius, width = radius * 0.17, hue: own, tail = own ? undefined : hues.blue, swing = 0.16, linger = 0.3, seed = Math.round(sec * 89) }: CutArc, t: number): Ribbon[] => {
  const age = t - sec + swing / 2, hue = own ?? hues.white;
  if (age <= 0 || age >= swing + linger) return [];
  const n = vNorm(axis), e1 = vNorm(vMad(from, n, -(from[0] * n[0] + from[1] * n[1] + from[2] * n[2]))), e2 = vCross(n, e1), rand = mulberry32(seed);
  const head = easeOutCubic(age / swing), gone = clamp01((age - swing * 0.8) / linger), sweep = (sweepDeg * Math.PI) / 180;
  const arc = (r: number, w: number, a0: number, a1: number, alpha: number, k: number, colors: Hue, look: Ribbon['look'] = 'blade'): Ribbon[] => {
    const to = Math.min(a1, head);
    if (to - a0 < 0.02) return [];
    const points = Math.max(6, Math.ceil((to - a0) * sweepDeg / 7));
    return [{ path: Array.from({ length: points + 1 }, (_, i): V3 => { const a = sweep * lerp(a0, to, i / points); return vMad(vMad(center, e1, r * Math.cos(a)), e2, r * Math.sin(a)); }), width: w * (1 - 0.45 * gone), look, ...colors, alpha: alpha * (1 - gone ** 3), seed: seed + k, burn: gone * 0.95 }];
  };
  const out = arc(radius, width, 0, 1, 1, 0, hue);
  if (tail) out.push(...arc(radius * 1.01, width * 0.75, 0, 0.55, 0.9, 1, tail));
  for (let i = 0; i < 6; i++) {
    const a0 = rand() * 0.6, k = i % 2 ? 1 + (width / radius) * (0.9 + 0.8 * rand()) : 1 - (width / radius) * (0.9 + 1.1 * rand());
    out.push(...arc(radius * k, width * (0.08 + 0.14 * rand()), a0, a0 + 0.2 + 0.3 * rand(), 0.85, i + 2, hue, 'wind'));
  }
  return out;
};

export type Stream = {
  /** 人在哪（脚底）：过去 lag 秒的路就是这道流光 */
  at: (sec: number) => V3;
  /** 拖多长（秒），默认 0.3 */
  lag?: number;
  /** 半宽（格），默认 0.62；离地多高算中心，默认 1 */
  width?: number;
  height?: number;
  hue?: Hue;
  /** 两边各跟一道刀的颜色 */
  right?: Hue;
  left?: Hue;
  alpha?: number;
  /** 不跨过瞬移的时刻往回找 */
  cuts?: readonly number[];
  seed?: number;
};
/** 人跑成一道流光：中间一道青绿的，头是一团白热，两边各跟一缕刀的颜色。人缩得再快也得认得出，头上那团在她前面的一截会淡掉 */
export const dashStream = ({ at, lag = 0.3, width = 0.62, height = 1, hue = hues.jade, right = hues.red, left = hues.blue, alpha = 1, cuts = [], seed = 7 }: Stream, t: number): Ribbon[] => {
  const since = cuts.reduce((s, c) => (c <= t && c > s ? c : s), t - lag), steps = 26, times = Array.from({ length: steps + 1 }, (_, i) => lerp(since, t, i / steps));
  const spine = times.map((s): V3 => { const p = at(s); return [p[0], p[1], p[2] + height]; });
  const across = spine.map((p, i): V3 => { const a = spine[Math.max(0, i - 1)]!, b = spine[Math.min(steps, i + 1)]!; return vNorm(vCross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [0, 0, 1]), [1, 0, 0]); });
  const beside = (side: number, up: number, tight: number) => spine.map((p, i): V3 => { const k = 1 - tight * (i / steps) ** 3; return vMad([p[0], p[1], p[2] + up * k], across[i]!, side * k); });
  /** 旁边跟着的几缕两头都收尖：头平切着断在半路，像贴上去的纸条 */
  const thin = (path: readonly V3[], w: number) => path.map((_, i) => { const u = i / (path.length - 1); return w * (0.1 + 0.9 * u ** 0.85) * (1 - 0.92 * smoothstep(0.72, 1, u)); });
  const strand = (path: readonly V3[], w: number) => ({ path, width: thin(path, w), look: 'comet' as const });
  // 头上那团罩着人，挡在她前面的淡掉，人还认得出
  const veil = { at: spine[steps]!, radius: 1.1, keep: 0.4 };
  return [
    { path: spine, width, look: 'comet', ...hue, alpha, seed, veil },
    { ...strand(beside(width * 0.95, 0.12, 0.35), width * 0.34), ...right, alpha: alpha * 0.9, seed: seed + 1, flow: 22 },
    { ...strand(beside(-width * 0.95, -0.1, 0.35), width * 0.3), ...left, alpha: alpha * 0.9, seed: seed + 2, flow: 22 },
    { ...strand(beside(width * 1.3, -0.35, 0.5).slice(4, -3), width * 0.12), ...right, core: right.body, alpha: alpha * 0.8, seed: seed + 3, flow: 26 },
    { ...strand(beside(-width * 1.25, 0.4, 0.5).slice(6, -4), width * 0.11), ...hue, core: hue.body, alpha: alpha * 0.8, seed: seed + 4, flow: 26 },
  ];
};

export type Strands = {
  /** 人在哪（脚底）：过去 lag 秒的路就是这两缕光 */
  at: (sec: number) => V3;
  /** 拖多长（秒），默认 0.36 */
  lag?: number;
  /** 主的一缕半宽（格），默认 0.13；大远景里人小，给到 0.3 左右才看得见 */
  width?: number;
  /** 离地多高、绕着它松开多少（格），默认 1.05、0.42 */
  height?: number;
  loose?: number;
  alpha?: number;
  /** 不跨过瞬移的时刻往回找 */
  cuts?: readonly number[];
  seed?: number;
};
/** 头离人几秒：贴着后背起，不横在她身前 */
const behind = 0.02;
/** 酒狐跑起来拖的两缕细光：一缕冷白、一缕蓝，在身后松松地绞着，越往后越细，另跟着几根头发丝。人整个露在外面，脸不染色。绞成什么样钉在路上，不跟着人滑 */
export const dashStrands = ({ at, lag = 0.36, width = 0.13, height = 1.05, loose = 0.42, alpha = 1, cuts = [], seed = 7 }: Strands, t: number): Ribbon[] => {
  const since = cuts.reduce((s, c) => (c <= t && c > s ? c : s), t - lag), steps = 30, head = Math.max(since, t - behind), times = Array.from({ length: steps + 1 }, (_, i) => lerp(since, head, i / steps)), spots = times.map(at), rand = mulberry32(seed);
  const ways = spots.map((p, i): V3 => { const a = spots[Math.max(0, i - 1)]!, b = spots[Math.min(steps, i + 1)]!; return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; });
  const strand = (hue: Hue, wide: number, turn: number, r: number, speed: number, from: number, strength: number, k: number): Ribbon => {
    const path = spots.map((p, i): V3 => {
      // 头上贴着身子两侧，往后松开
      const u = i / steps, d = vNorm(ways[i]!, [1, 0, 0]), side = vNorm(vCross(d, [0, 0, 1]), [1, 0, 0]), a = turn + speed * times[i]!, open = r * lerp(1, 0.62, smoothstep(0.6, 1, u));
      return vMad(vMad([p[0], p[1], p[2] + height], side, open * Math.cos(a)), [0, 0, 1], 0.8 * open * Math.sin(a));
    }).slice(Math.round(from * steps));
    return { path, width: path.map((_, i) => { const u = i / (path.length - 1); return wide * (0.05 + 0.95 * u ** 0.75) * (1 - 0.8 * smoothstep(0.8, 1, u)); }), look: 'comet', ...hue, alpha: alpha * strength, seed: seed + k, flow: 20, glow: 0.7 };
  };
  const { white, blue } = hues;
  return [
    strand(white, width, 0, loose, 8, 0, 1, 0), strand(blue, width * 0.9, Math.PI, loose, 8, 0, 1, 1),
    ...[white, blue, blue].map((hue, i): Ribbon => ({ ...strand(hue, width * lerp(0.16, 0.28, rand()), rand() * 6.28, loose * lerp(1.1, 1.7, rand()), lerp(5, 10, rand()), 0.1 + 0.3 * rand(), 0.75, i + 2), core: hue.body })),
  ];
};
