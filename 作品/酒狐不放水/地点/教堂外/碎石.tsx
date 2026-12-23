// 地上的小碎石 `Pebbles`：给贴着地的机位一点看头，场边多、中间隔几格才有一粒，最大不过巴掌大，不绊脚。每粒是个小方块，颜色取基岩贴图那几档灰。放在场景坐标那层。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { mulberry32, smoothstep } from '@engine/core/数学.ts';
import { fractal } from '../基地/搭建.ts';
import { arenaGap, groundY, inPlot, trench } from './战场.ts';
import { petalArea } from './落花.ts';

const greys = ['#1f1d22', '#2b282e', '#3a363c', '#4a454a', '#5b5558'] as const;
type Part = { /** 竖槽劈开了 */ cut?: boolean; /** 世界劈成两半时只要刀口北边或南边的那些 */ half?: 'north' | 'south' };
const scatter = ({ cut, half }: Part) => {
  const rand = mulberry32(2203), out: { at: [number, number, number]; size: [number, number, number]; turn: number; tilt: number; grey: number }[] = [], { x0, x1, z0, z1 } = petalArea;
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) {
      const gap = arenaGap(x, z), heap = fractal(x, z, 6, 613);
      if (inPlot(x, z) || gap > 9) continue;
      const many = 0.05 + 0.5 * smoothstep(0.1, 0.55, heap) + 1.9 * smoothstep(-12, 3, gap) * smoothstep(-0.3, 0.4, heap);
      for (let i = Math.floor(many + rand()); i > 0; i--) {
        const s = 0.035 + 0.1 * rand() ** 2.4 * (gap > -6 ? 1.35 : 0.8), px = x + rand(), pz = z + rand();
        const p = { at: [px, -pz, groundY + s * 0.32] as [number, number, number], size: [s * (0.8 + 0.7 * rand()), s * (0.7 + 0.5 * rand()), s * (0.6 + 0.4 * rand())] as [number, number, number], turn: rand() * 6.28, tilt: (rand() - 0.5) * 0.7, grey: Math.floor(rand() * greys.length) };
        if (!(cut && px > trench.x0 - 0.2 && Math.abs(pz - trench.z) < trench.half + 0.2) && !(half && (half === 'north') !== pz < trench.z)) out.push(p);
      }
    }
  return out;
};
const build = (part: Part) => {
  const all = scatter(part), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), all.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  all.forEach((p, i) => {
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(p.tilt, p.tilt * 0.6, p.turn)), new THREE.Vector3(...p.size)));
    mesh.setColorAt(i, new THREE.Color(greys[p.grey]));
  });
  mesh.name = '战场-碎石';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};
export const Pebbles: React.FC<Part> = ({ cut, half }) => <primitive object={useMemo(() => build({ cut, half }), [cut, half])} />;
