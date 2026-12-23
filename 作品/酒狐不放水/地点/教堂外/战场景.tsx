// 教堂门外的战场整块：方块网格（没劈和劈开两版）加网格外的基岩远景。放在 <ZUp> 里用，坐标和 粉色教堂 的网格同一套，灯由段里的 <环境> 给。
// 网格每页只建一次，各段共用；劈开那版只在世界斩以后才建。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { baseLight, baseMaterial, cutoutDepth } from '../基地/材质.ts';
import { buildMeshes, type BaseMeshes } from '../基地/网格.ts';
import { bounds, buildField, groundY, trench } from './战场.ts';

const built = new Map<boolean, BaseMeshes>();
export const fieldMeshes = (cut: boolean) => {
  let m = built.get(cut);
  if (!m) built.set(cut, (m = buildMeshes({ grid: buildField(cut) })));
  return m;
};

/** 网格外面的基岩：几块大平面围着网格，颜色取基岩贴图的平均色，远了就进雾 */
const farColor = '#4b4b4b';
const farSize = 2400;
const farPlates = (cut: boolean) => {
  const [x0, , z0] = bounds.min, [x1, , z1] = bounds.max, y = groundY - 0.02, [a, b] = [trench.z - trench.half, trench.z + trench.half];
  return [
    [x0 - farSize, z0 - farSize, x1 + farSize, z0],
    [x0 - farSize, z1, x1 + farSize, z1 + farSize],
    [x0 - farSize, z0, x0, z1],
    // 东边这块劈开以后分成两半，竖槽一直通到天边
    ...(cut ? [[x1, z0, x1 + farSize, a], [x1, b, x1 + farSize, z1]] : [[x1, z0, x1 + farSize, z1]]),
  ].map(([ax, az, bx, bz]) => ({ position: [(ax! + bx!) / 2, -(az! + bz!) / 2, y] as const, size: [bx! - ax!, bz! - az!] as const }));
};

export const ChurchField: React.FC<{ cut?: boolean }> = ({ cut = false }) => {
  const meshes = useMemo(() => fieldMeshes(cut), [cut]);
  const solids = useMemo(
    () =>
      meshes.parts.map(({ 种类: kind, geometry }) => {
        const m = new THREE.Mesh(geometry, baseMaterial(kind));
        m.name = `战场-${kind}`;
        m.castShadow = kind !== '半透明';
        m.receiveShadow = true;
        if (kind === '镂空') m.customDepthMaterial = cutoutDepth();
        return m;
      }),
    [meshes],
  );
  baseLight.block.value = 3;
  baseLight.glow.value = 1.6;
  baseLight.floor.value = 0.1;
  return (
    <>
      {solids.map((m) => (
        <primitive key={m.name} object={m} />
      ))}
      {cut && (
        // 竖槽没有底：下界岩一直往下，最底下垫一片暗红，别露出天
        <mesh position={[trench.x0 + farSize / 2, -trench.z, trench.bottom - 0.1]}>
          <planeGeometry args={[farSize, trench.half * 2]} />
          <meshBasicMaterial color="#4a1008" toneMapped={false} />
        </mesh>
      )}
      {farPlates(cut).map(({ position, size }, i) => (
        <mesh key={i} position={[...position]} receiveShadow>
          <planeGeometry args={[size[0], size[1]]} />
          <meshStandardMaterial color={farColor} roughness={1} />
        </mesh>
      ))}
    </>
  );
};
