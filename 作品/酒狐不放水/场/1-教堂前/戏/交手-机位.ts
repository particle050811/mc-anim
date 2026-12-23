// 交手这一段的镜头（纯函数）：每镜一个 from，画到下一镜为止。切在动作上：上一镜刀刚要到，下一镜正好打中。
// 朝向的规矩见 交手-走位.ts：翻过头顶以前镜头在西边，以后在南边，酒狐一直在画面右边。
import type { V3 } from '@engine/core/坐标.ts';
import { easeInOutCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { cue, fireAt, foxAt, herAt, pillarSpots } from './交手-走位.ts';
import { add, axes, cam, followed, groundY, mix, progress, spline } from './小工具.ts';
import type { Shot } from './类型.ts';

const g = groundY;
/** 出门、绕过她肩膀、追着火球飞过去：先走样条，火球出手以后改成跟着火球 */
const rush = spline([
  [0, cam([45.6, -34.4, 9.62], [43.7, -40, 9.75], 50)], [0.5, cam([45.3, -35.3, 9.7], [43.6, -44, 9.9], 53)], [0.95, cam([44, -47, 10.3], [43.5, -62, 10.7], 66)], [1.3, cam([43.6, -70, 10.7], [43.5, -92, 10.4], 70)],
  [1.55, cam([44.3, -87.5, 10.4], [43.6, -108, 9.4], 64)], [cue.fire + 0.02, cam([46.7, -98.8, 10.7], [43.6, -120, 9], 58)],
]);
const chase = (t: number) => {
  const p = fireAt(Math.min(t, cue.split)), f = foxAt(t), after = Math.max(0, t - cue.split), near = smoothstep01(progress(t, cue.fire + 0.1, cue.split)), back = Math.max(3.3, 4.2 - after * 6), y = Math.max(p[1], f[1] + 1.2) + back;
  return cam([p[0] + lerp(1.5, 0.35, near), y, lerp(p[2] + 0.4, g + 0.75, near)], [lerp(p[0], f[0], near), Math.min(p[1], f[1]) - lerp(9, 0, near), lerp(p[2] - 0.6, g + 1.35, near)], lerp(58, 56, near), -4 * near);
};

export const shots: readonly Shot[] = [
  { name: '1-01 出门追火球', from: 0, cam: (t) => (t < cue.fire ? rush(t) : (() => { const k = smoothstep01(progress(t, cue.fire, cue.fire + 0.16)), a = rush(Math.min(t, cue.fire + 0.02)), c = chase(t); return { ...c, pos: mix(a.pos, c.pos, k), tgt: mix(a.tgt, c.tgt, k), roll: (c.roll ?? 0) * k }; })()) },
  { name: '1-02 肩后拨剑', from: b(1, 0.62), cam: (t) => { const f = followed(foxAt, t, 0.12), her = herAt(t), [d, r] = axes(f, her); return cam([f[0] - d[0] * 2.7 + r[0] * 1.05, f[1] - d[1] * 2.7 + r[1] * 1.05, f[2] + 1.0], add(mix(f, her, 0.2), 0, 0, 1.25), 58, 5); } },
  { name: '1-03 抽回去', from: b(1, 1.55), cam: (t) => { const f = followed(foxAt, t, 0.16), k = progress(t, b(1, 1.55), b(1, 3.3)); return cam([f[0] - 3.7, f[1] + 1.5 - 1.2 * k, f[2] + 0.75], add(f, 0.3, 0.7, 1.05), 54, -4); } },
  { name: '1-04 她肩后', from: b(1, 3.25), cam: (t) => { const her = followed(herAt, t, 0.12), f = foxAt(t), [d, r] = axes(her, f), k = progress(t, b(1, 3.25), b(2, 0.45)); return cam([her[0] - d[0] * (2.9 - 0.4 * k) - r[0] * 1.25, her[1] - d[1] * (2.9 - 0.4 * k) - r[1] * 1.25, her[2] + 1.75], add(mix(her, f, 0.35), 0, 0, 1.2), 52, 3); } },
  { name: '1-05 贴地滑铲', from: b(2, 0.45), cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, b(2, 0.45), b(2, 1.75)); return cam([f[0] - 1.7, f[1] + lerp(4.4, 2.5, k), g + 0.36], add(f, 0.1, -0.2, 0.75), 58, 6); } },
  { name: '1-06 居合对横杖', from: b(2, 1.75), cam: (t) => { const c = mix(followed(foxAt, t, 0.16), followed(herAt, t, 0.16), 0.5), k = progress(t, b(2, 1.75), b(2, 3.7)); return cam([c[0] - 3.5 + 0.4 * k, c[1] - 0.9 + 1.1 * k, g + 0.62], add(c, 0, 0, 1.12), 52, -5 + 3 * k); } },
  { name: '1-07 蛛腿连刺', from: b(2, 3.7), cam: (t) => { const f = followed(foxAt, t, 0.14), her = followed(herAt, t, 0.14), [d, r] = axes(f, her), k = progress(t, b(2, 3.7), b(3, 1.2)); return cam([f[0] - d[0] * (1.9 - 0.3 * k) - r[0] * 1.35, f[1] - d[1] * (1.9 - 0.3 * k) - r[1] * 1.35, f[2] + 1.45 - 0.5 * k], add(mix(f, her, 0.55), 0, 0, 1.25), 56, 5 - 9 * k); } },
  { name: '1-08 翻过头顶', from: b(3, 1.2), cam: (t) => { const f = followed(foxAt, t, 0.1), k = smoothstep01(progress(t, b(3, 1.2), cue.backCut)), c = mix(f, herAt(t), 0.5); return cam([lerp(42.6, 44.4, k), -116.6 + 0.5 * k, g + lerp(0.7, 0.95, k)], [c[0], c[1], lerp(g + 1.7, g + 1.15, k) + Math.max(0, f[2] - g) * 0.12], 50, lerp(-3, 4, k)); } },
  { name: '1-09 背后那一刀', from: cue.backCut - 0.035, cam: (t) => { const k = progress(t, cue.backCut, cue.blast), c = mix(followed(foxAt, t, 0.1, -Infinity, cue.blast - 0.05), followed(herAt, t, 0.1), 0.5); return cam([c[0] - 2.7 + 1.7 * smoothstep01(k), c[1] - 2.5 - 0.9 * smoothstep01(k), g + 1.0], add(c, 0, 0, 1.15), 50, 5 - 4 * k); } },
  { name: '1-10 冲着镜头飞、柱子顶起来', from: cue.blast + 0.05, cam: (t) => {
    const f = followed(foxAt, t, 0.05), up = Math.max(0, f[2] - g - 1.2), k = progress(t, cue.blast, cue.launch), x = Math.max(f[0] + 1.9, pillarSpots.c[0] + 3.6);
    return cam([lerp(x, pillarSpots.c[0] + 3.7, easeOutCubic(k)), -114.3, g + 0.62], [f[0] - 1.6, lerp(f[1], -112.5, 0.5), g + 1.25 + up * 0.92], 54, -4);
  } },
  { name: '1-11 当的一声', from: b(4, 2.35), cam: (t) => { const k = progress(t, b(4, 2.35), cue.realize), c = mix(followed(foxAt, t, 0.05), herAt(t), 0.62); return cam([43.7 + 0.5 * k, -116 + 0.5 * k, g + 1.0], [c[0], c[1], Math.min(c[2], g + 1.3) + 1.05], 48, 3); } },
  { name: '1-12 看懂了', from: cue.realize, cam: (t) => {
    const f = foxAt(cue.realize), k = easeInOutCubic(progress(t, cue.realize + 0.13, cue.realize + 0.29)), face = add(f, 0, 0, 1.42), post = add(pillarSpots.a, 0, 0, g + 1.7);
    return cam([f[0] + 0.95, f[1] - 1.5 - 0.2 * k, f[2] + 1.36], [lerp(face[0] - 0.15, post[0], k), lerp(face[1], post[1], k), lerp(face[2], post[2], k)], lerp(44, 40, k), -3 + 3 * k);
  } },
  { name: '1-13 一闪断柱', from: cue.pillarA - 0.13, cam: (t) => { const k = progress(t, cue.pillarA, cue.pillarA + 0.3); return cam([49.1 + 0.3 * k, -124.7 - 0.3 * k, g + 0.55], [46.5, lerp(-118.6, -120.6, smoothstep01(k)), g + 1.35], 52, 4); } },
  { name: '1-14 蹬柱突刺', from: cue.pillarA + 0.235, cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, cue.pillarA + 0.23, b(5, 1.4)); return cam([lerp(43.8, 35.2, smoothstep01(k)), -121.5 + 0.7 * k, g + 1.25], [lerp(f[0], 35.2, 0.25), lerp(f[1], -114.6, 0.35), g + 1.5], 54, lerp(-6, 3, k)); } },
  { name: '1-15 骑着刀气', from: b(5, 1.32), cam: (t) => { const f = foxAt(t), k = progress(t, b(5, 1.62), cue.pillarC + 0.02), go = k * k * (3 - 2 * k); return cam([lerp(f[0] - 2.5, pillarSpots.c[0] - 5.2, go), lerp(f[1] - 1.7, -114.6, go), lerp(g + 1.5, g + 0.95, go)], [lerp(f[0] + 6, pillarSpots.c[0], go), lerp(-113.2, -112.8, go), lerp(g + 1.05, g + 1.6, go)], lerp(54, 50, go), 4 - 8 * go); } },
  { name: '1-16 雨', from: b(5, 2.42), cam: (t) => { const f = followed(foxAt, t, 0.2), her = followed(herAt, t, 0.2), k = progress(t, b(5, 2.42), cue.leap); return cam([f[0] - 3.1 + 0.6 * k, f[1] - 2.4 - 0.3 * k, g + 0.42], [lerp(f[0], her[0], 0.38), lerp(f[1], her[1], 0.38), lerp(g + 1.6, her[2], 0.3)], 66, -6); } },
  { name: '1-17 踩着流星', from: cue.leap + 0.02, cam: (t) => { const f = followed(foxAt, t, 0.12), k = progress(t, cue.leap, b(6, 1.35)); return cam([f[0] - 3.4 + 2.2 * k, f[1] - 2.9 - 0.7 * k, f[2] + 1.9 + 0.8 * k], add(f, 0.2, 0.6, 0.85), 62, 9 - 14 * k); } },
  { name: '1-18 从她头上往下看', from: b(6, 1.35), cam: (t) => { const her = followed(herAt, t, 0.2), f = followed(foxAt, t, 0.14), [d, r] = axes(her, f), k = progress(t, b(6, 1.35), b(6, 2.5)); return cam([her[0] - d[0] * 1.9 - r[0] * 1.1, her[1] - d[1] * 1.9 - r[1] * 1.1, her[2] + 3.1], [lerp(her[0], f[0], 0.62), lerp(her[1], f[1], 0.62), lerp(her[2], f[2], 0.6) + 0.9], 62, -8 + 6 * k); } },
  { name: '1-19 举刀', from: b(6, 2.5), cam: (t) => { const f = followed(foxAt, t, 0.1), k = progress(t, b(6, 2.5), cue.skyCut); return cam([f[0] - 2.5, f[1] - 2.9, f[2] + 2.7 - 0.5 * k], [lerp(f[0], 43.5, 0.5), lerp(f[1], -112.4, 0.5), f[2] + 0.5 - 1.4 * k], 60, 6 - 10 * k); } },
  { name: '1-20 天上那一刀', from: cue.skyCut - 0.035, cam: (t) => { const f = followed(foxAt, t, 0.06), k = progress(t, cue.skyCut, cue.crash); return cam([f[0] - 3.9 + 0.5 * k, f[1] - 1.1 + 0.6 * k, f[2] + 0.35 + 0.8 * k], [f[0], f[1] + 0.35, f[2] + 0.75], 54, -10 + 18 * k); } },
  { name: '1-21 砸地', from: b(7, 1.12), cam: (t) => { const k = easeOutCubic(progress(t, cue.crash, cue.vanish)); return cam([38.7 - 0.5 * k, -117.4 - 0.5 * k, g + 0.42], [43.5, -112.9, g + 1.5 - 0.2 * k], 50, 3); } },
  { name: '1-22 砍空', from: b(7, 2.5), cam: (t) => { const k = easeOutCubic(progress(t, b(7, 2.5), b(8))); return cam([46.3 + 0.2 * k, -115.6 - 0.4 * k, g + 0.8 + 0.2 * k], [43.4, -112.7, g + 1.12], 50, -3); } },
];
