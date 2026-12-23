// 交手这一段的镜头（纯函数）：每镜一个 from，画到下一镜为止。切在动作上：上一镜刀刚要到，下一镜正好打中。
// 朝向的规矩见 交手-走位.ts：大多在南边往北看，翻过头顶以前酒狐在画面右边，以后在左边。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, fireAt, fireFrom, fireTo, foxAt as foxPath, herAt as herPath, pillarSpots, stops } from './交手-走位.ts';
import { add, axes, cam, followed, groundY, mix, progress, spline, stopClock } from './小工具.ts';
import type { Shot } from './类型.ts';

const g = groundY;
/** 打中定住的那几帧，跟着人的镜头也一起定住 */
const clock = stopClock(stops), foxAt = (t: number): V3 => foxPath(clock(t)), herAt = (t: number): V3 => herPath(clock(t));
/** 两头慢中间快地走到几成 */
const eased = (t: number, t0: number, t1: number) => smoothstep01(progress(t, t0, t1));
/** 史蒂夫脸上抬起来、出门、擦着她肩膀过去；火球出手以后改成跟着火球 */
const rush = spline([
  [0, cam([44.16, -36.5, 10.32], [43.62, -37.5, 9.36], 44)], [0.28, cam([44.12, -36.62, 10.3], [43.6, -38, 9.42], 45)], [0.62, cam([43.7, -41, 10.35], [43.5, -56, 10.5], 58)], [0.95, cam([43.6, -55, 10.6], [43.5, -72, 10.7], 68)],
  [1.35, cam([43.5, -74.5, 10.6], [43.5, -95, 10.2], 70)], [1.6, cam([42.6, -90.5, 10.2], [43.6, -104, 9.6], 62)], [cue.fire + 0.02, cam([41.7, -99.2, 10.6], [45.6, -116, 9.2], 56)],
]);
const [fireDir, fireSide] = axes(fireFrom, fireTo);
const chase = (t: number) => {
  const p = fireAt(Math.min(t, cue.split)), f = foxAt(t), after = Math.max(0, t - cue.split), near = eased(t, cue.fire + 0.1, cue.split), back = 3.9;
  const eye = after > 0 ? mix(fireAt(cue.split), add(f, 0, 0, 1.35), Math.min(1, after / 0.12)) : p, gap = after > 0 ? lerp(back, 3.1, Math.min(1, after / 0.12)) : back;
  return cam([eye[0] - fireDir[0] * gap + fireSide[0] * lerp(-1.4, -0.5, near), eye[1] - fireDir[1] * gap + fireSide[1] * lerp(-1.4, -0.5, near), lerp(p[2] + 0.5, g + 0.8, near)], [lerp(p[0], f[0], near), lerp(p[1] - 6, f[1], near), lerp(p[2] - 0.6, g + 1.3, near)], lerp(58, 54, near), -4 * near);
};

export const shots: readonly Shot[] = [
  { name: '1-01 出门追火球', from: 0, cam: (t) => (t < cue.fire ? rush(t) : (() => { const k = eased(t, cue.fire, cue.fire + 0.16), a = rush(Math.min(t, cue.fire + 0.02)), c = chase(t); return { ...c, pos: mix(a.pos, c.pos, k), tgt: mix(a.tgt, c.tgt, k), roll: (c.roll ?? 0) * k }; })()) },
  { name: '1-02 肩后拨剑', from: cue.split + 0.22, cam: (t) => { const f = followed(foxAt, t, 0.1), her = followed(herAt, t, 0.1), [d, r] = axes(f, her); return cam([f[0] - d[0] * 4.1 - r[0] * 1.15, f[1] - d[1] * 4.1 - r[1] * 1.15, g + 1.25], add(mix(f, her, 0.3), 0, 0, 1.2), 38, 4); } },
  { name: '1-03 抽回去', from: b(1, 2.08), cam: (t) => { const f = followed(foxAt, t, 0.12), k = progress(t, b(1, 2.08), b(1, 3.2)); return cam([f[0] - 3 + 0.5 * k, f[1] - 1.8 - 0.3 * k, g + 0.75], add(f, 0.1, 0.1, 1.05), 48, -5); } },
  { name: '1-04 她肩后', from: b(1, 3.2), cam: (t) => { const her = followed(herAt, t, 0.14), f = followed(foxAt, t, 0.14), [d, r] = axes(her, f); return cam([her[0] - d[0] * 7.4 + r[0] * 1.7, her[1] - d[1] * 7.4 + r[1] * 1.7, g + 1.75], [lerp(her[0], f[0], 0.5) + r[0] * 0.5, lerp(her[1], f[1], 0.5) + r[1] * 0.5, g + 1.35], 20, -3); } },
  { name: '1-05 贴地滑铲', from: b(2, 0.58), cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, b(2, 0.58), b(2, 1.84)); return cam([f[0] - 1.3 + 0.7 * k, f[1] - 2.45, g + 0.42], add(f, -0.35, 0.1, 0.72), 58, 5); } },
  { name: '1-06 居合、燕返、平突', from: b(2, 1.84), cam: (t) => { const c = mix(followed(foxAt, t, 0.12), followed(herAt, t, 0.12), 0.5), k = progress(t, b(2, 1.84), b(2, 3.36)); return cam([c[0] + 0.7 - 1.3 * k, c[1] - 3.35, g + 0.7 + 0.2 * k], add(c, 0, 0, 1.12), 50, -5 + 8 * k); } },
  { name: '1-07 蛛腿连刺', from: b(2, 3.36), cam: (t) => { const f = followed(foxAt, t, 0.12), her = followed(herAt, t, 0.12), [d, r] = axes(her, f), k = progress(t, b(2, 3.36), b(3, 1.25)); return cam([her[0] - d[0] * (0.7 - 0.5 * k) + r[0] * (1.55 + 0.5 * k), her[1] - d[1] * (0.7 - 0.5 * k) + r[1] * (1.55 + 0.5 * k), g + 1.55 - 0.75 * k], add(mix(her, f, 0.86), 0, 0.1, 1.15), 54, 5 - 9 * k); } },
  { name: '1-08 翻过头顶、背后一刀', from: b(3, 1.25), cam: (t) => {
    const f = followed(foxAt, t, 0.1, -Infinity, cue.blast - 0.05), her = followed(herAt, t, 0.1), c = mix(f, her, 0.5), k = eased(t, b(3, 1.4), cue.backCut), a = lerp(-98, -52, k) * (Math.PI / 180), r = lerp(4.1, 3.6, k);
    return cam([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, g + lerp(0.6, 1.05, k)], [c[0], c[1], g + 1.2 + Math.max(0, f[2] - g) * 0.25], 54, lerp(-4, 4, k));
  } },
  { name: '1-09 一掌推飞', from: cue.blast - 0.05, cam: (t) => { const f = foxAt(t), k = eased(t, cue.blast + 0.04, cue.blast + 0.14), her = herAt(cue.blast); return cam([lerp(11.6, 5.2, eased(t, cue.blast + 0.03, cue.blast + 0.36)), lerp(-121.1, -121.4, k), g + 0.7], [lerp(lerp(f[0], her[0], 0.5), f[0], k), lerp(-118.4, f[1], k), g + 1.15 + Math.max(0, f[2] - g) * 0.45], 54, -5); } },
  { name: '1-10 拄杖', from: cue.stomp - 0.16, cam: (t) => { const k = easeOutCubic(progress(t, cue.stomp, cue.stomp + 0.2)); return cam([13.1 - 0.4 * k, -119.7, g + 0.45], [16.5, -118.3, g + 1.45], 52, 3); } },
  { name: '1-11 从脚底下顶起来', from: cue.launch - 0.035, cam: (t) => { const f = followed(foxAt, t, 0.05), k = eased(t, cue.launch + 0.06, cue.clang - 0.12), late = followed(foxAt, t - 0.05, 0.05); return cam([4.6 + 1.7 * k, -121.2, Math.max(g + 0.6, lerp(late[2] - 0.7, f[2] + 1.1, k))], [f[0] + 0.1, f[1], f[2] + lerp(0.2, 0.95, k)], 52, 5); } },
  { name: '1-12 当的一声、看懂了', from: cue.clang - 0.13, cam: (t) => {
    const her = herAt(cue.clang), f = foxAt(Math.max(t, cue.clang)), k = eased(t, cue.clang + 0.12, cue.realize + 0.04);
    return cam([lerp(her[0] + 3.3, f[0] + 1.25, k), lerp(her[1] - 1.9, f[1] + 1.2, k), g + lerp(0.95, 1.4, k)], [lerp(her[0] - 0.25, f[0], k), lerp(her[1] - 0.75, f[1], k), g + lerp(1.35, 1.38, k)], lerp(52, 42, k), lerp(4, -3, k));
  } },
  { name: '1-13 连断两根', from: cue.pillarA - 0.19, cam: (t) => { const k = eased(t, cue.pillarA + 0.12, cue.pillarB + 0.08), [ax, ay] = pillarSpots.a, [bx, by] = pillarSpots.b, [d, r] = axes([ax, ay, 0], [bx, by, 0]); return cam([bx + d[0] * 9.2 - r[0] * 3.2, by + d[1] * 9.2 - r[1] * 3.2, g + 1.4], [lerp(ax, bx, k) + r[0] * lerp(0.9, 0.2, k), lerp(ay, by, k) + r[1] * lerp(0.9, 0.2, k), g + 1.45], 24, -3); } },
  { name: '1-14 十字刀气', from: cue.pillarB + 0.12, cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, cue.pillarB + 0.12, cue.waves[1] + 0.04); return cam([f[0] + 2.9 + 0.5 * k, f[1] - 1.7, g + 0.7], add(f, 0.1, 0, 1.15), 52, -5); } },
  { name: '1-15 从柱子后面露出来', from: cue.waves[1] + 0.04, cam: (t) => { const k = easeInOutCubic(progress(t, cue.pillarC + 0.08, cue.pillarC + 0.26)), [cx, cy] = pillarSpots.c, her = herAt(t); return cam([cx + 4.6 - 1.4 * k, cy - 0.2, g + 1.35], [her[0], her[1] + lerp(-0.1, 0, k), g + lerp(1.4, 1.6, k)], lerp(38, 17, k), 0); } },
  { name: '1-16 雨', from: cue.ascend + 0.05, cam: (t) => { const f = followed(foxAt, t, 0.1), her = followed(herAt, t, 0.1), [d, r] = axes(f, her); return cam([f[0] - d[0] * 3.5 + r[0] * 1.6, f[1] - d[1] * 3.5 + r[1] * 1.6, g + 0.55], [lerp(f[0], her[0], 0.45), lerp(f[1], her[1], 0.45), lerp(g + 0.7, her[2] + 0.2, 0.36)], 62, -6); } },
  { name: '1-17 踩着流星', from: cue.leap - 0.02, cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, cue.leap, b(6, 1.4)); return cam([f[0] - 1.4 + 2.6 * k, f[1] - 3, f[2] + 1.6], add(f, 0.45, 0.2, 0.8), 58, 9 - 15 * k); } },
  { name: '1-18 越过她头顶、举刀', from: b(6, 1.4), cam: (t) => {
    const f = followed(foxAt, t, 0.08), her = followed(herAt, t, 0.16), k = eased(t, b(6, 1.55), b(6, 2.45)), low = add(her, 2.4, -2.9, 2.9), turn = eased(t, b(6, 2.4), b(6, 3.7));
    return cam(mix(low, [f[0] - 1.6 + 1.1 * turn, f[1] - 3.1, f[2] + 1.6 - 0.5 * turn], k), mix(add(mix(her, f, 0.45), 0, 0, 1), add(f, 0, 0, 1.2), k), lerp(60, 48, k), lerp(6, -5, k));
  } },
  { name: '1-19 天上那一刀', from: cue.skyCut - 0.035, cam: (t) => { const f = followed(foxAt, t, 0.05), her = followed(herAt, t, 0.05), c = mix(f, her, 0.5), k = progress(t, cue.skyCut, cue.crash); return cam([c[0] - 3.5, c[1] - 1.5 + 0.8 * k, c[2] + 1.2 + 0.6 * k], add(c, 0, 0, 1.15), 54, -9 + 17 * k); } },
  { name: '1-20 砸地', from: cue.crash - 0.13, cam: (t) => { const k = easeOutCubic(progress(t, cue.crash + 0.04, cue.vanish)); return cam([lerp(39.2, 41, k), lerp(-116.2, -115.1, k), g + lerp(0.5, 0.78, k)], [43.5, -113.8, g + lerp(1.15, 0.85, k)], lerp(52, 42, k), 3); } },
  { name: '1-21 砍空', from: cue.vanish - 0.02, cam: (t) => { const k = easeOutCubic(progress(t, cue.vanish, b(8))); return cam([41.7 - 0.2 * k, -117.2 - 0.3 * k, g + 0.85], [43.4, -113.4, g + 1.1], 48, -3); } },
];
