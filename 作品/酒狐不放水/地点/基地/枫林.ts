// 树和地被：红枫（新生魔艺的红大法木叶，三种随机贴图就是红橙黄混色）、银杏（诡厄紫颂叶的金黄）、松、竹，树下的落叶，草丛和花。
import { smoothstep } from '@engine/core/数学.ts';
import { bounds, level } from './布局.ts';
import { type Builder, fractal, hash, noise, pick, state } from './搭建.ts';
import { groundAt, streamHalfWidth } from './地形.ts';

const mapleLeaf = 'ars_nouveau:red_archwood_leaves';
const ginkgoLeaf = 'goety:chorus_leaves';
const pineLeaf = 'goety:pine_leaves';
const log = (id: string, axis = 'y') => state(id, { axis });

type Tree = { x: number; y: number; z: number; seed: number };

const blob = (b: Builder, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, leaf: string | ((r: number) => string), seed: number) => {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let z = Math.floor(cz - rz); z <= cz + rz; z++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
        const r = hash(x, y, z, seed);
        // 边上掏些缺口，树冠不是光滑的球
        if (d > 1 || (d > 0.55 && r < (d - 0.55) * 1.25)) continue;
        b.put(x, y, z, typeof leaf === 'string' ? leaf : leaf(hash(x >> 1, y >> 1, z >> 1, seed + 5)), 'plant');
      }
};

/** 枫：主干不高就分叉，几团扁树冠错开 */
export const maple = (b: Builder, { x, y, z, seed }: Tree, size = 1) => {
  const h = Math.round((4 + hash(x, 1, z, seed) * 2.5) * size);
  const bark = 'minecraft:dark_oak_log';
  for (let i = 0; i < h; i++) b.put(x, y + i, z, log(bark), 'plant');
  const arms = 3 + Math.floor(hash(x, 2, z, seed) * 2.2);
  const turn = hash(x, 3, z, seed) * Math.PI * 2;
  const mixLeaf = (r: number) => (r < 0.9 ? mapleLeaf : ginkgoLeaf);
  for (let a = 0; a < arms; a++) {
    const ang = turn + (a * Math.PI * 2) / arms + (hash(x, 4 + a, z, seed) - 0.5) * 0.7;
    const len = (2.4 + hash(x, 9 + a, z, seed) * 2) * size, up = h - 1 + hash(x, 14 + a, z, seed) * 2.6 * size;
    for (let t = 0; t <= 1; t += 0.25) {
      const bx = Math.round(x + Math.cos(ang) * len * t), bz = Math.round(z + Math.sin(ang) * len * t);
      b.put(bx, Math.round(y + h - 2 + (up - h + 2) * t), bz, log(bark, t < 0.3 ? 'y' : Math.abs(Math.cos(ang)) > 0.7 ? 'x' : 'z'), 'plant');
    }
    blob(b, x + Math.cos(ang) * len, y + up + 0.6, z + Math.sin(ang) * len, 2.9 * size, 1.7 * size, 2.9 * size, mixLeaf, seed + a);
  }
  blob(b, x, y + h + 1.8 * size, z, 3.1 * size, 2 * size, 3.1 * size, mixLeaf, seed + 20);
};

/** 银杏：直干，锥形的金黄树冠 */
export const ginkgo = (b: Builder, { x, y, z, seed }: Tree, size = 1) => {
  const h = Math.round((8 + hash(x, 1, z, seed) * 3) * size);
  for (let i = 0; i < h; i++) b.put(x, y + i, z, log('minecraft:birch_log'), 'plant');
  for (let i = 0; i < 5; i++) blob(b, x + (hash(x, i, z, seed) - 0.5) * 1.4, y + 3 * size + i * 2 * size, z + (hash(x, i + 9, z, seed) - 0.5) * 1.4, (3.4 - i * 0.5) * size, 1.7 * size, (3.4 - i * 0.5) * size, ginkgoLeaf, seed + i);
};

/** 松：几层平盘，留出枝干，造型松的样子 */
export const pine = (b: Builder, { x, y, z, seed }: Tree, size = 1) => {
  const h = Math.round((7 + hash(x, 1, z, seed) * 5) * size);
  let px = x, pz = z;
  const lean = hash(x, 2, z, seed) * Math.PI * 2;
  for (let i = 0; i < h; i++) {
    if (i > 2 && i % 4 === 0) {
      px += Math.round(Math.cos(lean));
      pz += Math.round(Math.sin(lean));
    }
    b.put(px, y + i, pz, log('minecraft:spruce_log'), 'plant');
    if (i >= 3 && i % 2 === 1) {
      const r = (3.6 - (i / h) * 2.1) * size, a = i * 2.4 + lean;
      blob(b, px + Math.cos(a) * r * 0.5, y + i + 0.5, pz + Math.sin(a) * r * 0.5, r, 0.95, r, pineLeaf, seed + i);
    }
  }
  blob(b, px, y + h, pz, 1.9 * size, 1.4 * size, 1.9 * size, pineLeaf, seed + 50);
};

/** 竹：一丛细高的竿 */
export const bamboo = (b: Builder, { x, y, z, seed }: Tree) => {
  const h = 7 + Math.floor(hash(x, 1, z, seed) * 6);
  for (let i = 0; i < h; i++) b.put(x, y + i, z, state('bamboo', { age: 1, leaves: i > h - 3 ? 'large' : i > h - 6 ? 'small' : 'none', stage: 0 }), 'plant');
};

/** 种树撒叶。keepOut 说哪儿不能种（建筑、路面、水） */
export const plantForest = (b: Builder, keepOut: (x: number, z: number) => boolean) => {
  b.part = '树';
  const { min, max } = bounds;
  const taken: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > (t.r + r) * 0.62);
  const blocked = (x: number, z: number, r: number) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r && keepOut(x + dx, z + dz)) return true;
    return false;
  };
  for (let gz = min[2] + 5; gz < max[2] - 4; gz += 4)
    for (let gx = min[0] + 5; gx < max[0] - 4; gx += 4) {
      const x = gx + Math.floor(hash(gx, 0, gz, 61) * 4), z = gz + Math.floor(hash(gx, 1, gz, 61) * 4), y = groundAt(x, z);
      if (y <= level.lake || blocked(x, z, 2) || streamHalfWidth(x, z) > -1.5) continue;
      const slope = Math.max(...[[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dz]) => Math.abs(groundAt(x + dx!, z + dz!) - y)));
      if (slope > 4) continue;
      const dense = 0.5 + 0.5 * fractal(x, z, 28, 71), r = hash(x, 5, z, 61);
      const wild = smoothstep(30, 60, Math.abs(x)) + smoothstep(-84, -104, z);
      if (r > 0.2 + 0.52 * dense + 0.08 * Math.min(1, wild)) continue;
      const kind = hash(x, 6, z, 61) + 0.24 * noise(x, z, 20, 81);
      const size = 0.85 + hash(x, 7, z, 61) * 0.5;
      const radius = kind < 0.6 ? 4.2 * size : kind < 0.76 ? 3.4 : 3.6;
      if (!free(x, z, radius)) continue;
      taken.push({ x, z, r: radius });
      const t = { x, y: y + 1, z, seed: 100 + ((gx * 31 + gz) & 255) };
      if (kind < 0.6) maple(b, t, size);
      else if (kind < 0.76) ginkgo(b, t, 0.9 + hash(x, 8, z, 61) * 0.35);
      else pine(b, t, size);
    }
};

/** 地被：落叶、草、花。最后撒，只落在空格里 */
export const scatterGround = (b: Builder, keepOut: (x: number, z: number) => boolean) => {
  b.part = '地被';
  const { min, max } = bounds;
  for (let z = min[2]; z < max[2]; z++)
    for (let x = min[0]; x < max[0]; x++) {
      const y = groundAt(x, z);
      if (y <= level.lake || !b.isEmpty(x, y + 1, z)) continue;
      const under = b.get(x, y, z);
      if (!/grass_block|podzol|moss_block|coarse_dirt/.test(under)) continue;
      // 头上有没有枫叶：有就落叶多
      let shade = 0, gold = 0;
      for (let i = 3; i < 13; i++) {
        const s = b.get(x, y + i, z);
        if (s === mapleLeaf) shade++;
        else if (s === ginkgoLeaf) gold++;
      }
      const r = hash(x, 3, z, 91), n = 0.5 + 0.5 * fractal(x, z, 11, 95);
      if (shade + gold > 0 && r < 0.72) {
        b.put(x, y + 1, z, state(gold > shade ? 'jiuhu_base:litter_ginkgo' : 'jiuhu_base:litter_maple', { n: Math.min(3, Math.floor(hash(x, 4, z, 91) * 3 + Math.min(1, shade / 4))) }), 'plant');
        continue;
      }
      if (keepOut(x, z)) continue;
      if (r < 0.3 * n + 0.08) b.put(x, y + 1, z, pick(hash(x, 5, z, 91), [['minecraft:grass', 62], ['minecraft:fern', 20], ['minecraft:azalea', 4], ['minecraft:poppy', 3], ['minecraft:allium', 2], ['minecraft:azure_bluet', 4], ['minecraft:oxeye_daisy', 4]]), 'plant');
      else if (r > 0.93) b.put(x, y + 1, z, state('jiuhu_base:litter_maple', { n: Math.floor(hash(x, 6, z, 91) * 2) }), 'plant');
    }
};
