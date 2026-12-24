// 悬着的斩线（纯函数）：一道道划出来、亮着不动，入鞘那一声一起裂成两半散掉。隔空次元斩 `farCuts` 在几根柱子上各开一团；次元斩·绝 `fullCut` 从中间往外铺满整个画面，再连画面一起碎。
// 用法：先 const cut = farCuts({…})，cut.ribbons 放进那一段的 ribbons，cut.arts 放进 arts（声音、灯、扭曲、碎屏都从那儿来）。入鞘以前只有线亮着，入鞘也只亮线：打戏里不许整屏闪白、反色。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, mulberry32, rad } from '@engine/core/数学.ts';
import { vAdd, vBasis, vDot, vMad, vScale, vSub } from '@库/特效/向量.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { Ribbon } from './流光项.ts';
import { hues, type Hue } from './颜色.ts';
import { viewOf } from './按画面.ts';
import { Band } from './逐帧件.ts';

type Line = { path: readonly V3[]; born: number; width: number | readonly number[]; hue: Hue; away: V3; lag: number; seed: number };
export type HungCuts = { ribbons: (t: number) => Ribbon[]; arts: readonly SwordArt[] };
/** 划出来、裂开散掉各几秒 */
const drawing = 0.05, parting = 16 / 60;
/** 路只画到 k 成 */
const upTo = (path: readonly V3[], k: number): V3[] => { const x = k * (path.length - 1), i = Math.min(path.length - 2, Math.floor(x)); return [...path.slice(0, i + 1), lerpV(path[i]!, path[i + 1]!, x - i)]; };
const thick = (width: Line['width'], k: number, points: number) => (typeof width === 'number' ? width * k : width.slice(0, points).map((w) => w * k));
/** rest 是悬着的时候多粗（划出来那一下的几成） */
const hang = (lines: readonly Line[], click: number, gap: number, rest: number, t: number): Ribbon[] => lines.flatMap((l): Ribbon[] => {
  const age = t - l.born, gone = t - click - l.lag;
  if (age <= 0 || gone >= parting) return [];
  if (gone < 0) {
    // 划出来那一下白热，之后细一点、暗一点悬着
    const hot = Math.exp(-age / 0.07), head = easeOutCubic(clamp01(age / drawing)), path = head < 1 ? upTo(l.path, head) : l.path;
    return [new Band(path, thick(l.width, rest + 0.8 * hot, path.length), 'beam', l.hue, 0.8 + 0.2 * hot, l.seed, 0.6 + 0.4 * hot)];
  }
  const u = gone / parting, flash = Math.exp(-gone / 0.035), open = gap * (0.25 + 0.75 * easeOutCubic(u));
  return [1, -1].map((side) => new Band(l.path.map((p) => vMad(p, l.away, side * open)), thick(l.width, (0.5 + 0.7 * flash) * (1 - 0.7 * u), l.path.length), 'beam', side > 0 ? l.hue : hues.blue, (1 - u * u) * (0.65 + 0.35 * flash), l.seed + side, 0.5));
});

export type FarCuts = {
  /** 入鞘那一声：几团一起裂 */
  sec: number;
  /** 几时亮起来；十来帧划满，之后一直亮着等那一声 */
  lit: number;
  /** 每一团的中心：柱子半腰。柱子粗，往镜头那边挪出半个柱子，线才不会埋在里头 */
  at: readonly V3[];
  /** 一团多大、上下散多开（格），默认 1.9、2.4 */
  radius?: number;
  tall?: number;
  /** 每团几道，默认 16 */
  lines?: number;
  seed?: number;
};
/** 隔空次元斩：隔着十几格，几根柱子上同时各开一团斩线 */
export const farCuts = ({ sec, lit, at, radius = 1.9, tall = 2.4, lines = 16, seed = Math.round(sec * 53) }: FarCuts): HungCuts => {
  const span = Math.min(14 / 60, (sec - lit) * 0.7);
  const all = at.flatMap((center, k) => {
    const rand = mulberry32(seed + k * 101);
    return Array.from({ length: lines }, (_, i): Line => {
      // 头两道长的先划，交成一个叉；斜着的多，横平竖直的少
      const long = i < 2, turn = rand() * Math.PI * 2, rise = rad(lerp(14, 62, rand()) * (i % 2 ? 1 : -1)), d: V3 = [Math.cos(turn) * Math.cos(rise), Math.sin(turn) * Math.cos(rise), Math.sin(rise)], [side, up] = vBasis(d);
      const mid = long ? center : vMad(vAdd(center, [0, 0, (rand() - 0.5) * tall]), side, (rand() - 0.5) * radius * 0.8), half = radius * (long ? 1.75 : lerp(0.7, 1.25, rand()));
      return { path: [vMad(mid, d, -half), vMad(mid, d, half)], born: lit + span * (i / lines) ** 0.7 + 0.012 * k, width: long ? 0.075 : lerp(0.026, 0.05, rand()), hue: i % 3 === 1 ? hues.blue : hues.white, away: i % 2 ? side : up, lag: 0.02 * rand(), seed: seed + k * 101 + i };
    });
  });
  return { ribbons: (t) => hang(all, sec, 0.22, 1.05, t), arts: at.map((center, k): SwordArt => ({ kind: 'jc', jc: { sec, center, radius: radius * 0.8, buildSec: sec - lit, lines: 0, variant: 'A', calm: true, seed: seed + k } })) };
};

export type FullCut = {
  /** 入鞘那一声：斩线、画面一起碎 */
  sec: number;
  /** 斩线几时起铺，默认往前 48 帧 */
  from?: number;
  /** 入鞘那一刻的机位（shot.cam(sec)）：线照它铺满画面，这段时间镜头别大动。铺到一半换镜头的，两个机位各做一份（sec、from、seed 一样），按时刻挑一份的 ribbons，arts 只放后一份 */
  cam: Cam;
  /** 她的胸口：线从她那儿往外铺 */
  at: V3;
  /** 地面多高：线碰到地就贴着地走，画面下半截才铺得满 */
  ground: number;
  /** 线立在镜头前几格，默认到她那儿的六成远；要在酒狐身后，酒狐才在线前头 */
  depth?: number;
  /** 几道，默认 40 */
  lines?: number;
  /** 酒狐在画面前头时写她的脚底：画面碎的时候绕开她 */
  fox?: V3;
  seed?: number;
};
/** 碎片停几秒再散：入鞘以后 28 帧收拾干净 */
const held = 9 / 60;
/** 次元斩·绝：先一道横穿画面的长线，再交成叉，然后从中间往外一道道铺满，越铺越快；入鞘那一声全碎 */
export const fullCut = ({ sec, from = sec - 48 / 60, cam, at, ground, depth, lines = 40, fox, seed = Math.round(sec * 59) }: FullCut): HungCuts => {
  const [f, r, u] = viewOf(cam), wide = 18 / cam.lens, high = (wide * 9) / 16, to = vSub(at, cam.pos), far = vDot(to, f), deep = depth ?? far * 0.6, midX = vDot(to, r) / far, midY = vDot(to, u) / far, rand = mulberry32(seed);
  /** 画面上一点（中间是 0，半个画面宽是 wide）落在场景哪儿、离镜头多深 */
  const spot = (x: number, y: number): { p: V3; d: number } => { const ray = vMad(vMad(f, r, x), u, y), d = ray[2] < -1e-3 ? Math.min(deep, (ground + 0.05 - cam.pos[2]) / ray[2]) : deep; return { p: vMad(cam.pos, ray, d), d }; };
  /** 1080P 上半宽几个像素 */
  const px = (n: number) => (n / 540) * high;
  const all = Array.from({ length: lines }, (_, i): Line => {
    const long = i < 3, a = rad(long ? [-9, 53, -46][i]! : i * 137.5 + 24 * rand()), dx = Math.cos(a), dy = Math.sin(a), side = i % 2 ? 1 : -1, nx = -dy * side, ny = dx * side;
    // 往这一侧最远铺到哪个角
    const edge = Math.max(...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => (sx * wide - midX) * nx + (sy * high - midY) * ny))), off = long ? 0.03 * high * i : edge * lerp(0.05, 0.93, (i / lines) ** 0.9), w = px(long ? 6 - i : i % 5 ? lerp(1.4, 2.6, rand()) : 4);
    const spots = Array.from({ length: 25 }, (__, j) => { const s = lerp(-2.6, 2.6, j / 24) * wide; return spot(midX + nx * off + dx * s, midY + ny * off + dy * s); });
    return { path: spots.map((o) => o.p), born: from + (sec - from - 0.04) * (i / lines) ** 0.6, width: spots.map((o) => w * o.d), hue: long || i % 3 ? hues.white : hues.blue, away: vAdd(vScale(r, nx), vScale(u, ny)), lag: (0.03 * i) / lines, seed: seed + i };
  });
  // 画面就照斩线碎：头三道长的和每四道里的一道当裂口，全拿去裂就碎成渣了
  const cuts = all.filter((_, i) => i < 3 || i % 4 === 0).slice(0, 14).map((l): [V3, V3] => [l.path[9]!, l.path[15]!]);
  return { ribbons: (t) => hang(all, sec, 0.03 * high * deep, 0.8, t), arts: [{ kind: 'jc', jc: { sec, center: at, radius: 4, buildSec: sec - from, lines: 0, variant: 'B', calm: true, releaseSec: held, cuts: { lines: cuts, ...(fox ? { spare: { feet: vAdd(fox, [0, 0, 0.1]), head: vAdd(fox, [0, 0, 1.85]), radius: 0.42 } } : {}) }, seed } }] };
};
