// 着地：身子哪一处最低就让它贴地（滚翻、躺着滑、跪、撑地、爬起来），骨架（骨架.tsx）自己的 ground 只认两只脚底；
// 还有手、脚底在世界里的位置（pointAt），编排拿它把手按在墙顶、脚踩在墙上。纯函数。
// 照 骨架.tsx 的那串变换（以髋为轴前倾、胸扭转、肩、肘、髋、膝）算：肢体按 4×4 的方盒（角点取四条棱），身子 8×4×12、头 8×8×8。侧倾（侧倾.tsx）不算在里面。
import { clamp } from '../../engine/core/数学.ts';
import type { FigurePose } from './骨架姿势.ts';

type V = [number, number, number];
const D2R = Math.PI / 180;
const rotX = (a: number, [x, y, z]: V): V => {
  const [c, s] = [Math.cos(a * D2R), Math.sin(a * D2R)];
  return [x, y * c - z * s, y * s + z * c];
};
const rotY = (a: number, [x, y, z]: V): V => {
  const [c, s] = [Math.cos(a * D2R), Math.sin(a * D2R)];
  return [x * c + z * s, y, -x * s + z * c];
};
const rotZ = (a: number, [x, y, z]: V): V => {
  const [c, s] = [Math.cos(a * D2R), Math.sin(a * D2R)];
  return [x * c - y * s, x * s + y * c, z];
};
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// 一节肢体（沿 −Z）的四条棱的端点，在这节的坐标系里
const limbCorners = (z0: number, z1: number): V[] => [-2, 2].flatMap((x) => [-2, 2].flatMap((y) => [[x, y, z0] as V, [x, y, z1] as V]));

// 腿、臂上一点（那一节自己的坐标：大腿从髋往下 0～−6、小腿从膝往下 0～−6；上臂从肩往下、前臂从肘往下）→ 髋坐标（髋为原点，还没前倾、没压缩）
const legPoint = (pose: FigurePose, side: 1 | -1, shin: boolean, p: V): V => {
  const [angle, roll, yaw, knee] = side === 1 ? [pose.legR, pose.legRRoll ?? 0, pose.legRYaw ?? 0, pose.kneeR ?? 0] : [pose.legL, pose.legLRoll ?? 0, pose.legLYaw ?? 0, pose.kneeL ?? 0];
  const q = shin ? add([0, 0, -6], rotX(-knee, p)) : p;
  return add([2 * side, 0, 0], rotZ(yaw * -side, rotY(roll * side, rotX(angle, q))));
};
const armPoint = (pose: FigurePose, side: 1 | -1, fore: boolean, p: V): V => {
  const [angle, roll, yaw, elbow] = side === 1 ? [pose.armR, pose.armRRoll, pose.armRYaw ?? 0, pose.elbowR ?? 0] : [pose.armL, -pose.armLRoll, pose.armLYaw ?? 0, pose.elbowL ?? 0];
  const q = fore ? add([0, 0, -4], rotX(elbow, p)) : p;
  return rotZ(pose.twist ?? 0, add([6 * side, 0, 10], rotZ(yaw, rotY(roll, rotX(angle, q)))));
};
// 竖向压缩（先缩再转，同 骨架.tsx 那个组的 scale、rotation）、以髋为轴前倾
const tilt = (pose: FigurePose, p: V): V => rotX(pose.pitch, [p[0], p[1], p[2] * pose.squash]);

/** 身上最低一点在髋下面多少像素（髋 = 骨架里以它为轴前倾的那一点，脚底以上 12 像素处），按 pose 的关节角算，不管 loc、yaw、ground */
export const lowestBelowHip = (pose: FigurePose): number => {
  const pts: V[] = [];
  for (const side of [1, -1] as const) {
    for (const c of limbCorners(0, -6)) pts.push(legPoint(pose, side, false, c), legPoint(pose, side, true, c));
    // 上臂的方盒从肩上 2 像素起到肘，前臂从肘往下 6
    for (const c of limbCorners(2, -4)) pts.push(armPoint(pose, side, false, c));
    for (const c of limbCorners(0, -6)) pts.push(armPoint(pose, side, true, c));
  }
  // 身子 8×4×12（髋上 0～12），头 8×8×8 在颈（髋上 12）上，先绕竖轴转 headYaw 再俯仰；都跟着胸扭转
  const chest = (p: V): V => rotZ(pose.twist ?? 0, p);
  for (const x of [-4, 4]) for (const y of [-2, 2]) for (const z of [0, 12]) pts.push(chest([x, y, z]));
  for (const x of [-4, 4])
    for (const y of [-4, 4]) for (const z of [0, 8]) pts.push(chest(add([0, 0, 12], rotZ(pose.headYaw, rotX(pose.headPitch, [x, y, z])))));
  let lowest = Infinity;
  for (const p of pts) lowest = Math.min(lowest, tilt(pose, p)[2]);
  return -lowest;
};

// 骨架.tsx 的髋高（像素）：ground 1 时哪条腿伸得更低就以它的脚底贴地
const hipHeightPx = (pose: FigurePose) => {
  const reach = (a: number, knee: number) => 6 * Math.cos((a + pose.pitch) * D2R) + 6 * Math.cos((a + pose.pitch - knee) * D2R);
  const grounded = Math.max(3, reach(pose.legR, pose.kneeR ?? 0), reach(pose.legL, pose.kneeL ?? 0));
  return 12 + (pose.ground ?? 1) * (grounded - 12);
};

export type BodyPoint = 'handR' | 'handL' | 'footR' | 'footL';
/**
 * 手（握持点，同 骨架.tsx 的 handPosition）、脚底中心在世界里的位置（格）：照骨架那串变换，含 ground 的髋高、yaw、身高。
 * 编排拿它把手按在墙顶、脚踩在墙上（位置对不上就挪 loc，两者差多少 loc 就挪多少）
 */
export const pointAt = (pose: FigurePose, part: BodyPoint, height = 1.875): V => {
  const side = part.endsWith('R') ? 1 : -1;
  const local = part.startsWith('hand') ? armPoint(pose, side, true, [0, 0, -5]) : legPoint(pose, side, true, [0, 0, -6]);
  const p = tilt(pose, local);
  const k = height / 32;
  const [x, y] = rotZ(pose.yaw ?? 0, [p[0] * k, p[1] * k, 0]);
  return [pose.loc[0]! + x, pose.loc[1]! + y, pose.loc[2]! + (hipHeightPx(pose) * pose.squash + p[2]) * k];
};

/**
 * 着地的姿势统一贴地：ground 1（脚着地）的、或 force（招式的 settle 段）的，按身上最低处贴在 groundZ 上；腾空、过渡（ground 小于 1）的原样返回。
 * 骨架的 ground 1 只按小腿中线算，深蹲、小腿斜着时脚跟那个角会插进地 0.1 格上下（anim verify collide 报穿模），过一道这个就贴准了
 */
export const onGround = (pose: FigurePose, groundZ: number, height = 1.875, force = false): FigurePose =>
  force || (pose.ground ?? 1) >= 0.999 ? settle(pose, groundZ, height) : pose;

/** 身体坐标里的一个方向（同 骨架.tsx bladeInHand 的 angle、side：angle 0 上、90 后、180 下、270 前，side 正 = 往右偏）在世界里的单位向量：刀尖、杖头指哪 */
export const aimDirection = (pose: FigurePose, angle: number, side: number): V => {
  const [a, sd] = [angle * D2R, side * D2R];
  return rotZ(pose.yaw ?? 0, rotX(pose.pitch, [Math.sin(sd), -Math.sin(a) * Math.cos(sd), Math.cos(a) * Math.cos(sd)]));
};

/**
 * 手里拿着的东西（按 骨架.tsx bladeInHand 摆成 angle、side 的方向）上一点在世界里的位置（格）：local 是握持点坐标系里的像素坐标，东西沿本地 +Z。
 * bladeInHand 把扭腰、肩、肘的转动都倒回去了，所以东西在身体坐标里的朝向就是 Rx(angle)·Ry(side)，再跟着身子竖向压缩、前倾、转身；
 * 同 handMatrix × bladeInHand（刀位.test.ts 逐点比过）。拿刀根、刀尖用 库/特效/拔刀剑剑技/刀位.ts 的 bladePoints
 */
export const heldPointAt = (pose: FigurePose, aim: { angle: number; side: number }, local: V, height = 1.875, hand: 'handR' | 'handL' = 'handR'): V => {
  const grip = pointAt(pose, hand, height);
  const k = height / 32;
  const [x, y, z] = rotZ(pose.yaw ?? 0, tilt(pose, rotX(aim.angle, rotY(aim.side, local))));
  return [grip[0] + x * k, grip[1] + y * k, grip[2] + z * k];
};

/**
 * 让身子最低的一处贴在 groundZ 上：返回 ground 0、loc 的 z 改好了的姿势（髋离地 = 最低点的深度）。滚翻、躺、跪、撑地、爬起来用；
 * height 是身高（格），换算像素。floorPx：髋最低压到离地多少像素（不让髋穿进地里，默认 2 = 身子半厚）
 */
export const settle = (pose: FigurePose, groundZ: number, height = 1.875, floorPx = 2): FigurePose => {
  const hipPx = clamp(lowestBelowHip(pose), floorPx, 40);
  return { ...pose, ground: 0, loc: [pose.loc[0]!, pose.loc[1]!, groundZ + ((hipPx - 12 * pose.squash) * height) / 32] };
};
