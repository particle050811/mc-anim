// 教堂门外的战场整块：方块网格（没劈和劈开两版）、地上的小碎石（碎石.tsx）、网格外的平地（远地.tsx）。放在 <ZUp> 里用，坐标和 粉色教堂 的网格同一套，天和灯在 天光.tsx。
// 网格每页只建一次，各段共用；劈开那版只在世界斩以后才建。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { baseLight, cutoutDepth } from '../基地/材质.ts';
import type { Builder } from '../基地/搭建.ts';
import { buildMeshes, type BaseMeshes } from '../基地/网格.ts';
import { hellUniforms } from './地狱天.ts';
import { Pebbles } from './碎石.tsx';
import { buildField, trench } from './战场.ts';
import { fieldMaterial } from './战场材质.ts';
import { FarPlain, farSize } from './远地.tsx';

/** 上头没有叶子的那些面是树冠的边：顶边记 200、底边记 0，写进 tint 用不到的第四位（没记过的是 255），材质照它勾一圈亮边 */
export const markCrowns = (geometry: THREE.BufferGeometry, b: Builder) => {
  const [pos, nor, tile, tint] = ['position', 'normal', 'tile', 'tint'].map((k) => geometry.getAttribute(k).array) as [Float32Array, Int8Array, Uint16Array, Uint8Array];
  for (let q = 0; q < pos.length / 12; q++) {
    if (tile[q * 16 + 3] !== 2) continue;
    const mid = [0, 1, 2].map((i) => (pos[q * 12 + i]! + pos[q * 12 + 3 + i]! + pos[q * 12 + 6 + i]! + pos[q * 12 + 9 + i]!) / 4), [nx, ny, nz] = [nor[q * 16]! / 254, nor[q * 16 + 1]! / 254, nor[q * 16 + 2]! / 254];
    const open = b.get(Math.floor(mid[0]! - nx), Math.floor(mid[2]! - nz) + 1, -Math.floor(mid[1]! - ny) - 1) === '';
    for (let k = 0; k < 4; k++) tint[(q * 4 + k) * 4 + 3] = !open || nz < -0.2 ? 0 : nz > 0.2 ? 80 : pos[(q * 4 + k) * 3 + 2]! > mid[2]! ? 200 : 0;
  }
};
const built = new Map<boolean, BaseMeshes>();
export const fieldMeshes = (cut: boolean) => {
  let m = built.get(cut);
  if (!m) {
    const grid = buildField(cut);
    built.set(cut, (m = buildMeshes({ grid })));
    for (const p of m.parts) if (p.种类 === '镂空') markCrowns(p.geometry, grid);
  }
  return m;
};
/** 石灯、灯笼跟着天光走：抽空那一小节只剩一点亮，星光底下也压一截。每一刻画场地以前调一次 */
export const lightLamps = () => {
  const [dim, , star] = hellUniforms.hellMood.value.toArray(), lamp = (1 - 0.93 * dim!) * (1 - 0.6 * star!);
  baseLight.block.value = 3 * lamp;
  baseLight.glow.value = 1.6 * (0.12 + 0.88 * lamp);
  baseLight.floor.value = 0.1;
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
  lightLamps();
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
      <Pebbles cut={cut} />
      <FarPlain cut={cut} />
    </>
  );
};
