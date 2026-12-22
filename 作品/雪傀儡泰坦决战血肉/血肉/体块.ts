// 用一个「这一格里有没有肉」的函数雕形：轴对齐的一格格方块，只留露在外面的。獠牙冠、肉墙、骨刺根部的肉包、核对用的替身山都这么堆，和山体的方块对得上。
import { smoothstep01 } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';

export type Cell = { i: number; j: number; k: number; /** 露在外面的面：+x −x +y −y +z −z 各一位 */ open: number };
export type Box = readonly [i0: number, j0: number, k0: number, i1: number, j1: number, k1: number];

const around = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** box 里（含两头）有肉、且至少一面朝空的格子 */
export const surfaceCells = (solid: (i: number, j: number, k: number) => boolean, [i0, j0, k0, i1, j1, k1]: Box): Cell[] => {
  const [w, d, h] = [i1 - i0 + 3, j1 - j0 + 3, k1 - k0 + 3];
  const full = new Uint8Array(w * d * h);
  const at = (i: number, j: number, k: number) => (i - i0 + 1) + w * ((j - j0 + 1) + d * (k - k0 + 1));
  for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (solid(i, j, k)) full[at(i, j, k)] = 1;
  const out: Cell[] = [];
  for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (!full[at(i, j, k)]) continue;
    let open = 0;
    around.forEach(([a, b, c], f) => {
      if (!full[at(i + a, j + b, k + c)]) open |= 1 << f;
    });
    if (open) out.push({ i, j, k, open });
  }
  return out;
};

/** 三维值噪声，−1～1，格距 1（调用方自己除以想要的疙瘩大小） */
export const lump = (x: number, y: number, z: number, seed = 0) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smoothstep01(x - i), smoothstep01(y - j), smoothstep01(z - k)];
  let sum = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) sum += hash2(i + a, j + b, (k + c) * 131 + seed) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return sum * 2 - 1;
};
