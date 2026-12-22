// 雪傀儡泰坦：49 米高，一格 1 米的方块堆出来的那只小雪傀儡。身子、南瓜、胳膊各按部件合成一两个网格，姿势只动矩阵。
// 自己带描边分组：外框描粗线（一块料按 24 米算，远了线不细），面里的凹凸描细线。外面不要再包 Ink。
// 伤：damage.chest 胸口被削 0～1；damage.broken 右臂连肩没了；cracked > 0 南瓜裂成三瓣，数越大缝越宽，缝里漏 crackGlow 的光。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { rad } from '@engine/core/数学.ts';
import { pumpkinPile } from './南瓜.ts';
import { createBlockMaterial, glowSlots, setGlow, tileIndex, type BlockMaterial, type GlowSpot } from './方块材质.ts';
import type { PileGeometry } from './方块堆.ts';
import type { TitanPose } from './姿势.ts';
import { cachedPile, limbGeometry, rubbleGeometry, trunkGeometry, type LimbName, type TitanDamage } from './泰坦形体.ts';
import { titanMatrices, type ArmMatrices } from './泰坦骨架.ts';
import { SnowCrumbs, type CrumbProps } from './碎雪.tsx';

/** 南瓜三处刻孔的光，左右是它自己的左右；不给就是灭的 */
export type PumpkinGlow = { left?: GlowSpot; right?: GlowSpot; mouth?: GlowSpot; crack?: GlowSpot };
/** 描边：id 是分组号，reach 是远近倍数（演出/受光.ts InkTag） */
export type TitanInk = { id?: number; reach?: number; inner?: number };

export type TitanMaterials = { snow: BlockMaterial; rind: BlockMaterial; wood: BlockMaterial; core: THREE.MeshBasicMaterial };
export const createTitanMaterials = (): TitanMaterials => ({
  snow: createBlockMaterial({ snap: 4, detail: 1, seamColor: '#c3d6f0', seam: 0.6, grain: false }),
  rind: createBlockMaterial({ snap: 1, detail: 1, seamColor: '#b0601a', seam: 0.4, rimLight: 0.12, lift: 0.08, gain: 1.35, hold: 0.45 }),
  wood: createBlockMaterial({ snap: 4, detail: 1, grain: false, seamColor: '#7a4a20', seam: 0.5, rimLight: 0.2, lift: 0.07, gain: 1.15 }),
  core: new THREE.MeshBasicMaterial({ color: '#000000' }),
});
export const useTitanMaterials = (glow: PumpkinGlow, ember: GlowSpot | undefined) => {
  const materials = useMemo(createTitanMaterials, []);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  for (const slot of ['left', 'right', 'mouth', 'crack'] as const) setGlow(materials.rind, glowSlots[slot], glow[slot]);
  setGlow(materials.snow, glowSlots.ember, ember);
  const crack = glow.crack;
  if (crack && crack.k > 0) materials.core.color.set(crack.color).multiplyScalar(crack.k * 5);
  else materials.core.color.set(0, 0, 0);
  return materials;
};

export const Pile: React.FC<{ pile: PileGeometry; material: THREE.Material; matrix?: THREE.Matrix4; inner: number; unit?: number }> = ({ pile, material, matrix, inner, unit = 24 }) => (
  <group {...(matrix ? { matrix, matrixAutoUpdate: false } : {})}>
    {pile.rim.index && pile.rim.index.count > 0 && <mesh geometry={pile.rim} material={material} userData={{ ink: { weight: 1, unit } }} castShadow receiveShadow />}
    {pile.inner.index && pile.inner.index.count > 0 && <mesh geometry={pile.inner} material={material} userData={{ ink: { weight: inner, unit: unit / 3 } }} castShadow receiveShadow />}
  </group>
);

const wholeHead = () => cachedPile('泰坦南瓜', () => pumpkinPile({ ridges: true, depth: 3 }));
const shardPile = (i: 0 | 1 | 2) => cachedPile(`泰坦南瓜瓣${i}`, () => pumpkinPile({ ridges: true, depth: 3, shard: i }));
/** 三瓣各往哪边错开、歪几度（open = 1 时） */
const shardDrift: readonly { shift: V3; turn: V3; pivot: V3 }[] = [
  { shift: [-0.55, 0, -0.1], turn: [0.6, -2.6, 0.6], pivot: [-4, 0, 0] },
  { shift: [0.85, -0.25, 1.15], turn: [-3, 7.5, -3.2], pivot: [4, 0, 9] },
  { shift: [0.75, -0.15, 0], turn: [1.2, 3, 2.4], pivot: [3, 0, 0] },
];
export const shardMatrix = (i: 0 | 1 | 2, open: number) => {
  const { shift, turn, pivot } = shardDrift[i]!;
  return new THREE.Matrix4()
    .makeTranslation(pivot[0] + shift[0] * open, pivot[1] + shift[1] * open, pivot[2] + shift[2] * open)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(turn[0] * open), rad(turn[1] * open), rad(turn[2] * open))))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
};

/** 垫在头底下的一块雪：头歪的时候补上翘起来那边的缝。比南瓜小一圈，平时看不见 */
const neck = () =>
  cachedPile('泰坦脖子', () => ({ size: [12, 12, 4], origin: [-6, -6, -3.4], solid: (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < 12 && y < 12 && z < 4, look: () => ({ tile: tileIndex.snow, color: [1, 1, 1] }) }));

/** 南瓜头（底面中心在原点）。cracked 0 是整颗，大于 0 裂成三瓣 */
export const TitanHead: React.FC<{ materials: TitanMaterials; cracked?: number; inner: number; unit?: number }> = ({ materials, cracked = 0, inner, unit }) =>
  cracked <= 0 ? (
    <Pile pile={wholeHead()} material={materials.rind} inner={inner} {...(unit ? { unit } : {})} />
  ) : (
    <>
      {([0, 1, 2] as const).map((i) => (
        <Pile key={i} pile={shardPile(i)} material={materials.rind} matrix={shardMatrix(i, cracked)} inner={inner} {...(unit ? { unit } : {})} />
      ))}
      <mesh position={[0, 1, 8]} material={materials.core}>
        <boxGeometry args={[8, 6, 8]} />
      </mesh>
    </>
  );

const Limb: React.FC<{ name: LimbName; matrix: THREE.Matrix4; material: THREE.Material; inner: number }> = ({ name, ...rest }) => <Pile pile={limbGeometry(name)} {...rest} />;
const Arm: React.FC<{ arm: ArmMatrices; material: THREE.Material; inner: number }> = ({ arm, material, inner }) => (
  <>
    <Limb name="knot" matrix={arm.shoulder} material={material} inner={inner} />
    <Limb name="arm" matrix={arm.arm} material={material} inner={inner} />
    <Limb name="knot" matrix={arm.elbow} material={material} inner={inner} />
    <Limb name="forearm" matrix={arm.forearm} material={material} inner={inner} />
    <Limb name="palm" matrix={arm.palm} material={material} inner={inner} />
    {arm.fingers.map((f, i) => (
      <React.Fragment key={i}>
        <Limb name="finger" matrix={f.base} material={material} inner={inner} />
        <Limb name="tip" matrix={f.tip} material={material} inner={inner} />
      </React.Fragment>
    ))}
  </>
);

export type TitanProps = {
  /** 脚下中心（场景坐标） */
  at: V3;
  /** 面朝哪（度）：0 朝 −y，90 朝 +x */
  yaw?: number;
  /** 1 = 49 米高 */
  size?: number;
  /** 姿势.ts 的 titanIdle、titanUnleash、titanRaise、titanPush、titanPress、titanHold、titanBrace */
  pose: TitanPose;
  glow?: PumpkinGlow;
  /** 断面、胸口伤口里的余烬 */
  ember?: GlowSpot;
  damage?: TitanDamage;
  cracked?: number;
  /** 碎雪：给全片秒就有 */
  crumbs?: CrumbProps;
  ink?: TitanInk;
};

export const SnowTitan: React.FC<TitanProps> = ({ at, yaw = 0, size = 1, pose, glow = {}, ember, damage = {}, cracked = 0, crumbs, ink = {} }) => {
  const materials = useTitanMaterials(glow, ember);
  const m = titanMatrices({ at, yaw }, pose, size);
  const inner = ink.inner ?? 0.34;
  return (
    <group userData={{ ink: { id: ink.id ?? 6, weight: 1, reach: ink.reach ?? 8, unit: 24 } }}>
      <Pile pile={trunkGeometry('lower')} material={materials.snow} matrix={m.lower} inner={inner} />
      <Pile pile={trunkGeometry('upper', damage)} material={materials.snow} matrix={m.upper} inner={inner} />
      {damage.broken && <Pile pile={rubbleGeometry()} material={materials.snow} matrix={m.upper} inner={inner} />}
      <group matrix={m.head} matrixAutoUpdate={false}>
        {!damage.broken && <Pile pile={neck()} material={materials.snow} inner={inner} />}
        <TitanHead materials={materials} cracked={cracked} inner={inner} />
      </group>
      {m.left && <Arm arm={m.left} material={materials.wood} inner={inner} />}
      {m.right && !damage.broken && <Arm arm={m.right} material={materials.wood} inner={inner} />}
      {crumbs && (
        <group position={at} rotation={[0, 0, rad(yaw)]} scale={size} userData={{ ink: { weight: 0.5, unit: 4 } }}>
          <SnowCrumbs {...crumbs} {...(pose.tilt ? { tilt: pose.tilt } : {})} />
        </group>
      )}
    </group>
  );
};
