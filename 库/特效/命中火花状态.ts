// 命中火花的逐帧样子（纯模块）：接触点一下亮核 + 一圈淡光晕 + 几条往外甩、越飞越慢越短的亮线，0.1～0.2 秒。
// 输出 GlowItem（光片.tsx 一次画完）：圆点或两头圆的亮线，颜色是 sRGB 数值、在画面数值上叠加（不过色调映射、不吃雾）。
// 亮线方向按种子随机；给了 dir 就往 dir 那边偏（focus 越大锥越窄）。亮核小、褪得快，不糊满屏。坐标：场景坐标（格）；时间：秒。
import type { V3 } from '../../engine/core/坐标.ts';
import { clamp01, lerp, mulberry32 } from '../../engine/core/数学.ts';
import { START_EPS } from './冲击扭曲状态.ts';

export type Rgb = readonly [number, number, number];
/** 光片：a == b（或不给 b）是圆点，否则是 a→b 两头圆的亮线；w 是半宽（格）。shape ring 只画边上一圈（圆点才有）。
 *  hot：中心往白拉多少（0～1）；bias：往镜头拉近多少格再测深度（接触点在身上时别被身子挡住） */
export type GlowItem = { a: V3; b?: V3; w: number; color: Rgb; alpha: number; hot?: number; shape?: 'dot' | 'ring'; bias?: number };

/** '#rrggbb' → sRGB 数值 0～1 */
export const hexRgb = (hex: string): Rgb => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const toRgb = (c: string | Rgb | undefined, fallback: string): Rgb => (typeof c === 'string' ? hexRgb(c) : (c ?? hexRgb(fallback)));

export type HitSpark = {
  at: V3;
  sec: number;
  /** 整体大小倍数，默认 1：亮核半宽 0.22 格、亮线最远飞 0.35～1 格（持续 0.15 秒时；飞多远跟持续成正比） */
  size?: number;
  /** '#rrggbb' 或 sRGB 0～1，默认白 */
  color?: string | Rgb;
  /** 亮线条数，默认 8 */
  count?: number;
  /** 持续（秒），默认 0.15 */
  durationSec?: number;
  /** 打击方向（场景向量）：亮线往这边甩得多 */
  dir?: V3;
  /** 0～1：亮线朝 dir 收多紧，默认 0.45；没给 dir 时不用 */
  focus?: number;
  /** 亮核、光晕的亮度倍数，默认 1 */
  intensity?: number;
  seed?: number;
};

/** 几档颜色、大小：刀挡箭偏白蓝、踢打偏白、重击偏暖白、爆炸偏橙 */
export const sparkPresets = {
  blade: { color: '#cfe6ff', count: 10, durationSec: 0.14, size: 0.9, focus: 0.35 },
  strike: { color: '#ffffff', count: 7, durationSec: 0.12, size: 0.7, focus: 0.45 },
  heavy: { color: '#fff1dc', count: 12, durationSec: 0.18, size: 1.3, focus: 0.4 },
  blast: { color: '#ffa648', count: 16, durationSec: 0.22, size: 2.2, focus: 0 },
} as const satisfies Record<string, Omit<HitSpark, 'at' | 'sec'>>;

const unitRandom = (rand: () => number): V3 => {
  const z = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

/** 一个火花在这一秒的光片（没开始或已经褪完给空） */
export const hitSparkGlows = (s: HitSpark, sec: number): GlowItem[] => {
  const duration = s.durationSec ?? 0.15;
  if (sec - s.sec < -START_EPS || sec - s.sec >= duration) return [];
  const tau = Math.max(0, sec - s.sec);
  const u = tau / duration;
  const size = s.size ?? 1;
  const color = toRgb(s.color, '#ffffff');
  const intensity = s.intensity ?? 1;
  const bias = 0.35 * size;
  const out: GlowItem[] = [];
  // 亮核：头两帧最大最白，之后缩小变暗；光晕更大更淡、褪得更快
  const coreFade = clamp01(1 - u * 1.6);
  if (coreFade > 0) {
    out.push({ a: s.at, w: 0.22 * size * (0.55 + 0.45 * coreFade), color, alpha: intensity * coreFade ** 1.5, hot: 0.85, bias });
    out.push({ a: s.at, w: 0.6 * size * (0.8 + 0.4 * u), color, alpha: 0.22 * intensity * coreFade ** 2, hot: 0, bias });
  }
  const rand = mulberry32((s.seed ?? 1) * 2654435761 + 12345);
  const dir = s.dir ? (Math.hypot(...s.dir) > 1e-9 ? s.dir.map((v) => v / Math.hypot(...s.dir!)) : undefined) : undefined;
  const focus = dir ? (s.focus ?? 0.45) : 0;
  const count = s.count ?? 8;
  for (let i = 0; i < count; i++) {
    let d = unitRandom(rand);
    if (dir) {
      // 往 dir 那半球翻，再往 dir 收
      const along = d[0] * dir[0]! + d[1] * dir[1]! + d[2] * dir[2]!;
      if (along < 0 && rand() < 0.7) d = [d[0] - 2 * along * dir[0]!, d[1] - 2 * along * dir[1]!, d[2] - 2 * along * dir[2]!];
      const m: V3 = [lerp(d[0], dir[0]!, focus), lerp(d[1], dir[1]!, focus), lerp(d[2], dir[2]!, focus)];
      const n = Math.hypot(...m) || 1;
      d = [m[0] / n, m[1] / n, m[2] / n];
    }
    const speed = size * lerp(6, 13, rand()); // 格/秒
    const life = lerp(0.6, 1, rand()); // 占 duration 的比例：有的先灭
    const lengthFrac = lerp(0.18, 0.4, rand());
    const width = 0.03 * size * lerp(0.7, 1.3, rand());
    const k = u / life;
    if (k >= 1) continue;
    const travel = speed * duration * life * (k - 0.5 * k * k); // 越飞越慢：v·(1 − k)
    const r0 = 0.08 * size;
    const head = r0 + travel;
    const tail = Math.max(r0 * 0.5, head - size * lengthFrac * (1 - 0.6 * k));
    const p = (dist: number): V3 => [s.at[0] + d[0] * dist, s.at[1] + d[1] * dist, s.at[2] + d[2] * dist];
    out.push({ a: p(tail), b: p(head), w: width * (1 - 0.4 * k), color, alpha: (1 - k) ** 1.2, hot: 0.6 * (1 - k), bias });
  }
  return out;
};

export const hitSparksGlows = (sparks: readonly HitSpark[], sec: number): GlowItem[] => sparks.flatMap((s) => hitSparkGlows(s, sec));
