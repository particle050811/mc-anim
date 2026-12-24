// 大招那一段自己的特效怎么随时间走（纯函数，画在 大招-画面.tsx）：扎地后贴着地爬到她背后的蓝纹、结界攥碎时飞散的骨架、护甲亮起来、退下去时她脚底下那一圈紫光。次元斩·绝用公用的 特效/次元斩项.ts。
// 坐标是场景坐标，时刻是场里的秒。每帧成批现造的小东西用类造，不写带数字的字面量（原因见 特效/逐帧件.ts）。
import { lensToFov, type Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, mulberry32, rad, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { vLen, vMad, vNorm, vSub } from '@库/特效/向量.ts';
import { cageCorners, cageEdges, cageTurn, type CageState } from '../../../特效/结界轨.ts';
import type { Streak } from '../../../特效/火星条.tsx';
import type { Ribbon } from '../../../特效/流光项.ts';
import { hues, lamps } from '../../../特效/颜色.ts';
import { foxPoses, type FoxPose } from '../../../角色/酒狐姿势.ts';
import { Band, Lamp } from '../../../特效/逐帧件.ts';
import { headingOf } from '../轨.ts';
import { cageSpot, onGround, perch, starts } from './交接.ts';
import { dualPoses, mirrored } from './双刀-招式.ts';
import { at, finaleBeats } from './大招-时刻.ts';
import { aspect, row } from './小工具.ts';

const { gone, behind, burst, clang, click, freeze } = finaleBeats, her = onGround(perch), ground = her[2];
/** 折线上从头数走了 k 成的那一点 */
const along = (path: readonly V3[], k: number): V3 => {
  const gaps = path.slice(1).map((p, i) => vLen(vSub(p, path[i]!))), whole = gaps.reduce((a, b) => a + b, 0);
  let left = clamp01(k) * whole, i = 0;
  while (i < gaps.length - 1 && left > gaps[i]!) left -= gaps[i++]!;
  return lerpV(path[i]!, path[i + 1]!, clamp01(left / gaps[i]!));
};

// ── 贴着地的蓝纹：他在地底下往哪走 ──
/** 从结界正中起，擦着她右脚边过去，到她背后贴着人升到脖子高 */
const route: readonly V3[] = [[0, 0], [-2.4, -0.7], [-5, -1.75], [-7.3, -2.05], [-8.9, -1.75], [-9.5, -1.35]].map(([x, y]) => onGround([cageSpot[0] + x!, cageSpot[1] + y!, 0.05]));
export const crawl = (t: number): { ribbons: Ribbon[]; glows: GlowItem[]; lights: FxLight[] } => {
  const u = (t - gone) / (behind + 1 / 60 - gone), head = smoothstep01(clamp01(u * 0.96 + 0.04)), tail = Math.max(0, clamp01((u - 0.3) / 1.1));
  if (u <= 0 || u >= 1.4) return { ribbons: [], glows: [], lights: [] };
  const fade = 1 - smoothstep(1, 1.4, u), steps = 14, tip = along(route, head), jitter = Math.floor(t * 30);
  const line = (k: number, wide: number, off: number): Band => {
    const rand = mulberry32(jitter * 31 + k * 977);
    return new Band(row(steps + 1, (i) => { const p = along(route, lerp(tail, head, i / steps)), edge = i === steps ? 0 : off; return onGroundOf(p, (rand() - 0.5) * edge, (rand() - 0.5) * edge, rand() * edge * 0.5); }), row(steps + 1, (i) => wide * Math.min(1, 0.12 + (1.6 * i) / steps)), 'beam', k ? hues.blue : hues.white, fade * (k ? 0.85 : 1), 300 + k, 1, 9);
  };
  return { ribbons: [line(0, 0.045, 0.05), line(1, 0.03, 0.34), line(2, 0.026, 0.5)], glows: [new Glow(tip, undefined, 0.34, hues.blue.body, fade * 0.9, 0.5, 0.4)], lights: [new Lamp([tip[0], tip[1], tip[2] + 0.35], '#6fb4ff', 9 * fade, 3.4)] };
};
const onGroundOf = (p: V3, x: number, y: number, z: number): V3 => [p[0] + x, p[1] + y, p[2] + z];

// ── 结界攥碎：三十根骨架断开往外飞，凉下去，掉一地火星 ──
export const cageShards = (last: CageState | null, t: number): Streak[] => {
  const age = t - burst;
  if (!last || age < 0 || age > 0.7) return [];
  const { turn } = cageTurn(last.spinSec), out: Streak[] = [];
  cageEdges.forEach(([i, j], n) => {
    const a = vMad(last.center, turn(cageCorners[i]!), last.factor), b = vMad(last.center, turn(cageCorners[j]!), last.factor), rand = mulberry32(n * 53 + 7), pieces = 3;
    for (let k = 0; k < pieces; k++) {
      const p = lerpV(a, b, (k + 0.08) / pieces), q = lerpV(a, b, (k + 0.92) / pieces), way = vNorm(vSub(lerpV(p, q, 0.5), last.center)), life = lerp(0.26, 0.62, rand()), u = age / life;
      if (u >= 1) continue;
      const far = lerp(3, 9.5, rand()) * (1 - Math.exp(-6 * age)) / 6, spin = (rand() - 0.5) * 9 * age, mid = onGroundOf(vMad(lerpV(p, q, 0.5), way, far), 0, 0, -2.6 * age * age), half = vMad([0, 0, 0], vSub(q, p), 0.5 * (1 - 0.7 * u)), c = Math.cos(spin), s = Math.sin(spin), d: V3 = [half[0] * c - half[2] * s, half[1], half[2] * c + half[0] * s];
      out.push(new Spark(vMad(mid, d, -1), vMad(mid, d, 1), 0.034 * (1 - 0.6 * u), 0.72 - 0.6 * u, (1 - u) ** 0.7));
    }
  });
  for (let n = 0; n < 90; n++) {
    const rand = mulberry32(n * 71 + 3), life = lerp(0.2, 0.7, rand()), u = age / life, a = rand() * Math.PI * 2, up = rand() * 1.7 - 0.5, speed = lerp(2, 11, rand() ** 1.6), go = (x: number): V3 => { const s = (speed * (1 - Math.exp(-4 * x))) / 4 + 0.3 * last.size; return [last.center[0] + Math.cos(a) * s, last.center[1] + Math.sin(a) * s, Math.max(ground + 0.03, last.center[2] + up * s - 3.4 * x * x)]; };
    if (u < 1) out.push(new Spark(go(Math.max(0, age - 0.035)), go(age), lerp(0.012, 0.03, rand()), 0.7 - 0.55 * u, (1 - u) ** 0.6));
  }
  return out;
};
/** 结界的火色：偏红，别和「真打碎」的金色混 */
const hot: Rgb = [1, 0.3, 0.12];
class Spark implements Streak {
  readonly a: V3;
  readonly b: V3;
  readonly w: number;
  readonly heat: number;
  readonly alpha: number;
  readonly color: Rgb = hot;
  constructor(a: V3, b: V3, w: number, heat: number, alpha: number) { this.a = a; this.b = b; this.w = w; this.heat = heat; this.alpha = alpha; }
}

// ── 紫光：她身上那层护甲（公用的 她的护甲.ts）从靴子窜上来、又退回靴子，脚底下那一块地跟着亮一圈：劲是从地里来的 ──
/** 底下那根柱子多粗的一半：地上亮出来的那一圈就这么大 */
const post = 0.44;
/** 挨刀那一下先从地里亮；末镜护甲退到靴子时再亮一次，久一点，观众的眼睛落在她没挪过的脚上 */
export const wardHits: readonly { sec: number; stay: number; power: number }[] = [{ sec: clang, stay: 0.5, power: 1 }, { sec: click, stay: 0.35, power: 1 }, { sec: click + 62 / 60, stay: 0.42, power: 1 }];
export const wardRing = (t: number): { ribbons: Ribbon[]; lights: FxLight[] } => {
  const ribbons: Ribbon[] = [], lights: FxLight[] = [];
  for (const { sec, stay, power } of wardHits) {
    const age = t - sec;
    if (age < 0 || age > stay + 0.3) continue;
    const lit = power * (age < 0.05 ? age / 0.05 : 1 - smoothstep(stay * 0.6, stay + 0.3, age)), size = post * lerp(1.8, 1, easeOutCubic(clamp01(age / 0.2))), corner = (i: number): V3 => { const a = rad(45 + 90 * i); return [her[0] + Math.SQRT2 * size * Math.cos(a), her[1] + Math.SQRT2 * size * Math.sin(a), ground + 0.03]; };
    for (let i = 0; i < 4; i++) {
      ribbons.push(new Band([corner(i), corner(i + 1)], 0.034, 'beam', hues.purple, lit, 410 + i, 1.1, 3));
      // 四角往脚底下抽
      const pull = clamp01(age / 0.25), a = lerpV(corner(i), her, 0.15 + 0.5 * pull), c = lerpV(corner(i), her, 0.55 + 0.35 * pull);
      ribbons.push(new Band([[a[0], a[1], ground + 0.03], [c[0], c[1], ground + 0.03]], 0.024, 'beam', hues.purple, lit * 0.8, 420 + i, 1, 6));
    }
    lights.push(new Lamp([her[0] + (sec > click + 0.5 ? -0.6 : 0.6), her[1], ground + 0.35], lamps.ward, 11 * lit, 3.2));
  }
  return { ribbons, lights };
};

// ── 全场定住以后他快得只剩残影：绕着她一处一处亮出来，各摆着一刀的收势 ──
export type Echo = { sec: number; loc: V3; yaw: number; pose: FoxPose };
const echo = (sec: number, east: number, north: number, pose: FoxPose, up = 0): Echo => ({ sec, loc: onGround([perch[0] + east, perch[1] + north, up]), yaw: headingOf(1.2 - east, -north), pose });
/** 先在她左手边（北）两处，再到右手边（南）两处：她的眼珠跟着从左转到右。都站在她侧后方，脸朝着镜头；贴在她一格半以内，镜头推到半身还看得见 */
export const echoes: readonly Echo[] = [echo(at(154), -0.75, 1.4, dualPoses.crossEnd, 0.12), echo(at(159.5), -0.35, 1.15, foxPoses.sweepEnd), echo(at(166), -0.45, -1.3, dualPoses.pullEnd), echo(at(172), -0.8, -0.95, mirrored(dualPoses.pullEnd))];
const echoLife = 0.26;
export const echoAlpha = (e: Echo, t: number) => { const u = (t - e.sec) / echoLife; return u < 0 || u >= 1 ? 0 : 0.7 * (1 - smoothstep(0.4, 1, u)); };

// ── 压暗 ──
const finaleEnd = starts.reveal;
/** 全场定住以后背景沉下去几成，斩线才压得住亮度；戊镜背景也暗着，亮的只有她 */
export const hush = (t: number) => Math.max(0.42 * smoothstep(freeze - 2 / 60, freeze + 14 / 60, t) * (1 - smoothstep(click + 4 / 60, click + 40 / 60, t)), 0.3 * smoothstep(click + 20 / 60, click + 40 / 60, t) * (1 - smoothstep(finaleEnd - 8 / 60, finaleEnd, t)));

// ── 烟：入鞘那一下从她身上炸开，盖住她；她扇两下翅膀，烟往两边、往外散光 ──
const greys: readonly (readonly [Rgb, Rgb])[] = [[[0.74, 0.72, 0.76], [0.6, 0.58, 0.63]], [[0.6, 0.57, 0.62], [0.5, 0.47, 0.53]], [[0.84, 0.82, 0.85], [0.68, 0.66, 0.7]]];
export const blastPuffs: readonly Puff[] = (() => {
  const rand = mulberry32(1605), [fanA, fanB] = finaleBeats.fan, out: Puff[] = [];
  const grey = () => greys[Math.floor(rand() * greys.length)]!;
  const push = (sec: number, p: V3, v: V3, drag: number, r0: number, r1: number, life: number, alpha: number, fadeIn: number, fadeOut: number) => { const [color, colorEnd] = grey(); out.push(new Puff({ sec, p, v, drag, rise: 0.25, r0, r1, grow: 0.22, life, alpha, fadeIn, fadeOut, color, colorEnd, angle: rand() * 6.28, spin: (rand() - 0.5) * 1.6, tex: Math.floor(rand() * 4), floor: ground })); };
  // 炸开的一圈：跑得快、停得急
  for (let i = 0; i < 44; i++) { const a = rand() * Math.PI * 2, up = rand() * 0.9 - 0.12, s = lerp(4, 13, rand()); push(click + rand() * 0.03, [her[0] + 0.3 * Math.cos(a), her[1] + 0.3 * Math.sin(a), ground + lerp(0.3, 1.6, rand())], [Math.cos(a) * s, Math.sin(a) * s, up * s], 6, 0.28, lerp(0.7, 1.25, rand()), lerp(0.55, 0.95, rand()), 0.72, 0.03, 0.5); }
  // 罩着她不散的一团，到她头一下扇翅膀为止
  const still = row(34, (): V3 => { const a = rand() * Math.PI * 2, r = 1.05 * Math.sqrt(rand()); return [her[0] + r * Math.cos(a), her[1] + r * Math.sin(a), ground + lerp(0.15, 2.15, rand())]; });
  for (const p of still) push(click + 1 / 60 + rand() * 0.05, p, [(p[0] - her[0]) * 0.8, (p[1] - her[1]) * 0.8, 0.2], 2.4, 0.4, lerp(0.75, 1.05, rand()), fanA - click + 0.02 + rand() * 0.06, 0.9, 0.05, 0.12);
  // 头一下：往她身前（西）和两边推开；第二下把剩在脚边的扫干净
  for (const p of still) { const side = Math.sign(p[1] - her[1]) || 1, s = lerp(3.5, 8, rand()); push(fanA - 0.05, p, [-s * lerp(0.35, 1, rand()), side * s * lerp(0.5, 1.1, rand()), lerp(-0.3, 1.8, rand())], 2.8, 0.62, lerp(1, 1.5, rand()), lerp(0.24, 0.46, rand()), 0.85, 0.05, 0.8); }
  for (let i = 0; i < 20; i++) { const a = Math.PI + (rand() - 0.5) * 3.6, s = lerp(4, 9, rand()); push(fanB - 0.02, [her[0] + 0.7 * Math.cos(a), her[1] + 0.7 * Math.sin(a), ground + lerp(0.1, 0.4, rand())], [Math.cos(a) * s, Math.sin(a) * s, 0.3], 3.4, 0.22, lerp(0.4, 0.75, rand()), lerp(0.22, 0.42, rand()), 0.5, 0.03, 0.8); }
  return out;
})();
