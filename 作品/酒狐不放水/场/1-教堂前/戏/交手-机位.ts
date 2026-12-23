// 交手这一段的镜头（纯函数）：每镜一个 from，画到下一镜为止。切在动作上：上一镜刀刚要到，下一镜正好打中。
// 朝向的规矩见 交手-走位.ts：大多在南边往北看，翻过头顶以前酒狐在画面右边，以后在左边。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, fireAt, fireFrom, fireTo, foxAt, herAt, pillarSpots } from './交手-走位.ts';
import { add, axes, cam, followed, groundY, mix, progress, spline } from './小工具.ts';
import type { Shot } from './类型.ts';

const g = groundY;
/** 两头慢中间快地走到几成 */
const eased = (t: number, t0: number, t1: number) => smoothstep01(progress(t, t0, t1));
/** 史蒂夫脸上抬起来、出门、擦着她肩膀过去；火球出手以后改成跟着火球 */
const rush = spline([
  [0, cam([44, -36.6, 10.25], [44.55, -37.75, 9.35], 46)], [0.3, cam([43.95, -36.9, 10.3], [44.3, -39, 9.55], 48)], [0.62, cam([43.7, -41, 10.35], [43.5, -56, 10.5], 58)], [0.95, cam([43.6, -55, 10.6], [43.5, -72, 10.7], 68)],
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
  { name: '1-04 她肩后', from: b(1, 3.2), cam: (t) => { const her = followed(herAt, t, 0.14), f = followed(foxAt, t, 0.14), [d, r] = axes(her, f); return cam([her[0] - d[0] * 7 + r[0] * 1.5, her[1] - d[1] * 7 + r[1] * 1.5, g + 2.1], [lerp(her[0], f[0], 0.5) + r[0] * 0.55, lerp(her[1], f[1], 0.5) + r[1] * 0.55, g + 1.45], 20, -3); } },
  { name: '1-05 贴地滑铲', from: b(2, 0.58), cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, b(2, 0.58), b(2, 1.84)); return cam([f[0] - 1.5 + 0.7 * k, f[1] - 2.6, g + 0.4], add(f, -0.35, 0.1, 0.7), 56, 5); } },
  { name: '1-06 居合、燕返、平突', from: b(2, 1.84), cam: (t) => { const c = mix(followed(foxAt, t, 0.12), followed(herAt, t, 0.12), 0.5), k = progress(t, b(2, 1.84), b(2, 3.36)); return cam([c[0] + 0.7 - 1.3 * k, c[1] - 3.35, g + 0.7 + 0.2 * k], add(c, 0, 0, 1.12), 50, -5 + 8 * k); } },
  { name: '1-07 蛛腿连刺', from: b(2, 3.36), cam: (t) => { const f = followed(foxAt, t, 0.12), her = followed(herAt, t, 0.12), [d, r] = axes(her, f), k = progress(t, b(2, 3.36), b(3, 1.25)); return cam([her[0] - d[0] * (0.7 - 0.5 * k) + r[0] * (1.55 + 0.5 * k), her[1] - d[1] * (0.7 - 0.5 * k) + r[1] * (1.55 + 0.5 * k), g + 1.55 - 0.75 * k], add(mix(her, f, 0.86), 0, 0.1, 1.15), 54, 5 - 9 * k); } },
  { name: '1-08 翻过头顶、背后一刀', from: b(3, 1.25), cam: (t) => {
    const f = followed(foxAt, t, 0.1, -Infinity, cue.blast - 0.05), her = followed(herAt, t, 0.1), c = mix(f, her, 0.5), k = eased(t, b(3, 1.4), cue.backCut), a = lerp(-98, -52, k) * (Math.PI / 180), r = lerp(4.1, 3.6, k);
    return cam([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, g + lerp(0.6, 1.05, k)], [c[0], c[1], g + 1.2 + Math.max(0, f[2] - g) * 0.25], 54, lerp(-4, 4, k));
  } },
  { name: '1-09 一掌推飞', from: cue.blast - 0.04, cam: (t) => { const f = foxAt(t), k = eased(t, cue.blast + 0.02, cue.blast + 0.12), her = herAt(cue.blast); return cam([lerp(10, 5.4, eased(t, cue.blast + 0.02, cue.blast + 0.36)), -121, g + 0.75], [lerp(lerp(f[0], her[0], 0.5), f[0], k), lerp(-118.4, f[1], k), g + 1.1 + Math.max(0, f[2] - g) * 0.4], 54, -5); } },
  { name: '1-10 拄杖', from: cue.stomp - 0.1, cam: (t) => { const k = easeOutCubic(progress(t, cue.stomp, cue.stomp + 0.2)); return cam([13.1 - 0.4 * k, -119.7, g + 0.45], [16.5, -118.3, g + 1.45], 52, 3); } },
  { name: '1-11 三条紫线', from: cue.launch - 0.05, cam: (t) => { const f = followed(foxAt, t, 0.07); return cam([f[0] - 8, f[1] + 1.6, Math.max(g + 4, f[2] + 3.6)], [lerp(f[0], 16.2, 0.62), -119.2, lerp(f[2] + 0.9, g + 1.2, 0.66)], 42, 4); } },
  { name: '1-12 当的一声、看懂了', from: cue.clang - 0.14, cam: (t) => {
    const her = herAt(cue.clang), f = foxAt(Math.max(t, cue.clang)), k = eased(t, cue.clang + 0.1, cue.realize + 0.03);
    return cam([lerp(her[0] - 0.4, f[0] + 0.9, k), lerp(her[1] - 3.3, f[1] - 1.75, k), g + lerp(0.95, 1.4, k)], [lerp(her[0] - 0.75, f[0] + 0.05, k), lerp(her[1], f[1] + 0.1, k), g + lerp(1.35, 1.42, k)], lerp(50, 42, k), lerp(4, -3, k));
  } },
  { name: '1-13 连断两根', from: cue.pillarA - 0.19, cam: (t) => { const k = eased(t, cue.pillarA + 0.1, cue.pillarB + 0.1), [ax, ay] = pillarSpots.a, [bx, by] = pillarSpots.b, [d, r] = axes([ax, ay, 0], [bx, by, 0]); return cam([bx + d[0] * 9.4 - r[0] * 1.5, by + d[1] * 9.4 - r[1] * 1.5, g + 1.5], [lerp(ax, bx, k) + r[0] * 0.6, lerp(ay, by, k) + r[1] * 0.6, g + 1.45], 23, -3); } },
  { name: '1-14 十字刀气', from: cue.pillarB + 0.13, cam: (t) => { const f = followed(foxAt, t, 0.08), k = progress(t, cue.pillarB + 0.13, b(5, 1.85)); return cam([f[0] + 3.3 + 0.5 * k, f[1] - 1.5, g + 0.75], add(f, 0.1, 0, 1.15), 50, -4); } },
  { name: '1-15 从柱子后面露出来', from: cue.waves[1] + 0.03, cam: (t) => { const k = easeInOutCubic(progress(t, cue.pillarC + 0.06, cue.pillarC + 0.24)), [cx, cy] = pillarSpots.c, her = herAt(t); return cam([cx + 4.6 - 1.2 * k, cy - 0.2, g + 1.35], [her[0], her[1] + lerp(-0.1, 0, k), g + lerp(1.4, 1.65, k)], lerp(38, 21, k), 0); } },
  { name: '1-16 雨', from: cue.ascend - 0.03, cam: (t) => { const f = followed(foxAt, t, 0.14), her = followed(herAt, t, 0.14), [d, r] = axes(her, f); return cam([her[0] - d[0] * 5.6 + r[0] * 1.9, her[1] - d[1] * 5.6 + r[1] * 1.9, her[2] + 3.4], [lerp(her[0], f[0], 0.72) + r[0] * 0.6, lerp(her[1], f[1], 0.72) + r[1] * 0.6, lerp(her[2], g, 0.72) + 1], 19, -5); } },
  { name: '1-17 踩着流星', from: cue.leap - 0.02, cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, cue.leap, b(6, 1.4)); return cam([f[0] - 1.8 + 2.8 * k, f[1] - 3.5, f[2] + 1.7], add(f, 0.4, 0.2, 0.85), 58, 9 - 15 * k); } },
  { name: '1-18 越过她头顶、举刀', from: b(6, 1.4), cam: (t) => {
    const f = followed(foxAt, t, 0.1), her = followed(herAt, t, 0.16), k = eased(t, b(6, 1.7), b(6, 2.9)), low = add(her, 2.4, -2.9, 2.9);
    return cam(mix(low, [f[0] - 1.3, f[1] - 3.3, f[2] + 1.5], k), mix(add(mix(her, f, 0.45), 0, 0, 1), add(f, 0, 0, 1.05), k), lerp(60, 52, k), lerp(6, -4, k));
  } },
  { name: '1-19 天上那一刀', from: cue.skyCut - 0.035, cam: (t) => { const f = followed(foxAt, t, 0.05), her = followed(herAt, t, 0.05), c = mix(f, her, 0.5), k = progress(t, cue.skyCut, cue.crash); return cam([c[0] - 3.5, c[1] - 1.5 + 0.8 * k, c[2] + 1.2 + 0.6 * k], add(c, 0, 0, 1.15), 54, -9 + 17 * k); } },
  { name: '1-20 砸地', from: cue.crash - 0.2, cam: (t) => { const k = easeOutCubic(progress(t, cue.crash, cue.vanish)); return cam([40.6 - 0.3 * k, -117.3 - 0.3 * k, g + 0.42], [43.4, -113.2, g + 1.35 - 0.3 * k], 50, 3); } },
  { name: '1-21 砍空', from: cue.vanish - 0.04, cam: (t) => { const k = easeOutCubic(progress(t, cue.vanish, b(8))); return cam([41.4 - 0.2 * k, -116.5 - 0.4 * k, g + 0.85], [43.4, -112.8, g + 1.1], 50, -3); } },
];
