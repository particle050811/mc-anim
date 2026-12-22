// 片尾山顶那颗裂了的泰坦南瓜头：歪着，下巴埋进雪里，三瓣还勉强拢着，眼里最后一点光。自己带一圈积雪，压在雪山顶上接得住。
import React from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { tileIndex } from './方块材质.ts';
import { cachedPile } from './泰坦形体.ts';
import { Pile, TitanHead, useTitanMaterials, type TitanInk } from './雪傀儡泰坦.tsx';

/** 雪堆多大（格）：中间高、四周化进山里，南瓜前脸那边扒开一点露出嘴 */
const span = 32, tall = 8;
const drift = () =>
  cachedPile('半埋南瓜雪堆', () => {
    const level = (x: number, y: number) => {
      const [dx, dy] = [x + 0.5 - span / 2, y + 0.5 - span / 2];
      const r = Math.hypot(dx * 0.92, dy);
      const lump = hash2(Math.floor(x / 4), Math.floor(y / 4), 211) * 1.6;
      // 背风面（后、右）堆得高，迎着镜头的前脸矮一截
      const lee = clamp((dx * 0.35 + dy * 0.6) / 10, -0.6, 1);
      return Math.max(0, Math.round((6.4 + 2.2 * lee + lump - Math.max(0, r - 7) * 0.85) * 4) / 4);
    };
    return {
      size: [span, span, tall + 3],
      origin: [-span / 2, -span / 2, -3.5],
      solid: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < span && y < span && level(x, y) > z,
      height: (x, y, z) => Math.min(1, level(x, y) - z),
      look: () => ({ tile: tileIndex.snow, color: [1, 1, 1] }),
      rim: () => false,
    };
  });

export type HalfBuriedHeadProps = {
  /** 雪面上、南瓜正下方的点 */
  at: V3;
  /** 脸朝哪（度），0 朝 −y */
  yaw?: number;
  size?: number;
  /** 眼里的光 0～1 */
  glow?: number;
  color?: string;
  /** 裂缝多宽 0～1 */
  cracked?: number;
  /** 埋多深（米，按 1 倍大小） */
  sunk?: number;
  /** 要不要自带的雪堆 */
  snow?: boolean;
  ink?: TitanInk;
};

export const HalfBuriedHead: React.FC<HalfBuriedHeadProps> = ({ at, yaw = 0, size = 1, glow = 0, color = '#ffd08a', cracked = 0.45, sunk = 4, snow = true, ink = {} }) => {
  const spot = { k: glow, color };
  const materials = useTitanMaterials({ left: spot, right: spot, mouth: { k: glow * 0.5, color }, crack: { k: glow * 0.45, color } }, undefined);
  const inner = ink.inner ?? 0.34;
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={size} userData={{ ink: { id: ink.id ?? 6, weight: 1, reach: ink.reach ?? 8, unit: 24 } }}>
      {snow && <Pile pile={drift()} material={materials.snow} inner={0.5} />}
      <group position={[0, 0.5, -sunk + 0.5]} rotation={[rad(-9), rad(17), 0]}>
        <TitanHead materials={materials} cracked={cracked} inner={inner} />
      </group>
    </group>
  );
};
