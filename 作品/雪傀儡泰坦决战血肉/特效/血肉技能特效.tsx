// 原创 Boss「原始血肉泰坦 · 吞星之岳」全套 6 招视觉特效：
// 1. 血肉墙倾轧（LivingFleshWall）：20 格高垂直暗红活体肉壁推进 + 撞上雪崩巨浪后碎成漫天血肉方块；
// 2. 强酸胃液洪流 & 酸雨（GastricAcidDeluge）：荧光绿高压酸液柱与爆炸酸球 + 被雪龙卷冻成翠绿冰碴甩飞；
// 3. 骨刺地裂 & 巨舌触手绞杀（BoneSpikesAndTendrils）：成排惨白巨型骨刺破地 + 猩红巨舌与肌肉触手狂舞；
// 4. 吞星超载·紫光吐息（NetherStarBeam）：胸口本源温床爆发暗紫红毁灭星能射线 + 空间波环；
// 5. 终战反扑·血肉过载吞噬（MalignantCounterExplosion）：紫核失控爆裂 + 数十条暴走巨型触手轰碎雪傀儡泰坦半身！
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, lerp, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';
import { FleshTongue } from '../实体/血肉生物.tsx';

const dummy = new THREE.Object3D();
const boneMat = new THREE.MeshStandardMaterial({ color: '#ede0d2', emissive: '#381520', emissiveIntensity: 0.2, roughness: 0.65 });

// =========================================================================
// 1. 血肉墙倾轧（20 格高垂直活体肉壁推进 + 撞碎炸散）
// =========================================================================
type WallBlock = { lx: number; ly: number; lz: number; sx: number; sy: number; sz: number; isAcid: boolean };

const wallBlocks: WallBlock[] = (() => {
  const rng = mulberry32(331199);
  const arr: WallBlock[] = [];
  for (let i = 0; i < 280; i++) {
    const lx = (rng() - 0.5) * 60;
    const ly = (rng() - 0.5) * 7.5;
    const lz = rng() * 22 * (0.82 + 0.25 * Math.cos(lx * 0.08));
    arr.push({
      lx,
      ly,
      lz: Math.max(1, lz),
      sx: 2.6 + rng() * 3.4,
      sy: 2.4 + rng() * 3.2,
      sz: 2.6 + rng() * 3.6,
      isAcid: rng() < 0.14,
    });
  }
  return arr;
})();

export const LivingFleshWall: React.FC<{
  startY: number;
  endY: number;
  /** 0~1 推进进度，>1 表示被雪崩巨浪迎面撞碎炸散 */
  progress: number;
  sec: number;
}> = ({ startY, endY, progress, sec }) => {
  const fleshRef = useRef<THREE.InstancedMesh>(null);
  const acidRef = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const fleshMat = getBlockMaterial('malignantFlesh', { color: '#d43d5a', emissive: '#4d0618', emissiveIntensity: 0.36 });
  const acidMat = getBlockMaterial('acidFlat', { color: '#86ff38', emissive: '#55ff22', emissiveIntensity: 1.15, squareFrame: Math.floor(sec * 6) % 4 });

  const rise = smoothstep(0, 0.22, progress);
  const advance = clamp(progress, 0, 1);
  const shatter = Math.max(0, progress - 1);
  const curY = lerp(startY, endY, advance);

  useLayoutEffect(() => {
    const fm = fleshRef.current;
    const am = acidRef.current;
    if (!fm || !am) return;
    for (let i = 0; i < wallBlocks.length; i++) {
      const b = wallBlocks[i]!;
      const visible = progress > 0.01 && shatter < 1.25;
      const fade = clamp(1 - shatter * 0.85, 0, 1);
      const px = b.lx * (1 + shatter * 0.9);
      const py = curY + b.ly + shatter * (10 + (i % 7) * 2.5);
      const pz = b.lz * rise + Math.sin(sec * 6 + i) * 0.45 + shatter * (14 - shatter * 16);

      if (visible && !b.isAcid) {
        dummy.position.set(px, py, Math.max(0.4, pz));
        dummy.rotation.set(shatter * 3 + i * 0.1, shatter * 2, 0);
        dummy.scale.set(b.sx * rise * fade, b.sy * rise * fade, b.sz * rise * fade);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      fm.setMatrixAt(i, dummy.matrix);

      if (visible && b.isAcid) {
        dummy.position.set(px, py - 1.2, Math.max(0.4, pz));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.sx * 0.7 * rise * fade, b.sy * 0.7 * rise * fade, b.sz * 0.7 * rise * fade);
      } else {
        dummy.position.set(0, 0, -9999);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      am.setMatrixAt(i, dummy.matrix);
    }
    fm.instanceMatrix.needsUpdate = true;
    am.instanceMatrix.needsUpdate = true;
  }, [progress, curY, rise, shatter, sec]);

  if (progress <= 0.01 || shatter >= 1.25) return null;
  return (
    <group>
      <instancedMesh ref={fleshRef} args={[geom, fleshMat, wallBlocks.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={acidRef} args={[geom, acidMat, wallBlocks.length]} frustumCulled={false} />
    </group>
  );
};

// =========================================================================
// 2. 强酸胃液洪流 & 腐蚀酸雨（被雪龙卷冻成翠绿冰碴！）
// =========================================================================
export const GastricAcidDeluge: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  sec: number;
  strength: number;
  /** 被雪龙卷冻结甩飞比例 0~1 */
  frozenRatio?: number;
}> = ({ from, to, sec, strength, frozenRatio = 0 }) => {
  const s = clamp(strength, 0, 1);
  if (s <= 0.02) return null;
  const acidMat = getBlockMaterial('acidFlat', { color: '#88ff33', emissive: '#66ff1a', emissiveIntensity: 1.4, squareFrame: Math.floor(sec * 8) % 4 });
  const frozenAcidMat = getBlockMaterial('ice', { color: '#80ffd4', emissive: '#33ffaa', emissiveIntensity: 1.0, transparent: true, opacity: 0.88 });

  const globules = useMemo(() => {
    const rng = mulberry32(81234);
    return Array.from({ length: 34 }, (_, i) => ({
      offset: i / 34,
      spreadX: (rng() - 0.5) * 14,
      spreadZ: (rng() - 0.5) * 10,
      size: 1.3 + rng() * 1.9,
      arch: 4 + rng() * 12,
    }));
  }, []);

  return (
    <group>
      {globules.map((g, i) => {
        const u = (sec * 1.45 + g.offset) % 1;
        const isFrozen = frozenRatio > 0.15 && u > 1 - frozenRatio;
        let x = lerp(from[0], to[0] + g.spreadX, u);
        let y = lerp(from[1], to[1], u);
        let z = lerp(from[2], to[2] + g.spreadZ, u) + Math.sin(u * Math.PI) * g.arch;
        // 碰到雪龙卷后被离心力甩飞冻结成翠绿冰碴！
        if (isFrozen) {
          const fu = (u - (1 - frozenRatio)) / Math.max(0.05, frozenRatio);
          x += Math.cos(sec * 9 + i) * fu * 28;
          z += fu * 16;
        }
        return (
          <mesh
            key={`acid-${i}`}
            position={[x, y, Math.max(0.5, z)]}
            rotation={[sec * 5 + i, sec * 3, i]}
            scale={[g.size * s, g.size * s, g.size * s]}
            material={isFrozen ? frozenAcidMat : acidMat}
          >
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
        );
      })}
      <pointLight position={[lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.5), 14]} color="#66ff22" intensity={55 * s} distance={75} />
    </group>
  );
};

// =========================================================================
// 3. 骨刺地裂 & 猩红巨舌触手绞杀
// =========================================================================
export const BoneSpikesAndTendrils: React.FC<{
  center: [number, number, number];
  sec: number;
  progress: number;
}> = ({ center, sec, progress }) => {
  const p = clamp(progress, 0, 1);
  if (p <= 0.02) return null;
  const fleshMat = getBlockMaterial('primalFlesh', { color: '#c43252', emissive: '#4d081a', emissiveIntensity: 0.35 });
  const grow = smoothstep(0, 0.35, p);

  const items = useMemo(() => {
    const rng = mulberry32(414141);
    return Array.from({ length: 14 }, (_, i) => ({
      x: (rng() - 0.5) * 44,
      y: (rng() - 0.5) * 24,
      h: 10 + rng() * 14,
      tiltX: (rng() - 0.5) * 0.5,
      tiltY: (rng() - 0.5) * 0.5,
      isTongue: i % 4 === 0,
      yaw: rng() * 360,
    }));
  }, []);

  return (
    <group position={center}>
      {items.map((it, idx) =>
        it.isTongue ? (
          <group key={`tg-${idx}`} position={[it.x, it.y, 0]} scale={[4.5 * grow, 4.5 * grow, 4.5 * grow]}>
            <FleshTongue pose={{ loc: [0, 0, 0], yaw: it.yaw }} sec={sec + idx * 0.4} />
          </group>
        ) : (
          <group key={`bs-${idx}`} position={[it.x, it.y, 0]} rotation={[it.tiltX, it.tiltY, 0]}>
            <mesh position={[0, 0, it.h * 0.35 * grow]} material={fleshMat} castShadow>
              <boxGeometry args={[2.8, 2.8, it.h * 0.7 * grow]} />
            </mesh>
            <mesh position={[0, 0, it.h * 0.8 * grow]} material={boneMat} castShadow>
              <boxGeometry args={[1.6, 1.6, it.h * 0.65 * grow]} />
            </mesh>
          </group>
        ),
      )}
    </group>
  );
};

// =========================================================================
// 4. 吞星超载 · 紫光吐息（NetherStarBeam）
// =========================================================================
export const NetherStarBeam: React.FC<{
  from: [number, number, number];
  to: [number, number, number];
  sec: number;
  intensity: number;
}> = ({ from, to, sec, intensity }) => {
  const k = clamp(intensity, 0, 1.5);
  if (k <= 0.02) return null;

  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.max(0.1, Math.hypot(dx, dy, dz));
  const mid: [number, number, number] = [(from[0] + to[0]) * 0.5, (from[1] + to[1]) * 0.5, (from[2] + to[2]) * 0.5];

  const quat = useMemo(() => {
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }, [dx, dy, dz]);

  const coreMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8cff').multiplyScalar(2.4), toneMapped: false }),
    [],
  );
  const outerMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#9e1cff').multiplyScalar(1.5), transparent: true, opacity: 0.52, toneMapped: false, depthWrite: false }),
    [],
  );

  const pulse = 1 + Math.sin(sec * 34) * 0.16;

  return (
    <group>
      <group position={mid} quaternion={quat}>
        <mesh material={coreMat}>
          <boxGeometry args={[2.6 * k * pulse, len, 2.6 * k * pulse]} />
        </mesh>
        <mesh rotation={[0, sec * 8, 0]} material={outerMat}>
          <boxGeometry args={[6.4 * k * pulse, len, 6.4 * k * pulse]} />
        </mesh>
        {/* 沿射线高速飞出的暗紫能量方环 */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const u = ((sec * 2.6 + i / 6) % 1) - 0.5;
          return (
            <mesh key={`ring-${i}`} position={[0, u * len, 0]} rotation={[Math.PI / 2, 0, sec * 6 + i]} material={outerMat}>
              <ringGeometry args={[3.5 * k, 5.4 * k, 8]} />
            </mesh>
          );
        })}
      </group>
      <pointLight position={to} color="#dd44ff" intensity={110 * k} distance={100} />
    </group>
  );
};

// =========================================================================
// 5. 终战反扑 · 血肉过载吞噬（紫核爆裂 + 数十条暴走触手轰碎雪傀儡半身！）
// =========================================================================
export const MalignantCounterExplosion: React.FC<{
  center: [number, number, number];
  target: [number, number, number];
  progress: number;
  sec: number;
}> = ({ center, target, progress, sec }) => {
  const p = clamp(progress, 0, 1);
  if (p <= 0.01) return null;

  const fleshMat = getBlockMaterial('malignantFlesh', { color: '#e0385e', emissive: '#8f1242', emissiveIntensity: 0.7 });
  const burstMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#e84dff').multiplyScalar(2.1), transparent: true, opacity: clamp(1 - p * 0.85, 0.1, 0.9), toneMapped: false }),
    [Math.round(p * 20)],
  );

  const tendrils = useMemo(() => {
    const rng = mulberry32(996655);
    return Array.from({ length: 18 }, (_, i) => ({
      ang: (i / 18) * Math.PI * 2,
      spread: 6 + rng() * 14,
      zOff: (rng() - 0.4) * 16,
      thickness: 1.6 + rng() * 1.4,
    }));
  }, []);

  return (
    <group>
      {/* 紫核过载膨胀冲击球 */}
      <mesh position={center} scale={[4 + p * 36, 4 + p * 36, 4 + p * 36]} material={burstMat}>
        <icosahedronGeometry args={[1, 1]} />
      </mesh>
      {/* 18 条暴走猩红血肉触手直刺向雪傀儡泰坦！ */}
      {tendrils.map((td, idx) => {
        const reach = smoothstep(0, 0.45, p);
        const ex = lerp(center[0], target[0] + Math.cos(td.ang) * td.spread, reach);
        const ey = lerp(center[1], target[1] + Math.sin(td.ang) * 6, reach);
        const ez = lerp(center[2], target[2] + td.zOff, reach);
        return (
          <group key={`cnt-${idx}`}>
            {[0.25, 0.5, 0.75, 1.0].map((segU, si) => (
              <mesh
                key={`seg-${si}`}
                position={[
                  lerp(center[0], ex, segU) + Math.sin(sec * 16 + idx + si) * 1.5,
                  lerp(center[1], ey, segU),
                  lerp(center[2], ez, segU) + Math.cos(sec * 14 + idx + si) * 1.2,
                ]}
                material={si === 3 ? boneMat : fleshMat}
                castShadow
              >
                <boxGeometry args={[td.thickness * (1.2 - segU * 0.4), 5.5 * reach, td.thickness * (1.2 - segU * 0.4)]} />
              </mesh>
            ))}
          </group>
        );
      })}
      <pointLight position={target} color="#ff33aa" intensity={140 * (1 - p * 0.5)} distance={120} />
    </group>
  );
};
