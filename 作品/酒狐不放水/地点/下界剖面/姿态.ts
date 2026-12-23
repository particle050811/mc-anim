// 劈成两半以后，每半边世界挪到哪、转多少（纯数据、纯函数）。编排写它（戏/世界斩.ts），画面照它摆（剖面.tsx）。坐标是场景坐标（x 东、y 北、z 上）。
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';

export type Side = 'north' | 'south';
/** 绕 pivot 转、再挪 move：roll 绕东西轴、pitch 绕南北轴、yaw 绕竖直轴（度），先 roll 后 pitch 再 yaw（three 的 'ZYX'） */
export type HalfPose = { move: V3; roll: number; pitch: number; yaw: number; pivot: V3 };
export const unmoved: HalfPose = { move: [0, 0, 0], roll: 0, pitch: 0, yaw: 0, pivot: [0, 0, 0] };
/** 半边世界里的一点挪到哪了 */
export const carried = (p: V3, { move, pivot, roll, pitch, yaw }: HalfPose): V3 => {
  const [a, b, c] = [rad(roll), rad(pitch), rad(yaw)], x0 = p[0] - pivot[0], y0 = p[1] - pivot[1], z0 = p[2] - pivot[2];
  const y1 = y0 * Math.cos(a) - z0 * Math.sin(a), z1 = y0 * Math.sin(a) + z0 * Math.cos(a);
  const x2 = x0 * Math.cos(b) + z1 * Math.sin(b), z2 = -x0 * Math.sin(b) + z1 * Math.cos(b);
  return [x2 * Math.cos(c) - y1 * Math.sin(c) + pivot[0] + move[0], x2 * Math.sin(c) + y1 * Math.cos(c) + pivot[1] + move[1], z2 + pivot[2] + move[2]];
};
