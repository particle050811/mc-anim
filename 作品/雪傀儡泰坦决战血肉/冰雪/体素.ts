// 体素拼块：先在格子里写「哪一格是什么料」，再变成只有外露面的网格。冰锥、雪崩、雪阵、冰枪都用它，一次建好、整块摆动，不逐帧重建。
// 每个面带四样东西给材质（材质.ts）用：面内坐标（描块边）、四条边是凸棱还是凹缝还是平接、角上的遮蔽、前方有多空旷（棱脊亮、缝里深）。
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { hash2 } from '@engine/core/噪声.ts';

/** 料：0 是空。顺序就是贴图条里从左到右的顺序（材质.ts 的 tileImages），加料两边一起加 */
export const tiles = { none: 0, snow: 1, powder: 2, frost: 3, ice: 4, packed: 5, blue: 6, deep: 7 } as const;
export type Tile = number;

/** nx × ny × nz 格，格 (0,0,0) 的最小角在 origin，一格 unit 米 */
export type Voxels = { nx: number; ny: number; nz: number; origin: V3; unit: number; cells: Uint8Array };

export const makeVoxels = (nx: number, ny: number, nz: number, origin: V3 = [0, 0, 0], unit = 1): Voxels => ({ nx, ny, nz, origin, unit, cells: new Uint8Array(nx * ny * nz) });

export const putTile = (v: Voxels, i: number, j: number, k: number, tile: Tile) => {
  if (i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz) return;
  v.cells[(k * v.ny + j) * v.nx + i] = tile;
};
export const tileAt = (v: Voxels, i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz ? 0 : v.cells[(k * v.ny + j) * v.nx + i]!);

// 六个面：法线、面内的横（从外面看往右）和竖（往上；顶面底面竖向取 y）
const faceAxes: readonly { n: V3; u: V3; v: V3 }[] = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, -1, 0], v: [0, 0, 1] },
  { n: [0, 1, 0], u: [-1, 0, 0], v: [0, 0, 1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const corners: readonly [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];

export type VoxelOptions = {
  /** 这一格透出多少光 0～1（冰芯、尖端给大些） */
  glow?: (i: number, j: number, k: number) => number;
  /** 贴图要不要按格乱转。冰柱这种有纹理走向的不转 */
  spin?: boolean;
  seed?: number;
  /** 不要哪几个朝向的面（序号同 faceAxes），埋在地里、背后看不见的省掉 */
  skip?: readonly number[];
};

/** 格子 → 网格。只出外露面，一格一个四边形（合并成大面会丢掉块边） */
export const voxelGeometry = (v: Voxels, { glow, spin = true, seed = 0, skip = [] }: VoxelOptions = {}) => {
  const { nx, ny, nz, cells, unit, origin } = v;
  let quads = 0;
  const step = [1, -1, nx, -nx, nx * ny, -nx * ny];
  const inside = (i: number, j: number, k: number) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz;
  const solid = (i: number, j: number, k: number) => inside(i, j, k) && cells[(k * ny + j) * nx + i]! !== 0;
  const open = (i: number, j: number, k: number, f: number) => {
    const { n } = faceAxes[f]!;
    const [a, b, c] = [i + n[0], j + n[1], k + n[2]];
    return !inside(a, b, c) || cells[(k * ny + j) * nx + i + step[f]!] === 0;
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!cells[(k * ny + j) * nx + i]) continue;
    for (let f = 0; f < 6; f++) if (!skip.includes(f) && open(i, j, k, f)) quads++;
  }
  const position = new Float32Array(quads * 12), normal = new Float32Array(quads * 12);
  const cell = new Uint8Array(quads * 16), edge = new Uint8Array(quads * 16), look = new Uint8Array(quads * 16);
  const index = new Uint32Array(quads * 6);
  let q = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const tile = cells[(k * ny + j) * nx + i]!;
    if (!tile) continue;
    for (let f = 0; f < 6; f++) {
      if (skip.includes(f) || !open(i, j, k, f)) continue;
      const { n, u, v: w } = faceAxes[f]!;
      const at = (a: number, b: number, c: number) => solid(i + u[0] * a + w[0] * b + n[0] * c, j + u[1] * a + w[1] * b + n[1] * c, k + u[2] * a + w[2] * b + n[2] * c);
      // 四条边：左右下上。邻格空 = 凸棱（255），邻格前面又有一格 = 凹缝（128），平接 0
      const side = (a: number, b: number) => (at(a, b, 1) ? 128 : at(a, b, 0) ? 0 : 255);
      const sides = [side(-1, 0), side(1, 0), side(0, -1), side(0, 1)];
      let free = 0;
      for (let c = 1; c <= 3; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (!at(a, b, c)) free++;
      const wide = Math.round((free / 75) * 255);
      const light = Math.round(Math.min(1, Math.max(0, glow ? glow(i, j, k) : 0)) * 255);
      const jitter = Math.round(hash2(i + seed * 91, j * 7 + k * 131) * 255);
      const turn = spin ? Math.floor(hash2(i * 13 + f, j * 17 + k * 29, seed + 5) * 4) : 0;
      corners.forEach(([a, b], c) => {
        const p = (q * 4 + c) * 3, o = (q * 4 + c) * 4;
        for (let axis = 0; axis < 3; axis++) {
          const base = [i, j, k][axis]!;
          const corner = base + 0.5 + n[axis]! * 0.5 + u[axis]! * (a - 0.5) + w[axis]! * (b - 0.5);
          position[p + axis] = origin[axis]! + corner * unit;
          normal[p + axis] = n[axis]!;
        }
        // 角遮蔽照游戏的平滑光照：贴着这个角的三格里有几格挡着
        const [sa, sb] = [a ? 1 : -1, b ? 1 : -1];
        const s1 = at(sa, 0, 1), s2 = at(0, sb, 1);
        const shut = s1 && s2 ? 3 : (s1 ? 1 : 0) + (s2 ? 1 : 0) + (at(sa, sb, 1) ? 1 : 0);
        cell[o] = a * 255;
        cell[o + 1] = b * 255;
        cell[o + 2] = 255 - shut * 70;
        cell[o + 3] = wide;
        edge.set(sides, o);
        look[o] = tile - 1;
        look[o + 1] = light;
        look[o + 2] = jitter;
        look[o + 3] = turn;
      });
      index.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
      q++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aCell', new THREE.BufferAttribute(cell, 4, true));
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4, true));
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
};

/** 边长 1、中心在原点的单块，六面都有凸棱；散落的碎块用它配 InstancedMesh，料由实例属性 iLook 给 */
export const cubeGeometry = () => {
  const v = makeVoxels(1, 1, 1, [-0.5, -0.5, -0.5]);
  putTile(v, 0, 0, 0, tiles.snow);
  return voxelGeometry(v, { spin: false });
};

export const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3;
