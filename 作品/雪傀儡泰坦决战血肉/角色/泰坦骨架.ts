// 泰坦的骨架：姿势 → 每一节在场景里的矩阵，组件照它摆，特效照 titanAnchors 找胸口、眼睛、手在哪。
// 下身、上身往哪歪就往哪斜着错开（切变），底面一直是平的：脚不离地，三节之间不露缝；头整颗转，脖子里垫一块雪补缝。胳膊不挂在身子下面：肩跟着上身走，手到场景坐标，中间反解，所以身子怎么晃手都按得住东西。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, rad } from '@engine/core/数学.ts';
import { mixV, restElbow, titanIdle, turnToScene, type Stand, type TitanArm, type TitanPose } from './姿势.ts';
import { across, addV, scaleV, solveArm, unitV } from './手臂反解.ts';
import { limbLength, titanSize } from './泰坦形体.ts';

/** 肩在上身里的位置（自己左手边），右边取反 */
const shoulderAt: V3 = [titanSize.upper / 2 + 0.6, -0.5, 11.2];
/** 头往上身里嵌多少 */
const sink = 0.4;

export type ArmMatrices = { shoulder: THREE.Matrix4; arm: THREE.Matrix4; elbow: THREE.Matrix4; forearm: THREE.Matrix4; palm: THREE.Matrix4; fingers: { base: THREE.Matrix4; tip: THREE.Matrix4 }[]; hand: V3 };
export type TitanMatrices = { lower: THREE.Matrix4; upper: THREE.Matrix4; head: THREE.Matrix4; left?: ArmMatrices; right?: ArmMatrices };

const vec = (v: V3) => new THREE.Vector3(...v);
const turn = (pitch: number, roll: number, yaw = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(pitch), rad(roll), rad(yaw), 'ZXY'));
/** 斜着错开：每往上 1 米往前、往左挪多少 */
const skew = (pitch: number, roll: number, yaw = 0) => new THREE.Matrix4().makeRotationZ(rad(yaw)).multiply(new THREE.Matrix4().set(1, 0, Math.tan(rad(roll)), 0, 0, 1, -Math.tan(rad(pitch)), 0, 0, 0, 1, 0, 0, 0, 0, 1));
const shift = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** 一节木头：根在 at，+z 顺着 dir，+x 尽量朝 side */
const place = (at: V3, dir: V3, side: V3, size: number) => {
  const z = unitV(dir), x = unitV(across(side, z), unitV(across([1, 0, 0], z), [0, 1, 0]));
  const vz = vec(z), vx = vec(x);
  return new THREE.Matrix4().makeBasis(vx, new THREE.Vector3().crossVectors(vz, vx), vz).scale(new THREE.Vector3(size, size, size)).setPosition(...at);
};
const rotate = (v: V3, axis: V3, deg: number): V3 => vec(v).applyAxisAngle(vec(axis), rad(deg)).toArray() as V3;

const armMatrices = (upper: THREE.Matrix4, s: 1 | -1, pose: TitanArm, yaw: number, size: number): ArmMatrices => {
  const shoulder = new THREE.Vector3(s * shoulderAt[0], shoulderAt[1], shoulderAt[2]).applyMatrix4(upper).toArray() as V3;
  const front = turnToScene(yaw, [0, -1, 0]), outward = turnToScene(yaw, [s, 0, 0]);
  const { elbow, wrist } = solveArm(shoulder, pose.hand, limbLength.arm * size, limbLength.forearm * size, pose.elbow ?? restElbow(yaw, s));
  const upperDir = unitV([elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]]);
  const lowerDir = unitV([wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]]);
  const point = pose.point ? unitV(mixV(unitV(pose.point), lowerDir, pose.loose ?? 0), lowerDir) : lowerDir;
  // 手指往手心那边弯：palmDir 垂直于手指，spreadAxis 是手掌的左右
  const palmDir = unitV(across(pose.palm ?? front, point), unitV(across([0, 0, -1], point), front));
  const wide = vec(point).cross(vec(palmDir)).normalize().toArray() as V3;
  const spread = pose.spread ?? 0.5, curl = pose.curl ?? 0.3;
  const palmEnd = addV(wrist, scaleV(point, limbLength.palm * size * 0.7));
  const fingers = [-1, 0, 1].map((i) => {
    const open = rotate(point, palmDir, i * lerp(14, 40, spread));
    const bend = unitV(across(palmDir, open));
    const axis = vec(open).cross(vec(bend)).normalize().toArray() as V3;
    const bent = curl + (pose.dig?.[i + 1] ?? 0);
    const base = rotate(open, axis, lerp(4, 46, bent) + (i === 0 ? -6 : 4));
    const tip = rotate(base, axis, lerp(10, 62, bent));
    const root = addV(palmEnd, scaleV(wide, -i * 0.95 * size));
    // 中间那根长一点
    const long = i === 0 ? 1.12 : 1;
    return { base: place(root, base, wide, size * long), tip: place(addV(root, scaleV(base, (limbLength.finger - 0.4) * size * long)), tip, wide, size * long) };
  });
  const bendSide = unitV(across(lowerDir, upperDir), outward);
  return {
    shoulder: place(addV(shoulder, scaleV(upperDir, -1.4 * size)), upperDir, bendSide, size),
    arm: place(shoulder, upperDir, bendSide, size),
    elbow: place(addV(elbow, scaleV(lowerDir, -2 * size * 0.8)), lowerDir, upperDir, size * 0.8),
    // 不能拿 bendSide 定前臂的朝向：肘弯到直角时它和前臂平行，岔枝会忽然翻到另一边
    forearm: place(elbow, lowerDir, upperDir, size),
    palm: place(wrist, point, wide, size),
    fingers,
    hand: wrist,
  };
};

/** size：整只再乘几倍，1 = 49 米高 */
export const titanMatrices = (stand: Stand, pose: TitanPose, size = 1): TitanMatrices => {
  const roll = pose.roll ?? [0, 0, 0], pitch = pose.pitch ?? [0, 0, 0];
  const tall = 1 + (pose.squash ?? 0), wide = 1 / Math.sqrt(tall);
  const root = shift(...stand.at)
    .multiply(new THREE.Matrix4().makeRotationZ(rad(stand.yaw)))
    .multiply(new THREE.Matrix4().makeScale(size * wide, size * wide, size * tall))
    .multiply(turn(pose.tilt?.[0] ?? 0, pose.tilt?.[1] ?? 0));
  const lower = root.clone().multiply(skew(pitch[0], roll[0]));
  const upper = lower.clone().multiply(shift(0, 0, titanSize.lowerTall)).multiply(skew(pitch[1], roll[1], pose.twist ?? 0));
  // 头不跟着身子变形：只取上身顶面中心的位置，角度吃身子的一半
  const lift = Math.tan(rad(pitch[0])) * titanSize.lowerTall, side = Math.tan(rad(roll[0])) * titanSize.lowerTall;
  const top = new THREE.Vector3(0, 0, titanSize.upperTall - sink).applyMatrix4(shift(side, -lift, titanSize.lowerTall).multiply(skew(pitch[0] + pitch[1], roll[0] + roll[1], pose.twist ?? 0)));
  const head = root.clone().multiply(shift(top.x, top.y, top.z)).multiply(new THREE.Matrix4().makeRotationZ(rad(pose.twist ?? 0))).multiply(turn((pitch[0] + pitch[1]) * 0.5 + pitch[2], (roll[0] + roll[1]) * 0.5 + roll[2], pose.headYaw ?? 0));
  return {
    lower,
    upper,
    head,
    ...(pose.left ? { left: armMatrices(upper, 1, pose.left, stand.yaw, size) } : {}),
    ...(pose.right ? { right: armMatrices(upper, -1, pose.right, stand.yaw, size) } : {}),
  };
};

/** 特效要对准的几个点（场景坐标）：两眼、嘴、胸口、头顶、两只手 */
export const titanAnchors = (stand: Stand, pose: TitanPose = titanIdle(0, stand), size = 1) => {
  const m = titanMatrices(stand, pose, size);
  const at = (matrix: THREE.Matrix4, p: V3) => vec(p).applyMatrix4(matrix).toArray() as V3;
  return {
    leftEye: at(m.head, [3, -8, 11]),
    rightEye: at(m.head, [-3, -8, 11]),
    mouth: at(m.head, [0, -8, 4.5]),
    head: at(m.head, [0, 0, 8]),
    crown: at(m.head, [0, 0, 16]),
    chest: at(m.upper, [0, -titanSize.upper / 2, 8]),
    ...(m.left ? { leftHand: m.left.hand } : {}),
    ...(m.right ? { rightHand: m.right.hand } : {}),
  };
};
