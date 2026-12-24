// 六柱的机位（纯函数）：第一镜站在圈外南边往北看，跟着酒狐从左挪到右，亚波伦一直在画面深处；末了升高，看两根柱子同一刻断。第二镜是她的脸。
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { smoothstep01 } from '@engine/core/数学.ts';
import { b, onGround } from './交接.ts';
import { cam, progress, spline } from './小工具.ts';
import type { Shot } from './类型.ts';
import { at, cue, her } from './六柱-走位.ts';

/** 站在 pos（离地几格），朝北偏右 deg 度、看出去 far 格远、离地 up 的地方；横着看得见 wide 度 */
const looking = (pos: V3, deg: number, up: number, wide: number, far = 14, roll = 0): Cam => {
  const a = (deg * Math.PI) / 180, p = onGround(pos), fov = (2 * Math.atan(Math.tan((wide * Math.PI) / 360) * 9 / 16) * 180) / Math.PI;
  return cam(p, onGround([pos[0] + Math.sin(a) * far, pos[1] + Math.cos(a) * far, up]), fov, roll);
};
export const long = spline([
  [at(0), looking([55, -150.5, 2.8], -31, 2.6, 60)],
  [at(18), looking([55.6, -150.5, 2.4], -30, 2, 51)],
  [at(34), looking([56.6, -150.4, 2.1], -28, 1.35, 43)],
  [at(46), looking([57.5, -150.4, 2], -24.8, 1.25, 41)],
  [at(56), looking([58.7, -150.3, 1.95], -18.6, 1.3, 42)],
  [at(65), looking([59.3, -150.1, 1.9], -10.2, 1.4, 41)],
  // 第三根断到她合掌这一段往左站一点：她和柱子在画面里拉开一成多，飞出去的碎块不从她身上过
  [at(76), looking([59.6, -150, 1.9], -7.6, 1.5, 40)],
  [at(90), looking([59.8, -150, 2.05], -8.4, 1.5, 44)],
  [at(106), looking([61.1, -150.2, 2.4], -15, 1.6, 51)],
  [at(123), looking([61.5, -149.9, 2.8], -13.4, 1.8, 48)],
  [at(146), looking([60.8, -148, 4.2], -8.6, 2.6, 48)],
  [at(166), looking([60.2, -146, 6], -6, 4.2, 52)],
  [at(184), looking([60.1, -145.5, 5.9], -5.8, 4.1, 51)],
  [at(204), looking([59.8, -143.6, 5], -6.6, 3.1, 50)],
]);
export const shots: readonly Shot[] = [
  { name: '六柱-甲', from: at(0), cam: long },
  // 她的脸：眼睛在画面中线偏上，跟着垂下去的下巴往下让一点，慢慢往里推
  { name: '六柱-乙', from: cue.face, cam: (t) => { const k = smoothstep01(progress(t, cue.face, b(14))), sink = 0.035 * smoothstep01(progress(t, at(211), at(220))) * (1 - smoothstep01(progress(t, at(222), at(232)))); return cam([her[0] + 1.86 - 0.1 * k, her[1] - 0.7, her[2] + 1.54], [her[0] + 0.03, her[1] + 0.02, her[2] + 1.535 - sink], 21.5 - 1.5 * k); } },
];
