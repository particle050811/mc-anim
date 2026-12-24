// 聚合那一段谁在哪：合成表上的部件留在原位换成三维的，整把刀从四十五度立到成刀的倾角；刀身八段从柄头往刀尖一段段扣成真刀；
// 鞘的两排先让到两边，等光着的刀亮完相，熔成两片真鞘合上来；鞘尾和下绪变成绑在鞘外边的那把短刀，从背后扣上。镜头怎么走、成刀怎么摆也在这里。
// 时间进、位置出，画的人在 聚合.tsx，光在 聚合光.ts。单位是这台舞台自己的，Y 朝上；第一帧的相机和部件跟二维界面对得上：同一个屏幕位置、同样大。
import * as THREE from 'three';
import { clamp01, easeInOutCubic, easeOutCubic, hermite, lerp, lerpV, rad, smootherstep, smoothstep } from '@engine/core/数学.ts';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { bladeLatch, detachAt, flashAt, sheathFrom, sheathShut, twinFrom, twinLatch } from './时刻.ts';
import { alongOf, pairOf, parts, partTurn, type Part } from './部件表.ts';
import { partSize, partSpot } from './版面.ts';

export type V3 = [number, number, number];
export const tau = Math.PI * 2;
/** 开头那台相机离多远、多大视角。一个画面像素（1280×720）在部件那个平面上是 grid */
export const startDistance = 10, startFov = 36;
const grid = (2 * startDistance * Math.tan(rad(startFov / 2))) / 720;

// ── 刀摆在哪 ──
/** 刀轴从竖直倒多少：柄头在右上、刀尖在左下，和合成表、成品图标一个摆法。星河的盘面垂直于刀轴 */
export const lean = rad(32);
/** 从柄头指向刀尖 */
export const axis = new THREE.Vector3(-Math.sin(lean), -Math.cos(lean), 0);
/** 模型像素 → 舞台单位；从柄头到刀尖二十六像素半，正中在握点往刀尖 10.8 像素 */
export const bladeScale = 4.55 / 26.45, middlePx = 10.8;
/** 刀的坐标 → 舞台：沿刀轴第几像素、往刀背那边（右下）多远、往镜头多近（后两个是舞台单位） */
export const onBlade = (px: number, aside = 0, near = 0): V3 => { const r = (px - middlePx) * bladeScale; return [axis.x * r - axis.y * aside, axis.y * r + axis.x * aside, near]; };
/** 刀面朝镜头，刃口朝左上 */
const facing = (() => { const x = new THREE.Vector3(0, 0, -1), y = new THREE.Vector3().crossVectors(axis, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, axis)); })();
const size = new THREE.Vector3(bladeScale, bladeScale, bladeScale);
/** 模型 → 舞台。离正位偏多少（往刀背、往镜头），splay = 绕鞘口在画面里张开几弧度（往刀背那边为正） */
const seat = (aside: number, near: number, splay = 0, mouth = 5.2) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...onBlade(0, aside, near)), facing, size).multiply(new THREE.Matrix4().makeTranslation(0, 0, mouth)).multiply(new THREE.Matrix4().makeRotationX(-splay)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -mouth));
export const bladeSeat = seat(0, 0);

// ── 刀身 ──
/** 八段各占刀轴上哪一截（像素）：柄头、两节柄、镡、四节刀条 */
export const segments = [[-2.4, -0.4], [-0.4, 1.3], [1.3, 3], [3, 5.1], [5.1, 9.8], [9.8, 14.6], [14.6, 19.4], [19.4, 24.1]] as const;
/** 这一件扣在第几段：合成表上沿着刀数 */
export const segmentOf = (p: Part) => alongOf(p) / 2;
/** 扣上一段，那一截真刀跟着长出来要多久 */
const grow = 0.07;
/** 真刀从柄头长到第几像素 */
export const bladeGrown = (t: number) => {
  let px = -3;
  segments.forEach(([from, to], k) => { if (t >= bladeLatch[k]!) px = lerp(from, to, easeOutCubic((t - bladeLatch[k]!) / grow)); });
  return px;
};

// ── 鞘 ──
/** 五对鞘一对对熔成真鞘的时刻：从鞘口往鞘尾 */
export const fuseAt = [0, 1, 2, 3, 4].map((n) => lerp(sheathFrom, sheathShut, 0.12 + 0.11 * n));
/** 鞘从第几像素到第几像素，分五截 */
const mouth = 5.2, sheathStep = 2.72;
export const sheathGrown = (t: number) => {
  let px = mouth - 1;
  fuseAt.forEach((at, n) => { if (t >= at) px = lerp(mouth + n * sheathStep, mouth + (n + 1) * sheathStep, easeOutCubic((t - at) / 0.05)); });
  return px;
};
/** 先往外让一让再合：f 从 0 到 1，一开头略小于 0，到头最快 */
const slam = (k: number, back = 1.1) => { const x = clamp01(k); return x * x * ((back + 1) * x - back); };
/** 两片鞘离刀多远：在合成表上贴着，进来以后让开，亮完相合上 */
export const gapAt = (t: number) => {
  const wide = lerp(0.14, 1.3, easeInOutCubic((t - detachAt) / (b(28, 2.7) - detachAt))) + 0.62 * smootherstep(b(28, 2.7), b(29, 0.75), t);
  return wide * (1 - slam((t - sheathFrom) / (sheathShut - sheathFrom)));
};
/** 靠刀背的半片 side = 1，靠刃口的 −1 */
export const halfSeat = (side: 1 | -1, t: number) => { const gap = gapAt(t); return seat(side * gap, -0.3 * smoothstep(0, 1, gap), side * rad(7) * clamp01(gap / 1.9)); };
/** 绑在鞘外边的那把短刀：在背后右下现形，再贴上来 */
export const twinSeat = (t: number) => { const off = 1 - slam((t - twinFrom) / (twinLatch - twinFrom), 1.6); return seat(1.15 * off, -1.1 * off, rad(16) * off); };
export const twinGrown = (t: number) => lerp(-1.6, 23.5, easeOutCubic((t - twinFrom) / 0.16));

// ── 部件 ──
const inGui = (p: Part, i: number): V3 => { const q = partSpot(p); return [(q.x - 640) * grid, (360 - q.y) * grid, i * 0.002]; };
/** 从停着到扣上要多久 */
export const dive = 0.24;
const z = new THREE.Vector3(0, 0, 1);
/** 停在合成表上时贴图转了半圈 */
const flat = new THREE.Quaternion().setFromAxisAngle(z, partTurn);
/** 贴图里那条斜线顺着刀轴；横过来的那件差九十度，贴图翻过一回，转法一样 */
const alongAxis = (extra = 0) => new THREE.Quaternion().setFromAxisAngle(z, partTurn + Math.PI / 4 - lean + extra);
export type Pose = { at: V3; size: number; turn: THREE.Quaternion; /** 离开合成表几成 */ loose: number; /** 往位子上扣到几成 */ dive: number };
/** 这一件几时扣上（扣上以后由真刀、真鞘接着画） */
export const latchOf = (p: Part) => (p.of === 'blade' ? bladeLatch[segmentOf(p)]! : p.of === 'twin' ? twinFrom + 0.05 : fuseAt[pairOf(p)]!);
export const partAt = (i: number, t: number): Pose => {
  const p = parts[i]!, age = Math.max(0, t - detachAt), from = inGui(p, i), start = partSize(p) * grid, latch = latchOf(p), k = clamp01((t - latch + dive) / dive), bob = 0.035 * Math.sin(3.1 * t + i * 1.9);
  if (p.of === 'blade') {
    const n = segmentOf(p), [a, c] = segments[n]!, px = (a + c) / 2, cross = n === 3, side = cross ? Math.sign(p.x + p.y - 8) : 0, loose = smootherstep(0.012 * n, 0.4 + 0.012 * n, age), f = slam(k, 1.5);
    // 停着的时候沿刀轴拉开一点、一左一右错开；镡那三件排成一横
    const wait = onBlade(lerp(middlePx, px, 1.06) + 0.9, cross ? 0.42 * side : (n % 2 ? 0.2 : -0.2) + bob, 0.55 + 0.1 * Math.sin(n * 2.3)), dock = onBlade(px, cross ? 0.15 * side : 0, 0.05);
    const waitSize = cross ? start * 0.72 : n < 3 ? start * 0.86 : start * 1.24, dockSize = cross ? start * 0.42 : n < 3 ? start * 0.6 : start * 1.42;
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4 * Math.sin(2.1 * age + n), 0.5 * Math.sin(1.7 * age + n * 1.3), 0)).premultiply(alongAxis(0.16 * Math.sin(n * 2.7 + age)));
    return { at: lerpV(lerpV(from, wait, loose), dock, f), size: lerp(lerp(start, waitSize, loose), dockSize, clamp01(f)), turn: flat.clone().slerp(tilt, loose).slerp(alongAxis(), smoothstep(0.1, 0.9, k)), loose, dive: k };
  }
  if (p.of === 'twin') {
    // 鞘尾和下绪绕到靠刀背那半片鞘的外侧等着，鞘合上去不从它们前面过；最后凑到一起，变成那把短刀
    const cap = p.flip === true, loose = smootherstep(0.02, 0.5, age), wait = onBlade(cap ? 11 : 4, (cap ? 3.4 : 3.15) + bob, -1.1), dock = new THREE.Vector3(1, 2.2, cap ? 13 : 7).applyMatrix4(twinSeat(t)).toArray() as V3;
    const swing: V3 = [0, 0, -0.9 * Math.sin(Math.PI * loose)], put = lerpV(from, wait, loose);
    return { at: lerpV([put[0] + swing[0], put[1] + swing[1], put[2] + swing[2]], dock, k * k), size: lerp(lerp(start, start * 1.15, loose), start * 0.9, k), turn: flat.clone().slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * Math.sin(2 * age), 0.8 * Math.sin(1.4 * age + i), partTurn + Math.PI / 4 - lean + 0.5 * age)), loose), loose, dive: k };
  }
  const side = p.of === 'back' ? 1 : -1, n = pairOf(p), loose = smootherstep(0.01 * n, 0.4 + 0.01 * n, age), own = halfSeat(side, t), px = mouth + (n + 0.5) * sheathStep;
  const rail = new THREE.Vector3(-0.4, side * 0.55 + (bob * loose) / bladeScale, px).applyMatrix4(own).toArray() as V3, splay = side * rad(7) * clamp01(gapAt(t) / 1.9);
  return { at: lerpV(from, rail, loose), size: lerp(start, start * 0.82, loose), turn: flat.clone().slerp(alongAxis(splay), loose), loose, dive: k };
};

// ── 镜头 ──
type Key = readonly [t: number, around: number, up: number, distance: number, fov: number];
/** 绕刀轴转多少度、往刀尖那边离盘面多高（度）、多远、多大视角。扣刀身时从左边绕到右边，亮相时贴得最近，合鞘前回到正面 */
const path: readonly Key[] = [
  [detachAt, 0, 0, startDistance, startFov],
  [b(28, 2.35), -9, 9, 8.9, 38],
  [b(28, 3.3), -17, 17, 7.7, 39],
  [b(29, 0.25), -6, 17, 7.1, 39],
  [b(29, 1.4), 13, 11, 6.7, 39],
  [b(29, 2.25), 11, 5, 7, 38],
  [sheathShut, 3, 1, 7.4, 37],
  [twinLatch, 0, 0, 7.45, 36],
  [flashAt, 0, 0, 7.15, 36],
  [b(30, 2.5), 0, 0, 6.9, 36],
];
/** 成刀以后那台相机的视角，回教堂前头一镜照它 */
export const heroFov = 36;
/** 每一下撞上去，镜头跟着抖：几时、多重 */
const knocks: readonly (readonly [at: number, power: number])[] = [...bladeLatch.map((at, k) => [at, k === 3 || k === 7 ? 0.05 : 0.028] as const), [sheathShut, 0.1], [twinLatch, 0.05]];
/** 盘面坐标（离轴多远、转到哪、离盘面多高）→ 舞台坐标 */
const onDisc = (r: number, a: number, h: number): V3 => { const x = r * Math.cos(a), y = r * Math.sin(a), c = Math.cos(lean), s = Math.sin(lean); return [x * c + h * s, -x * s + h * c, y]; };
export const viewAt = (t: number) => {
  let i = 0;
  while (i + 2 < path.length && path[i + 1]![0] <= t) i++;
  const p = path[i]!, q = path[i + 1]!, before = path[Math.max(0, i - 1)]!, next = path[Math.min(path.length - 1, i + 2)]!, h = q[0] - p[0], k = clamp01((t - p[0]) / h);
  const slope = (l: Key, r: Key, j: 1 | 2 | 3 | 4) => (r[0] > l[0] ? (r[j] - l[j]) / (r[0] - l[0]) : 0);
  const value = (j: 1 | 2 | 3 | 4) => hermite(p[j], (i === 0 || p[0] === flashAt ? 0 : slope(before, q, j)) * h, q[j], (i + 2 >= path.length || q[0] === flashAt ? 0 : slope(p, next, j)) * h, k);
  let shake = t >= flashAt ? 0.12 * Math.exp(-(t - flashAt) * 11) : 0;
  for (const [at, power] of knocks) if (t >= at && t < flashAt) shake += Math.exp(-(t - at) * 18) * power;
  const around = rad(value(1)), up = rad(value(2)), d = value(3), e = onDisc(Math.cos(up) * d, Math.PI / 2 + around, -Math.sin(up) * d);
  return { eye: [e[0] + shake * Math.sin(t * 97), e[1] + shake * Math.sin(t * 113 + 1), e[2]] as V3, fov: value(4) };
};

// ── 成刀 ──
/** 带鞘的整把刀摆在哪（模型 → 舞台）：亮开以后绕自己的轴转过来一点，光从鞘口滑到鞘尾。回教堂前那一下也从这里接 */
export const heroSword = (t: number) => bladeSeat.clone().multiply(new THREE.Matrix4().makeRotationZ(t < flashAt ? 0 : 0.42 * Math.sin(Math.PI * easeOutCubic((t - flashAt) / 0.75))));
/** 刀上那几圈符文转到几弧度 */
export const heroRunes = (t: number) => t * 2.4;
