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
  // 2026-12-14 用户希望落幕时手臂放松。先垂臂、再收肘，弓身慢半拍转到胯侧。
  const lower = smoothstep(0, 1.5, sec);
  const release = smoothstep(.05, 1.68, sec);
  const fold = smoothstep(.18, 1.78, sec);
  const swing = smoothstep(.18, 1.98, sec);
  const follow = smoothstep(1.18, 1.87, sec) * (1 - smoothstep(1.87, 2.53, sec));
  const relax = smoothstep(.37, 2.62, sec);
  const breath = Math.sin(sec * 2.44 - .3), breeze = Math.sin(sec * 1.7 - .39);
  // 转肩时头部反向补偿，视线仍留在远处的日光上。
  pose.UpBody = { rot: [-12 + 10 * relax + .52 * breath, 0, 1.5 - 1.5 * relax] };
  pose.UpperBody = { rot: [0, 52 - 14 * relax, -4 + 3 * relax] };
  pose.Head = { rot: [-17 - 8 * relax + 1.15 * breath, -48 + 10 * relax, -3 + 2 * relax] };
  pose.MTail = { rot: [19 + 1.6 * breath, 2.7 * breeze, -2 + 1.7 * relax], pos: [0, .72, 0] };
  pose.TailNine = { ...pose.TailNine, rot: [4 * breeze, -5 + 7 * Math.sin(sec * 1.22), 3 * Math.cos(sec * 1.62)] };
  pose.FLongHair = { rot: [2.8 * breeze, 2.3 * breath, -4 * breeze] };
  pose.FLongRightHair = { rot: [4 + 4 * breath, 4 * breeze, -6 - 3 * breath] };
  pose.FLongLeftHair = { rot: [8 + 4 * breeze, -3 * breath, 8 + 3 * breeze] };

  // 悬空时靴尖自然往身后收，衣摆随腿后摆，避免两脚悬坐在同一高度。
  const sway = Math.sin(2.09 * sec - 1.12), settle = smoothstep(.20, 1.91, sec);
  poseLimb(pose, 'Left', new T.Vector3(-.13, .089 + .018 * sway - .044 * settle, .125 + .067 * settle), new T.Vector3(-.44, 0, -1), rad(3));
  poseLimb(pose, 'Right', new T.Vector3(.115, .183 + .018 * Math.sin(2.09 * sec - 1.88), .328), new T.Vector3(.51, 0, -1), rad(-8));
  pose.LeftFoot = { rot: [20 + 3 * sway, -3, 0] };
  pose.RightFoot = { rot: [30 - 2 * sway, 8, 0] };

  const sweep = 12 + 4 * settle + 2 * Math.sin(Math.PI * settle);
  for (const [name, weight] of [['RightSuit', 1], ['LeftSuit', .65], ['FrontSuit', .79]] as const) {
    const panel = pose[name];
    const [x, y, z] = panel?.rot ?? [0, 0, 0];
    pose[name] = { ...panel, rot: [x + sweep * weight, y, z] };
  }

  const shoulders = boneMatrixTable(model.bones, ['LeftArm', 'RightArm'], pose);
  const left = new T.Vector3().setFromMatrixPosition(shoulders('LeftArm')).multiplyScalar(units);
  const right = new T.Vector3().setFromMatrixPosition(shoulders('RightArm')).multiplyScalar(units);
  const air = Math.sin(2.09 * sec - .35), drift = Math.sin(2.44 * sec - .94);
  const arc = Math.sin(Math.PI * fold);
  const wrist = left.add(new T.Vector3(
    -.109 - .006 * release - .017 * Math.sin(Math.PI * release),
    -.284 - .096 * lower - .006 * follow + .003 * air,
    -.364 + .104 * fold - .006 * arc + .007 * follow + .003 * drift,
  ));
  poseLimb(pose, 'Left', wrist, new T.Vector3(-1.3 + .05 * release, -.5 + .22 * release, .97 - .52 * release));
  poseLimb(pose, 'Right', right.add(new T.Vector3(-.137, -.46, -.053 + .012 * breath)), new T.Vector3(.78, -.14, .6));

  // 2026-12-14 用户指出片尾穿模。道具跟随解算后的左手，握点落在手掌内偏指尖一像素处，避开宽袖口。
  const palm = boneMatrixTable(model.bones, ['LeftHand'], pose)('LeftHand');
  const hand = new T.Vector3(0, -1, 0).applyMatrix4(palm).multiplyScalar(units);
  // 收到胯侧后保留一点惯性，朝向随身体的悬浮轻微起伏。
  const tilt = rad(30 + 21 * swing + 2.5 * follow + .88 * air);
  const cant = rad(25 + 15 * fold + 2 * arc + .65 * air);
  const up = new T.Vector3(Math.sin(cant), Math.cos(cant) * Math.cos(tilt), -Math.cos(cant) * Math.sin(tilt));
  const forward = new T.Vector3(0, Math.sin(tilt), Math.cos(tilt))
    .applyAxisAngle(up, rad(58 + 2 * release + 1.35 * drift)).normalize();
  const normal = up.clone().cross(forward);
  const x = up.clone().add(forward).normalize().negate(), y = forward.clone().sub(up).normalize();
  const bowRotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, normal.clone().negate()));
  const center = hand.clone().addScaledVector(forward, -gripDepth * props.artScale);
  return {
    ...seed, pose, hand, center, forward, normal, up, bowRotation, power: 0, phase: 0 as const, draw: 0,
    jewel: new T.Vector3(-.15 + .055 * breeze, 2.08 + .065 * Math.sin(sec * 2.1), .72 + .035 * breath),
  };
}
