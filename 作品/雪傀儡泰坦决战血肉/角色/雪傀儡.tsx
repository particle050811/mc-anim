// 雪傀儡：原版模型和贴图（SnowGolemModel、SnowGolemHeadLayer，1.20.1），南瓜头不外贴任何东西（用户 12-07）。小雪傀儡和泰坦是同一只，只差倍数。
// 三节身子像不倒翁一样逐节跟着歪：下身带上身，上身带头，头最后到。枝条手比身子再晚一点。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { png } from '@engine/model/贴图.ts';
import { blockBox, joinTextures, pixelBoxes, pixelTexture } from './像素箱.ts';

import carvedPumpkin from 'asset:贴图/雪原方块/carved_pumpkin';
import pumpkinSide from 'asset:贴图/雪原方块/pumpkin_side';
import pumpkinTop from 'asset:贴图/雪原方块/pumpkin_top';
import snowGolem from 'asset:贴图/雪原方块/snow_golem';

const sheet: [number, number] = [64, 64];
const m = 1 / 16;
// 原版三个雪块都缩半像素（CubeDeformation −0.5）。高度从地面量：下身 0～12，上身 11～21，头的转轴在 20
const parts = {
  lower: () => pixelBoxes([{ at: [0, 0, 6 * m], size: [11 * m, 11 * m, 11.6 * m], px: [12, 12, 12], uv: [0, 36] }], sheet),
  upper: () => pixelBoxes([{ at: [0, 0, 4.4 * m], size: [9 * m, 9 * m, 9.6 * m], px: [10, 10, 10], uv: [0, 16] }], sheet),
  // 枝条：从肩往外长 11 像素，转轴在肩上；左右各建一根，展开图沿长边走
  arm: () => pixelBoxes([{ at: [5 * m, 0, 0], size: [11 * m, 1 * m, 1 * m], px: [12, 2, 2], uv: [32, 0] }], sheet),
  pumpkin: () => blockBox([0, 0, 5.5 * m], [10 * m, 10 * m, 10 * m], [1, 0, 1, 1, 2, 2], 3),
};

export type GolemPose = {
  /** 往自己左右歪（度，正 = 往自己左手边 +x），下身、上身、头各自再歪多少 */
  roll?: readonly [number, number, number];
  /** 前后俯仰（度，正 = 往前倾） */
  pitch?: readonly [number, number, number];
  /** 转头（度，正 = 往自己左边看） */
  headYaw?: number;
  /** 竖向压扁（负）或拉长 */
  squash?: number;
  /** 离地（米，未乘倍数） */
  hop?: number;
  /** 两条枝条：raise 从水平往上抬几度，swing 往前摆几度 */
  left?: { raise: number; swing: number };
  right?: { raise: number; swing: number };
};

export type GolemProps = {
  at: V3;
  /** 面朝哪（度）：0 = 朝 −y（迎着镜头），90 = 朝 +x（往画面右走），180 = 背对镜头 */
  yaw?: number;
  scale?: number;
  pose?: GolemPose;
  /** 不要哪条胳膊（泰坦断臂） */
  hide?: { left?: boolean; right?: boolean; pumpkin?: boolean };
  materials?: { body?: THREE.Material; pumpkin?: THREE.Material };
  children?: React.ReactNode;
};

const resources = () => {
  const body = new THREE.MeshStandardMaterial({ map: pixelTexture(png(snowGolem)), roughness: 1, alphaTest: 0.5 });
  const pumpkin = new THREE.MeshStandardMaterial({ map: pixelTexture(joinTextures([png(carvedPumpkin), png(pumpkinSide), png(pumpkinTop)])), roughness: 1 });
  return { body, pumpkin, lower: parts.lower(), upper: parts.upper(), arm: parts.arm(), head: parts.pumpkin() };
};
let shared: ReturnType<typeof resources> | null = null;

export const SnowGolem: React.FC<GolemProps> = ({ at, yaw = 0, scale = 1, pose = {}, hide = {}, materials = {}, children }) => {
  const r = useMemo(() => (shared ??= resources()), []);
  const roll = pose.roll ?? [0, 0, 0], pitch = pose.pitch ?? [0, 0, 0];
  const squash = 1 + (pose.squash ?? 0);
  const wide = 1 / Math.sqrt(squash);
  const left = pose.left ?? { raise: -32, swing: 0 }, right = pose.right ?? { raise: -32, swing: 0 };
  const body = materials.body ?? r.body, pumpkin = materials.pumpkin ?? r.pumpkin;
  return (
    <group position={[at[0], at[1], at[2] + (pose.hop ?? 0) * scale]} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group scale={[wide, wide, squash]}>
        <group rotation={[rad(pitch[0]), rad(roll[0]), 0]}>
          <mesh geometry={r.lower} material={body} castShadow receiveShadow />
          <group position={[0, 0, 11.4 * m]} rotation={[rad(pitch[1]), rad(roll[1]), 0]}>
            <mesh geometry={r.upper} material={body} castShadow receiveShadow />
            {!hide.left && (
              <group position={[4.2 * m, 0, 7.4 * m]} rotation={[0, 0, rad(-left.swing)]}>
                <mesh geometry={r.arm} material={body} rotation={[0, rad(-left.raise), 0]} castShadow receiveShadow />
              </group>
            )}
            {!hide.right && (
              <group position={[-4.2 * m, 0, 7.4 * m]} rotation={[0, 0, Math.PI + rad(right.swing)]}>
                <mesh geometry={r.arm} material={body} rotation={[0, rad(-right.raise), 0]} castShadow receiveShadow />
              </group>
            )}
            <group position={[0, 0, 9 * m]} rotation={[rad(pitch[2]), rad(roll[2]), rad(pose.headYaw ?? 0), 'ZXY']}>
              {!hide.pumpkin && <mesh geometry={r.head} material={pumpkin} castShadow receiveShadow />}
              {children}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
