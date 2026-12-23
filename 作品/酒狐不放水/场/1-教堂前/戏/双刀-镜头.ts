// 双刀这一段的机位（纯函数）。粉教堂在北边、亮着，往南、东、西看才是暗的，所以镜头都站在她的北、西、东三面，刀光才压得住背景。
// 跟人的镜头一律跟动作的钟（foxSeen）：砍中那几帧人定住，镜头还往前冲一点，就是那一顿一推。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { easeInCubic, easeOutCubic, lerp, smoothstep01 } from '@engine/core/数学.ts';
import { b } from './交接.ts';
import { foxSeen, herAt, near, ring } from './双刀-走位.ts';
import { add, around, cam, followed, mix, progress, spline } from './小工具.ts';
import type { Shot } from './类型.ts';

/** 以她为圆心：方位、半径、离她脚底多高，看她多高的地方 */
const onHer = (t: number, deg: number, r: number, up: number, look: number, fov: number, roll = 0, aside: V3 = [0, 0, 0]): Cam => {
  const h = followed(herAt, t, 0.25), o = around(deg, r);
  return cam([h[0] + o[0], h[1] + o[1], h[2] + up], [h[0] + aside[0], h[1] + aside[1], h[2] + look + aside[2]], fov, roll);
};
const awake = foxSeen(b(9, 0.85));

/** 2-01 一镜到底：贴着她等她落地；结界一炸，镜头被推着退到柱子圈外，六根柱子六条线都进来；酒狐从左边冲过去，镜头跟着她一头扎回来看这两刀 */
const arrive = spline([
  [b(8), cam(ring(129, 3.2, 1.5), ring(0, 0, 3.55), 46)],
  [b(8, 0.5), cam(ring(128, 3.1, 1.35), ring(0, 0, 3.2), 46)],
  [b(8, 1), cam(ring(127, 3.3, 1.15), ring(0, 0, 1.45), 46)],
  [b(8, 1.2), cam(ring(125, 6, 2.4), ring(0, 0, 1.4), 52)],
  [b(8, 1.5), cam(ring(122, 12.4, 5.4), ring(0, 0, 1), 58)],
  [b(8, 1.92), cam(ring(119, 13.8, 5.9), ring(0, 0, 0.7), 58)],
  [b(8, 2.2), cam(ring(108, 9.4, 3.4), near(-0.3, 0, 1.1), 55)],
  [b(8, 2.48), cam(ring(98, 4.6, 1.5), near(-0.6, 0, 1.35), 52)],
  [b(8, 3), cam(ring(95, 4, 1.3), near(-0.65, 0, 1.4), 50)],
  [b(8, 3.44), cam(ring(93, 3.9, 1.3), near(-0.6, 0, 1.4), 50)],
  [b(8, 3.56), cam(ring(94, 4.2, 1.35), near(-1.5, 0.2, 1.4), 52, -2)],
  [b(8, 3.74), cam(ring(95, 4.7, 1.45), near(-6.2, 1.3, 1.75), 56, -6)],
  [b(9), cam(ring(95, 4.9, 1.5), near(-11.5, 2.7, 2.2), 54, -3)],
]);
/** 拔刀那一小节：跟着她滑停的脸部特写，一拔刀就弹开，低机位绕着她转，再让她从身边飞过去 */
const awaken = (() => {
  const at = (deg: number, r: number, up: number): V3 => { const o = around(deg, r); return add(awake, o[0], o[1], up); }, look = (x: number, up: number): V3 => add(awake, x, 0, up);
  const wide = spline([
    [b(9, 0.95), cam(at(-3, 1.5, 1.14), look(0.4, 1.27), 36)],
    [b(9, 1.1), cam(at(-7, 2.7, 0.55), look(0, 1.5), 52)],
    [b(9, 1.6), cam(at(-12, 3, 0.5), look(0, 2.35), 54)],
    [b(9, 2.7), cam(at(8, 3.15, 0.62), look(0, 2.55), 54, 3)],
    [b(9, 3.25), cam(at(17, 3.3, 0.75), look(0.2, 2.3), 55, 0)],
    [b(9, 3.78), cam(at(29, 4.4, 0.9), look(1.7, 1.75), 60, -5)],
  ]);
  return (t: number): Cam => {
    if (t >= b(9, 0.95)) return wide(t);
    const f = foxSeen(t), k = progress(t, b(9), b(9, 0.95)), o = around(8 - 11 * k, lerp(1.95, 1.5, k));
    return cam(add(f, o[0], o[1], lerp(1.1, 1.14, k)), add(f, 0.4, 0, lerp(1.2, 1.27, k)), 36, 2 * (1 - k));
  };
})();
/** 追拍：先在她左边平着跟，再甩到侧后方，迎面来的都看得见 */
const chase = (t: number): Cam => {
  const f = followed(foxSeen, t, 0.07), swing = smoothstep01(progress(t, b(10, 0.7), b(10, 2.2))), sway = Math.sin((t - b(10)) * 5.2);
  const side = lerp(2.5, 1.45, swing), back = lerp(-1.1, 3, swing), up = lerp(0.7, 1.2, swing) + 0.12 * sway;
  return cam(add(f, -back, side, up), add(f, lerp(0.45, 3.2, swing), lerp(-0.6, -0.8, swing), lerp(1.2, 1.15, swing)), lerp(56, 66, progress(t, b(9, 3.78), b(11))), lerp(5, -7, swing) + 2 * sway);
};
/** 甲 大远景：近处那根柱子当前景，往后退着看她把一圈柱子折腾完，视线让流光带着偏；那根炸开时镜头被顶得往后一跳 */
const wide = (t: number): Cam => { const c = wideRail(t); return { ...c, tgt: mix(c.tgt, followed(foxSeen, t, 0.12, b(11) - 0.05, b(11, 2.29)), 0.14) }; };
const wideRail = spline([
  [b(11) - 0.05, cam(near(-3, 12.2, 1.7), near(-2.3, -0.6, 2.35), 50, 2)],
  [b(11, 0.6), cam(near(-3.3, 12.9, 1.8), near(-0.9, -0.6, 2.7), 50, 0)],
  [b(11, 1.2), cam(near(-3.4, 13.8, 1.9), near(0.9, -0.6, 2.1), 50, -2)],
  [b(11, 1.95), cam(near(-2.6, 14.4, 1.9), near(0.4, 0, 2.1), 50, -1)],
  [b(11, 2.12), cam(near(-2.8, 16.4, 2.2), near(0.1, 0, 2.1), 55, 3)],
  [b(11, 2.35), cam(near(-3, 17.2, 2.3), near(-0.5, 0, 2.1), 55, 5)],
]);
/** 乙 贴在流光后面跑：晚她零点零九秒，高一点，拐弯跟着侧过去 */
const ride = (t: number): Cam => {
  const start = b(11, 2.3) + 0.001, f = foxSeen(t), p = followed(foxSeen, t - 0.095, 0.04, start), q = followed(foxSeen, t + 0.03, 0.04, start), before = foxSeen(Math.max(start, t - 0.12));
  const [ax, ay] = [f[0] - before[0], f[1] - before[1]], [bx, by] = [q[0] - f[0], q[1] - f[1]], bend = (ax * by - ay * bx) / ((Math.hypot(ax, ay) || 1) * (Math.hypot(bx, by) || 1));
  const d: V3 = [f[0] - p[0], f[1] - p[1], 0], n = Math.hypot(d[0], d[1]) || 1, back = Math.max(2.6, n);
  return cam([f[0] - (d[0] / n) * back - (d[1] / n) * 0.8, f[1] - (d[1] / n) * back + (d[0] / n) * 0.8, Math.max(7.7, p[2] + 1.2)], add(q, 0, 0, 1.2), 74, Math.max(-16, Math.min(16, bend * 40)));
};
/** 丙 贴在地上往天上看：人在天顶一顿，直直劈下来 */
const below = (t: number): Cam => { const f = followed(foxSeen, t, 0.05), k = progress(t, b(12, 0.3), b(12, 1)); return cam(near(12.6, 6.8, 0.3), mix(near(8.4, 3.9, 1.7), add(f, 0, 0, 1.2), 0.84 - 0.34 * k), 66, 5 - 7 * k); };

export const shots: readonly Shot[] = [
  { name: '2-01', from: b(8), cam: arrive },
  { name: '2-02', from: b(9), cam: awaken },
  { name: '2-03', from: b(9, 3.78), cam: chase },
  { name: '2-04甲', from: b(11) - 0.05, cam: wide },
  { name: '2-04乙', from: b(11, 2.35), cam: ride },
  { name: '2-04丙', from: b(12, 0.3), cam: below },
  { name: '2-04丁', from: b(12, 1.5), cam: (t) => { const k = progress(t, b(12, 1.5), b(13)); return onHer(t, 194 - 12 * k, 5.3 - 1.2 * k, 1.25, 1.5, 48, 2 - 4 * k); } },
  // 近身这几镜都在她正面这一边：她的脸一直看得见，酒狐在两侧和背后忙
  { name: '2-05甲', from: b(13) - 0.09, cam: (t) => { const k = progress(t, b(13) - 0.09, b(13, 1.72)); return onHer(t, 190 - 14 * k, 3.7 - 0.75 * easeOutCubic(k), 1.35, 1.55, 48, -4 + 4 * k); } },
  { name: '2-05乙', from: b(13, 1.72), cam: (t) => { const k = progress(t, b(13, 1.72), b(13, 2.92)); return onHer(t, 146 + 40 * k, 3.7, 0.4 + 0.3 * k, 1.5, 52, 6 - 10 * k); } },
  { name: '2-05丙', from: b(13, 2.92), cam: (t) => { const k = progress(t, b(13, 2.92), b(14, 0.2)); return onHer(t, 178 - 10 * k, 2.9 - 0.25 * k, 1.45, 1.62, 46, -2, [0, 0.35, 0]); } },
  { name: '2-05丁', from: b(14, 0.2), cam: (t) => { const k = progress(t, b(14, 0.2), b(14, 1.88)); return onHer(t, 172 + 12 * k, 3.3 - 0.75 * easeOutCubic(k), 1.3 + 0.2 * k, 1.75 - 0.2 * k, 48, 3 - 4 * k, [0, -0.2 * k, 0]); } },
  { name: '2-05戊', from: b(14, 1.88), cam: (t) => { const k = progress(t, b(14, 1.88), b(15)); return onHer(t, 206 - 62 * k, 3.7 + 0.5 * k, 0.8 + 1.1 * k, 1.5, 50, -6 + 11 * k); } },
  {
    name: '2-06', from: b(15) - 0.04,
    cam: (t) => {
      const wait = progress(t, b(15) - 0.04, b(15, 0.96)), pull = easeOutCubic(progress(t, b(15, 1.06), b(15, 2.7))), late = progress(t, b(15, 2.2), b(16)), f = followed(foxSeen, t, 0.05);
      return cam(mix(near(-4 + 0.6 * easeInCubic(wait), 1.35, 1.05), ring(197 + 1.2 * late, 20.4 - 0.6 * late, 1.8), pull), mix(near(0.5, -0.1, 1.62), mix(near(0, 0, 2), f, 0.34), pull), lerp(46, 50, pull), 4 * Math.sin(Math.PI * pull));
    },
  },
];
export const shotCam = (t: number): Cam => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!.cam(t); };
