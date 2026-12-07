// 渐进血肉污染雪原与决战平原：
// 1. 第一幕横向漫行（WalkingCorridor）：从纯净白雪云杉原野 → 爬出细碎暗红恶性脉络 → 全面沦为血肉荒原与荧光绿胃酸洼地，
//    还原 BV1TkhX6VEvz 前景带粗黑描边的阶梯方块雪坡 + 中远景云杉树林！
// 2. 第二～四幕巨型决战平原（BattleArena）：180×180 格大地形，支持「血肉蔓延 vs 雪傀儡泰坦踏雪净土」实时疆界推进，
//    以及第二幕断崖血肉深坑里围住最后一小块纯白净土（长着怡人花与阴郁果）的标志性地貌！
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';

const dummy = new THREE.Object3D();

type BlockPos = { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; corruptOrder?: number };

// 第一幕长卷雪原（X 从 -12 到 +82，污染度沿 +X 轴从 0.0 平滑递增到 1.0！）
const buildCorridorData = () => {
  const rng = mulberry32(771122);
  const snowTiles: BlockPos[] = [];
  const veinTiles: BlockPos[] = [];
  const fleshTiles: BlockPos[] = [];
  const acidPools: BlockPos[] = [];
  const trunks: BlockPos[] = [];
  const leaves: BlockPos[] = [];
  const fleshSpireProps: BlockPos[] = [];

  for (let gx = -12; gx <= 86; gx += 2) {
    const progress = clamp((gx - 4) / 56, 0, 1);
    for (let gy = -14; gy <= 26; gy += 2) {
      // 道路走廊 y ∈ [-8, +7] 顶面严格平齐 zTop = 0.0，绝不挡住侧拍或背影低机位！只在远侧 y > +7 缓缓抬起成雪坡/血肉丘陵！
      const hillH = gy > 7 ? Math.floor((gy - 7) * 0.24 + (Math.sin(gx * 0.14 + gy * 0.18) + 1) * 0.9) : 0;
      const blockH = 2 + hillH;
      const z = -2 + blockH * 0.5;
      const topZ = z + blockH * 0.5;
      const r = rng();

      if (progress < 0.25) {
        snowTiles.push({ x: gx, y: gy, z, sx: 2.02, sy: 2.02, sz: blockH });
      } else if (progress < 0.62) {
        const corruptProb = smoothstep(0.22, 0.65, progress);
        if (r < corruptProb * 0.45) {
          fleshTiles.push({ x: gx, y: gy, z, sx: 2.02, sy: 2.02, sz: blockH });
        } else if (r < corruptProb * 0.92) {
          snowTiles.push({ x: gx, y: gy, z, sx: 2.02, sy: 2.02, sz: blockH });
          veinTiles.push({ x: gx, y: gy, z: topZ + 0.04, sx: 2.0, sy: 2.0, sz: 0.08 });
        } else {
          snowTiles.push({ x: gx, y: gy, z, sx: 2.02, sy: 2.02, sz: blockH });
        }
      } else {
        if (r < 0.08 && Math.abs(gy) > 4) {
          acidPools.push({ x: gx, y: gy, z: z - 0.05, sx: 2.0, sy: 2.0, sz: blockH });
        } else {
          fleshTiles.push({ x: gx, y: gy, z, sx: 2.02, sy: 2.02, sz: blockH });
        }
      }
    }

    // 中远景云杉树（沿路后方 y ∈ [8, 22]）：污染加重后树木被血肉肉刺取代！
    if (gx % 6 === 0) {
      const ty = 8 + rng() * 14;
      const baseZ = Math.floor(Math.max(0, ty - 7) * 0.24);
      if (progress < 0.58) {
        const treeH = 5 + Math.floor(rng() * 4);
        trunks.push({ x: gx + (rng() - 0.5) * 2, y: ty, z: baseZ + treeH * 0.5, sx: 1.1, sy: 1.1, sz: treeH });
        leaves.push({ x: gx, y: ty, z: baseZ + treeH * 0.72, sx: 4.4, sy: 4.4, sz: 2.1 });
        leaves.push({ x: gx, y: ty, z: baseZ + treeH * 1.05, sx: 2.8, sy: 2.8, sz: 2.2 });
        leaves.push({ x: gx, y: ty, z: baseZ + treeH * 1.32, sx: 1.4, sy: 1.4, sz: 1.5 });
        if (progress > 0.28) {
          veinTiles.push({ x: gx, y: ty - 0.65, z: baseZ + 1.5, sx: 1.2, sy: 0.12, sz: 3.0 });
        }
      } else {
        const spireH = 4 + rng() * 9;
        fleshSpireProps.push({ x: gx + (rng() - 0.5) * 2, y: ty, z: baseZ + spireH * 0.5, sx: 2.4 + rng() * 2, sy: 2.4 + rng() * 2, sz: spireH });
      }
    }
  }
  return { snowTiles, veinTiles, fleshTiles, acidPools, trunks, leaves, fleshSpireProps };
};

const corridorData = buildCorridorData();

const StaticInstancedBlocks: React.FC<{ list: readonly BlockPos[]; material: THREE.Material }> = ({ list, material }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]!;
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.sx ?? 1, b.sy ?? 1, b.sz ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [list]);
  return <instancedMesh ref={ref} args={[geom, material, list.length]} castShadow receiveShadow frustumCulled={false} />;
};

/** 第一幕横向渐进血肉污染雪原（X: -12 → +86，从纯净雪原平滑过渡至极度血肉荒原） */
export const ProgressiveCorridorTerrain: React.FC<{ sec: number }> = ({ sec }) => {
  const mats = useMemo(
    () => ({
      snow: getBlockMaterial('snow', { color: '#f5fbff', emissive: '#cde6ff', emissiveIntensity: 0.1 }),
      vein: getBlockMaterial('malignantVeins', { color: '#d43356', emissive: '#6e0a22', emissiveIntensity: 0.35, transparent: true, alphaTest: 0.2 }),
      flesh: getBlockMaterial('malignantFlesh', { color: '#c43a56', emissive: '#420515', emissiveIntensity: 0.28 }),
      acid: getBlockMaterial('acidFlat', { color: '#84ff42', emissive: '#4eff1c', emissiveIntensity: 1.0, squareFrame: Math.floor(sec * 5) % 4 }),
      trunk: getBlockMaterial('spruceLog', { color: '#7a5a3e' }),
      leaves: getBlockMaterial('spruceLeaves', { color: '#467360', emissive: '#142c24', emissiveIntensity: 0.12 }),
      spire: getBlockMaterial('porousPrimalFlesh', { color: '#b52f4f', emissive: '#47081a', emissiveIntensity: 0.3 }),
    }),
    [Math.floor(sec * 5) % 4],
  );

  return (
    <group>
      <StaticInstancedBlocks list={corridorData.snowTiles} material={mats.snow} />
      <StaticInstancedBlocks list={corridorData.veinTiles} material={mats.vein} />
      <StaticInstancedBlocks list={corridorData.fleshTiles} material={mats.flesh} />
      <StaticInstancedBlocks list={corridorData.acidPools} material={mats.acid} />
      <StaticInstancedBlocks list={corridorData.trunks} material={mats.trunk} />
      <StaticInstancedBlocks list={corridorData.leaves} material={mats.leaves} />
      <StaticInstancedBlocks list={corridorData.fleshSpireProps} material={mats.spire} />
    </group>
  );
};

// 决战平原格子（160×160 格动态疆界：白雪从雪傀儡所在侧向血肉 Boss 侧推进，支持踏雪净土与终战全面归白！）
type ArenaTile = { x: number; y: number; z: number; distFromSnowOrigin: number; noise: number; isAcid: boolean };

const buildArenaTiles = (): ArenaTile[] => {
  const rng = mulberry32(424242);
  const tiles: ArenaTile[] = [];
  for (let gx = -76; gx <= 76; gx += 4) {
    for (let gy = -44; gy <= 96; gy += 4) {
      const dist = Math.hypot(gx, gy + 16);
      const ridge = Math.max(0, (Math.abs(gx) - 42) * 0.14) + Math.sin(gx * 0.08 + gy * 0.07) * 0.6;
      const z = -1.5 + Math.floor(Math.max(0, ridge));
      tiles.push({
        x: gx,
        y: gy,
        z,
        distFromSnowOrigin: dist,
        noise: (rng() - 0.5) * 18,
        isAcid: rng() < 0.05 && dist > 26 && gy > 18 && Math.abs(gx) > 8,
      });
    }
  }
  return tiles;
};

const arenaTiles = buildArenaTiles();

/** 第二～四幕巨型决战平原：snowFrontRadius 控制白雪疆界推进半径（小雪傀儡时 0，泰坦降临踏雪瞬推至 35→65→180 终战归白！） */
export const BattleArenaTerrain: React.FC<{
  snowFrontRadius: number;
  sec: number;
  /** 是否渲染第二幕山脚血肉裂缝净土深坑（围住最后一小块白雪与怡人花/阴郁果） */
  showSanctuaryPit?: boolean;
  pitCenter?: [number, number, number];
}> = ({ snowFrontRadius, sec, showSanctuaryPit = false, pitCenter = [0, -18, 0] }) => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const fleshRef = useRef<THREE.InstancedMesh>(null);
  const veinRef = useRef<THREE.InstancedMesh>(null);
  const acidRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(4.04, 4.04, 3), []);
  const veinGeom = useMemo(() => new THREE.BoxGeometry(4.02, 4.02, 0.12), []);

  const mats = useMemo(
    () => ({
      snow: getBlockMaterial('snow', { color: '#f6fbff', emissive: '#c8e6ff', emissiveIntensity: 0.14 }),
      flesh: getBlockMaterial('malignantFlesh', { color: '#c43754', emissive: '#450516', emissiveIntensity: 0.3 }),
      vein: getBlockMaterial('malignantVeins', { color: '#db365d', emissive: '#6e0a22', emissiveIntensity: 0.4, transparent: true, alphaTest: 0.2 }),
      acid: getBlockMaterial('acidFlat', { color: '#7eff3a', emissive: '#55ff22', emissiveIntensity: 1.05, squareFrame: Math.floor(sec * 5) % 4 }),
      pitWall: getBlockMaterial('primalFlesh', { color: '#b8304d', emissive: '#420618', emissiveIntensity: 0.3 }),
    }),
    [Math.floor(sec * 5) % 4],
  );

  useLayoutEffect(() => {
    const sMesh = snowRef.current;
    const fMesh = fleshRef.current;
    const vMesh = veinRef.current;
    const aMesh = acidRef.current;
    if (!sMesh || !fMesh || !vMesh || !aMesh) return;

    for (let i = 0; i < arenaTiles.length; i++) {
      const t = arenaTiles[i]!;
      const edge = t.distFromSnowOrigin + t.noise;
      const isSnow = edge < snowFrontRadius;
      const isBorder = !isSnow && edge < snowFrontRadius + 10;

      // 雪块层
      if (isSnow || isBorder) {
        dummy.position.set(t.x, t.y, t.z + (isSnow ? 0.12 : 0));
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      sMesh.setMatrixAt(i, dummy.matrix);

      // 血肉边界恶性脉络层
      if (isBorder) {
        dummy.position.set(t.x, t.y, t.z + 1.56);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      vMesh.setMatrixAt(i, dummy.matrix);

      // 恶性血肉大地层
      if (!isSnow && !isBorder && !t.isAcid) {
        dummy.position.set(t.x, t.y, t.z);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      fMesh.setMatrixAt(i, dummy.matrix);

      // 荧光绿胃酸洼地
      if (!isSnow && !isBorder && t.isAcid) {
        dummy.position.set(t.x, t.y, t.z - 0.15);
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      aMesh.setMatrixAt(i, dummy.matrix);
    }

    sMesh.instanceMatrix.needsUpdate = true;
    fMesh.instanceMatrix.needsUpdate = true;
    vMesh.instanceMatrix.needsUpdate = true;
    aMesh.instanceMatrix.needsUpdate = true;
  }, [snowFrontRadius]);

  return (
    <group>
      <instancedMesh ref={snowRef} args={[geom, mats.snow, arenaTiles.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={fleshRef} args={[geom, mats.flesh, arenaTiles.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={veinRef} args={[veinGeom, mats.vein, arenaTiles.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={acidRef} args={[geom, mats.acid, arenaTiles.length]} frustumCulled={false} />

      {/* 第二幕断崖血肉裂缝净土（U 形马蹄裂缝：东/西/北三面暗红肉壁环绕，南面敞开供相机清晰捕捉雪傀儡与双神果！） */}
      {showSanctuaryPit && (
        <group position={pitCenter}>
          <mesh position={[0, 0.2, 0.06]} material={mats.snow} receiveShadow>
            <boxGeometry args={[5.2, 4.8, 0.24]} />
          </mesh>
          {[
            [-4.2, 1.4, 2.2, 2.6, 9.6, 4.8],
            [4.2, 1.4, 2.5, 2.6, 9.6, 5.4],
            [0, 5.8, 2.9, 10.6, 2.8, 6.2],
          ].map(([x, y, z, sx, sy, sz], i) => (
            <mesh key={`pit-${i}`} position={[x!, y!, z!]} material={mats.pitWall} castShadow receiveShadow>
              <boxGeometry args={[sx!, sy!, sz!]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};
