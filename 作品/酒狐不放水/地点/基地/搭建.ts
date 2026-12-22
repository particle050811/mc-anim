// 基地的方块网格和搭建手法。坐标照游戏（x 东、y 上、z 南），一格一个方块状态字符串；场景坐标在 网格.ts 里换（x 东、y 北、z 上）。
// 只有纯数据，引 engine 也只引 core 里的纯函数：Node 能直接跑（列状态.ts 列要导的方块、接线检查都靠它）。
// 撞格会报错：地形（ground）可以被盖掉，建筑、机器、管线（solid）只能放一次，要改同一格得写 replace。这样机器叠机器、管子穿墙当场就能查出来。

import { smoothstep01 } from '@engine/core/数学.ts';

export type Dir = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';
export type Horizontal = 'north' | 'south' | 'east' | 'west';
export const horizontals: readonly Horizontal[] = ['north', 'east', 'south', 'west'];
export const directions: readonly Dir[] = ['down', 'up', 'north', 'south', 'west', 'east'];
export const step: Record<Dir, readonly [number, number, number]> = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
export const opposite: Record<Dir, Dir> = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };
export const clockwise: Record<Horizontal, Horizontal> = { north: 'east', east: 'south', south: 'west', west: 'north' };
export const counterClockwise: Record<Horizontal, Horizontal> = { north: 'west', west: 'south', south: 'east', east: 'north' };

/** 方块 id 加属性 → 状态字符串，属性按字母序（和 关键帧方块.py 的 state_name 一样） */
export const state = (id: string, props: Record<string, string | number | boolean> = {}): string => {
  const name = id.includes(':') ? id : `minecraft:${id}`;
  const keys = Object.keys(props).sort();
  return keys.length ? `${name}[${keys.map((k) => `${k}=${props[k]}`).join(',')}]` : name;
};
export const idOf = (s: string) => s.split('[')[0]!;
export const propsOf = (s: string): Record<string, string> => {
  const at = s.indexOf('[');
  return at < 0 ? {} : Object.fromEntries(s.slice(at + 1, -1).split(',').filter(Boolean).map((kv) => kv.split('=') as [string, string]));
};

/** 每格放的是什么：地形能被盖掉，植物能被建筑盖掉，建筑只放一次 */
export type Kind = 'ground' | 'plant' | 'solid';
const kindCode: Record<Kind, number> = { ground: 1, plant: 2, solid: 3 };

export type Box = readonly [number, number, number, number, number, number];

export class Builder {
  readonly min: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  /** 每格的状态号，0 = 空 */
  readonly cells: Uint16Array;
  readonly kinds: Uint8Array;
  /** 状态号 → 状态字符串 */
  readonly palette: string[] = [''];
  /** 现在在搭哪一块（撞格报错时说得清是谁） */
  part = '';
  /** 开着的时候，墙和地板遇到已经走好的线就让开（线从墙里穿过去） */
  yieldToLines = false;
  private readonly index = new Map<string, number>();
  private readonly partNames: string[] = [''];
  private readonly parts: Uint8Array;
  private readonly clashes: string[] = [];

  constructor(min: readonly [number, number, number], max: readonly [number, number, number]) {
    this.min = min;
    this.size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const n = this.size[0] * this.size[1] * this.size[2];
    this.cells = new Uint16Array(n);
    this.kinds = new Uint8Array(n);
    this.parts = new Uint8Array(n);
  }

  at(x: number, y: number, z: number): number {
    const i = x - this.min[0], j = y - this.min[1], k = z - this.min[2];
    if (i < 0 || j < 0 || k < 0 || i >= this.size[0] || j >= this.size[1] || k >= this.size[2]) return -1;
    return (j * this.size[2] + k) * this.size[0] + i;
  }

  get(x: number, y: number, z: number): string {
    const o = this.at(x, y, z);
    return o < 0 ? '' : this.palette[this.cells[o]!]!;
  }

  kindAt(x: number, y: number, z: number): number {
    const o = this.at(x, y, z);
    return o < 0 ? 0 : this.kinds[o]!;
  }

  isEmpty(x: number, y: number, z: number) {
    const o = this.at(x, y, z);
    return o >= 0 && this.cells[o] === 0;
  }

  private codeOf(s: string) {
    if (!s) return 0;
    let c = this.index.get(s);
    if (c === undefined) {
      c = this.palette.length;
      if (c > 65535) throw new Error('方块状态超过 65535 种');
      this.palette.push(s);
      this.index.set(s, c);
    }
    return c;
  }

  private partCode() {
    let c = this.partNames.indexOf(this.part);
    if (c < 0) {
      c = this.partNames.length;
      this.partNames.push(this.part);
    }
    return c;
  }

  partAt(x: number, y: number, z: number) {
    const o = this.at(x, y, z);
    return o < 0 ? '' : this.partNames[this.parts[o]!]!;
  }

  put(x: number, y: number, z: number, s: string, kind: Kind = 'solid', replace = false) {
    const o = this.at(x, y, z);
    if (o < 0) {
      if (kind === 'solid') this.clashes.push(`${this.part}：(${x}, ${y}, ${z}) 出了网格（${idOf(s)}）`);
      return;
    }
    const had = this.kinds[o]!;
    if (!replace && had === kindCode.solid && this.cells[o] !== 0) {
      if (kind !== 'solid') return; // 地形、植物不盖建筑
      const old = this.palette[this.cells[o]!]!;
      if (old === s || (this.yieldToLines && old.startsWith('线路:'))) return;
      this.clashes.push(`${this.part}：(${x}, ${y}, ${z}) 要放 ${idOf(s)}，已经有 ${this.partNames[this.parts[o]!]} 的 ${idOf(old)}`);
      return;
    }
    if (!replace && kind === 'plant' && this.cells[o] !== 0) return;
    this.cells[o] = this.codeOf(s);
    this.kinds[o] = s ? kindCode[kind] : 0;
    this.parts[o] = this.partCode();
  }

  /** 挖空（屋子里、机房里）：地形、建筑都清掉 */
  carve(b: Box) {
    this.each(b, (x, y, z) => this.put(x, y, z, '', 'solid', true));
  }

  each([x0, y0, z0, x1, y1, z1]: Box, f: (x: number, y: number, z: number) => void) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) f(x, y, z);
  }

  fill(b: Box, s: string | ((x: number, y: number, z: number) => string), kind: Kind = 'solid', replace = false) {
    this.each(b, (x, y, z) => {
      const v = typeof s === 'string' ? s : s(x, y, z);
      if (v) this.put(x, y, z, v, kind, replace);
    });
  }

  /** 四面墙（不含顶、底） */
  walls([x0, y0, z0, x1, y1, z1]: Box, s: string | ((x: number, y: number, z: number) => string), replace = false) {
    this.fill([x0, y0, z0, x1, y1, z1], (x, y, z) => (x === x0 || x === x1 || z === z0 || z === z1 ? (typeof s === 'string' ? s : s(x, y, z)) : ''), 'solid', replace);
  }

  /** 搭完核一遍：有撞格就报错，列出前几处 */
  finish() {
    if (this.clashes.length) throw new Error(`基地有 ${this.clashes.length} 处撞格：\n${this.clashes.slice(0, 40).join('\n')}`);
  }

  get clashList(): readonly string[] {
    return this.clashes;
  }

  /** 用到的状态（按状态串排序），给导方块表的状态表 */
  usedStates(): string[] {
    const seen = new Uint8Array(this.palette.length);
    for (const c of this.cells) seen[c] = 1;
    return this.palette.filter((s, i) => s && seen[i]).sort();
  }
}

// ---------- 楼梯、栅栏、墙、玻璃板的连接（照原版 1.20.1 的规则） ----------

const notFull =
  /_(slab|stairs|fence|fence_gate|wall|pane|door|trapdoor|button|pressure_plate|carpet|sign|banner|torch|candle|head|skull|rail|lantern|chain|bars|rod|leaves|sapling|bush|tulip|crop|mat|post|bud|cluster|pot|lamp_post|table_cloth|litter|handrail|chair|table|bench|couch|torch|vines|plant|pedestal|altar|cage|shoji|vertical_slab|stone_lantern)$/;
const notFullIds = new Set(
  ('minecraft:lantern minecraft:soul_lantern minecraft:chain minecraft:water minecraft:lava minecraft:ladder minecraft:campfire minecraft:soul_campfire minecraft:grass minecraft:fern minecraft:tall_grass minecraft:large_fern ' +
    'minecraft:lily_pad minecraft:sugar_cane minecraft:bamboo minecraft:snow minecraft:torch minecraft:wall_torch minecraft:soul_torch minecraft:candle minecraft:bell minecraft:lectern minecraft:enchanting_table minecraft:brewing_stand ' +
    'minecraft:cauldron minecraft:lava_cauldron minecraft:water_cauldron minecraft:anvil minecraft:hopper minecraft:flower_pot minecraft:chest minecraft:ender_chest minecraft:grindstone minecraft:stonecutter minecraft:composter ' +
    'minecraft:wheat minecraft:carrots minecraft:potatoes minecraft:rail minecraft:soul_fire minecraft:fire minecraft:azalea minecraft:flowering_azalea minecraft:end_rod minecraft:lightning_rod').split(' '),
);
/** 整格不透明、能让栅栏玻璃板接上去的方块（大多数模组机器都按整格算） */
export const isSturdy = (s: string) => {
  if (!s) return false;
  const id = idOf(s);
  if (notFullIds.has(id) || notFull.test(id) || id.startsWith('jiuhu_base:ae_') || id.startsWith('jiuhu_base:mek_') || id.startsWith('jiuhu_base:pipez_') || id.endsWith('mystical_flower')) return false;
  return true;
};
const isStairs = (s: string) => idOf(s).endsWith('_stairs');
const isFence = (id: string) => id.endsWith('_fence');
const isGate = (id: string) => id.endsWith('_fence_gate');
const isWall = (id: string) => id.endsWith('_wall') && !id.includes('wall_');
const isPane = (id: string) => id.endsWith('_pane') || id.endsWith('_bars');

const stairShape = (b: Builder, x: number, y: number, z: number, p: Record<string, string>): string => {
  const facing = p.facing as Horizontal, half = p.half;
  const look = (d: Horizontal) => {
    const [dx, , dz] = step[d];
    const s = b.get(x + dx, y, z + dz);
    return isStairs(s) ? propsOf(s) : null;
  };
  const canTake = (d: Horizontal) => {
    const n = look(d);
    return !n || n.facing !== facing || n.half !== half;
  };
  const axis = (d: string) => (d === 'north' || d === 'south' ? 'z' : 'x');
  const front = look(facing);
  if (front && front.half === half && axis(front.facing!) !== axis(facing) && canTake(opposite[front.facing as Horizontal] as Horizontal)) return front.facing === counterClockwise[facing] ? 'outer_left' : 'outer_right';
  const back = look(opposite[facing] as Horizontal);
  if (back && back.half === half && axis(back.facing!) !== axis(facing) && canTake(back.facing as Horizontal)) return back.facing === counterClockwise[facing] ? 'inner_left' : 'inner_right';
  return 'straight';
};

/** 楼梯（没写 shape 的）、栅栏、墙、玻璃板照邻居算好连接。全部放完后跑一次 */
export const resolveShapes = (b: Builder) => {
  const [mx, my, mz] = b.min, [sx, sy, sz] = b.size;
  const updates: [number, number, number, string][] = [];
  for (let y = my; y < my + sy; y++)
    for (let z = mz; z < mz + sz; z++)
      for (let x = mx; x < mx + sx; x++) {
        const s = b.get(x, y, z);
        if (!s) continue;
        const id = idOf(s);
        const stairs = id.endsWith('_stairs'), fence = isFence(id), wall = isWall(id), pane = isPane(id);
        if (!stairs && !fence && !wall && !pane) continue;
        const p = propsOf(s);
        if (stairs) {
          if (p.shape) continue;
          updates.push([x, y, z, state(id, { ...p, shape: stairShape(b, x, y, z, p) })]);
          continue;
        }
        const link: Record<string, boolean> = {};
        for (const d of horizontals) {
          const [dx, , dz] = step[d];
          const n = b.get(x + dx, y, z + dz), ni = n ? idOf(n) : '';
          const gate = isGate(ni) && propsOf(n).facing !== d && propsOf(n).facing !== opposite[d];
          if (fence) link[d] = isFence(ni) || gate || isSturdy(n);
          else if (wall) link[d] = isWall(ni) || isPane(ni) || gate || isSturdy(n);
          else link[d] = isPane(ni) || isWall(ni) || isSturdy(n);
        }
        if (wall) {
          const above = b.get(x, y + 1, z), ai = above ? idOf(above) : '';
          const tall = isSturdy(above) || (isWall(ai) && false);
          const straight = (link.north && link.south && !link.east && !link.west) || (link.east && link.west && !link.north && !link.south);
          const v = (on: boolean) => (on ? (tall ? 'tall' : 'low') : 'none');
          updates.push([x, y, z, state(id, { north: v(link.north!), south: v(link.south!), east: v(link.east!), west: v(link.west!), up: !straight || Boolean(above && !isSturdy(above)) })]);
        } else updates.push([x, y, z, state(id, { north: link.north!, south: link.south!, east: link.east!, west: link.west! })]);
      }
  for (const [x, y, z, s] of updates) b.put(x, y, z, s, 'solid', true);
};

/** 会和同类连成一片的方块（合成 CPU、量子计算机、石英玻璃、装配矩阵玻璃）：六个方向连没连写进状态。全部放完后跑一次 */
export const resolveFormed = (b: Builder) => {
  const family = (s: string) => {
    const id = idOf(s);
    return id.startsWith('jiuhu_base:cpu_') ? 'cpu' : /^jiuhu_base:(quantum_shell|quartz_glass|matrix_glass|window)$/.test(id) ? id : '';
  };
  const [mx, my, mz] = b.min, [sx, sy, sz] = b.size, names = b.palette.map(family);
  const updates: [number, number, number, string][] = [];
  for (let o = 0; o < b.cells.length; o++) {
    const mine = names[b.cells[o]!];
    if (!mine) continue;
    const x = (o % sx) + mx, z = Math.floor((o % (sx * sz)) / sx) + mz, y = Math.floor(o / (sx * sz)) + my;
    const props = Object.fromEntries(directions.map((d) => [d, family(b.get(x + step[d][0], y + step[d][1], z + step[d][2])) === mine]));
    // 六面都连着的在里头，看不见；大玻璃隔几格有一道反光
    const extra: Record<string, boolean> = mine === 'jiuhu_base:window' ? { glint: hash(x, y, z, 77) < 0.03 } : {};
    updates.push([x, y, z, Object.values(props).every(Boolean) ? '' : state(idOf(b.get(x, y, z)), { ...props, ...extra })]);
  }
  void sy;
  for (const [x, y, z, s] of updates) b.put(x, y, z, s, 'solid', true);
};

/** 按格坐标取 0～1 的定值随机数（同一格每次一样） */
export const hash = (x: number, y: number, z: number, seed = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** 平滑的二维噪声，−1～1 */
export const noise = (x: number, z: number, scale: number, seed = 0) => {
  const u = x / scale, v = z / scale, i = Math.floor(u), j = Math.floor(v), a = smoothstep01(u - i), c = smoothstep01(v - j);
  const g = (p: number, q: number) => hash(p, 7, q, seed) * 2 - 1;
  return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - c) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * c;
};
/** 几层噪声叠起来 */
export const fractal = (x: number, z: number, scale: number, seed = 0, octaves = 3) => {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x, z, scale / 2 ** o, seed + o * 17) * amp;
    total += amp;
    amp /= 2;
  }
  return sum / total;
};
/** 从几种状态里按权重挑 */
export const pick = (r: number, choices: readonly (readonly [string, number])[]) => {
  const total = choices.reduce((s, c) => s + c[1], 0);
  let v = r * total;
  for (const [s, w] of choices) if ((v -= w) < 0) return s;
  return choices[choices.length - 1]![0];
};
