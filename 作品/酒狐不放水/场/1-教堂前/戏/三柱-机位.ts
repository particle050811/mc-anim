// 三柱这一段的三个镜头（纯函数）：镜 3 一镜到底，机位一直在南边往北看，跟着酒狐从左到右、再跟回来；镜 4 前半从酒狐西南看过去，酒狐在左边三分之一，三根柱子和她从左到右排开；后半反过来朝西拍她的脸，西边地上那把剑露在远处。
import { b } from './交接.ts';
import { cam, groundY, spline } from './小工具.ts';
import { cue } from './三柱-走位.ts';
import type { Shot } from './类型.ts';

const g = groundY;
type At = readonly [x: number, y: number, up: number];
const rig = (pos: At, tgt: At, fov: number, roll = 0) => cam([pos[0], pos[1], g + pos[2]], [tgt[0], tgt[1], g + tgt[2]], fov, roll);
/** 镜 3 的机位。红圈的样条末尾接 b(6, 2) 和 b(6, 2) + 0.001 这两刻，位置、速度都对得上，切过来看不出切口 */
export const pillarsCam = spline([
  [b(6, 2), rig([53.1, -118.7, 1.65], [52.45, -109.7, 1.15], 40)], [cue.caught, rig([58.8, -118, 1.7], [56.6, -110.2, 1.2], 40)], [cue.clang, rig([62.2, -117.6, 1.7], [58.9, -110.8, 1.1], 37)], [b(7, 0.6), rig([62.4, -117.8, 1.8], [59.1, -111, 1.05], 38)],
  [b(7, 1.3), rig([59.2, -118.9, 1.9], [56.9, -110.9, 1.05], 40)], [b(7, 2), rig([56.1, -117.1, 1.8], [56.6, -109.6, 1.3], 41)], [cue.tap, rig([54.05, -116.3, 1.6], [55.85, -109.2, 1.15], 42)], [cue.far, rig([53.7, -116.3, 1.6], [55.5, -109.3, 1.15], 42)],
]);
const behindFox = spline([
  [cue.far, rig([46.6, -118.2, 1.5], [54.1, -111.6, 1.4], 37)], [cue.sweep, rig([46.35, -117.9, 1.45], [53.4, -112, 1.35], 36)], [cue.click, rig([46.2, -117.6, 1.45], [53.2, -112, 1.3], 35)], [cue.split, rig([46.3, -117.5, 1.45], [53.4, -112, 1.25], 34)], [cue.close, rig([46.9, -117.2, 1.5], [54.1, -111.8, 1.2], 33)],
]);
const herFace = spline([
  [cue.close, rig([57.8, -110.3, 1.52], [50, -112.5, 1.34], 35)], [cue.smirk, rig([57.7, -110.3, 1.54], [50, -112.5, 1.36], 34)], [cue.smoke, rig([57.85, -110.25, 1.52], [50, -112.5, 1.3], 36)], [cue.end, rig([59.6, -109.4, 1.4], [51.4, -112.3, 1.22], 41)],
]);
export const shots: readonly Shot[] = [
  { name: '3 三根柱子', from: b(6, 2), cam: pillarsCam },
  { name: '4甲 隔空拆柱', from: cue.far, cam: behindFox },
  { name: '4乙 她看懂了那把剑', from: cue.close, cam: herFace },
];
