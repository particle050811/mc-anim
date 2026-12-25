// 聚合那一段谁在哪：合成表上的部件一炸开，全被星河带着绕刀转；刀身八段从四面旋进来，从柄头往刀尖一段段扣成真刀，每扣一下整把刀挨一记、拧一下，刀尖归位时甩一整圈。
// 两排鞘是绕在外圈的两条旋臂，亮完相一对对飞上来扣成两片真鞘，再绕着刀旋半圈合严；鞘尾和下绪变成绑在鞘外边的那把短刀，从背后甩上来。镜头怎么走、成刀怎么摆也在这里。
// 时间进、位置出，画的人在 聚合.tsx，光在 聚合光.ts。单位是这台舞台自己的，Y 朝上；第一帧的相机和部件跟二维界面对得上：同一个屏幕位置、同样大。
import * as THREE from 'three';
import { clamp01, easeInOutSine, easeOutCubic, hermite, lerp, lerpV, rad, smoothstep } from '@engine/core/数学.ts';
import { barAt as b } from '../../../配乐/雨爱.ts';
import { bladeLatch, detachAt, flashAt, fuseAt, sheathFrom, sheathShut, twinFrom, twinLatch } from './时刻.ts';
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
/** 模型 → 舞台，成刀的正位 */
export const bladeSeat = new THREE.Matrix4().compose(new THREE.Vector3(...onBlade(0)), facing, size);
/** 每扣一下多重：镡、刀尖、合鞘最重 */
export const blows: readonly (readonly [at: number, power: number])[] = [...bladeLatch.map((at, k) => [at, k === 7 ? 1 : k === 3 ? 0.8 : 0.42] as const), ...fuseAt.map((at) => [at, 0.16] as const), [sheathShut, 1], [twinLatch, 0.6]];
/** 成刀之前刀在哪：每扣一下顺着刀轴往柄头那边弹一记、绕自己的轴拧一下，马上收住；刀尖归位那一下甩一整圈。到成刀那一刻正好停在正位 */
export const swordSeat = (t: number) => {
  const still = 1 - smoothstep(flashAt - 0.1, flashAt - 0.02, t);
  let push = 0, twist = 0;
  blows.forEach(([at, power], i) => { const age = t - at; if (age <= 0 || age > 0.7) return; push -= 0.75 * power * Math.sin(38 * age) * Math.exp(-15 * age); twist += (i % 2 ? -0.5 : 0.5) * power * Math.sin(26 * age) * Math.exp(-9 * age); });
  const whirl = t > bladeLatch[7]! ? tau * (1 - easeOutCubic((t - bladeLatch[7]!) / 0.5)) : 0;
  return bladeSeat.clone().multiply(new THREE.Matrix4().makeRotationZ(twist * still + whirl)).multiply(new THREE.Matrix4().makeTranslation(0, 0, push * still));
};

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
/** 鞘从第几像素到第几像素，分五截 */
const mouth = 5.2, sheathStep = 2.72;
export const sheathGrown = (t: number) => {
  let px = mouth - 1;
  fuseAt.forEach((at, n) => { if (t >= at) px = lerp(mouth + n * sheathStep, mouth + (n + 1) * sheathStep, easeOutCubic((t - at) / 0.05)); });
  return px;
};
/** 先往外让一让再合：k 从 0 到 1，一开头略小于 0，到头最快 */
const slam = (k: number, back = 1.1) => { const x = clamp01(k); return x * x * ((back + 1) * x - back); };
/** 两片鞘离刀多远：一对对扣上来的时候停在两边，每扣一对弹开一点，最后猛地合上 */
export const gapAt = (t: number) => {
  let gap = 1.12;
  for (const at of fuseAt) if (t > at) gap += 0.16 * Math.sin(30 * (t - at)) * Math.exp(-13 * (t - at));
  return gap * (1 - slam((t - sheathFrom) / (sheathShut - sheathFrom), 1.5));
};
/** 两片鞘绕刀转到几弧度：扣的时候慢慢转，合的时候抡过后半圈，合严时正好归位 */
export const swirlAt = (t: number) => {
  const k = clamp01((t - sheathFrom + 0.06) / (sheathShut - sheathFrom + 0.06));
  return -Math.PI * (1 - lerp(k, easeInOutSine(k), 0.5)) - 0.55 * (1 - smoothstep(fuseAt[0]! - 0.3, sheathFrom + 0.1, t));
};
/** 绕刀轴转 turn、往外 off（舞台单位）、绕鞘口张开 splay */
const around = (turn: number, off: number, splay: number) =>
  new THREE.Matrix4().makeRotationZ(turn).multiply(new THREE.Matrix4().makeTranslation(0, off / bladeScale, mouth)).multiply(new THREE.Matrix4().makeRotationX(-splay)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -mouth));
/** 靠刀背的半片 side = 1，靠刃口的 −1 */
export const halfSeat = (side: 1 | -1, t: number) => { const gap = gapAt(t); return swordSeat(t).multiply(around(swirlAt(t), side * gap, side * rad(6) * clamp01(gap / 1.2))); };
/** 绑在鞘外边的那把短刀：在背后现形，绕着刀甩过来扣上 */
export const twinSeat = (t: number) => { const off = 1 - slam((t - twinFrom) / (twinLatch - twinFrom), 1.3); return swordSeat(t).multiply(around(-2.3 * off, 1.5 * off, rad(16) * off)); };
export const twinGrown = (t: number) => lerp(-1.6, 23.5, easeOutCubic((t - twinFrom) / 0.12));

// ── 部件 ──
const inGui = (p: Part, i: number): V3 => { const q = partSpot(p); return [(q.x - 640) * grid, (360 - q.y) * grid, i * 0.002]; };
/** 从绕着转到扣上要多久 */
export const dive = 0.3;
const z = new THREE.Vector3(0, 0, 1);
/** 停在合成表上时贴图转了半圈 */
const flat = new THREE.Quaternion().setFromAxisAngle(z, partTurn);
/** 贴图里那条斜线从左下（柄）到右上（尖）；翻过来的那件从右下到左上 */
const diagonal = (p: Part) => new THREE.Quaternion().setFromAxisAngle(z, p.flip ? -0.75 * Math.PI : -Math.PI / 4);
/** 长边顺着 along，宽面尽量朝 to */
const laid = (p: Part, along: THREE.Vector3, to: THREE.Vector3) => {
  const face = to.clone().addScaledVector(along, -to.dot(along)).normalize(), up = new THREE.Vector3().crossVectors(face, along);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, face)).multiply(diagonal(p));
};
/** 盘面坐标（离轴多远、转到哪、离盘面多高）→ 舞台坐标 */
const onDisc = (r: number, a: number, h: number): V3 => { const x = r * Math.cos(a), y = r * Math.sin(a), c = Math.cos(lean), s = Math.sin(lean); return [x * c + h * s, -x * s + h * c, y]; };
/** 刀身每一段从哪个方向旋进来（弧度：0 是右下，π/2 正对镜头，π 左上），离轴多远，往柄头那边高多少 */
const entries = [[1.1, 1.7, 0.9], [3.5, 1.9, 0.5], [0.1, 1.8, -0.3], [1.35, 2.1, 0.5], [-0.6, 2.1, 0.2], [3, 2.1, -0.3], [0.15, 2.1, 0.2], [1.2, 2.3, -1.4]] as const;
/** 轨道翻斜：转到镜头这边时往柄头抬，转到刀背后时往刀尖沉，在画面里围成一圈，不从刀前面压过去。tilt 是抬多少，near 是前后压扁几成 */
type Orbit = { r: number; a: number; h: number; tilt: number; near: number };
const ringAt = (o: Orbit, a = o.a): V3 => { const [x, y, q] = onDisc(o.r, a, o.h + o.tilt * Math.sin(a)); return [x, y, q * o.near]; };
/** 这一件被星河带着转到哪：转向和星河一致，到扣上那一刻正好转到该进来的方向 */
const orbitOf = (p: Part, t: number): Orbit => {
  const left = t - latchOf(p);
  if (p.of === 'blade') {
    const n = segmentOf(p), [a, r, h] = entries[n]!, wing = n === 3 ? Math.sign(p.x + p.y - 8) : 0, px = (segments[n]![0] + segments[n]![1]) / 2;
    return { r, a: a + wing * 1.15 + 5.2 * left, h: h + (middlePx - px) * bladeScale, tilt: 0.7, near: 0.8 };
  }
  if (p.of === 'twin') return { r: 2.9, a: 4.9 + (p.flip ? 0.45 : 0) + 3.6 * left, h: 0, tilt: 1.7, near: 0.8 };
  // 两排鞘各是一条旋臂，一件跟着一件，相隔半圈；转到自己那条鞘跟前时扣上去
  return { r: 2.75, a: swirlAt(latchOf(p)) + (p.of === 'back' ? 0 : Math.PI) - 0.35 + 3.1 * left, h: 1.1 * (1 - smoothstep(bladeLatch[3]!, bladeLatch[7]!, t)), tilt: 1.75, near: 0.72 };
};
export type Pose = { at: V3; size: number; turn: THREE.Quaternion; /** 离开合成表几成 */ loose: number; /** 往位子上扣到几成 */ dive: number };
/** 这一件几时扣上（扣上以后由真刀、真鞘接着画） */
export const latchOf = (p: Part) => (p.of === 'blade' ? bladeLatch[segmentOf(p)]! : p.of === 'twin' ? twinFrom + 0.05 : fuseAt[pairOf(p)]!);
/** 扣上时摆在哪、多大、朝哪 */
const dockOf = (p: Part, start: number, t: number): { at: V3; size: number; turn: THREE.Quaternion } => {
  if (p.of === 'blade') {
    const n = segmentOf(p), side = n === 3 ? Math.sign(p.x + p.y - 8) : 0;
    return { at: onBlade((segments[n]![0] + segments[n]![1]) / 2, 0.15 * side, 0.05), size: start * (n === 3 ? 0.42 : n < 3 ? 0.6 : 1.42), turn: laid(p, axis, z) };
  }
  if (p.of === 'twin') return { at: new THREE.Vector3(1, 2.2, p.flip ? 13 : 7).applyMatrix4(twinSeat(t)).toArray() as V3, size: start * 0.9, turn: laid(p, axis, z) };
  const side = p.of === 'back' ? 1 : -1, seat = halfSeat(side, t), at = new THREE.Vector3(-0.4, side * 0.55, mouth + (pairOf(p) + 0.5) * sheathStep);
  const along = new THREE.Vector3(0, 0, 1).transformDirection(seat);
  return { at: at.applyMatrix4(seat).toArray() as V3, size: start * 0.82, turn: laid(p, along, z) };
};
export const partAt = (i: number, t: number): Pose => {
  const p = parts[i]!, age = Math.max(0, t - detachAt), from = inGui(p, i), start = partSize(p) * grid, latch = latchOf(p), k = clamp01((t - latch + dive) / dive);
  // 先往里缩一下，再炸开：一出手就快，朝镜头扑一下，随后被星河带走
  const burst = age - 0.05, loose = easeOutCubic(burst / 0.38), leap = Math.sin(Math.PI * easeOutCubic(burst / 0.46)) * (0.5 + 0.5 * Math.sin(i * 2.4) ** 2), squeeze = 1 - 0.09 * Math.sin(Math.PI * clamp01(age / 0.1));
  // 往外散的方向：离刀轴远的往两边，刀身上的顺着刀轴往两头
  const across = from[0] * -axis.y + from[1] * axis.x, down = from[0] * axis.x + from[1] * axis.y, wide = 1.5 * leap / Math.hypot(across * 2.2, down * 0.6, 0.35), outX = (-axis.y * across * 2.2 + axis.x * down * 0.6) * wide, outY = (axis.x * across * 2.2 + axis.y * down * 0.6) * wide;
  const o = orbitOf(p, t), ring = ringAt(o), dock = dockOf(p, start, t), f = slam(k, 1.2);
  const flying = lerpV([from[0] * squeeze, from[1] * squeeze, from[2]], ring, loose), at = lerpV([flying[0] + outX, flying[1] + outY, flying[2] + 1.4 * leap], dock.at, f);
  // 转着的时候长边顺着走的方向，像拖着尾巴的彗星；扣之前绕自己的长边拧两圈，钻进去
  const along = new THREE.Vector3(...ringAt(o, o.a + 0.05)).sub(new THREE.Vector3(...ring)).normalize();
  const cruise = laid(p, along, new THREE.Vector3(Math.sin(i * 1.7 + 5 * age) * 0.7, Math.cos(i * 2.3 + 4 * age) * 0.5, 1)), turn = flat.clone().slerp(cruise, smoothstep(0, 0.9, loose)).slerp(dock.turn, smoothstep(0.15, 0.85, k));
  if (p.of === 'blade' && k > 0) turn.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, 2 * tau * (1 - k) * smoothstep(0, 0.4, k)));
  const waiting = start * (p.of === 'blade' ? (segmentOf(p) === 3 ? 0.95 : segmentOf(p) < 3 ? 1.35 : 1.75) : p.of === 'twin' ? 1.15 : 1.12);
  return { at, size: lerp(lerp(start, waiting, loose), dock.size, clamp01(f)), turn, loose, dive: k };
};

// ── 镜头 ──
type Key = readonly [t: number, around: number, up: number, distance: number, fov: number, look: number];
/** 绕刀轴转多少度、往刀尖那边离盘面多高（度）、多远、多大视角、盯着刀轴第几像素。一炸开就扎进去贴着柄，跟着接口一路走到刀尖；亮相退开，合鞘时从右边绕回正面 */
const path: readonly Key[] = [
  [detachAt, 0, 0, startDistance, startFov, middlePx],
  [b(28, 2.15), -13, 10, 6.1, 40, 5.5],
  [b(28, 3), -24, 15, 4.8, 40, 4.4],
  [b(28, 3.5), -17, 16, 5.1, 40, 9.3],
  [b(29, 0), -5, 15, 5.9, 40, 13.5],
  [b(29, 0.7), 7, 13, 6.5, 39, 11],
  [b(29, 1.6), 17, 12, 6.3, 39, middlePx],
  [b(29, 2.4), 12, 8, 6.5, 38, middlePx],
  [sheathShut, 3, 2, 7, 37, middlePx],
  [twinLatch, 0, 0, 7.4, 36, middlePx],
  [flashAt, 0, 0, 7.15, 36, middlePx],
  [b(30, 2.5), 0, 0, 6.9, 36, middlePx],
];
/** 成刀以后那台相机的视角，回教堂前头一镜照它 */
export const heroFov = 36;
export const viewAt = (t: number) => {
  let i = 0;
  while (i + 2 < path.length && path[i + 1]![0] <= t) i++;
  const p = path[i]!, q = path[i + 1]!, before = path[Math.max(0, i - 1)]!, next = path[Math.min(path.length - 1, i + 2)]!, h = q[0] - p[0], k = clamp01((t - p[0]) / h);
  const slope = (l: Key, r: Key, j: 1 | 2 | 3 | 4 | 5) => (r[0] > l[0] ? (r[j] - l[j]) / (r[0] - l[0]) : 0);
  const value = (j: 1 | 2 | 3 | 4 | 5) => hermite(p[j], (i === 0 || p[0] === flashAt ? 0 : slope(before, q, j)) * h, q[j], (i + 2 >= path.length || q[0] === flashAt ? 0 : slope(p, next, j)) * h, k);
  let shake = t >= flashAt ? 0.12 * Math.exp(-(t - flashAt) * 11) : 0;
  for (const [at, power] of blows) if (t >= at && t < flashAt) shake += Math.exp(-(t - at) * 18) * 0.1 * power;
  const turned = rad(value(1)), up = rad(value(2)), d = value(3), look = onBlade(value(5)), e = onDisc(Math.cos(up) * d, Math.PI / 2 + turned, -Math.sin(up) * d);
  return { eye: [look[0] + e[0] + shake * Math.sin(t * 97), look[1] + e[1] + shake * Math.sin(t * 113 + 1), e[2]] as V3, look, fov: value(4) };
};

// ── 成刀 ──
/** 带鞘的整把刀摆在哪（模型 → 舞台）：亮开以后绕自己的轴转过来一点，光从鞘口滑到鞘尾。回教堂前那一下也从这里接 */
export const heroSword = (t: number) => bladeSeat.clone().multiply(new THREE.Matrix4().makeRotationZ(t < flashAt ? 0 : 0.42 * Math.sin(Math.PI * easeOutCubic((t - flashAt) / 0.75))));
/** 刀上那几圈符文转到几弧度 */
export const heroRunes = (t: number) => t * 2.4;
