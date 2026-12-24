// 对射的镜头（纯函数）：一镜到底，酒狐肩后的长焦。前半往北看，教堂在她身后；两个人都跑起来的时候慢慢转过去，后半往东北看，樱花林在她身后。人越近镜头越宽。
// 写法是「往哪边看、离他多远、他在画面哪儿」，机位倒推：转多快直接看 look 那一列就知道。
import type { V3 } from '@engine/core/坐标.ts';
import { lerpV, rad, smoothstep01 } from '@engine/core/数学.ts';
import { starts } from './交接.ts';
import { cue, foxAt } from './对射-走位.ts';
import { cam, followed, groundY, progress } from './小工具.ts';
import type { Shot } from './类型.ts';

/** 帧、镜头朝哪（度，90 正北、0 正东）、离他几格、他偏画面中心多少（画面半宽的几成，负 = 左）、视角、镜头多高、对着他身上多高 */
type Rig = readonly [frame: number, look: number, back: number, side: number, fov: number, up: number, aim: number];
const rigs: readonly Rig[] = [
  [-10, 104, 12, -0.34, 13.2, 1.75, 1.3], [16, 102.5, 11, -0.38, 15.2, 1.75, 1.3], [32, 96, 10.9, -0.46, 16.6, 1.75, 1.3], [50, 79, 11.4, -0.42, 16.8, 1.85, 1.35], [68, 59, 12, -0.38, 15.2, 1.9, 1.4], [86, 47, 12.4, -0.4, 13.8, 1.95, 1.3],
  [108, 41.5, 11.2, -0.42, 15, 1.9, 1.32], [136, 42.5, 9.2, -0.44, 19, 1.75, 1.3], [166, 47, 8.4, -0.46, 20.6, 1.7, 1.25], [192, 58, 7.4, -0.48, 24, 1.65, 1.2], [212, 71, 6, -0.4, 27, 1.6, 1.15],
];
/** 过每一行，速度接得上（不等间隔的 Catmull-Rom） */
const at = (f: number): readonly number[] => {
  let i = 0;
  while (i + 2 < rigs.length && rigs[i + 1]![0] <= f) i++;
  const [p, q] = [rigs[i]!, rigs[i + 1]!], h = q[0] - p[0], x = Math.min(1, Math.max(0, (f - p[0]) / h)), x2 = x * x, x3 = x2 * x;
  const slope = (k: number, j: number) => { const [a, m, z] = [rigs[k - 1], rigs[k]!, rigs[k + 1]]; return a && z ? (((m[j]! - a[j]!) / (m[0] - a[0])) * (z[0] - m[0]) + ((z[j]! - m[j]!) / (z[0] - m[0])) * (m[0] - a[0])) / (z[0] - a[0]) : 0; };
  return p.map((v, j) => (2 * x3 - 3 * x2 + 1) * v + (x3 - 2 * x2 + x) * h * slope(i, j) + (3 * x2 - 2 * x3) * q[j]! + (x3 - x2) * h * slope(i + 1, j));
};
const pre = (t: number) => followed(foxAt, t, 0.24, starts.salvo, cue.gone - 1e-3), there = foxAt(cue.arrive);
/** 镜头跟着的那一点：瞬步那一下镜头先走。只早几帧，人没的那一刻还得整个在画面里 */
const led = (t: number): V3 => lerpV(pre(t), there, smoothstep01(progress(t, cue.gone - 5 / 60, cue.arrive + 7.4 / 60)));
export const shots: readonly Shot[] = [
  { name: '对射', from: starts.salvo, cam: (t) => {
    const [, look, back, side, fov, up, aim] = at((t - starts.salvo) * 60) as unknown as Rig, p = led(t), half = Math.tan(rad(fov) / 2) * (16 / 9), toFox = rad(look) - Math.atan(side * half);
    const pos: V3 = [p[0] - Math.cos(toFox) * back, p[1] - Math.sin(toFox) * back, groundY + up], ahead = back * Math.cos(Math.atan(side * half));
    return cam(pos, [pos[0] + Math.cos(rad(look)) * ahead, pos[1] + Math.sin(rad(look)) * ahead, groundY + aim], fov);
  } },
];
