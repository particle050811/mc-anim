// 第 4 幕 齐放的镜头表（纯模块）：画面.tsx 照它摆镜头，地形视图.ts 拿它给加载计划，两边同一份。
import * as THREE from 'three';
import { deg, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import type { Cam } from '@engine/core/机位.ts';
import type { V3 } from '@engine/model/parts.tsx';
import { pickShot, type Shot } from '../../场/1-台地/台地机位.ts';
import { releaseRig } from '../../场/1-台地/绕拍.ts';
import { hurtTilt } from '../../场/1-台地/齐放拍.ts';
import { yaBoLunPos, steveViewAt, steveFoot, secAt, cameraStart } from '../../场/1-台地/编排-齐放.ts';
import seg from './段.ts';

const addVec = (a: readonly number[], b: readonly number[], k = 1): V3 => [a[0]! + b[0]! * k, a[1]! + b[1]! * k, a[2]! + b[2]! * k];
const atHeight = (z: number): V3 => [0, 0, z];
const S = steveFoot;
/** 她在幕内第 s 秒的脚底、胸口 */
const yaBoLunAt = (s: number) => yaBoLunPos(secAt(s));
const chestAt = (s: number) => addVec(yaBoLunAt(s), atHeight(1.1));
/** 水平单位向量 a → b；侧 = 它往右转 90 度 */
const dirBetween = (a: readonly number[], b: readonly number[]): V3 => {
  const [x, y] = [b[0]! - a[0]!, b[1]! - a[1]!];
  const vecLength = Math.hypot(x, y) || 1;
  return [x / vecLength, y / vecLength, 0];
};
const perpendicular = (v: V3): V3 => [v[1], -v[0], 0];

/** 原版默认 fov 70（竖直）的焦距，同第 5 幕 */
const firstPersonLensMm = 14.46;
/** bobHurt 在视图空间的转轴（齐放拍.ts 的 受伤们 开头）：视图空间 x 右、y 上、−z 往前 */
export const hurtAxis = (yawDeg: number) => new THREE.Vector3(Math.sin(rad(yawDeg)), 0, -Math.cos(rad(yawDeg)));
const upAxis = new THREE.Vector3(0, 0, 1);
/** 第一人称机位：原版投影前先乘 R（bobHurt），世界里的相机就转 R⁻¹；换成看点 + 绕视线的 roll（engine/core/机位.ts 的约定：lookAt 以后 rotateZ(+roll)） */
const firstPersonRig = (actSec: number): Cam => {
  const { eye, look: lookAt } = steveViewAt(secAt(actSec));
  const { tiltDeg, dirDeg: yawDeg } = hurtTilt(actSec);
  if (tiltDeg === 0) return { pos: eye, tgt: lookAt, lens: firstPersonLensMm };
  const forward = new THREE.Vector3(lookAt[0] - eye[0], lookAt[1] - eye[1], lookAt[2] - eye[2]);
  const vecLength = forward.length();
  forward.normalize();
  const right = forward.clone().cross(upAxis).normalize();
  // 视图空间（x 右、y 上、z 往后）→ 场景，再右乘 R⁻¹
  const m = new THREE.Matrix4().makeBasis(right, right.clone().cross(forward), forward.clone().negate()).multiply(new THREE.Matrix4().makeRotationAxis(hurtAxis(yawDeg), rad(-tiltDeg)));
  const newForward = new THREE.Vector3(0, 0, -1).applyMatrix4(m);
  const newUp = new THREE.Vector3(0, 1, 0).applyMatrix4(m);
  const rightVec = newForward.clone().cross(upAxis).normalize();
  const roll = deg(Math.atan2(-newUp.dot(rightVec), newUp.dot(rightVec.clone().cross(newForward))));
  return { pos: eye, tgt: addVec(eye, [newForward.x, newForward.y, newForward.z], vecLength), lens: firstPersonLensMm, roll };
};
const sideStart = 7 / 60;
/** 她胸口的临界阻尼平滑（冲激响应 ω²τe^(−ωτ)，往回积 6/ω 秒）：机位、看点都跟它，她冲出去镜头晚一点追上，机位加速度守得住体检 */
const smoothedChest = (s: number, omega: number): V3 => {
  const dt = 1 / 240, n = Math.ceil(6 / omega / dt);
  let sum: V3 = [0, 0, 0], weight = 0;
  for (let i = 0; i <= n; i++) {
    const tau = i * dt, k = omega * omega * tau * Math.exp(-omega * tau);
    sum = addVec(sum, chestAt(Math.max(s - tau, 0)), k);
    weight += k;
  }
  return [sum[0] / weight, sum[1] / weight, sum[2] / weight];
};
/**
 * 侧：从她侧面高处往下拍的中景（用户 12-01「都按你的想法来」；原来离她 62 格的远景里她只占画高 3.5%）。
 * 平拍不行：绕身的环横穿她身子、护盾和光束把她挡住；从高 6 格往下看，环成了套着她的椭圆，底下的岩浆衬出她深色的袍子。
 * 离她 17 格慢推到 15.5 格、32mm，她占画高约 15%，放在左三分之一，法术往右下打向他。
 * 整机只平移不转：她 70 格/秒往后下方一冲，出画约 0.1 秒，镜头再追上。距离、高度、焦距、ω 是 Agent 取的
 */
const sideRig = (s: number): Cam => {
  const anchor = smoothedChest(s, 13);
  const towardSteve = dirBetween(yaBoLunAt(sideStart), S);
  const distance = lerp(17, 15.5, smoothstep01((s - sideStart) / (cameraStart.firstPerson - sideStart)));
  return { pos: addVec(addVec(anchor, perpendicular(towardSteve), distance), atHeight(6)), tgt: addVec(addVec(anchor, towardSteve, 3), atHeight(-1.5)), lens: 32 };
};

/** 镜头表（幕内秒） */
const shotTable: readonly Shot[] = [
  { name: '离杖', start: cameraStart.side, cameraRig: (_progress, sec) => releaseRig(sec) },
  { name: '侧', start: sideStart, cameraRig: (_u, shotSec) => sideRig(sideStart + shotSec) },
  { name: '第一人称', start: cameraStart.firstPerson, cameraRig: (_u, shotSec) => firstPersonRig(cameraStart.firstPerson + shotSec) },
];
export const volleyShots = shotTable;
/** 段内第 sec 秒（幕内秒）的镜头 */
export const volleyShotAt = (sec: number) => pickShot(shotTable, sec, seg.sec);
