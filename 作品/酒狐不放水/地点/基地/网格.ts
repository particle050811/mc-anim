// 基地的网格：方块网格 → 按渲染类分的几份缓冲。照方块表的面拼，遮住的面剔掉；天光、带色方块光、环境遮蔽在这里按顶点算好写进顶点，材质（材质.ts）拿来乘环境光、加方块光。
// 场景坐标 Z 朝上：游戏的格 (x, y, z) 占场景 [x, x+1]×[−z−1, −z]×[y, y+1]。水单独出（湖面.tsx 画）。
import { lerp } from '@engine/core/数学.ts';
import * as THREE from 'three';
import { blockProps, defaultBlockTable, faceStride, faceTable, voxelFromState } from '@engine/voxel/真实方块表.ts';
import type { Base } from './基地.ts';
import { bakeLight, lightColors, lightGroups, levelToLight } from './光照.ts';
import { groundAt } from './地形.ts';
import { idOf, noise } from './搭建.ts';

export type MeshClass = '实心' | '镂空' | '半透明';
/** 顶点格式：位置、法线、贴图号和格内 uv（×1024）和这面是什么（1 自发光、2 树叶）、染色、烘好的光（天光、红、绿、蓝，都存开方） */
export type BaseGeometry = { 种类: MeshClass; geometry: THREE.BufferGeometry };
/** 一格水：顶面高、底下多深、是不是湖（溪和瀑布不是） */
export type WaterCell = { x: number; z: number; top: number; depth: number; lake: boolean };
export type WaterFall = { x: number; z: number; y0: number; y1: number; dir: 0 | 1 | 2 | 3 };

class Bag {
  pos: Float32Array;
  nor: Int8Array;
  tile: Uint16Array;
  tint: Uint8Array;
  lit: Uint8Array;
  n = 0;
  private cap: number;
  constructor(cap: number) {
    this.cap = cap;
    this.pos = new Float32Array(cap * 3);
    this.nor = new Int8Array(cap * 4);
    this.tile = new Uint16Array(cap * 4);
    this.tint = new Uint8Array(cap * 4);
    this.lit = new Uint8Array(cap * 4);
  }
  room() {
    if (this.n + 4 <= this.cap) return;
    this.cap *= 2;
    const grow = <T extends Float32Array | Int8Array | Uint16Array | Uint8Array>(a: T, k: number): T => {
      const g = new (a.constructor as new (n: number) => T)(this.cap * k);
      g.set(a as never);
      return g;
    };
    this.pos = grow(this.pos, 3);
    this.nor = grow(this.nor, 4);
    this.tile = grow(this.tile, 4);
    this.tint = grow(this.tint, 4);
    this.lit = grow(this.lit, 4);
  }
  geometry() {
    const quads = this.n / 4, index = new Uint32Array(quads * 6);
    // 面表的四角从外面看是顺时针，three 的正面要逆时针
    for (let q = 0; q < quads; q++) index.set([q * 4, q * 4 + 2, q * 4 + 1, q * 4, q * 4 + 3, q * 4 + 2], q * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.n * 4), 4, true));
    g.setAttribute('tile', new THREE.BufferAttribute(this.tile.slice(0, this.n * 4), 4));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint.slice(0, this.n * 4), 4, true));
    g.setAttribute('lit', new THREE.BufferAttribute(this.lit.slice(0, this.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** 剔除方向（场景坐标 +x −x +y −y +z −z）→ 游戏坐标的邻格 */
const neighbour: readonly (readonly [number, number, number])[] = [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0]];
const biome = 'minecraft:forest';
/** 秋天的草偏黄、树叶暗一点：群系色上再乘的颜色 */
const autumn: Record<number, readonly [number, number, number]> = { 1: [1.22, 0.98, 0.8], 2: [1.05, 0.95, 0.85] };

/** 树叶按片区变色：乘在贴图上的颜色 */
const leafHue = (s: string, x: number, y: number, z: number): readonly [number, number, number] | null => {
  const id = idOf(s), n = 0.5 + 0.5 * noise(x + y * 0.3, z, 11, 133), m = 0.5 + 0.5 * noise(x, z + y * 0.4, 4, 134);
  if (id === 'ars_nouveau:red_archwood_leaves') return [lerp(0.72, 1, m), lerp(0.5, 1, n) * lerp(0.8, 1, m), lerp(0.55, 0.9, n)];
  if (id === 'goety:chorus_leaves') return [lerp(0.86, 1, m), lerp(0.74, 0.98, n) * lerp(0.9, 1, m), lerp(0.5, 0.8, n)];
  if (id === 'goety:pine_leaves') return [lerp(0.7, 0.95, m), lerp(0.75, 1, m), lerp(0.66, 0.9, n)];
  return null;
};

/** cut：高过这一层的方块不要（掀开屋顶看里面） */
export const buildMeshes = ({ grid: b }: Pick<Base, 'grid'>, cut = Infinity) => {
  const [mx, my, mz] = b.min, [sx, sy, sz] = b.size, layer = sx * sz;
  const cells = cut === Infinity ? b.cells : b.cells.slice().fill(0, (cut + 1 - my) * layer);
  const water = b.palette.map((s) => idOf(s) === 'minecraft:water');
  const voxel = b.palette.map((s, i) => (!s || water[i] ? 0 : voxelFromState(s)));
  const missing = b.usedStates().filter((s) => idOf(s) !== 'minecraft:water' && !voxelFromState(s));
  if (missing.length) throw new Error(`方块表里没有基地用到的 ${missing.length} 种方块，重跑 列状态.ts 和配方「方块附加-酒狐不放水」：${missing.slice(0, 6).join('、')}`);
  const full = Uint8Array.from(voxel, (v) => (v ? blockProps.full[v]! : 0));
  const leaf = Uint8Array.from(voxel, (v) => (v ? blockProps.leaf[v]! : 0));
  const glassy = b.palette.map((s) => (/glass|ice$|window/.test(s) ? idOf(s) : ''));
  const glowing = b.palette.map((s) => (/^minecraft:(fire|soul_fire|lava|magma_block|sea_lantern|ochre_froglight|glowstone|shroomlight|lantern|soul_lantern|campfire)|lava_cauldron|twigs:lamp|paper_lantern|red_paper_lamp|quartz_fixture|soul_brazier\[.*lit=true/.test(s) ? 1 : 0));
  // 等离子体由 聚变芯.tsx 画，这里只借它的光
  const animated = b.palette.map((s) => idOf(s) === 'jiuhu_base:plasma');
  const light = bakeLight({ min: b.min, size: b.size, cells }, b.palette, full, Uint8Array.from(b.palette, (_s, i) => (water[i] || leaf[i] ? 1 : 0)));
  const lut = Array.from({ length: 16 }, (_, l) => levelToLight(l)), rgb = lightGroups.map((g) => lightColors[g]), fields = lightGroups.map((g) => light.block[g]);

  // 点上的光和遮蔽：取周围八格的平均，挡光的格不算光、算遮蔽
  const at = new Float32Array(5);
  const sample = (px: number, py: number, pz: number) => {
    const fx = px - 0.5, fy = py - 0.5, fz = pz - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz), ux = fx - x0, uy = fy - y0, uz = fz - z0;
    at.fill(0);
    let open = 0;
    for (let k = 0; k < 8; k++) {
      const X = x0 + (k & 1) - mx, Y = y0 + ((k >> 1) & 1) - my, Z = z0 + (k >> 2) - mz;
      const w = (k & 1 ? ux : 1 - ux) * ((k >> 1) & 1 ? uy : 1 - uy) * (k >> 2 ? uz : 1 - uz);
      if (w < 1e-4) continue;
      if (X < 0 || Z < 0 || Y >= sy || X >= sx || Z >= sz) {
        open += w;
        at[0]! += w;
        continue;
      }
      if (Y < 0) continue;
      const o = (Y * sz + Z) * sx + X;
      if (full[cells[o]!]) continue;
      open += w;
      at[0]! += w * lut[light.sky[o]!]!;
      for (let g = 0; g < fields.length; g++) {
        const l = fields[g]![o]!;
        if (!l) continue;
        const v = w * lut[l]!, c = rgb[g]!;
        at[1]! += v * c[0];
        at[2]! += v * c[1];
        at[3]! += v * c[2];
      }
    }
    // 光取开着的那几格的平均；遮蔽照挡住的比例压暗
    const k = open > 0 ? (0.3 + 0.7 * Math.min(1, open * 1.08)) / open : 0;
    for (let i = 0; i < 4; i++) at[i]! *= k;
  };

  const bags: Record<MeshClass, Bag> = { 实心: new Bag(1 << 20), 镂空: new Bag(1 << 21), 半透明: new Bag(1 << 12) };
  const waterCells: WaterCell[] = [], falls: WaterFall[] = [];
  const cellAt = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? -1 : cells[(y * sz + z) * sx + x]!);
  const encode = (v: number) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 2) * 255));
  for (let o = 0; o < cells.length; o++) {
    const c = cells[o]!;
    if (!c) continue;
    const X = o % sx, Z = Math.floor((o % layer) / sx), Y = Math.floor(o / layer), x = X + mx, y = Y + my, z = Z + mz;
    if (water[c]) {
      const above = cellAt(X, Y + 1, Z);
      if (above >= 0 && !water[above]) waterCells.push({ x, z, top: y, depth: Math.max(1, y - groundAt(x, z)), lake: y === 0 });
      for (let d = 0; d < 4; d++) {
        const [dx, , dz] = neighbour[d]!, n = cellAt(X + dx, Y, Z + dz);
        if (n === 0 && y > 0) falls.push({ x, z, y0: y, y1: y + 1, dir: d as 0 | 1 | 2 | 3 });
      }
      continue;
    }
    const base = voxel[c]!;
    if (!base || animated[c]) continue;
    // 树冠里头六面都是叶子的格看不见，不画
    if (leaf[c] && neighbour.every(([dx, dy, dz]) => { const n = cellAt(X + dx, Y + dy, Z + dz); return n > 0 && (leaf[n] || full[n]); })) continue;
    const v = defaultBlockTable.pickVariant(base, x, y, z) || base;
    const faces = faceTable[v]!, count = faces.length / faceStride, kind = blockProps.layer[base]!;
    const bag = bags[kind === 2 || kind === 3 ? '半透明' : kind === 1 ? '镂空' : '实心'];
    const t = defaultBlockTable.blockTint(base, biome, x, z), route = blockProps.tint[base]!, warm = autumn[route];
    let tr = Math.min(255, ((t >> 16) & 255) * (warm?.[0] ?? 1)), tg = Math.min(255, ((t >> 8) & 255) * (warm?.[1] ?? 1)), tb = Math.min(255, (t & 255) * (warm?.[2] ?? 1));
    // 树叶一片一片深浅不同：枫从绛红到橙，银杏、松只变明暗
    const isLeaf = leaf[c]! > 0, hue = isLeaf ? leafHue(b.palette[c]!, x, y, z) : null;
    if (hue) [tr, tg, tb] = [tr * hue[0], tg * hue[1], tb * hue[2]];
    for (let f = 0; f < count; f++) {
      const q = f * faceStride, cull = faces[q + 1]!;
      if (cull < 6) {
        const [dx, dy, dz] = neighbour[cull]!, n = cellAt(X + dx, Y + dy, Z + dz);
        if (Y + dy < 0) continue;
        if (n > 0 && (full[n] || (glassy[c] && glassy[n] === glassy[c]))) continue;
      }
      const nx = faces[q + 26]!, ny = faces[q + 27]!, nz = faces[q + 28]!, glow = glowing[c] || (faces[q + 5]! & 2) > 0 ? 1 : isLeaf ? 2 : 0;
      const write = (into: Bag, tex: number, tinted: boolean, lift: number) => {
        into.room();
        for (let k = 0; k < 4; k++) {
          const i = into.n++, px = faces[q + 6 + k * 3]!, py = faces[q + 7 + k * 3]!, pz = faces[q + 8 + k * 3]!;
          into.pos[i * 3] = x + px + nx * lift;
          into.pos[i * 3 + 1] = -z - 1 + py + ny * lift;
          into.pos[i * 3 + 2] = y + pz + nz * lift;
          into.nor.set([nx * 127, ny * 127, nz * 127, 0], i * 4);
          into.tile.set([tex, Math.round(faces[q + 18 + k * 2]! * 1024), Math.round(faces[q + 19 + k * 2]! * 1024), glow], i * 4);
          into.tint.set(tinted || hue ? [tr, tg, tb, 255] : [255, 255, 255, 255], i * 4);
          sample(x + px + nx * 0.5, y + pz + nz * 0.5, z + 1 - py - ny * 0.5);
          into.lit.set([encode(at[0]!), encode(at[1]!), encode(at[2]!), encode(at[3]!)], i * 4);
        }
      };
      write(bag, faces[q + 2]!, faces[q + 4]! > 0, 0);
      if (faces[q + 3]! >= 0) write(bags.镂空, faces[q + 3]!, true, 0.002);
    }
  }
  const parts = (Object.keys(bags) as MeshClass[]).filter((k) => bags[k].n > 0).map((k): BaseGeometry => ({ 种类: k, geometry: bags[k].geometry() }));
  return { parts, waterCells, falls, quads: Object.fromEntries((Object.keys(bags) as MeshClass[]).map((k) => [k, bags[k].n / 4])) };
};
export type BaseMeshes = ReturnType<typeof buildMeshes>;
