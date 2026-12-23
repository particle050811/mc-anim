// 3-02 镜头扎进基岩时四周刷过去的方块：镜头走的那条道凿成一口竖井，只在镜头进了地面以下才画，井壁是基岩和下界岩。
// 地面网格里实心方块之间的面都省掉了，镜头直接穿进去会看见一片空，所以另外搭这一圈。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { baseMaterial } from '../../地点/基地/材质.ts';
import { Builder, hash } from '../../地点/基地/搭建.ts';
import { buildMeshes } from '../../地点/基地/网格.ts';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';

/** 井口（格）：x、z 各四格宽，包住镜头和紫线 */
const well = { x0: 50, x1: 54, z0: 128, z1: 132, bottom: -1 } as const;
let built: THREE.Mesh[] | undefined;
const walls = () => {
  if (built) return built;
  const b = new Builder([well.x0 - 1, well.bottom, well.z0 - 1], [well.x1 + 1, groundY, well.z1 + 1]);
  for (let y = well.bottom; y < groundY; y++)
    for (let z = well.z0 - 1; z <= well.z1; z++)
      for (let x = well.x0 - 1; x <= well.x1; x++) {
        const inside = x >= well.x0 && x < well.x1 && z >= well.z0 && z < well.z1;
        const depth = groundY - 1 - y, bed = depth < 5 && (depth === 0 || hash(x, y, z, 80) < 1 - depth * 0.2);
        // 井壁参差：每层缩进来一点，刷过去有层次
        const jut = inside && (x === well.x0 || x === well.x1 - 1 || z === well.z0 || z === well.z1 - 1) && hash(x, y, z, 91) < 0.42 && !(Math.abs(x + 0.5 - pillar.x) < 1 && Math.abs(z + 0.5 - pillar.z) < 1);
        if (!inside || jut) b.put(x, y, z, bed ? 'minecraft:bedrock' : hash(x, y, z, 84) < 0.2 ? 'minecraft:blackstone' : 'minecraft:netherrack', 'ground');
      }
  b.finish();
  return (built = buildMeshes({ grid: b }).parts.map(({ 种类: kind, geometry }) => new THREE.Mesh(geometry, baseMaterial(kind))));
};
export const Shaft: React.FC<{ eyeZ: number }> = ({ eyeZ }) => {
  const meshes = useMemo(() => walls(), []);
  if (eyeZ >= groundY - 0.05) return null;
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
};
