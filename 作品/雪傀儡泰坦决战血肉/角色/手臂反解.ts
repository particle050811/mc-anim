// 两段手臂反解：给肩和手要到的点，算肘在哪。纯函数，坐标系随调用方（肩、手、拐向用同一套就行）。
import type { V3 } from '@engine/core/坐标.ts';
import { clamp } from '@engine/core/数学.ts';

export const addV = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
export const subV = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const scaleV = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
export const dotV = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const lengthV = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
export const unitV = (a: readonly number[], fallback: V3 = [0, 0, 1]): V3 => {
  const l = lengthV(a);
  return l < 1e-6 ? fallback : scaleV(a, 1 / l);
};
/** v 里去掉沿 axis（单位向量）的那份 */
export const across = (v: readonly number[], axis: readonly number[]): V3 => subV(v, scaleV(axis, dotV(v, axis)));

export type ArmSolution = { elbow: V3; wrist: V3; /** 够不着时差多少 */ short: number };

/**
 * upper、lower 是两段的长；pole 是肘往哪边拐。
 * 够不着就朝目标伸直；太近时夹在两段长度差以外。手臂不会完全绷直，留一点弯，免得到位那一下弹成一根棍。
 */
export const solveArm = (shoulder: V3, target: V3, upper: number, lower: number, pole: V3): ArmSolution => {
  const reach = subV(target, shoulder);
  const want = lengthV(reach);
  const dir = unitV(reach, [0, -1, 0]);
  const d = clamp(want, Math.abs(upper - lower) + 0.5, (upper + lower) * 0.995);
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(upper * upper - along * along, 0));
  const side = unitV(across(pole, dir), unitV(across([0, 0, -1], dir), [1, 0, 0]));
  const elbow = addV(shoulder, addV(scaleV(dir, along), scaleV(side, off)));
  return { elbow, wrist: addV(shoulder, scaleV(dir, d)), short: Math.max(0, want - d) };
};
