// 片尾机位从酒狐背后退开。姿势只在此段使用，手腕轨迹与前段施法互相独立。
import * as T from 'three';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { gripDepth } from '../../场/1-天陨/神弓.tsx';
import { bearing, skyAngle } from '../../场/1-天陨/起弓点.ts';
import { grasp, poseLimb, witchAt, witchRig } from '../../场/1-天陨/酒狐.tsx';

const { model, units } = witchRig;
const props = { bearing, skyAngle, artScale: 1.035 };

export function quietWitch(sec: number) {
  const seed = witchAt(grasp + .19, props);
  const { pose } = seed;
  const lower = smoothstep(.04, 1.95, sec);
  const turn = smoothstep(.14, 2.18, sec);
  const relax = smoothstep(.37, 2.62, sec);
  const breath = Math.sin(sec * 2.44 - .3), breeze = Math.sin(sec * 1.7 - .39);
  // 肩带着手臂往身侧打开，头部反向补偿，视线仍留在远处的日光上。
  pose.UpBody = { rot: [-12 + 10 * relax + .52 * breath, 0, 1.5 - 1.5 * relax] };
  pose.UpperBody = { rot: [0, 52 - 14 * relax, -4 + 3 * relax] };
  pose.Head = { rot: [-17 - 8 * relax + 1.15 * breath, -48 + 10 * relax, -3 + 2 * relax] };
  pose.MTail = { rot: [19 + 1.6 * breath, 2.7 * breeze, -2 + 1.7 * relax], pos: [0, .72, 0] };
  pose.TailNine = { ...pose.TailNine, rot: [4 * breeze, -5 + 7 * Math.sin(sec * 1.22), 3 * Math.cos(sec * 1.62)] };
  pose.FLongHair = { rot: [2.8 * breeze, 2.3 * breath, -4 * breeze] };
  pose.FLongRightHair = { rot: [4 + 4 * breath, 4 * breeze, -6 - 3 * breath] };
  pose.FLongLeftHair = { rot: [8 + 4 * breeze, -3 * breath, 8 + 3 * breeze] };

  // 悬空时左膝稍向外，垂足稍晚于手腕，让出弓梢的轮廓。
  const sway = Math.sin(2.09 * sec - 1.12), settle = smoothstep(.20, 1.91, sec);
  poseLimb(pose, 'Left', new T.Vector3(-.13, .089 + .034 * sway - .03 * settle, -.082 + .07 * settle), new T.Vector3(-.89, 0, -1), rad(3));
  poseLimb(pose, 'Right', new T.Vector3(.115, .155 + .027 * Math.sin(2.09 * sec - 1.88), .21), new T.Vector3(.51, 0, -1), rad(-8));
  pose.LeftFoot = { rot: [17 + 3 * sway, -3, 0] };
  pose.RightFoot = { rot: [25 - 2 * sway, 8, 0] };

  const shoulders = boneMatrixTable(model.bones, ['LeftArm', 'RightArm'], pose);
  const left = new T.Vector3().setFromMatrixPosition(shoulders('LeftArm')).multiplyScalar(units);
  const right = new T.Vector3().setFromMatrixPosition(shoulders('RightArm')).multiplyScalar(units);
  const wrist = left.add(new T.Vector3(-.125 - .005 * relax, -.044 - .167 * lower, -.461 + .042 * lower));
  poseLimb(pose, 'Left', wrist, new T.Vector3(1.1, -.8, 0));
  poseLimb(pose, 'Right', right.add(new T.Vector3(-.137, -.46, -.053 + .012 * breath)), new T.Vector3(.78, -.14, .6));

  // 2026-12-14 用户指出片尾穿模。道具跟随解算后的左手，握点落在手掌内偏指尖一像素处，避开宽袖口。
  const palm = boneMatrixTable(model.bones, ['LeftHand'], pose)('LeftHand');
  const hand = new T.Vector3(0, -1, 0).applyMatrix4(palm).multiplyScalar(units);
  const yaw = rad(48 - relax), pitch = rad(8 - 30 * turn);
  const forward = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const up = new T.Vector3(0, 1, 0).addScaledVector(forward, -forward.y).normalize()
    .applyAxisAngle(forward, rad(-4 + 10 * turn + 1.5 * breeze));
  const normal = up.clone().cross(forward);
  const x = up.clone().add(forward).normalize().negate(), y = forward.clone().sub(up).normalize();
  const bowRotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, normal.clone().negate()));
  const center = hand.clone().addScaledVector(forward, -gripDepth * props.artScale);
  return {
    ...seed, pose, hand, center, forward, normal, up, bowRotation, power: 0, phase: 0 as const, draw: 0,
    jewel: new T.Vector3(-.15 + .055 * breeze, 2.08 + .065 * Math.sin(sec * 2.1), .72 + .035 * breath),
  };
}
