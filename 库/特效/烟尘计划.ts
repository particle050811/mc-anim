// 烟尘团的计划（纯模块，不引 react、three）：爆炸的火和黑烟、往上翻的尘柱、贴地推开的尘浪、撞墙喷出的尘、踩地的一小撮、音爆吸进胸口的尘，一团一团的出生表。
// 主 Agent 12-03（看了第一版）：烟别一团团棉花球，要软边、半透明、一缕一缕，深色烟和浅色尘分开；火要真火（白黄 → 橙 → 红、加色、边缘翻卷、胀开就碎）。
// 所以每团带速度（画的时候顺着画面里的速度拉长，stretch），火（fireBurst）单独一批，画在 烟尘团.tsx 的 FirePuffs（加色、按年龄从里往外蚀掉）。
// 用户 12-02 要古城的粒子、光特效到《设身处地10》的量级（层次：火球 → 黑烟 → 尘柱、尘浪 → 落尘），原版 poof、explosion 太小太少，在古城黑底上看不见。
// 每团按出生时刻和种子算成时间的纯函数（线性阻力 + 浮力的闭式解），任意一帧单独算结果一样，相邻两帧连续；画在 烟尘团.tsx（受场景灯：黑暗压暗、特效的动态光都照得到）。
// 坐标：场景坐标（Z 朝上，格）；时间：秒。颜色是 sRGB 数值 0～1（反照率，乘在灯上）；heat 是自发光（火），按 cool 秒的时间常数褪。
// 对象一律用类造（不用字面量）：渲染页的 V8 开着 DCHECK，同一处字面量的数字字段先整数后小数会让页面崩（粒子物理.ts 的 ParticlePhysics 同理）。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, type Rng } from '../../engine/core/数学.ts';

export type Rgb = readonly [number, number, number];

/** 一团烟尘的出生参数（PuffInit 里没给的取默认） */
export type PuffInit = {
  sec: number;
  p: V3;
  /** 初速度（格/秒） */
  v?: V3;
  /** 线性阻力（1/秒）：速度按 e^(−drag·t) 衰减，默认 2 */
  drag?: number;
  /** 浮力（格/秒²，正往上），默认 0 */
  rise?: number;
  /** 半径从 r0 长到 r1，时间常数 grow 秒 */
  r0: number;
  r1: number;
  grow?: number;
  /** 活多久（秒） */
  life: number;
  /** 不透明度峰值，默认 0.7；淡入 fadeIn 秒（默认 0.06），最后 fadeOut 那一段比例淡出（默认 0.55） */
  alpha?: number;
  fadeIn?: number;
  fadeOut?: number;
  color: Rgb;
  /** 活到最后时的颜色（默认同 color），中间按年龄插 */
  colorEnd?: Rgb;
  /** 初始热度 0～1（火）：自发光，时间常数 cool 秒（默认 0.2） */
  heat?: number;
  cool?: number;
  /** 绕视线转（弧度、弧度/秒） */
  angle?: number;
  spin?: number;
  /** 贴图变体 0～3 */
  tex?: number;
  /** 地面高度（场景 z）：团心不低于 地面 + 0.35 × 半径 */
  floor?: number;
  /** 往一点吸（音爆蓄力）：给了就不按速度、阻力走，从 p 沿一条弯的路线在 arrive 秒里加速到 to，到了就没；swirl 是绕 to 转的圈数 */
  to?: V3;
  arrive?: number;
  swirl?: number;
  /** 顺着速度拉长多少：画面里沿速度方向拉成 1 + stretch × 速度 ÷ 半径 倍（最多 3.2 倍），默认 0.06；0 = 一直是圆的 */
  stretch?: number;
};

export class Puff {
  readonly sec: number;
  readonly p: V3;
  readonly v: V3;
  readonly drag: number;
  readonly rise: number;
  readonly r0: number;
  readonly r1: number;
  readonly grow: number;
  readonly life: number;
  readonly alpha: number;
  readonly fadeIn: number;
  readonly fadeOut: number;
  readonly color: Rgb;
  readonly colorEnd: Rgb;
  readonly heat: number;
  readonly cool: number;
  readonly angle: number;
  readonly spin: number;
  readonly tex: number;
  readonly floor: number;
  readonly to: V3 | null;
  readonly arrive: number;
  readonly swirl: number;
  readonly stretch: number;
  constructor(o: PuffInit) {
    this.sec = o.sec;
    this.p = o.p;
    this.v = o.v ?? [0, 0, 0];
    this.drag = o.drag ?? 2;
    this.rise = o.rise ?? 0;
    this.r0 = o.r0;
    this.r1 = o.r1;
    this.grow = Math.max(1e-3, o.grow ?? 0.5);
    this.life = o.life;
    this.alpha = o.alpha ?? 0.7;
    this.fadeIn = Math.max(1e-3, o.fadeIn ?? 0.06);
    this.fadeOut = clamp01(o.fadeOut ?? 0.55);
    this.color = o.color;
    this.colorEnd = o.colorEnd ?? o.color;
    this.heat = o.heat ?? 0;
    this.cool = Math.max(1e-3, o.cool ?? 0.2);
    this.angle = o.angle ?? 0;
    this.spin = o.spin ?? 0;
    this.tex = o.tex ?? 0;
    this.floor = o.floor ?? -1e9;
    this.to = o.to ?? null;
    this.arrive = Math.max(1e-3, o.arrive ?? 0.5);
    this.swirl = o.swirl ?? 0;
    this.stretch = o.stretch ?? 0.06;
  }
}

/** 一团在某一刻的样子：中心、半径、不透明度、颜色（sRGB）、热度、转角、贴图变体、这一刻的速度、年龄（0～1）、拉长系数 */
export class PuffState {
  p: V3;
  r: number;
  alpha: number;
  color: [number, number, number];
  heat: number;
  angle: number;
  tex: number;
  v: V3;
  age: number;
  stretch: number;
  constructor(p: V3, r: number, alpha: number, color: [number, number, number], heat: number, angle: number, tex: number, v: V3, age: number, stretch: number) {
    this.p = p;
    this.r = r;
    this.alpha = alpha;
    this.color = color;
    this.heat = heat;
    this.angle = angle;
    this.tex = tex;
    this.v = v;
    this.age = age;
    this.stretch = stretch;
  }
}

/** 出生前一点点也算（帧时刻相减的浮点误差，出生那一帧要画） */
const EPS = 1e-6;

/** 一团在 sec 那一刻的样子；没出生、已经散了返回 null */
export const puffAt = (f: Puff, sec: number): PuffState | null => {
  const t = sec - f.sec;
  if (t < -EPS || t >= f.life) return null;
  const tau = Math.max(0, t);
  const age = tau / f.life;
  let p: V3;
  let v: V3;
  if (f.to) {
    // 往 to 吸：路线是从 p 往 to 的直线上绕 to 转 swirl 圈的螺线，进度 u⁴（越近越快），到了就没
    const u = Math.min(1, tau / f.arrive);
    if (u >= 1) return null;
    const k = u * u * u * u;
    const d: V3 = [f.p[0] - f.to[0], f.p[1] - f.to[1], f.p[2] - f.to[2]];
    const ang = f.swirl * 2 * Math.PI * k;
    const c = Math.cos(ang), s = Math.sin(ang);
    // 绕竖直轴转（水平分量转、竖直分量照比例缩）
    const shrink = 1 - k;
    p = [f.to[0] + (d[0] * c - d[1] * s) * shrink, f.to[1] + (d[0] * s + d[1] * c) * shrink, f.to[2] + d[2] * shrink];
    // 速度按 1/240 秒后的位置差（只用来拉长）
    const u2 = Math.min(1, (tau + 1 / 240) / f.arrive), k2 = u2 * u2 * u2 * u2, a2 = f.swirl * 2 * Math.PI * k2, c2 = Math.cos(a2), s2 = Math.sin(a2);
    v = [(f.to[0] + (d[0] * c2 - d[1] * s2) * (1 - k2) - p[0]) * 240, (f.to[1] + (d[0] * s2 + d[1] * c2) * (1 - k2) - p[1]) * 240, (f.to[2] + d[2] * (1 - k2) - p[2]) * 240];
  } else {
    const k = f.drag;
    const e = Math.exp(-k * tau);
    const g = k > 1e-6 ? (1 - e) / k : tau; // ∫e^(−k t)
    const h = k > 1e-6 ? (tau - g) / k : (tau * tau) / 2; // ∫∫ 浮力那一项
    p = [f.p[0] + f.v[0] * g, f.p[1] + f.v[1] * g, f.p[2] + f.v[2] * g + f.rise * h];
    v = [f.v[0] * e, f.v[1] * e, f.v[2] * e + f.rise * g];
  }
  const r = f.r1 - (f.r1 - f.r0) * Math.exp(-tau / f.grow);
  if (p[2] < f.floor + 0.35 * r) {
    p = [p[0], p[1], f.floor + 0.35 * r];
    v = [v[0], v[1], Math.max(0, v[2])];
  }
  const fadeIn = Math.min(1, tau / f.fadeIn);
  const outStart = 1 - f.fadeOut;
  const fadeOut = age <= outStart ? 1 : Math.pow(clamp01((1 - age) / Math.max(1e-6, f.fadeOut)), 1.3);
  const alpha = f.alpha * fadeIn * fadeIn * (3 - 2 * fadeIn) * fadeOut;
  if (alpha <= 0.002 || r <= 0) return null;
  const color: [number, number, number] = [lerp(f.color[0], f.colorEnd[0], age), lerp(f.color[1], f.colorEnd[1], age), lerp(f.color[2], f.colorEnd[2], age)];
  return new PuffState(p, r, alpha, color, f.heat * Math.exp(-tau / f.cool), f.angle + f.spin * tau, f.tex, v, age, f.stretch);
};

/** 一批在 sec 那一刻看得见的（按出生表的顺序） */
export const puffsAt = (puffs: readonly Puff[], sec: number): PuffState[] => {
  const out: PuffState[] = [];
  for (const f of puffs) {
    const s = puffAt(f, sec);
    if (s) out.push(s);
  }
  return out;
};

/** 这一批最晚散完的时刻 */
export const puffsEndSec = (puffs: readonly Puff[]) => puffs.reduce((m, f) => Math.max(m, f.sec + f.life), -Infinity);

// ======================= 几种常用的放法 =======================
/** 尘的颜色：古城的深板岩、幽匿地面扬起来偏冷的浅灰（和黑烟分开）；爆炸的黑烟；砂石的暖灰 */
export const dustColors = {
  deepslate: [0.5, 0.5, 0.53] as Rgb,
  soot: [0.1, 0.09, 0.085] as Rgb,
  stone: [0.58, 0.56, 0.53] as Rgb,
  ash: [0.3, 0.29, 0.29] as Rgb,
};

const unit = (rand: Rng): V3 => {
  const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};
const norm = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]);
  return n < 1e-9 ? [0, 0, 1] : [v[0] / n, v[1] / n, v[2] / n];
};
/** n 的两根垂直轴 */
export const planeAxes = (n: V3): [V3, V3] => {
  const ref: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = norm([n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]]);
  const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [u, v];
};

/** 火：爆点一团火往外胀（0.1～0.25 秒胀到 radius），越往外越凉（白黄 → 橙 → 红），胀开就从边上蚀碎（FirePuffs 按年龄蚀），不留烟（烟另给 smokePlume） */
export const fireBurst = (o: { sec: number; at: V3; radius: number; count?: number; floor?: number; seed?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 4093 + 57);
  const n = o.count ?? 28;
  return Array.from({ length: n }, (_, i) => {
    const d = unit(rand);
    const dir = norm([d[0], d[1], d[2] * 0.6 + 0.3]);
    // 外圈的跑得远、凉得快；里头的慢、热得久
    const outer = Math.sqrt(rand());
    const reach = o.radius * (0.3 + 0.7 * outer);
    const drag = 9 + 5 * rand();
    const start = 0.15 * o.radius * rand();
    // 比闪光晚一帧左右起：头 1～2 帧只有小白热核和放射光芒（主 Agent 12-03「起爆那 0～2 帧的大白光球像灯泡」）
    return new Puff({
      sec: o.sec + 0.012 + 0.02 * rand(),
      p: [o.at[0] + dir[0] * start, o.at[1] + dir[1] * start, o.at[2] + dir[2] * start],
      v: [dir[0] * reach * drag, dir[1] * reach * drag, dir[2] * reach * drag],
      drag,
      rise: (3 + 3 * rand()) * drag * 0.25,
      r0: o.radius * (0.12 + 0.08 * rand()),
      r1: o.radius * (0.38 + 0.26 * rand()) * (1.1 - 0.3 * outer),
      grow: 0.06 + 0.06 * rand(),
      life: 0.24 + 0.24 * rand() * (1.2 - 0.6 * outer),
      alpha: 1,
      fadeIn: 0.012,
      fadeOut: 0.45,
      color: [1, 1, 1],
      // 里头的最热也只到 0.85：一团只有中心发白黄，几层叠着才白（全 1 的话头五帧整团是白的）
      heat: 0.85 - 0.2 * outer,
      cool: (0.12 + 0.14 * rand()) * (1.25 - 0.6 * outer),
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 5,
      tex: i % 4,
      floor: o.floor,
      stretch: 0.035,
    });
  });
};

/** 黑烟：火碎了以后从火里冒出来（晚 0.06～0.3 秒、一开始带一点余热），往上翻、往外散、一缕一缕；radius 是火有多大（格） */
export const smokePlume = (o: { sec: number; at: V3; radius: number; count?: number; floor?: number; seed?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 7919 + 101);
  const n = o.count ?? 40;
  return Array.from({ length: n }, (_, i) => {
    const d = unit(rand);
    const dir = norm([d[0], d[1], Math.abs(d[2]) * 0.8 + 0.25]);
    const start = o.radius * (0.15 + 0.55 * rand());
    const drag = 1.5 + 1.0 * rand();
    const out = (1.5 + 3.5 * rand()) * drag * 0.5;
    return new Puff({
      sec: o.sec + 0.06 + 0.24 * rand(),
      p: [o.at[0] + dir[0] * start, o.at[1] + dir[1] * start, o.at[2] + dir[2] * start * 0.6],
      v: [dir[0] * out, dir[1] * out, dir[2] * out + 1.5],
      drag,
      // 浮力的终速 = rise / drag：每秒往上翻 1.5～3.5 格
      rise: (1.5 + 2 * rand()) * drag,
      r0: o.radius * (0.22 + 0.14 * rand()),
      r1: o.radius * (0.8 + 0.7 * rand()),
      grow: 0.6 + 0.7 * rand(),
      life: 2.2 + 1.6 * rand(),
      alpha: 0.32 + 0.16 * rand(),
      fadeIn: 0.14,
      fadeOut: 0.65,
      color: dustColors.soot,
      colorEnd: dustColors.ash,
      heat: 0.3 * rand(),
      cool: 0.15 + 0.1 * rand(),
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.8,
      tex: i % 4,
      floor: o.floor,
      stretch: 0.08,
    });
  });
};

/** 尘柱：地上一柱往上翻的尘（爆炸、砸地），越高越往外开成蘑菇；height 是柱顶大约多高（格） */
export const dustColumn = (o: { sec: number; at: V3; height: number; radius: number; count?: number; color?: Rgb; floor?: number; seed?: number; spreadSec?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 6007 + 13);
  const n = o.count ?? 60;
  const color = o.color ?? dustColors.deepslate;
  return Array.from({ length: n }, (_, i) => {
    const frac = (i + rand()) / n; // 越往后出生的翻得越高
    const ang = rand() * Math.PI * 2;
    const rr = o.radius * 0.6 * Math.sqrt(rand());
    const drag = 1.6 + 0.8 * rand();
    // 竖直走 height × frac：v/drag ≈ 距离（浮力补一点）
    const vz = (o.height * (0.35 + 0.75 * frac) * drag) / 1.25;
    const out = o.radius * (0.4 + 1.8 * frac * frac) * drag * 0.5;
    return new Puff({
      sec: o.sec + (o.spreadSec ?? 0.25) * frac * rand(),
      p: [o.at[0] + Math.cos(ang) * rr, o.at[1] + Math.sin(ang) * rr, o.at[2] + 0.2 * rand()],
      v: [Math.cos(ang) * out, Math.sin(ang) * out, vz],
      drag,
      rise: 0.6 + 0.6 * rand(),
      r0: o.radius * (0.3 + 0.2 * rand()),
      r1: o.radius * (0.8 + 0.9 * frac) * (0.8 + 0.4 * rand()),
      grow: 0.5 + 0.6 * rand(),
      life: 3.2 + 2.2 * rand(),
      alpha: 0.3 + 0.15 * rand(),
      fadeIn: 0.05,
      fadeOut: 0.65,
      color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.6,
      tex: (i * 3 + 1) % 4,
      floor: o.floor,
    });
  });
};

/** 尘浪：贴着地往外推开的一圈尘（爆炸、重落地、砸地）。radius：最后推到多远（格），height：浪头多高 */
export const dustRing = (o: { sec: number; at: V3; radius: number; height?: number; count?: number; color?: Rgb; floor?: number; seed?: number; speed?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 4049 + 29);
  const n = o.count ?? 48;
  const color = o.color ?? dustColors.deepslate;
  const height = o.height ?? Math.max(0.6, o.radius * 0.18);
  return Array.from({ length: n }, (_, i) => {
    const ang = ((i + rand() * 0.8) / n) * Math.PI * 2;
    const drag = o.speed ?? 3.2 + 1.2 * rand();
    const reach = o.radius * (0.7 + 0.35 * rand());
    const start = o.radius * 0.12 * rand();
    return new Puff({
      sec: o.sec + 0.02 * rand(),
      p: [o.at[0] + Math.cos(ang) * start, o.at[1] + Math.sin(ang) * start, o.at[2] + 0.15 * height],
      v: [Math.cos(ang) * reach * drag, Math.sin(ang) * reach * drag, height * (0.4 + 0.6 * rand()) * drag * 0.4],
      drag,
      rise: 0.3,
      r0: height * (0.35 + 0.2 * rand()),
      r1: height * (1.0 + 0.7 * rand()),
      grow: 0.35 + 0.3 * rand(),
      life: 1.6 + 1.2 * rand(),
      alpha: 0.4 + 0.16 * rand(),
      fadeIn: 0.04,
      fadeOut: 0.7,
      color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 1.2,
      tex: (i + 2) % 4,
      floor: o.floor,
    });
  });
};

/** 一股往一个方向喷的尘（撞墙从洞里喷出来、踩地往后踢、碎块落地扬起）：dir 方向，cone 是散开的半角（弧度），speed 格/秒 */
export const dustJet = (o: { sec: number; at: V3; dir: V3; speed: number; count?: number; cone?: number; size?: number; life?: number; color?: Rgb; floor?: number; seed?: number; spreadSec?: number; alpha?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 3001 + 7);
  const n = o.count ?? 12;
  const color = o.color ?? dustColors.deepslate;
  const dir = norm(o.dir);
  const [u, w] = planeAxes(dir);
  const cone = o.cone ?? 0.6;
  const size = o.size ?? 0.5;
  return Array.from({ length: n }, (_, i) => {
    const a = rand() * Math.PI * 2, c = Math.tan(cone) * Math.sqrt(rand());
    const d = norm([dir[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * c, dir[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * c, dir[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * c]);
    const sp = o.speed * (0.45 + 0.65 * rand());
    const drag = 3 + 2.5 * rand();
    return new Puff({
      sec: o.sec + (o.spreadSec ?? 0.05) * rand(),
      p: [o.at[0] + (rand() - 0.5) * size * 0.6, o.at[1] + (rand() - 0.5) * size * 0.6, o.at[2] + (rand() - 0.5) * size * 0.6],
      v: [d[0] * sp, d[1] * sp, d[2] * sp],
      drag,
      rise: 0.5,
      r0: size * (0.35 + 0.25 * rand()),
      r1: size * (1.1 + 0.9 * rand()),
      grow: 0.3 + 0.35 * rand(),
      life: (o.life ?? 1.6) * (0.7 + 0.6 * rand()),
      alpha: (o.alpha ?? 0.5) * (0.8 + 0.3 * rand()),
      fadeIn: 0.03,
      fadeOut: 0.7,
      color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 1.5,
      tex: (i + 1) % 4,
      floor: o.floor,
    });
  });
};

/** 尘墙：沿一条线（沟）往两边翻起来的尘（音爆轰出沟、监守者冲过去）：from → to，side 往两边推多远，height 多高 */
export const dustWalls = (o: { sec: number; from: V3; to: V3; speed?: number; side: number; height: number; count?: number; color?: Rgb; floor?: number; seed?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 2083 + 17);
  const n = o.count ?? 60;
  const color = o.color ?? dustColors.deepslate;
  const d: V3 = [o.to[0] - o.from[0], o.to[1] - o.from[1], o.to[2] - o.from[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  const f = norm(d);
  const side = norm([f[1], -f[0], 0]);
  return Array.from({ length: n }, (_, i) => {
    const k = (i + rand()) / n;
    const s = i % 2 ? 1 : -1;
    const drag = 2.8 + 1.4 * rand();
    const reach = o.side * (0.6 + 0.6 * rand());
    const up = o.height * (0.5 + 0.7 * rand());
    return new Puff({
      sec: o.sec + (o.speed ? (k * len) / o.speed : 0) + 0.03 * rand(),
      p: [o.from[0] + d[0] * k + side[0] * s * 0.4, o.from[1] + d[1] * k + side[1] * s * 0.4, o.from[2] + d[2] * k],
      v: [side[0] * s * reach * drag + f[0] * 2, side[1] * s * reach * drag + f[1] * 2, up * drag * 0.8],
      drag,
      rise: 0.4,
      r0: o.height * (0.25 + 0.15 * rand()),
      r1: o.height * (0.7 + 0.5 * rand()),
      grow: 0.4 + 0.4 * rand(),
      life: 2.2 + 1.6 * rand(),
      alpha: 0.4 + 0.16 * rand(),
      fadeIn: 0.04,
      fadeOut: 0.7,
      color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 1.0,
      tex: (i + 3) % 4,
      floor: o.floor,
    });
  });
};

/** 往一点吸的尘（音爆蓄力）：从 to 周围 radius 格的一圈（偏地面）出生，在 [sec0, sec1) 里陆续出生，每团 arrive 秒吸进 to */
export const suctionDust = (o: { sec0: number; sec1: number; to: V3; radius: number; ground: number; count?: number; color?: Rgb; seed?: number; size?: number }): Puff[] => {
  const rand = mulberry32((o.seed ?? 1) * 1301 + 3);
  const n = o.count ?? 40;
  const color = o.color ?? dustColors.deepslate;
  const size = o.size ?? 0.35;
  return Array.from({ length: n }, (_, i) => {
    const birth = lerp(o.sec0, o.sec1, (i + rand()) / n);
    const arrive = 0.45 + 0.35 * rand();
    const ang = rand() * Math.PI * 2;
    const rr = o.radius * (0.55 + 0.45 * rand());
    return new Puff({
      sec: birth,
      p: [o.to[0] + Math.cos(ang) * rr, o.to[1] + Math.sin(ang) * rr, o.ground + 0.2 + rand() * (o.to[2] - o.ground) * 1.3],
      to: o.to,
      arrive,
      swirl: (rand() < 0.5 ? -1 : 1) * (0.15 + 0.25 * rand()),
      r0: size * (0.7 + 0.5 * rand()),
      r1: size * 0.25,
      grow: arrive * 0.8,
      life: arrive,
      alpha: 0.5,
      fadeIn: 0.12,
      fadeOut: 0.2,
      color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 4,
      tex: i % 4,
    });
  });
};
