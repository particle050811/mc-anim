// 一格一格的方块堆成一个几何：被挡住的面不画，每个面记下四条边挨着什么（同一平面、凹角、凸角），方块材质.ts 照它画方块缝。
// 泰坦（一格 1 米）和小雪傀儡的南瓜头、破口（一格是一个贴图像素）共用。坐标 Z 朝上，正面朝 −y。
// 分成 rim、inner 两份几何：rim 是整堆外框上的格子，描粗线；inner 是面里头的凹凸，描细线，免得白身子上爬满黑框。
import * as THREE from 'three';
import { hash2 } from '@engine/core/噪声.ts';
import type { V3 } from '@engine/core/坐标.ts';

/** 面朝哪：0 −x、1 +x、2 −y（正面）、3 +y、4 底、5 顶 */
export type FaceDir = 0 | 1 | 2 | 3 | 4 | 5;
export type Rgb = readonly [number, number, number];
export type FaceLook = {
  /** 细节贴图用第几块（方块材质.ts 的 tileNames） */
  tile: number;
  /** 线性颜色 */
  color: Rgb;
  /** 发光：第几路（方块材质.ts 的 glowSlots，0 不发光）、强度倍数 */
  glow?: readonly [number, number];
};
export type BlockPile = {
  size: V3;
  /** 格 (0, 0, 0) 的最小角在物体坐标里的位置（格） */
  origin: V3;
  solid: (x: number, y: number, z: number) => boolean;
  /** 这一格有多高 0～1（雪层），不给都是 1 */
  height?: (x: number, y: number, z: number) => number;
  look: (x: number, y: number, z: number, dir: FaceDir) => FaceLook;
  /** 这一格算不算外框（描粗线）。不给 = 格子范围最外一圈 */
  rim?: (x: number, y: number, z: number) => boolean;
  seed?: number;
};
export type PileGeometry = { rim: THREE.BufferGeometry; inner: THREE.BufferGeometry; triangles: number };

// 每个朝向：法线、面里往右、往上（从外面看）
const axes: readonly [V3, V3, V3][] = [
  [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
  [[0, 0, -1], [1, 0, 0], [0, -1, 0]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
];

type Buffers = { pos: number[]; nor: number[]; uv: number[]; col: number[]; face: number[]; edge: number[]; seam: number[]; tile: number[]; glow: number[]; idx: number[] };
const emptyBuffers = (): Buffers => ({ pos: [], nor: [], uv: [], col: [], face: [], edge: [], seam: [], tile: [], glow: [], idx: [] });

const toGeometry = (b: Buffers) => {
  const g = new THREE.BufferGeometry();
  const put = (name: string, data: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  put('position', b.pos, 3);
  put('normal', b.nor, 3);
  put('uv', b.uv, 2);
  put('color', b.col, 3);
  put('hbFace', b.face, 2);
  put('hbEdge', b.edge, 4);
  put('hbSeam', b.seam, 4);
  put('hbTile', b.tile, 1);
  put('hbGlow', b.glow, 2);
  g.setIndex(b.idx);
  return g;
};

/** 缝的深浅：条条都在，深浅三档，像手画的，不像瓷砖。两边的面算出来一样 */
const seamStrength = (x: number, y: number, z: number, dir: number, along: number, seed: number) => {
  const k = hash2(x * 31 + z * 7, y * 17 + dir * 101 + along * 53, seed);
  return k < 0.4 ? 0.34 : k < 0.75 ? 0.56 : 0.9;
};

export const buildPile = (pile: BlockPile): PileGeometry => {
  const [nx, ny, nz] = pile.size;
  const [ox, oy, oz] = pile.origin;
  const seed = pile.seed ?? 1;
  const filled = new Uint8Array(nx * ny * nz);
  const tall = new Float32Array(nx * ny * nz);
  const at = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? -1 : x + nx * (y + ny * z));
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        if (pile.solid(x, y, z)) {
          filled[at(x, y, z)] = 1;
          tall[at(x, y, z)] = pile.height?.(x, y, z) ?? 1;
        }
  const heightAt = (x: number, y: number, z: number) => {
    const i = at(x, y, z);
    return i < 0 || !filled[i] ? 0 : tall[i]!;
  };
  const isRim = pile.rim ?? ((x: number, y: number, z: number) => x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1);
  const out = { rim: emptyBuffers(), inner: emptyBuffers() };
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const h = heightAt(x, y, z);
        if (h <= 0) continue;
        const buf = isRim(x, y, z) ? out.rim : out.inner;
        for (let dir = 0 as FaceDir; dir < 6; dir++) {
          const [n, r, u] = axes[dir]!;
          const beside = heightAt(x + n[0], y + n[1], z + n[2]);
          // 顶面：自己不满一格就露着；侧面：隔壁不比自己矮才挡得住；底面：下面那格要是满的
          if (dir === 5 ? h >= 1 && beside > 0 : dir === 4 ? beside >= 1 : beside >= h) continue;
          const look = pile.look(x, y, z, dir as FaceDir);
          const upright = u[2] === 1;
          // 从外面看：左下、右下、右上、左上
          const corners = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
          const base = buf.pos.length / 3;
          const center = [x + 0.5 + n[0] * 0.5, y + 0.5 + n[1] * 0.5, z + 0.5 + n[2] * 0.5];
          for (const [a, b] of corners) {
            const p = [0, 1, 2].map((i) => center[i]! + r[i as 0]! * (a - 0.5) + u[i as 0]! * (b - 0.5));
            if (dir === 5) p[2] = z + h;
            else if (upright && b === 1) p[2] = z + h;
            const v = upright ? b * h : b;
            buf.pos.push(p[0]! + ox, p[1]! + oy, p[2]! + oz);
            buf.nor.push(...n);
            buf.col.push(...look.color);
            buf.face.push(a, v);
            // 四条边的距离：左、右、下、上
            buf.edge.push(a, 1 - a, v, upright ? h - v : 1 - v);
            buf.tile.push(look.tile);
            buf.glow.push(look.glow?.[0] ?? 0, look.glow?.[1] ?? 0);
            // 一格一个影子像素：面里的格坐标 ÷ 16，配材质里 16 × snap 见方的白图
            buf.uv.push((r[0] * p[0]! + r[1] * p[1]! + r[2] * p[2]!) / 16, (u[0] * p[0]! + u[1] * p[1]! + u[2] * p[2]!) / 16);
          }
          const sides: readonly V3[] = [[-r[0], -r[1], -r[2]], r, [-u[0], -u[1], -u[2]], u];
          const seams = sides.map((e, i) => {
            const flat = heightAt(x + e[0], y + e[1], z + e[2]);
            const front = heightAt(x + e[0] + n[0], y + e[1] + n[1], z + e[2] + n[2]);
            if (front > 0 && !(dir === 5 && h < 1)) return 0.7;
            if (dir === 5) return Math.abs(flat - h) < 0.01 ? seamStrength(x + Math.min(e[0], 0), y + Math.min(e[1], 0), z, dir, i >> 1, seed) : flat > h ? 0.7 : -1;
            if (flat <= 0) return -1;
            return seamStrength(x + Math.min(e[0], 0), y + Math.min(e[1], 0), z + Math.min(e[2], 0), dir, i >> 1, seed);
          });
          for (let k = 0; k < 4; k++) buf.seam.push(...seams);
          buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
  return { rim: toGeometry(out.rim), inner: toGeometry(out.inner), triangles: (out.rim.idx.length + out.inner.idx.length) / 3 };
};

/** 沿面的法线往外看，这一格前面还有没有别的格子挡着（没有 = 从正外面看得见，用外皮的颜色） */
export const openOutward = (solid: BlockPile['solid'], size: V3, x: number, y: number, z: number, dir: FaceDir) => {
  const [n] = axes[dir]!;
  for (let p = [x + n[0], y + n[1], z + n[2]]; p[0]! >= 0 && p[1]! >= 0 && p[2]! >= 0 && p[0]! < size[0] && p[1]! < size[1] && p[2]! < size[2]; p = [p[0]! + n[0], p[1]! + n[1], p[2]! + n[2]])
    if (solid(p[0]!, p[1]!, p[2]!)) return false;
  return true;
};
