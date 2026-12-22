// 雪崩堆出来的雪坡：泰坦踩着它逼到山顶跟前（S20b～S23b）。高低在 雪坡形.ts；这里堆成和地形对齐的 1 米方块，再撒上雪崩带来的大冰雪块。
// 只在决战舞台上用，放进画面的 content。山跟着拍子摆时，靠山那头的坡一起动。
import React from 'react';
import * as THREE from 'three';
import { lerp, mulberry32, rad } from '@engine/core/数学.ts';
import { stages } from '../地点/舞台表.ts';
import { Blocks } from '../冰雪/散块.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from '../冰雪/体素.ts';
import { pressAt } from './S20b-光束/镜头.ts';
import { rampBounds, rampHeight } from './雪坡形.ts';

/** 舞台和地形的方块差几度：坡按地形的格子堆，接缝处的方块才对得齐 */
const turn = rad(-stages.battle.heading - 180);
const toStage = (x: number, y: number) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)] as const;

let built: THREE.BufferGeometry | null = null;
const rampGeometry = () => {
  if (built) return built;
  const { x: [x0, x1], y: [y0, y1], floor } = rampBounds, top = 146;
  const v = makeVoxels(x1 - x0, y1 - y0, top - floor, [x0, y0, floor]);
  const heights = new Float32Array(v.nx * v.ny);
  for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
    const h = rampHeight(...toStage(x0 + i + 0.5, y0 + j + 0.5));
    heights[j * v.nx + i] = h;
  }
  // 孤零零戳出来的一柱削平：一格最多比四邻里第二高的高两格
  const around = (i: number, j: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => heights[Math.min(v.ny - 1, Math.max(0, j + b!)) * v.nx + Math.min(v.nx - 1, Math.max(0, i + a!))]!).sort((a, b) => b - a)[1]!;
  for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
    const h = Math.min(heights[j * v.nx + i]!, around(i, j) + 2);
    for (let k = 0; k < v.nz && floor + k + 0.5 < h; k++) putTile(v, i, j, k, tiles.snow);
  }
  // 雪崩里夹的大块：半埋着，靠坡脚多、沟里没有
  const r = mulberry32(83);
  for (let n = 0; n < 150; n++) {
    const i = Math.floor(r() * v.nx), j = Math.floor(r() * v.ny), h = heights[j * v.nx + i]!, size = 2 + Math.floor(r() ** 2 * 4), ice = r();
    const [sx, sy] = toStage(x0 + i, y0 + j);
    if (h < floor + 4 || (Math.abs(sy - pressAt[1]) < 20 && sx < pressAt[0] + 18)) continue;
    const k0 = Math.floor(h - floor - size * lerp(0.35, 0.7, r()));
    for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) for (let c = 0; c < size; c++) {
      const edge = [a, b, c].filter((q) => q === 0 || q === size - 1).length;
      if (edge === 3 && size > 2) continue;
      putTile(v, i + a, j + b, k0 + c, ice > 0.72 ? tiles.packed : ice > 0.6 ? tiles.frost : tiles.snow);
    }
  }
  return (built = voxelGeometry(v, { seed: 4, skip: [5] }));
};
const still = new THREE.Matrix4();

export const SnowRamp: React.FC = () => (
  <group rotation={[0, 0, turn]}>
    <Blocks max={1} geometry={rampGeometry()} id={28} weight={0.55} reach={8} unit={2} draw={(pen) => pen.placed(still, { tile: tiles.snow })} />
  </group>
);
