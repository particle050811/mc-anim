// 片尾山顶那颗裂了的泰坦南瓜头：歪着、低着头，下巴埋在雪里，三瓣还勉强拢着，眼里最后一点光。身边的雪由调用方照地形补（S25 的 雪堆.tsx）。
import React, { useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { Blocks } from '../冰雪/散块.tsx';
import { tiles } from '../冰雪/体素.ts';
import { shardOf } from './南瓜.ts';
import { shardMatrix, TitanHead, useTitanMaterials, type TitanInk } from './雪傀儡泰坦.tsx';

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
  /** 头顶积着雪，前沿挂下来几块 */
  snowy?: boolean;
};

/** 头顶的积雪：跟着裂开的两瓣各歪各的 */
const SnowCap: React.FC<{ cracked: number; id: number }> = ({ cracked, id }) => {
  const parts = useMemo(() => {
    const noise = simplex2(9);
    return ([0, 1, 2] as const).map((shard) => {
      const cells: { at: V3; high: number }[] = [];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        if (shardOf(x, y, 15) !== shard) continue;
        const thick = 1.1 + 1.3 * noise(x * 0.23, y * 0.23) + 0.5 * hash2(x, y, 3);
        if (thick < 0.35) continue;
        const high = thick > 1.5 ? 2 : 1;
        cells.push({ at: [x - 7.5, y - 7.5, 16 + high / 2], high });
        // 前沿挂下来的一两格
        if (y === 0 && noise(x * 0.4, 7) > 0.12) cells.push({ at: [x - 7.5, -8.5, 16 - (high - 0.5) / 2], high: high + 0.5 });
      }
      return { cells, matrix: shardMatrix(shard, cracked) };
    });
  }, [cracked]);
  return (
    <>
      {parts.map(({ cells, matrix }, i) => (
        <group key={i} matrix={matrix} matrixAutoUpdate={false}>
          <Blocks max={Math.max(1, cells.length)} id={id} weight={0.7} reach={6} draw={(pen) => { for (const { at, high } of cells) pen.box(at, [1, 1, high], { tile: tiles.snow, tall: high, whiten: 0.35 }); }} />
        </group>
      ))}
    </>
  );
};

export const HalfBuriedHead: React.FC<HalfBuriedHeadProps> = ({ at, yaw = 0, bow = 16, roll = 13, size = 1, glow = 0, color = '#ffd08a', cracked = 0.6, sunk = 4, ink = {}, snowy = false }) => {
  const spot = { k: glow, color };
  const materials = useTitanMaterials({ left: spot, right: spot, mouth: { k: glow * 0.4, color }, crack: { k: glow * 0.3, color } }, undefined);
  return (
    <group position={at} rotation={[0, 0, rad(yaw)]} scale={size} userData={{ ink: { id: ink.id ?? 6, weight: 1, reach: ink.reach ?? 8, unit: 24 } }}>
      {/* 绕头的中心歪，歪完还在雪窝正中 */}
      <group position={[0, 0, 8 - sunk]} rotation={[rad(bow), rad(roll), 0]}>
        <group position={[0, 0, -8]}>
          <TitanHead materials={materials} cracked={cracked} inner={ink.inner ?? 0.34} />
          {snowy && <SnowCap cracked={cracked} id={27} />}
        </group>
      </group>
    </group>
  );
};
