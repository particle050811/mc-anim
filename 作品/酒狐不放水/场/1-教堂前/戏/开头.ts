// 开头三镜的总装：谁在哪、什么动作、机位来自 开头-走位.ts、开头-动作.ts；这里排烟、风、扭曲、震屏、灯。从骨骼上长出来的光（眼睛、杖尖、镡口）和花瓣雨在 开头-画面.tsx。
// 交给后面打戏的那一刻（cue.end）：酒狐已经跑起来，亚波伦刚落地、杖尖亮着，谁都没停。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep01 } from '@engine/core/数学.ts';
import { Glow } from '@库/特效/光片项.ts';
import type { GlowItem, Rgb } from '@库/特效/命中火花状态.ts';
import { Puff } from '@库/特效/烟尘计划.ts';
import { Lamp } from '../../../特效/逐帧件.ts';
import { earFlicks, foxFaceKeys, foxPoseKeys, herBars, herFaces, herMoves, pressed } from './开头-动作.ts';
import { airSpot, cue, foxAt, foxSpot, foxYaw, hallNear, hallSpot, herAt, herLook, herYaw, inHall, landSpot, shots } from './开头-走位.ts';
import { sounds } from './开头-声音.ts';
import { foxTake, takeShot, withTake } from './开头-酒狐.ts';
import { add, groundY, progress, row } from './小工具.ts';
import type { Act, FoxGear } from './类型.ts';

export { cue, hallNear, inHall };

// ── 紫烟 ──
const violet: Rgb = [0.46, 0.2, 0.62], dusk: Rgb = [0.2, 0.08, 0.3], wine: Rgb = [0.44, 0.07, 0.2];
const tone = (k: number): Rgb => (k < 0.5 ? violet : k < 0.8 ? dusk : wine);
/** 杖一顿，烟从脚底下绕着她往上卷，把人裹没 */
const veil = row(64, (i) => {
  const r = mulberry32(8100 + i * 17), h = i / 64, a = r() * Math.PI * 2, out = 0.24 + 0.22 * r();
  return new Puff({ sec: cue.tap + 0.115 * h + 0.03 * r(), p: add(hallSpot, Math.cos(a) * out, Math.sin(a) * out, 0.05 + 1.85 * h), v: [-Math.sin(a) * 2.4, Math.cos(a) * 2.4, 1.4 + 1.8 * r()], drag: 2.4, rise: 1.2, r0: 0.2 + 0.1 * r(), r1: 0.5 + 0.28 * r(), grow: 0.1, life: 0.4 + 0.35 * r(), alpha: 0.9, fadeIn: 0.03, color: tone(r()), colorEnd: dusk, heat: 0.16 * r(), cool: 0.12, angle: r() * 6.28, spin: (r() - 0.5) * 5, tex: i % 4 });
});
/** 从门洞里涌出来，绕着现身那一点卷拢。切镜前就冒头的那几团不带火色：从暗处的教堂里望出去，带了就是一块块黄斑 */
const heart: V3 = add(airSpot, 0, 0, 1.1);
const gather = row(74, (i) => {
  const r = mulberry32(8400 + i * 23), born = cue.yard - 0.1 + 0.26 * (i / 74) + 0.03 * r(), arrive = cue.open - born + 0.02 * r();
  return new Puff({ sec: born, p: [lerp(42.2, 44.8, r()), -75.6 - 1.6 * r(), lerp(9.2, 12, r())], to: add(heart, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7, (r() - 0.5) * 1.1), arrive, swirl: (r() < 0.8 ? 1 : -1) * (0.5 + 0.5 * r()), r0: 0.42 + 0.3 * r(), r1: 0.3, grow: 0.3, life: arrive, alpha: 0.86, fadeIn: 0.05, fadeOut: 0.12, color: tone(r()), heat: born < cue.yard ? 0 : 0.12 * r(), cool: 0.3, angle: r() * 6.28, spin: (r() - 0.5) * 6, tex: i % 4, stretch: 0.05 });
});
/** 重拍那一下往四面炸开，一圈横着的跑得最远；人从里头现出来 */
const burst = row(66, (i) => {
  const r = mulberry32(8700 + i * 29), a = r() * Math.PI * 2, flat = i % 3 !== 0, h = flat ? (r() - 0.5) * 0.35 : (r() - 0.3) * 1.6, v = flat ? 17 + 9 * r() : 7 + 7 * r();
  return new Puff({ sec: cue.open + 0.02 * r(), p: add(heart, Math.cos(a) * 0.35, Math.sin(a) * 0.35, h * 0.5), v: [Math.cos(a) * v, Math.sin(a) * v, h * v * 0.6], drag: 6 + 2 * r(), rise: 1.4, r0: 0.32 + 0.2 * r(), r1: 0.95 + 0.6 * r(), grow: 0.16, life: 0.5 + 0.55 * r(), alpha: 0.8, fadeIn: 0.015, fadeOut: 0.75, color: tone(r()), colorEnd: dusk, heat: 0.3 * r(), cool: 0.08, angle: r() * 6.28, spin: (r() - 0.5) * 4, tex: i % 4 });
});
/** 她落地、酒狐蹬地各带起一小片尘 */
const kicked = row(20, (i) => {
  const r = mulberry32(9000 + i * 31), hers = i >= 7, at = hers ? landSpot : foxSpot, sec = hers ? cue.land - 0.02 : cue.dash, a = hers ? r() * Math.PI * 2 : -Math.PI / 2 + (r() - 0.5) * 1.4, v = hers ? 5 + 4 * r() : 3 + 3 * r();
  return new Puff({ sec: sec + 0.02 * r(), p: add(at, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.12), v: [Math.cos(a) * v, Math.sin(a) * v, 0.8 + 1.2 * r()], drag: 4, r0: 0.16, r1: 0.5 + 0.3 * r(), grow: 0.2, life: 0.5 + 0.4 * r(), alpha: 0.34, color: [0.6, 0.46, 0.52], angle: r() * 6.28, spin: (r() - 0.5) * 3, tex: i % 4, floor: groundY });
});

// ── 风 ──
/** 翅膀张开扇出来的那股风：风头一秒跑几格，几时扑到酒狐身上 */
export const front = 95, struck = cue.open + Math.hypot(foxSpot[0] - airSpot[0], foxSpot[1] - airSpot[1]) / front;
const gale = (t: number, from: number, rest: number) => (t < from ? 0 : smoothstep01(progress(t, from, from + 0.07)) * lerp(rest, 1, Math.exp(-(t - from) * 4)));
const wind = (t: number): V3 => { const k = gale(t, cue.open, 0.25); return [-0.5 * (1 - k), 0.3 - 15 * k, lerp(-2.4, 0.4, k)]; };
const hairWind = (t: number): V3 => { const k = gale(t, struck, 0.4); return [-0.7 + 1.6 * k, 0.5 - 20 * k, 2 * k]; };

// ── 光 ──
const flash = (t: number): GlowItem[] => {
  const s = t - cue.open, swell = progress(t, cue.open - 0.2, cue.open), k = s < 0 ? 0 : Math.exp(-s * 13);
  if (swell <= 0 || k < 0.01 && s > 0) return [];
  // 炸开前烟心里先亮起来
  if (s < 0) return [new Glow(heart, undefined, 0.3 + 0.7 * swell, [0.62, 0.2, 0.9], 0.5 * swell ** 2, 0.2, 1.2)];
  // 收得快：第三帧就要看得清横着的杖
  return [new Glow(heart, undefined, 0.9 + 9 * s, [0.8, 0.4, 1], 0.6 * k * k, 0.6, 1.2), new Glow(heart, undefined, 3.2 + 12 * s, [0.5, 0.12, 0.8], 0.26 * k, 0, 1.2), new Glow(heart, undefined, 1.2 + 26 * s, [0.8, 0.5, 1], 0.45 * k, 0, 1, 'ring')];
};
/** 杖尖亮几成：指过来的时候开始，落地那一刻最亮，留给后面第一箭 */
export const charge = (t: number) => smoothstep01(progress(t, cue.point, cue.land));
/** 教堂里几乎不点灯，只有史蒂夫头顶那一盏：两个人在光里，椅子、墙、门口都沉在暗处，门外那两点眼光才压得住 */
export const hallLamp = 0.07;
const altar = new Lamp([46.6, -35, 13.4], '#ffb894', 40, 11);
/** 头顶那只眼睛的火光落在她帽檐、头发、肩上，背影才分得出边 */
const crownLamp = (t: number) => new Lamp(add(hallSpot, 0, 0, 2.3), '#ff7a3a', 0.2 + 3 * smoothstep01(progress(t, cue.look, cue.met)), 5);
const lights = (t: number): Lamp[] => {
  if (t < cue.hall && !inHall(t)) return [...foxTake.lights(t)];
  if (inHall(t) && t < cue.yard - 0.1) return [altar, crownLamp(t)];
  if (t < cue.yard - 0.1 || t >= cue.end) return [];
  const s = t - cue.open, glow = s < 0 ? 14 * clamp01(1 + s / 0.42) : 14 + 190 * Math.exp(-s * 11), her = herAt(t);
  // 纯数据这边拿不到骨骼，杖尖按她平端着杖估：身前两格、齐肩
  return [...(inHall(t) ? [altar] : []), new Lamp(heart, '#b46cff', glow * clamp01(1.4 - Math.max(0, s) * 1.6), 16), new Lamp(add(her, 0.2, -2, 1.4), '#ff6a24', 30 * charge(t), 10)];
};

/** 拇指一顶，刀出来两像素多 */
const gear = (t: number): FoxGear => ({ hold: 'none', weapon: 'dual', sheaths: true, loneSheath: true, mask: true, ...(t < cue.hall ? { sling: pressed } : {}), slip: 2.6 * smoothstep01(progress(t, cue.thumb - 0.03, cue.thumb + 0.03)) });
/** 第二镜里酒狐站在树荫底下，镜头这边补的那盏灯收掉大半：从教堂里望过去只有眼睛亮。第一镜各版自己定 */
export const faceLamp = (t: number) => (t < cue.hall && !inHall(t) ? foxTake.front(t) : t < cue.yard ? 0.22 : 1);

export const opening: Act = {
  name: '开头', from: 0, to: cue.end,
  fox: withTake(foxTake, { at: foxAt, yaw: foxYaw, poses: foxPoseKeys, faces: foxFaceKeys, earFlicks, gear }),
  her: { at: herAt, cuts: [cue.yard], lookAt: herLook, yaw: herYaw, bars: herBars, moves: herMoves, faces: herFaces, gone: [[cue.gone, cue.open - 1e-6]] },
  shots: [takeShot(foxTake), ...shots.slice(1)], healthBar: (t) => progress(t, cue.open, cue.open + 0.2), dim: (t) => (inHall(t) ? 0.8 : 0), wind, hairWind, puffs: [...veil, ...gather, ...burst, ...kicked], glows: flash, lights,
  shocks: [{ at: heart, sec: cue.open, radius: 7, strength: 1, sphereSec: 0.02, blur: 0.03 }],
  impacts: [{ sec: cue.open, strength: 0.014, dir: [0, -1, 0.2], durationSec: 0.32 }, { sec: struck, strength: 0.006, dir: [0, -1, 0], durationSec: 0.3, freq: 14 }],
  sounds: [...foxTake.sounds, ...sounds.filter((x) => (x.在 as { sec: number }).sec >= cue.hall)],
};
