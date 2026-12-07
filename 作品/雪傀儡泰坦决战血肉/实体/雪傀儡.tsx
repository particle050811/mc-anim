// 雪傀儡与雪傀儡泰坦（+ 强化雪傀儡）：
// 严格照 Minecraft 1.20.1 SnowGolemModel 比例构建（1 像素 = 1/16 格，总高约 1.875 格；泰坦态按 The Titans Mod 放大 16 倍 ≈ 30 格）。
// 坐标系：脚底原点 (0,0,0)，Z 朝上，正面朝 +Y（yaw 绕 Z 旋转，与全仓约定一致）。
// 支持：
// 1. 原版小雪傀儡（手书 15fps 摇摆走姿、微偏南瓜头、树枝手臂抛雪球、圣洁纯白背光、濒死倒地伸手）；
// 2. 雪傀儡泰坦（30 格巨构、南瓜灯眼缝炽烈冰蓝霜焰、厚雪冰棱肩甲、吸雪暴涨【凝雪巨拳】、终战残破半身崩裂态）；
// 3. 强化雪傀儡（披蓝冰棱甲，支持方块逐层堆叠塑形入场动画）。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { clamp, rad } from '@engine/core/数学.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';

export type SnowGolemPose = {
  loc: [number, number, number];
  /** 绕 Z 轴朝向（度，0 = 朝 +Y，90 = 朝 -X，-90 = 朝 +X） */
  yaw?: number;
  /** 全身前倾角（度，正=前倾） */
  pitch?: number;
  /** 摇摆侧倾角（度，BV1TkhX6VEvz 招牌摇摆走姿！） */
  waddleRoll?: number;
  /** 头部偏转 [pitchDeg, yawDeg, rollDeg] */
  headRot?: [number, number, number];
  /** 左/右臂抬举 [pitchDeg, rollDeg]（正 pitch = 向前抬起） */
  leftArm?: [number, number];
  rightArm?: [number, number];
  /** 上身扭转（度） */
  torsoYaw?: number;
  /** 整体缩放（原版 1.0，雪傀儡泰坦 15.5~16.0） */
  scale?: number;
};

export type SnowGolemProps = {
  pose: SnowGolemPose;
  /** 是否为雪傀儡泰坦形态（带冰蓝霜焰南瓜灯、浮冰棱甲、强自发光霜气） */
  titan?: boolean;
  /** 凝雪巨拳形态强度 0~1（双臂吸附巨量雪块与体素冰棘暴涨） */
  frostFist?: number;
  /** 终战受重创残破程度 0~1（半边雪身崩缺、冰焰明灭欲熄） */
  damage?: number;
  /** 身体圣洁泛光强度（复刻 BV1TkhX6VEvz 孤勇雪傀儡发纯白柔光！） */
  holyGlow?: number;
  /** 受伤红闪 0~1 */
  hurt?: number;
  /** 仅渲染半埋在雪山之巅的裂纹南瓜头（尾声镜 14 用） */
  headOnly?: boolean;
  /** 南瓜灯眼焰亮度倍率 */
  eyeFlame?: number;
};

// 原版雪傀儡精确尺寸（格，1px = 1/16）：
// 底球 12×12×10 px = 0.75 × 0.75 × 0.625，中心 z = 0.3125
// 胸球 10×10×10 px = 0.625 × 0.625 × 0.625，中心 z = 0.9375
// 南瓜头 10×10×10 px = 0.625 立方（略戴在雪球头外 0.66），中心 z = 1.56
const PX = 1 / 16;

export const SnowGolem: React.FC<SnowGolemProps> = ({
  pose,
  titan = false,
  frostFist = 0,
  damage = 0,
  holyGlow = 0.15,
  hurt = 0,
  headOnly = false,
  eyeFlame = 1,
}) => {
  const s = pose.scale ?? (titan ? 15.5 : 1);
  const [hx, hy, hz] = pose.headRot ?? [0, 0, 0];
  const [laPitch, laRoll] = pose.leftArm ?? [0, 26];
  const [raPitch, raRoll] = pose.rightArm ?? [0, -26];

  const mats = useMemo(() => {
    const snowBody = getBlockMaterial('snow', {
      color: hurt > 0.1 ? '#ff9b9b' : '#ffffff',
      emissive: hurt > 0.1 ? '#ff3333' : titan ? '#bfe8ff' : '#e8f5ff',
      emissiveIntensity: hurt > 0.1 ? 0.5 : holyGlow,
      roughness: 0.75,
    });
    const frostArmor = getBlockMaterial('blueIce', {
      color: '#d8f4ff',
      emissive: '#38b6ff',
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const packedIceMat = getBlockMaterial('packedIce', {
      color: '#c8eeff',
      emissive: '#4ec6ff',
      emissiveIntensity: 0.28,
      roughness: 0.38,
    });
    const stickMat = getBlockMaterial('spruceLog', {
      color: '#6e451e',
      emissive: '#261406',
      emissiveIntensity: 0.18,
    });
    const pumpkinSide = getBlockMaterial('pumpkinSide', {
      color: damage > 0.5 ? '#c47b35' : '#ffaa38',
      emissive: titan ? '#553008' : '#7a3b00',
      emissiveIntensity: titan ? 0.25 : 0.32,
    });
    const pumpkinTop = getBlockMaterial('pumpkinTop', {
      color: damage > 0.5 ? '#b37130' : '#f09c30',
      emissive: '#4d2600',
      emissiveIntensity: 0.2,
    });
    const pumpkinFace = getBlockMaterial(titan ? 'jackOLantern' : 'carvedPumpkin', {
      color: titan ? '#ffe09e' : '#ffad3b',
      emissive: titan ? '#4dd8ff' : '#ff8c1a',
      emissiveIntensity: titan ? 0.9 * eyeFlame : 0.45,
    });
    const iceFlameCore = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7cf0ff').multiplyScalar(1.35 * clamp(eyeFlame, 0.05, 2)),
      toneMapped: false,
    });
    const crackMat = new THREE.MeshBasicMaterial({ color: '#1b1116' });
    // 南瓜网格内包一层 rotation={[Math.PI/2, 0, 0]} 回到 Y-up 原生 UV 朝向，使侧面竖纹与雕刻脸 100% 笔直朝 +Y（局部 -Z 面）
    return {
      snowBody,
      frostArmor,
      packedIceMat,
      stickMat,
      pumpkinMaterials: [pumpkinSide, pumpkinSide, pumpkinTop, pumpkinTop, pumpkinSide, pumpkinFace],
      iceFlameCore,
      crackMat,
    };
  }, [titan, holyGlow, hurt, damage, eyeFlame]);

  const headWidth = titan ? 0.72 : 0.66;
  const fistGrow = clamp(frostFist, 0, 1);

  return (
    <group
      position={pose.loc}
      rotation={[rad(pose.pitch ?? 0), rad(pose.waddleRoll ?? 0), rad(pose.yaw ?? 0)]}
      scale={[s, s, s]}
    >
      {!headOnly && (
        <>
          {/* 底部大雪球 */}
          <mesh position={[0, 0, 5 * PX]} castShadow receiveShadow material={mats.snowBody}>
            <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
          </mesh>
          {/* 泰坦底盘厚重凝霜护裙 */}
          {titan && (
            <group position={[0, 0, 5 * PX]}>
              <mesh position={[0, 6.2 * PX, -1.5 * PX]} material={mats.packedIceMat} castShadow>
                <boxGeometry args={[10 * PX, 1.4 * PX, 6 * PX]} />
              </mesh>
              <mesh position={[-6.2 * PX, 0, -1 * PX]} material={mats.frostArmor} castShadow>
                <boxGeometry args={[1.6 * PX, 9 * PX, 7 * PX]} />
              </mesh>
              <mesh position={[6.2 * PX, 0, -1 * PX]} material={mats.frostArmor} castShadow>
                <boxGeometry args={[1.6 * PX, 9 * PX, 7 * PX]} />
              </mesh>
            </group>
          )}
        </>
      )}

      {/* 上半身 + 双臂 + 头 */}
      <group position={[0, 0, headOnly ? 0 : 10 * PX]} rotation={[0, 0, rad(pose.torsoYaw ?? 0)]}>
        {!headOnly && (
          <>
            {/* 胸腹雪球（终战受重创时右肩出现明显雪块缺口） */}
            <mesh position={[damage > 0.4 ? -1.1 * PX : 0, 0, 5 * PX]} castShadow receiveShadow material={mats.snowBody}>
              <boxGeometry args={[(damage > 0.4 ? 8.2 : 10) * PX, 10 * PX, 10 * PX]} />
            </mesh>

            {/* 泰坦形态：凌厉浮冰胸甲与肩刺 */}
            {titan && (
              <group position={[0, 0, 5 * PX]}>
                {/* 胸口冰晶核心徽记 */}
                <mesh position={[0, 5.2 * PX, 0.5 * PX]} material={mats.iceFlameCore}>
                  <boxGeometry args={[3.2 * PX, 0.9 * PX, 3.2 * PX]} />
                </mesh>
                {/* 左右浮冰棱肩甲（高损伤时右侧碎落） */}
                <mesh position={[-5.8 * PX, 0, 3.5 * PX]} rotation={[0, -0.22, 0]} material={mats.frostArmor} castShadow>
                  <boxGeometry args={[3.2 * PX, 8.2 * PX, 3.6 * PX]} />
                </mesh>
                <mesh position={[-6.8 * PX, -1 * PX, 6.2 * PX]} rotation={[0.1, -0.35, 0]} material={mats.packedIceMat} castShadow>
                  <boxGeometry args={[1.6 * PX, 2.2 * PX, 5.2 * PX]} />
                </mesh>
                {damage < 0.55 && (
                  <>
                    <mesh position={[5.8 * PX, 0, 3.5 * PX]} rotation={[0, 0.22, 0]} material={mats.frostArmor} castShadow>
                      <boxGeometry args={[3.2 * PX, 8.2 * PX, 3.6 * PX]} />
                    </mesh>
                    <mesh position={[6.8 * PX, -1 * PX, 6.2 * PX]} rotation={[0.1, 0.35, 0]} material={mats.packedIceMat} castShadow>
                      <boxGeometry args={[1.6 * PX, 2.2 * PX, 5.2 * PX]} />
                    </mesh>
                  </>
                )}
              </group>
            )}

            {/* 左臂（-X 侧） */}
            <group position={[-5.2 * PX, 0, 8.2 * PX]} rotation={[rad(laPitch), rad(laRoll), 0]}>
              <mesh position={[0, 0, -5.5 * PX]} castShadow material={titan ? mats.packedIceMat : mats.stickMat}>
                <boxGeometry args={[(titan ? 2.4 : 1.3) * PX, (titan ? 2.4 : 1.3) * PX, 12 * PX]} />
              </mesh>
              {/* 泰坦凝雪巨拳（吸雪暴涨为粗壮雪块拳头+尖锐体素冰棘！） */}
              {titan && fistGrow > 0.05 && (
                <group position={[0, 0, -11.5 * PX]} scale={[fistGrow, fistGrow, fistGrow]}>
                  <mesh material={mats.snowBody} castShadow>
                    <boxGeometry args={[9.5 * PX, 9.5 * PX, 11 * PX]} />
                  </mesh>
                  <mesh position={[0, 4.8 * PX, -2 * PX]} material={mats.frostArmor}>
                    <boxGeometry args={[6.5 * PX, 2.4 * PX, 7.5 * PX]} />
                  </mesh>
                  <mesh position={[-4.5 * PX, 0, -4 * PX]} material={mats.frostArmor}>
                    <boxGeometry args={[2.5 * PX, 4.5 * PX, 5.5 * PX]} />
                  </mesh>
                  <mesh position={[0, 0, -7.2 * PX]} material={mats.iceFlameCore}>
                    <boxGeometry args={[4.2 * PX, 4.2 * PX, 3.5 * PX]} />
                  </mesh>
                </group>
              )}
            </group>

            {/* 右臂（+X 侧，重伤濒死时半截折断） */}
            <group position={[5.2 * PX, 0, 8.2 * PX]} rotation={[rad(raPitch), rad(raRoll), 0]}>
              <mesh
                position={[0, 0, -(damage > 0.6 ? 3.0 : 5.5) * PX]}
                castShadow
                material={titan ? mats.packedIceMat : mats.stickMat}
              >
                <boxGeometry args={[(titan ? 2.4 : 1.3) * PX, (titan ? 2.4 : 1.3) * PX, (damage > 0.6 ? 6.5 : 12) * PX]} />
              </mesh>
              {titan && fistGrow > 0.05 && damage < 0.6 && (
                <group position={[0, 0, -11.5 * PX]} scale={[fistGrow, fistGrow, fistGrow]}>
                  <mesh material={mats.snowBody} castShadow>
                    <boxGeometry args={[9.5 * PX, 9.5 * PX, 11 * PX]} />
                  </mesh>
                  <mesh position={[0, 4.8 * PX, -2 * PX]} material={mats.frostArmor}>
                    <boxGeometry args={[6.5 * PX, 2.4 * PX, 7.5 * PX]} />
                  </mesh>
                  <mesh position={[4.5 * PX, 0, -4 * PX]} material={mats.frostArmor}>
                    <boxGeometry args={[2.5 * PX, 4.5 * PX, 5.5 * PX]} />
                  </mesh>
                  <mesh position={[0, 0, -7.2 * PX]} material={mats.iceFlameCore}>
                    <boxGeometry args={[4.2 * PX, 4.2 * PX, 3.5 * PX]} />
                  </mesh>
                </group>
              )}
            </group>
          </>
        )}

        {/* 头部（雕刻南瓜 / 泰坦冰焰南瓜灯） */}
        <group
          position={[0, 0, headOnly ? headWidth * 0.42 : 10 * PX + headWidth * 0.48]}
          rotation={[rad(hx), rad(hz), rad(hy)]}
        >
          {/* 绕 X 轴转 +90° 使 BoxGeometry 的 Y 轴对齐场景 Z 朝上，保证原版南瓜竖纹与雕刻微笑脸 100% 端正！ */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow material={mats.pumpkinMaterials}>
            <boxGeometry args={[headWidth, headWidth, headWidth]} />
          </mesh>
          {/* 泰坦冰蓝霜焰双眸（嵌在正面 +Y 眼窝处，自带高强发光触发 Bloom！） */}
          {titan && eyeFlame > 0.04 && (
            <group position={[0, headWidth * 0.506, 0]}>
              <mesh position={[-headWidth * 0.22, 0, headWidth * 0.1]} material={mats.iceFlameCore}>
                <boxGeometry args={[headWidth * 0.18, 0.02, headWidth * 0.14]} />
              </mesh>
              <mesh position={[headWidth * 0.22, 0, headWidth * 0.1]} material={mats.iceFlameCore}>
                <boxGeometry args={[headWidth * 0.18, 0.02, headWidth * 0.14]} />
              </mesh>
              <mesh position={[0, 0, -headWidth * 0.18]} material={mats.iceFlameCore}>
                <boxGeometry args={[headWidth * 0.46, 0.02, headWidth * 0.1]} />
              </mesh>
            </group>
          )}
          {/* 泰坦重伤或尾声半埋雪山时的南瓜头裂纹 */}
          {(damage > 0.4 || headOnly) && (
            <group position={[0, headWidth * 0.51, 0]}>
              <mesh position={[headWidth * 0.12, 0, headWidth * 0.22]} rotation={[0, 0.45, 0]} material={mats.crackMat}>
                <boxGeometry args={[headWidth * 0.05, 0.02, headWidth * 0.42]} />
              </mesh>
              <mesh position={[-headWidth * 0.18, 0, -headWidth * 0.05]} rotation={[0, -0.35, 0]} material={mats.crackMat}>
                <boxGeometry args={[headWidth * 0.04, 0.02, headWidth * 0.35]} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
};

/** 强化雪傀儡（暴雪塑军技能召唤的冰棱护甲雪傀儡，buildProgress 0~1 实现从暴风雪中方块逐层堆叠塑形！） */
export const ReinforcedSnowGolem: React.FC<{
  loc: [number, number, number];
  yaw: number;
  buildProgress: number;
  waddleRoll?: number;
  armRaise?: number;
}> = ({ loc, yaw, buildProgress, waddleRoll = 0, armRaise = 45 }) => {
  const p = clamp(buildProgress, 0, 1);
  if (p <= 0.02) return null;
  const tier1 = clamp(p * 3, 0, 1);
  const tier2 = clamp((p - 0.33) * 3, 0, 1);
  const tier3 = clamp((p - 0.66) * 3, 0, 1);
  const snowMat = getBlockMaterial('snow', { emissive: '#b8ecff', emissiveIntensity: 0.32 });
  const iceMat = getBlockMaterial('blueIce', { emissive: '#52ccff', emissiveIntensity: 0.55 });
  const faceMat = getBlockMaterial('jackOLantern', { emissive: '#58deff', emissiveIntensity: 0.85 });
  const sideMat = getBlockMaterial('pumpkinSide', { color: '#ffae42', emissive: '#663400', emissiveIntensity: 0.25 });
  const topMat = getBlockMaterial('pumpkinTop', { color: '#f09c30', emissive: '#4d2600', emissiveIntensity: 0.2 });
  const pumpkinMats = useMemo(() => [sideMat, sideMat, topMat, topMat, sideMat, faceMat], [sideMat, topMat, faceMat]);

  return (
    <group position={loc} rotation={[0, rad(waddleRoll), rad(yaw)]} scale={[1.35, 1.35, 1.35]}>
      {tier1 > 0 && (
        <mesh position={[0, 0, 5 * PX * tier1]} scale={[1, 1, tier1]} material={snowMat} castShadow>
          <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
        </mesh>
      )}
      {tier2 > 0 && (
        <group position={[0, 0, 10 * PX]}>
          <mesh position={[0, 0, 5 * PX * tier2]} scale={[1, 1, tier2]} material={snowMat} castShadow>
            <boxGeometry args={[10 * PX, 10 * PX, 10 * PX]} />
          </mesh>
          <mesh position={[-6 * PX, 0, 6 * PX]} rotation={[rad(armRaise), rad(20), 0]} material={iceMat}>
            <boxGeometry args={[2 * PX, 2 * PX, 11 * PX]} />
          </mesh>
          <mesh position={[6 * PX, 0, 6 * PX]} rotation={[rad(armRaise), rad(-20), 0]} material={iceMat}>
            <boxGeometry args={[2 * PX, 2 * PX, 11 * PX]} />
          </mesh>
        </group>
      )}
      {tier3 > 0 && (
        <mesh
          position={[0, 0, 20 * PX + 4 * PX * tier3]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[tier3, tier3, tier3]}
          material={pumpkinMats}
          castShadow
        >
          <boxGeometry args={[11 * PX, 11 * PX, 11 * PX]} />
        </mesh>
      )}
    </group>
  );
};
