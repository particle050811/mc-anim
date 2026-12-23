// 炼狱结界里的火 `CageFire`：画 炼狱火项.ts 的每一次闯入，放在场景坐标那层。骨架线在 场/1-教堂前/结界.tsx，这里只管火；没人进来就什么都不画。
// 一次闯入：碰到的那一点炸开，火沿着骨架线往四周窜；着了火的线上甩出一条条火舌，贴着面溜过来，离开面卷到他身上，绕着他烧；弹出去以后火顺着他飞过的路追一小段，身上的慢慢灭，剩几缕烟。
// 火只长在线上、甩向人，不铺成一整片，不然看着又成了罩子。挡在镜头和两个人之间的淡掉，脸看得见。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, lerpV, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { nearFadeContext } from '@库/法术/演出/零件/面片.tsx';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { cageEdgeTable, cagePentagon, revelationCageVanilla } from '@库/特效/炼狱结界线.ts';
import { vAdd, vCross, vDot, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { groundY } from '../地点/教堂外/战场.ts';
import { Streaks, type Streak } from './火星条.tsx';
import { StreamRibbons } from './流光.tsx';
import type { Ribbon } from './流光项.ts';
import type { CageBurn } from './炼狱火项.ts';

/** 结界这一刻在哪、多大（同 炼狱结界辉线 的半径系数）、转动的钟走到几秒 */
export type CageShape = { center: V3; factor: number; spinSec: number };

const flame = { core: [1, 0.86, 0.42], body: [1, 0.34, 0.04], edge: [0.66, 0.03, 0.02] } as const;
const soot = { core: [0.1, 0.05, 0.05], body: [0.06, 0.03, 0.04], edge: [0.02, 0.01, 0.02] } as const;
const ember = [1, 0.5, 0.12] as const;
/** 火沿着骨架线窜开多快（弧度/秒），最远窜到离入口多少弧度 */
const spread = 5.6, farthest = 2.9;
/** 位置一下跳开这么多格就是换了镜头，拖着的火不连过去 */
const jump = 6;
const emberFade = [1.1, 2.6] as const, bodyFade = [0.4, 1.3] as const;
const row = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

// ── 结界的形状：半径系数 1、没转的坐标 ──
const { 顶点: corners, edges } = cageEdgeTable();
const faces = corners.reduce<V3[]>((list, v, i) => {
  const around = edges.flatMap(([a, b]) => (a === i ? [corners[b]!] : b === i ? [corners[a]!] : []));
  for (let k = 0; k < 3; k++) {
    const n = vNorm(vCross(vSub(around[k]!, v), vSub(around[(k + 1) % 3]!, v))), out = vDot(n, v) < 0 ? vScale(n, -1) : n;
    if (!list.some((m) => vDot(m, out) > 0.99)) list.push(out);
  }
  return list;
}, []);
/** 火从哪儿长出来：骨架线上匀着取的点，朝哪个方向 */
const seats: readonly V3[] = edges.flatMap(([a, b]) => row(6, (i) => vNorm(lerpV(corners[a]!, corners[b]!, (i + 0.5) / 6))));

type Frame = { center: V3; radius: number; ground: number; faces: readonly V3[]; turn: (v: V3) => V3; back: (v: V3) => V3 };
/** 和 炼狱结界辉线.tsx 同一套转法：外层把 Z 朝上转成 Y 朝上，里层绕三根轴转同一个角度 */
const frameOf = ({ center, factor, spinSec }: CageShape, ground: number): Frame => {
  const a = (spinSec * revelationCageVanilla.spinDegPerSec * Math.PI) / 180, e = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, a, a))).elements;
  const [x, y, z]: V3[] = [[e[0]!, e[1]!, e[2]!], [e[4]!, e[5]!, e[6]!], [e[8]!, e[9]!, e[10]!]], turn = (v: V3) => vMad(vMad(vScale(x!, v[0]), y!, v[1]), z!, v[2]);
  return { center, radius: cagePentagon.centerDist * factor, ground: ground + 0.02, faces: faces.map(turn), turn, back: (v) => [vDot(v, x!), vDot(v, y!), vDot(v, z!)] };
};
/** 从中心朝 dir 看，碰到面的那一点，再往里收 inset 格 */
const wall = (f: Frame, dir: V3, inset = 0): V3 => vMad(f.center, dir, (f.radius - inset) / Math.max(...f.faces.map((n) => vDot(n, dir))));
/** 火不往地底下伸：埋下去的一截收成零宽。柔光那一遍不认地面，留着会透出一层虚影 */
const grounded = (f: Frame, path: readonly V3[], width: (k: number) => number): Pick<Ribbon, 'path' | 'width'> => ({
  path: path.map((p): V3 => [p[0], p[1], Math.max(f.ground, p[2])]), width: path.map((p, k) => width(k) * smoothstep(-0.35, 0, p[2] - f.ground)),
});
/** 面和地面相交的那一圈：朝水平方向 a 看过去的那一点 */
const rim = (f: Frame, a: number): V3 => {
  const u: V3 = [Math.cos(a), Math.sin(a), 0], drop = f.ground - f.center[2], far = Math.min(...f.faces.flatMap((n) => { const k = vDot(n, u); return k > 0.05 ? [(f.radius - n[2] * drop) / k] : []; }));
  return [f.center[0] + far * u[0], f.center[1] + far * u[1], f.ground];
};
/** 火苗沿着自己（0 梢、1 根）有多宽：梢上一丝，当中最宽，根上收一收。两头都圆的看着像一截截香肠 */
const leaf = (k: number, root = 0.2) => Math.min(1, 0.06 + 1.3 * k ** 0.9) * lerp(1, root, smoothstep(0.66, 1, k));
/** 两个方向之间走到 k */
const between = (a: V3, b: V3, k: number): V3 => vNorm(lerpV(a, b, k), a);

/** 一次闯入在这一刻的样子，各种火都从这里取 */
type Moment = { burn: CageBurn; sec: number; f: Frame; power: number; seed: number; chase: number; entry: V3; foot: V3; chest: V3; aim: V3; surge: number; body: number; veil: NonNullable<Ribbon['veil']> };
const momentOf = (burn: CageBurn, shapeAt: (sec: number) => CageShape, sec: number, ground: number): Moment | null => {
  const chase = burn.chase ?? 0.5;
  if (sec < burn.sec || sec > burn.out + chase + 0.6) return null;
  const f = frameOf(shapeAt(sec), ground), was = frameOf(shapeAt(burn.sec), ground), foot = burn.who(sec), chest: V3 = [foot[0], foot[1], foot[2] + 1], first = burn.who(burn.sec);
  const entry = was.back(vNorm(vSub(burn.from ?? [first[0], first[1], first[2] + 1], was.center), [0, 1, 0])), off = vSub(chest, f.center);
  return {
    burn, sec, f, chase, power: burn.power ?? 1, seed: burn.seed ?? 1, entry, foot, chest,
    // 人贴着中心时方向不好说，沿用进来的方向
    aim: between(f.turn(entry), vNorm(off, f.turn(entry)), smoothstep(0.3, 1.2, vLen(off))),
    surge: (burn.surges ?? []).reduce((sum, s) => sum + (sec >= s ? Math.exp(-7 * (sec - s)) : 0), 0), body: smoothstep(0.02, 0.2, sec - burn.sec) * (1 - smoothstep(0.3, 1, (sec - burn.out) / chase)),
    // 他的脸整个让出来，身上只淡一半：火得看得见是在他身上烧
    veil: [{ at: [foot[0], foot[1], foot[2] + 1.6], radius: 0.6, keep: 0.05 }, { at: [foot[0], foot[1], foot[2] + 0.75], radius: 0.8, keep: 0.5 }, { at: [f.center[0], f.center[1], f.center[2] + 0.4], radius: 1, keep: 0.1 }],
  };
};
const litSec = (m: Moment, gap: number) => m.burn.sec + gap / spread;
const gapOf = (m: Moment, seat: V3) => Math.acos(clamp(vDot(seat, m.entry), -1, 1));

/** 离入口 gap 弧度的地方这一刻烧得多旺：火窜到了才着，离得远的弱，人出去以后从远处先灭 */
const heatAt = (m: Moment, gap: number): number => {
  const near = 1 - smoothstep(0.25, farthest, gap);
  return near <= 0 ? 0 : m.power * (1 + 0.7 * m.surge) * (0.25 + 0.75 * near ** 0.7) * smoothstep(0, 0.12, m.sec - litSec(m, gap)) * (1 - smoothstep(0.04, 0.2 + 0.35 * near, m.sec - m.burn.out));
};
/** 地上那一圈贴着地烧的火底：火苗从它上头长出来，不是一根根立在地上 */
const beds = (m: Moment): Ribbon[] => row(24, (i): Ribbon[] => {
  const steps = 8, path = row(steps + 1, (k): V3 => { const p = rim(m.f, ((i + (1.35 * k) / steps) / 24) * 6.2832); return [p[0], p[1], p[2] + 0.04]; }), heats = path.map((p) => heatAt(m, gapOf(m, m.f.back(vNorm(vSub(p, m.f.center))))));
  return Math.max(...heats) <= 0.05 ? [] : [{ path, width: heats.map((h, k) => 0.2 * Math.min(1, h) ** 0.5 * Math.sin((Math.PI * (k + 0.6)) / (steps + 1.2)) ** 0.6), spread: [0, 0, 1], look: 'fire', ...flame, alpha: smoothstep(0.03, 0.4, Math.max(...heats)), seed: m.seed * 13 + i, flow: 3, veil: m.veil, glow: 0.7 }];
}).flat();

/** 烧着的火苗：根在骨架线上，贴着面朝人那边倒，梢往里卷；地面上那一圈也烧，跟着面窜过去 */
const wallFlames = (m: Moment): Ribbon[] => [...seats.map((seat) => m.f.turn(seat)), ...row(110, (i) => vNorm(vSub(rim(m.f, ((i + 0.7 * rand0(i)) / 110) * 6.2832), m.f.center)))].flatMap((from, i): Ribbon[] => {
  const root = wall(m.f, from, 0.04), low = i >= seats.length;
  if (root[2] < m.f.ground - 0.1) return [];
  const gap = gapOf(m, m.f.back(from)), near = 1 - smoothstep(0.25, farthest, gap), fixed = mulberry32(m.seed * 389 + i * 53), t = m.sec;
  if (fixed() > 0.4 + 0.8 * near) return [];
  const heat = heatAt(m, gap);
  if (heat <= 0.04) return [];
  const along = vNorm(vMad(m.aim, from, -vDot(m.aim, from)), vCross(from, [0, 0, 1])), across = vCross(from, along), beat = lerp(8, 13, fixed()), phase = fixed() * 6.28;
  const long = heat ** 0.6 * lerp(0.8, 2.3, fixed() ** 1.3) * (0.85 + 0.25 * Math.sin(t * beat + phase)), slant = (fixed() - 0.5) * 0.9, steps = 9;
  const path = row(steps + 1, (k): V3 => {
    const u = 1 - k / steps, reach = (long * u) / m.f.radius, wag = (slant + 0.5 * Math.sin(4.5 * u - t * beat + phase)) * u;
    // 地上那一圈往上窜、往人那边倾；线上的贴着面走
    const p = low ? vMad(vMad(root, along, long * (0.12 * u + 0.4 * u * u)), across, 0.4 * long * u * wag) : wall(m.f, vNorm(vMad(vMad(from, along, reach), across, reach * wag)), 0.04 + 0.42 * long * u * u);
    return [p[0], p[1], p[2] + (low ? 0.8 * u : 0.22 * u * u) * long];
  });
  const wide = lerp(low ? 0.08 : 0.1, low ? 0.17 : 0.26, fixed()) * (0.5 + 0.5 * heat);
  return [{ ...grounded(m.f, path, (k) => wide * leaf(k / steps, 0.5)), look: 'fire', ...flame, alpha: smoothstep(0.03, 0.4, heat), seed: m.seed + i, flow: lerp(6, 10, fixed()), veil: m.veil, glow: 0.7 }];
});

/** 甩向人的火舌：从已经着了火的线上脱开，贴着面溜过来，离开面往他身上扑，绕他半圈烧进去。人被弹飞了它还追 */
const lashes = (m: Moment): Ribbon[] => row(Math.round(14 + 34 * m.power), (j): Ribbon[] => {
  const fixed = mulberry32(m.seed * 577 + j * 101), life = lerp(0.26, 0.42, fixed()), every = life + lerp(0.02, 0.16, fixed()), offset = every * fixed() ** 1.4, round = Math.floor((m.sec - m.burn.sec - offset) / every);
  const born = m.burn.sec + offset + round * every, u = (m.sec - born) / life, rand = mulberry32(m.seed * 577 + j * 101 + (round + 1) * 7919);
  if (round < 0 || born > m.burn.out + 0.08 || u >= 1) return [];
  const seat = row(8, () => seats[Math.floor(rand() * seats.length)]!).find((s) => { const gap = gapOf(m, s); return gap < 2.3 && litSec(m, gap) < born + 0.05 && wall(m.f, m.f.turn(s))[2] > m.f.ground; });
  if (!seat) return [];
  const from = m.f.turn(seat), start = wall(m.f, from), way = rand() < 0.5 ? 1 : -1, a0 = Math.atan2(start[1] - m.foot[1], start[0] - m.foot[0]) + (rand() - 0.5) * 1.2, low = lerp(0.2, 1.1, rand()), rise = lerp(-0.3, 0.6, rand()), sag = lerp(0.15, 0.7, rand());
  const place = (x: number): V3 => {
    // 绕过去的路上不往下钻，不然贴在地上成了一根横杠
    const d = between(from, m.aim, 0.86 * x), skin = wall(m.f, vNorm([d[0], d[1], Math.max(-0.1, d[2])]), 0.06 + sag * Math.sin(Math.PI * Math.min(1, x * 1.2))), a = a0 + way * 3.4 * Math.max(0, x - 0.3), r = 0.4 + 0.75 * (1 - x);
    return lerpV(skin, [m.foot[0] + r * Math.cos(a), m.foot[1] + r * Math.sin(a), m.foot[2] + low + rise * x], smoothstep(0.3, 0.88, x));
  };
  const head = u ** 1.15, tail = Math.max(0, head - lerp(0.3, 0.5, rand())), wide = lerp(0.1, 0.27, rand() ** 1.4) * (0.6 + 0.4 * m.power) * (1 + 0.3 * m.surge), steps = 14;
  return [{ ...grounded(m.f, row(steps + 1, (k) => place(lerp(tail, head, k / steps))), (k) => wide * 1.15 * leaf(k / steps)), look: 'fire', ...flame, alpha: smoothstep(0, 0.1, u) * (1 - smoothstep(0.84, 1, u)), seed: m.seed * 3 + j + round, flow: 13, veil: m.veil, glow: 0.45 }];
}).flat();

/** 过去 back 秒他从哪儿飞过来，相对现在；跳开的那一下以前不算 */
const drift = (m: Moment, back: number): V3 => { const p = m.burn.who(m.sec - back); return vLen(vSub(p, m.foot)) > jump + back * 60 ? [0, 0, 0] : vSub(p, m.foot); };
/** 身上的火：从裙摆、腰、肩往上窜，绕着身子卷；人飞起来就往后拖 */
const bodyFlames = (m: Moment): Ribbon[] => (m.body <= 0.03 ? [] : row(Math.round(16 + 28 * m.power), (i): Ribbon => {
  const fixed = mulberry32(m.seed * 863 + i * 67), a0 = fixed() * 6.28, h = 1.35 * fixed() ** 0.9, way = i % 2 ? 1 : -1, beat = lerp(8, 13, fixed()), long = m.body * (1 + 0.4 * m.surge) * lerp(0.5, 1.3, fixed()) * (0.85 + 0.25 * Math.sin(m.sec * beat + a0)), lag = lerp(0.05, 0.11, fixed()), base = (h < 0.8 ? 0.4 : 0.3) + 0.06 * fixed(), steps = 8;
  const path = row(steps + 1, (k): V3 => {
    const u = 1 - k / steps, d = drift(m, lag * u), a = a0 + way * 1.3 * u + 0.25 * Math.sin(m.sec * beat - 4 * u + a0), r = base + 0.34 * Math.sin(Math.PI * Math.min(1, u * 1.1)) * m.body;
    return [m.foot[0] + d[0] + r * Math.cos(a), m.foot[1] + d[1] + r * Math.sin(a), Math.max(m.f.ground, m.foot[2] + d[2] + h + long * u)];
  });
  const wide = lerp(0.07, 0.18, fixed()) * (0.45 + 0.55 * m.body);
  return { path, width: row(steps + 1, (k) => wide * (0.1 + 0.9 * (k / steps) ** 0.7)), look: 'fire', ...flame, alpha: Math.min(1, 1.6 * m.body), seed: m.seed * 7 + i, flow: lerp(5, 9, fixed()), veil: m.veil, glow: 0.5 };
}));

/** 弹出去以后追着他的火：几股绞在一起，沿着他刚飞过的路，尾巴先灭 */
const chasers = (m: Moment): Ribbon[] => {
  const age = m.sec - m.burn.out, k0 = age / m.chase;
  if (age <= 0.01 || k0 >= 1) return [];
  const since = Math.max(m.burn.out - 0.05, m.sec - 0.24), steps = 16, times = row(steps + 1, (k) => lerp(since, m.sec - 0.004, k / steps)), route = times.map((s) => m.burn.who(s)), cut = route.findLastIndex((p, k) => k > 0 && vLen(vSub(p, route[k - 1]!)) > jump) + 1 || 0;
  if (steps - cut < 4) return [];
  return row(Math.round(4 + 5 * m.power), (i): Ribbon => {
    const rand = mulberry32(m.seed * 199 + i * 31), a0 = rand() * 6.28, r0 = i ? lerp(0.15, 0.6, rand()) : 0, twist = lerp(5, 11, rand()) * (rand() < 0.5 ? -1 : 1), h = lerp(0.4, 1.3, rand()), wide = (i ? lerp(0.12, 0.3, rand()) : 0.42) * (1 - 0.5 * k0);
    const path = route.slice(cut).map((p, k): V3 => { const old = m.sec - times[cut + k]!, a = a0 + twist * old * 3, r = r0 * (1 + 2 * old); return [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), Math.max(m.f.ground, p[2] + h + 0.6 * r * Math.sin(a) + 2.2 * old)]; });
    return { path, width: path.map((_, k) => wide * (0.1 + 0.9 * (k / (path.length - 1)) ** 0.7)), look: 'fire', ...flame, alpha: 1 - smoothstep(0.45, 1, k0), burn: 0.5 * k0, seed: m.seed * 11 + i, flow: 14, veil: m.veil, glow: 0.2 };
  });
};
/** 火灭下去时冒的几缕黑烟 */
const smokes = (m: Moment): Ribbon[] => {
  const k = smoothstep(0.1, 0.4, m.sec - m.burn.sec) * (1 - smoothstep(m.chase, m.chase + 0.6, m.sec - m.burn.out));
  return k <= 0.02 ? [] : row(6, (i): Ribbon => {
    const rand = mulberry32(m.seed * 71 + i * 13), a = rand() * 6.28, long = lerp(0.7, 1.5, rand()), beat = lerp(3, 6, rand());
    return { path: row(8, (j): V3 => { const u = 1 - j / 7, d = drift(m, 0.12 * u), s = 0.16 * Math.sin(m.sec * beat - 5 * u + a) * u; return [m.foot[0] + d[0] + 0.32 * Math.cos(a) + s, m.foot[1] + d[1] + 0.32 * Math.sin(a) - s, m.foot[2] + d[2] + 0.7 + 0.8 * rand0(i) + long * u]; }), width: lerp(0.08, 0.16, rand()), look: 'wind', ...soot, alpha: 0.4 * k, seed: m.seed + i, veil: m.veil, glow: 0 };
  });
};
const rand0 = (i: number) => mulberry32(i * 977 + 3)();

/** 碰到的那一点炸开：火顺着面往四面八方泼出去 */
const splash = (m: Moment): Ribbon[] => {
  const age = m.sec - m.burn.sec;
  if (age >= 0.32) return [];
  const from = m.f.turn(m.entry), e1 = vNorm(vCross(from, [0, 0, 1]), [1, 0, 0]), e2 = vCross(from, e1);
  return row(Math.round(12 + 16 * m.power), (i): Ribbon => {
    // 有长有短、有先有后、各往一边弯，不然是一朵花
    const rand = mulberry32(m.seed * 43 + i * 29), a = rand() * 6.2832, far = lerp(0.12, 0.95, rand() ** 1.7) * (0.5 + 0.5 * m.power), bend = (rand() - 0.5) * 2.6, late = 0.05 * rand(), wide = lerp(0.05, 0.2, rand() ** 1.5), dive = lerp(0.2, 1.5, rand()), steps = 10;
    const out = easeOutCubic(Math.max(0, age - late) / 0.18), tail = 0.85 * smoothstep(0.03 + late, 0.26 + late, age);
    const path = row(steps + 1, (k): V3 => { const u = lerp(tail, 1, k / steps) * out, b = a + bend * u * u, reach = far * u + 0.02; return wall(m.f, vNorm(vMad(vMad(from, e1, reach * Math.cos(b)), e2, reach * Math.sin(b))), 0.05 + dive * far * u * u); });
    return { ...grounded(m.f, path, (k) => wide * leaf(k / steps)), look: 'fire', ...flame, core: [1, 0.95, 0.72], alpha: 1 - smoothstep(0.15, 0.3, age), seed: m.seed * 5 + i, flow: 12, veil: m.veil };
  });
};

/** 火星：碰到时迸一把，之后从着火的线上和人身上往上卷，弹飞了沿路洒 */
const embers = (m: Moment): { cage: Streak[]; body: Streak[] } => {
  const out: Streak[] = [], body: Streak[] = [], age = m.sec - m.burn.sec, at = wall(m.f, m.f.turn(m.entry), 0.1), v0 = vScale(vSub(m.burn.who(m.burn.sec), m.burn.who(m.burn.sec - 1 / 60)), 60), push = vLen(v0) > 90 ? ([0, 0, 0] as V3) : v0;
  if (age < 0.12) out.push({ a: at, b: at, w: 1.5 * m.power * (0.6 + 4 * age), heat: 0.7 - 4 * age, alpha: 0.9 * (1 - age / 0.12), color: ember, round: true });
  for (let i = 0; i < 70 * m.power; i++) {
    const rand = mulberry32(m.seed * 251 + i * 17), life = lerp(0.25, 0.7, rand()), k = age / life;
    if (k >= 1) continue;
    const v = vMad(vScale(push, lerp(0.05, 0.4, rand())), unitOnSphere(rand), lerp(2, 9, rand())), go = (x: number): V3 => { const s = (1 - Math.exp(-3 * x)) / 3, p = vMad(at, v, s); return [p[0], p[1], Math.max(m.f.ground, p[2] + 1.2 * x - 5 * x * x)]; };
    out.push({ a: go(Math.max(0, age - 0.035)), b: go(age), w: lerp(0.012, 0.03, rand()), heat: 1 - k, alpha: (1 - k) ** 0.6, color: ember });
  }
  for (let i = 0; i < 40 + 70 * m.power; i++) {
    const fixed = mulberry32(m.seed * 1301 + i * 59), life = lerp(0.35, 0.95, fixed()), round = Math.floor(m.sec / life + fixed()), born = (round - mulberry32(m.seed * 1301 + i * 59 + 1)()) * life, grown = m.sec - born, k = grown / life, rand = mulberry32(m.seed * 1301 + i * 59 + round * 7919);
    if (born < m.burn.sec + 0.05 || born > m.burn.out + m.chase || k >= 1 || k < 0) continue;
    // 三成从人身上出，其余从线上
    const mine = rand() < 0.35 || born > m.burn.out, seat = seats[Math.floor(rand() * seats.length)]!, gap = gapOf(m, seat);
    if (!mine && (gap > farthest || litSec(m, gap) > born)) continue;
    const p0 = m.burn.who(born), start: V3 = mine ? vAdd([p0[0], p0[1], p0[2] + 1.4 * rand()], vScale(unitOnSphere(rand), 0.4)) : wall(m.f, m.f.turn(seat), 0.15), swirl = lerp(1, 3, rand()), climb = lerp(1.2, 3.4, rand()), phase = rand() * 6.28;
    const go = (x: number): V3 => [start[0] + 0.3 * Math.sin(swirl * 3 * x + phase) * x * 2, start[1] + 0.3 * Math.cos(swirl * 3 * x + phase) * x * 2, start[2] + climb * x];
    (mine ? body : out).push({ a: go(Math.max(0, grown - 0.04)), b: go(grown), w: lerp(0.01, 0.026, rand()), heat: 0.95 * (1 - k), alpha: Math.min(1, m.power + 0.3) * smoothstep(0, 0.1, k) * (1 - k) ** 0.6, color: ember });
  }
  return { cage: out, body };
};

/** 火照在人身上的光：一盏在他迎着火的那侧，一盏贴着地；碰到的那一点先亮一下 */
export const burnLights = (burns: readonly CageBurn[], sec: number): FxLight[] => burns.flatMap((burn): FxLight[] => {
  const chase = burn.chase ?? 0.5, power = burn.power ?? 1, first = burn.who(burn.sec), p = burn.who(sec), side = vNorm(vSub(burn.who(burn.sec), burn.who(burn.sec + 0.12)), [0, 1, 0]), age = sec - burn.sec;
  if (age < 0 || sec > burn.out + chase) return [];
  const body = power * smoothstep(0, 0.12, age) * (1 - smoothstep(0.3, 1, (sec - burn.out) / chase)), flicker = 0.85 + 0.2 * Math.sin(sec * 43) + 0.12 * Math.sin(sec * 71);
  return [
    { at: [p[0] + 1.6 * side[0] - 1.2 * side[1], p[1] + 1.6 * side[1] + 1.2 * side[0], p[2] + 0.5], color: '#ff6a24', intensity: 5 * body * flicker, distance: 7 },
    { at: [p[0] - 1.1 * side[0] + 1.3 * side[1], p[1] - 1.1 * side[1] - 1.3 * side[0], p[2] + 1.4], color: '#ff4a18', intensity: 5 * body * flicker, distance: 6 },
    { at: [first[0] + 0.8 * side[0], first[1] + 0.8 * side[1], first[2] + 0.8], color: '#ff9a4a', intensity: 14 * power * Math.exp(-age * 9), distance: 9 },
  ];
});

/** ground 地面高，不给是战场的基岩顶面 */
export const CageFire: React.FC<{ burns: readonly CageBurn[]; shapeAt: (sec: number) => CageShape; sec: number; ground?: number }> = ({ burns, shapeAt, sec, ground = groundY }) => {
  const live = burns.flatMap((x) => momentOf(x, shapeAt, sec, ground) ?? []);
  if (!live.length) return null;
  const sparks = live.map(embers);
  return (
    <>
      <StreamRibbons items={live.flatMap((m) => [...splash(m), ...beds(m), ...wallFlames(m), ...lashes(m), ...chasers(m)])} sec={sec} renderOrder={24} />
      {/* 贴着人的火苗细，脸部特写里也留着，别跟大火一样早早淡掉 */}
      <nearFadeContext.Provider value={bodyFade}>
        <StreamRibbons items={live.flatMap((m) => [...smokes(m), ...bodyFlames(m)])} sec={sec} renderOrder={24} />
        <Streaks items={sparks.flatMap((s) => s.body)} renderOrder={27} />
      </nearFadeContext.Provider>
      {/* 镜头常常就在结界里，跟前的火星早点淡掉 */}
      <nearFadeContext.Provider value={emberFade}><Streaks items={sparks.flatMap((s) => s.cage)} renderOrder={27} /></nearFadeContext.Provider>
    </>
  );
};
