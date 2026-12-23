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

/** 甲：贴着她等她落地，结界一炸，镜头被推着往后退，六根柱子一圈都进来 */
const arrive = spline([
  [b(8), cam(ring(131, 3.1, 1.5), ring(0, 0, 3.4), 46)],
  [b(8, 0.45), cam(ring(130, 3, 1.35), ring(0, 0, 3.1), 46)],
  [b(8, 1), cam(ring(129, 3.1, 1.1), ring(0, 0, 1.25), 46)],
  [b(8, 1.2), cam(ring(126, 5.4, 2), ring(0, 0, 1.3), 52)],
  [b(8, 1.55), cam(ring(122, 11.2, 4.1), ring(0, 0, 1), 58)],
  [b(8, 2.12), cam(ring(120, 13.2, 4.9), ring(0, 0, 0.7), 60)],
]);
/** 拔刀那一小节：脸部特写，弹开，绕着她转，再让她从身边飞过去。位置以她站的地方为准 */
const reveal = (() => {
  const at = (deg: number, r: number, up: number): V3 => { const o = around(deg, r); return add(awake, o[0], o[1], up); }, look = (x: number, up: number): V3 => add(awake, x, 0, up);
  return spline([
    [b(9), cam(at(4, 1.5, 0.86), look(0.3, 1.0), 36)],
    [b(9, 0.92), cam(at(-2, 1.02, 0.92), look(0, 1.02), 34)],
    [b(9, 1.12), cam(at(-8, 2.7, 0.42), look(0, 1.25), 52)],
    [b(9, 1.6), cam(at(-13, 3.5, 0.35), look(0, 2), 56)],
    [b(9, 2.7), cam(at(9, 4.2, 0.55), look(0, 2.2), 54, 3)],
    [b(9, 3.3), cam(at(18, 4.2, 0.7), look(0.2, 1.9), 56, 0)],
    [b(9, 3.78), cam(at(27, 4.8, 0.9), look(1.6, 1.5), 60, -5)],
  ]);
})();
/** 追拍：先在她左边平着跟，再甩到侧后方，迎面来的都看得见 */
const chase = (t: number): Cam => {
  const f = followed(foxSeen, t, 0.07), k = progress(t, b(9, 3.78), b(11)), swing = smoothstep01(progress(t, b(10, 0.6), b(10, 2.2))), sway = Math.sin((t - b(10)) * 5.2);
  const side = lerp(2.9, 1.5, swing), back = lerp(-1.2, 3.7, swing), up = lerp(0.75, 1.25, swing) + 0.12 * sway;
  return cam(add(f, -back, side, up), add(f, lerp(0.4, 3.2, swing), lerp(-0.6, -0.8, swing), lerp(0.95, 0.9, swing)), lerp(58, 70, k), lerp(5, -7, swing) + 2 * sway);
};
/** 甲 大远景：近处那根柱子当前景，往后退着看她把一圈柱子折腾完 */
const wide = spline([
  [b(11) - 0.05, cam(near(-0.9, 12.4, 1.8), near(-1.2, -0.6, 2.2), 56, 2)],
  [b(11, 0.6), cam(near(-1.1, 13.4, 1.9), near(-0.2, -0.6, 2.5), 56, 0)],
  [b(11, 1.2), cam(near(-1.3, 14.4, 2), near(0.9, -0.6, 1.9), 56, -2)],
  [b(11, 1.95), cam(near(-1.4, 14.9, 2), near(0.2, 0, 1.8), 56, -1)],
  [b(11, 2.12), cam(near(-1.7, 16.8, 2.2), near(0, 0, 1.9), 60, 3)],
  [b(11, 2.35), cam(near(-1.9, 17.5, 2.3), near(-0.3, 0, 1.9), 60, 5)],
]);
/** 乙 贴在流光后面跑：晚她零点零九秒，高一点，拐弯跟着侧过去 */
const ride = (t: number): Cam => {
  const f = foxSeen(t), p = followed(foxSeen, t - 0.095, 0.04, b(11, 2.3) + 0.001), q = followed(foxSeen, t + 0.03, 0.04, b(11, 2.3) + 0.001), before = foxSeen(Math.max(b(11, 2.3) + 0.001, t - 0.12));
  const [ax, ay] = [f[0] - before[0], f[1] - before[1]], [bx, by] = [q[0] - f[0], q[1] - f[1]], bend = (ax * by - ay * bx) / ((Math.hypot(ax, ay) || 1) * (Math.hypot(bx, by) || 1));
  const d: V3 = [f[0] - p[0], f[1] - p[1], 0], n = Math.hypot(d[0], d[1]) || 1, back = Math.max(2.6, n);
  return cam([f[0] - (d[0] / n) * back - (d[1] / n) * 0.7, f[1] - (d[1] / n) * back + (d[0] / n) * 0.7, Math.max(7.7, p[2] + 1.25)], add(q, 0, 0, 0.95), 76, Math.max(-16, Math.min(16, bend * 40)));
};
/** 丙 贴在地上往天上看：人在天顶一顿，直直劈下来 */
const below = (t: number): Cam => { const f = followed(foxSeen, t, 0.05), k = progress(t, b(12, 0.3), b(12, 1)); return cam(near(12.3, 6.4, 0.3), mix(near(8.2, 3.8, 1.3), add(f, 0, 0, 0.4), 0.62 - 0.12 * k), 66, 5 - 7 * k); };

export const shots: readonly Shot[] = [
  { name: '2-01甲', from: b(8), cam: arrive },
  { name: '2-01乙', from: b(8, 2.12), cam: (t) => { const k = progress(t, b(8, 2.12), b(8, 3.45)), z = easeOutCubic(progress(t, b(8, 3.46), b(9))); return onHer(t, 118 - 5 * k, 3.9 - 0.5 * k + 0.9 * z, 1.35, 1.2, 50 + 3 * z, -3 + 2 * k, [-0.65 - 0.9 * z, 0, 0]); } },
  { name: '2-02', from: b(9), cam: reveal },
  { name: '2-03', from: b(9, 3.78), cam: chase },
  { name: '2-04甲', from: b(11) - 0.05, cam: wide },
  { name: '2-04乙', from: b(11, 2.35), cam: ride },
  { name: '2-04丙', from: b(12, 0.3), cam: below },
  { name: '2-04丁', from: b(12, 1.5), cam: (t) => { const k = progress(t, b(12, 1.5), b(13)); return onHer(t, 196 - 10 * k, 5.4 - 1.1 * k, 1.3, 1.25, 50, 2 - 4 * k); } },
  { name: '2-05甲', from: b(13) - 0.09, cam: (t) => { const k = progress(t, b(13) - 0.09, b(13, 1.75)); return onHer(t, 92 + 12 * k, 3.6 - 0.35 * k, 1.35, 1.2, 50, -4 + 3 * k, [-0.65, 0, 0]); } },
  { name: '2-05乙', from: b(13, 1.75), cam: (t) => { const k = progress(t, b(13, 1.75), b(13, 2.95)); return onHer(t, 128 - 16 * k, 3.4, 0.42 + 0.5 * k, 1.2, 54, 5 - 8 * k, [-0.5, -0.3, 0]); } },
  { name: '2-05丙', from: b(13, 2.95), cam: (t) => { const k = progress(t, b(13, 2.95), b(14, 0.3)); return onHer(t, 184 - 6 * k, 3.5 - 0.3 * k, 1.72, 1.35, 46, -3, [-0.1, 0.35, 0]); } },
  { name: '2-05丁', from: b(14, 0.3), cam: (t) => { const k = progress(t, b(14, 0.3), b(14, 1.9)); return onHer(t, 176 + 10 * k, 3.2 - 0.45 * easeOutCubic(k), 1.35 + 0.35 * k, 1.5 - 0.15 * k, 50, 3 - 4 * k); } },
  { name: '2-05戊', from: b(14, 1.9), cam: (t) => { const k = progress(t, b(14, 1.9), b(15)); return onHer(t, 160 - 92 * k, 3.7 + 0.8 * k, 1 + 0.9 * k, 1.2, 54, -6 + 11 * k); } },
  {
    name: '2-06', from: b(15) - 0.04,
    cam: (t) => {
      const wait = progress(t, b(15) - 0.04, b(15, 1)), pull = easeOutCubic(progress(t, b(15, 1.02), b(15, 2.6))), late = progress(t, b(15, 2.2), b(16)), f = followed(foxSeen, t, 0.05);
      return cam(mix(near(-4.3 + 0.7 * easeInCubic(wait), -0.75, 1.05), ring(196.5 + 1.2 * late, 20.2 - 0.6 * late, 1.75), pull), mix(near(0.4, 0.15, 1.42), mix(near(0, 0, 1.7), f, 0.36), pull), lerp(46, 50, pull), 4 * Math.sin(Math.PI * pull));
    },
  },
];
export const shotCam = (t: number): Cam => { let i = 0; while (i + 1 < shots.length && shots[i + 1]!.from <= t + 1e-6) i++; return shots[i]!.cam(t); };
