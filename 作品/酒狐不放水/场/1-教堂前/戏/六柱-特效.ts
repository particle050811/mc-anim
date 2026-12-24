// 六柱的光、火、烟（纯数据、纯函数）：追着砸的陨石、黑光束扫到哪、火龙卷和它怎么被剖开、一排五道立着的刀气、断柱的斩线、链子抽回她身上。
// 黑光束和拽陨石的红线要真的杖尖，画在 六柱-画面.tsx。每帧现造的带子、灯、光片都用类造（特效/逐帧件.ts 写了为什么）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, lerpV, mulberry32, smoothstep, smoothstep01 } from '@engine/core/数学.ts';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem } from '@库/特效/命中火花状态.ts';
import { dustJet, dustRing, fireBurst, type Puff } from '@库/特效/烟尘计划.ts';
import type { SwordArt } from '@库/特效/拔刀剑剑技/剑技.ts';
import type { Impact } from '@库/特效/震屏.ts';
import { vCross, vDot, vMad, vNorm } from '@库/特效/向量.ts';
import type { GroundMark } from '../../../特效/地痕项.ts';
import type { FireRock } from '../../../特效/火陨石项.ts';
import type { Gust } from '../../../特效/花瓣项.ts';
import type { Ribbon } from '../../../特效/流光项.ts';
import type { Starburst } from '../../../特效/星芒项.ts';
import { Band, Lamp } from '../../../特效/逐帧件.ts';
import { arcDrive, flyingArc, type FlyingArc } from '../../../特效/刀气项.ts';
import { cutArc, cutLine, dashStrands, type CutArc } from '../../../特效/斩光.ts';
import { viewOf } from '../../../特效/按画面.ts';
import { hues, lamps, type Hue } from '../../../特效/颜色.ts';
import { blades, onGround, ringSpots } from './交接.ts';
import { add, chest, groundY, progress, row } from './小工具.ts';
import type { Phantom, Trail } from './类型.ts';
import { long } from './六柱-镜头.ts';
import { at, breaks, cue, foxAt, her, passTrack, slow, twisterSpot } from './六柱-走位.ts';

const post = (i: number, h: number): V3 => chest(onGround(ringSpots[i]!), h);
const run = vNorm([16, -12.6, 0]);

// ── 陨石 ──
/** 斜着追下来：离落点还远的时候对着他前头，越近越拐到他身后 */
const chasing = (hit: number, spot: V3, lead: V3, sec: number) => (t: number): V3 => {
  const u = (t - hit + sec) / sec, start = add(spot, 9.5, 5, 13), bend = add(spot, ...lead);
  return lerpV(lerpV(start, bend, u), lerpV(bend, spot, u), u);
};
const behindFox = (t: number, lag: number): V3 => { const p = foxAt(t - lag); return [p[0], p[1] + 0.5, groundY + 0.4]; };
const landed = [{ t: cue.rockA, spot: behindFox(cue.rockA, 0.075), size: 1.9 }, { t: cue.rockB, spot: behindFox(cue.rockB, 0.09), size: 2.1 }] as const;
/** 悬在她头顶的地方 */
const hover: V3 = [53.7, -126.9, 7.9];
/** 第三颗：眼看要砸着自己的柱子，被她一杖拨起来，绕回头顶悬着 */
const swerving = passTrack([
  { t: at(-8), p: [51, -126, 14] }, { t: at(8), p: [44.6, -128.6, 8.4] }, { t: at(18), p: [42.2, -130.9, 5] }, { t: at(23), p: [42.6, -131.5, 4.5] }, { t: at(32), p: [47, -130.2, 7.4] }, { t: at(46), p: hover, v: [2, 1, 0] }, { t: at(52), p: hover, v: [0, 0, 0] },
]);
const struck = post(4, 1.9), yank = slow.act(at(165)), crushAct = slow.act(cue.last);
/** 被她一把拽下来，砸在自己的第五根柱子上。跟人一样走慢放的钟 */
export const hangingAt = (t: number): V3 => {
  const a = slow.act(t), sway = smoothstep01(progress(t, at(46), at(66))), home = add(swerving(t), 0.1 * sway * Math.sin(t * 2.1), 0, 0.14 * sway * Math.sin(t * 3.3)), u = clamp01((a - yank) / (crushAct - yank)), pull = 0.35 * smoothstep01(progress(t, cue.grab, at(168))) * (1 - u);
  return lerpV(add(home, 0, 0, pull), struck, u ** 1.7);
};
export const rocks: readonly FireRock[] = [
  { from: landed[0].t - 0.4, to: landed[0].t + 0.9, at: chasing(landed[0].t, landed[0].spot, [4.5, -0.5, 5], 0.4), size: landed[0].size, seed: 41, cutAt: landed[0].t, cutDir: vNorm([-0.6, 0.6, 0.4]) },
  { from: landed[1].t - 0.42, to: landed[1].t + 0.9, at: chasing(landed[1].t, landed[1].spot, [5, 0, 5], 0.42), size: landed[1].size, seed: 42, cutAt: landed[1].t, cutDir: vNorm([-0.5, 0.7, 0.4]) },
  { from: at(-8), to: cue.last + 1.1, at: hangingAt, size: 2.3, seed: 43, cutAt: cue.last, cutDir: vNorm([0.6, 0.75, 0.2]) },
];

// ── 黑光束落在哪 ──
/** 从西边兜过来扫到他脚后跟，追着往东犁；快碰到第三根时往上一抬，甩开自己的柱子。
 * 腐化的光束不分前后、总盖在人上头，所以起头那几帧落点放远：从画面左上兜下来，等他跑开了才到他站过的地方 */
const furrow: readonly V3[] = [[48.8, -131.5, 0], [50, -136, 0], [52.2, -139.3, 0], [54.2, -140.7, 0], [55.5, -140.7, 0], [56.3, -140.1, 0], [56.9, -139.3, 0]], fires = at(53), ploughed = at(66);
/** 真看得见光束的那一段。出手的时刻是 cue.beam（50），头三帧杖尖还在攒，他正好趁这会儿跑开 */
export const beamSpan = [fires, at(80)] as const;
const furrowAt = (k: number): V3 => { const x = clamp01(k) * (furrow.length - 1), i = Math.min(furrow.length - 2, Math.floor(x)); return onGround(lerpV(furrow[i]!, furrow[i + 1]!, x - i)); };
export const beamTarget = (t: number): V3 => {
  const k = progress(t, fires, ploughed), up = progress(t, ploughed, at(73)) ** 1.4, down = add(furrowAt(k), -3 * smoothstep01(progress(t, at(64), at(68))), 0, 0), away = add(down, -2, 1, 0);
  // 抬起来的时候打在天上，往左让：放平那一帧要是朝右，光束正好横着穿过柱子、糊到镜头上
  return [lerp(down[0], away[0], up), lerp(down[1], away[1], up), groundY + 26 * up];
};
const ploughing = (t: number) => t >= fires && t < ploughed;

// ── 立着飞的刀气 ──
const launch = chest(foxAt(cue.waves), 1.25), through = chest(onGround(twisterSpot), 1.5), trunk = post(3, 1.45), forward = vNorm([trunk[0] - launch[0], trunk[1] - launch[1], 0]), aside = vCross(forward, [0, 0, 1]);
const fan = (p: V3, x: number): V3 => vMad(p, aside, x);
/** 一排五道：两道快的把火龙卷剖开，三道慢的从缺口里过去，一道接一道切在柱子上 */
export const arrive = [cue.fourth - 0.045, cue.fourth - 0.02, cue.fourth] as const;
const waves: readonly FlyingArc[] = [
  ...[-0.55, 0.55].map((x, i): FlyingArc => ({ sec: cue.waves - 0.01, hit: cue.split + 0.012 * i, from: fan(launch, x), to: fan(through, x), roll: 90 + 7 * (i ? 1 : -1), radius: 2.5, width: 0.22, past: 3.4, seed: 700 + 5 * i })),
  ...arrive.map((hit, i): FlyingArc => ({ sec: cue.waves + 0.022 + 0.02 * i, hit, from: fan(launch, (i - 1) * 0.3), to: fan(trunk, (i - 1) * 0.3), roll: 90, radius: 1.9, width: 0.26, hue: i === 1 ? hues.purple : hues.blue, past: 1.6, seed: 720 + 5 * i })),
];
/** 右手刀过第一根时多甩出去的那道，先一步撞上第二根 */
const thrown: FlyingArc = { sec: cue.passA, hit: cue.passB, from: post(0, 1.35), to: post(1, 1.35), roll: 62, radius: 1.8, width: 0.26, hue: hues.purple, past: 2.4, seed: 740 };
/** 声音、灯跟着这几道走；五道一起出手只响两声 */
export const arts: readonly SwordArt[] = [arcDrive(thrown), arcDrive(waves[0]!), arcDrive(waves[3]!)];

// ── 火龙卷 ──
const tall = 6.4, strands = 26, fired = cue.twister, gone = cue.split + 0.42;
const twist = vNorm([-forward[1], forward[0], 0]);
/** 火舌绕着轴往上卷，上头粗下头细；被剖开以后每一缕在刀口那儿断开，两半往两边让，越让越散 */
const twister = (t: number): Ribbon[] => {
  if (t < fired || t > gone) return [];
  const grown = easeOutCubic(progress(t, fired, fired + 0.24)), open = t < cue.split ? 0 : easeOutCubic(progress(t, cue.split, cue.split + 0.4)), left = 1 - smoothstep(0.25, 1, progress(t, cue.split, gone)), axis = onGround(twisterSpot), out: Ribbon[] = [];
  for (let i = 0; i < strands; i++) {
    const rand = mulberry32(8300 + i * 37), climb = lerp(0.9, 1.7, rand()), offset = rand(), wide = lerp(0.82, 1.2, rand()), arc = lerp(1.7, 3.1, rand()), a0 = rand() * Math.PI * 2, turn = lerp(11, 16, rand()), stretch = lerp(0.1, 0.2, rand());
    const h = (offset + climb * (t - fired)) % 1, edge = smoothstep(0, 0.12, h) * (1 - smoothstep(0.86, 1, h));
    if (edge <= 0.02) continue;
    let part: V3[] = [], sideNow = 0;
    const flush = () => { if (part.length > 3) out.push(new Band(part, (0.26 + 0.34 * h) * wide, 'fire', i % 4 ? hues.fire : hues.red, edge * left * Math.min(1, grown * 1.6), 830 + i * 3 + (sideNow > 0 ? 1 : 0), 0.8, 7)); part = []; };
    for (let k = 0; k <= 15; k++) {
      const u = k / 15, hu = Math.max(0, h - stretch * (1 - u)), a = a0 + turn * (t - fired) - arc * (1 - u), r = wide * (0.42 + 1.35 * hu ** 1.25) * (0.85 + 0.15 * grown);
      const o: V3 = [r * Math.cos(a), r * Math.sin(a), hu * tall * grown], s = Math.sign(vDot(o, twist)) || 1;
      if (open > 0 && s !== sideNow) { flush(); sideNow = s; }
      const lean = open * (1.15 + 1.1 * hu);
      part.push(add(axis, o[0] + twist[0] * s * lean, o[1] + twist[1] * s * lean, 0.08 + o[2] - 0.9 * open * hu));
    }
    flush();
  }
  return out;
};

// ── 链子断了抽回她身上 ──
const heart = chest(her, 1.05), whip = 0.46;
/** 断头甩着往她那边抽，越近越快，抽到身上散掉 */
const recoil = (t: number): Ribbon[] => breaks.flatMap((x, i): Ribbon[] => {
  const age = t - x.breakAt, u = age / whip;
  if (u <= 0 || u >= 1) return [];
  const from = post(i, 1.56), d = vNorm([heart[0] - from[0], heart[1] - from[1], 0]), side: V3 = [d[1], -d[0], 0], tail = u ** 1.5, amp = 1.1 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.12;
  const path = row(15, (k): V3 => { const s = k / 14, p = lerpV(from, heart, tail + (1 - tail) * s), w = amp * (1 - s) ** 1.4; return add(p, side[0] * w * Math.sin(s * 9 - age * 34 + i), side[1] * w * Math.sin(s * 9 - age * 34 + i), w * 0.9 * Math.cos(s * 8 - age * 30 + i)); });
  return [new Band(path, row(15, (k) => 0.09 + 0.05 * (1 - k / 14)), 'comet', hues.purple, 1 - u ** 4, 900 + i, 1.2, 18)];
});

// ── 斩线、弧光 ──
const pass1 = post(0, 1.35), pass2 = post(1, 1.35), cross = post(2, 1.5), split = post(5, 1.7);
/** 左手刀过第二根那道弧：照那一刻的机位摆成正对镜头的一弯，从左上抡到右下。平着的弧从地面高的机位看过去只剩一条粗线 */
const [inward, rightward, upward] = viewOf(long(cue.passB)), leftArc = (sec: number, hue: Hue, linger: number, width: number, seed: number): CutArc => ({ sec, center: add(pass2, 0, 0, 0.1), from: vMad(vMad([0, 0, 0], rightward, -0.8), upward, 0.75), axis: vNorm(vMad(vMad(inward, upward, 0.5), rightward, -0.35)), sweepDeg: 205, radius: 2.35, width, hue, tail: hues.blue, linger, seed });
const down = foxAt(cue.last);
export const ribbons = (t: number): readonly Ribbon[] => [
  // 冲进来：身后两缕细光。远的时候人才占一成高，画宽一点
  ...(t >= at(0) && t < at(38) ? dashStrands({ at: foxAt, lag: lerp(0.34, 0.2, progress(t, at(16), at(30))), width: lerp(0.32, 0.045, progress(t, at(6), at(28))), loose: 0.34, alpha: 1 - progress(t, at(29), at(38)) }, t) : []),
  // 第一根：右手刀拦腰过去，多甩出去的那道刀气先一步撞上第二根
  ...cutLine({ sec: cue.passA, at: pass1, dir: [run[0], run[1], -0.16], reach: 5.5, width: 0.15, hue: hues.purple, thin: hues.white, life: 0.4 }, t),
  ...flyingArc(thrown, t),
  // 第二根：左手刀的弧；隔 12 帧在原地自己又亮一遍，两根这才错开
  ...cutArc(leftArc(cue.passB, hues.blue, 0.16, 0.34, 731), t), ...cutArc(leftArc(cue.passB + 0.2, hues.white, 0.3, 0.24, 732), t),
  ...cutLine({ sec: cue.first - 0.02, at: pass1, dir: [run[0], run[1], -0.3], reach: 2.4, width: 0.07, life: 0.3 }, t), ...cutLine({ sec: cue.first, at: pass2, dir: [run[0], run[1], 0.1], reach: 2.4, width: 0.07, life: 0.3 }, t),
  // 第三根：两把刀交叉
  ...cutLine({ sec: cue.third, at: cross, dir: [0.74, 0.12, 0.62], reach: 5, width: 0.17, hue: hues.purple, thin: hues.white, life: 0.46 }, t), ...cutLine({ sec: cue.third + 0.018, at: cross, dir: [-0.74, -0.12, 0.62], reach: 5, width: 0.17, hue: hues.blue, thin: hues.white, life: 0.46 }, t),
  // 火龙卷、五道刀气、第四根
  ...twister(t), ...waves.flatMap((w) => flyingArc(w, t)),
  ...[-0.55, 0.55].flatMap((x, i) => cutLine({ sec: cue.split + 0.012 * i, at: fan(add(through, 0, 0, 1.4), x), dir: [forward[0] * 0.12, forward[1] * 0.12, 1], reach: 3.7, width: 0.1, life: 0.32 }, t)),
  ...arrive.flatMap((sec, i) => cutLine({ sec, at: fan(add(trunk, 0, 0, 0.15), (i - 1) * 0.3), dir: [0.02, 0.02, 1], reach: 2.3, width: 0.09, hue: hues.white, life: 0.34 }, t)),
  // 第六根：两把刀并着从顶上压到底
  ...(t > at(160) && t < cue.last + 0.12 ? dashStrands({ at: foxAt, lag: 0.2, width: 0.13, height: 1.2, alpha: 0.8 * (1 - progress(t, cue.last, cue.last + 0.12)) }, t) : []),
  ...cutArc({ sec: cue.last - 0.015, center: chest(down, 1.05), from: [-0.35, 0, 1], axis: [0.12, 1, 0], sweepDeg: 165, radius: 3, width: 0.5, linger: 0.4 }, t),
  ...cutLine({ sec: cue.last, at: split, dir: [0.02, 0, 1], reach: 6.5, width: 0.22, life: 0.6 }, t),
  ...recoil(t),
];

const gold: V3 = [1, 0.72, 0.26], ember: V3 = [1, 0.42, 0.1];
export const starbursts: readonly Starburst[] = [
  { sec: cue.first, at: post(0, 1.3), dir: [run[0], run[1], 0.2], strength: 0.45, color: gold, seed: 61 }, { sec: cue.first, at: post(1, 1.3), dir: [run[0], run[1], 0.2], strength: 0.55, color: gold, seed: 62 },
  { sec: cue.third, at: cross, dir: [-0.5, 0.8, 0.3], strength: 0.95, color: gold, seed: 63 },
  { sec: cue.split, at: add(through, 0, 0, 0.6), dir: forward, strength: 0.32, color: ember, seed: 64 },
  { sec: cue.fourth, at: trunk, dir: forward, strength: 0.8, color: gold, seed: 65 },
  { sec: cue.last, at: split, dir: [0.9, 0.1, 0.3], strength: 1.15, color: gold, seed: 66 }, { sec: cue.last, at: struck, strength: 1.5, color: ember, seed: 67 },
];
export const shocks: readonly Shock[] = [
  ...landed.map((r): Shock => ({ at: r.spot, sec: r.t, radius: 4.5, strength: 0.9, rim: 0.2, rimColor: [1, 0.6, 0.3], maxScreen: 0.5 })),
  { at: cross, sec: cue.third, radius: 4, strength: 1, rim: 0.18, rimColor: [0.8, 0.8, 1], maxScreen: 0.6 },
  { at: through, sec: cue.split, radius: 5, strength: 1, rim: 0.22, rimColor: [1, 0.7, 0.45], maxScreen: 0.6 },
  { at: struck, sec: cue.last, radius: 9, strength: 1.4, rim: 0.3, rimColor: [1, 0.66, 0.4], maxScreen: 0.9 },
];
export const impacts: readonly Impact[] = [
  ...landed.map((r): Impact => ({ sec: r.t, strength: 0.007, durationSec: 0.25 })), { sec: fires, strength: 0.007, durationSec: 0.3 }, { sec: cue.twister, strength: 0.006, durationSec: 0.3 }, { sec: cue.split, strength: 0.008, durationSec: 0.25 },
  { sec: cue.last, strength: 0.018, durationSec: 0.5 },
];

// ── 烟、花瓣、地上的印子 ──
const soot = [0.2, 0.16, 0.17] as const, smoke = [0.42, 0.36, 0.36] as const;
export const puffs: readonly Puff[] = [
  ...landed.flatMap((r, i) => [...dustRing({ sec: r.t, at: r.spot, radius: 2.8, height: 1.5, count: 20, color: [...soot], floor: groundY, seed: 500 + i }), ...fireBurst({ sec: r.t, at: r.spot, radius: 1.5, count: 20, floor: groundY, seed: 510 + i })]),
  ...row(6, (i) => { const t = fires + 0.05 * i, p = furrowAt((t - fires) / (ploughed - fires)); return dustJet({ sec: t, at: p, dir: [0.2, -0.5, 1], speed: 7, count: 6, cone: 0.7, size: 0.42, life: 0.8, color: [...soot], floor: groundY, seed: 520 + i, alpha: 0.5 }); }).flat(),
  ...dustRing({ sec: cue.twister, at: onGround(twisterSpot), radius: 2.6, height: 0.8, count: 18, color: [...soot], floor: groundY, seed: 530 }),
  // 龙卷散开的烟：他就借着这一片往里圈绕
  ...row(4, (i) => dustJet({ sec: cue.split + 0.04 * i, at: add(onGround(twisterSpot), 0.6 * (i - 1.5), 0.4 * (i - 1.5), 0.8 + 0.7 * i), dir: vMad([0, 0, 0.5], twist, i % 2 ? 1 : -1), speed: 5, count: 9, cone: 1.1, size: 0.75, life: 1.5, color: [...smoke], floor: groundY, seed: 540 + i, alpha: 0.5 })).flat(),
  ...fireBurst({ sec: cue.last, at: struck, radius: 2.4, count: 36, floor: groundY, seed: 550 }), ...dustRing({ sec: cue.last, at: onGround(ringSpots[4]!), radius: 4, height: 2.4, count: 26, color: [...soot], floor: groundY, seed: 551 }),
  ...dustRing({ sec: cue.last + 0.03, at: [down[0], down[1], groundY], radius: 3, height: 1.2, count: 18, color: [...smoke], floor: groundY, seed: 552 }),
];
export const gusts: readonly Gust[] = [
  ...row(5, (i): Gust => ({ sec: at(3 + 7 * i), at: foxAt(at(3 + 7 * i)), radius: 4.5, power: 0.8, kind: 'wake', dir: run })), ...landed.map((r): Gust => ({ sec: r.t, at: r.spot, radius: 6, power: 0.8, kind: 'ring' })),
  { sec: cue.third, at: foxAt(cue.third), radius: 5, power: 0.6, kind: 'ring' }, ...row(4, (i): Gust => ({ sec: cue.twister + 0.1 * i, at: onGround(twisterSpot), radius: 4, power: 0.6, kind: 'lift' })), { sec: cue.split, at: onGround(twisterSpot), radius: 6, power: 0.45, kind: 'ring' },
  { sec: at(158), at: foxAt(at(158)), radius: 4, power: 0.6, kind: 'ring' }, { sec: cue.last, at: [down[0], down[1], groundY], radius: 9, power: 1, kind: 'ring' },
];
export const marks: readonly GroundMark[] = [
  ...landed.map((r, i): GroundMark => ({ sec: r.t, at: [r.spot[0], r.spot[1], groundY], kind: 'crater', size: 1.5, seed: 70 + i })), ...landed.map((r, i): GroundMark => ({ sec: r.t, at: [r.spot[0], r.spot[1], groundY], kind: 'scorch', size: 2.2, hold: 2.4, seed: 72 + i })),
  { sec: cue.passB, at: onGround([45.4, -135.6, 0]), kind: 'slash', size: 14, dir: run, hold: 1.6, seed: 74 },
  ...row(13, (i): GroundMark => { const k = i / 12; return { sec: lerp(fires, ploughed, k), at: furrowAt(k), kind: 'scorch', size: 0.95, hold: 2.2, seed: 80 + i }; }),
  { sec: cue.split, at: onGround(twisterSpot), kind: 'scorch', size: 2.2, hold: 2, seed: 88 }, { sec: cue.fourth, at: [(launch[0] + trunk[0]) / 2, (launch[1] + trunk[1]) / 2, groundY], kind: 'slash', size: 9, dir: forward, hold: 1.8, seed: 89 },
  { sec: cue.last, at: [down[0] + 1.6, down[1], groundY], kind: 'slash', size: 8, dir: [1, 0, 0], hold: 2, seed: 90 }, { sec: cue.last, at: onGround(ringSpots[4]!), kind: 'scorch', size: 2.6, hold: 3, seed: 91 },
];

// ── 灯、亮点 ──
const flare = (t: number, sec: number, decay: number) => (t < sec ? 0 : Math.exp(-(t - sec) / decay));
/** 她手前头那一点：面朝第 t 秒的酒狐，胸前 */
const palms = (t: number): V3 => { const f = foxAt(t), d = vNorm([f[0] - her[0], f[1] - her[1], 0]); return add(her, d[0] * 0.42, d[1] * 0.42, 1.3); };
export const lights = (t: number): readonly FxLight[] => {
  if (t < at(-10) || t > at(300)) return [];
  const out: FxLight[] = landed.map((r) => new Lamp(add(r.spot, 0, 0, 1.2), lamps.fire, 90 * flare(t, r.t, 0.12), 13));
  if (ploughing(t)) out.push(new Lamp(add(beamTarget(t), 0, 0, 0.8), lamps.fire, 46, 8));
  const burning = smoothstep01(progress(t, fired, fired + 0.2)) * (1 - smoothstep01(progress(t, cue.split, gone)));
  if (burning > 0) out.push(new Lamp(add(onGround(twisterSpot), 0, 0, 2.2), lamps.fire, 95 * burning, 15));
  out.push(new Lamp(add(launch, 0, 0, 0.4), lamps.fox, 60 * flare(t, cue.waves, 0.08), 9), new Lamp(chest(foxAt(cue.third), 1.6), lamps.fox, 60 * flare(t, cue.third, 0.08), 9));
  // 掷假剑、踩断桩那一小截他背着光，跟一盏
  const tossing = smoothstep01(progress(t, at(134), at(142))) * (1 - smoothstep01(progress(t, at(158), at(170))));
  if (tossing > 0) out.push(new Lamp(add(foxAt(t), 0.4, -1.8, 2.2), lamps.fox, 24 * tossing, 6));
  // 她站在深处又穿一身黑，身前补一盏；拽陨石那几下再亮一倍，末两根断的时候才看得出是她拽的
  if (t < cue.face) out.push(new Lamp(add(her, 1.3, -1.7, 2), lamps.fire, 16 + 20 * smoothstep01(progress(t, at(158), at(168))), 6));
  if (t < cue.last) out.push(new Lamp(hangingAt(t), lamps.fire, 26 + 40 * progress(t, cue.grab, cue.last), 10));
  out.push(new Lamp(add(struck, 0, 0, 0.6), lamps.fire, 170 * flare(t, cue.last, 0.16), 18), new Lamp(add(split, -1, -1, 0), lamps.fox, 80 * flare(t, cue.last, 0.1), 11));
  return out.filter((l) => l.intensity > 0.5);
};
/** 光束啃着地面的那一点：一团烫的，火星往她那头反溅 */
const biting = (t: number): GlowItem[] => {
  if (!ploughing(t)) return [];
  const p = beamTarget(t), rand = mulberry32(6100 + Math.floor((t - fires) * 30)), on = Math.min(1, (t - fires) / 0.05), out: GlowItem[] = [new Glow(add(p, 0, 0, 0.12), undefined, 0.85 * on, [1, 0.42, 0.12], 0.75 * on, 0.35), new Glow(add(p, 0, 0, 0.12), undefined, 0.3 * on, [1, 0.8, 0.55], on, 0.8)];
  for (let i = 0; i < 9; i++) { const a = rand() * Math.PI * 2, r = 0.5 + 1.1 * rand(), q = add(p, Math.cos(a) * r, Math.sin(a) * r, 0.25 + 1.1 * rand()); out.push(new Glow(lerpV(p, q, 0.45), q, 0.028, [1, 0.6, 0.2], 0.95 * on, 0.7)); }
  return out;
};
export const glows = (t: number): readonly GlowItem[] => {
  const u = (t - cue.clap) / 0.24;
  if (u <= 0 || u >= 1) return biting(t);
  // 合掌那一下，掌心迸一圈火星
  const at0 = palms(t), k = 1 - u, rand = mulberry32(77), out: GlowItem[] = [new Glow(at0, undefined, 0.34 * k, [1, 0.5, 0.16], 0.9 * k, 0.6)];
  for (let i = 0; i < 14; i++) { const a = rand() * Math.PI * 2, r = (0.2 + 0.9 * rand()) * easeOutCubic(u), p = add(at0, Math.cos(a) * r, 0.2 * Math.sin(a) * r, Math.sin(a) * r); out.push(new Glow(lerpV(at0, p, 0.7), p, 0.02, [1, 0.6, 0.2], k, 0.7)); }
  return out;
};

// ── 骗她的那把剑、刀迹 ──
const planted: V3 = [ringSpots[4]![0] + 0.05, ringSpots[4]![1] - 0.44, groundY + 1.95], shoulder = (t: number): V3 => add(foxAt(t), 0.55, 0.35, 1.75);
export const phantoms: readonly Phantom[] = [{
  id: 'decoy', born: at(134), end: blades.decoy.end, gone: 'shatter', glints: [0, 0.16, 0.32, 0.46].map((x) => blades.decoy.hit + x),
  stages: [{ from: at(134), how: 'free', pose: (t) => { const p = shoulder(t); return { at: p, dir: vNorm([planted[0] - p[0], planted[1] - p[1], planted[2] - p[2]]) }; } }, { from: blades.decoy.shoot, how: 'fly', to: planted }, { from: blades.decoy.hit, how: 'stuck', at: planted, dir: vNorm([-0.1, 1, 0.02]) }],
}];
const cutTrail = (hit: number, hand: 'R' | 'L', before = 0.1, after = 0.12): Trail => ({ hand, from: hit - before, to: hit + after, color: hand === 'R' ? '#b266ff' : '#46b4ff' });
export const trails: readonly Trail[] = [cutTrail(cue.passA, 'R'), cutTrail(cue.passB, 'L'), cutTrail(cue.third, 'R'), cutTrail(cue.third, 'L'), cutTrail(cue.waves, 'R'), cutTrail(cue.waves, 'L'), cutTrail(cue.last, 'R', 0.12, 0.08), cutTrail(cue.last, 'L', 0.12, 0.08)];
