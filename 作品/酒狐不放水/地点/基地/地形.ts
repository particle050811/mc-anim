// 山、湖、崖、溪：先算每列的地面高，再填方块。平整过的地块（庭院、石坪、祭坛庭……）写在 pads，四周按 blend 过渡回自然地形。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { altarCourt, bounds, cabin, level, mill, storehouse, toriiStairs } from './布局.ts';
import { type Builder, fractal, hash, noise, pick } from './搭建.ts';
import { masonry, rock } from './材料.ts';

type Pad = { inside: (x: number, z: number) => number; y: number; blend: number };
const rect = (x0: number, z0: number, x1: number, z1: number) => (x: number, z: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
const circle = (cx: number, cz: number, r: number) => (x: number, z: number) => Math.max(0, Math.hypot(x - cx, z - cz) - r);

const pads: Pad[] = [
  { inside: rect(-37, -39, 38, 5), y: level.court, blend: 5 },
  { inside: rect(38, storehouse.z0 - 5, storehouse.x1 + 4, storehouse.z1 + 4), y: level.court, blend: 4 },
  { inside: rect(-27, 6, 31, 17), y: level.plaza, blend: 6 },
  { inside: circle(altarCourt.x, altarCourt.z, altarCourt.r + 1), y: level.altar, blend: 8 },
  { inside: rect(cabin.x0 - 5, cabin.z0 - 3, cabin.x1 + 7, cabin.z1 + 5), y: cabin.y, blend: 7 },
  { inside: rect(mill.x0 - 2, mill.z0 - 2, mill.x1 + 3, mill.z1 + 2), y: mill.y, blend: 5 },
];

const padAt = (x: number, z: number) => pads.find((p) => p.inside(x, z) === 0);

const shoreZ = (x: number) => 26 + 3.5 * noise(x, 3, 24, 1) + smoothstep(44, 80, Math.abs(x)) * -5;

/** 自然地形（没平整过的） */
export const natural = (x: number, z: number) => {
  const shore = shoreZ(x), ax = Math.abs(x);
  // 岸上从崖脚缓缓下到水边，水下接着往下
  let h = lerp(level.plaza, 1.3, smoothstep(12, shore, z));
  if (z > shore) h = 1.3 - 9 * smoothstep(0, 20, z - shore);
  // 山崖：中间直立，往两边退成山坡
  const side = smoothstep(30, 62, ax);
  const top = lerp(6, -10, side) + 4 * noise(x, 40, 17, 5) * smoothstep(31, 40, ax);
  const width = lerp(0.6, 26, side);
  const cliff = 1 - smoothstep(top, top + width, z);
  const plateau = level.court + 1.4 * fractal(x, z, 26, 9) * smoothstep(34, 48, ax);
  h = lerp(h, Math.max(h, plateau), cliff);
  // 后山一层层抬上去，两侧的山脊围过来
  h += smoothstep(-40, -48, z) * (level.altar - level.court);
  h += smoothstep(-93, -124, z) * (30 + 12 * fractal(x, z, 30, 21));
  const ridge = smoothstep(40, 88, ax) * smoothstep(14, -30, z);
  h += ridge * (24 + 12 * fractal(x, z, 34, 33));
  const rough = smoothstep(33, 50, ax) + smoothstep(-93, -106, z);
  return h + Math.min(1, rough) * 2.2 * fractal(x, z, 13, 41);
};

/** 石阶那条坡：从石坪一路上到崖顶，两边跟着放缓 */
const stairSlope = (x: number, z: number, h: number) => {
  const { x: sx, bottomZ, topZ } = toriiStairs;
  const ramp = lerp(level.court, level.plaza, Math.min(1, Math.max(0, (z - topZ) / (bottomZ - topZ - 4))));
  const w = 1 - smoothstep(4, 11, Math.abs(x - sx));
  return z > topZ - 6 && z < bottomZ + 6 ? lerp(h, ramp, w) : h;
};

const memo = new Map<number, number>();
/** 这一列地面方块的 y */
export const groundAt = (x: number, z: number): number => {
  const key = (x + 512) * 1024 + z + 512;
  const had = memo.get(key);
  if (had !== undefined) return had;
  let h = stairSlope(x, z, natural(x, z));
  // 站在某块平地里就是它的高度；都不在才往近的几块过渡，免得下层的坡把上层的边拉塌
  const pad = padAt(x, z);
  if (pad) h = pad.y;
  else for (const p of pads) {
    const d = p.inside(x, z);
    if (d < p.blend) h = lerp(p.y, h, smoothstep(0, p.blend, d));
  }
  const y = Math.round(h);
  memo.set(key, y);
  return y;
};

/** 溪：后山下来，沿庭院西边流到崖边跌下去，进水车坊前的潭再入湖。给出河心线上每点的半宽 */
const streamLine: readonly (readonly [number, number, number])[] = [
  [-36, -100, 1.2], [-44, -84, 1.4], [-41, -68, 1.6], [-46, -52, 1.6], [-44, -38, 2], [-45, -24, 2.6], [-43, -10, 2.4], [-44, 2, 2.2], [-44, 12, 3.4], [-43, 22, 4], [-42, 34, 5],
];
export const streamHalfWidth = (x: number, z: number) => {
  let best = -99;
  for (let i = 1; i < streamLine.length; i++) {
    const [x0, z0, w0] = streamLine[i - 1]!, [x1, z1, w1] = streamLine[i]!;
    const t = Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / ((x1 - x0) ** 2 + (z1 - z0) ** 2)));
    const d = Math.hypot(x - lerp(x0, x1, t), z - lerp(z0, z1, t));
    best = Math.max(best, lerp(w0, w1, t) + 0.5 * noise(x, z, 5, 77) - d);
  }
  return best;
};

/** 石坪往水边下的几级，边上砌石 */
const terrace = (x: number, z: number) => x >= -31 && x <= 32 && z >= 6 && z <= 28;

export const buildTerrain = (b: Builder) => {
  b.part = '地形';
  const { min, max } = bounds;
  // 溪面高：取河心两侧地面的最低，免得水挂在坡上
  const waterTop = new Map<string, number>();
  for (let z = min[2]; z < max[2]; z++)
    for (let x = -60; x < -30; x++) {
      if (streamHalfWidth(x, z) <= 0) continue;
      let low = groundAt(x, z);
      for (let d = -3; d <= 3; d++) low = Math.min(low, groundAt(x + d, z));
      waterTop.set(`${x},${z}`, Math.max(level.lake, low));
    }
  for (let z = min[2]; z < max[2]; z++)
    for (let x = min[0]; x < max[0]; x++) {
      const h = groundAt(x, z);
      const near = [groundAt(x + 1, z), groundAt(x - 1, z), groundAt(x, z + 1), groundAt(x, z - 1)];
      const drop = h - Math.min(...near), steep = Math.max(...near.map((n) => Math.abs(h - n)));
      const w = waterTop.get(`${x},${z}`);
      const top = w === undefined ? h : Math.min(h, w - 1 - Math.round(Math.min(1, streamHalfWidth(x, z) * 0.4)));
      for (let y = min[1]; y <= top; y++) {
        const depth = top - y;
        let s = 'minecraft:stone';
        if (depth <= Math.max(3, drop + 1)) {
          if (steep >= 3 || (drop >= 2 && depth > 0)) s = rock(x, y, z);
          else if (h <= level.lake + 1 && w === undefined) s = h < level.lake - 1 ? (noise(x, z, 7, 8) > 0.35 ? 'minecraft:stone' : 'minecraft:gravel') : pick(hash(x >> 1, y, z >> 1, 2), [['minecraft:gravel', 52], ['minecraft:stone', 18], ['minecraft:andesite', 16], ['minecraft:mossy_cobblestone', 14]]);
          else if (depth === 0 && drop >= 1 && terrace(x, z)) s = masonry(x, y, z);
          else if (w !== undefined) s = pick(hash(x, y, z, 2), [['minecraft:gravel', 40], ['minecraft:stone', 25], ['minecraft:mossy_cobblestone', 25], ['minecraft:cobblestone', 10]]);
          // 平整过的地面是干净的草坪；林子里才有一片片的灰化土
          else if (depth === 0) s = padAt(x, z) ? 'minecraft:grass_block' : steep >= 2 && hash(x, y, z, 6) < 0.5 ? 'minecraft:moss_block' : noise(x, z, 9, 51) + 0.5 * noise(x, z, 3, 52) > 0.62 ? 'minecraft:podzol' : 'minecraft:grass_block';
          else s = depth < 3 ? 'minecraft:dirt' : rock(x, y, z);
        }
        b.put(x, y, z, s === 'minecraft:grass_block' ? 'minecraft:grass_block[snowy=false]' : s === 'minecraft:podzol' ? 'minecraft:podzol[snowy=false]' : s, 'ground');
      }
      // 湖水、溪水；溪面往下游跌的地方，把落差那几格也灌成瀑布
      if (w !== undefined) {
        let up = w;
        for (const [dx, dz] of [[0, -1], [1, 0], [-1, 0]] as const) {
          const n = waterTop.get(`${x + dx},${z + dz}`);
          if (n !== undefined && n > w + 1 && dz === -1) up = Math.max(up, n);
        }
        for (let y = top + 1; y <= up; y++) b.put(x, y, z, 'minecraft:water', 'ground');
      } else if (h < level.lake) for (let y = h + 1; y <= level.lake; y++) b.put(x, y, z, 'minecraft:water', 'ground');
    }
  // 崖面上零星长几丛杜鹃叶，从缝里垂下来
  b.part = '崖上的藤';
  for (let x = -33; x <= 33; x++) {
    if (Math.abs(x) < 25) continue;
    for (let y = level.plaza + 3; y <= level.court; y++) {
      const batter = Math.floor((level.court - y) / 6), hang = hash(x >> 1, 0, 1, 58) * 9;
      if (hash(x, y >> 1, 2, 59) < 0.32 && level.court - y < hang) b.put(x, y, 6 + batter, hash(x, y, 3, 57) < 0.25 ? 'minecraft:flowering_azalea_leaves' : 'minecraft:azalea_leaves', 'plant');
    }
  }
  // 石垣：机房幕墙两侧、祭坛庭前沿，把自然崖面换成大块砌石，往外收一点坡
  b.part = '石垣';
  for (let x = -33; x <= 33; x++) {
    if (x > -25 && x < 25) continue;
    for (let y = level.plaza - 1; y <= level.court; y++) {
      const batter = Math.floor((level.court - y) / 6);
      for (let z = 4; z <= 5 + batter; z++) b.put(x, y, z, masonry(x, y, z), 'ground');
    }
  }
};
