// 发光火星（纯模块）：打中喷出的几百颗火星、火花沿刀刃一溜、贴地滑行一路铲出的火星，都按种子和出生时刻算成时间的纯函数：任意一帧单独算结果一样，相邻帧连续（不每帧重新随机）。
// 每颗：出生点、初速度（锥或扇面）、线性阻力 + 重力的解析轨迹（v' = −k·v + g），落地弹 1～2 下（竖直按 bounce 弹回、水平打折），弹不起来就贴地滑停，之后当余烬躺着慢慢暗。
// 颜色按「温度」褪：白热 → 黄 → 橙 → 暗红（palette 换成电光蓝、幽匿青、金）；画成两头圆的亮线，头在这一刻、尾在 shutter 秒前，所以快的拉成长线、慢下来缩成点。
// 输出 GlowItem（光片.tsx 一次画完，加色、不吃雾）。坐标：场景坐标（Z 朝上，1 = 1 格 = 1 米）；时间：秒。为什么要这么多：用户 12-02 要原片那样几百上千颗发光的，第一版几颗小火星在古城黑底上看不见。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import type { GlowItem, Rgb } from './命中火花状态.ts';
import { vAdd, vBasis, vDot, vLen, vMad, vNorm, vRotate, vScale, vSub } from './向量.ts';

export type SparkPalette = 'steel' | 'gold' | 'electric' | 'sculk';

export type SparkEmitter = {
  /** 开始喷的时刻（秒） */
  sec: number;
  at: V3;
  /** 给了就沿 at → to 撒出生点：一下喷完时按 sweepSec 从 at 扫到 to（火花沿刀刃一溜）；持续喷（emitSec > 0）时出生点跟着时间走（贴地滑行） */
  to?: V3;
  /** 一下喷完时从 at 扫到 to 用几秒，默认 0（同时出生） */
  sweepSec?: number;
  /** 持续喷几秒，默认 0 = 一下喷完 */
  emitSec?: number;
  /** 持续喷时出生点沿 at → to 怎么走：linear 匀速，decel 匀减速（滑停，位置按 1 − (1 − u)²），默认 linear */
  emitPath?: 'linear' | 'decel';
  count: number;
  /** 主方向（不必是单位向量） */
  dir: V3;
  /** 锥的半角（度）；给了 fanNormal 是扇面里的半角，180 = 一整圈 */
  spread: number;
  /** 扇面的法线：火星压在和它垂直的面里喷（刀对爪一大扇、箭扎进去一圈、刀劈炮弹沿切面） */
  fanNormal?: V3;
  /** 扇面厚度（度，往面外偏的最大角），默认 8 */
  fanThickness?: number;
  /** 往中心收：0 = 均匀，1 = 大多挤在主方向，默认 0.35 */
  focus?: number;
  /** 初速度范围（米/秒），慢的多 */
  speed: readonly [number, number];
  /** 线性阻力（1/秒），默认 5：v0 / k 就是最远飞多远 */
  drag?: number;
  /** 重力（米/秒²），默认 14 */
  gravity?: number;
  /** 地面高度（场景 z），不给就不落地 */
  ground?: number;
  /** 落地竖直弹回比例，默认 0.35 */
  bounce?: number;
  /** 飞着的寿命范围（秒）：到这一刻还没落地就烧完灭掉 */
  life: readonly [number, number];
  /** 落地以后余烬还亮几秒，默认 [0.15, 0.3] */
  ember?: readonly [number, number];
  /** 亮线半宽（格），默认 0.016 */
  width?: number;
  palette?: SparkPalette;
  /** 起始温度（1 = 白热），默认 1 */
  heat?: number;
  /** 拉线的快门（秒），默认 1/45 */
  shutter?: number;
  /** 亮度倍数，默认 1 */
  intensity?: number;
  seed: number;
};

// 温度 → 颜色（sRGB 数值），温度 0～1 分段线性
const RAMPS: Record<SparkPalette, readonly (readonly [number, Rgb])[]> = {
  steel: [[0, [0.45, 0.05, 0.02]], [0.22, [0.95, 0.28, 0.05]], [0.45, [1, 0.6, 0.16]], [0.72, [1, 0.88, 0.52]], [1, [1, 1, 0.95]]],
  gold: [[0, [0.45, 0.16, 0]], [0.3, [1, 0.52, 0.04]], [0.62, [1, 0.84, 0.24]], [1, [1, 1, 0.82]]],
  electric: [[0, [0.04, 0.1, 0.45]], [0.35, [0.16, 0.45, 1]], [0.7, [0.5, 0.82, 1]], [1, [0.94, 0.99, 1]]],
  sculk: [[0, [0.02, 0.22, 0.26]], [0.4, [0.08, 0.7, 0.75]], [0.75, [0.48, 1, 0.94]], [1, [0.94, 1, 1]]],
};
export const heatColor = (palette: SparkPalette, heat: number): Rgb => {
  const ramp = RAMPS[palette];
  const t = clamp01(heat);
  for (let i = 1; i < ramp.length; i++) {
    const [h1, c1] = ramp[i]!;
    if (t <= h1) {
      const [h0, c0] = ramp[i - 1]!;
      const k = (t - h0) / (h1 - h0);
      return [lerp(c0[0], c1[0], k), lerp(c0[1], c1[1], k), lerp(c0[2], c1[2], k)];
    }
  }
  return ramp[ramp.length - 1]![1];
};

// 一颗火星的一段运动：fly（阻力 + 重力）、slide（贴地、水平指数减速）、rest（不动）。t0 是这段开始的年龄（秒）
type Seg = { kind: 'fly' | 'slide' | 'rest'; t0: number; p0: V3; v0: V3 };
type Spark = { born: number; segs: Seg[]; landAge: number | null; death: number; width: number; heat0: number; cool: number; flicker: number; phase: number; k: number; g: number };

const SLIDE_DECAY = 7;

const flyPos = (s: Seg, tau: number, k: number, g: number): V3 => {
  if (k > 1e-6) {
    const f = (1 - Math.exp(-k * tau)) / k;
    return [s.p0[0] + s.v0[0] * f, s.p0[1] + s.v0[1] * f, s.p0[2] + s.v0[2] * f - (g * (tau - f)) / k];
  }
  return [s.p0[0] + s.v0[0] * tau, s.p0[1] + s.v0[1] * tau, s.p0[2] + s.v0[2] * tau - 0.5 * g * tau * tau];
};
const flyVel = (s: Seg, tau: number, k: number, g: number): V3 => {
  if (k > 1e-6) {
    const e = Math.exp(-k * tau);
    return [s.v0[0] * e, s.v0[1] * e, s.v0[2] * e - (g * (1 - e)) / k];
  }
  return [s.v0[0], s.v0[1], s.v0[2] - g * tau];
};
const segPos = (s: Seg, tau: number, k: number, g: number): V3 => {
  if (s.kind === 'fly') return flyPos(s, tau, k, g);
  if (s.kind === 'slide') {
    const f = (1 - Math.exp(-SLIDE_DECAY * tau)) / SLIDE_DECAY;
    return [s.p0[0] + s.v0[0] * f, s.p0[1] + s.v0[1] * f, s.p0[2]];
  }
  return s.p0;
};

/** 飞的这一段在 [0, maxTau] 里第一次落到 ground 的时刻（没落到给 null）。竖直速度单调减，过了最高点 z 单调降，二分 */
const groundHit = (s: Seg, maxTau: number, k: number, g: number, ground: number): number | null => {
  const z = (tau: number) => flyPos(s, tau, k, g)[2];
  if (z(maxTau) > ground) return null;
  const vz0 = s.v0[2];
  let lo = vz0 > 0 && g > 0 ? (k > 1e-6 ? Math.log(1 + (k * vz0) / g) / k : vz0 / g) : 0;
  lo = Math.min(lo, maxTau);
  if (z(lo) <= ground) return lo;
  let hi = maxTau;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (z(mid) > ground) lo = mid;
    else hi = mid;
  }
  return hi;
};

const sampleDir = (e: SparkEmitter, rand: () => number): V3 => {
  const d = vNorm(e.dir);
  const focus = e.focus ?? 0.35;
  const spread = (Math.min(180, Math.max(0, e.spread)) * Math.PI) / 180;
  if (e.fanNormal) {
    const n = vNorm(e.fanNormal);
    // 主方向压进扇面；主方向顺着法线时随便取面里一个方向
    let center = vSub(d, vScale(n, vDot(d, n)));
    center = vLen(center) > 1e-6 ? vNorm(center) : vBasis(n)[0];
    const u = rand() * 2 - 1;
    const psi = Math.sign(u) * Math.abs(u) ** (1 + 2 * focus) * spread;
    const inPlane = vRotate(center, n, psi);
    const tilt = ((rand() * 2 - 1) * (e.fanThickness ?? 8) * Math.PI) / 180;
    return vNorm(vMad(vScale(inPlane, Math.cos(tilt)), n, Math.sin(tilt)));
  }
  const [e1, e2] = vBasis(d);
  const u = rand() ** (1 + 2 * focus);
  const cosT = 1 - u * (1 - Math.cos(spread));
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const phi = rand() * Math.PI * 2;
  return vNorm(vAdd(vScale(d, cosT), vAdd(vScale(e1, sinT * Math.cos(phi)), vScale(e2, sinT * Math.sin(phi)))));
};

const buildSparks = (e: SparkEmitter): Spark[] => {
  const rand = mulberry32((e.seed >>> 0) * 2654435761 + 0x5bd1e995);
  const k = e.drag ?? 5;
  const g = e.gravity ?? 14;
  const bounce = e.bounce ?? 0.35;
  const emitSec = e.emitSec ?? 0;
  const [ember0, ember1] = e.ember ?? [0.15, 0.3];
  const out: Spark[] = [];
  for (let i = 0; i < e.count; i++) {
    // 出生：持续喷的按序号分层撒开（任何时刻都有在喷的），一下喷完的沿刀刃按 sweepSec 扫过去
    const f = (i + rand()) / Math.max(1, e.count);
    let born = e.sec;
    let p0: V3 = [...e.at];
    if (emitSec > 0) {
      born = e.sec + f * emitSec;
      if (e.to) p0 = vAdd(e.at, vScale(vSub(e.to, e.at), e.emitPath === 'decel' ? 1 - (1 - f) ** 2 : f));
    } else if (e.to) {
      const along = rand();
      born = e.sec + along * (e.sweepSec ?? 0);
      p0 = vAdd(e.at, vScale(vSub(e.to, e.at), along));
    }
    const dir = sampleDir(e, rand);
    const speed = lerp(e.speed[0], e.speed[1], rand() ** 1.6);
    const life = lerp(e.life[0], e.life[1], rand());
    const ember = lerp(ember0, ember1, rand());
    if (e.ground !== undefined && p0[2] < e.ground + 0.01) p0[2] = e.ground + 0.01;
    const segs: Seg[] = [{ kind: 'fly', t0: 0, p0, v0: vScale(dir, speed) }];
    let landAge: number | null = null;
    let death = life;
    if (e.ground !== undefined) {
      // 落地、弹、滑：最多弹 2 下，弹起不到 0.6 米/秒就贴地滑
      for (let bounces = 0; bounces < 3; bounces++) {
        const s = segs[segs.length - 1]!;
        const limit = (landAge === null ? life : landAge + ember) - s.t0;
        if (limit <= 0) break;
        const hit = groundHit(s, limit, k, g, e.ground);
        if (hit === null) break;
        const age = s.t0 + hit;
        if (landAge === null) {
          landAge = age;
          death = age + ember;
        }
        const p = flyPos(s, hit, k, g);
        const v = flyVel(s, hit, k, g);
        p[2] = e.ground + 0.01;
        const up = -v[2] * bounce;
        if (bounces < 2 && up > 0.6) segs.push({ kind: 'fly', t0: age, p0: p, v0: [v[0] * 0.55, v[1] * 0.55, up] });
        else {
          segs.push({ kind: 'slide', t0: age, p0: p, v0: [v[0] * 0.5, v[1] * 0.5, 0] });
          break;
        }
      }
    }
    out.push({ born, segs, landAge, death, width: (e.width ?? 0.016) * lerp(0.6, 1.4, rand()), heat0: (e.heat ?? 1) * lerp(0.85, 1, rand()), cool: life * lerp(0.45, 0.7, rand()), flicker: lerp(5, 11, rand()), phase: rand() * Math.PI * 2, k, g });
  }
  return out;
};

const cache = new WeakMap<SparkEmitter, Spark[]>();
const sparksOf = (e: SparkEmitter) => {
  let s = cache.get(e);
  if (!s) {
    s = buildSparks(e);
    cache.set(e, s);
  }
  return s;
};

const posAt = (s: Spark, age: number): V3 => {
  let seg = s.segs[0]!;
  for (const x of s.segs) if (x.t0 <= age) seg = x;
  return segPos(seg, Math.max(0, age - seg.t0), s.k, s.g);
};

/** 这个发射器画到几秒为止（不含） */
export const sparkEndSec = (e: SparkEmitter) => e.sec + (e.emitSec ?? 0) + (e.sweepSec ?? 0) + e.life[1] + (e.ember?.[1] ?? 0.3) + 0.05;

/** 每颗这一刻的状态（碎屑方块借这套轨迹、测试也用）：位置、年龄、灭的年龄、第一次落地的年龄；没出生或已灭给 null */
export type SparkState = { p: V3; age: number; death: number; landAge: number | null; index: number };
export const sparkStatesAt = (e: SparkEmitter, sec: number): (SparkState | null)[] =>
  sparksOf(e).map((s, index) => {
    const age = sec - s.born;
    if (age < -1e-6 || age >= s.death) return null;
    return { p: posAt(s, Math.max(0, age)), age: Math.max(0, age), death: s.death, landAge: s.landAge, index };
  });

/** 一个发射器这一刻的亮线 */
export const sparkGlows = (e: SparkEmitter, sec: number): GlowItem[] => {
  if (sec < e.sec - 1e-6 || sec >= sparkEndSec(e)) return [];
  const palette = e.palette ?? 'steel';
  const shutter = e.shutter ?? 1 / 45;
  const intensity = e.intensity ?? 1;
  const out: GlowItem[] = [];
  for (const s of sparksOf(e)) {
    const age = sec - s.born;
    if (age < -1e-6 || age >= s.death) continue;
    const a = Math.max(0, age);
    const landed = s.landAge !== null && a >= s.landAge;
    // 温度：飞着按 cool 褪，落了地褪得慢一些（余烬）
    const heat = landed ? s.heat0 * Math.exp(-s.landAge! / s.cool) * Math.exp(-(a - s.landAge!) / (s.cool * 2.2)) : s.heat0 * Math.exp(-a / s.cool);
    const head = posAt(s, a);
    const tail = posAt(s, Math.max(0, a - shutter));
    // 快灭的最后 25% 淡出；余烬按 5～11 Hz 轻轻闪（按年龄的正弦，帧和帧之间连续）
    const fade = clamp01((s.death - a) / (0.25 * Math.max(0.05, s.death - (landed ? s.landAge! : 0))));
    const flick = landed ? 0.82 + 0.18 * Math.sin(s.phase + s.flicker * a * Math.PI * 2) : 1;
    const alpha = intensity * (0.3 + 0.7 * clamp01(heat)) * fade * flick;
    if (alpha < 0.01) continue;
    out.push({ a: tail, b: head, w: s.width * (0.5 + 0.5 * clamp01(heat)), color: heatColor(palette, heat), alpha, hot: 0.8 * clamp01(heat), bias: 0.05 });
  }
  return out;
};

/** 一串发射器这一刻的亮线 */
export const sparksGlows = (emitters: readonly SparkEmitter[], sec: number): GlowItem[] => emitters.flatMap((e) => sparkGlows(e, sec));

