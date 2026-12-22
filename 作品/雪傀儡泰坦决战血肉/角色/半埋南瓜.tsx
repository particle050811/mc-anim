// 片尾山顶那颗裂了的泰坦南瓜头：歪着、低着头，下巴埋在雪里，三瓣还勉强拢着，眼里最后一点光。身边的雪由调用方照地形补（S25 的 雪堆.tsx）。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { TitanHead, useTitanMaterials, type TitanInk } from './雪傀儡泰坦.tsx';

export type HalfBuriedHeadProps = {
  /** 雪面上、南瓜正下方的点 */
  at: V3;
  /** 脸朝哪（度），0 朝 −y */
  yaw?: number;
  /** 低头多少度：放在山顶、镜头在山下，得低着头脸才朝着镜头 */
  bow?: number;
  /** 往自己左手边歪多少度 */
  roll?: number;
  size?: number;
  /** 眼里的光 0～1 */
  glow?: number;
  color?: string;
  /** 裂缝多宽 0～1 */
  cracked?: number;
  /** 埋多深（格，头一共十六格高，嘴在第三到六格） */
  sunk?: number;
  ink?: TitanInk;
};

export const HalfBuriedHead: React.FC<HalfBuriedHeadProps> = ({ at, yaw = 0, bow = 16, roll = 13, size = 1, glow = 0, color = '#ffd08a', cracked = 0.6, sunk = 4, ink = {} }) => {
  const spot = { k: glow, color };
  const materials = useTitanMaterials({ left: spot, right: spot, mouth: { k: glow * 0.4, color }, crack: { k: glow * 0.3, color } }, undefined);
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={size} userData={{ ink: { id: ink.id ?? 6, weight: 1, reach: ink.reach ?? 8, unit: 24 } }}>
      {/* 绕头的中心歪，歪完还在雪窝正中 */}
      <group position={[0, 0, 8 - sunk]} rotation={[rad(bow), rad(roll), 0]}>
        <group position={[0, 0, -8]}>
          <TitanHead materials={materials} cracked={cracked} inner={ink.inner ?? 0.34} />
        </group>
      </group>
    </group>
  );
};
