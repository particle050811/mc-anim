// 雪傀儡与雪傀儡泰坦（+ 强化雪傀儡）：
// 严格照 Minecraft 1.20.1 SnowGolemModel 比例构建（1 像素 = 1/16 格，总高约 1.875 格；泰坦态放大至 ~30 格）。
// 坐标系：脚底原点 (0,0,0)，Z 朝上，正面朝 +Y（yaw 绕 Z 旋转：0 = +Y，90 = -X，-90 = +X，与全仓约定一致）。
// 支持三种形态：
// 1. 原版小雪傀儡（复刻 BV1TkhX6VEvz 手书质感：温润暖光雪体、胸前炭黑纽扣、细腻分杈树枝臂、端正竖纹南瓜头与柔和胸腹圣白柔光）；
// 2. 30 格雪傀儡泰坦（多层浮冰/蓝冰重甲、胸口冰霜符文核心、背部外翘锯齿冰脊与冻雪披风、凝雪巨拳+环绕雪晶与寒气光丝、重伤半身崩缺与山顶半埋破损南瓜头）；
// 3. 强化雪傀儡（暴雪塑军单兵：冰棱护甲与逐层方块堆叠塑形入场）。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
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
const ICE_EDGE_RGB = hexRgb('#269bff');
const HOLY_RGB = hexRgb('#f2faff');

type OrbitCrystal = {
  ang0: number;
  radius: number;
  zOff: number;
  speed: number;
  size: [number, number, number];
  tilt: [number, number, number];
  isIce: boolean;
};

// 凝雪巨拳周围确定性螺旋轨道雪晶碎片（12 颗，纯种子生成）
const FIST_CRYSTALS: readonly OrbitCrystal[] = (() => {
  const rng = mulberry32(20261207);
  return Array.from({ length: 12 }, (_, i) => ({
    ang0: (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.28,
    radius: (6.4 + rng() * 3.6) * PX,
    zOff: (-5.5 - rng() * 11.5) * PX,
    speed: 2.2 + rng() * 2.4,
    size: [(0.9 + rng() * 0.8) * PX, (0.9 + rng() * 0.8) * PX, (1.4 + rng() * 1.4) * PX],
    tilt: [rng() * Math.PI, rng() * Math.PI, rng() * Math.PI],
    isIce: i % 3 !== 0,
  }));
})();

// 重伤右肩崩缺处散裂剥离的雪块残渣（确定性分布）
const SHATTER_CHUNKS: readonly {
  pos: V3;
  rot: V3;
  size: V3;
  isIce: boolean;
  minDmg: number;
}[] = [
  { pos: [4.2 * PX, 2.2 * PX, 7.6 * PX], rot: [0.35, -0.45, 0.2], size: [2.1 * PX, 2.2 * PX, 2.0 * PX], isIce: false, minDmg: 0.35 },
  { pos: [5.4 * PX, -1.6 * PX, 6.2 * PX], rot: [-0.28, 0.52, -0.3], size: [1.8 * PX, 2.0 * PX, 2.4 * PX], isIce: true, minDmg: 0.4 },
  { pos: [3.6 * PX, -3.4 * PX, 4.1 * PX], rot: [0.42, 0.25, 0.4], size: [2.2 * PX, 1.9 * PX, 2.1 * PX], isIce: false, minDmg: 0.45 },
  { pos: [6.0 * PX, 0.8 * PX, 3.0 * PX], rot: [-0.5, -0.3, 0.6], size: [1.5 * PX, 1.5 * PX, 1.8 * PX], isIce: false, minDmg: 0.5 },
  { pos: [4.8 * PX, 3.5 * PX, 1.8 * PX], rot: [0.22, 0.65, -0.25], size: [1.9 * PX, 1.6 * PX, 1.6 * PX], isIce: true, minDmg: 0.55 },
  { pos: [6.5 * PX, -2.5 * PX, 8.6 * PX], rot: [0.6, -0.4, 0.5], size: [1.4 * PX, 1.7 * PX, 1.4 * PX], isIce: false, minDmg: 0.6 },
];

// 背部外翘锯齿冰脊翼刺定义（左右镜像各 4 根，从肩背向上外展成极具威慑力的冰山轮廓）
const BACK_SPINES: readonly {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  w: number;
  d: number;
  h: number;
}[] = [
  { x: 3.1, y: -5.4, z: 8.8, rotX: -0.58, rotY: 0.28, rotZ: -0.18, w: 1.8, d: 2.0, h: 6.4 },
  { x: 4.5, y: -5.0, z: 6.4, rotX: -0.68, rotY: 0.42, rotZ: -0.22, w: 1.6, d: 1.8, h: 5.5 },
  { x: 3.6, y: -5.3, z: 3.6, rotX: -0.78, rotY: 0.34, rotZ: -0.14, w: 1.5, d: 1.7, h: 4.6 },
  { x: 2.2, y: -5.5, z: 1.2, rotX: -0.84, rotY: 0.2, rotZ: -0.1, w: 1.4, d: 1.5, h: 3.8 },
];

/** 凝雪巨拳（单侧）：多层棱角雪块 + 6 根外凸蓝冰指节/倒钩棘刺 + 环绕旋转雪晶 + GlowQuads 寒气光丝 */
const FrostFistAssembly: React.FC<{
  side: -1 | 1;
  grow: number;
  worldScale: number;
  sec: number;
  snowMat: THREE.Material;
  frostArmor: THREE.Material;
  packedIceMat: THREE.Material;
  iceFlameCore: THREE.Material;
}> = ({ side, grow, worldScale, sec, snowMat, frostArmor, packedIceMat, iceFlameCore }) => {
  // 拳锋环绕的螺旋寒气光丝：GlowQuads 线宽按世界空间（格）计算，不随父级 scale 缩放
  const auraGlows = useMemo(() => {
    const out: Glow[] = [];
    const streakCount = 14;
    const widthWorld = clamp(0.11 * (worldScale / 15.5), 0.02, 0.16) * grow;
    for (let i = 0; i < streakCount; i++) {
      const f = i / streakCount;
      const baseAng = f * Math.PI * 2 + sec * (3.4 + (i % 3) * 0.65) * side;
      const arcSpan = 0.72 + (i % 4) * 0.12;
      const r0 = (5.4 + (i % 3) * 1.45) * PX;
      const r1 = r0 + 0.9 * PX;
      const z0 = (3.8 - f * 12.2) * PX;
      const z1 = z0 - 2.6 * PX;
      const a: V3 = [Math.cos(baseAng) * r0, Math.sin(baseAng) * r0, z0];
      const b: V3 = [Math.cos(baseAng + arcSpan * side) * r1, Math.sin(baseAng + arcSpan * side) * r1, z1];
      const col = i % 3 === 0 ? ICE_CORE_RGB : i % 2 === 0 ? ICE_MID_RGB : ICE_EDGE_RGB;
      out.push(new Glow(a, b, widthWorld, col, (0.55 + 0.3 * (i % 2)) * grow, i % 3 === 0 ? 0.8 : 0.35, 0.15));
    }
    // 拳锋冰核爆发微辉
    out.push(new Glow([0, 0, -7.8 * PX], undefined, clamp(0.95 * (worldScale / 15.5), 0.12, 1.3) * grow, ICE_MID_RGB, 0.42 * grow, 0.55, 0.2));
    return out;
  }, [side, grow, worldScale, sec]);

  return (
    <group position={[0, 0, -11.4 * PX]} scale={[grow, grow, grow]}>
      {/* 腕部阶梯冰锁环（衔接前臂与巨拳） */}
      <mesh position={[0, 0, 5.4 * PX]} material={packedIceMat} castShadow>
        <boxGeometry args={[6.8 * PX, 6.8 * PX, 2.4 * PX]} />
      </mesh>
      <mesh position={[0, 0, 3.8 * PX]} material={frostArmor} castShadow>
        <boxGeometry args={[8.2 * PX, 8.2 * PX, 2.2 * PX]} />
      </mesh>

      {/* 多层立体棱角雪块拳身（主核 + 错位叠咬拳壳，杜绝单一死板正方体） */}
      <mesh position={[0, 0, -1.2 * PX]} material={snowMat} castShadow receiveShadow>
        <boxGeometry args={[9.4 * PX, 9.4 * PX, 10.6 * PX]} />
      </mesh>
      <mesh position={[side * 1.4 * PX, 1.2 * PX, -2.6 * PX]} rotation={[0.06, side * 0.08, 0.04]} material={snowMat} castShadow>
        <boxGeometry args={[8.4 * PX, 8.6 * PX, 8.2 * PX]} />
      </mesh>
      <mesh position={[-side * 1.1 * PX, -1.1 * PX, -0.4 * PX]} rotation={[-0.05, -side * 0.06, 0]} material={packedIceMat} castShadow>
        <boxGeometry args={[8.2 * PX, 7.6 * PX, 7.4 * PX]} />
      </mesh>
      {/* 拳背厚重浮冰装甲板 */}
      <mesh position={[0, 4.9 * PX, -1.8 * PX]} rotation={[0.14, 0, 0]} material={frostArmor} castShadow>
        <boxGeometry args={[7.4 * PX, 2.2 * PX, 8.0 * PX]} />
      </mesh>
      <mesh position={[side * 4.8 * PX, 0.4 * PX, -2.4 * PX]} rotation={[0, side * 0.16, 0]} material={frostArmor} castShadow>
        <boxGeometry args={[2.3 * PX, 6.4 * PX, 7.2 * PX]} />
      </mesh>

      {/* 外凸锐利蓝冰指节棘刺（4 根正面指节撞角 + 2 根侧边斜刺冰刃） */}
      {[-2.8, -0.95, 0.95, 2.8].map((kx, idx) => {
        const len = idx === 1 || idx === 2 ? 4.8 : 3.7;
        return (
          <group key={`knuckle-${idx}`} position={[kx * PX, 2.6 * PX, (-6.2 - (idx === 1 || idx === 2 ? 0.6 : 0)) * PX]}>
            <mesh rotation={[0.26, 0, 0]} material={frostArmor} castShadow>
              <boxGeometry args={[1.55 * PX, 1.9 * PX, len * PX]} />
            </mesh>
            <mesh position={[0, 0.35 * PX, -len * 0.48 * PX]} rotation={[0.26, 0, 0]} material={iceFlameCore}>
              <boxGeometry args={[0.85 * PX, 1.05 * PX, len * 0.55 * PX]} />
            </mesh>
          </group>
        );
      })}
      {/* 外侧斜翘蓝冰肘刃 */}
      <mesh position={[side * 5.6 * PX, -0.8 * PX, 1.2 * PX]} rotation={[0.32, side * 0.52, 0]} material={frostArmor} castShadow>
        <boxGeometry args={[1.6 * PX, 2.2 * PX, 5.4 * PX]} />
      </mesh>
      <mesh position={[side * 6.0 * PX, 1.8 * PX, -3.6 * PX]} rotation={[-0.25, side * 0.44, 0]} material={packedIceMat} castShadow>
        <boxGeometry args={[1.4 * PX, 1.8 * PX, 4.4 * PX]} />
      </mesh>

      {/* 拳锋底部冲击冰核晶簇 */}
      <mesh position={[0, 0, -7.2 * PX]} material={iceFlameCore}>
        <boxGeometry args={[4.4 * PX, 4.4 * PX, 3.0 * PX]} />
      </mesh>
      <mesh position={[0, 0, -8.8 * PX]} rotation={[0, 0, Math.PI / 4]} material={frostArmor}>
        <boxGeometry args={[2.8 * PX, 2.8 * PX, 2.4 * PX]} />
      </mesh>

      {/* 环绕拳锋螺旋旋转的 12 颗微型雪晶碎片 */}
      {FIST_CRYSTALS.map((c, idx) => {
        const ang = c.ang0 + sec * c.speed * side;
        const bob = Math.sin(sec * 4.5 + idx) * 0.55 * PX;
        return (
          <mesh
            key={`fc-${idx}`}
            position={[Math.cos(ang) * c.radius, Math.sin(ang) * c.radius, c.zOff + 4 * PX + bob]}
            rotation={[c.tilt[0] + sec * 2.2, c.tilt[1] + sec * 1.8, c.tilt[2] + ang]}
            material={c.isIce ? frostArmor : snowMat}
          >
            <boxGeometry args={c.size} />
          </mesh>
        );
      })}

      {/* 环绕拳锋的 GlowQuads 冰蓝寒气光丝 */}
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
  const flameBucket = Math.round(clamp(effectiveFlame, 0, 2) * 5) / 5;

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
    const pumpkinFace = getBlockMaterial(titan ? 'jackOLantern' : 'carvedPumpkin', {
      color: titan ? '#ffe2a6' : '#ffb43b',
      emissive: titan ? '#4ad4ff' : '#ff941f',
      emissiveIntensity: titan ? 0.78 * clamp(flameBucket, 0.05, 1.8) : 0.46,
      roughness: 0.72,
    });
    return {
      snowBody,
      frostArmor,
      packedIceMat,
      powderSnowMat,
      stickMat,
      pumpkinMaterials: [pumpkinSide, pumpkinSide, pumpkinTop, pumpkinTop, pumpkinSide, pumpkinFace],
    };
  }, [titan, holyBucket, hurtBucket, dmgBucket, flameBucket]);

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
  const lostRightShoulder = dmg > 0.52;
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
          {/* 底部大雪球（12×12×10 px） */}
          <mesh position={[0, 0, 5 * PX]} castShadow receiveShadow material={mats.snowBody}>
            <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
          </mesh>
          {/* 泰坦底盘：多层阶梯冰霜重甲护裙 + 冰蓝霜脉底沿 */}
          {titan && (
            <group position={[0, 0, 5 * PX]}>
              {/* 正面三段阶梯浮冰前裙甲 */}
              <mesh position={[0, 6.2 * PX, -1.2 * PX]} material={mats.packedIceMat} castShadow>
                <boxGeometry args={[10.8 * PX, 1.4 * PX, 6.6 * PX]} />
              </mesh>
              <mesh position={[0, 6.8 * PX, -2.0 * PX]} material={mats.frostArmor} castShadow>
                <boxGeometry args={[4.4 * PX, 1.1 * PX, 6.2 * PX]} />
              </mesh>
              <mesh position={[0, 7.1 * PX, -4.4 * PX]} material={dynMats.iceFlameCore}>
                <boxGeometry args={[1.6 * PX, 0.7 * PX, 2.2 * PX]} />
              </mesh>
              {/* 左侧宽厚斜倾双层冰胯甲 */}
              <mesh position={[-6.3 * PX, 0, -0.8 * PX]} rotation={[0, 0.1, 0]} material={mats.frostArmor} castShadow>
                <boxGeometry args={[1.8 * PX, 9.6 * PX, 7.4 * PX]} />
              </mesh>
              <mesh position={[-7.1 * PX, -0.5 * PX, -1.8 * PX]} rotation={[0, 0.18, 0]} material={mats.packedIceMat} castShadow>
                <boxGeometry args={[1.2 * PX, 6.4 * PX, 5.2 * PX]} />
              </mesh>
              {/* 右侧冰胯甲（高伤时残破大半） */}
              {dmg < 0.72 && (
                <>
                  <mesh position={[6.3 * PX, 0, -0.8 * PX]} rotation={[0, -0.1, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[1.8 * PX, 9.6 * PX, 7.4 * PX]} />
                  </mesh>
                  <mesh position={[7.1 * PX, -0.5 * PX, -1.8 * PX]} rotation={[0, -0.18, 0]} material={mats.packedIceMat} castShadow>
                    <boxGeometry args={[1.2 * PX, 6.4 * PX, 5.2 * PX]} />
                  </mesh>
                </>
              )}
              {/* 背面阶梯厚雪尾裙与外翘冻雪披风下摆 */}
              <mesh position={[0, -6.3 * PX, -1.2 * PX]} rotation={[-0.12, 0, 0]} material={mats.packedIceMat} castShadow>
                <boxGeometry args={[10.4 * PX, 1.5 * PX, 7.4 * PX]} />
              </mesh>
              {[-3.4, 0, 3.4].map((cx, i) => (
                <mesh
                  key={`skirt-cape-${i}`}
                  position={[cx * PX, (-7.1 - (i === 1 ? 0.4 : 0)) * PX, -1.6 * PX]}
                  rotation={[-0.26, 0, 0]}
                  material={i === 1 ? mats.frostArmor : mats.powderSnowMat}
                  castShadow
                >
                  <boxGeometry args={[(i === 1 ? 3.2 : 2.5) * PX, 1.0 * PX, (i === 1 ? 8.2 : 6.6) * PX]} />
                </mesh>
              ))}
            </group>
          )}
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

            {/* 原版小雪傀儡专属细节：胸前 3 颗竖排炭黑纽扣 + 柔和圣白辉光内衬（不写深度不误触发黑描边） */}
            {!titan && (
              <group position={[0, 0, 5 * PX]}>
                {[2.6, 0, -2.6].map((bz, i) => (
                  <mesh key={`btn-${i}`} position={[0, 5.08 * PX, bz * PX]} material={dynMats.buttonMat}>
                    <boxGeometry args={[1.1 * PX, 0.35 * PX, 1.1 * PX]} />
                  </mesh>
                ))}
                {holyGlow > 0.18 && (
                  <mesh position={[0, 0, -0.4 * PX]} material={dynMats.holyHalo}>
                    <boxGeometry args={[10.8 * PX, 10.8 * PX, 10.6 * PX]} />
                  </mesh>
                )}
              </group>
            )}

            {/* 泰坦形态：精致多层冰霜重胸甲 + 冰霜符文核心 + 双侧阶梯蓝冰肩甲 + 背部外翘锯齿冰脊与披风！ */}
            {titan && (
              <group position={[0, 0, 5 * PX]}>
                {/* 多层胸甲护板（上下浮冰护胸 + 锁骨冰领） */}
                <mesh position={[heavyChestDmg ? -1.4 * PX : 0, 5.1 * PX, 2.8 * PX]} rotation={[-0.14, 0, 0]} material={mats.packedIceMat} castShadow>
                  <boxGeometry args={[(heavyChestDmg ? 6.8 : 9.4) * PX, 1.3 * PX, 3.2 * PX]} />
                </mesh>
                <mesh position={[heavyChestDmg ? -1.2 * PX : 0, 5.0 * PX, -2.7 * PX]} rotation={[0.12, 0, 0]} material={mats.frostArmor} castShadow>
                  <boxGeometry args={[(heavyChestDmg ? 7.0 : 8.8) * PX, 1.2 * PX, 2.8 * PX]} />
                </mesh>
                {/* 锁骨厚重冰晶高领 */}
                <mesh position={[0, 3.6 * PX, 4.9 * PX]} rotation={[-0.25, 0, 0]} material={mats.frostArmor} castShadow>
                  <boxGeometry args={[8.4 * PX, 2.0 * PX, 1.8 * PX]} />
                </mesh>

                {/* 胸口冰霜符文核心（暗冰八角外框 + 蓝冰十字星芒 + 发光冰核棱晶 + 肋部导能符文条） */}
                <group position={[0, 5.28 * PX, 0.2 * PX]}>
                  <mesh material={dynMats.darkRuneFrame}>
                    <boxGeometry args={[4.4 * PX, 0.8 * PX, 4.4 * PX]} />
                  </mesh>
                  <mesh position={[0, 0.18 * PX, 0]} rotation={[0, Math.PI / 4, 0]} material={mats.frostArmor}>
                    <boxGeometry args={[3.4 * PX, 0.9 * PX, 3.4 * PX]} />
                  </mesh>
                  <mesh position={[0, 0.34 * PX, 0]} material={dynMats.iceFlameCore}>
                    <boxGeometry args={[1.4 * PX, 0.8 * PX, 3.6 * PX]} />
                  </mesh>
                  <mesh position={[0, 0.34 * PX, 0]} material={dynMats.iceFlameCore}>
                    <boxGeometry args={[3.6 * PX, 0.8 * PX, 1.4 * PX]} />
                  </mesh>
                  <mesh position={[0, 0.48 * PX, 0]} rotation={[0, Math.PI / 4, 0]} material={dynMats.iceFlameCore}>
                    <boxGeometry args={[1.8 * PX, 0.7 * PX, 1.8 * PX]} />
                  </mesh>
                  {/* 左侧护肋导能冰纹 */}
                  <mesh position={[-3.4 * PX, -0.1 * PX, 0.9 * PX]} rotation={[0, 0.12, 0]} material={dynMats.emberDim}>
                    <boxGeometry args={[2.4 * PX, 0.5 * PX, 0.55 * PX]} />
                  </mesh>
                  <mesh position={[-3.2 * PX, -0.1 * PX, -0.9 * PX]} rotation={[0, 0.12, 0]} material={dynMats.emberDim}>
                    <boxGeometry args={[2.1 * PX, 0.5 * PX, 0.55 * PX]} />
                  </mesh>
                  {!heavyChestDmg && (
                    <>
                      <mesh position={[3.4 * PX, -0.1 * PX, 0.9 * PX]} rotation={[0, -0.12, 0]} material={dynMats.emberDim}>
                        <boxGeometry args={[2.4 * PX, 0.5 * PX, 0.55 * PX]} />
                      </mesh>
                      <mesh position={[3.2 * PX, -0.1 * PX, -0.9 * PX]} rotation={[0, -0.12, 0]} material={dynMats.emberDim}>
                        <boxGeometry args={[2.1 * PX, 0.5 * PX, 0.55 * PX]} />
                      </mesh>
                    </>
                  )}
                </group>

                {/* 左侧多层阶梯蓝冰/浮冰重肩甲 + 3 根锯齿肩棘 */}
                <group position={[-5.9 * PX, 0, 3.4 * PX]}>
                  <mesh rotation={[0, -0.22, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[3.4 * PX, 8.8 * PX, 3.8 * PX]} />
                  </mesh>
                  <mesh position={[-1.0 * PX, 0, 1.8 * PX]} rotation={[0, -0.32, 0]} material={mats.packedIceMat} castShadow>
                    <boxGeometry args={[2.6 * PX, 7.2 * PX, 2.2 * PX]} />
                  </mesh>
                  <mesh position={[-1.4 * PX, 2.2 * PX, 3.8 * PX]} rotation={[0.18, -0.42, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[1.4 * PX, 1.8 * PX, 4.6 * PX]} />
                  </mesh>
                  <mesh position={[-1.8 * PX, -0.2 * PX, 4.4 * PX]} rotation={[0.04, -0.48, 0]} material={mats.packedIceMat} castShadow>
                    <boxGeometry args={[1.6 * PX, 2.1 * PX, 5.8 * PX]} />
                  </mesh>
                  <mesh position={[-1.3 * PX, -2.4 * PX, 3.4 * PX]} rotation={[-0.2, -0.38, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[1.3 * PX, 1.7 * PX, 4.2 * PX]} />
                  </mesh>
                </group>

                {/* 右侧多层阶梯重肩甲（重伤时崩碎，只剩残留冰茬） */}
                {!lostRightShoulder ? (
                  <group position={[5.9 * PX, 0, 3.4 * PX]}>
                    <mesh rotation={[0, 0.22, 0]} material={mats.frostArmor} castShadow>
                      <boxGeometry args={[3.4 * PX, 8.8 * PX, 3.8 * PX]} />
                    </mesh>
                    <mesh position={[1.0 * PX, 0, 1.8 * PX]} rotation={[0, 0.32, 0]} material={mats.packedIceMat} castShadow>
                      <boxGeometry args={[2.6 * PX, 7.2 * PX, 2.2 * PX]} />
                    </mesh>
                    <mesh position={[1.4 * PX, 2.2 * PX, 3.8 * PX]} rotation={[0.18, 0.42, 0]} material={mats.frostArmor} castShadow>
                      <boxGeometry args={[1.4 * PX, 1.8 * PX, 4.6 * PX]} />
                    </mesh>
                    <mesh position={[1.8 * PX, -0.2 * PX, 4.4 * PX]} rotation={[0.04, 0.48, 0]} material={mats.packedIceMat} castShadow>
                      <boxGeometry args={[1.6 * PX, 2.1 * PX, 5.8 * PX]} />
                    </mesh>
                    <mesh position={[1.3 * PX, -2.4 * PX, 3.4 * PX]} rotation={[-0.2, 0.38, 0]} material={mats.frostArmor} castShadow>
                      <boxGeometry args={[1.3 * PX, 1.7 * PX, 4.2 * PX]} />
                    </mesh>
                  </group>
                ) : (
                  <mesh position={[4.2 * PX, -0.6 * PX, 3.8 * PX]} rotation={[0.25, 0.5, -0.3]} material={mats.frostArmor}>
                    <boxGeometry args={[1.8 * PX, 3.2 * PX, 2.0 * PX]} />
                  </mesh>
                )}

                {/* 背部外翘锯齿冰脊翼刺 + 阶梯冻雪重披风轮廓 */}
                <group>
                  {/* 脊柱中央冰核背甲 */}
                  <mesh position={[0, -5.3 * PX, 1.2 * PX]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[3.2 * PX, 1.6 * PX, 9.2 * PX]} />
                  </mesh>
                  <mesh position={[0, -6.0 * PX, 2.0 * PX]} material={dynMats.emberDim}>
                    <boxGeometry args={[1.1 * PX, 0.7 * PX, 6.2 * PX]} />
                  </mesh>
                  {/* 左右两排 8 根外翘锯齿冰脊（重伤时右侧上部 2 根折断） */}
                  {BACK_SPINES.map((sp, i) => (
                    <React.Fragment key={`spine-pair-${i}`}>
                      {/* 左侧完整冰脊 */}
                      <group position={[-sp.x * PX, sp.y * PX, (sp.z - 5) * PX]} rotation={[sp.rotX, -sp.rotY, -sp.rotZ]}>
                        <mesh position={[0, 0, sp.h * 0.45 * PX]} material={i % 2 === 0 ? mats.frostArmor : mats.packedIceMat} castShadow>
                          <boxGeometry args={[sp.w * PX, sp.d * PX, sp.h * PX]} />
                        </mesh>
                        <mesh position={[0, 0, sp.h * 0.92 * PX]} material={mats.packedIceMat}>
                          <boxGeometry args={[sp.w * 0.56 * PX, sp.d * 0.56 * PX, sp.h * 0.42 * PX]} />
                        </mesh>
                      </group>
                      {/* 右侧冰脊 */}
                      {(!lostRightShoulder || i >= 2) && (
                        <group position={[sp.x * PX, sp.y * PX, (sp.z - 5) * PX]} rotation={[sp.rotX, sp.rotY, sp.rotZ]}>
                          <mesh position={[0, 0, sp.h * 0.45 * PX]} material={i % 2 === 0 ? mats.frostArmor : mats.packedIceMat} castShadow>
                            <boxGeometry args={[sp.w * PX, sp.d * PX, sp.h * PX]} />
                          </mesh>
                          <mesh position={[0, 0, sp.h * 0.92 * PX]} material={mats.packedIceMat}>
                            <boxGeometry args={[sp.w * 0.56 * PX, sp.d * 0.56 * PX, sp.h * 0.42 * PX]} />
                          </mesh>
                        </group>
                      )}
                    </React.Fragment>
                  ))}
                  {/* 上背五片错落阶梯状冻雪披风肩垂 */}
                  {[-3.8, -1.9, 0, 1.9, 3.8].map((px, i) => {
                    if (lostRightShoulder && px > 1.5) return null;
                    const len = i === 2 ? 9.6 : i === 1 || i === 3 ? 8.2 : 6.4;
                    return (
                      <mesh
                        key={`cape-${i}`}
                        position={[px * PX, (-5.8 - (i === 2 ? 0.5 : 0.2)) * PX, (4.2 - len * 0.46) * PX]}
                        rotation={[-0.22 - (i === 2 ? 0.05 : 0), 0, 0]}
                        material={i % 2 === 0 ? mats.powderSnowMat : mats.packedIceMat}
                        castShadow
                      >
                        <boxGeometry args={[1.95 * PX, 0.95 * PX, len * PX]} />
                      </mesh>
                    );
                  })}
                </group>
              </group>
            )}

            {/* 左臂（-X 侧）：小雪傀儡精修肩节+分杈树枝臂；泰坦多层冰棱战臂 + 凝雪巨拳 */}
            <group position={[-4.95 * PX, 0, 8.25 * PX]} rotation={[rad(laPitch), rad(laRoll), 0]}>
              {!titan ? (
                <>
                  {/* 小雪傀儡肩节嵌块，摆臂时不脱节 */}
                  <mesh position={[0.4 * PX, 0, -0.3 * PX]} material={mats.stickMat}>
                    <boxGeometry args={[1.4 * PX, 1.4 * PX, 1.4 * PX]} />
                  </mesh>
                  <mesh position={[0, 0, -5.6 * PX]} castShadow material={mats.stickMat}>
                    <boxGeometry args={[1.25 * PX, 1.25 * PX, 11.4 * PX]} />
                  </mesh>
                  {/* 末端两根极细树杈 */}
                  <mesh position={[-0.75 * PX, 0.35 * PX, -9.8 * PX]} rotation={[0.22, 0.55, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.7 * PX, 0.7 * PX, 2.8 * PX]} />
                  </mesh>
                  <mesh position={[0.55 * PX, -0.45 * PX, -10.4 * PX]} rotation={[-0.35, -0.42, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.65 * PX, 0.65 * PX, 2.4 * PX]} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[-0.4 * PX, 0, -5.6 * PX]} castShadow material={mats.packedIceMat}>
                    <boxGeometry args={[2.8 * PX, 2.8 * PX, 12.2 * PX]} />
                  </mesh>
                  {/* 肘部与护腕蓝冰重甲 */}
                  <mesh position={[-1.2 * PX, -0.6 * PX, -4.8 * PX]} rotation={[0.2, -0.25, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[2.0 * PX, 3.2 * PX, 3.6 * PX]} />
                  </mesh>
                  <mesh position={[-0.4 * PX, 0, -9.2 * PX]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[3.5 * PX, 3.5 * PX, 3.4 * PX]} />
                  </mesh>
                  {fistGrow > 0.05 && (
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
                </>
              )}
            </group>

            {/* 右臂（+X 侧，重伤濒死时半截折断并露冰茬） */}
            <group position={[4.95 * PX, 0, 8.25 * PX]} rotation={[rad(raPitch), rad(raRoll), 0]}>
              {!titan ? (
                <>
                  <mesh position={[-0.4 * PX, 0, -0.3 * PX]} material={mats.stickMat}>
                    <boxGeometry args={[1.4 * PX, 1.4 * PX, 1.4 * PX]} />
                  </mesh>
                  <mesh position={[0, 0, -5.6 * PX]} castShadow material={mats.stickMat}>
                    <boxGeometry args={[1.25 * PX, 1.25 * PX, 11.4 * PX]} />
                  </mesh>
                  <mesh position={[0.75 * PX, 0.35 * PX, -9.8 * PX]} rotation={[0.22, -0.55, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.7 * PX, 0.7 * PX, 2.8 * PX]} />
                  </mesh>
                  <mesh position={[-0.55 * PX, -0.45 * PX, -10.4 * PX]} rotation={[-0.35, 0.42, 0]} material={mats.stickMat}>
                    <boxGeometry args={[0.65 * PX, 0.65 * PX, 2.4 * PX]} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[0.4 * PX, 0, -(brokenRightArm ? 3.0 : 5.6) * PX]} castShadow material={mats.packedIceMat}>
                    <boxGeometry args={[2.8 * PX, 2.8 * PX, (brokenRightArm ? 6.2 : 12.2) * PX]} />
                  </mesh>
                  {brokenRightArm ? (
                    <group position={[0.4 * PX, 0, -6.2 * PX]}>
                      <mesh position={[-0.6 * PX, 0.4 * PX, -0.8 * PX]} rotation={[0.3, 0.25, 0]} material={mats.frostArmor}>
                        <boxGeometry args={[1.2 * PX, 1.4 * PX, 2.2 * PX]} />
                      </mesh>
                      <mesh position={[0.7 * PX, -0.5 * PX, -0.5 * PX]} rotation={[-0.25, -0.3, 0]} material={dynMats.iceCrackGlow}>
                        <boxGeometry args={[0.9 * PX, 0.9 * PX, 1.6 * PX]} />
                      </mesh>
                    </group>
                  ) : (
                    <>
                      <mesh position={[1.2 * PX, -0.6 * PX, -4.8 * PX]} rotation={[0.2, 0.25, 0]} material={mats.frostArmor} castShadow>
                        <boxGeometry args={[2.0 * PX, 3.2 * PX, 3.6 * PX]} />
                      </mesh>
                      <mesh position={[0.4 * PX, 0, -9.2 * PX]} material={mats.frostArmor} castShadow>
                        <boxGeometry args={[3.5 * PX, 3.5 * PX, 3.4 * PX]} />
                      </mesh>
                      {fistGrow > 0.05 && (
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

          {/* 泰坦冰霜冠刺（头顶后两侧微翘 4 根冰棱，重伤/半埋时仅残余左侧一角） */}
          {titan && (
            <group>
              <mesh position={[-headWidth * 0.34, -headWidth * 0.12, headWidth * 0.58]} rotation={[-0.28, -0.32, 0]} material={mats.frostArmor} castShadow>
                <boxGeometry args={[headWidth * 0.16, headWidth * 0.22, headWidth * (headCracked ? 0.24 : 0.42)]} />
              </mesh>
              {!headCracked && (
                <>
                  <mesh position={[headWidth * 0.34, -headWidth * 0.12, headWidth * 0.58]} rotation={[-0.28, 0.32, 0]} material={mats.frostArmor} castShadow>
                    <boxGeometry args={[headWidth * 0.16, headWidth * 0.22, headWidth * 0.42]} />
                  </mesh>
                  <mesh position={[-headWidth * 0.2, -headWidth * 0.34, headWidth * 0.55]} rotation={[-0.45, -0.18, 0]} material={mats.packedIceMat}>
                    <boxGeometry args={[headWidth * 0.13, headWidth * 0.16, headWidth * 0.34]} />
                  </mesh>
                  <mesh position={[headWidth * 0.2, -headWidth * 0.34, headWidth * 0.55]} rotation={[-0.45, 0.18, 0]} material={mats.packedIceMat}>
                    <boxGeometry args={[headWidth * 0.13, headWidth * 0.16, headWidth * 0.34]} />
                  </mesh>
                </>
              )}
            </group>
          )}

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

          {/* 重伤/山顶半埋残破南瓜头：立体棱角破口 + 翻卷断皮 + 分叉裂纹 + 内部明灭冰蓝余烬 */}
          {headCracked && (
            <group>
              {/* 右上角紧贴表面的锯齿破口空腔（露出漆黑内部壳腔与冰蓝裂焰） */}
              <mesh position={[headWidth * 0.34, headWidth * 0.36, headWidth * 0.35]} material={dynMats.crackInner}>
                <boxGeometry args={[headWidth * 0.34, headWidth * 0.3, headWidth * 0.32]} />
              </mesh>
              <mesh position={[headWidth * 0.24, headWidth * 0.44, headWidth * 0.25]} rotation={[0.25, 0.18, 0.36]} material={dynMats.crackInner}>
                <boxGeometry args={[headWidth * 0.2, headWidth * 0.16, headWidth * 0.22]} />
              </mesh>
              {/* 破口边缘微翘翻卷的两片断裂南瓜皮断茬 */}
              <mesh position={[headWidth * 0.16, headWidth * 0.49, headWidth * 0.42]} rotation={[-0.4, 0.25, 0.22]} material={mats.pumpkinMaterials[0]!}>
                <boxGeometry args={[headWidth * 0.14, headWidth * 0.05, headWidth * 0.16]} />
              </mesh>
              <mesh position={[headWidth * 0.47, headWidth * 0.22, headWidth * 0.45]} rotation={[0.32, 0.55, -0.2]} material={mats.pumpkinMaterials[0]!}>
                <boxGeometry args={[headWidth * 0.06, headWidth * 0.16, headWidth * 0.14]} />
              </mesh>
              {effectiveFlame > 0.04 && (
                <mesh position={[headWidth * 0.28, headWidth * 0.41, headWidth * 0.28]} material={dynMats.iceCrackGlow}>
                  <boxGeometry args={[headWidth * 0.11, headWidth * 0.11, headWidth * 0.11]} />
                </mesh>
              )}
              {/* 正面分叉棱角暗裂纹 */}
              <group position={[0, headWidth * 0.512, 0]}>
                <mesh position={[headWidth * 0.14, 0, headWidth * 0.2]} rotation={[0, 0.52, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.055, 0.024, headWidth * 0.44]} />
                </mesh>
                <mesh position={[headWidth * 0.02, 0, headWidth * 0.02]} rotation={[0, -0.35, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.042, 0.024, headWidth * 0.34]} />
                </mesh>
                <mesh position={[-headWidth * 0.2, 0, -headWidth * 0.08]} rotation={[0, -0.44, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.045, 0.024, headWidth * 0.36]} />
                </mesh>
                <mesh position={[-headWidth * 0.28, 0, headWidth * 0.26]} rotation={[0, 0.65, 0]} material={dynMats.crackInner}>
                  <boxGeometry args={[headWidth * 0.038, 0.024, headWidth * 0.24]} />
                </mesh>
              </group>
              {/* 左侧颊部侧面裂口 */}
              <mesh position={[-headWidth * 0.51, headWidth * 0.12, headWidth * 0.05]} rotation={[0.42, 0, 0]} material={dynMats.crackInner}>
                <boxGeometry args={[0.024, headWidth * 0.045, headWidth * 0.42]} />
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

/** 强化雪傀儡（暴雪塑军技能召唤的冰棱护甲雪傀儡，buildProgress 0~1 实现从暴风雪中方块逐层堆叠塑形） */
export const ReinforcedSnowGolem: React.FC<ReinforcedSnowGolemProps> = ({
  loc,
  yaw,
  buildProgress,
  waddleRoll = 0,
  armRaise = 45,
  sec = 0,
}) => {
  const p = clamp(buildProgress, 0, 1);
  const snowMat = getBlockMaterial('snow', { color: '#f5fbff', emissive: '#b4eaff', emissiveIntensity: 0.3 });
  const iceMat = getBlockMaterial('blueIce', { color: '#c4f0ff', emissive: '#42c4ff', emissiveIntensity: 0.62, roughness: 0.28 });
  const packedMat = getBlockMaterial('packedIce', { color: '#d4f2ff', emissive: '#48b8f0', emissiveIntensity: 0.34, roughness: 0.36 });
  const faceMat = getBlockMaterial('jackOLantern', { color: '#ffe3a8', emissive: '#58deff', emissiveIntensity: 0.92 });
  const sideMat = getBlockMaterial('pumpkinSide', { color: '#ffae42', emissive: '#663400', emissiveIntensity: 0.26 });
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
    <group position={loc} rotation={[0, rad(waddleRoll), rad(yaw)]} scale={[1.42, 1.42, 1.42]}>
      {/* 第一层：厚雪底盘 + 蓝冰护裙边 */}
      {tier1 > 0.01 && (
        <group position={[0, 0, dropOffset1]} scale={[lerp(0.65, 1, tier1), lerp(0.65, 1, tier1), tier1]}>
          <mesh position={[0, 0, 5 * PX]} material={snowMat} castShadow receiveShadow>
            <boxGeometry args={[12 * PX, 12 * PX, 10 * PX]} />
          </mesh>
          <mesh position={[0, 6.1 * PX, 3.2 * PX]} material={packedMat}>
            <boxGeometry args={[8.4 * PX, 1.2 * PX, 5.2 * PX]} />
          </mesh>
          <mesh position={[-6.1 * PX, 0, 3.4 * PX]} material={iceMat}>
            <boxGeometry args={[1.3 * PX, 7.6 * PX, 5.6 * PX]} />
          </mesh>
          <mesh position={[6.1 * PX, 0, 3.4 * PX]} material={iceMat}>
            <boxGeometry args={[1.3 * PX, 7.6 * PX, 5.6 * PX]} />
          </mesh>
        </group>
      )}

      {/* 第二层：胸雪球 + 胸前冰晶徽记 + 蓝冰棱肩甲 + 背部双冰刺 + 冰棱战臂 */}
      {tier2 > 0.01 && (
        <group position={[0, 0, 10 * PX + dropOffset2]} rotation={[0, 0, spinBuild]} scale={[lerp(0.7, 1, tier2), lerp(0.7, 1, tier2), tier2]}>
          <mesh position={[0, 0, 5 * PX]} material={snowMat} castShadow receiveShadow>
            <boxGeometry args={[10 * PX, 10 * PX, 10 * PX]} />
          </mesh>
          {/* 胸前蓝冰核心 */}
          <mesh position={[0, 5.2 * PX, 5.2 * PX]} rotation={[0, Math.PI / 4, 0]} material={iceMat}>
            <boxGeometry args={[2.6 * PX, 0.9 * PX, 2.6 * PX]} />
          </mesh>
          {/* 双侧蓝冰棱肩甲 */}
          <mesh position={[-5.7 * PX, 0, 8.2 * PX]} rotation={[0, -0.26, 0]} material={iceMat} castShadow>
            <boxGeometry args={[2.8 * PX, 7.2 * PX, 2.8 * PX]} />
          </mesh>
          <mesh position={[5.7 * PX, 0, 8.2 * PX]} rotation={[0, 0.26, 0]} material={iceMat} castShadow>
            <boxGeometry args={[2.8 * PX, 7.2 * PX, 2.8 * PX]} />
          </mesh>
          {/* 背部双外翘冰刺 */}
          <mesh position={[-2.6 * PX, -5.2 * PX, 7.6 * PX]} rotation={[-0.55, -0.25, 0]} material={packedMat}>
            <boxGeometry args={[1.5 * PX, 1.5 * PX, 4.8 * PX]} />
          </mesh>
          <mesh position={[2.6 * PX, -5.2 * PX, 7.6 * PX]} rotation={[-0.55, 0.25, 0]} material={packedMat}>
            <boxGeometry args={[1.5 * PX, 1.5 * PX, 4.8 * PX]} />
          </mesh>
          {/* 强化冰棱双臂 */}
          <group position={[-5.6 * PX, 0, 7.2 * PX]} rotation={[rad(armRaise), rad(20), 0]}>
            <mesh position={[0, 0, -4.8 * PX]} material={packedMat} castShadow>
              <boxGeometry args={[2.1 * PX, 2.1 * PX, 10.6 * PX]} />
            </mesh>
            <mesh position={[0, 0, -9.2 * PX]} material={iceMat}>
              <boxGeometry args={[2.8 * PX, 2.8 * PX, 2.8 * PX]} />
            </mesh>
          </group>
          <group position={[5.6 * PX, 0, 7.2 * PX]} rotation={[rad(armRaise), rad(-20), 0]}>
            <mesh position={[0, 0, -4.8 * PX]} material={packedMat} castShadow>
              <boxGeometry args={[2.1 * PX, 2.1 * PX, 10.6 * PX]} />
            </mesh>
            <mesh position={[0, 0, -9.2 * PX]} material={iceMat}>
              <boxGeometry args={[2.8 * PX, 2.8 * PX, 2.8 * PX]} />
            </mesh>
          </group>
        </group>
      )}

      {/* 第三层：冰焰南瓜头扣顶 + 迷你双冰角 */}
      {tier3 > 0.01 && (
        <group position={[0, 0, 20 * PX + 5.2 * PX * tier3 + dropOffset3]} scale={[tier3, tier3, tier3]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={pumpkinMats} castShadow receiveShadow>
            <boxGeometry args={[11 * PX, 11 * PX, 11 * PX]} />
          </mesh>
          <mesh position={[-3.6 * PX, -1.0 * PX, 6.2 * PX]} rotation={[-0.25, -0.32, 0]} material={iceMat}>
            <boxGeometry args={[1.5 * PX, 1.8 * PX, 3.6 * PX]} />
          </mesh>
          <mesh position={[3.6 * PX, -1.0 * PX, 6.2 * PX]} rotation={[-0.25, 0.32, 0]} material={iceMat}>
            <boxGeometry args={[1.5 * PX, 1.8 * PX, 3.6 * PX]} />
          </mesh>
        </group>
      )}
    </group>
  );
};
