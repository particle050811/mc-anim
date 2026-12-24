// 六柱的机位（纯函数）：第一镜站在圈外南边往北看，跟着酒狐从左挪到右，亚波伦一直在画面深处；末了升高，看两根柱子同一刻断。第二镜是她的脸。
import { b, onGround } from './交接.ts';
import { cam, spline } from './小工具.ts';
import type { Shot } from './类型.ts';
import { at, cue, her } from './六柱-走位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { Cam } from '@engine/core/机位.ts';

/** 站在 pos（离地几格），朝北偏右 deg 度、看出去 far 格远、离地 up 的地方；横着看得见 wide 度 */
const looking = (pos: V3, deg: number, up: number, wide: number, far = 14, roll = 0): Cam => {
  const a = (deg * Math.PI) / 180, p = onGround(pos), fov = (2 * Math.atan(Math.tan((wide * Math.PI) / 360) * 9 / 16) * 180) / Math.PI;
  return cam(p, onGround([pos[0] + Math.sin(a) * far, pos[1] + Math.cos(a) * far, up]), fov, roll);
};
const long = spline([
  [at(0), looking([55, -150.5, 2.8], -31, 2.6, 60)],
  [at(18), looking([55.6, -150.5, 2.4], -30, 2, 51)],
  [at(36), looking([56.8, -150.4, 2.1], -28, 1.3, 42)],
  [at(50), looking([57.4, -150.4, 2], -26.5, 1.2, 40)],
  [at(74), looking([60.6, -150, 1.9], -10.5, 1.5, 37)],
  [at(86), looking([61.2, -150, 2], -12, 1.5, 39)],
  [at(106), looking([62, -150.2, 2.4], -17, 1.6, 48)],
  [at(123), looking([61.8, -149.9, 2.8], -15, 1.8, 47)],
  [at(146), looking([60.8, -148, 4.2], -9.5, 2.6, 46)],
  [at(168), looking([60, -145.8, 6], -7, 4.2, 50)],
  [at(204), looking([60, -145.4, 5.8], -7, 4, 50)],
]);
export const shots: readonly Shot[] = [
  { name: '六柱-甲', from: at(0), cam: long },
  { name: '六柱-乙', from: cue.face, cam: (t) => { const k = (t - cue.face) / (b(14) - cue.face); return cam([her[0] + 1.8 - 0.15 * k, her[1] - 0.72, her[2] + 1.62], [her[0], her[1], her[2] + 1.55], 28); } },
];
