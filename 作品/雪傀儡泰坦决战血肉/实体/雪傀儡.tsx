// 雪傀儡与雪傀儡泰坦（+ 强化雪傀儡）：
// 严格照 Minecraft 1.20.1 SnowGolemModel 比例构建（1 像素 = 1/16 格，总高约 1.875 格；泰坦态放大至 ~30 格）。
// 坐标系：脚底原点 (0,0,0)，Z 朝上，正面朝 +Y（yaw 绕 Z 旋转：0 = +Y，90 = -X，-90 = +X，与全仓约定一致）。
// 支持三种形态：
// 1. 原版小雪傀儡（复刻 BV1TkhX6VEvz 手书质感：温润暖光雪体、胸前炭黑纽扣、细腻分杈树枝臂、端正竖纹南瓜头与柔和胸腹圣白柔光）；
// 2. 30 格雪傀儡泰坦（多层浮冰/蓝冰重甲、胸口冰霜符文核心、背部外翘锯齿冰脊与冻雪披风、凝雪巨拳+环绕雪晶与寒气光丝、重伤半身崩缺与山顶半埋破损南瓜头）；
// 3. 强化雪傀儡（暴雪塑军单兵：冰棱护甲与逐层方块堆叠塑形入场）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb } from '@库/特效/命中火花状态.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';

export type SnowGolemPose = {
  loc: [number, number, number];
  /** 绕 Z 轴朝向（度，0 = 朝 +Y，90 = 朝 -X，-90 = 朝 +X） */
  yaw?: number;
  /** 全身前倾角（度，正=前倾） */
  pitch?: number;
  /** 摇摆侧倾角（度，BV1TkhX6VEvz 招牌摇摆走姿） */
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
  /** 是否为雪傀儡泰坦形态（带冰蓝霜焰南瓜灯、多层浮冰/蓝冰重甲、锯齿冰脊） */
  titan?: boolean;
  /** 凝雪巨拳形态强度 0~1（双臂吸附多层雪块与锐利蓝冰指节棘刺、环绕旋转雪晶与寒气光丝） */
  frostFist?: number;
  /** 终战受重创残破程度 0~1（右肩与半侧胸球崩缺、散裂雪块与冰蓝裂纹、残破南瓜头与明灭眼焰） */
  damage?: number;
  /** 身体圣洁泛光强度（复刻 BV1TkhX6VEvz 孤勇雪傀儡胸腹柔和纯白圣辉） */
  holyGlow?: number;
  /** 受伤红闪 0~1 */
  hurt?: number;
  /** 仅渲染半埋在雪山之巅的裂纹破损南瓜头（尾声镜 14 用） */
  headOnly?: boolean;
  /** 南瓜灯眼焰亮度倍率 */
  eyeFlame?: number;
  /** 可选场景时钟（秒），用于驱动凝雪巨拳环绕雪晶螺旋旋转与重伤眼焰微弱脉动 */
  sec?: number;
};

// 原版雪傀儡精确尺寸（格，1px = 1/16）：
// 底球 12×12×10 px，胸球 10×10×10 px，雕刻南瓜头 10×10×10 px（略套在雪头外）
const PX = 1 / 16;

const ICE_CORE_RGB = hexRgb('#d8fbff');
const ICE_MID_RGB = hexRgb('#64dcff');
const HOLY_RGB = hexRgb('#f2faff');

// 重伤右肩崩缺处散裂剥离的雪块残渣（确定性分布）
const SHATTER_CHUNKS: readonly {
  pos: V3;
  rot: V3;
  size: V3;
  isIce: boolean;
  minDmg: number;
}[] = [
  { pos: [4.2 * PX, 2.2 * PX, 7.6 * PX], rot: [0.35, -0.45, 0.2], size: [2.1 * PX, 2.2 * PX, 2.0 * PX], isIce: false, minDmg: 0.35 },
  { pos: [5.4 * PX, -1.6 * PX, 6.2 * PX], rot: [-0.28, 0.52, -0.3], size: [1.8 * PX, 2.0 * PX, 2.4 * PX], isIce: false, minDmg: 0.4 },
  { pos: [3.6 * PX, -3.4 * PX, 4.1 * PX], rot: [0.42, 0.25, 0.4], size: [2.2 * PX, 1.9 * PX, 2.1 * PX], isIce: false, minDmg: 0.45 },
  { pos: [6.0 * PX, 0.8 * PX, 3.0 * PX], rot: [-0.5, -0.3, 0.6], size: [1.5 * PX, 1.5 * PX, 1.8 * PX], isIce: false, minDmg: 0.5 },
  { pos: [4.8 * PX, 3.5 * PX, 1.8 * PX], rot: [0.22, 0.65, -0.25], size: [1.9 * PX, 1.6 * PX, 1.6 * PX], isIce: false, minDmg: 0.55 },
  { pos: [6.5 * PX, -2.5 * PX, 8.6 * PX], rot: [0.6, -0.4, 0.5], size: [1.4 * PX, 1.7 * PX, 1.4 * PX], isIce: false, minDmg: 0.6 },
];

// 凝雪巨拳（单侧，仅第四幕挥拳砸核时短暂显现）：以纯白厚重积雪巨拳为主体，仅指节边缘点缀克制冰霜棱角，杜绝花哨青蓝塑料块
const FrostFistAssembly: React.FC<{
  side: -1 | 1;
  grow: number;
  worldScale: number;
  sec: number;
  snowMat: THREE.Material;
  frostArmor: THREE.Material;
  packedIceMat: THREE.Material;
  iceFlameCore: THREE.Material;
}> = ({ side, grow, worldScale, sec, snowMat, packedIceMat }) => {
  const auraGlows = useMemo(() => {
    const out: Glow[] = [];
    const streakCount = 8;
    const widthWorld = clamp(0.08 * (worldScale / 15.5), 0.02, 0.12) * grow;
    for (let i = 0; i < streakCount; i++) {
      const f = i / streakCount;
      const baseAng = f * Math.PI * 2 + sec * (3.2 + (i % 3) * 0.5) * side;
      const r0 = (5.6 + (i % 2) * 1.1) * PX;
      const z0 = (2.5 - f * 9.5) * PX;
      const a: V3 = [Math.cos(baseAng) * r0, Math.sin(baseAng) * r0, z0];
      const b: V3 = [Math.cos(baseAng + 0.65 * side) * (r0 + 0.6 * PX), Math.sin(baseAng + 0.65 * side) * (r0 + 0.6 * PX), z0 - 2.2 * PX];
      out.push(new Glow(a, b, widthWorld, i % 2 === 0 ? HOLY_RGB : ICE_CORE_RGB, 0.48 * grow, 0.5, 0.15));
    }
    return out;
  }, [side, grow, worldScale, sec]);

  return (
    <group position={[0, 0, -11.2 * PX]} scale={[grow, grow, grow]}>
      {/* 凝雪重拳主体：纯白棱角厚雪块叠加（干练厚重，绝不挂满花哨蓝冰刺） */}
      <mesh position={[0, 0, -0.8 * PX]} material={snowMat} castShadow receiveShadow>
        <boxGeometry args={[8.8 * PX, 8.8 * PX, 9.6 * PX]} />
      </mesh>
      <mesh position={[side * 1.0 * PX, 0.9 * PX, -2.2 * PX]} material={snowMat} castShadow>
        <boxGeometry args={[7.4 * PX, 7.6 * PX, 7.2 * PX]} />
      </mesh>
      {/* 拳锋薄层结霜压雪棱面 */}
      <mesh position={[0, 0, -6.0 * PX]} material={packedIceMat} castShadow>
        <boxGeometry args={[6.4 * PX, 6.4 * PX, 2.0 * PX]} />
      </mesh>
      <GlowQuads items={auraGlows} nearFade={[2.2, 4.8]} />
    </group>
  );
};

export const SnowGolem: React.FC<SnowGolemProps> = ({
  pose,
  titan = false,
  frostFist = 0,
  damage = 0,
  holyGlow = 0.15,
  hurt = 0,
  headOnly = false,
  eyeFlame = 1,
  sec = 0,
}) => {
  const s = pose.scale ?? (titan ? 15.5 : 1);
  const [hx, hy, hz] = pose.headRot ?? [0, 0, 0];
  const [laPitch, laRoll] = pose.leftArm ?? [0, 26];
  const [raPitch, raRoll] = pose.rightArm ?? [0, -26];
  const dmg = clamp(damage, 0, 1);
  const fistGrow = clamp(frostFist, 0, 1);

  // 重伤或尾声山顶半埋时，冰蓝眼焰带有微弱欲熄的呼吸闪烁（连续函数无随机跳变）
  const emberFlicker =
    dmg > 0.45 || headOnly
      ? 0.72 + 0.28 * Math.sin(sec * 11.5) * Math.cos(sec * 4.3 + 0.7)
      : 0.94 + 0.06 * Math.sin(sec * 5.2);
  const effectiveFlame = clamp(eyeFlame * emberFlicker, 0, 2.4);

  // 动态自发光材质按组件实例创建并正确 dispose，防止多实例互相篡改或显存泄漏
  const dynMats = useMemo(
    () => ({
      iceFlameCore: new THREE.MeshBasicMaterial({ color: '#7cf0ff', toneMapped: false }),
      emberDim: new THREE.MeshBasicMaterial({ color: '#389dff', toneMapped: false }),
      holyHalo: new THREE.MeshBasicMaterial({
        color: '#eef9ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
      crackInner: new THREE.MeshStandardMaterial({ color: '#140c14', roughness: 0.96, metalness: 0 }),
      iceCrackGlow: new THREE.MeshBasicMaterial({ color: '#58d4ff', transparent: true, opacity: 0.85, toneMapped: false }),
      buttonMat: new THREE.MeshStandardMaterial({ color: '#241e26', roughness: 0.88, metalness: 0.05 }),
      stemMat: new THREE.MeshStandardMaterial({ color: '#465824', roughness: 0.85, metalness: 0.02 }),
      darkRuneFrame: new THREE.MeshStandardMaterial({ color: '#122944', emissive: '#0c2745', emissiveIntensity: 0.35, roughness: 0.42, metalness: 0.18 }),
    }),
    [],
  );

  useEffect(
    () => () => {
      Object.values(dynMats).forEach((m) => m.dispose());
    },
    [dynMats],
  );

  // 逐帧更新动态自发光强度
  const flameGain = 1.28 * clamp(effectiveFlame, 0.04, 2.2);
  dynMats.iceFlameCore.color.set('#7ef2ff').multiplyScalar(flameGain);
  dynMats.emberDim.color.set('#3ca8ff').multiplyScalar(0.75 * clamp(effectiveFlame, 0.02, 1.8));
  dynMats.iceCrackGlow.color.set('#5cd8ff').multiplyScalar(0.85 + 0.55 * clamp(effectiveFlame, 0.1, 1.5));
  dynMats.holyHalo.opacity = titan ? clamp(holyGlow * 0.16, 0, 0.2) : clamp((holyGlow - 0.14) * 0.42, 0, 0.32);

  // 共享缓存材质（按档位离散量化避免材质缓存膨胀）
  const hurtBucket = hurt > 0.1 ? Math.round(clamp(hurt, 0, 1) * 4) / 4 : 0;
  const holyBucket = Math.round(clamp(holyGlow, 0, 1.2) * 10) / 10;
  const dmgBucket = dmg > 0.55 ? 2 : dmg > 0.3 ? 1 : 0;

  const mats = useMemo(() => {
    // 原版小雪傀儡保持温润微暖雪质（不过曝死白），泰坦带清冽冷白高质感
    const snowBody = getBlockMaterial('snow', {
      color: hurtBucket > 0 ? '#ff9d9d' : titan ? '#f4fbff' : '#f7f9fc',
      emissive: hurtBucket > 0 ? '#ff3838' : titan ? '#a8e2ff' : '#f0f7ff',
      emissiveIntensity: hurtBucket > 0 ? 0.48 * hurtBucket : titan ? clamp(holyBucket * 0.72, 0.18, 0.65) : clamp(holyBucket * 0.82, 0.08, 0.56),
      roughness: titan ? 0.76 : 0.84,
    });
    const frostArmor = getBlockMaterial('blueIce', {
      color: '#ccf1ff',
      emissive: '#2fb0ff',
      emissiveIntensity: 0.46,
      roughness: 0.28,
    });
    const packedIceMat = getBlockMaterial('packedIce', {
      color: '#d6f2ff',
      emissive: '#42b8f5',
      emissiveIntensity: 0.26,
      roughness: 0.36,
    });
    const powderSnowMat = getBlockMaterial('powderSnow', {
      color: '#eef8ff',
      emissive: '#b6e2ff',
      emissiveIntensity: 0.22,
      roughness: 0.9,
    });
    // 复刻 BV1TkhX6VEvz f_03.jpg 温润金棕树枝臂
    const stickMat = getBlockMaterial('spruceLog', {
      color: '#b87d34',
      emissive: '#4a2908',
      emissiveIntensity: 0.24,
      roughness: 0.82,
    });
    // 温润侧面阳光金橙南瓜质感（受损时略焦暗）
    const pumpkinSide = getBlockMaterial('pumpkinSide', {
      color: dmgBucket >= 2 ? '#b86c2c' : dmgBucket === 1 ? '#dc8932' : '#ffb83c',
      emissive: titan ? '#5e3208' : '#8a4606',
      emissiveIntensity: titan ? 0.24 : 0.34,
      roughness: 0.74,
    });
    const pumpkinTop = getBlockMaterial('pumpkinTop', {
      color: dmgBucket >= 2 ? '#a46026' : '#f2a434',
      emissive: '#582c04',
      emissiveIntensity: 0.22,
      roughness: 0.78,
    });
    // 正面南瓜皮始终保持温暖焦橙色雕刻南瓜本底，绝不给整张脸加青白自发光导致脸部过曝糊白；
    // 泰坦冰蓝霜焰双眸与锯齿口缝由独立内嵌发光条（iceFlameCore/emberDim）精准呈现，反差锐利！
    const pumpkinFace = getBlockMaterial('carvedPumpkin', {
      color: dmgBucket >= 2 ? '#b86c2c' : dmgBucket === 1 ? '#dc8932' : '#f5a638',
      emissive: titan ? '#522604' : '#783b05',
      emissiveIntensity: titan ? 0.22 : 0.3,
      roughness: 0.74,
    });
    return {
      snowBody,
      frostArmor,
      packedIceMat,
      powderSnowMat,
      stickMat,
      pumpkinMaterials: [pumpkinSide, pumpkinSide, pumpkinTop, pumpkinTop, pumpkinSide, pumpkinFace],
    };
  }, [titan, holyBucket, hurtBucket, dmgBucket]);

  // 小雪傀儡圣洁胸腹辉光（不写深度，绝不被漫画描边误框）
  const bodyGlows = useMemo(() => {
    const out: Glow[] = [];
    if (!headOnly && !titan && holyGlow > 0.22) {
      const k = clamp((holyGlow - 0.2) / 0.5, 0, 1);
      // 胸腹部柔和纯白圣辉（复刻 BV1TkhX6VEvz f_11.jpg 背影发纯白柔光）
      out.push(new Glow([0, 0, 13.5 * PX], undefined, 0.62 * s, HOLY_RGB, 0.22 * k, 0.45, 0.05));
      out.push(new Glow([0, 0, 8.5 * PX], undefined, 0.52 * s, HOLY_RGB, 0.14 * k, 0.3, 0.05));
    }
    return out;
  }, [headOnly, titan, holyGlow, s]);

  // 残破眼眶微弱上飘的冰蓝余烬微粒（挂在头部组内，严格随 headRot 贴合眼眶）
  const headEmberGlows = useMemo(() => {
    const out: Glow[] = [];
    if ((dmg > 0.36 || headOnly) && effectiveFlame > 0.04) {
      const headW = titan ? 0.74 : 0.66;
      for (let i = 0; i < 6; i++) {
        const u = (((sec * 0.75 + i * 0.19) % 1) + 1) % 1;
        const ex = (i % 2 === 0 ? -0.18 : 0.18) * headW + Math.sin(sec * 2.4 + i * 2.1) * 0.08 * headW;
        const ey = headW * 0.52 + u * 0.16 * headW;
        const ez = 0.08 * headW + u * 0.62 * headW;
        const alpha = Math.sin(u * Math.PI) * 0.58 * clamp(effectiveFlame, 0, 1.4);
        out.push(new Glow([ex, ey, ez], undefined, clamp(0.065 * s, 0.04, 0.45), ICE_MID_RGB, alpha, 0.75, 0.1));
      }
    }
    return out;
  }, [dmg, headOnly, effectiveFlame, titan, s, sec]);

  const headWidth = titan ? 0.74 : 0.66;
  const heavyChestDmg = dmg > 0.35;
  const brokenRightArm = dmg > 0.58;
  const headCracked = dmg > 0.36 || headOnly;

  return (
    <group
      position={pose.loc}
      rotation={[rad(pose.pitch ?? 0), rad(pose.waddleRoll ?? 0), rad(pose.yaw ?? 0)]}
      scale={[s, s, s]}
    >
      {!headOnly && (
        <>
          {/* 底部大雪球（12×12×10 px）：忠实还原泰坦模组纯白雪傀儡泰坦干净廓形，绝不在身上乱挂杂乱青冰裙甲！ */}
          <mesh position={[0, 0, 5 * PX]} castShadow receiveShadow material={mats.snowBody}>
            <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
          </mesh>
        </>
      )}

      {/* 上半身 + 双臂 + 头 */}
      <group position={[0, 0, headOnly ? 0 : 10 * PX]} rotation={[0, 0, rad(pose.torsoYaw ?? 0)]}>
        {!headOnly && (
          <>
            {/* 胸腹雪球：常规完整 10×10×10 px；终战重伤时右肩与半侧胸球阶梯崩缺，裸露冰蓝裂纹与散裂雪块 */}
            {!heavyChestDmg ? (
              <mesh position={[0, 0, 5 * PX]} castShadow receiveShadow material={mats.snowBody}>
                <boxGeometry args={[10 * PX, 10 * PX, 10 * PX]} />
              </mesh>
            ) : (
              <group position={[0, 0, 5 * PX]}>
                {/* 残存左半主胸球 */}
                <mesh position={[-1.6 * PX, 0, 0]} castShadow receiveShadow material={mats.snowBody}>
                  <boxGeometry args={[6.8 * PX, 10 * PX, 10 * PX]} />
                </mesh>
                {/* 右下尚存阶梯雪腹 */}
                <mesh position={[2.8 * PX, -0.3 * PX, -2.6 * PX]} castShadow receiveShadow material={mats.snowBody}>
                  <boxGeometry args={[3.8 * PX, 8.8 * PX, 4.6 * PX]} />
                </mesh>
                {/* 锯齿崩缺裸露的暗冷剖面与冰蓝裂纹脉络 */}
                <mesh position={[2.1 * PX, 0.2 * PX, 1.8 * PX]} material={dynMats.crackInner}>
                  <boxGeometry args={[1.2 * PX, 7.6 * PX, 5.4 * PX]} />
                </mesh>
                <mesh position={[2.4 * PX, 1.4 * PX, 2.2 * PX]} rotation={[0.45, 0, 0.15]} material={dynMats.iceCrackGlow}>
                  <boxGeometry args={[0.9 * PX, 0.55 * PX, 4.6 * PX]} />
                </mesh>
                <mesh position={[2.3 * PX, -1.8 * PX, 1.0 * PX]} rotation={[-0.38, 0, -0.2]} material={dynMats.iceCrackGlow}>
                  <boxGeometry args={[0.85 * PX, 0.5 * PX, 3.8 * PX]} />
                </mesh>
                {/* 右侧崩裂悬散的雪块与冰渣 */}
                {SHATTER_CHUNKS.filter((c) => dmg >= c.minDmg).map((c, idx) => (
                  <mesh
                    key={`shat-${idx}`}
                    position={[c.pos[0], c.pos[1], c.pos[2] - 5 * PX]}
                    rotation={c.rot}
                    material={c.isIce ? mats.frostArmor : mats.snowBody}
                    castShadow
                  >
                    <boxGeometry args={c.size} />
                  </mesh>
                ))}
              </group>
            )}

            {/* 胸前 3 颗经典原版竖排炭黑纽扣（小雪傀儡与泰坦形态均保留纯正原版雪傀儡气质，绝不在胸背乱贴青冰盔甲刺！） */}
            <group position={[0, 0, 5 * PX]}>
              {[2.6, 0, -2.6].map((bz, i) => (
                <mesh key={`btn-${i}`} position={[0, 5.08 * PX, bz * PX]} material={dynMats.buttonMat}>
                  <boxGeometry args={[1.1 * PX, 0.35 * PX, 1.1 * PX]} />
                </mesh>
              ))}
              {!titan && holyGlow > 0.18 && (
                <mesh position={[0, 0, -0.4 * PX]} material={dynMats.holyHalo}>
                  <boxGeometry args={[10.8 * PX, 10.8 * PX, 10.6 * PX]} />
                </mesh>
              )}
            </group>

            {/* 左臂（-X 侧）：忠实还原原版与泰坦模组经典木质树枝手臂（不挂蓝冰筒甲），仅第四幕挥拳时末端凝出纯白凝雪巨拳 */}
            <group position={[-4.95 * PX, 0, 8.25 * PX]} rotation={[rad(laPitch), rad(laRoll), 0]}>
              <mesh position={[0.4 * PX, 0, -0.3 * PX]} material={mats.stickMat}>
                <boxGeometry args={[1.4 * PX, 1.4 * PX, 1.4 * PX]} />
              </mesh>
              <mesh position={[0, 0, -5.6 * PX]} castShadow material={mats.stickMat}>
                <boxGeometry args={[1.25 * PX, 1.25 * PX, 11.4 * PX]} />
              </mesh>
              <mesh position={[-0.75 * PX, 0.35 * PX, -9.8 * PX]} rotation={[0.22, 0.55, 0]} material={mats.stickMat}>
                <boxGeometry args={[0.7 * PX, 0.7 * PX, 2.8 * PX]} />
              </mesh>
              <mesh position={[0.55 * PX, -0.45 * PX, -10.4 * PX]} rotation={[-0.35, -0.42, 0]} material={mats.stickMat}>
                <boxGeometry args={[0.65 * PX, 0.65 * PX, 2.4 * PX]} />
              </mesh>
              {titan && fistGrow > 0.05 && (
                <FrostFistAssembly
                  side={-1}
                  grow={fistGrow}
                  worldScale={s}
                  sec={sec}
                  snowMat={mats.snowBody}
                  frostArmor={mats.frostArmor}
                  packedIceMat={mats.packedIceMat}
                  iceFlameCore={dynMats.iceFlameCore}
                />
              )}
            </group>

            {/* 右臂（+X 侧，重伤濒死时半截折断露断枝） */}
            <group position={[4.95 * PX, 0, 8.25 * PX]} rotation={[rad(raPitch), rad(raRoll), 0]}>
              <mesh position={[-0.4 * PX, 0, -0.3 * PX]} material={mats.stickMat}>
                <boxGeometry args={[1.4 * PX, 1.4 * PX, 1.4 * PX]} />
              </mesh>
              <mesh position={[0, 0, -(titan && brokenRightArm ? 2.9 : 5.6) * PX]} castShadow material={mats.stickMat}>
                <boxGeometry args={[1.25 * PX, 1.25 * PX, (titan && brokenRightArm ? 5.8 : 11.4) * PX]} />
              </mesh>
              {!(titan && brokenRightArm) && (
                <>
                  <mesh position={[0.75 * PX, 0.35 * PX, -9.8 * PX]} rotation={[0.22, -0.55, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.7 * PX, 0.7 * PX, 2.8 * PX]} />
                  </mesh>
                  <mesh position={[-0.55 * PX, -0.45 * PX, -10.4 * PX]} rotation={[-0.35, 0.42, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.65 * PX, 0.65 * PX, 2.4 * PX]} />
                  </mesh>
                  {titan && fistGrow > 0.05 && (
                    <FrostFistAssembly
                      side={1}
                      grow={fistGrow}
                      worldScale={s}
                      sec={sec}
                      snowMat={mats.snowBody}
                      frostArmor={mats.frostArmor}
                      packedIceMat={mats.packedIceMat}
                      iceFlameCore={dynMats.iceFlameCore}
                    />
                  )}
                </>
              )}
            </group>
          </>
        )}

        {/* 头部（端正竖纹雕刻南瓜 / 泰坦冰焰南瓜灯 / 山顶半埋残破南瓜头） */}
        <group
          position={[0, 0, headOnly ? headWidth * 0.4 : 10 * PX + headWidth * 0.48]}
          rotation={[rad(hx), rad(hz), rad(hy)]}
        >
          {/* 绕 X 轴转 +90° 使 BoxGeometry 的 Y 轴对齐场景 Z 朝上，保证原版南瓜竖纹与雕刻脸 100% 笔直朝 +Y */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow material={mats.pumpkinMaterials}>
            <boxGeometry args={[headWidth, headWidth, headWidth]} />
          </mesh>

          {/* 顶部精致小瓜蒂（微倾，增加手书轮廓灵气；重伤半埋时半折） */}
          <mesh
            position={[0, -0.02 * headWidth, headWidth * (headCracked ? 0.54 : 0.56)]}
            rotation={[0.14, headCracked ? 0.36 : 0.12, 0]}
            material={dynMats.stemMat}
            castShadow
          >
            <boxGeometry args={[headWidth * 0.15, headWidth * 0.15, headWidth * (headCracked ? 0.13 : 0.2)]} />
          </mesh>

          {/* 头顶保持原版南瓜干净廓形与小瓜蒂，绝不额外乱插蓝色冰刺角！ */}

          {/* 泰坦冰蓝霜焰双眸与锯齿口缝（嵌在正面 +Y 眼窝处，自带高强自发光触发 Bloom） */}
          {titan && effectiveFlame > 0.03 && (
            <group position={[0, headWidth * 0.506, 0]}>
              {/* 左眼炽亮霜焰 */}
              <mesh position={[-headWidth * 0.21, 0, headWidth * 0.11]} material={dynMats.iceFlameCore}>
                <boxGeometry args={[headWidth * 0.19, 0.022, headWidth * 0.14]} />
              </mesh>
              {/* 右眼（重伤破口时偏暗并呈裂焰） */}
              <mesh position={[headWidth * 0.21, 0, headWidth * 0.11]} material={headCracked ? dynMats.emberDim : dynMats.iceFlameCore}>
                <boxGeometry args={[headWidth * (headCracked ? 0.14 : 0.19), 0.022, headWidth * (headCracked ? 0.1 : 0.14)]} />
              </mesh>
              {/* 鼻隙微光 */}
              <mesh position={[0, 0, -headWidth * 0.03]} material={dynMats.emberDim}>
                <boxGeometry args={[headWidth * 0.08, 0.018, headWidth * 0.08]} />
              </mesh>
              {/* 锯齿微笑口部多段冰焰 */}
              <mesh position={[0, 0, -headWidth * 0.2]} material={headCracked ? dynMats.emberDim : dynMats.iceFlameCore}>
                <boxGeometry args={[headWidth * 0.44, 0.02, headWidth * 0.095]} />
              </mesh>
              <mesh position={[-headWidth * 0.24, 0, -headWidth * 0.15]} material={dynMats.emberDim}>
                <boxGeometry args={[headWidth * 0.1, 0.02, headWidth * 0.08]} />
              </mesh>
              <mesh position={[headWidth * 0.24, 0, -headWidth * 0.15]} material={dynMats.emberDim}>
                <boxGeometry args={[headWidth * 0.1, 0.02, headWidth * 0.08]} />
              </mesh>
            </group>
          )}

          {/* 重伤/山顶半埋残破南瓜头：克制贴面的锯齿缺角 + 细锐暗裂纹 + 内部微弱冰蓝余烬（避免粗黑条悬浮糊脸） */}
          {headCracked && (
            <group>
              {/* 右上角利落体素缺角（紧贴瓜壳表层不穿脸） */}
              <mesh position={[headWidth * 0.38, headWidth * 0.39, headWidth * 0.38]} material={dynMats.crackInner}>
                <boxGeometry args={[headWidth * 0.26, headWidth * 0.24, headWidth * 0.26]} />
              </mesh>
              {/* 破口边缘微翘断裂南瓜皮小茬 */}
              <mesh position={[headWidth * 0.22, headWidth * 0.495, headWidth * 0.43]} rotation={[-0.3, 0.2, 0.18]} material={mats.pumpkinMaterials[0]!}>
                <boxGeometry args={[headWidth * 0.11, headWidth * 0.04, headWidth * 0.12]} />
              </mesh>
              {effectiveFlame > 0.04 && (
                <mesh position={[headWidth * 0.33, headWidth * 0.43, headWidth * 0.33]} material={dynMats.iceCrackGlow}>
                  <boxGeometry args={[headWidth * 0.08, headWidth * 0.08, headWidth * 0.08]} />
                </mesh>
              )}
              {/* 正面紧贴表皮的细锐分叉裂纹 */}
              <group position={[0, headWidth * 0.503, 0]}>
                <mesh position={[headWidth * 0.16, 0, headWidth * 0.22]} rotation={[0, 0.52, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.028, 0.012, headWidth * 0.34]} />
                </mesh>
                <mesh position={[headWidth * 0.04, 0, headWidth * 0.04]} rotation={[0, -0.35, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.022, 0.012, headWidth * 0.26]} />
                </mesh>
                <mesh position={[-headWidth * 0.18, 0, -headWidth * 0.08]} rotation={[0, -0.44, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.024, 0.012, headWidth * 0.28]} />
                </mesh>
                <mesh position={[-headWidth * 0.26, 0, headWidth * 0.24]} rotation={[0, 0.65, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.02, 0.012, headWidth * 0.2]} />
                </mesh>
              </group>
              {/* 左侧颊部侧面细裂口 */}
              <mesh position={[-headWidth * 0.503, headWidth * 0.12, headWidth * 0.05]} rotation={[0.42, 0, 0]} material={dynMats.crackInner}>
                <boxGeometry args={[0.012, headWidth * 0.026, headWidth * 0.34]} />
              </mesh>
            </group>
          )}

          {/* headOnly 山顶半埋电影叙事雪堆包边：阶梯状新雪半掩瓜底 + 碎裂南瓜片与晶莹残冰 */}
          {headOnly && (
            <group position={[0, 0, -headWidth * 0.36]}>
              <mesh position={[0, headWidth * 0.12, -headWidth * 0.08]} material={mats.powderSnowMat} receiveShadow>
                <boxGeometry args={[headWidth * 1.55, headWidth * 1.48, headWidth * 0.42]} />
              </mesh>
              <mesh position={[-headWidth * 0.48, headWidth * 0.34, headWidth * 0.08]} rotation={[0.12, -0.18, 0.2]} material={mats.snowBody} receiveShadow>
                <boxGeometry args={[headWidth * 0.62, headWidth * 0.56, headWidth * 0.38]} />
              </mesh>
              <mesh position={[headWidth * 0.54, -headWidth * 0.22, headWidth * 0.12]} rotation={[-0.14, 0.22, -0.15]} material={mats.snowBody} receiveShadow>
                <boxGeometry args={[headWidth * 0.58, headWidth * 0.64, headWidth * 0.42]} />
              </mesh>
              {/* 瓜旁散落的半埋冰晶碴与崩落小南瓜碎片 */}
              <mesh position={[headWidth * 0.72, headWidth * 0.48, headWidth * 0.06]} rotation={[0.4, 0.3, -0.5]} material={mats.frostArmor}>
                <boxGeometry args={[headWidth * 0.2, headWidth * 0.22, headWidth * 0.28]} />
              </mesh>
              <mesh position={[headWidth * 0.62, headWidth * 0.58, headWidth * 0.02]} rotation={[0.6, -0.35, 0.2]} material={mats.pumpkinMaterials[0]!}>
                <boxGeometry args={[headWidth * 0.22, headWidth * 0.16, headWidth * 0.09]} />
              </mesh>
            </group>
          )}
          {headEmberGlows.length > 0 && <GlowQuads items={headEmberGlows} nearFade={[1.2, 2.8]} />}
        </group>
      </group>

      {bodyGlows.length > 0 && <GlowQuads items={bodyGlows} nearFade={[1.2, 2.8]} />}
    </group>
  );
};

export type ReinforcedSnowGolemProps = {
  loc: [number, number, number];
  yaw: number;
  buildProgress: number;
  waddleRoll?: number;
  armRaise?: number;
  sec?: number;
};

/** 暴雪塑军召唤雪傀儡（保持经典干净原版纯白雪球 + 竖纹南瓜头 + 树枝臂轮廓，不挂杂乱蓝冰护甲） */
export const ReinforcedSnowGolem: React.FC<ReinforcedSnowGolemProps> = ({
  loc,
  yaw,
  buildProgress,
  waddleRoll = 0,
  armRaise = 45,
  sec = 0,
}) => {
  const p = clamp(buildProgress, 0, 1);
  const snowMat = getBlockMaterial('snow', { color: '#f6fbff', emissive: '#cdeeff', emissiveIntensity: 0.28 });
  const stickMat = getBlockMaterial('spruceLog', { color: '#b47a32', emissive: '#422406', emissiveIntensity: 0.22, roughness: 0.82 });
  const faceMat = getBlockMaterial('carvedPumpkin', { color: '#f6a838', emissive: '#6a3204', emissiveIntensity: 0.28 });
  const sideMat = getBlockMaterial('pumpkinSide', { color: '#ffae42', emissive: '#663400', emissiveIntensity: 0.24 });
  const topMat = getBlockMaterial('pumpkinTop', { color: '#f09c30', emissive: '#4d2600', emissiveIntensity: 0.2 });
  const pumpkinMats = useMemo(() => [sideMat, sideMat, topMat, topMat, sideMat, faceMat], [sideMat, topMat, faceMat]);

  if (p <= 0.02) return null;

  const tier1 = smoothstep(0, 0.36, p);
  const tier2 = smoothstep(0.28, 0.7, p);
  const tier3 = smoothstep(0.62, 1.0, p);
  const dropOffset1 = (1 - tier1) * 0.45;
  const dropOffset2 = (1 - tier2) * 0.65;
  const dropOffset3 = (1 - tier3) * 0.75;
  const spinBuild = (1 - tier2) * Math.PI * 0.8 + Math.sin(sec * 6) * 0.02;

  return (
    <group position={loc} rotation={[0, rad(waddleRoll), rad(yaw)]} scale={[1.38, 1.38, 1.38]}>
      {tier1 > 0.01 && (
        <group position={[0, 0, dropOffset1]} scale={[lerp(0.65, 1, tier1), lerp(0.65, 1, tier1), tier1]}>
          <mesh position={[0, 0, 5 * PX]} material={snowMat} castShadow receiveShadow>
            <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
          </mesh>
        </group>
      )}
      {tier2 > 0.01 && (
        <group position={[0, 0, 10 * PX + dropOffset2]} rotation={[0, 0, spinBuild]} scale={[lerp(0.7, 1, tier2), lerp(0.7, 1, tier2), tier2]}>
          <mesh position={[0, 0, 5 * PX]} material={snowMat} castShadow receiveShadow>
            <boxGeometry args={[10 * PX, 10 * PX, 10 * PX]} />
          </mesh>
          <group position={[-5.1 * PX, 0, 7.6 * PX]} rotation={[rad(armRaise), rad(22), 0]}>
            <mesh position={[0, 0, -5.2 * PX]} material={stickMat} castShadow>
              <boxGeometry args={[1.25 * PX, 1.25 * PX, 11 * PX]} />
            </mesh>
          </group>
          <group position={[5.1 * PX, 0, 7.6 * PX]} rotation={[rad(armRaise), rad(-22), 0]}>
            <mesh position={[0, 0, -5.2 * PX]} material={stickMat} castShadow>
              <boxGeometry args={[1.25 * PX, 1.25 * PX, 11 * PX]} />
            </mesh>
          </group>
        </group>
      )}
      {tier3 > 0.01 && (
        <group position={[0, 0, 20 * PX + 5.2 * PX * tier3 + dropOffset3]} scale={[tier3, tier3, tier3]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={pumpkinMats} castShadow receiveShadow>
            <boxGeometry args={[10.8 * PX, 10.8 * PX, 10.8 * PX]} />
          </mesh>
        </group>
      )}
    </group>
  );
};
