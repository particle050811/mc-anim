// 肉山一层一层的截面：主峰那一块（和别的塔分开算）的中心、等效半径、边界。山顶坐头、定挖框都照它。
import { kindOf, surfaceTops, type Columns } from './瓦片.ts';

const gap = 6;
export type Slice = { y: number; x: number; z: number; radius: number; box: [number, number, number, number] };

/** y 这一层里 axis 旁边最大的那一片血肉；内腔算在里面（山是空心的，等效半径按外轮廓） */
export const sliceAt = (c: Columns, y: number, axis: { x: number; z: number }): Slice | null => {
  const { width, depth } = c, flesh = c.states.map((s) => kindOf(s) === 2);
  const solid = new Uint8Array(width * depth);
  for (let i = 0; i < solid.length; i++) {
    const col = c.runs[i]!;
    let k = 0;
    while (col[k]! > y) k += 3;
    if (flesh[col[k + 1]!]) solid[i] = 1;
  }
  const flood = (seeds: number[], open: (i: number) => boolean) => {
    const seen = new Uint8Array(width * depth), stack = seeds.filter(open);
    for (const i of stack) seen[i] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % width;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width])
        if (j >= 0 && j < seen.length && !seen[j] && open(j)) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    return seen;
  };
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x, (depth - 1) * width + x);
  for (let z = 0; z < depth; z++) edge.push(z * width, z * width + width - 1);
  // 壁上有不少开口，直接从外面灌会灌进内腔：先把血肉加粗 gap 格堵上口子再灌，灌完外面再往里收 gap 格
  const grow = (from: Uint8Array) => {
    let now = from;
    for (let k = 0; k < gap; k++) {
      const next = Uint8Array.from(now);
      for (let i = 0; i < now.length; i++) {
        if (!now[i]) continue;
        const x = i % width;
        if (x > 0) next[i - 1] = 1;
        if (x < width - 1) next[i + 1] = 1;
        if (i >= width) next[i - width] = 1;
        if (i + width < now.length) next[i + width] = 1;
      }
      now = next;
    }
    return now;
  };
  const plugged = grow(solid), outer = grow(flood(edge, (i) => !plugged[i]));
  const outside = outer.map((v, i) => (v && !solid[i] ? 1 : 0));
  // 离轴 24 格以内碰得到的几片里取最大的
  const claimed = new Uint8Array(width * depth);
  let mine: Uint8Array | null = null, most = 0;
  for (let i = 0; i < solid.length; i++) {
    if (outside[i] || claimed[i] || Math.hypot(c.x0 + (i % width) - axis.x, c.z0 + Math.floor(i / width) - axis.z) > 24) continue;
    const piece = flood([i], (j) => !outside[j]);
    let size = 0;
    for (let j = 0; j < piece.length; j++) if (piece[j]) (claimed[j] = 1, size++);
    if (size > most) [mine, most] = [piece, size];
  }
  if (!mine) return null;
  let n = 0, sx = 0, sz = 0;
  const box: Slice['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mine.length; i++) {
    if (!mine[i]) continue;
    const x = c.x0 + (i % width), z = c.z0 + Math.floor(i / width);
    n++;
    sx += x + 0.5;
    sz += z + 0.5;
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z);
  }
  return { y, x: sx / n, z: sz / n, radius: Math.sqrt(n / Math.PI), box };
};

/** 从 axis 旁边最高的血肉往下，每 step 格截一层，一共 layers 层 */
export const slicesDown = (c: Columns, axis: { x: number; z: number }, step: number, layers: number): Slice[] => {
  const tops = surfaceTops(c, [2]);
  let top = c.minY;
  tops.forEach((y, i) => {
    if (y > top && Math.hypot(c.x0 + (i % c.width) - axis.x, c.z0 + Math.floor(i / c.width) - axis.z) <= 40) top = y;
  });
  return Array.from({ length: layers }, (_, k) => sliceAt(c, top - 1 - k * step, axis)).filter((s) => s !== null);
};
