// 一大把散开的方块：每帧按时间把位置、大小、转角、料写进一个 InstancedMesh。碎冰、雪浪、雪阵、结霜都走这里。
// 竖着拉长的块（tall > 1）当一摞用，块边和花纹照块重复，几千根柱子也只是几千个盒子。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../手书/画布.tsx';
import { iceMaterial } from './材质.ts';
import { cubeGeometry, makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';

/** glow 0～1 透光，过 1 是真发光；whiten 0～1 往白里推，2 以上换成云料：不吃灯，小数部分是亮度；tall 是当几块高的一摞 */
export type BlockLook = { tile: number; glow?: number; whiten?: number; tall?: number };
export type BlockPen = {
  /** 摆正的块：中心、三边长（米） */
  box: (at: V3, size: V3 | number, look: BlockLook) => void;
  /** 转过的块：绕 axis 转 angle 弧度 */
  spun: (at: V3, size: V3 | number, axis: V3, angle: number, look: BlockLook) => void;
  /** 自己给矩阵 */
  placed: (matrix: THREE.Matrix4, look: BlockLook) => void;
};

/** 同一批实例能用的几何要各带一份 iLook，所以每个网格克隆一次几何外壳（顶点数据共用） */
const shell = (source: THREE.BufferGeometry, max: number) => {
  const g = new THREE.BufferGeometry();
  for (const name of Object.keys(source.attributes)) g.setAttribute(name, source.attributes[name]!);
  g.setIndex(source.index);
  g.setAttribute('iLook', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
  return g;
};

let unitCube: THREE.BufferGeometry | null = null;
const cube = () => (unitCube ??= cubeGeometry());

/** 一团缺角的碎块（边长约 1，中心在原点）：三格见方，随机少几格。冰崩碎、雪块炸开都用它 */
const chunks = new Map<number, THREE.BufferGeometry>();
export const chunkGeometry = (seed: number) => {
  let g = chunks.get(seed);
  if (!g) {
    const n = 4, v = makeVoxels(n, n, n, [-0.5, -0.5, -0.5], 1 / n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const corner = [i, j, k].filter((x) => x === 0 || x === n - 1).length;
      if (hash2(i + seed * 7, j * 5 + k * 31, seed) < corner * 0.27) continue;
      putTile(v, i, j, k, tiles.snow);
    }
    g = voxelGeometry(v, { spin: true, seed });
    chunks.set(seed, g);
  }
  return g;
};

export type BlocksProps = {
  /** 最多几块 */
  max: number;
  /** 这一帧有哪些块 */
  draw: (pen: BlockPen) => void;
  geometry?: THREE.BufferGeometry;
  material?: THREE.Material;
  id?: number;
  weight?: number;
  reach?: number;
  /** 一块料有多大（米），管描边粗细 */
  unit?: number;
  shadow?: boolean;
  /** 真 = 不跟着山摆 */
  still?: boolean;
  /** 从第几个顶点序号画起，前面的不画（冰枪从阵心往外长时，还没出来的那截） */
  from?: number;
};
export const Blocks: React.FC<BlocksProps> = ({ max, draw, geometry, material, id = 22, weight = 0.8, reach = 4, unit = 1, shadow = true, still = false, from = 0 }) => {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(shell(geometry ?? cube(), max), material ?? iceMaterial(), max);
    m.frustumCulled = false;
    return m;
  }, [geometry, material, max]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  mesh.geometry.setDrawRange(from, Infinity);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  const matrices = mesh.instanceMatrix.array as Float32Array;
  const looks = mesh.geometry.attributes.iLook!.array as Float32Array;
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), a = new THREE.Vector3();
  let n = 0;
  const finish = (look: BlockLook) => {
    looks.set([look.tile - 1, look.glow ?? 0, look.whiten ?? 0, look.tall ?? 1], n * 4);
    n++;
  };
  const placed: BlockPen['placed'] = (matrix, look) => {
    if (n >= max) return;
    matrix.toArray(matrices, n * 16);
    finish(look);
  };
  draw({
    placed,
    box: (at, size, look) => {
      if (n >= max) return;
      const [x, y, z] = typeof size === 'number' ? [size, size, size] : size;
      if (x <= 1e-4 || z <= 1e-4) return;
      matrices.set([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, at[0], at[1], at[2], 1], n * 16);
      finish(look);
    },
    spun: (at, size, axis, angle, look) => {
      const [x, y, z] = typeof size === 'number' ? [size, size, size] : size;
      if (x <= 1e-4 || z <= 1e-4) return;
      placed(m4.compose(p.set(...at), q.setFromAxisAngle(a.set(...axis).normalize(), angle), s.set(x, y, z)), look);
    },
  });
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.attributes.iLook!.needsUpdate = true;
  return (
    <Ink id={id} weight={weight} reach={reach} unit={unit} still={still}>
      <primitive object={mesh} />
    </Ink>
  );
};

/** 向量小工具（冰雪组件共用，元组进元组出） */
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unitOf = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** 垂直于 n 的两根轴，第二根尽量朝上 */
export const planeOf = (n: V3): [V3, V3] => {
  const side = unitOf(cross(Math.abs(n[2]) < 0.95 ? [0, 0, 1] : [0, 1, 0], n));
  return [side, cross(n, side)];
};
