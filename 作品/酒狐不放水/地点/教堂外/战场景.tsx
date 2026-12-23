// 教堂门外的战场整块：方块网格（没劈和劈开两版）加网格外的平地（远地.tsx）。放在 <ZUp> 里用，坐标和 粉色教堂 的网格同一套，天和灯在 天光.tsx。
// 网格每页只建一次，各段共用；劈开那版只在世界斩以后才建。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { baseLight, cutoutDepth } from '../基地/材质.ts';
import { buildMeshes, type BaseMeshes } from '../基地/网格.ts';
import { buildField, trench } from './战场.ts';
import { fieldMaterial } from './战场材质.ts';
import { FarPlain, farSize } from './远地.tsx';

const built = new Map<boolean, BaseMeshes>();
export const fieldMeshes = (cut: boolean) => {
  let m = built.get(cut);
  if (!m) built.set(cut, (m = buildMeshes({ grid: buildField(cut) })));
  return m;
};

export const ChurchField: React.FC<{ cut?: boolean }> = ({ cut = false }) => {
  const meshes = useMemo(() => fieldMeshes(cut), [cut]);
  const solids = useMemo(
    () =>
      meshes.parts.map(({ 种类: kind, geometry }) => {
        const m = new THREE.Mesh(geometry, fieldMaterial(kind));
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
      <FarPlain cut={cut} />
    </>
  );
};
