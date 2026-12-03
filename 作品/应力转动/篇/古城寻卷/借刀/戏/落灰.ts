// 从顶上落下来的细灰、灰粒、碎石（剧本：远声洞顶落灰、井口碎石先落、破顶后落灰）：一团团往下掉，速度一直是 speed（阻力和往下的「浮力」抵着）。
// 只是画面，交给戏的 fx（ScreenFx 的 puffs，画面.tsx 按故事秒画）：不碎格、不出振动、不出声。坐标场景坐标（Z 朝上），时间故事秒。
import { mulberry32 } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { Puff, type Rgb } from '@库/特效/烟尘计划.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';

// 颜色是受光以前的底色：烟尘团受场景灯（烟尘团.tsx），古城里环境光很暗，照深板岩尘的底色（0.5）落在黑底上几乎看不见，
//   细灰、灰粒、井里那些碎石按白底给；破顶那几颗碎石有爆炸的光照着，按碎渣的深色给
export const DUST_LIT: Rgb = [0.95, 0.94, 0.92];
export const PEBBLE_LIT: Rgb = [0.85, 0.83, 0.8];
export const PEBBLE: Rgb = [0.55, 0.54, 0.52];

/**
 * at 上方一片（水平 spread 格内）在 sec 起的 spreadSec 秒里陆续落下 count 团：大小 size（格，±四成）、往下 speed 格/秒（±两成半）、活 life 秒；
 * grow：落着落着胀到几倍（细灰散开）；stretch：顺着速度拉长（碎石拖成一道，同 烟尘计划.ts 的 Puff）；floor 给了落到地面就停在那儿淡掉
 */
export const fallingPuffs = (o: { sec: number; at: V3; spread: number; spreadSec: number; count: number; speed: number; size: number; alpha: number; life: number; color: Rgb; grow?: number; stretch?: number; floor?: number; seed: number }): Puff[] => {
  const rand = mulberry32(o.seed * 7919 + 13);
  return Array.from({ length: o.count }, (_, i) => {
    const a = rand() * Math.PI * 2, r = o.spread * Math.sqrt(rand());
    const sp = o.speed * (0.75 + 0.5 * rand());
    const size = o.size * (0.6 + 0.8 * rand());
    return new Puff({
      sec: o.sec + o.spreadSec * rand(),
      p: [o.at[0] + Math.cos(a) * r, o.at[1] + Math.sin(a) * r, o.at[2] + (rand() - 0.5) * 0.4],
      v: [(rand() - 0.5) * 0.3, (rand() - 0.5) * 0.3, -sp],
      drag: 1,
      rise: -sp,
      r0: size,
      r1: size * (o.grow ?? 1),
      grow: 0.8,
      life: o.life * (0.8 + 0.4 * rand()),
      alpha: o.alpha * (0.7 + 0.5 * rand()),
      fadeIn: 0.08,
      fadeOut: 0.3,
      color: o.color,
      angle: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 0.8,
      tex: i % 4,
      stretch: o.stretch ?? 0.06,
      ...(o.floor !== undefined ? { floor: o.floor } : {}),
    });
  });
};

/** 一颗灰粒：sec 起从 p 往下飘（speed 格/秒），左右轻轻晃 sway 格，活 life 秒；floor 给了落到那儿停住 */
export type Mote = { sec: number; p: V3; speed: number; sway: number; phase: number; life: number; floor?: number };

/** 灰粒：at 上方一片（水平 spread 格内）在 sec 起的 spreadSec 秒里陆续飘下 count 颗 */
export const planMotes = (o: { sec: number; at: V3; spread: number; spreadSec: number; count: number; speed: number; life: number; floor?: number; seed: number }): Mote[] => {
  const rand = mulberry32(o.seed * 4111 + 3);
  return Array.from({ length: o.count }, () => {
    const a = rand() * Math.PI * 2, r = o.spread * Math.sqrt(rand());
    return { sec: o.sec + o.spreadSec * rand(), p: [o.at[0] + Math.cos(a) * r, o.at[1] + Math.sin(a) * r, o.at[2] + (rand() - 0.5) * 0.6] as V3, speed: o.speed * (0.7 + 0.6 * rand()), sway: 0.04 + 0.06 * rand(), phase: rand() * 6.28, life: o.life * (0.8 + 0.4 * rand()), ...(o.floor !== undefined ? { floor: o.floor } : {}) };
  });
};

/**
 * 灰粒在故事秒 t 的样子：一小段竖着的亮线（加色光片，不受场景灯）。受光的小尘团（fallingPuffs）在古城的暗光里 7 厘米大小几乎看不见，
 *   灰粒要的是「看得见几十颗在落」，按被远处灯光照着的样子画成淡淡的亮点
 */
export const motesAt = (ms: readonly Mote[], t: number, look: { color: Rgb; alpha: number; width: number }): GlowItem[] =>
  ms.flatMap((m): GlowItem[] => {
    const age = t - m.sec;
    if (age < 0 || age > m.life) return [];
    const z = Math.max(m.p[2] - m.speed * age, m.floor !== undefined ? m.floor + 0.02 : -Infinity);
    const x = m.p[0] + m.sway * Math.sin(m.phase + age * 2.3), y = m.p[1] + m.sway * Math.cos(m.phase * 1.3 + age * 1.7);
    const fade = Math.max(0, Math.min(1, age / 0.15, (m.life - age) / 0.5));
    const half = m.speed * 0.012;
    return [{ a: [x, y, z + half], b: [x, y, z - half], w: look.width, color: look.color, alpha: look.alpha * fade, hot: 0 }];
  });
