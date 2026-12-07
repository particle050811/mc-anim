// 原创 Boss「原始血肉泰坦 · 吞星之岳」（Primordial Flesh Titan）：
// 100% 沿用《血肉重铸 2》原生方块语义（恶性血肉块、原始肉块、多孔原始肉块、渗酸孔口、荧光绿胃酸、惨白骨刺与下界之星本源温床）构筑。
// 支持无缝双形态 + 终战活埋成雪山：
// - 形态一（mountainProgress = 0）：高达 72 格的暗猩红血肉巨山 / 活体血肉墙（复刻 BV1Cfvne2Ez9 下界之星催化奇观），山腰裂开 18 倍放大本源温床骨齿巨口与旋转紫核；
// - 形态二（mountainProgress = 1）：山岳轰然龟裂、连根拔起化作 52 格高超巨型畸变体素泰坦真身（含 8 根可砸碎的惨白护胸肋骨笼、跳动过载紫核、巨型血肉骨锤左臂、甩触手右臂、多层骨齿王冠头颅与活体血肉墙拖尾裙摆）；
// - 终战封印（burialProgress = 0 → 1）：海量白雪块层层覆盖填埋整座血肉巨山，最终彻底化作一座巍峨静谧的皑皑雪山！
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';
import { PrimordialCradle } from './血肉生物.tsx';

export type FleshTitanState = {
  loc: [number, number, number];
  yaw?: number;
  sec: number;
  /** 0 = 血肉巨山/血肉墙态；0→1 = 山岳拔起变形为真身态 */
  standUp: number;
  /** 胸口护核肋骨笼被凝雪巨拳砸碎程度 0~1 */
  ribShatter?: number;
  /** 本源温床紫核过载亮度（吞星吐息 / 终战暴走反扑时拉到 2~3） */
  coreOverload?: number;
  /** 左臂骨锤重砸角度（度） */
  leftArmPitch?: number;
  /** 右臂拍地/推血肉墙角度（度） */
  rightArmPitch?: number;
  /** 躯干前倾与嘶吼仰头（度） */
  torsoPitch?: number;
  /** 受伤再生紫光脉冲 0~1 */
  regenPulse?: number;
  /** 终战被暴雪活埋盖成雪山进度 0~1 */
  burialProgress?: number;
};

type VoxelSpec = { x: number; y: number; z: number; sx: number; sy: number; sz: number; layer: number };

const dummy = new THREE.Object3D();

// 确定性生成一座 72 格高、宽 88 格的震撼血肉巨山 + 垂直血肉墙外廓体素清单（与 BV1Cfvne2Ez9 一致！）
const buildMountainVoxels = () => {
  const rng = mulberry32(20261207);
  const malignant: VoxelSpec[] = [];
  const primal: VoxelSpec[] = [];
  const purpleCyst: VoxelSpec[] = [];
  const acidFalls: VoxelSpec[] = [];

  // 主体山峰（阶梯体素山岳，正中 y≈+14 留出巨大本源温床空腔）
  for (let i = 0; i < 340; i++) {
    const angle = rng() * Math.PI * 2;
    const hNorm = Math.pow(rng(), 0.72);
    const z = hNorm * 68;
    const maxR = lerp(42, 6, Math.pow(hNorm, 0.85));
    const r = (0.28 + 0.72 * rng()) * maxR;
    const x = Math.cos(angle) * r * 1.15;
    const y = Math.sin(angle) * r * 0.72;
    // 正面山腰留出裂口空腔给本源温床紫核
    if (y > 4 && Math.abs(x) < 12 && z > 16 && z < 40) continue;
    const sx = 3.2 + rng() * 4.8;
    const sy = 3.2 + rng() * 4.8;
    const sz = 3.2 + rng() * 5.6;
    const pick = rng();
    if (pick < 0.62) malignant.push({ x, y, z, sx, sy, sz, layer: hNorm });
    else if (pick < 0.91) primal.push({ x, y, z, sx, sy, sz, layer: hNorm });
    else purpleCyst.push({ x, y, z, sx: sx * 0.55, sy: sy * 0.55, sz: sz * 0.55, layer: hNorm });
  }

  // 左右翼延伸的垂直血肉墙（宛如绵延地平线的恐怖暗红城墙）
  for (let side of [-1, 1]) {
    for (let k = 0; k < 46; k++) {
      const dist = 26 + k * 1.65;
      const wallH = lerp(34, 14, k / 46) * (0.78 + 0.35 * rng());
      const x = side * dist;
      const y = -4 + Math.sin(k * 0.32) * 8 + (rng() - 0.5) * 6;
      const z = rng() * wallH;
      const spec: VoxelSpec = { x, y, z, sx: 4.5 + rng() * 3.5, sy: 4.2 + rng() * 3.2, sz: 4.5 + rng() * 4.5, layer: z / 45 };
      if (rng() < 0.7) malignant.push(spec);
      else primal.push(spec);
      if (rng() < 0.1) purpleCyst.push({ ...spec, sx: 2.2, sy: 2.2, sz: 2.2, y: y + 2.5 });
    }
  }

  // 细长生物荧光绿胃酸渗流与脓腔（克制克苏鲁质感，不做大块亮绿砖）
  for (let k = 0; k < 18; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    const x = side * (12 + (k % 5) * 4.2) + (rng() - 0.5) * 2;
    const y = 11 + rng() * 7;
    const z = 4 + rng() * 32;
    acidFalls.push({ x, y, z, sx: 1.0 + rng() * 0.8, sy: 1.0 + rng() * 0.8, sz: 2.5 + rng() * 3.5, layer: z / 42 });
  }

  return { malignant, primal, purpleCyst, acidFalls };
};

// 确定性生成终战覆盖在血肉巨山外的巨型雪堆（盖成一座高达 76 格、宽 115 格的皑皑雪山！）
const buildBurialSnowMountain = () => {
  const rng = mulberry32(99002026);
  const snowBlocks: VoxelSpec[] = [];
  const iceRibs: VoxelSpec[] = [];
  for (let i = 0; i < 420; i++) {
    const angle = rng() * Math.PI * 2;
    const hNorm = Math.pow(rng(), 0.78);
    const z = hNorm * 72;
    const maxR = lerp(58, 5, Math.pow(hNorm, 0.82));
    const r = (0.35 + 0.65 * rng()) * maxR;
    const x = Math.cos(angle) * r * 1.25;
    const y = Math.sin(angle) * r * 0.92;
    const sx = 5.5 + rng() * 6.5;
    const sy = 5.5 + rng() * 6.5;
    const sz = 4.2 + rng() * 5.8;
    if (rng() < 0.84) snowBlocks.push({ x, y, z, sx, sy, sz, layer: hNorm });
    else iceRibs.push({ x, y, z, sx: sx * 0.75, sy: sy * 0.75, sz: sz * 0.85, layer: hNorm });
  }
  return { snowBlocks, iceRibs };
};

const mountainData = buildMountainVoxels();
const burialSnowData = buildBurialSnowMountain();

const VoxelInstancedBatch: React.FC<{
  specs: readonly VoxelSpec[];
  material: THREE.Material;
  scaleFactor?: number;
  pulseAmp?: number;
  sec?: number;
  revealCutoff?: number;
  fallFromSky?: number;
}> = ({ specs, material, scaleFactor = 1, pulseAmp = 0, sec = 0, revealCutoff = 1, fallFromSky = 0 }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i]!;
      const localShow = smoothstep(sp.layer * 0.75, sp.layer * 0.75 + 0.25, revealCutoff);
      if (localShow <= 0.001 || scaleFactor <= 0.001) {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const dropZ = (1 - localShow) * fallFromSky;
        const pulse = 1 + Math.sin(sec * 3.4 + i * 0.7) * pulseAmp;
        dummy.position.set(sp.x, sp.y, sp.z + dropZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(sp.sx * scaleFactor * localShow * pulse, sp.sy * scaleFactor * localShow * pulse, sp.sz * scaleFactor * localShow * pulse);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [specs, scaleFactor, pulseAmp, sec, revealCutoff, fallFromSky]);

  return <instancedMesh ref={ref} args={[geom, material, specs.length]} castShadow receiveShadow frustumCulled={false} />;
};

const boneMat = new THREE.MeshStandardMaterial({ color: '#ede0d2', emissive: '#381520', emissiveIntensity: 0.18, roughness: 0.65 });

export const PrimordialFleshTitan: React.FC<FleshTitanState> = ({
  loc,
  yaw = 0,
  sec,
  standUp,
  ribShatter = 0,
  coreOverload = 1,
  leftArmPitch = 0,
  rightArmPitch = 0,
  torsoPitch = 0,
  regenPulse = 0,
  burialProgress = 0,
}) => {
  const uStand = clamp(standUp, 0, 1);
  const uBurial = clamp(burialProgress, 0, 1);
  const breathe = Math.sin(sec * 2.4) * 0.8;

  const mats = useMemo(() => {
    const malignant = getBlockMaterial('malignantFlesh', {
      color: '#d94c68',
      emissive: regenPulse > 0.05 ? '#a324d6' : '#4a0618',
      emissiveIntensity: 0.3 + regenPulse * 0.85,
      roughness: 0.72,
    });
    const primal = getBlockMaterial('porousPrimalFlesh', {
      color: '#c23f5d',
      emissive: '#3d081a',
      emissiveIntensity: 0.25,
      roughness: 0.78,
    });
    const purpleCyst = getBlockMaterial('cryingObsidian', {
      color: '#a33ed1',
      emissive: '#6e16a8',
      emissiveIntensity: 0.52 * clamp(coreOverload, 0.5, 2.2),
      squareFrame: 0,
    });
    const acid = getBlockMaterial('acidFlat', {
      color: '#52c429',
      emissive: '#2c8512',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.88,
      squareFrame: Math.floor(sec * 6) % 4,
    });
    const snowCover = getBlockMaterial('snow', {
      color: '#ffffff',
      emissive: '#bce4ff',
      emissiveIntensity: 0.22,
      roughness: 0.8,
    });
    const iceCover = getBlockMaterial('packedIce', {
      color: '#ccf0ff',
      emissive: '#44b8ff',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const starCore = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f075ff').multiplyScalar(1.3 + coreOverload * 0.8),
      toneMapped: false,
    });
    return { malignant, primal, purpleCyst, acid, snowCover, iceCover, starCore };
  }, [regenPulse, coreOverload, Math.floor(sec * 6) % 4]);

  // 山岳态随拔起逐渐收缩沉降为背后血肉城墙基底；真身态拔地升起至 52 格高！
  const mountainScale = lerp(1.0, 0.62, uStand) * (1 - smoothstep(0.65, 1.0, uBurial) * 0.35);
  const titanRise = smoothstep(0.05, 0.95, uStand);
  const titanHide = 1 - smoothstep(0.55, 0.95, uBurial);

  return (
    <group position={loc} rotation={[0, 0, rad(yaw)]}>
      {/* 一、血肉巨山与延展血肉墙基底（形态一主角，形态二退作背后连绵肉壁） */}
      <group position={[0, -uStand * 14, -uStand * 6]}>
        <VoxelInstancedBatch specs={mountainData.malignant} material={mats.malignant} scaleFactor={mountainScale} pulseAmp={0.025} sec={sec} />
        <VoxelInstancedBatch specs={mountainData.primal} material={mats.primal} scaleFactor={mountainScale} pulseAmp={0.02} sec={sec} />
        <VoxelInstancedBatch specs={mountainData.purpleCyst} material={mats.purpleCyst} scaleFactor={mountainScale} pulseAmp={0.06} sec={sec} />
        <VoxelInstancedBatch specs={mountainData.acidFalls} material={mats.acid} scaleFactor={mountainScale} pulseAmp={0.04} sec={sec} />
        {/* 形态一时嵌在山腰巨口的 18 倍放大原生本源温床 + 旋转污染下界之星核心 */}
        {uStand < 0.7 && (
          <group position={[0, 14, 22]} scale={[1 - uStand * 1.1, 1 - uStand * 1.1, 1 - uStand * 1.1]}>
            <group rotation={[rad(82), 0, 0]} scale={[14, 14, 14]}>
              <PrimordialCradle pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec} />
            </group>
            <mesh position={[0, 5, 5]} rotation={[sec * 1.8, sec * 2.3, sec * 1.1]} material={mats.starCore}>
              <octahedronGeometry args={[5.2, 0]} />
            </mesh>
            <pointLight position={[0, 10, 5]} color="#d44dff" intensity={60 * coreOverload} distance={95} />
          </group>
        )}
      </group>

      {/* 二、形态二：山岳拔起 · 52 格高原始血肉泰坦多关节真身！ */}
      {titanRise > 0.01 && titanHide > 0.01 && (
        <group
          position={[0, 0, lerp(-36, 0, titanRise) - uBurial * 14]}
          scale={[titanRise * titanHide, titanRise * titanHide, titanRise * titanHide]}
        >
          {/* 底部拖曳蔓延的活体血肉墙裙摆 */}
          <mesh position={[0, -2, 6]} material={mats.malignant} castShadow receiveShadow>
            <boxGeometry args={[28, 22, 13]} />
          </mesh>
          <mesh position={[-12, 3, 5]} rotation={[0, 0, 0.25]} material={mats.primal} castShadow>
            <boxGeometry args={[12, 14, 11]} />
          </mesh>
          <mesh position={[12, 3, 5]} rotation={[0, 0, -0.25]} material={mats.primal} castShadow>
            <boxGeometry args={[12, 14, 11]} />
          </mesh>

          {/* 躯干总成（可前倾压迫、咆哮后仰） */}
          <group position={[0, 0, 12]} rotation={[rad(torsoPitch), 0, 0]}>
            {/* 厚重畸变躯干与后背肉峰 */}
            <mesh position={[0, -3, 15 + breathe * 0.4]} material={mats.malignant} castShadow receiveShadow>
              <boxGeometry args={[24, 16, 26]} />
            </mesh>
            <mesh position={[0, -10, 22 + breathe * 0.5]} material={mats.primal} castShadow>
              <boxGeometry args={[20, 11, 20]} />
            </mesh>
            {/* 肩背荧光绿胃酸脓腔（被雪龙卷剥离的目标！） */}
            <mesh position={[-11, -3, 27]} material={mats.acid}>
              <boxGeometry args={[6.5, 6.5, 7.5]} />
            </mesh>
            <mesh position={[11, -3, 27]} material={mats.acid}>
              <boxGeometry args={[6.5, 6.5, 7.5]} />
            </mesh>
            <mesh position={[0, -13, 29]} material={mats.purpleCyst}>
              <boxGeometry args={[9, 6, 8]} />
            </mesh>

            {/* 胸腔正中：半敞的本源温床-下界之星紫核（最终弱点 & 过载暴走源！） */}
            <group position={[0, 5.5, 16]}>
              <group rotation={[rad(88), 0, 0]} scale={[9.5, 9.5, 9.5]}>
                <PrimordialCradle pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.6} />
              </group>
              <mesh
                position={[0, 3.2, 0]}
                rotation={[sec * 2.5, sec * 3.1, sec * 1.4]}
                scale={[1 + Math.sin(sec * 11) * 0.14 * coreOverload, 1 + Math.sin(sec * 11) * 0.14 * coreOverload, 1 + Math.sin(sec * 11) * 0.14 * coreOverload]}
                material={mats.starCore}
              >
                <octahedronGeometry args={[4.4, 0]} />
              </mesh>
              <pointLight position={[0, 8, 0]} color="#df55ff" intensity={75 * coreOverload} distance={110} />
            </group>

            {/* 8 根护胸惨白巨型肋骨笼（被雪傀儡凝雪巨拳砸碎时向外崩开飞散！） */}
            {[0, 1, 2, 3].map((row) =>
              [-1, 1].map((side) => {
                const breakAmt = clamp(ribShatter * 1.3 - row * 0.08, 0, 1);
                const flyX = side * (9.5 + breakAmt * 16);
                const flyY = 6.2 + breakAmt * 11;
                const flyZ = 9 + row * 4.6 - breakAmt * (3 + row * 2);
                return (
                  <mesh
                    key={`rib-${row}-${side}`}
                    position={[flyX, flyY, flyZ]}
                    rotation={[rad(breakAmt * 42 * side), rad(breakAmt * 55), rad(side * (-26 - breakAmt * 50))]}
                    material={boneMat}
                    castShadow
                  >
                    <boxGeometry args={[9.5, 2.2, 2.2]} />
                  </mesh>
                );
              }),
            )}

            {/* 头部：惨白骨齿王冠 + 垂直裂口巨颚 + 多枚亮紫囊肿眼 */}
            <group position={[0, 3.5, 31 + breathe * 0.6]} rotation={[rad(Math.sin(sec * 3) * 4), 0, 0]}>
              <mesh material={mats.malignant} castShadow>
                <boxGeometry args={[14, 13, 13]} />
              </mesh>
              {/* 多枚发光亮紫囊肿眼 */}
              {[-4.2, -1.8, 1.8, 4.2].map((ex, idx) => (
                <mesh key={`eye-${idx}`} position={[ex, 6.7, 2.2 + (idx % 2) * 1.8]} material={mats.purpleCyst}>
                  <boxGeometry args={[1.9, 0.9, 1.9]} />
                </mesh>
              ))}
              {/* 垂直骨齿裂口 */}
              <mesh position={[0, 6.6, -2.5]} material={mats.starCore}>
                <boxGeometry args={[3.2, 0.8, 6.8]} />
              </mesh>
              {/* 头顶惨白骨刺王冠 */}
              {[-5.5, -2.5, 0, 2.5, 5.5].map((cx, idx) => (
                <mesh
                  key={`crown-${idx}`}
                  position={[cx, 1.5, 8.5 + (idx === 2 ? 2.5 : 0)]}
                  rotation={[rad(-12), rad(cx * 3.5), 0]}
                  material={boneMat}
                  castShadow
                >
                  <boxGeometry args={[1.9, 2.1, idx === 2 ? 9.5 : 6.8]} />
                </mesh>
              ))}
            </group>

            {/* 左臂（-X）：巨型血肉骨锤重臂 */}
            <group position={[-15, 0, 25]} rotation={[rad(leftArmPitch), rad(14), 0]}>
              <mesh position={[-3, 0, -10]} material={mats.malignant} castShadow>
                <boxGeometry args={[9, 9, 21]} />
              </mesh>
              <mesh position={[-4.5, 2, -23]} material={mats.primal} castShadow>
                <boxGeometry args={[12.5, 12.5, 13]} />
              </mesh>
              {/* 锤头外嵌惨白巨骨刺 */}
              <mesh position={[-11, 2, -23]} rotation={[0, rad(80), 0]} material={boneMat} castShadow>
                <boxGeometry args={[2.8, 3.2, 11]} />
              </mesh>
              <mesh position={[-4.5, 9, -25]} rotation={[rad(75), 0, 0]} material={boneMat} castShadow>
                <boxGeometry args={[3.2, 3.2, 9]} />
              </mesh>
            </group>

            {/* 右臂（+X）：血肉巨爪 & 触手甩臂 */}
            <group position={[15, 0, 25]} rotation={[rad(rightArmPitch), rad(-14), 0]}>
              <mesh position={[3, 0, -10]} material={mats.malignant} castShadow>
                <boxGeometry args={[8.5, 8.5, 21]} />
              </mesh>
              <mesh position={[4.5, 2, -22]} material={mats.primal} castShadow>
                <boxGeometry args={[11, 11, 12]} />
              </mesh>
              <mesh position={[4.5, 4, -27]} material={mats.purpleCyst}>
                <boxGeometry args={[5.5, 5.5, 4.5]} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* 三、终战结局：海量巨型白雪堆从天倾泻、层层活埋血肉巨山，彻底盖成一座巍峨皑皑雪山！ */}
      {uBurial > 0.01 && (
        <group position={[0, 2, 0]}>
          <VoxelInstancedBatch
            specs={burialSnowData.snowBlocks}
            material={mats.snowCover}
            revealCutoff={uBurial}
            fallFromSky={52}
            sec={sec}
          />
          <VoxelInstancedBatch
            specs={burialSnowData.iceRibs}
            material={mats.iceCover}
            revealCutoff={uBurial}
            fallFromSky={60}
            sec={sec}
          />
        </group>
      )}
    </group>
  );
};
