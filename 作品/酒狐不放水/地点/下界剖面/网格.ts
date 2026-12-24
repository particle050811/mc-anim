// 下界剖面 → 南北两半各一份三角面（纯计算，不碰 three）。只收从西面、断面往里看得见的面：先从这两处的洞口往洞里灌，灌得到的空格旁边的面才要。
// 每个顶点带：遮蔽、方块光（萤石、菌光体、火、岩浆，照游戏一格降一级）、岩浆海往上映的大片红光（顺着洞里的空气走多远算）、离洞口多深（材质拿来起雾）；断面上的面另带离断面边缘几格（材质拿来铺星空、一格格褪掉），西面的面带离最近的洞口几格（洞里的光映到外面一圈）。
import { blockProps, defaultBlockTable, faceStride, faceTable, voxelFromState } from '@engine/voxel/真实方块表.ts';
import { codeOf, kept, shown, size, slab, slabStates, unknown } from './体素.ts';

/** 位置存 1/64 格的整数（画的时候整个缩回来） */
export const positionScale = 1 / 64;
/** flags：1 自发光、2 断面、4 岩浆、8 西面 */
export const faceFlag = { glow: 1, cut: 2, lava: 4, west: 8 } as const;
export type SlabGeometry = { position: Int16Array; normal: Int8Array; tile: Uint16Array; lit: Uint8Array; index: Uint32Array; quads: number };

const { x: nx, y: ny, z: nz } = size, layer = nx * nz, cutZ = slab.cutZ - slab.z0, [zLo, zHi] = [shown.z0 - slab.z0, shown.z1 - slab.z0] as const;
/** 剔除方向（场景 +x −x +y −y +z −z）→ 格子坐标的邻格（x 东、y 上、z 南） */
const step = [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0]] as const;

/** 从一批格子起往外灌：open 的格才进得去，每走一格加一 */
const flood = (seeds: Int32Array, count: number, field: Uint8Array, open: (o: number) => boolean, limit: number) => {
  let queue = seeds, n = count, depth = 0;
  while (n && depth < limit) {
    depth++;
    const next = new Int32Array(Math.max(1024, n * 5));
    let k = 0;
    for (let i = 0; i < n; i++) {
      const o = queue[i]!, x = o % nx, y = Math.floor(o / layer), z = Math.floor((o - y * layer) / nx);
      for (const [dx, dy, dz] of step) {
        const X = x + dx, Y = y + dy, Z = z + dz;
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const q = (Y * nz + Z) * nx + X;
        if (field[q] || !open(q)) continue;
        field[q] = depth + 1;
        next[k++] = q;
      }
    }
    queue = next;
    n = k;
  }
};

export const buildSlab = (cells: Uint8Array): { north: SlabGeometry; south: SlabGeometry } => {
  const voxel = slabStates.map((s) => (s ? voxelFromState(s) : 0)), solid = new Uint8Array(256), lava = codeOf('minecraft:lava');
  slabStates.forEach((_, i) => (solid[i] = i && blockProps.full[voxel[i]!] ? 1 : 0));
  solid[unknown] = 1;
  const glowing = new Set(['minecraft:glowstone', 'minecraft:shroomlight', 'minecraft:lava', 'minecraft:fire', 'minecraft:soul_fire'].map(codeOf)), dim = codeOf('minecraft:magma_block');
  const plain = codeOf('minecraft:netherrack');
  const passable = (o: number) => !solid[cells[o]!] && cells[o] !== lava;

  // 看得见的空格：从西面和断面的洞口灌进去
  const seen = new Uint8Array(cells.length), mouths = new Int32Array(ny * (nz + nx * 2));
  let count = 0;
  const mouth = (o: number) => { if (!seen[o] && passable(o)) { seen[o] = 1; mouths[count++] = o; } };
  for (let y = 0; y < ny; y++) {
    for (let z = zLo; z < zHi; z++) mouth((y * nz + z) * nx);
    for (let x = 0; x < nx; x++) { mouth((y * nz + cutZ - 1) * nx + x); mouth((y * nz + cutZ) * nx + x); }
  }
  flood(mouths, count, seen, passable, 150);

  // 方块光：15 级，一格降一级
  const light = new Uint8Array(cells.length);
  {
    let queue: number[] = [];
    for (let o = 0; o < cells.length; o++) { const c = cells[o]!; if (glowing.has(c)) { light[o] = 15; queue.push(o); } else if (c === dim) { light[o] = 5; queue.push(o); } }
    for (let l = 15; l > 1; l--) {
      const next: number[] = [];
      for (const o of queue) {
        if (light[o]! > l) continue;
        if (light[o]! < l) { next.push(o); continue; }
        const x = o % nx, y = Math.floor(o / layer), z = Math.floor((o - y * layer) / nx);
        for (const [dx, dy, dz] of step) {
          const X = x + dx, Y = y + dy, Z = z + dz;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
          const q = (Y * nz + Z) * nx + X;
          if (solid[cells[q]!] || light[q]! >= l - 1) continue;
          light[q] = l - 1;
          next.push(q);
        }
      }
      queue = next;
    }
  }

  // 岩浆海映上来的红光：四格一粗格，从液面往上顺着空气走，走得越远越暗
  const cx = nx / 4, cy = ny / 4, cz = nz / 4, far = new Float32Array(cx * cy * cz).fill(Infinity), opens = new Uint8Array(far.length);
  {
    const heads: number[] = [];
    for (let y = 0; y < cy; y++) for (let z = 0; z < cz; z++) for (let x = 0; x < cx; x++) {
      let air = 0, hot = 0;
      for (let k = 0; k < 64; k++) { const c = cells[((y * 4 + (k >> 4)) * nz + z * 4 + ((k >> 2) & 3)) * nx + x * 4 + (k & 3)]!; if (!solid[c] && c !== lava) air++; if (c === lava) hot++; }
      const o = (y * cz + z) * cx + x;
      opens[o] = air > 12 ? 1 : 0;
      if (opens[o] && (hot > 4 || (y > 0 && [0, 5, 10, 15].filter((k) => cells[((y * 4 - 1) * nz + z * 4 + (k >> 2)) * nx + x * 4 + (k & 3)] === lava).length > 1))) { far[o] = 0; heads.push(o); }
    }
    for (let i = 0; i < heads.length; i++) {
      const o = heads[i]!, x = o % cx, y = Math.floor(o / (cx * cz)), z = Math.floor((o - y * cx * cz) / cx);
      for (const [dx, dy, dz] of step) {
        const X = x + dx, Y = y + dy, Z = z + dz;
        if (X < 0 || Y < 0 || Z < 0 || X >= cx || Y >= cy || Z >= cz) continue;
        const q = (Y * cz + Z) * cx + X, d = far[o]! + 4;
        if (!opens[q] || far[q]! <= d) continue;
        far[q] = d;
        heads.push(q);
      }
    }
  }
  // 断面上的石头：洞边上的叫洞里的热气烤着，光往石头里渗几格，越深越暗。不接着算的话，亮的地方到粗格的边上直着断掉
  const soaked = far.slice(), rock = 13;
  {
    let ring = [...soaked.keys()].filter((o) => soaked[o] !== Infinity);
    while (ring.length) {
      const next: number[] = [];
      for (const o of ring) {
        const x = o % cx, y = Math.floor(o / (cx * cz)), z = Math.floor((o - y * cx * cz) / cx), d = soaked[o]! + 4 + rock;
        if (d > 110) continue;
        for (const [dx, dy, dz] of step) {
          const X = x + dx, Y = y + dy, Z = z + dz, q = (Y * cz + Z) * cx + X;
          if (X < 0 || Y < 0 || Z < 0 || X >= cx || Y >= cy || Z >= cz || soaked[q]! <= d) continue;
          soaked[q] = d;
          next.push(q);
        }
      }
      ring = next;
    }
  }
  /** field 用哪一份：洞里的面 far（石头那几格不算），断面 soaked */
  const redAt = (x: number, y: number, z: number, field: Float32Array) => {
    const X = x / 4 - 0.5, Y = y / 4 - 0.5, Z = z / 4 - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), z0 = Math.floor(Z);
    let sum = 0, all = 0;
    for (let k = 0; k < 8; k++) {
      const a = x0 + (k & 1), b = y0 + ((k >> 1) & 1), c = z0 + (k >> 2);
      if (a < 0 || b < 0 || c < 0 || a >= cx || b >= cy || c >= cz) continue;
      const w = (k & 1 ? X - x0 : 1 - X + x0) * ((k >> 1) & 1 ? Y - y0 : 1 - Y + y0) * (k >> 2 ? Z - z0 : 1 - Z + z0), d = field[(b * cz + c) * cx + a]!;
      if (d === Infinity && field === far) continue;
      sum += d === Infinity ? 0 : w * Math.exp(-d / 26);
      all += w;
    }
    return all > 0.05 ? sum / all : 0;
  };

  // 断面上每格离边缘（空腔、顶、底、西头）几格
  /** 一张平面上每格离最近的空格几格：w 宽，hard 是不是实心，outer 边外算不算空 */
  const spread = (w: number, hard: (a: number, y: number) => boolean, outer: (a: number, y: number) => boolean) => {
    const d = new Uint8Array(w * ny).fill(255);
    let ring: number[] = [];
    for (let y = 0; y < ny; y++) for (let a = 0; a < w; a++) if (!hard(a, y)) d[y * w + a] = 0;
    for (let y = 0; y < ny; y++) for (let a = 0; a < w; a++) {
      if (d[y * w + a] === 0) continue;
      const open = (p: number, q: number) => (p < 0 || q < 0 || q >= ny || p >= w ? outer(p, q) : d[q * w + p] === 0);
      if (open(a - 1, y) || open(a + 1, y) || open(a, y - 1) || open(a, y + 1)) { d[y * w + a] = 1; ring.push(y * w + a); }
    }
    for (let k = 2; ring.length && k < 120; k++) {
      const next: number[] = [];
      for (const o of ring) { const a = o % w, y = Math.floor(o / w); for (const [p, q] of [[a - 1, y], [a + 1, y], [a, y - 1], [a, y + 1]] as const) if (p >= 0 && q >= 0 && p < w && q < ny && d[q * w + p] === 255) { d[q * w + p] = k; next.push(q * w + p); } }
      ring = next;
    }
    return d;
  };
  const rim = [cutZ - 1, cutZ].map((z) => spread(nx, (x, y) => { const c = cells[(y * nz + z) * nx + x]!; return solid[c] === 1 || c === lava; }, (x) => x < nx));
  const mouthRim = spread(nz, (z, y) => { const c = cells[(y * nz + z) * nx]!; return solid[c] === 1; }, () => false);

  const bag = () => ({ cap: 1 << 18, quads: 0, position: new Int16Array(4 << 20), normal: new Int8Array(4 << 20), tile: new Uint16Array(4 << 20), lit: new Uint8Array(4 << 20) });
  const bags = [bag(), bag()];
  const room = (b: ReturnType<typeof bag>) => {
    if (b.quads < b.cap) return;
    b.cap *= 2;
    const grow = <T extends Int16Array | Int8Array | Uint16Array | Uint8Array>(a: T): T => { const g = new (a.constructor as new (n: number) => T)(b.cap * 16); g.set(a as never); return g; };
    [b.position, b.normal, b.tile, b.lit] = [grow(b.position), grow(b.normal), grow(b.tile), grow(b.lit)];
  };
  const at = (x: number, y: number, z: number, side: number) => {
    // 刀口另一边不算挡：两半分开以后那边是空的
    if (x < 0 || y >= ny || (side === 0 ? z >= cutZ : z < cutZ)) return 0;
    if (y < 0 || x >= nx || z < 0 || z >= nz) return unknown;
    return cells[(y * nz + z) * nx + x]!;
  };
  const four = new Float32Array(3);
  // 面表是个代理对象，按号取一次就留着
  const table = new Map<number, Float32Array>();
  const facesOf = (v: number) => { let f = table.get(v); if (!f) table.set(v, (f = faceTable[v]!)); return f; };
  /** 一个顶点（格子坐标）在面朝的那一侧：周围四格几格挡着、几级光、多少红光 */
  const sample = (px: number, py: number, pz: number, axis: number, sign: number, side: number, field: Float32Array) => {
    let shut = 0, lit = 0, free = 0;
    for (let k = 0; k < 4; k++) {
      const a = k & 1 ? 0.02 : -0.02, b = k >> 1 ? 0.02 : -0.02, off = sign * 0.5;
      const X = Math.floor(axis === 0 ? px + off : px + a), Y = Math.floor(axis === 1 ? py + off : py + (axis === 0 ? a : b)), Z = Math.floor(axis === 2 ? pz + off : pz + b);
      const c = at(X, Y, Z, side);
      if (solid[c]) { shut++; continue; }
      free++;
      if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz && (side === 0 ? Z < cutZ : Z >= cutZ)) lit += light[(Y * nz + Z) * nx + X]!;
    }
    four[0] = 1 - shut * 0.21;
    four[1] = free ? lit / free / 15 : 0;
    four[2] = redAt(px, py, pz, field);
  };

  const exposed = (o: number, x: number, y: number, z: number, side: number) => x === 0 || z === (side === 0 ? cutZ - 1 : cutZ) || seen[o - 1]! > 0 || (x < nx - 1 && seen[o + 1]! > 0) || (z > 0 && seen[o - nx]! > 0) || (z < nz - 1 && seen[o + nx]! > 0) || (y > 0 && seen[o - layer]! > 0) || (y < ny - 1 && seen[o + layer]! > 0);
  for (let y = 0; y < ny; y++)
    for (let z = zLo; z < zHi; z++) {
      const side = z < cutZ ? 0 : 1, b = bags[side]!;
      for (let x = 0; x < nx; x++) {
        const o = (y * nz + z) * nx + x, c = cells[o]!;
        if (!c) continue;
        const full = solid[c] || c === lava, X = x + slab.x0, Y = y + slab.y0, Z = z + slab.z0;
        if (!full && !seen[o]) continue;
        // 整格方块六面都贴着实心的，里头看不见
        if (full && !exposed(o, x, y, z, side)) continue;
        // 岩浆在方块表里只有液面，按整格的方块画六面，颜色材质里现算；没存的地方封上一层下界岩，洞才不会看穿
        const v0 = c === lava || c === unknown ? voxel[plain]! : voxel[c]!, faces = facesOf(defaultBlockTable.pickVariant(v0, X, Y, Z) || v0);
        for (let q = 0; q < faces.length; q += faceStride) {
          const cull = faces[q + 1]!, dir = faces[q]!;
          let flags = glowing.has(c) ? faceFlag.glow : 0;
          if (c === lava) flags |= faceFlag.lava;
          if (cull < 6) {
            const [dx, dy, dz] = step[cull]!, a = x + dx, e = y + dy, g = z + dz, cutFace = cull === (side === 0 ? 3 : 2) && z === (side === 0 ? cutZ - 1 : cutZ), west = cull === 1 && x === 0;
            // 顶上由战场自己的地面盖着，底、东、南、北几面镜头看不到
            if (!cutFace && !west) {
              if (a < 0 || e < 0 || g < 0 || a >= nx || e >= ny || g >= nz) continue;
              const n = (e * nz + g) * nx + a;
              if (!seen[n] || solid[cells[n]!] || (c === lava && cells[n] === lava)) continue;
            }
            if (cutFace) flags |= faceFlag.cut;
            if (west) flags |= faceFlag.west;
          }
          room(b);
          const v = b.quads * 4, nX = faces[q + 26]!, nY = faces[q + 27]!, nZ = faces[q + 28]!, tex = faces[q + 2]!;
          const axis = dir >= 6 ? 1 : dir < 2 ? 0 : dir < 4 ? 2 : 1, sign = dir >= 6 ? 1 : dir === 0 || dir === 3 || dir === 4 ? 1 : -1, edge = flags & faceFlag.cut ? Math.min(120, rim[side]![y * nx + x]!) : flags & faceFlag.west ? Math.min(120, mouthRim[y * nz + z]!) : 0;
          for (let k = 0; k < 4; k++) {
            const px = faces[q + 6 + k * 3]!, py = faces[q + 7 + k * 3]!, lift = faces[q + 8 + k * 3]!, pz = c === lava && lift > 0.99 && at(x, y + 1, z, side) !== lava ? 1 - 1 / 9 : lift, i = (v + k) * 4;
            // 格子坐标里的顶点：py 是往北
            const gx = x + px, gy = y + pz, gz = z + 1 - py;
            b.position[i] = Math.round((X + px) * 64);
            b.position[i + 1] = Math.round((-Z - 1 + py) * 64);
            b.position[i + 2] = Math.round((Y + pz) * 64);
            b.normal[i] = Math.round(nX * 127);
            b.normal[i + 1] = Math.round(nY * 127);
            b.normal[i + 2] = Math.round(nZ * 127);
            b.normal[i + 3] = edge;
            b.tile[i] = tex;
            b.tile[i + 1] = Math.round(faces[q + 18 + k * 2]! * 1024);
            b.tile[i + 2] = Math.round(faces[q + 19 + k * 2]! * 1024);
            b.tile[i + 3] = flags;
            if (dir >= 6) { four[0] = 0.92; four[1] = light[o]! / 15; four[2] = redAt(gx, gy, gz, far); } else sample(gx, gy, gz, axis, sign, side, flags & faceFlag.cut ? soaked : far);
            const deep = Math.min(x + px, Math.abs(gz - cutZ)) / kept;
            b.lit[i] = Math.round(four[0]! * 255);
            b.lit[i + 1] = Math.round(four[1]! * 255);
            b.lit[i + 2] = Math.round(Math.min(1, four[2]!) * 255);
            b.lit[i + 3] = Math.round(Math.min(1, deep) * 255);
          }
          b.quads++;
        }
      }
    }
  const done = (b: ReturnType<typeof bag>): SlabGeometry => {
    const index = new Uint32Array(b.quads * 6), n = b.quads * 16;
    // 面表的四角从外面看是顺时针，three 的正面要逆时针
    for (let q = 0, i = 0; q < b.quads; q++) { const v = q * 4; index[i++] = v; index[i++] = v + 2; index[i++] = v + 1; index[i++] = v; index[i++] = v + 3; index[i++] = v + 2; }
    return { position: b.position.slice(0, n), normal: b.normal.slice(0, n), tile: b.tile.slice(0, n), lit: b.lit.slice(0, n), index, quads: b.quads };
  };
  return { north: done(bags[0]!), south: done(bags[1]!) };
};
