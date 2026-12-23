// 终端投在半空的那块面板摆在哪：跟着酒狐左手里的终端走，立在她和镜头之间偏右，斜着一点对着镜头。给秒，返回面板上任意一点落在页面哪里，和贴上去要用的 CSS 矩阵。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import { shakeCam } from '@库/特效/震屏.ts';
import { foxBones, foxStance } from '../../../角色/酒狐.tsx';
import { foxBladeMatrix } from '../../../物品/双刀/握刀.tsx';
import { actionSec, foxStateAt, impacts, shotAt } from '../全场.ts';
import { pop } from './缓动.ts';
import { terminal } from './时刻.ts';
import { pageHeight, pageWidth } from './版式.ts';

/** 界面上一个像素合几格 */
const pixel = 0.0054;
/** 左手手心在哪（场景坐标） */
export const handAt = (t: number): V3 => {
  const s = foxStateAt(actionSec(t));
  return new THREE.Vector3().setFromMatrixPosition(foxBladeMatrix(foxStance(s.loc, s.yaw, s.pose), foxBones(s.pose), 'L', new THREE.Matrix4())).toArray();
};
const smoothHand = (t: number): V3 => {
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = -3; i <= 3; i++) { const p = handAt(Math.max(terminal.opened, t + i * 0.045)), w = 4 - Math.abs(i); x += p[0] * w; y += p[1] * w; z += p[2] * w; n += w; }
  return [x / n, y / n, z / n];
};
export type Point = readonly [number, number];
export type Board = { /** 终端本身落在页面哪里：光从这里打出来 */ hand: Point; /** 面板坐标（界面像素，左边沿中点是原点）→ 页面 */ at: (x: number, y: number) => Point };
/** t 是歌里的秒，world 是三维世界走到的秒；turn 翻页时以左边沿为轴往后折几弧度；push 被点得往后让几格 */
export const boardAt = (t: number, world: number, turn: number, push: number): Board => {
  const rig = shakeCam(shotAt(world).cam(world), world, impacts), camera = makeCamera(rig, pageWidth, pageHeight, { near: 0.05, far: 4000 });
  const hand = new THREE.Vector3(...smoothHand(world)), forward = new THREE.Vector3(rig.tgt[0] - rig.pos[0], rig.tgt[1] - rig.pos[1], rig.tgt[2] - rig.pos[2]).normalize(), side = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 0, 1)).normalize(), up = new THREE.Vector3().crossVectors(side, forward);
  // 手一晃，面板跟着摆一下
  const drift = new THREE.Vector3(...smoothHand(world + 0.05)).sub(new THREE.Vector3(...smoothHand(world - 0.05))).multiplyScalar(10), yaw = 0.3 + Math.max(-0.16, Math.min(0.16, drift.dot(side) * 0.035)), roll = Math.max(-0.07, Math.min(0.07, -drift.z * 0.02));
  const across = side.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(forward, -Math.sin(yaw)), face = new THREE.Vector3().crossVectors(across, up).negate();
  const u = across.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll)), v = up.clone().multiplyScalar(Math.cos(roll)).addScaledVector(across, -Math.sin(roll));
  const anchor = hand.clone().addScaledVector(side, 0.32).addScaledVector(up, -0.13).addScaledVector(forward, push - 0.05), flipped = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(face, Math.sin(turn));
  const open = pop(clamp01((t - terminal.opened) / 0.2), 1.4), put = (p: THREE.Vector3): Point => { const q = projectToPicture(camera, p.toArray(), pageWidth, pageHeight); return [q.x, q.y]; };
  return {
    hand: put(new THREE.Vector3(...handAt(world)).addScaledVector(up, 0.12)),
    at: (x, y) => put(hand.clone().lerp(anchor.clone().addScaledVector(flipped, x * pixel).addScaledVector(v, -y * pixel), open)),
  };
};
/** 宽 w 高 h 的一块 DOM 贴到四个角（左上、右上、右下、左下）上要用的 matrix3d */
export const pinned = (w: number, h: number, [a, b, c, d]: readonly [Point, Point, Point, Point]) => {
  const [x1, y1] = [b[0] - c[0], b[1] - c[1]], [x2, y2] = [d[0] - c[0], d[1] - c[1]], [x3, y3] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]], det = x1 * y2 - x2 * y1 || 1e-6;
  const g = (x3 * y2 - x2 * y3) / det, k = (x1 * y3 - x3 * y1) / det;
  const m = [(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + k * d[0]) / h, (d[1] - a[1] + k * d[1]) / h, 0, k / h, 0, 0, 1, 0, a[0], a[1], 0, 1];
  return `matrix3d(${m.map((n) => n.toFixed(9)).join(',')})`;
};
