// 片尾山顶那颗裂了的泰坦南瓜头：歪着、低着头，下半张脸埋在雪里，三瓣还勉强拢着，眼里最后一点光。
// 自己带一圈积雪：贴着头最高，往外顺着山势一路削下去，底一直伸进山里，从下往上看也不会露出一道平沿。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { tileIndex } from './方块材质.ts';
import { cachedPile } from './泰坦形体.ts';
import { Pile, TitanHead, useTitanMaterials, type TitanInk } from './雪傀儡泰坦.tsx';

/** 雪堆占多大、雪面以下伸多深（格） */
const span = 40, deep = 30, over = 6;
const drift = () =>
  cachedPile('半埋南瓜雪堆', () => {
    const level = (x: number, y: number) => {
      const [dx, dy] = [x + 0.5 - span / 2, y + 0.5 - span / 2];
      // 离头的四壁多远：头是方的，雪沿着方的边堆
      const out = Math.max(Math.abs(dx), Math.abs(dy)) - 8 + 0.35 * Math.min(Math.abs(dx), Math.abs(dy)) / 8;
      const lump = hash2(Math.floor(x / 3), Math.floor(y / 3), 211) * 2.2 - 0.8;
      // 背风面（后、右）堆得高，迎着镜头的前脸矮一截
      const lee = clamp((dx * 0.35 + dy * 0.6) / 10, -0.5, 1.2);
      return Math.round((1.2 + 2.4 * lee + lump - Math.max(0, out - 1.5) * 1.7) * 4) / 4;
    };
    return {
      size: [span, span, deep + over],
      origin: [-span / 2, -span / 2, -deep],
      solid: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < span && y < span && level(x, y) > z - deep,
      height: (x, y, z) => Math.min(1, level(x, y) - (z - deep)),
      look: () => ({ tile: tileIndex.snow, color: [1, 1, 1] }),
      rim: () => false,
    };
  });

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
  /** 埋多深（格，头一共十六格高） */
  sunk?: number;
  /** 要不要自带的雪堆 */
  snow?: boolean;
  ink?: TitanInk;
};

export const HalfBuriedHead: React.FC<HalfBuriedHeadProps> = ({ at, yaw = 0, bow = 12, roll = 12, size = 1, glow = 0, color = '#ffd08a', cracked = 0.45, sunk = 7, snow = true, ink = {} }) => {
  const spot = { k: glow, color };
  const materials = useTitanMaterials({ left: spot, right: spot, mouth: { k: glow * 0.5, color }, crack: { k: glow * 0.45, color } }, undefined);
  const inner = ink.inner ?? 0.34;
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={size} userData={{ ink: { id: ink.id ?? 6, weight: 1, reach: ink.reach ?? 8, unit: 24 } }}>
      {snow && <Pile pile={drift()} material={materials.snow} inner={0.5} />}
      {/* 绕头的中心歪，歪完还在雪窝正中 */}
      <group position={[0, 0, 8 - sunk]} rotation={[rad(bow), rad(roll), 0]}>
        <group position={[0, 0, -8]}>
          <TitanHead materials={materials} cracked={cracked} inner={inner} />
        </group>
      </group>
    </group>
  );
};
