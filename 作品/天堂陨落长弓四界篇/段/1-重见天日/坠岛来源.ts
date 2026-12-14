// 接续天境镜头的实地岩板和延伸岛架。已被贯穿烧尽的体积、四处撞击和六处近掠各自只用一次。
// 远景沿用上一镜 64 格母板的分组、格柱和岩量。外圈只给断口加层次，不把粗采样方柱当成完整岛屿。
import { Vector3 } from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { area, center, islandBatch, islandSurface } from '../../场/1-天陨/天境断面.ts';
import { distantBatch } from '../../场/1-天陨/天境远岛.tsx';
import { reentries } from '../../场/1-天陨/再入航迹.ts';

type Source = ReturnType<typeof islandBatch>;
const { abs, atan2, floor, hypot, min, max } = Math;
export const outerRange = 1510;
export type Shelf = {
  key: number;
  pivot: Vector3;
  center: Vector3;
  mass: number;
  seed: number;
  born: number;
  radius: number;
  range: number;
  masonry: boolean;
  remote: boolean;
  first: number;
  end: number;
};

function collect(data: Source, remote: boolean) {
  const { site, extent, slab, burst } = data;
  const families = new Map<number, number[]>();
  for (let k = 0; k < site.length; k += 4) {
    const kind = extent[k + 3];
    if (burst[k + 3] || kind === 4 || kind === 5 || kind === 7) continue;
    const x = slab[k], z = slab[k + 2];
    if (remote) {
      // 从上个机位的正前方（-X）取与林地山脊等张角的扇区，原来相邻的岩层仍相邻。
      if (kind !== 2 || hypot(x, z) > 8950 || abs(atan2(z, -x)) > 1.06) continue;
    } else if (reentries.some(track => track.from.every((lo, axis) => {
      const p = site[k + axis] + center[axis], half = extent[k + axis] * .5;
      return p + half > lo && p - half < track.to[axis];
    }))) continue;
    const key = x * 16384 + z;
    let family = families.get(key);
    if (!family) families.set(key, family = []);
    family.push(k);
  }
  return families;
}

// 实地断层之间可能有几十格空隙。只让共面的盒体一起翻滚，树冠和台阶仍跟着各自的地基。
function connected({ site, extent }: Source, family: number[]) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const bound = (i: number, sign: number) => Math.round(site[i] + center[i % 4] + sign * extent[i] / 2);
  for (const k of family) for (let j = 0; j < 3; j++) {
    low[j] = min(low[j], bound(k + j, -1));
    high[j] = max(high[j], bound(k + j, 1) + 1);
  }
  const [width, height, depth] = high.map((n, j) => n - low[j] + 2);
  const row = height, plane = width * row;
  const cells = new Uint32Array(plane * depth);
  const parent = family.map((_, i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  const groups = new Map<number, number[]>();
  // 只查每个实物盒的六个外表面，内部的长柱用同一编号填满。
  for (let i = 0; i < family.length; i++) {
    const k = family[i];
    const left = bound(k, -1) - low[0] + 1, bottom = bound(k + 1, -1) - low[1] + 1;
    const back = bound(k + 2, -1) - low[2] + 1;
    const w = extent[k], h = Math.ceil(extent[k + 1]), d = extent[k + 2];
    const join = (index: number) => {
      const other = cells[index];
      if (other) parent[root(other - 1)] = root(i);
    };
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
      const n = (back + z) * plane + (left + x) * row + bottom;
      join(n - 1); join(n + h);
      for (let y = n; y < n + h; y++) {
        if (!x) join(y - row);
        if (x === w - 1) join(y + row);
        if (!z) join(y - plane);
        if (z === d - 1) join(y + plane);
      }
      cells.fill(i + 1, n, n + h);
    }
  }
  family.forEach((k, i) => {
    const id = root(i);
    let group = groups.get(id);
    if (!group) groups.set(id, group = []);
    group.push(k);
  });
  const mass = (part: number[]) => part.reduce((sum, k) => sum + extent[k] * extent[k + 1] * extent[k + 2], 0);
  return [...groups.values()].sort((a, b) => mass(b) - mass(a));
}

export function fallenField() {
  const bodies: Shelf[] = [];
  const site: number[] = [], extent: number[] = [], skin: number[] = [];
  const { surface } = islandSurface();
  const { width, height } = area;
  const sample = (x: number, z: number) => surface[4 * (min(width - 1, max(0, x)) + width * min(height - 1, max(0, z)))];
  function add(data: Source, remote: boolean) {
    const { site: pos, extent: size, slab, burst, skin: tiles } = data;
    for (const [key, family] of collect(data, remote)) {
      const first = family[0];
      const pivot = new Vector3().fromArray(slab, first), range = hypot(pivot.x, pivot.z);
      const groups = remote ? [family] : connected(data, family);
      for (const group of groups) {
        const origin = new Vector3();
        let mass = 0, rock = 0;
        for (const k of group) {
          const v = size[k] * size[k + 1] * size[k + 2];
          origin.x += pos[k] * v; origin.y += pos[k + 1] * v; origin.z += pos[k + 2] * v;
          mass += v;
          if (size[k + 3] <= 2 || pos[k + 3]) rock += v;
        }
        if (rock < (remote ? 128 : 70)) continue;
        origin.divideScalar(mass);
        const seed = burst[first];
        const body: Shelf = {
          key, pivot, center: origin, seed, born: slab[first + 3], mass, range, radius: 0,
          masonry: !!pos[first + 3], remote, first: site.length / 4, end: 0,
        };
        const random = mulberry32(key * 2 + group[0]);
        for (const k of group) {
          const x = pos[k] - origin.x, y = pos[k + 1] - origin.y, z = pos[k + 2] - origin.z;
          const w = size[k], h = size[k + 1], d = size[k + 2], kind = size[k + 3];
          const put = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
            site.push(cx, cy, cz, bodies.length);
            extent.push(sx, sy, sz, kind);
            skin.push(tiles[k], tiles[k + 1], remote ? tiles[k] : tiles[k + 2], pos[k + 3]);
            body.radius = max(body.radius, hypot(abs(cx) + sx / 2, abs(cy) + sy / 2, abs(cz) + sz / 2));
          };
          if (!remote || w <= 8) {
            put(x, y, z, w, h, d);
            continue;
          }
          // 远岛的 skin.zw 指向原实地取样列。露出周围的台阶和空岸，背风侧缺角，避免整片落成棋盘格。
          const u = floor(tiles[k + 2] * width), v = floor(tiles[k + 3] * height);
          const steps = w === 16 ? 2 : 3;
          const span = w / steps;
          for (let a = 0; a < steps; a++) for (let b = 0; b < steps; b++) {
            const dx = (a + .5) * span - w / 2, dz = (b + .5) * span - w / 2;
            const peak = sample(u + Math.round(dx), v + Math.round(dz));
            const edge = a !== 1 && b !== 1;
            const centerCell = a === 1 && b === 1;
            if (!centerCell && (!peak || edge && random() < .48)) continue;
            const thick = centerCell ? h : max(1, h * (.52 + .46 * random()));
            const top = centerCell ? 0 : max(-h * .4, min(h * .23, peak - sample(u, v)));
            put(x + dx, y + top + (h - thick) / 2, z + dz, span, thick, span);
          }
        }
        body.end = site.length / 4;
        bodies.push(body);
      }
    }
  }
  add(islandBatch(), false);
  add(distantBatch(), true);
  return { bodies, attributes: { site: new Float32Array(site), extent: new Float32Array(extent), skin: new Float32Array(skin) } };
}
