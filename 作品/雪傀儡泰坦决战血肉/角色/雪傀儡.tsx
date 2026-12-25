// 小雪傀儡：原版模型和贴图（SnowGolemModel、SnowGolemHeadLayer，1.20.1），南瓜头外面不贴任何东西（用户 12-07）。
// 三节身子像不倒翁一样逐节跟着歪：下身带上身，上身带头，头最后到。姿势用 姿势.ts 的 walkPose、facePose 等。
// 南瓜头按贴图像素堆（南瓜.ts），刻孔真的凹进去两像素、能发光；受伤是南瓜上一道裂纹、上身缺一块。外面照旧包 <Ink id>。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, rad } from '@engine/core/数学.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { pixelBoxes, pixelTexture } from './像素箱.ts';
import { linearHex, pumpkinCells, pumpkinPile } from './南瓜.ts';
import { pixelPile } from './像素堆.ts';
import { createBlockMaterial, glowSlots, setGlow, type GlowSpot } from './方块材质.ts';
import type { PileGeometry } from './方块堆.ts';
import type { GolemPose } from './姿势.ts';
import { cachedPile } from './泰坦形体.ts';

import snowGolem from 'asset:贴图/雪原方块/snow_golem';

const sheet: [number, number] = [64, 64];
const m = 1 / 16;
// 原版三个雪块都缩半像素（CubeDeformation −0.5）。高度从地面量：下身 0～12，上身 11～21，头的转轴在 20
const lowerBox = { at: [0, 0, 6 * m] as V3, size: [11 * m, 11 * m, 11.6 * m] as V3, px: [12, 12, 12] as V3, uv: [0, 36] as [number, number] };
const upperBox = { at: [0, 0, 4.4 * m] as V3, size: [9 * m, 9 * m, 9.6 * m] as V3, px: [10, 10, 10] as V3, uv: [0, 16] as [number, number] };
/** 下身半宽，整只歪倒时绕这条底边翻 */
const foot = 5.5 * m;
const headSize = 10 * m;

/** 南瓜刻孔的光：左右是它自己的左右手边（迎面看时它的左眼在画面右边）；crack 是裂纹里漏的光，不给就照嘴或眼的一半 */
export type PumpkinGlow = { left?: GlowSpot; right?: GlowSpot; mouth?: GlowSpot; crack?: GlowSpot };
export type GolemHurt = {
  /** 南瓜上那道裂纹 */
  crack?: boolean;
  /** 上身右边腰上缺一块 */
  bite?: boolean;
};

export type GolemProps = {
  /** 脚下中心 */
  at: V3;
  /** 面朝哪（度）：0 = 朝 −y（迎着镜头），90 = 朝 +x（往画面右走），180 = 背对镜头 */
  yaw?: number;
  scale?: number;
  pose?: GolemPose;
  /** 生成时枝条从肩关节伸出，1 为原长 */
  armGrowth?: number;
  glow?: PumpkinGlow;
  hurt?: GolemHurt;
  /** 影子里南瓜自己透的暖色 0～0.2，暗场给高一点 */
  lift?: number;
  /** 南瓜本色乘几倍：阳光下推到黄、推到白，同参考片 */
  gain?: number;
  /** 有色灯照上来时南瓜守住橙色几成 0～1 */
  hold?: number;
  /** 跟着头走的东西（坐标原点在南瓜底面中心，米） */
  children?: React.ReactNode;
};

const geometries = () => ({
  lower: pixelBoxes([lowerBox], sheet),
  upper: pixelBoxes([upperBox], sheet),
});
let shared: ReturnType<typeof geometries> | null = null;

/** 雪身贴图上的青、粉杂色并到近白，留着黑扣子和枝条（用户 12-22：放大了像迷彩，参考片是干净的白） */
let cleaned: Png | null = null;
const cleanSkin = (): Png => {
  if (cleaned) return cleaned;
  const image = png(snowGolem);
  const px = new Uint8Array(image.px);
  for (let i = 0; i < px.length; i += 4) {
    const low = Math.min(px[i]!, px[i + 1]!, px[i + 2]!);
    if (px[i + 3]! > 0 && low > 200) for (let c = 0; c < 3; c++) px[i + c] = Math.round(255 - (255 - px[i + c]!) * 0.18);
  }
  return (cleaned = { ...image, px });
};

const snowInside = ['#dfe9f8', '#cfdef4', '#edf3fc'].map(linearHex);
/** 上身右边腰上缺的那一口：从正面和侧面都看得出轮廓少了一块，胳膊根还在 */
const bitten = () =>
  cachedPile('小雪傀儡缺口', () =>
    pixelPile({
      image: cleanSkin(),
      px: upperBox.px,
      uv: upperBox.uv,
      inside: snowInside,
      gone: (x, y, z) => Math.hypot(x + 0.8, (y - 1.5) * 0.8, (z - 2.4) * 1.05) < 4 + (((x * 5 + y * 3 + z * 7) % 4) - 1.5) * 0.5,
    }),
  );
/** 枝条：从肩往外长 11 像素、一像素粗，转轴在肩上；左右共用一根 */
const stick = () => cachedPile('小雪傀儡枝条', () => pixelPile({ image: cleanSkin(), px: [12, 2, 2], uv: [32, 0], gone: () => false, inside: snowInside }));
const stickAt: V3 = [5 * m, 0, -0.5 * m], stickSize: V3 = [(11 * m) / 12, m / 2, m / 2];
const head = (crack: boolean) => cachedPile(`小雪傀儡南瓜${crack}`, () => pumpkinPile({ ridges: false, depth: 2, wound: crack }));

const Solid: React.FC<{ pile: PileGeometry; material: THREE.Material }> = ({ pile, material }) => (
  <>
    <mesh geometry={pile.rim} material={material} castShadow receiveShadow />
    <mesh geometry={pile.inner} material={material} castShadow receiveShadow />
  </>
);

/** 坠落的南瓜和重生后头上的南瓜共用刻孔和裂纹。原点在底面中心，边长 1 米。 */
export const CarvedHead: React.FC<{ cracked: boolean; material: THREE.Material }> = ({ cracked, material }) => (
  <group scale={1 / pumpkinCells}>
    <Solid pile={head(cracked)} material={material} />
  </group>
);

export const SnowGolem: React.FC<GolemProps> = ({ at, yaw = 0, scale = 1, pose = {}, armGrowth = 1, glow = {}, hurt = {}, lift = 0.05, gain = 1.3, hold = 0.35, children }) => {
  const g = (shared ??= geometries());
  const materials = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ map: pixelTexture(cleanSkin()), roughness: 1, alphaTest: 0.5 }),
      stick: createBlockMaterial({ snap: 1, detail: 0, seam: 0, lift, gain: 1.75, hold: Math.max(hold, 0.6) }),
      rind: createBlockMaterial({ snap: 1, detail: 0, seam: 0, lift, gain, hold }),
      snow: createBlockMaterial({ snap: 1, detail: 0, seam: 0 }),
    }),
    [lift, gain, hold],
  );
  useEffect(() => () => Object.values(materials).forEach((x) => x.dispose()), [materials]);
  const spare = glow.mouth ?? glow.left ?? glow.right;
  const crack = glow.crack ?? (hurt.crack && spare ? { ...spare, k: spare.k * 0.5 } : undefined);
  for (const [slot, spot] of [['left', glow.left], ['right', glow.right], ['mouth', glow.mouth], ['crack', crack]] as const) setGlow(materials.rind, glowSlots[slot], spot);

  const roll = pose.roll ?? [0, 0, 0], pitch = pose.pitch ?? [0, 0, 0];
  const [tiltFront, tiltLeft] = pose.tilt ?? [0, 0];
  const pivot: V3 = [Math.sign(tiltLeft) * foot, -Math.sign(tiltFront) * foot, 0];
  const side = Math.tan(rad(roll[0])), ahead = Math.tan(rad(pitch[0]));
  // 垂头时南瓜往前探一个像素，不然雪身的前沿会从嘴洞里顶出来
  const nod = clamp01(pitch[2] / 14);
  const squash = 1 + (pose.squash ?? 0);
  const wide = 1 / Math.sqrt(squash);
  const left = pose.left ?? { raise: -57, swing: 0, fore: 0 }, right = pose.right ?? { raise: -57, swing: 0, fore: 0 };
  return (
    <group position={[at[0], at[1], at[2] + (pose.hop ?? 0) * scale]} rotation={[0, 0, rad(yaw)]} scale={scale}>
      <group position={pivot} rotation={[rad(tiltFront), rad(tiltLeft), 0]}>
        <group position={[-pivot[0], -pivot[1], 0]} scale={[wide, wide, squash]}>
          {/* 下身往哪歪就往哪斜着错开，脚底一直贴地 */}
          <mesh geometry={g.lower} material={materials.body} matrixAutoUpdate={false} matrix={new THREE.Matrix4().set(1, 0, side, 0, 0, 1, -ahead, 0, 0, 0, 1, 0, 0, 0, 0, 1)} castShadow receiveShadow />
          <group position={[side * 11.4 * m, -ahead * 11.4 * m, 11.4 * m]} rotation={[rad(pitch[0]), rad(roll[0]), 0]}>
            <group rotation={[rad(pitch[1]), rad(roll[1]), rad(pose.twist ?? 0), 'ZXY']}>
              {hurt.bite ? (
                <group position={[0, 0, upperBox.at[2] - upperBox.size[2] / 2]} scale={[upperBox.size[0] / upperBox.px[0], upperBox.size[1] / upperBox.px[2], upperBox.size[2] / upperBox.px[1]]}>
                  <Solid pile={bitten()} material={materials.snow} />
                </group>
              ) : (
                <mesh geometry={g.upper} material={materials.body} castShadow receiveShadow />
              )}
              <group position={[4.4 * m, 0, 7.8 * m]} rotation={[rad(-(left.fore ?? 0)), 0, rad(-left.swing)]}>
                <group rotation={[0, rad(-left.raise), 0]} scale={[armGrowth, 1, 1]}>
                  <group position={stickAt} scale={stickSize}>
                    <Solid pile={stick()} material={materials.stick} />
                  </group>
                </group>
              </group>
              <group position={[-4.4 * m, 0, 7.8 * m]} rotation={[rad(-(right.fore ?? 0)), 0, Math.PI + rad(right.swing)]}>
                <group rotation={[0, rad(-right.raise), 0]} scale={[armGrowth, 1, 1]}>
                  <group position={stickAt} scale={stickSize}>
                    <Solid pile={stick()} material={materials.stick} />
                  </group>
                </group>
              </group>
              <group position={[0, -nod * m, 9 * m]} rotation={[rad(pitch[2]), rad(roll[2]), rad(pose.headYaw ?? 0), 'ZXY']}>
                <group position={[0, 0, 0.1 * m]} scale={headSize}>
                  <CarvedHead cracked={!!hurt.crack} material={materials.rind} />
                </group>
                {children}
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
