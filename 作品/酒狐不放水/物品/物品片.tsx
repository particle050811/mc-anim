// 掉落物那样立着的物品片：会动的贴图（竖排的帧）一帧一张材质，薄薄叠五层当厚度。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { png } from '@engine/model/贴图.ts';

const materials = new Map<string, THREE.MeshBasicMaterial[]>();
const materialOf = (file: string, frame: number) => {
  let list = materials.get(file);
  if (!list) {
    const image = png(file), size = image.w;
    list = Array.from({ length: image.h / size }, (_, i) => {
      const px = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) px.set(image.px.subarray((i * size + y) * size * 4, (i * size + y + 1) * size * 4), (size - 1 - y) * size * 4);
      const map = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
      map.colorSpace = THREE.SRGBColorSpace;
      map.magFilter = map.minFilter = THREE.NearestFilter;
      map.needsUpdate = true;
      return new THREE.MeshBasicMaterial({ map, alphaTest: 0.1, side: THREE.DoubleSide, toneMapped: false });
    });
    materials.set(file, list);
  }
  return list[Math.floor(frame) % list.length]!;
};
/** at 是中心，turn 绕竖轴转多少弧度，size 边长（格），frame 播到第几帧 */
export const ItemCard: React.FC<{ file: string; at: V3; turn: number; size: number; frame: number }> = ({ file, at, turn, size, frame }) => (
  <group position={at} rotation={[0, 0, turn]} scale={size}>
    {[-0.03, -0.015, 0, 0.015, 0.03].map((d) => (
      <mesh key={d} position={[0, d, 0]} rotation={[Math.PI / 2, 0, 0]} material={materialOf(file, frame)}><planeGeometry args={[1, 1]} /></mesh>
    ))}
  </group>
);
/** 拿在手里的物品片：立在 XY 平面里（单位随外层），厚一像素 */
export const ItemPlate: React.FC<{ file: string; size: number }> = ({ file, size }) => (
  <group scale={size}>
    {[-0.03, -0.015, 0, 0.015, 0.03].map((d) => (
      <mesh key={d} position={[0, 0, d]} material={materialOf(file, 0)}><planeGeometry args={[1, 1]} /></mesh>
    ))}
  </group>
);
