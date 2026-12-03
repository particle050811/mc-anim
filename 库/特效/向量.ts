// 特效模块用的三维向量小工具（纯函数，场景坐标 V3）：打中、火星、受击位移、交锋、护盾裂纹都要加减点乘、绕轴转、取垂直方向，各写一份容易对不上，放这一份。
import type { V3 } from '../../engine/core/坐标.ts';

export const vAdd = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
export const vSub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const vScale = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
/** a + b·k */
export const vMad = (a: readonly number[], b: readonly number[], k: number): V3 => [a[0]! + b[0]! * k, a[1]! + b[1]! * k, a[2]! + b[2]! * k];
export const vDot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const vCross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const vLen = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
/** 归一；长度近 0 时给 fallback */
export const vNorm = (a: readonly number[], fallback: V3 = [0, 0, 1]): V3 => {
  const n = vLen(a);
  return n > 1e-9 ? [a[0]! / n, a[1]! / n, a[2]! / n] : [...fallback];
};
/** 绕单位轴 axis 转 angle 弧度（右手定则） */
export const vRotate = (v: readonly number[], axis: readonly number[], angle: number): V3 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = vDot(axis, v) * (1 - c);
  const x = vCross(axis, v);
  return [v[0]! * c + x[0] * s + axis[0]! * k, v[1]! * c + x[1] * s + axis[1]! * k, v[2]! * c + x[2] * s + axis[2]! * k];
};
/** 和单位向量 n 垂直的两条单位向量（e1 尽量水平：n 不竖直时 e1 = n × 上 的方向） */
export const vBasis = (n: readonly number[]): [V3, V3] => {
  const up: V3 = Math.abs(n[2]!) > 0.95 ? [1, 0, 0] : [0, 0, 1];
  const e1 = vNorm(vCross(n, up));
  return [e1, vCross(n, e1)];
};
