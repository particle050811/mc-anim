// 2D 那一镜的镜头（纯函数）：从刀走到锭、走到催化剂，慢慢退着看树长开，顺着正下那道枝扎到地里，沿着田走一段，再跟着料冲回正中。一条线走到底，中间不切。
import { clamp01, lerp } from '@engine/core/数学.ts';
import { block, ground } from './版式.ts';

/** 一个数随拍子走：关键点之间接成滑的曲线，不冲过头；第三项给了就照这个速度（每拍）过去，0 是停住 */
type Key = readonly [u: number, value: number, speed?: number];
export const track = (keys: readonly Key[]) => {
  const slopes = keys.map((k, i) => {
    if (k[2] !== undefined) return k[2];
    const a = keys[i - 1], c = keys[i + 1];
    if (!a || !c) return 0;
    const before = (k[1] - a[1]) / (k[0] - a[0]), after = (c[1] - k[1]) / (c[0] - k[0]);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (u: number) => {
    const last = keys.length - 1;
    if (u <= keys[0]![0]) return keys[0]![1];
    if (u >= keys[last]![0]) return keys[last]![1];
    let i = 0;
    while (u >= keys[i + 1]![0]) i++;
    const [u0, a] = keys[i]!, [u1, b] = keys[i + 1]!, h = u1 - u0, t = (u - u0) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * slopes[i]! + (3 * t2 - 2 * t3) * b + (t3 - t2) * h * slopes[i + 1]!;
  };
};

/** 停在田里时：眼睛离地几格、地平线在页面哪一行、放大几倍 */
export const eyeHeight = 2.53, horizon = 330, fieldZoom = 8 / 9;
const landed = ground - eyeHeight * block + (360 - horizon) / fieldZoom;
const x = track([[8.35, 0, 0], [9.6, -200, 0], [11.4, 200, 0], [12.1, 0, 0]]);
const y = track([[2, -352, 60], [3, -210], [3.35, -188], [4, 24, 0], [4.35, 24, 0], [7.7, 124, 0], [8.03, 124, 0], [8.5, 452], [9.68, landed, 0], [11.3, landed, 0], [12.08, 466, 0], [13.2, 452], [13.5, 420], [14, 0, 0]]);
const zoom = track([[2, Math.log(0.98), -0.05], [3, Math.log(8 / 9)], [3.35, Math.log(8 / 9)], [4, Math.log(10 / 9), 0], [4.35, Math.log(10 / 9), 0], [7.7, Math.log(5 / 9), 0], [8.03, Math.log(5 / 9), 0], [8.5, Math.log(1.3)], [9.68, Math.log(fieldZoom), 0], [11.3, Math.log(fieldZoom), 0], [12.08, Math.log(5 / 3), 0], [13.2, Math.log(1.72)], [14, Math.log(35 / 27), 0]]);
/** 这一刻镜头正中对着树上哪一点、放大几倍 */
export type View = readonly [x: number, y: number, zoom: number];
export const viewAt = (u: number): View => [x(u), y(u), Math.exp(zoom(u))];
/** 树上一点落在页面哪里 */
export const toPage = ([cx, cy, k]: View, px: number, py: number) => [640 + (px - cx) * k, 360 + (py - cy) * k] as const;

/** 田是真的透视：第 depth 格远的那一排在页面哪一行、一格方块多宽；树立在第 near 格远 */
export const near = 4;
export const rowAt = ([cx, cy, k]: View, depth: number) => {
  const size = (block * k * near) / depth, high = (ground - cy + (360 - horizon) / k) / block;
  return { y: horizon + high * size, size, x: (column: number) => 640 + (column - cx / block) * size };
};
/** 从 a 到 b 走到几成，夹住 */
export const span = (u: number, a: number, b: number) => clamp01((u - a) / (b - a));
export const mixView = (a: View, b: View, t: number): View => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
