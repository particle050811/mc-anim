// 核对用的替身：泰坦、血肉巨山、战场地面、云杉。只为比大小、看构图，正片换成各路的成品。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { fbm, hash2, simplex2 } from '@engine/core/噪声.ts';
import { assemblyMeshes, type PlacedBlock } from '@engine/model/方块拼搭.tsx';
import { png } from '@engine/model/贴图.ts';
import { makeBlockMaterial, tileStrip } from '../../冰雪/材质.ts';
import { makeVoxels, putTile, voxelGeometry } from '../../冰雪/体素.ts';
import { SnowGolem, type GolemPose } from '../../角色/雪傀儡.tsx';
import { beatSquash, sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';

import dirt from 'asset:贴图/雪原方块/dirt';
import snow from 'asset:贴图/雪原方块/snow';
import malignant from 'asset:贴图/血肉方块/malignant_flesh';
import porous from 'asset:贴图/血肉方块/porous_primal_flesh';
import primal from 'asset:贴图/血肉方块/primal_flesh';

const stand = { snow: 1, malignant: 2, primal: 3, porous: 4, dirt: 5 } as const;
let material: THREE.Material | null = null;
const standMaterial = () => (material ??= makeBlockMaterial(tileStrip([snow, malignant, primal, porous, dirt].map(png)), 5, 'plain'));

export const titanScale = 25.6;
export const Titan: React.FC<{ at?: V3; yaw: number; film: number; pose?: GolemPose; hide?: { left?: boolean; right?: boolean }; flip?: boolean }> = ({ at = [0, 0, 0], yaw, film, pose, hide, flip = false }) => {
  const a = sway(film, { flip }), h = sway(film, { flip, delay: 0.05 });
  return (
    <Ink id={5} weight={1} reach={8} unit={24}>
      <SnowGolem at={at} yaw={yaw} scale={titanScale} {...(hide ? { hide } : {})} pose={{ roll: [a * 3, a * 2, h * 2], squash: beatSquash(film, 0.02), ...pose }} />
    </Ink>
  );
};

/** 山面：从山脚到山顶一圈圈收，带几道沟。返回离轴多远 */
export const mountain = { height: 160, base: 92 };
const ridge = simplex2(41);
export const mountainRadius = (angle: number, z: number) => {
  const k = clamp01(z / mountain.height);
  const taper = lerp(1, 0.17, k ** 0.62);
  const gully = 0.16 * ridge(Math.cos(angle) * 2.1, Math.sin(angle) * 2.1 + k * 0.9) + 0.07 * ridge(Math.cos(angle) * 5.2 + 9, Math.sin(angle) * 5.2 + k * 3);
  return mountain.base * taper * (1 + gully * (1 - 0.5 * k));
};

export const Mountain: React.FC<{ at?: V3; film: number; eye?: boolean; reach?: number; children?: React.ReactNode }> = ({ at = [0, 0, 0], film, eye = true, reach = 1, children }) => {
  const geometry = useMemo(() => {
    const unit = 2, n = 112, tall = mountain.height / unit;
    const v = makeVoxels(n, n, tall + 1, [-n, -n, 0], unit);
    for (let k = 0; k <= tall; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i + 0.5 - n / 2, y = j + 0.5 - n / 2;
      const r = Math.hypot(x, y) * unit;
      const edge = mountainRadius(Math.atan2(y, x), k * unit) + (hash2(i, j) - 0.5) * 3;
      if (r > edge || (k > tall * 0.97 && hash2(i, j, 2) > 0.5)) continue;
      const vein = ridge(i * 0.07 + k * 0.05, j * 0.07 - k * 0.03);
      putTile(v, i, j, k, vein > 0.42 ? stand.porous : vein > -0.1 ? stand.malignant : stand.primal);
    }
    return voxelGeometry(v, { skip: [5] });
  }, []);
  const a = sway(film, { flip: true });
  return (
    <group position={at} rotation={[0, (a * 1.1 * Math.PI) / 180, 0]}>
      <Ink id={8} weight={0.9} reach={reach} unit={2}>
        <mesh geometry={geometry} material={standMaterial()} castShadow receiveShadow />
      </Ink>
      {eye && (
        <Ink id={9} weight={0.8} reach={reach} unit={6}>
          <mesh position={[0, -mountainRadius(-Math.PI / 2, 138) + 3, 138]}>
            <boxGeometry args={[17, 8, 13]} />
            <meshBasicMaterial color={new THREE.Color(3.4, 0.35, 2.6)} />
          </mesh>
          <mesh position={[0, -mountainRadius(-Math.PI / 2, 138) - 1.4, 138]}>
            <boxGeometry args={[4, 2, 11]} />
            <meshBasicMaterial color="#160010" />
          </mesh>
        </Ink>
      )}
      {children}
    </group>
  );
};
/** 山面上的点（山脚中心为原点）：绕一圈的角度、离地多高，out 是往外多少米 */
export const onMountain = (angle: number, z: number, out = 0): V3 => {
  const r = mountainRadius(angle, z) + out;
  return [Math.cos(angle) * r, Math.sin(angle) * r, z];
};
/** 挪到山面上：照离轴的方向推到面上 */
export const snapToMountain = ([x, y, z]: V3): V3 => onMountain(Math.atan2(y, x), clamp01(z / mountain.height) * mountain.height, -1.2);
/** 血肉浪替身用的料 */
export const fleshMaterial = standMaterial;
export const fleshWave = {
  back: (h: number) => (h > 0.8 ? stand.porous : h > 0.35 ? stand.malignant : stand.primal),
  face: (stripe: number, h: number) => (stripe > 0.2 ? stand.primal : h > 0.7 ? stand.porous : stand.malignant),
  toe: (h: number) => (h > 0.5 ? stand.malignant : stand.primal),
};
export const fleshBits = [stand.malignant, stand.primal, stand.porous];

const bumps = simplex2(7);
/** 地面高：近处起伏两三米，两百米外抬成远丘 */
export const groundHeight = (x: number, y: number) => {
  const r = Math.hypot(x, y);
  const flat = smoothstep(16, 60, r);
  return Math.round(fbm(bumps, x, y, 46, 3) * 2.6 * flat + smoothstep(180, 460, r) * (10 + 16 * bumps(x / 170, y / 170 + 5)));
};

/** 战场地面：flesh 0～1 是血肉盖住多少雪地 */
export const Ground: React.FC<{ flesh?: number; at?: V3; near?: number }> = ({ flesh = 0.5, at = [0, 0, 0], near = 90 }) => {
  const [close, distant] = useMemo(() => {
    const patch = simplex2(23);
    const tileFor = (x: number, y: number) => {
      const n = 0.5 + 0.5 * fbm(patch, x, y, 34, 4);
      return n < flesh ? (hash2(x, y, 4) > 0.75 ? stand.porous : hash2(x >> 1, y >> 1, 6) > 0.4 ? stand.malignant : stand.primal) : stand.snow;
    };
    const build = (half: number, unit: number, hole: number) => {
      const n = (half * 2) / unit, low = -12, high = 44;
      const v = makeVoxels(n, n, (high - low) / unit, [-half, -half, low], unit);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * unit - half, y = (j + 0.5) * unit - half;
        const sunk = Math.abs(x) < hole && Math.abs(y) < hole;
        const top = Math.floor((groundHeight(x, y) - low) / unit) - (sunk ? 2 : 0);
        for (let k = Math.max(0, top - 3); k < top; k++) putTile(v, i, j, k, tileFor(Math.round(x), Math.round(y)));
      }
      return voxelGeometry(v, { skip: [5] });
    };
    return [build(near, 1, 0), build(640, 8, near - 4)];
  }, [flesh, near]);
  return (
    <group position={at}>
      <mesh geometry={close} material={standMaterial()} receiveShadow castShadow />
      <mesh geometry={distant} material={standMaterial()} receiveShadow />
    </group>
  );
};

/** 云杉：八到十三米，顶上压雪。places 是场景里的脚下位置 */
export const Spruces: React.FC<{ places: readonly (readonly [number, number])[]; seed?: number; ground?: (x: number, y: number) => number }> = ({ places, seed = 1, ground = groundHeight }) => {
  const meshes = useMemo(() => {
    const blocks: PlacedBlock[] = [];
    const used = new Set<string>();
    const add = (i: number, j: number, k: number, state: string) => {
      const key = `${i},${j},${k}`;
      if (used.has(key)) return;
      used.add(key);
      blocks.push({ state, 位: [i, j, k] });
    };
    const r = mulberry32(seed);
    for (const [px, py] of places) {
      const x = Math.floor(px), y = Math.floor(py), z = ground(x + 0.5, y + 0.5), tall = 8 + Math.floor(r() * 6);
      for (let k = 0; k < tall; k++) add(x, y, z + k, 'minecraft:spruce_log[axis=y]');
      for (let k = 2; k <= tall + 1; k++) {
        const wide = k > tall ? 0 : Math.min(3, Math.floor((tall + 2 - k) / 2.6) + ((tall - k) % 2 === 0 ? 1 : 0));
        for (let j = -wide; j <= wide; j++) for (let i = -wide; i <= wide; i++) {
          if (Math.abs(i) + Math.abs(j) > wide * 1.5 || (wide > 0 && Math.abs(i) === wide && Math.abs(j) === wide)) continue;
          add(x + i, y + j, z + k, 'minecraft:spruce_leaves[distance=1,persistent=true,waterlogged=false]');
        }
      }
      for (let k = tall + 1; k >= 2; k--) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (used.has(`${x + i},${y + j},${z + k}`) && !used.has(`${x + i},${y + j},${z + k + 1}`)) add(x + i, y + j, z + k + 1, 'minecraft:snow[layers=2]');
    }
    return assemblyMeshes(blocks);
  }, [places, seed, ground]);
  return (
    <group>
      {meshes.map((m) => {
        m.castShadow = m.receiveShadow = true;
        return <primitive key={m.name} object={m} />;
      })}
    </group>
  );
};
