// 边城：6-2-6 从两千米高空远远看到、6-3 一镜到底从高空落进城里的那座边城。坐标：原点在城中心地面，Z 朝上，北 = +Y；城门朝北。
// 第五轮机械动力重做：在保持 480×400 占地、地面标高与全部旧段红线不变的前提下，平滑挂载 机械动力/渲染器.tsx（<MechTownLayer />）
// 三层动静分离引擎；B1（城墙门楼角塔）、B2（地标运河滑索）、B3（全城工坊街区）各自独立开关切入，旧段零破坏。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { BORDER_TOWN, innerBounds, buildTown, buildMechTown, HIDE_LEGACY_FALL_POOL } from './布局.ts';
import { mergeToCuboids, blockIndex, cuboidMesh } from './渲染.ts';
import type { Cuboid } from './体素.ts';
import { mergeHouses, houseMesh } from './蓝图.ts';
import { PoolWater } from './水池.tsx';
import { isMechPartEmpty, type MechScenePart } from './机械动力/类型.ts';
import { MechTownLayer } from './机械动力/渲染器.tsx';

export { BORDER_TOWN };

// 城（地面以外的全部）：第一次用到时搭一次，之后各帧、各处共用同一份几何与机械动力三层场景片。
let townSrc: {
  town: THREE.InstancedMesh | null;
  houses: THREE.InstancedMesh | null;
  mech: MechScenePart;
} | null = null;

const townMeshes = () => {
  if (!townSrc) {
    const { v: grid, g: houseGrid } = buildTown();
    const townCuboids = mergeToCuboids(grid);
    const houseCuboids = mergeHouses(houseGrid);
    townSrc = {
      town: townCuboids.length > 0 ? cuboidMesh(townCuboids) : null,
      houses: houseCuboids.length > 0 ? houseMesh(houseCuboids) : null,
      mech: buildMechTown(),
    };
  }
  return townSrc;
};

// 地面：一层石半砖（平滑石台阶，顶面 z = 0.5），铺满城墙里面和城门洞。
// 洞：地面上挖掉的一块 [x0, y0, x1, y1]（城的局部坐标）。6-3-6 李樱一锤砸穿地面，坑和竖井由镜头自己画，这里把那一块地面留空；不给就是整块
const floorCuboids = (holeRect?: number[]): Cuboid[] => {
  const slab = blockIndex('平滑石台阶');
  const out: Cuboid[] = [];
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    if (x1 > x0 && y1 > y0) out.push([x0, y0, 0, x1 - x0, y1 - y0, 0.5, slab]);
  };
  const innerX = innerBounds.x;
  const innerY = innerBounds.y;
  rect(-12, innerY, 12, innerY + 8); // 城门洞
  if (!holeRect) rect(-innerX, -innerY, innerX, innerY);
  else {
    const [hx0, hy0, hx1, hy1] = holeRect;
    rect(-innerX, -innerY, innerX, hy0); // 南
    rect(-innerX, hy1, innerX, innerY); // 北
    rect(-innerX, hy0, hx0, hy1); // 西
    rect(hx1, hy0, innerX, hy1); // 东
  }
  return out;
};
const floorCache = new Map<string, THREE.InstancedMesh>();
const floorMesh = (holeRect?: number[]) => {
  const key = holeRect ? holeRect.join(',') : '';
  let mesh = floorCache.get(key);
  if (!mesh) floorCache.set(key, (mesh = cuboidMesh(floorCuboids(holeRect))));
  return mesh;
};
// 同一份几何在一个场景里可能挂两次（每个 <primitive> 要自己的对象），所以每处新建一个 InstancedMesh，共用几何、材质和实例矩阵
const shareMesh = (src: THREE.InstancedMesh | null) => {
  if (!src) return null;
  const mesh = new THREE.InstancedMesh(src.geometry, src.material as THREE.Material, src.count);
  mesh.instanceMatrix = src.instanceMatrix;
  mesh.boundingBox = src.boundingBox;
  mesh.boundingSphere = src.boundingSphere;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

export const BorderTown: React.FC<{ holeRect?: number[] }> = ({ holeRect: holeRect }) => {
  const key = holeRect ? holeRect.join(',') : '';
  const src = townMeshes();
  const town = useMemo(() => shareMesh(src.town), [src.town]);
  const houses = useMemo(() => shareMesh(src.houses), [src.houses]);
  const floor = useMemo(() => shareMesh(floorMesh(holeRect)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasMech = !isMechPartEmpty(src.mech);
  return (
    <group>
      {town && <primitive object={town} />}
      {houses && <primitive object={houses} />}
      {floor && <primitive object={floor} />}
      {!HIDE_LEGACY_FALL_POOL && <PoolWater />}
      {hasMech && <MechTownLayer part={src.mech} />}
    </group>
  );
};
