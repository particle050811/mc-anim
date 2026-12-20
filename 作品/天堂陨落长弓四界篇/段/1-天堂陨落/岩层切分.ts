// 天境实地按材质存成长列。命中后先按体积决定哪些格共用一个重心，再把同一碎块内的相邻格合回盒体。
// 分区尺度由到入射通道的距离决定，厚度、空洞、矿物和地牢仍取自原存档。
import { Vector3 } from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { frontRadius, scarContains, scars, type Scar } from '../../场/1-天陨/地壳.ts';
import type { islandBatch } from '../../场/1-天陨/天境断面.ts';

const { sin, cos, floor, hypot, max } = Math;
type Field = Record<keyof ReturnType<typeof islandBatch>, Float32Array>;
export type Rock = {
  center: Vector3;
  count: number;
  seed: number;
  strike: Scar;
  arrival: number;
};

export function rockAt(id: number, strike: Scar): Rock {
  // 先混合空间分区的高位，再取随机种子。落点之间不会在同一相对位置长出相同的碎块。
  const key = id + floor(id / 16777216) * 701 + strike.x * 307 + strike.z;
  let h = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  const seed = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  return { center: new Vector3(), count: 0, seed, strike, arrival: 0 };
}

// 像方月一样，只在查询分区时扰动坐标，所有材质面仍落在方格上。
// 每个落点独立编号。每轴 512 个种子格覆盖五处破口中最大的 182 格半径。
export function cells(step: number, salt: number) {
  const jitter = new Float32Array(65536 * 3);
  const rng = mulberry32(salt);
  for (let i = 0; i < jitter.length; i++) jitter[i] = .1 + .8 * rng();
  return (x: number, y: number, z: number) => {
    const u = x / step, v = y / step, w = z / step;
    const a = floor(u), b = floor(v), c = floor(w);
    let best = Infinity, found = 0;
    for (let k = c - 1; k <= c + 1; k++) {
      for (let j = b - 1; j <= b + 1; j++) {
        for (let i = a - 1; i <= a + 1; i++) {
          const f = 3 * ((i * 4391 + j * 2437 + k * 8237) & 65535);
          const d = (u - i - jitter[f]) ** 2 + (v - j - jitter[f + 1]) ** 2 + (w - k - jitter[f + 2]) ** 2;
          if (d >= best) continue;
          best = d;
          found = (i + 200) * 262144 + (j + 200) * 512 + k + 200 + salt * 134217728;
        }
      }
    }
    return found;
  };
}

function fractureCells() {
  const core = cells(1.92, 1), rim = cells(3.93, 2), crust = cells(6.56, 3), shelf = cells(9.7, 4);
  return (x: number, y: number, z: number) => {
    const depth = max(0, -y);
    const a = sin(z * .21) + .45 * sin(y * .39) + .2 * cos(x * .76);
    const b = cos(x * .27) + .43 * sin(z * .54);
    const c = sin(y * .23) + .46 * cos(x * .49) + .24 * sin(z * .87);
    const d = hypot(x, z) + a * 1.06 + b * .64;
    const region = d < 5 + depth * .083 ? core : d < 15 + depth * .135 ? rim : d < 45 + .15 * depth ? crust : shelf;
    return region(x + a * .64, y + b * .74, z + c * .61);
  };
}

// 空洞或悬云会把同一个空间分区隔成数个互不接触的实体。只隔棱或隔角相望也不焊在一起。
// 每个分区单独遍历，键按实地的 256 格高度和不足 2048 格的横向跨度排布。
const adjacent = [1, -1, 256, -256, 2048 * 256, -2048 * 256];
function connected(rows: number[], indices: number[], extent: Float32Array) {
  if (indices.length === 1) return [indices];
  const occupied = new Map<number, number>();
  const plants: number[] = [];
  const bottom = (k: number) => (floor(rows[k + 2] + .5) * 2048 + floor(rows[k + 4] + .5)) * 256
    + floor(rows[k + 3] - rows[k + 6] * .5);
  for (const k of indices) {
    if (extent[rows[k] + 3] === 5) { plants.push(k); continue; }
    const start = bottom(k);
    for (let j = 0; j < rows[k + 6]; j++) occupied.set(start + j, k);
  }
  const owner = new Map<number, number[]>();
  const groups: number[][] = [];
  for (const k of indices) {
    if (owner.has(k) || extent[rows[k] + 3] === 5) continue;
    const queue = [k];
    groups.push(queue);
    owner.set(k, queue);
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], start = bottom(i);
      for (let j = 0; j < rows[i + 6]; j++) for (const offset of adjacent) {
        const neighbor = occupied.get(start + j + offset);
        if (neighbor === undefined || owner.has(neighbor)) continue;
        owner.set(neighbor, queue);
        queue.push(neighbor);
      }
    }
  }
  for (const k of plants) {
    const root = occupied.get(bottom(k) - 1);
    if (root === undefined) groups.push([k]);
    else owner.get(root)!.push(k);
  }
  return groups;
}

// 空洞边缘偶尔只留下细长的单列岩脊。沿最长轴从格边折断，让薄颈先碎。
// 切开后重新检查连通性，凹形断面的一刀可能同时分离出两块以上的岩石。
function breakRidges(rows: number[], group: number[], extent: Float32Array): number[][] {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const k of group) {
    // 草丛的长方形包围盒代表镂空面片，不能从中部切成两株。
    if (extent[rows[k] + 3] === 5) return [group];
    for (let a = 0; a < 3; a++) {
      const p = rows[k + 2 + a], half = rows[k + 5 + a] / 2;
      low[a] = Math.min(low[a], p - half);
      high[a] = Math.max(high[a], p + half);
    }
  }
  const size = high.map((v, i) => v - low[i]);
  const axis = size.indexOf(max(...size));
  const width = size[axis];
  if (width < 4 || width < 4 * max(size[(axis + 1) % 3], size[(axis + 2) % 3])) return [group];
  const cut = low[axis] + floor(width / 2);
  const left: number[] = [], right: number[] = [];
  for (const k of group) {
    const p = rows[k + 2 + axis], half = rows[k + 5 + axis] / 2;
    if (p + half <= cut) left.push(k);
    else if (p - half >= cut) right.push(k);
    else {
      const j = rows.length;
      rows.push(...rows.slice(k, k + 8));
      rows[k + 2 + axis] = (p - half + cut) / 2;
      rows[k + 5 + axis] = cut - p + half;
      rows[j + 2 + axis] = (p + half + cut) / 2;
      rows[j + 5 + axis] = p + half - cut;
      left.push(k);
      right.push(j);
    }
  }
  return [...connected(rows, left, extent), ...connected(rows, right, extent)]
    .flatMap(side => breakRidges(rows, side, extent));
}

export function fractureField(source: Field) {
  const { site, extent, skin, slab, burst } = source;
  const hits = scars('sky');
  const regions = hits.map(() => new Map<number, number[]>());
  const belonging = fractureCells();
  const pieces: Rock[] = [];
  // 每行 8 项，依次为原始属性偏移、运动编号、三维中心与三轴格数。运动编号在连通分组后填入。
  const rows: number[] = [], fixed: number[] = [];
  // 地表取样和再入沿用原始编号。只在本镜的直击区展开，未命中的整块大陆架单独绘制。
  for (let i = 0; i < site.length; i += 4) {
    if (!burst[i + 3]) {
      fixed.push(i);
      continue;
    }
    const x = site[i], y = site[i + 1], z = site[i + 2];
    const w = extent[i], h = extent[i + 1], d = extent[i + 2];
    // 相交的破口只受最早到达的一击。用地壳的波前反算匹配已分配的断裂时刻，避免朝晚到的邻箭抛射。
    const gx = floor(x + .5), gz = floor(z + .5);
    // slab 的时刻是单精度秒，换算成波前距离允许万分之一格的舍入差。
    const hit = hits.findIndex(s => s.at <= slab[i + 3] + 1e-6 && scarContains('sky', s, gx, gz)
      && Math.abs(hypot(gx - s.x, gz - s.z) - frontRadius('sky', s, slab[i + 3])) < .0001);
    if (hit < 0) throw Error(`天境断裂时刻找不到对应的落点，位置为 ${x},${z}`);
    const strike = hits[hit], region = regions[hit];
    // 表皮和草根取正下方一格的分区，让菌膜跟着土石翻开。空洞处仍由连通性独立分开。
    const attached = extent[i + 3] === 1 || extent[i + 3] === 5;
    const cell = (u: number, v: number, k: number) =>
      belonging(u - strike.x, v - strike.y - (attached ? 1 : 0), k - strike.z);
    function add(id: number, px: number, py: number, pz: number, cw: number, ch: number, cd: number) {
      let rowsInCell = region.get(id);
      if (!rowsInCell) { rowsInCell = []; region.set(id, rowsInCell); }
      rowsInCell.push(rows.length);
      rows.push(i, 0, px, py, pz, cw, ch, cd);
    }
    // 交叉草叶随根下的岩块走。半砖等非整格模型保留原始尺寸。
    const plant = extent[i + 3] === 5;
    if (plant || !Number.isInteger(h)) {
      add(cell(x, plant ? y - .5 * h - .5 : y, z), x, y, z, w, h, d);
      continue;
    }
    const x0 = x - .5 * w + .5, y0 = y - .5 * h, z0 = z - .5 * d + .5;
    for (let u = x0; u < x0 + w; u++) for (let v = z0; v < z0 + d; v++) {
      let prior = cell(u, y0 + .5, v), start = y0;
      for (let j = 1; j <= h; j++) {
        const k = y0 + j;
        const id = j === h ? -1 : cell(u, k + .5, v);
        if (id === prior) continue;
        add(prior, u, (start + k) * .5, v, 1, k - start, 1);
        start = k;
        prior = id;
      }
    }
  }
  // 保留主体原有的种子。小的离体部分取得独立的运动和冷却时钟。
  regions.forEach((region, hit) => {
    for (const [id, indices] of region) {
      const groups = connected(rows, indices, extent).flatMap(group => breakRidges(rows, group, extent));
      const mass = (k: number) => rows[k + 5] * rows[k + 6] * rows[k + 7];
      const ranked = groups.map(group => ({ group, total: group.reduce((sum, k) => sum + mass(k), 0) }));
      ranked.sort((a, b) => b.total - a.total);
      for (const { group, total } of ranked) {
        const part = rockAt(group === ranked[0].group ? id : id + group[0] * 157, hits[hit]);
        part.count = total;
        for (const k of group) {
          rows[k + 1] = pieces.length;
          const share = mass(k) / total;
          part.arrival += share * slab[rows[k] + 3];
          part.center.x += share * rows[k + 2];
          part.center.y += share * rows[k + 3];
          part.center.z += share * rows[k + 4];
        }
        pieces.push(part);
      }
    }
  });

  const unbroken = {} as Field;
  for (const key of Object.keys(source) as (keyof Field)[]) {
    const attr = source[key], result = new Float32Array(4 * fixed.length);
    for (let j = 0; j < fixed.length; j++) {
      const i = fixed[j];
      result.set(attr.subarray(i, i + 4), j * 4);
    }
    unbroken[key] = result;
  }
  const count = rows.length / 8;
  const attr = () => new Float32Array(count * 4);
  const debris = { site: attr(), extent: attr(), skin: attr(), parcel: attr() };
  for (let k = 0; k < rows.length; k += 8) {
    const i = rows[k], index = rows[k + 1], part = pieces[index], j = k / 2;
    debris.site.set([rows[k + 2], rows[k + 3], rows[k + 4], site[i + 3]], j);
    debris.extent.set([rows[k + 5], rows[k + 6], rows[k + 7], extent[i + 3]], j);
    debris.skin.set(skin.subarray(i, i + 4), j);
    debris.parcel.set([index, part.strike.x, part.strike.z, part.strike.y], j);
  }
  return { unbroken, debris, pieces };
}
