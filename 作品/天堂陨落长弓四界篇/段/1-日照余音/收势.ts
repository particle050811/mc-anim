// 片尾机位从酒狐背后退开。姿势只在此段使用，手腕轨迹与前段施法互相独立。
import * as T from 'three';
import { rad, smoothstep } from '@engine/core/数学.ts';
import { boneMatrixTable } from '@engine/model/连续弯曲.ts';
import { gripDepth } from '../../场/1-天陨/神弓.tsx';
import { bearing, skyAngle } from '../../场/1-天陨/起弓点.ts';
import { grasp, poseLimb, witchAt, witchRig } from '../../场/1-天陨/酒狐.tsx';

const { model, units } = witchRig;
const props = { bearing, skyAngle, artScale: 1.035 };

// 2026-12-14 用户指定直接收进物品栏。按《趁乱取卷》把手里物品收小，
// 再沿用《应力转动》暮色森林收扫帚的 0.30 秒吸入节奏，第三人称镜头不弹界面。
export const stow = { start: .12, item: .30, end: .60 } as const;
const itemSize = .34;

function inventoryAt(sec: number, origin: T.Vector3, target: T.Vector3) {
  if (sec < stow.item || sec >= stow.end) return null;
  const t = (sec - stow.item) / (stow.end - stow.item);
  const flight = Math.sin(Math.PI * t);
  const position = origin.lerp(target, t * t);
  // 先从指尖抬起，再贴近胸口，缩小的同时收进角色轮廓。
  position.x += .19 * flight;
  position.y += .138 * flight;
  position.z -= .15 * flight;
  return {
    position,
    scale: itemSize * (1 - smoothstep(.58, 1, t)),
    roll: rad(-136 - 29 * smoothstep(0, .85, t)),
  };
}

export function quietWitch(sec: number) {
  const seed = witchAt(grasp + .19, props);
  const { pose } = seed;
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
  // 先向胸前回收，物品入栏以后才垂下空手。肘部始终朝身侧，避免收手中途翻肘。
  const tuck = smoothstep(.22, stow.end, sec);
  const lower = smoothstep(stow.end, 1.56, sec);
  const breathe = Math.sin(2.09 * sec - .35);
  const wrist = left.add(new T.Vector3(
    -.125 - .009 * tuck - .036 * lower,
    -.076 - .059 * tuck - .275 * lower + .004 * breathe,
    -.45 + .183 * tuck + .057 * lower,
  ));
  const bend = smoothstep(.2, 1.06, sec);
  poseLimb(pose, 'Left', wrist, new T.Vector3(-1.3 + .1 * bend, -.5 + .06 * bend, .7 - .21 * bend));
  poseLimb(pose, 'Right', right.add(new T.Vector3(-.137, -.46, -.053 + .012 * breath)), new T.Vector3(.78, -.14, .6));

  // 握点始终在掌内。只让弓身绕它收小，交给物品贴图时保持同一中心和尺寸。
  const palm = boneMatrixTable(model.bones, ['LeftHand'], pose)('LeftHand');
  const hand = new T.Vector3(0, -1, 0).applyMatrix4(palm).multiplyScalar(units);
  const shrink = smoothstep(stow.start, stow.item, sec);
  const size = props.artScale + (itemSize - props.artScale) * shrink;
  const yaw = rad(48), pitch = rad(6 - 7 * shrink);
  const forward = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const up = new T.Vector3(0, 1, 0).addScaledVector(forward, -forward.y).normalize()
    .applyAxisAngle(forward, rad(-4 - 4 * shrink));
  const normal = up.clone().cross(forward);
  const x = up.clone().add(forward).normalize().negate(), y = forward.clone().sub(up).normalize();
  const bowRotation = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, normal.clone().negate()));
  const center = hand.clone().addScaledVector(forward, -gripDepth * size);
  const chest = new T.Vector3().setFromMatrixPosition(shoulders('UpperBody')).multiplyScalar(units);
  const item = inventoryAt(sec, center.clone(), chest);
  return {
    ...seed, pose, hand, center, forward, normal, up, bowRotation, power: 0, phase: 0 as const, draw: 0,
    artScale: sec < stow.item ? size : 0, item,
    jewel: new T.Vector3(-.15 + .055 * breeze, 2.08 + .065 * Math.sin(sec * 2.1), .72 + .035 * breath),
  };
}
