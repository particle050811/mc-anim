// 酒狐左手里那台终端的屏幕落在页面哪里：照左手的骨骼、手持终端的摆法、这一刻的机位算出屏幕四个角，2D 的终端界面就贴在这四个角上，再放大到铺满。
import * as THREE from 'three';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { shakeCam } from '@库/特效/震屏.ts';
import { foxBones, foxStance } from '../../../角色/酒狐.tsx';
import { foxBladeMatrix } from '../../../物品/双刀/握刀.tsx';
import { terminalMount, terminalScreen } from '../../../物品/手持终端.tsx';
import { actionSec, foxStateAt, impacts, shotAt } from '../全场.ts';
import { pageHeight, pageWidth } from './版式.ts';

export type Point = readonly [number, number];
/** 屏幕四个角：左上、右上、右下、左下。world 是三维世界走到的秒 */
export const screenCorners = (world: number): readonly [Point, Point, Point, Point] => {
  const camera = makeCamera(shakeCam(shotAt(world).cam(world), world, impacts), pageWidth, pageHeight, { near: 0.05, far: 4000 }), s = foxStateAt(actionSec(world));
  const m = foxBladeMatrix(foxStance(s.loc, s.yaw, s.pose), foxBones(s.pose), 'L', terminalMount.clone()), half = terminalScreen.size / 2;
  const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Point => { const q = projectToPicture(camera, new THREE.Vector3(x! * half, terminalScreen.y + y! * half, 0).applyMatrix4(m).toArray(), pageWidth, pageHeight); return [q.x, q.y]; });
  // 正反两面都亮，哪一面朝着镜头不一定，照落在页面上的位置认角
  const by = (f: (p: Point) => number) => points.reduce((a, p) => (f(p) > f(a) ? p : a));
  return [by(([x, y]) => -x - y), by(([x, y]) => x - y), by(([x, y]) => x + y), by(([x, y]) => y - x)];
};
/** 页面上左上角在 (x, y)、宽 w 高 h 的那一块，挪到四个角（左上、右上、右下、左下）上要用的 CSS 矩阵，变换原点是页面左上角 */
export const pinned = (x: number, y: number, w: number, h: number, [a, b, c, d]: readonly [Point, Point, Point, Point]) => {
  const [x1, y1] = [b[0] - c[0], b[1] - c[1]], [x2, y2] = [d[0] - c[0], d[1] - c[1]], [x3, y3] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]], det = x1 * y2 - x2 * y1 || 1e-6;
  const g = (x3 * y2 - x2 * y3) / det, k = (x1 * y3 - x3 * y1) / det;
  const m = [(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + k * d[0]) / h, (d[1] - a[1] + k * d[1]) / h, 0, k / h, 0, 0, 1, 0, a[0], a[1], 0, 1];
  return `matrix3d(${m.map((n) => n.toFixed(9)).join(',')}) translate(${-x}px, ${-y}px)`;
};
