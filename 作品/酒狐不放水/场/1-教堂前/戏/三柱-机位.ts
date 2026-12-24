// 三柱这一段的三个镜头（纯函数）：镜 3 一镜到底，机位一直在南边往北看，跟着酒狐从左到右、再跟回来；镜 4 前半从酒狐西南看过去，酒狐在左边三分之一，三根柱子和她从左到右排开；后半反过来朝西拍她的脸，西边地上那把剑露在远处。
import { b } from './交接.ts';
import { cam, groundY, spline } from './小工具.ts';
import { cue } from './三柱-走位.ts';
import type { Shot } from './类型.ts';

const g = groundY;
type At = readonly [x: number, y: number, up: number];
const rig = (pos: At, tgt: At, fov: number, roll = 0) => cam([pos[0], pos[1], g + pos[2]], [tgt[0], tgt[1], g + tgt[2]], fov, roll);
const pillars = spline([
  [b(6, 2), rig([54.6, -117.2, 1.6], [53.1, -109.7, 1.15], 39)], [cue.caught, rig([58.8, -118, 1.7], [56.6, -110.2, 1.2], 40)], [cue.clang, rig([62.2, -117.6, 1.7], [58.9, -110.8, 1.1], 37)], [b(7, 0.6), rig([62.4, -117.8, 1.8], [59.1, -111, 1.05], 38)],
  [b(7, 1.3), rig([59.2, -118.9, 1.9], [56.9, -110.9, 1.05], 40)], [b(7, 2), rig([56.1, -117.1, 1.8], [56.6, -109.6, 1.3], 41)], [cue.tap, rig([54.6, -115.8, 1.6], [56.4, -109.2, 1.15], 41)], [cue.far, rig([54.2, -115.8, 1.6], [55.9, -109.3, 1.15], 41)],
]);
const behindFox = spline([
  [cue.far, rig([46.6, -118.2, 1.5], [54.1, -111.6, 1.4], 37)], [cue.sweep, rig([46.35, -117.9, 1.45], [53.4, -112, 1.35], 36)], [cue.click, rig([46.2, -117.6, 1.45], [53.2, -112, 1.3], 35)], [cue.split, rig([46.3, -117.5, 1.45], [53.4, -112, 1.25], 34)], [cue.close, rig([47.6, -117, 1.5], [54.8, -111.7, 1.2], 32)],
]);
const herFace = spline([
  [cue.close, rig([57.9, -110.35, 1.52], [50, -112.6, 1.28], 36)], [cue.smoke, rig([58, -110.3, 1.5], [50, -112.6, 1.26], 37)], [cue.end, rig([60, -109.2, 1.35], [51.6, -112.4, 1.2], 42)],
]);
export const shots: readonly Shot[] = [
  { name: '3 三根柱子', from: b(6, 2), cam: pillars },
  { name: '4甲 隔空拆柱', from: cue.far, cam: behindFox },
  { name: '4乙 她看懂了那把剑', from: cue.close, cam: herFace },
];
