// 炼狱结界的轨（纯函数）：她把结界套在身上、收到杖尖、甩出去罩住人、扔在原地自己烧、灭掉、又套回来收紧、被一刀切开，写成一串动作；问哪一刻，就给出那一刻结界在哪、多大、多亮、转到哪。
// 线（结界身.tsx）和火（炼狱火.tsx）都从这一个函数取。飞的那段用库里现成的 cagePerformanceStateAt，手感照上一集扔结界那一镜：离手快、到位慢，边飞边涨，到位以后底下一截埋进地里。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { cageEdgeTable, cagePentagon, cageSphereRadius, revelationCageVanilla } from '@库/特效/炼狱结界线.ts';
import { cagePerformanceDefaults, cagePerformanceStateAt } from '@库/特效/炼狱结界演出状态.ts';
import { dustRing, type Puff } from '@库/特效/烟尘计划.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { vCross, vDot, vLen, vMad, vNorm, vRotate, vScale, vSub } from '@库/特效/向量.ts';
import type { Gust } from './花瓣项.ts';
import { cageRise } from './炼狱火项.ts';

/** 平常多大：顶点离中心几格 */
export const cageSize = 5.6;
/** 收在杖尖上时缩成多大一点 */
const beadSize = 0.34;
/** 甩出去飞几秒；攥碎用几秒 */
const flySec = 0.34, crushSec = 0.22;

type Step =
  /** 套在她身上，跟着她走。size 顶点离中心几格（默认 5.6），sec 撑开用几秒（默认 0.5）。给了 from 就是从那么大一圈「啪」地收紧到 size（sec 默认 0.16）。still 是「这一刻已经套着了」：直接就在、不撑开也不响，前一段没写 wear 的时候给这一段打底 */
  | { act: 'wear'; size?: number; sec?: number; from?: number; still?: true }
  /** 收到杖尖：线往里抽，越缩越亮，缩成一点停在杖尖上等着甩（sec 默认 0.36，一拍以内） */
  | { act: 'gather'; sec?: number }
  /** 从杖尖甩出去，罩在 to 上。to 是落点的地面；sec 飞几秒（默认 0.34）；arc 半路往上拱几格（默认 1.6） */
  | { act: 'throw'; to: V3; sec?: number; size?: number; arc?: number }
  /** 隔空攥碎：罩子从四面往里缩，越缩越亮，缩到 to 成大（默认 0.42）的那一刻炸没了。sec 从开始缩到炸开几秒（默认 0.22） */
  | { act: 'crush'; sec?: number; to?: number }
  /** 慢慢灭，灭完就没有了（sec 默认 1.2） */
  | { act: 'fade'; sec?: number }
  /** 一刀切成两半，往 normal 的两边分开、灭掉（sec 默认 0.9）。at 是刀口经过的一点，不给就从中心切 */
  | { act: 'split'; normal: V3; at?: V3; sec?: number }
  /** 只改亮度，别的照旧：换到近景时压暗，免得线横在脸前。sec 几秒变过去，默认 0（跟着切镜头） */
  | { act: 'dim'; bright: number; sec?: number };
/** 从 t（场里的秒）起结界做什么，做完就保持那个样子，到下一条为止。bright 这一步以后线多亮（0～1），不给就沿用上一步的，一开始是 0.7 */
export type CageMove = { t: number; bright?: number } & Step;
/** 落点卡在拍头用这个：land 是罩严的那一刻（砸地、震屏都在这一下），倒推出几时出手 */
export const throwToLand = (land: number, move: Omit<Extract<Step, { act: 'throw' }>, 'act'> & { bright?: number }): CageMove => ({ t: land - (move.sec ?? flySec), act: 'throw', ...move });

/** 结界的形状：中心、半径系数（同 炼狱结界辉线）、转动的钟。alive 火还旺着几成，灭的时候跟着线一起小下去，默认 1 */
export type CageShape = { center: V3; factor: number; spinSec: number; alive?: number };
export type CageState = CageShape & {
  /** 顶点离中心几格 */
  size: number;
  /** 线多亮：1 是平常最亮的线，再往上往白里烧（收在杖尖上到 2.2） */
  glow: number;
  stage: 'wear' | 'gather' | 'fly' | 'cover' | 'crush' | 'fade' | 'split';
  /** 切开了几秒、走到几成 */
  split?: { age: number; progress: number; normal: V3; at?: V3 };
};
export type CageAnchors = {
  /** 她的脚底 */
  her: (sec: number) => V3;
  /** 杖尖 */
  wand: (sec: number) => V3;
  /** 转动的钟：停拍的时候给一只几乎不走的，结界就跟着全场定住；不给就是场里的秒 */
  clock?: (sec: number) => number;
};

const middle = (p: V3): V3 => [p[0], p[1], p[2] + cageRise];
/** 到位以后弹一下：过头 by 成，很快定住 */
const settle = (age: number, by: number) => 1 + by * Math.exp(-11 * age) * Math.cos(27 * age);

export const cageTrack = (moves: readonly CageMove[], { her, wand, clock = (sec) => sec }: CageAnchors): ((sec: number) => CageState | null) => {
  for (let i = 1; i < moves.length; i++) if (moves[i]!.t < moves[i - 1]!.t) throw new Error(`结界的轨没按时间排：第 ${i + 1} 条（${moves[i]!.t} 秒）`);
  const steps = moves.filter((m) => m.act !== 'dim');
  const brightAt = (t: number) => moves.reduce((now, m) => (m.bright === undefined || t < m.t ? now : lerp(now, m.bright, m.act === 'dim' && m.sec ? smoothstep01((t - m.t) / m.sec) : 1)), 0.7);
  const shape = (center: V3, size: number, spinSec: number, glow: number, stage: CageState['stage'], more: Partial<CageState> = {}): CageState => ({ center, size, factor: size / cageSphereRadius, spinSec, glow, stage, alive: 1, ...more });
  /** 第 i 步在 t 这一刻；上一步当作没被打断接着走，拿来当这一步的底子 */
  const at = (i: number, t: number): CageState | null => {
    const m = steps[i];
    if (!m) return null;
    const age = t - m.t, base = at(i - 1, t), bright = brightAt(t);
    switch (m.act) {
      case 'wear': {
        const size = m.size ?? cageSize, sec = m.sec ?? (m.from ? 0.16 : 0.5), u = clamp01(age / sec), spin = base?.spinSec ?? clock(t), home = middle(her(t)), away = base ? vLen(vSub(base.center, home)) : 0;
        const center = away > 0.01 ? lerpV(base!.center, home, smoothstep01(u)) : home;
        if (m.still) return shape(home, size, spin, bright, 'wear');
        if (m.from) return shape(center, u < 1 ? lerp(m.from, size * 0.86, u ** 2.4) : size * settle(age - sec, -0.14), spin + 0.5 * u ** 2, u < 1 ? bright * smoothstep(0, 0.5, u) * lerp(1, 2, u) : lerp(bright, 2, Math.exp(-9 * (age - sec))), 'wear');
        return shape(center, lerp(base?.size ?? 0.2, size, easeOutCubic(u)), spin + 0.8 * easeOutCubic(u), bright * lerp(1.5, 1, u), 'wear');
      }
      case 'gather': {
        // 先往外鼓一下再猛地抽回来，中心最后才离开她身上
        if (!base) return null;
        const u = clamp01(age / (m.sec ?? 0.36)), pull = clamp01((u - 0.16) / 0.84) ** 2.2, puff = 1 + 0.07 * Math.sin(Math.PI * clamp01(u / 0.32)), held = u < 1 ? 1 : 1 + 0.1 * Math.sin(52 * age);
        return shape(lerpV(base.center, wand(t), pull ** 0.75), lerp(base.size * puff, beadSize * held, pull), base.spinSec + 5 * pull + (u < 1 ? 0 : 6 * (age - (m.sec ?? 0.36))), lerp(bright, 2.2, pull), 'gather');
      }
      case 'throw': {
        const sec = m.sec ?? flySec, size = m.size ?? cageSize, from = wand(m.t), start = beadSize / cageSphereRadius, full = size / cageSphereRadius;
        const s = cagePerformanceStateAt(age, { ...cagePerformanceDefaults, from, target: middle(m.to), flyOutSec: sec, coverSec: 1e6, shrinkBurnSec: 0, startRadiusFactor: start, fullRadiusFactor: full });
        const u = (s.radiusFactor - start) / (full - start), after = age - sec, spin = (at(i - 1, m.t)?.spinSec ?? clock(m.t)) + clock(t) - clock(m.t) + 1.5 * u;
        return shape([s.center[0], s.center[1], s.center[2] + 4 * (m.arc ?? 1.6) * u * (1 - u)], s.circumRadius * (after < 0 ? 1 : settle(after, 0.07)), spin, after < 0 ? lerp(2.2, Math.max(1.1, bright), u ** 0.6) : lerp(bright, 1.9, Math.exp(-8 * after)), after < 0 ? 'fly' : 'cover');
      }
      case 'crush': {
        // 头一下攥得慢，像在较劲，末了猛地捏到底
        const u = age / (m.sec ?? crushSec);
        if (!base || u >= 1) return null;
        const k = 0.35 * smoothstep01(u) + 0.65 * u ** 3;
        return { ...base, size: base.size * lerp(1, m.to ?? 0.42, k), factor: base.factor * lerp(1, m.to ?? 0.42, k), spinSec: base.spinSec + 2.4 * k, glow: lerp(base.glow, 2, k), stage: 'crush' };
      }
      case 'fade': {
        const u = clamp01(age / (m.sec ?? 1.2));
        if (!base || u >= 1) return null;
        // 一明一暗地弱下去，临了再闪一下
        const left = (1 - u) ** 1.3 * (0.8 + 0.2 * Math.cos(37 * age) * Math.cos(17 * age)) + 0.25 * Math.exp(-(((u - 0.86) / 0.05) ** 2));
        return { ...base, glow: base.glow * left, alive: (1 - u) ** 1.2, stage: 'fade' };
      }
      default: {
        if (m.act !== 'split') return null;
        const sec = m.sec ?? 0.9;
        if (!base || age >= sec) return null;
        const held = at(i - 1, m.t)!;
        return { ...held, glow: lerp(held.glow, 2.2, Math.exp(-10 * age)) * (1 - smoothstep(0.35, 1, age / sec)), alive: 1 - smoothstep(0, 0.3, age), stage: 'split', split: { age, progress: age / sec, normal: vNorm(m.normal), at: m.at } };
      }
    }
  };
  return (t) => { let i = -1; while (i + 1 < steps.length && steps[i + 1]!.t <= t + 1e-9) i++; return at(i, t); };
};

// ── 形状 ──
const { 顶点: vertices, edges } = cageEdgeTable();
/** 二十个顶点、三十条棱（两头各是第几个顶点）；半径系数 1、没转的坐标 */
export const cageCorners: readonly V3[] = vertices, cageEdges = edges;
/** 十二个面朝外的方向 */
export const cageFaces: readonly V3[] = vertices.reduce<V3[]>((list, v, i) => {
  const near = edges.flatMap(([a, b]) => (a === i ? [vertices[b]!] : b === i ? [vertices[a]!] : []));
  for (let k = 0; k < 3; k++) {
    const n = vNorm(vCross(vSub(near[k]!, v), vSub(near[(k + 1) % 3]!, v))), out = vDot(n, v) < 0 ? vScale(n, -1) : n;
    if (!list.some((m) => vDot(m, out) > 0.99)) list.push(out);
  }
  return list;
}, []);
/** 半径系数 1 时面离中心多远 */
export const cageInner = cagePentagon.centerDist;
/** 转到 spinSec 这一刻：turn 把结界自己的坐标转成场景的方向，back 转回去。和 炼狱结界辉线.tsx 同一套转法（绕三根轴转同一个角度，外层再把 Y 朝上转成 Z 朝上） */
export const cageTurn = (spinSec: number) => {
  const a = (spinSec * revelationCageVanilla.spinDegPerSec * Math.PI) / 180, axis = (v: V3) => vRotate(vRotate(vRotate(v, [0, 0, 1], a), [0, 1, 0], a), [1, 0, 0], a + Math.PI / 2), x = axis([1, 0, 0]), y = axis([0, 1, 0]), z = axis([0, 0, 1]);
  return { turn: (v: V3): V3 => vMad(vMad(vScale(x, v[0]), y, v[1]), z, v[2]), back: (v: V3): V3 => [vDot(v, x), vDot(v, y), vDot(v, z)] };
};

// ── 跟着动作自动来的 ──
/** 每一步最响的那一下。dir 甩出去的方向 */
export type CageBeat = { kind: 'open' | 'gather' | 'throw' | 'land' | 'snap' | 'burst' | 'split'; sec: number; at: V3; size: number; dir?: V3 };
export const cageBeats = (moves: readonly CageMove[], anchors: CageAnchors): CageBeat[] => {
  const track = cageTrack(moves, anchors);
  return moves.flatMap((m): CageBeat[] => {
    if (m.act === 'wear' && m.still) return [];
    if (m.act === 'crush') { const sec = m.t + (m.sec ?? crushSec), s = track(sec - 1e-4); return s ? [{ kind: 'burst', sec, at: s.center, size: s.size }] : []; }
    if (m.act === 'wear') { const size = m.size ?? cageSize, sec = m.t + (m.from ? (m.sec ?? 0.16) : 0); return [{ kind: m.from ? 'snap' : 'open', sec, at: middle(anchors.her(sec)), size }]; }
    if (m.act === 'gather') return [{ kind: 'gather', sec: m.t, at: anchors.wand(m.t + (m.sec ?? 0.36)), size: m.sec ?? 0.36 }];
    if (m.act === 'throw') { const from = anchors.wand(m.t), dir = vNorm(vSub(middle(m.to), from)); return [{ kind: 'throw', sec: m.t, at: from, size: m.size ?? cageSize, dir }, { kind: 'land', sec: m.t + (m.sec ?? flySec), at: m.to, size: m.size ?? cageSize, dir }]; }
    const s = m.act === 'split' ? track(m.t) : null;
    return s ? [{ kind: 'split', sec: m.t, at: m.act === 'split' && m.at ? m.at : s.center, size: s.size }] : [];
  });
};
const red = [1, 0.42, 0.24] as const, grit = [0.32, 0.24, 0.26] as const;
export const cageShocks = (beats: readonly CageBeat[]): Shock[] => beats.flatMap(({ kind, sec, at, size }): Shock[] => {
  switch (kind) {
    case 'gather': return [{ at, sec, radius: 5.5, strength: 1.1, implode: true, ringSec: size, sphereFrac: 0.1, rim: 0.16, rimColor: red, maxScreen: 0.7 }];
    case 'throw': return [{ at, sec, radius: 3, strength: 1.1, rim: 0.3, rimColor: red, maxScreen: 0.45 }];
    case 'snap': return [{ at, sec, radius: size * 1.6, strength: 1, rim: 0.2, rimColor: red, maxScreen: 0.7 }];
    case 'split': return [];
    case 'burst': return [{ at, sec, radius: size * 2.6, strength: 1.3, rim: 0.24, rimColor: red, maxScreen: 0.8 }];
    default: return [{ at: [at[0], at[1], at[2] + 0.6], sec, radius: size * 1.7, strength: 1.2, rim: 0.24, rimColor: red, maxScreen: 0.9 }];
  }
});
export const cageImpacts = (beats: readonly CageBeat[]): Impact[] => beats.flatMap(({ kind, sec, dir }): Impact[] => (kind === 'gather' ? [] : [{ sec, strength: { open: 0.013, throw: 0.006, land: 0.016, snap: 0.012, burst: 0.014, split: 0.02 }[kind], durationSec: kind === 'throw' ? 0.16 : 0.38, dir }]));
export const cagePuffs = (beats: readonly CageBeat[], ground: number): Puff[] => beats.flatMap(({ kind, sec, at, size }, i) => (kind === 'open' || kind === 'land' ? dustRing({ sec, at: [at[0], at[1], ground], radius: size * 1.15, height: 0.9, count: 30, color: [...grit], floor: ground, seed: 70 + i }) : []));
export const cageGusts = (beats: readonly CageBeat[]): Gust[] => beats.flatMap(({ kind, sec, at, size }): Gust[] => (kind === 'open' || kind === 'land' || kind === 'snap' || kind === 'burst' ? [{ sec, at, radius: size * (kind === 'burst' ? 2.6 : 1.7), power: kind === 'snap' ? 0.6 : 1, kind: 'ring' }] : []));
/** 结界照出来的红光。套着、罩着的时候灯挂在线上，左右各一盏跟着转，红光在人身上扫过去：放在正中就在人身子里，脸会照得发白；放低了贴着地，照出一块亮斑。收在杖尖上越来越亮，甩、罩、收紧那几下闪一下 */
export const cageLights = (state: CageState | null, beats: readonly CageBeat[], sec: number): FxLight[] => [
  ...(state ? (state.size < 1.2 ? [{ at: state.center, color: '#ff4a22', intensity: 16 * clamp01(1.4 - state.size), distance: 8 }]
    : [1, -1].map((side): FxLight => { const d = cageTurn(state.spinSec).turn([1, 0, 0]), flat = vNorm([d[0], d[1], 0], [1, 0, 0]), p = vMad(state.center, flat, side * state.size * 0.72); return { at: [p[0], p[1], p[2] + 0.9], color: '#ff4a22', intensity: 6 * Math.min(1.4, state.glow), distance: 3 + state.size }; })) : []),
  ...beats.flatMap(({ kind, sec: at, at: p }): FxLight[] => (kind === 'gather' || sec < at || sec > at + 0.5 ? [] : [{ at: [p[0], p[1], p[2] + (kind === 'throw' || kind === 'burst' ? 0 : 3.2)], color: kind === 'split' ? '#ffd2c0' : '#ff6a34', intensity: { open: 26, throw: 26, land: 24, snap: 20, burst: 30, split: 34 }[kind] * Math.exp(-(sec - at) * 11), distance: 12 }])),
];
/** who 从 since 起几时被罩进去（胸口进了面以内）：烧人的 CageBurn.sec 用它，到 until 还没罩到就是 undefined */
export const caughtSec = (track: (sec: number) => CageState | null, who: (sec: number) => V3, since: number, until: number): number | undefined => {
  for (let t = since; t <= until; t += 1 / 240) { const s = track(t); if (s && vLen(vSub(middle(who(t)), s.center)) < s.size * 0.87) return t; }
  return undefined;
};
