// 雪浪的几种体素形状，雪崩、一圈圈的雪浪、合拢的雪墙共用：waveGeometry 一段往前卷的浪，claw 浪尖伸出去的雪爪，slab 一片扁长的方块云。
import * as THREE from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { hash2, simplex2 } from '@engine/core/噪声.ts';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';

// 浪的剖面（x 往前、z 往上，都按浪高 1 写），从背后的脚下绕过浪尖到迎面的脚下
const profile: readonly [number, number][] = [
  [-1.45, 0], [-1.15, 0.13], [-0.88, 0.31], [-0.62, 0.55], [-0.38, 0.78], [-0.14, 0.94], [0.08, 1.0], [0.27, 0.96], [0.41, 0.84], [0.48, 0.68], [0.47, 0.60],
  [0.39, 0.66], [0.27, 0.755], [0.10, 0.765], [-0.06, 0.68], [-0.16, 0.52], [-0.18, 0.35], [-0.11, 0.20], [0.02, 0.09], [0.20, 0.03], [0.30, 0],
];
/** 浪唇、浪尖在剖面上的位置，挂雪爪、掉块用 */
export const lip: [number, number] = [0.47, 0.64];

export type WavePalette = { back: (h: number) => number; face: (stripe: number, h: number) => number; toe: (h: number) => number };
const snowPalette: WavePalette = {
  back: (h) => (h > 0.90 ? tiles.packed : h > 0.80 ? tiles.frost : h > 0.38 ? tiles.snow : tiles.powder),
  face: (stripe, h) => (stripe > 0.42 ? tiles.deep : stripe > 0.08 ? tiles.blue : stripe > -0.28 ? tiles.packed : h > 0.4 ? tiles.frost : tiles.ice),
  toe: (h) => (h > 0.66 ? tiles.packed : h > 0.44 ? tiles.blue : tiles.snow),
};

const lobeWide = 21;
/** 一段浪：tall 米高、lobeWide 米宽。两侧收低，拼起来是一道道浪头 */
export const waveGeometry = (seed: number, tall: number, palette: WavePalette = snowPalette) => {
  const noise = simplex2(seed), r = mulberry32(seed);
  const x0 = Math.ceil(tall * 1.62), nx = x0 + Math.ceil(tall * 0.75), nz = Math.ceil(tall * 1.12) + 2;
  const v = makeVoxels(nx, lobeWide, nz, [-x0, -lobeWide / 2, -1]);
  const phase = r() * 10;
  for (let j = 0; j < lobeWide; j++) {
    const s = (j + 0.5) / lobeWide - 0.5;
    const high = tall * (0.80 + 0.22 * Math.cos(s * Math.PI) + 0.07 * noise(j * 0.35, 1)), push = tall * 0.05 * noise(j * 0.22, 9) + tall * 0.07 * Math.cos(s * Math.PI);
    const pts = profile.map(([x, z], i): [number, number] => {
      const rough = i < 9 ? 1 + 0.045 * noise(i * 0.9 + phase, j * 0.28) : 1 + 0.02 * noise(i * 1.3, j * 0.4);
      return [x * high + push * z, z * high * rough];
    });
    for (let k = 0; k < nz; k++) {
      const z = k - 0.5;
      const cuts: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [xa, za] = pts[i]!, [xb, zb] = pts[(i + 1) % pts.length]!;
        if (za <= z !== zb <= z) cuts.push(xa + ((z - za) / (zb - za)) * (xb - xa));
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        const [from, to] = [cuts[c]!, cuts[c + 1]!];
        for (let i = Math.max(0, Math.round(from + x0)); i < Math.min(nx, Math.round(to + x0)); i++) {
          const h = hash2(i, j * 3 + k * 57, seed), ahead = to - (i - x0);
          // 迎面那层：纹路顺着浪面往上走，一道深一道浅；背上和浪尖是雪
          const hollow = z < high * 0.84 && ahead < 5;
          const stripe = noise(j * 0.34 + z * 0.045 + 3, z * 0.018 + phase);
          const base = z < high * 0.10 && ahead < 12;
          putTile(v, i, j, k, base ? palette.toe(h) : hollow ? palette.face(stripe, h) : palette.back(h));
        }
      }
    }
    // 脚下翻起来的乱块
    for (let i = 0; i < 5; i++) {
      const x = tall * (0.22 + 0.34 * r()), high2 = 1 + Math.floor(r() * tall * 0.10);
      for (let k = 0; k < high2; k++) putTile(v, Math.round(x + x0), j, k, palette.toe(r()));
    }
  }
  return voxelGeometry(v, { seed, skip: [5], glow: (i, _j, k) => (i > x0 - tall * 0.3 ? 0.28 + 0.3 * (k / nz) : 0.1) });
};

/** 一片方块雪烟、方块云：扁长一条，长边沿 y，两头碎开。雪崩拖的烟、漏斗的旋臂都用它 */
const slabGeometry = (seed: number) => {
  // 一片十米宽二十米长，一格 1.5 米：漏斗一次要几百片，格子不能再密
  const cell = 1.5, r = mulberry32(seed), nx = 6, ny = 15, nz = 3, v = makeVoxels(nx, ny, nz, [(-nx / 2) * cell, (-ny / 2) * cell, (-nz / 2) * cell], cell);
  const noise = simplex2(seed);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = Math.abs((j + 0.5) / ny - 0.5) * 2, high = Math.abs((k + 0.5) / nz - 0.5) * 2;
    const w = (1 - s ** 2.2) * (nx / 2) * (1 - 0.45 * high ** 2) + noise(j * 0.65, k * 1.2);
    if (Math.abs(i + 0.5 - nx / 2) < w) putTile(v, i, j, k, r() > 0.9 ? tiles.frost : k > 0 ? tiles.snow : tiles.powder);
  }
  return voxelGeometry(v, { seed });
};
const slabs = new Map<number, THREE.BufferGeometry>();
export const slab = (i: number) => {
  let g = slabs.get(i);
  if (!g) slabs.set(i, (g = slabGeometry(i * 9 + 2)));
  return g;
};

/** 雪爪：从地上立起来、往 +x 卷过去、越卷越细的一条方块雪浪，梢上散成几块。雪浪的浪头、雪崩的浪尖都用它 */
export const clawGeometry = (seed: number, long = 18, wide = 3.2, curl = 1) => {
  const r = mulberry32(seed), n = Math.ceil(long * 1.3), v = makeVoxels(n * 2, 11, n + 6, [-n * 0.6, -5.5, -3]);
  const put = (x: number, y: number, z: number, tile: number) => putTile(v, Math.floor(x + n * 0.6), Math.floor(y + 5.5), Math.floor(z + 3), tile);
  let x = 0, z = -2, turn = 0;
  for (let d = 0; d < long; d += 0.5) {
    const t = d / long, w = wide * (1 - t) ** 0.75 + 0.35;
    turn = (0.22 + 2.25 * t ** 1.5) * curl;
    x += Math.sin(turn) * 0.5;
    z += Math.cos(turn) * 0.5;
    for (let b = -w; b <= w; b++) for (let a = -w * 0.8; a <= w * 0.8; a++) {
      if (Math.abs(a) / (w * 0.8 + 0.1) + Math.abs(b) / (w + 0.1) > 1.35) continue;
      // 朝外（卷进去那面）是冰，背上是雪
      const inner = a > w * 0.15;
      const px = x + Math.cos(turn) * a, pz = z - Math.sin(turn) * a, h = hash2(Math.round(px), Math.round(b) + 20, seed);
      put(px, b, pz, inner ? (Math.round(b + 9) % 3 === 0 ? tiles.blue : h > 0.5 ? tiles.packed : tiles.ice) : t > 0.55 || h > 0.25 ? tiles.snow : tiles.frost);
    }
    if (t > 0.72 && r() > 0.45) put(x + Math.cos(turn - 0.6) * (1.5 + r() * 2.5), (r() - 0.5) * 5, z + (r() - 0.3) * 4, tiles.snow);
  }
  return voxelGeometry(v, { seed, glow: () => 0.3 });
};
const claws = new Map<number, THREE.BufferGeometry>();
export const claw = (i: number) => {
  let g = claws.get(i);
  if (!g) claws.set(i, (g = clawGeometry(i * 31 + 5, [18, 15, 20][i % 3]!, [3.2, 2.6, 3.4][i % 3]!)));
  return g;
};
