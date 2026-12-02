// 古城借刀的打中效果：戏里每一下打中（HitEvent，全场.ts 换成了故事秒）按种类配冲击扭曲、火花、震屏，爆炸另配一整套（库/特效/爆炸计划.ts）。
// 打中要有空间扭曲和声音（用户 12-01）；声音在 声音.ts 按同一张表配。strength 0.3 轻击 ～ 3 爆炸、音爆，扭曲半径、震屏幅度跟着它走。纯函数。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp } from '@engine/core/数学.ts';
import { explosionFx, type ExplosionPlan } from '@库/特效/爆炸计划.ts';
import { shockEndSec, shockPresets, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { sparkPresets, type HitSpark } from '@库/特效/命中火花状态.ts';
import { impactDurationSec, type Impact } from '@库/特效/震屏.ts';
import { allHits, type Placed } from './戏/全场.ts';
import type { HitEvent } from './戏/类型.ts';

export type HitFx = { hit: Placed<HitEvent>; shocks: Shock[]; sparks: HitSpark[]; impacts: Impact[]; explosion?: ExplosionPlan; end: number };

const fxOf = (h: Placed<HitEvent>, i: number): HitFx => {
  const s = h.strength;
  const sec = h.story;
  const seed = 900 + i * 7;
  const dir: V3 | undefined = h.dir;
  // 扭曲环跑多大、震屏多猛都按强度：轻击（0.3）一个拳头大的环、3 帧小抖；重击（1.5～2.5）2～3 格的环、带径向模糊
  const ring = (k: number, extra: Partial<Shock> = {}): Shock => ({ ...shockPresets.heavy, at: h.at, sec, radius: clamp(k * s, 0.5, 9), ...extra });
  const shake = (k: number, extra: Partial<Impact> = {}): Impact => ({ sec, strength: clamp(k * s, 0.003, 0.035), dir, seed, ...extra });
  const spark = (p: Omit<HitSpark, 'at' | 'sec'>, k = 1): HitSpark => ({ ...p, at: h.at, sec, dir, seed, size: (p.size ?? 1) * clamp(0.6 + 0.25 * s, 0.6, 1.7) * k });
  let fx: Omit<HitFx, 'hit' | 'end'>;
  switch (h.kind) {
    case 'parry':
      // 刀磕箭：一圈利落的环、白蓝火星，镜头往箭来的方向一甩
      fx = { shocks: [ring(0.8, { chroma: 0.16, blur: 0.05 })], sparks: [spark(sparkPresets.blade, 1.2)], impacts: [shake(0.006)] };
      break;
    case 'slash':
      fx = { shocks: [ring(0.5, { ...shockPresets.light, radius: clamp(0.6 * s, 0.4, 2) })], sparks: [spark(sparkPresets.blade)], impacts: [shake(0.004)] };
      break;
    case 'kick':
    case 'punch':
      fx = { shocks: [ring(1.1)], sparks: [spark(s > 1.5 ? sparkPresets.heavy : sparkPresets.strike)], impacts: [shake(0.007)] };
      break;
    case 'shield':
      // 护盾挨打：环大、色散重（魔法护盾那层光被打得一晃）
      fx = { shocks: [ring(1.3, { chroma: 0.2 })], sparks: [spark({ ...sparkPresets.blade, color: '#a8dcff' })], impacts: [shake(0.006)] };
      break;
    case 'wall':
      // 人撞穿墙：环跟着人往前推，火星少、偏暖
      fx = { shocks: [ring(1.15, { blur: 0.06 })], sparks: [spark(sparkPresets.heavy, 0.8)], impacts: [shake(0.007)] };
      break;
    case 'land':
      fx = { shocks: [ring(1.0, { blur: 0.03, chroma: 0.08 })], sparks: [], impacts: [shake(0.006, { dir: [0, 0, -1] })] };
      break;
    case 'hammer':
      fx = { shocks: [ring(2.2, { ...shockPresets.explosion, radius: clamp(2.2 * s, 2, 9) }), ring(0.8, { sec: sec + 0.03 })], sparks: [spark(sparkPresets.heavy, 1.3)], impacts: [shake(0.011, { durationSec: 0.5 })] };
      break;
    case 'boom':
      fx = { shocks: [ring(1.6, { chroma: 0.18 })], sparks: [], impacts: [shake(0.01)] };
      break;
    case 'explosion': {
      const plan = explosionFx({ at: h.at, sec, size: clamp(1.4 * s, 2, 6), seed });
      fx = { shocks: plan.shocks, sparks: [], impacts: plan.impacts, explosion: plan };
      break;
    }
  }
  const end = Math.max(
    sec + 0.5,
    ...fx.shocks.map(shockEndSec),
    ...fx.sparks.map((p) => p.sec + (p.durationSec ?? 0.15)),
    ...fx.impacts.map((m) => m.sec + impactDurationSec(m)),
    fx.explosion ? sec + 4 : 0,
  );
  return { hit: h, ...fx, end };
};

export const allHitFx: readonly HitFx[] = allHits.map(fxOf);
/** 故事秒 t 还在演的打中效果（提前 1 帧取，命中那一帧要算进去） */
export const hitFxAt = (t: number) => allHitFx.filter((f) => f.hit.story <= t + 1 / 120 && t < f.end);
