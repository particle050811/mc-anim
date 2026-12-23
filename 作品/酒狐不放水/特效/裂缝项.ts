// 裂缝：酒狐划开空间的口子，手能伸进去拿东西，人能钻。这里是它的数据和跟着时间走的量（纯函数），画在 裂缝.tsx。
// 一个平面，从里到外：近黑的洞、亮环、甩出去的旋臂、带星点的薄雾。先亮一道线，从线往两边撑开；合的时候两边并回一道线，线再灭。
// 各层多宽、什么颜色照参考片 BV1KqNb6uEFD 第 99.2 秒那一帧量的，半径把洞口当 1。
// 风也从这里来：张开时把近处的花瓣和灰吸进去，合上那一下喷出来。坐标是场景坐标（Z 朝上，格），时刻是场里的秒。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeInQuad, easeOutQuad, lerp, mulberry32, smoothstep, smoothstep01, type Rng } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { unitOnSphere } from '@库/特效/拔刀剑剑技/共用.ts';
import { vCross, vDot, vMad, vNorm, vSub } from '@库/特效/向量.ts';

export type Rift = {
  /** 洞心；洞面朝哪，东西从这一面进出，过了洞面的就不在这边了；洞的长轴朝哪，不用正好落在洞面里 */
  at: V3;
  normal: V3;
  up: V3;
  /** 开满时洞的半高、半宽（格）：伸手的半高 0.425，钻人的 1.15。半宽不给就是圆的 */
  tall: number;
  wide?: number;
  /** 几时亮起一道线、几时撑开、几时合上。不给 open 就是划不开：线亮一下就灭 */
  line: number;
  open?: number;
  close?: number;
  /** 线是刀划出来的：从长轴的尾巴划到头用几秒；不给就从中间往两头长 */
  drawn?: number;
  /** 吸进去、喷出来多少花瓣和灰，1 = 抽刀那一次；不给就是 1 */
  debris?: number;
  /** 地面多高：花瓣从地上起来、落回地上 */
  ground?: number;
  seed: number;
};

/** 撑到冲过头、弹回来、两边并成一道线、线灭，各几秒 */
export const riftPace = { burst: 12 / 60, settle: 6 / 60, shut: 5 / 60, die: 4 / 60 } as const;
/** 冲过头多少；开着的时候每秒再慢慢大多少 */
const overshoot = 0.06, creep = 0.03;
/** 划不开的那道线从亮起到灭 */
const fizzle = 0.36;
/** 每秒转几度：刚撑开甩得快，很快慢下来 */
const spin = { start: 150, rest: 45, slowSec: 0.15 } as const;

/** 洞面的三根轴。从正面看：x 往右，y 沿长轴，n 朝着看的人 */
export const riftAxes = ({ normal, up }: Pick<Rift, 'normal' | 'up'>): { x: V3; y: V3; n: V3 } => {
  const n = vNorm(normal), y = vNorm(vMad(up, n, -vDot(up, n)));
  return { x: vCross(y, n), y, n };
};

export type RiftShape = {
  /** 洞这一刻的半宽、半高（格），没撑开时半宽是 0 */
  wide: number;
  tall: number;
  /** 那道线从长轴的哪儿到哪儿（−1～1，按开满的半高）、多亮 */
  line: { from: number; to: number; light: number };
  /** 薄雾出来几成；刚撑开、快合上时额外多亮 */
  haze: number;
  flare: number;
  /** 从正面看顺时针转过几圈 */
  turn: number;
};
const asleep: RiftShape = { wide: 0, tall: 0, line: { from: 0, to: 0, light: 0 }, haze: 0, flare: 0, turn: 0 };

export const riftShape = (r: Rift, t: number): RiftShape => {
  const since = t - r.line, full = r.wide ?? r.tall;
  if (since < -1e-9) return asleep;
  const reach = smoothstep01(since / (r.drawn ?? 0.035)), line = r.drawn === undefined ? { from: -reach, to: reach } : { from: -1, to: 2 * reach - 1 };
  if (r.open === undefined) {
    // 亮两下，第二下弱一截，再也撑不开
    const u = since / fizzle;
    return u >= 1 ? asleep : { ...asleep, tall: r.tall, line: { ...line, light: Math.max(Math.exp(-(((since - 0.05) / 0.045) ** 2)) * 1.2, 0.6 * Math.exp(-(((since - 0.19) / 0.06) ** 2))) } };
  }
  const age = t - r.open, { burst, settle, shut, die } = riftPace;
  if (age < 0) return { ...asleep, tall: r.tall, line: { ...line, light: clamp01(since / 0.02) } };
  const grown = age < burst ? (1 + overshoot) * easeOutQuad(age / burst) : age < burst + settle ? lerp(1 + overshoot, 1, smoothstep01((age - burst) / settle)) : 1 + creep * (age - burst - settle);
  const turn = (spin.rest * age + (spin.start - spin.rest) * spin.slowSec * (1 - Math.exp(-age / spin.slowSec))) / 360;
  const shutting = r.close === undefined ? 0 : (t - r.close) / shut;
  if (shutting >= 1) {
    const gone = (t - r.close! - shut) / die, k = 0.92 * (1 - gone) ** 0.7;
    return gone >= 1 ? asleep : { ...asleep, tall: r.tall, line: { from: -k, to: k, light: 1.25 * (1 - gone) ** 1.4 }, turn };
  }
  const c = Math.max(0, shutting);
  return {
    wide: full * grown * (1 - easeInQuad(c)),
    tall: r.tall * lerp(0.74, 1, Math.min(1, grown)) * Math.max(1, grown) * lerp(1, 0.92, c),
    line: { from: lerp(-1, -0.92, c), to: lerp(1, 0.92, c), light: Math.max(1 - age / 0.07, smoothstep(0.55, 1, c) * 1.25, 0) },
    haze: smoothstep(0, 0.28, age) * (1 - smoothstep(0.5, 1, c)),
    flare: Math.exp(-age / 0.09) + 0.8 * c * c,
    turn: turn + 0.12 * c * c,
  };
};

/** 光从哪儿来：开着时是洞心，还是一道线的时候是线亮着的那一截正中 */
export const riftHeart = (r: Rift, s: RiftShape): V3 => (s.wide > 0 ? r.at : vMad(r.at, riftAxes(r).y, (r.tall * (s.line.from + s.line.to)) / 2));

/** 洞面上的点：u、v 把洞口当 1，h 是离开洞面几格（正面是正的）。离洞口远了不跟着椭圆压扁 */
const onPlane = (r: Rift, { wide, tall }: Pick<RiftShape, 'wide' | 'tall'>, axes: ReturnType<typeof riftAxes>) => (radius: number, angle: number, h: number): V3 => {
  const across = lerp(wide, Math.max(wide, tall), smoothstep(1.2, 3, radius));
  return vMad(vMad(vMad(r.at, axes.x, across * radius * Math.cos(angle)), axes.y, tall * radius * Math.sin(angle)), axes.n, h);
};
const turnFull = Math.PI * 2;
/** 第几个、第几回的随机数 */
const dice = (seed: number, i: number, round = 0): Rng => mulberry32(seed * 7919 + i * 131 + round * 9973 + 17);

/** 星点：薄雾里百来颗，绕着往里掉；洞里再有二三十粒小的 */
const stars = { mist: 170, inside: 28 } as const;
export const riftStars = (r: Rift, t: number): GlowItem[] => {
  const s = riftShape(r, t), full = r.wide ?? r.tall;
  if (r.open === undefined || s.wide < 0.05 * full) return [];
  const place = onPlane(r, s, riftAxes(r)), out: GlowItem[] = [], here = Math.min(1, s.wide / full) * Math.max(0.3, s.haze), grain = 0.425 * (r.tall / 0.425) ** 0.55;
  for (let i = 0; i < stars.mist + stars.inside; i++) {
    const inside = i >= stars.mist, fixed = dice(r.seed, i), life = inside ? lerp(0.7, 1.5, fixed()) : lerp(1.4, 3, fixed()), clock = (t - r.open) / life + fixed(), round = Math.floor(clock), u = clock - round, rand = dice(r.seed + 1, i, round);
    const start = inside ? lerp(0.45, 0.88, rand()) : lerp(1.25, 2.75, Math.sqrt(rand())), radius = inside ? start * (1 - 0.75 * u ** 1.6) : start * (1 - 0.4 * u ** 1.6), angle = rand() * turnFull - turnFull * s.turn * 0.4 - 1.3 * Math.log(start / radius);
    const bright = rand() ** 3, w = grain * (inside ? lerp(0.006, 0.011, bright) : lerp(0.007, 0.028, bright)), twinkle = 0.75 + 0.25 * Math.sin(t * (7 + 9 * rand()) + rand() * turnFull);
    out.push({ a: place(radius, angle, r.tall * (inside ? 0.02 : lerp(0.03, 0.3, rand()))), w, color: lerpColor([0.42, 0.68, 1], [0.92, 0.97, 1], rand()), alpha: here * twinkle * lerp(inside ? 0.35 : 0.6, 1.3, bright) * smoothstep(0, 0.15, u) * (1 - smoothstep(0.72, 1, u)), hot: 0.9 * bright });
  }
  return out;
};
const lerpColor = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** 一片花瓣（frame 是第几张贴图）或一粒灰（frame −1） */
export type Flake = {
  at: V3;
  size: number;
  frame: number;
  /** 转了多少、翻了多少（弧度） */
  spin: number;
  tilt: number;
  /** 被裂缝照成蓝白几成 */
  cold: number;
};
export const petalFrames = 12;
/** 一口吸进去的、开着的时候接着往里走的、合上喷出来的，各多少（debris = 1） */
const flakes = { gulp: 210, stream: 70, spit: 150 } as const;
/** 往洞里走得多先慢后快 */
const inward = 1.8;
const looksOf = (rand: Rng) => { const ash = rand() < 0.35; return { frame: ash ? -1 : Math.floor(rand() * petalFrames), size: ash ? lerp(0.01, 0.024, rand()) : lerp(0.04, 0.07, rand()), a: rand() * turnFull, b: rand() * turnFull, quick: lerp(3, 11, rand()) }; };

export const riftFlakes = (r: Rift, t: number): Flake[] => {
  if (r.open === undefined || t < r.open - 0.11) return [];
  const open = r.open, much = r.debris ?? 1, axes = riftAxes(r), floor = (r.ground ?? -1e9) + 0.03, out: Flake[] = [], full = r.wide ?? r.tall, slow = (r.tall / 0.425) ** 0.35, end = r.close ?? Infinity;
  const onGround = (p: V3): V3 => [p[0], p[1], Math.max(floor, p[2])];
  /** 一片：几时起来、几秒进洞。先慢后快，绕着越转越急 */
  const pulled = (rand: Rng, born: number, life: number) => {
    const from = lerp(2.4, 7.5, rand() ** 0.8), angle = rand() * turnFull, height = r.tall * lerp(0.2, 5, rand() ** 1.5), look = looksOf(rand), place = onPlane(r, { wide: full, tall: r.tall }, axes);
    const where = (s: number): V3 => { const u = clamp01((s - born) / life), radius = lerp(from, 0.3, u ** inward); return onGround(place(radius, angle - 1.9 * Math.log(from / radius), height * (1 - u ** 2.2) + 0.02)); };
    const u = (t - born) / life;
    if (u < 0 || u >= 1) return;
    // 灰没到亮环就没了，不然是环上的一个个黑点
    const radius = lerp(from, 0.3, u ** inward), left = look.frame < 0 ? smoothstep(1.4, 2.2, radius) : smoothstep(0.35, 0.8, radius);
    out.push({ at: where(t), size: look.size * clamp01((t - born) / 0.06) * left, frame: look.frame, spin: look.a + look.quick * (t - born), tilt: look.b + look.quick * 0.8 * (t - born), cold: smoothstep(1.9, 1, radius) });
  };
  for (let i = 0; i < flakes.gulp * much; i++) { const rand = dice(r.seed + 2, i); pulled(rand, open - 0.1 + 0.4 * rand() ** 1.4, lerp(0.36, 0.66, rand()) * slow); }
  for (let i = 0; i < flakes.stream * much; i++) {
    const fixed = dice(r.seed + 3, i), life = lerp(0.42, 0.75, fixed()) * slow, clock = (t - open - 0.2) / life + fixed() - 1, round = Math.floor(clock), born = t - (clock - round) * life;
    if (round >= 0 && born + life * 0.8 < end) pulled(dice(r.seed + 4, i, round), born, life);
  }
  const spat = t - end - riftPace.shut * 0.8;
  if (spat > 0) for (let i = 0; i < flakes.spit * much; i++) {
    const rand = dice(r.seed + 5, i), life = lerp(0.7, 1.7, rand()), look = looksOf(rand), k = lerp(4.5, 8, rand()), speed = lerp(3, 13, rand() ** 1.4) * slow;
    if (spat >= life) continue;
    // 多半往正面喷，出来还带着一点转
    const d = vNorm(vMad(unitOnSphere(rand), axes.n, 0.8)), swirl = vCross(d, axes.n), start = onPlane(r, { wide: 0.2 * full, tall: r.tall }, axes)(rand() * 0.8, rand() * turnFull, 0);
    const where = (s: number): V3 => { const far = (speed / k) * (1 - Math.exp(-k * s)); return onGround(vMad(vMad([start[0], start[1], start[2] - lerp(0.5, 1.1, look.a / turnFull) * s * s], d, far), swirl, 0.35 * far)); };
    out.push({ at: where(spat), size: look.size * clamp01(spat / 0.03) * (1 - smoothstep(0.7, 1, spat / life)), frame: look.frame, spin: look.a + look.quick * spat, tilt: look.b + look.quick * 0.8 * spat, cold: Math.exp(-spat / 0.06) });
  }
  return out;
};

/** 裂缝照在人身上的光：洞面前头一盏冷蓝的，刚撑开、合上那一下冲一下。toward 往哪一点挪一截：亮环是一大圈，离脸近的那半边照得着脸 */
export const riftLights = (r: Rift, t: number, { gain = 1, toward }: { gain?: number; toward?: V3 } = {}): FxLight[] => {
  const s = riftShape(r, t), size = r.tall / 0.425, open = s.wide / (r.wide ?? r.tall), light = open * (1 + 0.6 * s.flare) + 0.35 * s.line.light;
  if (light <= 0.01) return [];
  const front = vMad(riftHeart(r, s), riftAxes(r).n, 0.7 * r.tall), at = toward ? vMad(front, vNorm(vSub(toward, front)), 1.2 * r.tall) : front;
  return [{ at, color: '#6fb4ff', intensity: 4 * gain * light * size ** 2, distance: 5 * size }];
};
