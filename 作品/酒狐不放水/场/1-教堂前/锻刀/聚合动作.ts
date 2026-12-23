// 聚合那一段谁在哪：十八件部件从界面里的位置散开、绕着刀轴对转、一件件扣到刀和鞘上，镜头怎么走，成刀怎么摆。时间进、位置出，画的人在 聚合.tsx，光在 聚合光.ts。
// 单位是这台舞台自己的，Y 朝上。第一帧的相机和部件跟二维界面对得上：同一个屏幕位置、同样大。
import * as THREE from 'three';
import { clamp01, easeOutCubic, hermite, lerp, lerpV, rad, smootherstep } from '@engine/core/数学.ts';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { detachAt, flashAt, latchAt } from './时刻.ts';
import { parts, type Part } from './部件表.ts';
import { cellCenter, partSize, toScreen } from './版面.ts';

export type V3 = [number, number, number];
export const tau = Math.PI * 2;
/** 开头那台相机离多远、多大视角。一个画面像素（1280×720）在部件那个平面上是 grid */
export const startDistance = 10, startFov = 36;
const grid = (2 * startDistance * Math.tan(rad(startFov / 2))) / 720;

// ── 刀和鞘 ──
/** 刀轴从竖直往右倒多少，星河的盘面垂直于刀轴；鞘和刀交叉，从鞘口往鞘尾指向左上 */
export const lean = rad(32);
export const axis = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0), sheathAxis = new THREE.Vector3(-Math.sin(lean), Math.cos(lean), 0);
/** 模型像素 → 舞台单位；从柄头到刀尖二十六像素半，正中在握点往刀尖 10.8 像素 */
export const bladeScale = 4.55 / 26.45, middlePx = 10.8;
/** 刀面朝镜头，刃口朝右下 */
const facing = (dir: THREE.Vector3) => { const x = new THREE.Vector3(0, 0, -1), y = new THREE.Vector3().crossVectors(dir, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, dir)); };
const bladeFacing = facing(axis);
/** 鞘在模型里和刀差十四度（鞘口到鞘尾是下面这个方向），先扳正再指向左上 */
const sheathFacing = facing(sheathAxis).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-0.099, -0.243, 0.965).normalize(), new THREE.Vector3(0, 0, 1)));
/** 鞘的正中（模型像素），摆在两条轴的交点上 */
const sheathMiddle = new THREE.Vector3(0.46, 0.46, 10.7);
/** 刀（鞘）轴上第几像素的那一点，back 往后退多少 */
export const along = (dir: THREE.Vector3, px: number, back = 0): V3 => { const p = dir.clone().multiplyScalar((px - middlePx) * bladeScale); return [p.x, p.y, p.z - back]; };
const sheathBack = 0.34;
/** 闪开以前刀是由部件一件件接起来的，九件均匀排在轴上，头尾相接，比真刀长一点；闪开那一下换成真刀 */
const chain = (4.55 * 1.14) / 9;
/** 第几件排在哪：刀九件从柄头到刀尖；鞘八件从鞘口到鞘尾，和刀交叉的那格空着，下绪挂在鞘口旁边 */
export const dockAt = (i: number): V3 => {
  if (i === 17) return [axis.x * -0.4 + 1.62, axis.y * -0.4 - 1.05, 0.06 - sheathBack];
  const n = i < 9 ? i : i - 9 < 4 ? i - 9 : i - 8, dir = i < 9 ? axis : sheathAxis, r = (n - 4) * chain;
  return [dir.x * r, dir.y * r, i < 9 ? 0.12 : -sheathBack];
};

// ── 部件 ──
/** 盘面坐标（离轴多远、转到哪、离盘面多高）→ 舞台坐标 */
const onDisc = (r: number, a: number, h: number): V3 => {
  const x = r * Math.cos(a), z = r * Math.sin(a), c = Math.cos(lean), s = Math.sin(lean);
  return [x * c + h * s, -x * s + h * c, z];
};
const inGui = (p: Part): V3 => { const q = toScreen(cellCenter(p)); return [(q.x - 640) * grid, (360 - q.y) * grid, 0]; };
/** 从绕着转到扣上要多久 */
const flight = 0.46;
/** 扣上以后多大（正好头尾搭着一点）、绕着转的时候多大（近大远小由镜头给） */
const dockSize = 0.45, orbitSize = 0.86;
const flat = new THREE.Quaternion();
/** 扣上时贴图里那条斜线顺着刀轴 */
const dockTurn = (flip: boolean) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (flip ? -1 : 1) * (Math.PI / 4 - lean));
export type Pose = { at: V3; size: number; turn: THREE.Quaternion; /** 散开几成 */ loose: number; /** 往刀上扣到几成，1 = 扣上了 */ dive: number };
export const partAt = (i: number, t: number): Pose => {
  const p = parts[i]!, blade = i < 9, slot = blade ? i : i - 9, latch = latchAt[i]!, age = Math.max(0, t - detachAt);
  const loose = smootherstep(0.012 * slot, 0.62 + 0.012 * slot, age), k = clamp01((t - latch + flight) / flight), dive = k ** 2.1;
  // 两圈对着转，近处的在画面下半边，大；远处的在刀后面，小
  const a = (blade ? 1 : -1) * (slot * (tau / 9) + (blade ? 1.75 : 1.55) * age) + (blade ? -0.5 : 1.9);
  const orbit = onDisc(blade ? 2.5 : 3.3, a, blade ? 0.3 + 0.25 * Math.sin(a * 2 + 1) : -0.2 + 0.5 * Math.sin(a + 0.8));
  const free = lerpV(inGui(p), orbit, loose), dock = dockAt(i), out: V3 = [dock[0] + (free[0] - dock[0]) * 0.55, dock[1] + (free[1] - dock[1]) * 0.55, dock[2] + 1.3];
  // 先往镜头这边兜一下再扣进去：路上看得清是哪一件
  const at = lerpV(lerpV(free, out, dive), lerpV(out, dock, dive), dive);
  const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55 * Math.sin(1.7 * age + i), 0.75 * Math.sin(1.3 * age + i * 0.7), 0.9 * age * (blade ? 1 : -1) + 0.5 * Math.sin(i * 1.9)));
  // 镡、下绪比刀条大一号或小一号，和界面里的比例一样
  const own = partSize(p) / partSize(parts[1]!);
  return { at, loose, dive, size: lerp(lerp(partSize(p) * grid, orbitSize * own ** 0.5, loose), dockSize * own * (1 + 0.45 * Math.exp(-Math.max(0, t - latch) * 22) * (t >= latch ? 1 : 0)), dive), turn: flat.clone().slerp(spin, loose).slerp(dockTurn(!!p.flip), smootherstep(0.1, 0.8, k)) };
};

// ── 镜头 ──
type Key = readonly [t: number, around: number, up: number, distance: number, fov: number];
/** 绕刀轴转多少度、离盘面多高（度）、多远、多大视角。掀上去看见整个盘面，再一路落回正面，闪开那一刻刀正对镜头 */
const path: readonly Key[] = [
  [detachAt, 0, 0, startDistance, startFov],
  [b(28, 3.1), -3, 8, 9.6, 39],
  [b(28, 3.8), -20, 25, 8.6, 47],
  [b(29, 1), -37, 26, 8, 48],
  [b(29, 2), -31, 20, 7.7, 47],
  [b(29, 3), -16, 11, 7.4, 43],
  [b(29, 3.75), -3, 2, 7.2, 37.5],
  [flashAt, 0, 0, 7.15, 36],
  [b(30, 2), 0, 0, 6.9, 36],
];
/** 成刀以后那台相机的视角，回教堂前头一镜照它 */
export const heroFov = 36;
export const viewAt = (t: number) => {
  let i = 0;
  while (i + 2 < path.length && path[i + 1]![0] <= t) i++;
  const p = path[i]!, q = path[i + 1]!, before = path[Math.max(0, i - 1)]!, next = path[Math.min(path.length - 1, i + 2)]!, h = q[0] - p[0], k = clamp01((t - p[0]) / h);
  const slope = (l: Key, r: Key, j: 1 | 2 | 3 | 4) => (r[0] > l[0] ? (r[j] - l[j]) / (r[0] - l[0]) : 0);
  const value = (j: 1 | 2 | 3 | 4) => hermite(p[j], (i === 0 || p[0] === flashAt ? 0 : slope(before, q, j)) * h, q[j], (i + 2 >= path.length || q[0] === flashAt ? 0 : slope(p, next, j)) * h, k);
  let shake = t >= flashAt ? 0.12 * Math.exp(-(t - flashAt) * 11) : 0;
  latchAt.forEach((at, n) => { if (t >= at && at < flashAt) shake += Math.exp(-(t - at) * 18) * (n < 9 ? 0.05 : 0.018); });
  const around = rad(value(1)), up = rad(value(2)), d = value(3), e = onDisc(Math.cos(up) * d, Math.PI / 2 - around, Math.sin(up) * d);
  return { eye: [e[0] + shake * Math.sin(t * 97), e[1] + shake * Math.sin(t * 113 + 1), e[2]] as V3, fov: value(4) };
};
const upright = new THREE.Vector3(0, 0, 1), place = (at: V3, turn: THREE.Quaternion) => new THREE.Matrix4().compose(new THREE.Vector3(...at), turn, new THREE.Vector3(bladeScale, bladeScale, bladeScale));
/** 成刀摆在哪（模型 → 舞台）：绕自己的轴转过来一点，光从刀根滑到刀尖。回教堂前那一下也从这里接 */
export const heroBlade = (t: number) => place(along(axis, 0), bladeFacing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(upright, lerp(0.5, 0, easeOutCubic((t - flashAt) / 0.6)))));
/** 刀上那几圈符文转到几弧度 */
export const heroRunes = (t: number) => t * 2.4;
/** 成刀的鞘：正中落在两条轴的交点上，退在刀后面 */
export const heroSheath = (() => { const p = sheathMiddle.clone().multiplyScalar(-bladeScale).applyQuaternion(sheathFacing); return place([p.x, p.y, p.z - sheathBack], sheathFacing); })();
