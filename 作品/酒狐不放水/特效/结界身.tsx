// 炼狱结界的样子 `CageBody`：照 结界轨.ts 给的那一刻画线框，放在场景坐标那层。里头烧人的火在 炼狱火.tsx，两边用同一条轨。
// 线还是上一集那种发光的红线（库里的 炼狱结界辉线）。收和甩要有劲：线动得快时，每条棱扫过的地方留一片红光（扫光面.tsx）；收的时候火星跟着往杖尖抽、线越缩越白；出手一闪；落地沿着地面炸开一圈火；切开时刀口烧白，两半往两边倒。
// 镜头被它罩进去时，线从旁边扫过去靠这片光看得出快；贴着镜头的光和火星自己淡掉，不糊屏。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { RevelationCageGlow, type CageGlowSegment } from '@库/特效/炼狱结界辉线.tsx';
import type { Rgb } from '@库/特效/命中火花状态.ts';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vAdd, vBasis, vCross, vDot, vLen, vMad, vNorm, vRotate, vScale, vSub } from '@库/特效/向量.ts';
import { groundY } from '../地点/教堂外/战场.ts';
import { Streaks, type Streak } from './火星条.tsx';
import { StreamRibbons } from './流光.tsx';
import type { Ribbon } from './流光项.ts';
import { SweptLight, type Sweep } from './扫光面.tsx';
import { ember, hues } from './颜色.ts';
import { cageCorners, cageEdges, cageSize, cageTurn, type CageBeat, type CageState } from './结界轨.ts';

const { cage: blaze, fire: flame } = hues;
const smear: Rgb = [1, 0.13, 0.06];
const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const put = (s: CageState, turn: (v: V3) => V3, p: V3): V3 => vMad(s.center, turn(p), s.factor);

/** 往回看这么久（两帧），取几个样 */
const lag = 1 / 30, samples = 6;
/** 每条棱这两帧扫过的面：走得慢的没有 */
const sweeps = (stateAt: (sec: number) => CageState | null, sec: number): Sweep[] => {
  const poses = row(samples, (k) => { const s = stateAt(sec - lag * (1 - k / (samples - 1))); return s && s.stage !== 'split' ? { s, turn: cageTurn(s.spinSec).turn } : null; }), now = poses.at(-1);
  if (!now) return [];
  // 往回看到结界还没出来、或者一下跳到别处（切镜头、从杖尖重新出手）为止
  let from = samples - 1;
  while (from > 0 && poses[from - 1] && vLen(vSub(poses[from - 1]!.s.center, poses[from]!.s.center)) < 3) from--;
  if (samples - from < 3) return [];
  const paths = cageCorners.map((p) => poses.slice(from).map((x) => put(x!.s, x!.turn, p))), span = (lag * (samples - 1 - from)) / (samples - 1), speeds = paths.map((path) => vLen(vSub(path.at(-1)!, path[0]!)) / span);
  return cageEdges.flatMap(([i, j]): Sweep[] => { const alpha = 0.5 * smoothstep(6, 34, (speeds[i]! + speeds[j]!) / 2) * Math.min(1, now.s.glow); return alpha <= 0.02 ? [] : [{ a: paths[i]!, b: paths[j]!, alpha }]; });
};

/** 收：线上的火星一齐往杖尖抽，跟着越来越快。快到杖尖就淡掉：九十颗同时到，叠在一起会把一帧顶成白的 */
const inhale = (stateAt: (sec: number) => CageState | null, beat: CageBeat, sec: number, ground: number): Streak[] => {
  const total = beat.size, age = sec - beat.sec, was = stateAt(beat.sec - 1e-3), now = stateAt(sec);
  if (age < 0 || age >= total || !was || !now) return [];
  return row(90, (i): Streak[] => {
    const rand = mulberry32(i * 131 + 7), late = 0.55 * rand(), from = vMad(was.center, unitOnSphere(rand), was.size * lerp(0.6, 1.1, rand())), start: V3 = [from[0], from[1], ground + 0.1 + Math.abs(from[2] - ground)], side = vMad([0, 0, 0], unitOnSphere(rand), lerp(0.2, 1.1, rand()));
    const at = (a: number): V3 => { const u = clamp01((a / total - late) / (1 - late)) ** 2.1; return vMad(lerpV(start, beat.at, u), side, Math.sin(Math.PI * u)); }, u = clamp01((age / total - late) / (1 - late));
    return u <= 0 || u >= 1 ? [] : [{ a: at(age - 0.03), b: at(age), w: lerp(0.014, 0.034, rand()), heat: 0.4 + 0.6 * u, alpha: smoothstep(0, 0.15, u) * (1 - 0.92 * smoothstep(0.35, 0.85, u ** 2.1)), color: ember }];
  }).flat();
};
/** 停在杖尖上的那一点：一团白热的光，几根刺忽长忽短 */
const bead = (s: CageState, sec: number): { ribbons: Ribbon[]; streaks: Streak[] } => {
  const k = s.stage === 'gather' ? smoothstep(2.6, 0.5, s.size) : 0;
  if (k <= 0) return { ribbons: [], streaks: [] };
  const beat = Math.floor(sec * 30), rand = mulberry32(beat * 53 + 3);
  return {
    ribbons: row(7, (i): Ribbon => { const d = unitOnSphere(rand), reach = k * lerp(0.45, 1.25, rand()); return { path: [vMad(s.center, d, 0.06), vMad(s.center, d, reach)], width: [0.05 * k, 0.012], look: 'beam', ...blaze, alpha: k, seed: beat + i }; }),
    streaks: [{ a: s.center, b: s.center, w: 0.8 * k, heat: 0.45, alpha: 0.6 * k, color: ember, round: true }, { a: s.center, b: s.center, w: 0.42 * k, heat: 1, alpha: k, color: ember, round: true }],
  };
};
/** 出手那一闪：十来根刺、一团白光，一把火星顺着甩的方向喷。大远景里也要一眼看出结界是从杖尖出去的 */
const flash = ({ sec: from, at, dir = [0, 0, 1], flash: big = 1 }: CageBeat, sec: number): { ribbons: Ribbon[]; streaks: Streak[] } => {
  const age = sec - from, k = 1 - age / 0.19, streaks: Streak[] = [];
  if (age < 0 || age > 0.6) return { ribbons: [], streaks };
  if (k > 0) streaks.push({ a: at, b: at, w: 3.3 * big * (0.7 + 0.3 * k), heat: 0.6, alpha: 0.85 * k, color: ember, round: true }, { a: at, b: at, w: 1.4 * big * k ** 0.5, heat: 1, alpha: k ** 0.6, color: ember, round: true });
  for (let i = 0; i < Math.round(60 * Math.sqrt(big)); i++) {
    const rand = mulberry32(i * 71 + 19), life = lerp(0.16, 0.5, rand()), u = age / life, v = vMad(vScale(dir, lerp(4, 26, rand())), unitOnSphere(rand), lerp(1, 7, rand())), go = (x: number) => vMad(at, v, (1 - Math.exp(-5 * x)) / 5);
    if (u < 1) streaks.push({ a: go(Math.max(0, age - 0.035)), b: go(age), w: lerp(0.014, 0.034, rand()), heat: 1 - 0.8 * u, alpha: (1 - u) ** 0.6, color: ember });
  }
  const ribbons = k <= 0 ? [] : row(13, (i): Ribbon => { const rand = mulberry32(i * 37 + 5), d = vNorm(vMad(unitOnSphere(rand), dir, 0.35)), reach = big * lerp(1.1, 3.8, rand() ** 1.5) * easeOutCubic(age / 0.05 + 0.4); return { path: [vMad(at, d, 0.1), vMad(at, d, reach)], width: [0.12 * k * Math.sqrt(big), 0.02], look: 'beam', ...blaze, core: [1, 0.97, 0.9], alpha: k ** 0.5, seed: i }; });
  return { ribbons, streaks };
};
/** 罩下来砸到地上：沿着地上那一圈往外喷一道火，溅一圈火星 */
const slam = (stateAt: (sec: number) => CageState | null, { sec: from, at, size, kind }: CageBeat, sec: number, ground: number): { ribbons: Ribbon[]; streaks: Streak[] } => {
  const age = sec - from, small = kind === 'snap', now = stateAt(sec);
  if (age < 0 || age > 0.8 || !now) return { ribbons: [], streaks: [] };
  const rim = Math.sqrt(Math.max(0.2, (size * 0.9) ** 2 - (now.center[2] - ground) ** 2)), k = 1 - smoothstep(0.1, 0.42, age), head = easeOutCubic(age / 0.16 + 0.22), low = ground + 0.03;
  const ribbons = k <= 0 ? [] : row(small ? 26 : 46, (i): Ribbon => {
    const rand = mulberry32(i * 97 + (small ? 400 : 11)), a = ((i + rand()) / (small ? 26 : 46)) * 6.2832, d: V3 = [Math.cos(a), Math.sin(a), 0], out = lerp(0.5, 2.1, rand() ** 1.5) * head * (small ? 0.6 : 1), up = lerp(0.3, 1.5, rand()) * head * (small ? 0.7 : 1), tail = 0.7 * smoothstep(0.08, 0.4, age), steps = 7, wide = lerp(0.07, 0.2, rand()) * k ** 0.5;
    const path = row(steps + 1, (j): V3 => { const u = lerp(tail, 1, 1 - j / steps), r = rim + out * u; return [at[0] + d[0] * r, at[1] + d[1] * r, low + up * u * (1.3 - 0.5 * u)]; });
    return { path, width: row(steps + 1, (j) => wide * Math.min(1, 0.06 + 1.3 * (j / steps) ** 0.9) * lerp(1, 0.5, smoothstep(0.66, 1, j / steps))), look: 'fire', ...flame, alpha: k, seed: i, flow: 9, glow: 0.6 };
  });
  const streaks = row(small ? 60 : 110, (i): Streak[] => {
    const rand = mulberry32(i * 61 + 23), life = lerp(0.25, 0.8, rand()), u = age / life, a = rand() * 6.2832, v: V3 = [Math.cos(a) * lerp(1, 7, rand()), Math.sin(a) * lerp(1, 7, rand()), lerp(1.5, 7.5, rand())], start: V3 = [at[0] + rim * Math.cos(a), at[1] + rim * Math.sin(a), low];
    const go = (x: number): V3 => { const s = (1 - Math.exp(-2.4 * x)) / 2.4; return [start[0] + v[0] * s, start[1] + v[1] * s, Math.max(low, start[2] + v[2] * s - 5 * x * x)]; };
    return u >= 1 ? [] : [{ a: go(Math.max(0, age - 0.035)), b: go(age), w: lerp(0.012, 0.032, rand()), heat: 1 - 0.9 * u, alpha: (1 - u) ** 0.6, color: ember }];
  }).flat();
  return { ribbons, streaks };
};

/** 切开：每条棱按刀口断成几截，两半各自往外挪、往外倒、往下掉；断口是白热的亮点。返回结界自己坐标里的线段 */
const halves = (s: CageState, ground: number): { segments: CageGlowSegment[]; cuts: V3[] } => {
  const { normal, at = s.center, age } = s.split!, { turn, back } = cageTurn(s.spinSec), n = back(normal), away = vDot(vSub(at, s.center), normal) / s.factor, tilt = back(vCross([0, 0, 1], normal)), segments: CageGlowSegment[] = [], cuts: V3[] = [];
  const apart = (0.5 * (1 - Math.exp(-14 * age)) + 1.5 * age) / s.factor, fall = back([0, 0, (-2.2 * age * age) / s.factor]);
  const move = (p: V3, side: 1 | -1): V3 => vAdd(vMad(vRotate(p, vLen(tilt) > 0.01 ? vNorm(tilt) : [1, 0, 0], side * 0.42 * age), n, side * apart), fall);
  const add = (a: V3, b: V3, side: 1 | -1) => segments.push({ start: move(a, side), end: move(b, side) });
  for (const [i, j] of cageEdges) {
    const a = cageCorners[i]!, b = cageCorners[j]!, da = vDot(a, n) - away, db = vDot(b, n) - away, sa = da >= 0 ? 1 : -1, sb = db >= 0 ? 1 : -1;
    if (sa === sb) { add(a, b, sa); continue; }
    const cut = lerpV(a, b, da / (da - db));
    add(a, cut, sa); add(cut, b, sb);
    for (const side of [1, -1] as const) { const p = move(cut, side); segments.push({ start: p, end: p, grade: [2.6 * Math.exp(-3 * age) + 0.6, 1.6] }); const world = put(s, turn, p); if (world[2] > ground) cuts.push(world); }
  }
  return { segments, cuts };
};
/** 刀口上迸出来的火星 */
const slashSparks = (s: CageState, cuts: readonly V3[]): Streak[] => (cuts.length ? row(130, (i): Streak[] => {
  const { normal, age } = s.split!, rand = mulberry32(i * 83 + 41), life = lerp(0.2, 0.75, rand()), u = age / life, at = cuts[i % cuts.length]!, v = vMad(vScale(normal, (rand() < 0.5 ? -1 : 1) * lerp(1, 8, rand())), unitOnSphere(rand), lerp(1, 5, rand()));
  const go = (x: number): V3 => { const p = vMad(at, v, x - age); return [p[0], p[1], p[2] - 4 * (x * x - age * age)]; };
  return u >= 1 ? [] : [{ a: go(Math.max(0, age - 0.03)), b: go(age), w: lerp(0.014, 0.034, rand()), heat: 1 - 0.7 * u, alpha: (1 - u) ** 0.6, color: ember }];
}).flat() : []);

/** ground 地面高，不给是战场的基岩顶面 */
export const CageBody: React.FC<{ stateAt: (sec: number) => CageState | null; beats: readonly CageBeat[]; sec: number; ground?: number }> = ({ stateAt, beats, sec, ground = groundY }) => {
  const s = stateAt(sec), cut = s?.split ? halves(s, ground) : null, hot = clamp01((s?.glow ?? 0) - 1), parts = [...(s ? [bead(s, sec)] : []), ...beats.map((x) => (x.kind === 'throw' ? flash(x, sec) : x.kind === 'land' || x.kind === 'snap' || x.kind === 'open' ? slam(stateAt, x, sec, ground) : { ribbons: [], streaks: x.kind === 'gather' ? inhale(stateAt, x, sec, ground) : [] }))];
  return (
    <>
      {s && s.glow > 0.01 && (
        <group position={s.center}>
          <RevelationCageGlow sec={s.spinSec} radiusFactor={s.factor} opacity={Math.min(1, s.glow)} segments={cut?.segments} thicknessScale={0.4 * clamp((s.size / cageSize) ** 0.55, 0.2, 1) * (1 + 0.35 * hot)}
            appearance={{ haloStrength: 1 + 0.9 * hot, coreColor: lerpV([1, 0.78, 0.42], [1, 0.97, 0.9], hot), coreEdgeColor: lerpV([1, 0.2, 0.06], [1, 0.5, 0.26], hot) }} />
        </group>
      )}
      <SweptLight items={sweeps(stateAt, sec)} color={smear} ground={ground} />
      <StreamRibbons items={parts.flatMap((p) => p.ribbons)} sec={sec} renderOrder={25} />
      <Streaks items={[...(s && cut ? slashSparks(s, cut.cuts) : []), ...parts.flatMap((p) => p.streaks)]} renderOrder={28} />
    </>
  );
};
