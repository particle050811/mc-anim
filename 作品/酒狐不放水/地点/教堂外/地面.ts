// 基岩地面的底图（纯函数，坐标照 战场.ts：x 东、z 南）：大块明暗、花瓣厚薄、哪儿有反光、哪儿烧焦，和几道透红的裂缝。战场材质.ts 拿它画。
// 裂缝是地狱顶上本来就有的，底下的岩浆透上来；基岩打不坏，打斗留下的痕迹在 特效/地痕.tsx。
import { clamp01, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { fractal } from '../基地/搭建.ts';
import { petalArea, petalDensity } from './落花.ts';
import { burnGap } from './战场.ts';

const { x0, x1, z0, z1 } = petalArea;
/** 底图一格几个点 */
export const toneRes = 2, crackRes = 8;
export type GroundMap = { data: Uint8Array; width: number; height: number };

/** 每点四个数（0～255）：明暗、花瓣多厚、多光滑、烧得多焦。第一行是 z0（最北） */
export const groundTone = (): GroundMap => {
  const width = (x1 - x0) * toneRes, height = (z1 - z0) * toneRes, data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = x0 + (i + 0.5) / toneRes, z = z0 + (j + 0.5) / toneRes;
      const tone = 0.5 + 0.62 * fractal(x, z, 31, 401) + 0.42 * fractal(x, z, 7, 409);
      const gloss = smoothstep(-0.12, 0.34, fractal(x + z * 0.3, z, 12, 421)) * (0.55 + 0.45 * smoothstep(-0.2, 0.3, fractal(x, z, 2.6, 431, 2)));
      const soot = 0.7 * smoothstep(0.1, 0.62, fractal(x, z, 15, 441)), rim = burnGap(x, z), edge = smoothstep(10.5, 3, rim) * smoothstep(-9, 1, rim);
      data.set([tone, petalDensity(x, z), gloss, Math.max(soot, edge)].map((v) => Math.round(clamp01(v) * 255)), (j * width + i) * 4);
    }
  return { data, width, height };
};

type Crack = { x: number; z: number; /** 往哪边裂：度，0 朝北、90 朝东 */ to: number; long: number; wide: number };
/** 从四周往场子里裂进来，到中间就收住；打斗最多的那一块只有细的 */
const cracks: readonly Crack[] = [
  { x: -30, z: 148, to: 78, long: 52, wide: 0.3 }, { x: -8, z: 99, to: 128, long: 30, wide: 0.2 }, { x: 14, z: 175, to: 18, long: 40, wide: 0.26 }, { x: 41, z: 176, to: 352, long: 24, wide: 0.18 },
  { x: 74, z: 176, to: 336, long: 36, wide: 0.28 }, { x: 126, z: 158, to: 286, long: 48, wide: 0.3 }, { x: 124, z: 112, to: 262, long: 44, wide: 0.24 }, { x: 88, z: 98, to: 214, long: 26, wide: 0.18 },
  { x: 25, z: 106, to: 66, long: 13, wide: 0.1 }, { x: 58, z: 137, to: 196, long: 12, wide: 0.09 },
];
type Seg = { a: readonly [number, number, number]; b: readonly [number, number, number] };
const crackLines = (): Seg[] => {
  const rand = mulberry32(577), out: Seg[] = [];
  const walk = (x: number, z: number, to: number, long: number, wide: number, depth: number) => {
    let [px, pz, heading, gone] = [x, z, to, 0];
    const width = (u: number) => wide * (1 - u) ** 0.7 * (0.55 + 0.75 * rand());
    let w = wide * 0.7;
    while (gone < long) {
      const len = 0.5 + 1.3 * rand();
      heading = to + (heading - to) * 0.45 + (rand() - 0.5) * 92;
      const a = (heading * Math.PI) / 180, [qx, qz] = [px + Math.sin(a) * len, pz - Math.cos(a) * len], next = width(Math.min(1, (gone + len) / long));
      out.push({ a: [px, pz, w], b: [qx, qz, next] });
      if (depth < 2 && rand() < 0.2) walk(qx, qz, heading + (rand() < 0.5 ? -1 : 1) * (38 + 40 * rand()), (long - gone) * (0.18 + 0.24 * rand()), w * 0.62, depth + 1);
      [px, pz, w] = [qx, qz, next];
      gone += len;
    }
  };
  for (const c of cracks) walk(c.x, c.z, c.to, c.long, c.wide, 0);
  return out;
};
/** 每点一个数：0.5 是缝的边，往上是缝里、往下是缝外，每 0.5 差一格 */
export const groundCracks = (): GroundMap => {
  const width = (x1 - x0) * crackRes, height = (z1 - z0) * crackRes, data = new Uint8Array(width * height);
  for (const { a, b } of crackLines()) {
    const pad = Math.max(a[2], b[2]) + 1, [dx, dz] = [b[0] - a[0], b[1] - a[1]], n = dx * dx + dz * dz;
    const lo = (p: number, q: number, from: number) => Math.max(0, Math.floor((Math.min(p, q) - pad - from) * crackRes)), hi = (p: number, q: number, from: number, size: number) => Math.min(size - 1, Math.ceil((Math.max(p, q) + pad - from) * crackRes));
    for (let j = lo(a[1], b[1], z0); j <= hi(a[1], b[1], z0, height); j++)
      for (let i = lo(a[0], b[0], x0); i <= hi(a[0], b[0], x0, width); i++) {
        const x = x0 + (i + 0.5) / crackRes, z = z0 + (j + 0.5) / crackRes, u = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / n);
        const inside = a[2] + (b[2] - a[2]) * u - Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u), v = Math.round(clamp01(0.5 + inside / 2) * 255), o = j * width + i;
        if (v > data[o]!) data[o] = v;
      }
  }
  return { data, width, height };
};
