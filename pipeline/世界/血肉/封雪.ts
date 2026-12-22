// 封山：长成的肉山连同脚下的血肉埋进厚雪，变成一座雪山。
// 做法：血肉的顶面加上积雪厚度、再加上被埋的头和獠牙冠的起伏，当作起点；雪从这里往外、往下滑，
// 每往外一米最多掉 k 米（高处陡、山脚缓，随噪声时紧时松，长出山脊和冲沟），滑到比原地面低就停。
// 走法是快速行进（解 |∇S| = k）：等高线是圆的，不会像逐格扩散那样带出八角形和整齐梯田。
// 雪面以下全部填实，所以不会悬空；埋得深的血肉原样留着。没被雪盖到的列照长血肉以前的地形，一格不改。
import { internState, kindOf, pack, spread, surfaceTops, type Columns } from './瓦片.ts';

type Noise2 = (x: number, y: number) => number;
/** 被埋的头：y 是坐在哪一层，half 半宽；头高 tall，外圈 spikes 根獠牙再高出 spikeTall */
export type Crown = { x: number; z: number; y: number; half: number; tall: number; spikes: number; spikeTall: number };
export type BuryOptions = { crown: Crown; depth: number; seed: number; noise: (seed: number) => Noise2 };

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const floorState = 'minecraft:snow_block';

/** 头和獠牙冠的顶面高，罩不到的地方是 −Infinity */
export const crownTop = (c: Crown, x: number, z: number): number => {
  const dx = x - c.x, dz = z - c.z;
  const box = (Math.abs(dx / c.half) ** 5 + Math.abs(dz / c.half) ** 5) ** 0.2;
  let top = box <= 1 ? c.y + c.tall * (1 - 0.12 * box ** 4) : -Infinity;
  for (let i = 0; i < c.spikes; i++) {
    const a = ((i + 0.5) / c.spikes) * Math.PI * 2, r = c.half * 1.02;
    const d = Math.hypot(dx - Math.cos(a) * r, dz - Math.sin(a) * r);
    // 獠牙高低不齐：三根一轮
    if (d < 4.5) top = Math.max(top, c.y + c.tall + c.spikeTall * [1, 0.62, 0.82][i % 3]! - d * 4);
  }
  return top;
};

/** 从起点高度往外滑出雪面：start 给起点（−Infinity = 不是起点），ground 是原地面，steep(i, 高) 给这里每米最多掉多少 */
export const settleSnow = (width: number, depth: number, start: Float64Array, ground: ArrayLike<number>, steep: (i: number, height: number) => number): Float64Array => {
  const S = Float64Array.from(start), done = new Uint8Array(width * depth);
  // 最大堆，过期的项弹出时跳过
  const heap: number[] = [], key: number[] = [];
  const push = (i: number) => {
    let n = heap.length;
    const v = S[i]!;
    while (n > 0) {
      const up = (n - 1) >> 1;
      if (key[up]! >= v) break;
      heap[n] = heap[up]!;
      key[n] = key[up]!;
      n = up;
    }
    heap[n] = i;
    key[n] = v;
  };
  const pop = () => {
    const i = heap[0]!, v = key[0]!, last = heap.pop()!, lv = key.pop()!;
    if (heap.length) {
      let n = 0;
      for (;;) {
        let c = n * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && key[c + 1]! > key[c]!) c++;
        if (key[c]! <= lv) break;
        heap[n] = heap[c]!;
        key[n] = key[c]!;
        n = c;
      }
      heap[n] = last;
      key[n] = lv;
    }
    return [i, v] as const;
  };
  for (let i = 0; i < S.length; i++) if (S[i]! > ground[i]!) push(i);
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= width || z >= depth || !done[z * width + x] ? -Infinity : S[z * width + x]!);
  while (heap.length) {
    const [i, v] = pop();
    if (done[i] || v !== S[i]) continue;
    done[i] = 1;
    const x = i % width, z = (i - x) / width;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue;
      const j = nz * width + nx;
      if (done[j]) continue;
      const a = Math.max(at(nx - 1, nz), at(nx + 1, nz)), b = Math.max(at(nx, nz - 1), at(nx, nz + 1));
      const k = steep(j, Math.max(a, b)), gap = Math.abs(a - b);
      const s = gap < k ? (a + b - Math.sqrt(2 * k * k - gap * gap)) / 2 : Math.max(a, b) - k;
      if (s > S[j]! && s > ground[j]!) {
        S[j] = s;
        push(j);
      }
    }
  }
  return S;
};

export const buryColumns = (before: Columns, grown: Columns, o: BuryOptions): Columns => {
  const { width, depth, minY, maxY } = before, size = width * depth;
  const ground = surfaceTops(before), flesh = surfaceTops(grown, [2]);
  const thick = o.noise(o.seed), ridge = o.noise(o.seed + 1), gully = o.noise(o.seed + 2), rock = o.noise(o.seed + 3), ice = o.noise(o.seed + 4), powder = o.noise(o.seed + 5);
  const start = new Float64Array(size).fill(-Infinity);
  for (let i = 0; i < size; i++) {
    const x = before.x0 + (i % width), z = before.z0 + Math.floor(i / width);
    // 贴地的脉络、薄薄一层血肉不算山，靠山脚滑下来的雪盖住；离山远的由 grown 不再使用自然消失
    if (flesh[i]! - ground[i]! >= 3) start[i] = flesh[i]! + o.depth * (0.62 + 0.38 * thick(x / 21, z / 21));
    const top = crownTop(o.crown, x, z);
    if (top > start[i]!) start[i] = top;
  }
  const base = o.crown.y - 150;
  const S = settleSnow(width, depth, start, ground, (i, h) => {
    const x = before.x0 + (i % width), z = before.z0 + Math.floor(i / width), up = h - base;
    const k = 0.75 + 1.5 * smooth(6, 45, up) + 3.6 * smooth(40, 105, up);
    return k * Math.exp(0.5 * ridge(x / 26, z / 26) + 0.38 * gully(x / 9, z / 9));
  });

  const out: Columns = { ...before, states: [...grown.states], biomes: [...before.biomes], runs: new Array(size) };
  const id = internState(out);
  const air = id('minecraft:air'), snow = id(floorState), stone = id('minecraft:stone'), packed = id('minecraft:packed_ice'), soft = id('minecraft:powder_snow');
  const layers = Array.from({ length: 8 }, (_, n) => (n ? id(`minecraft:snow[layers=${n}]`) : air));
  const remap = before.states.map((s) => id(s));
  const kept = out.states.map((s) => kindOf(s));
  const height = maxY - minY;
  const state = new Uint16Array(height), biome = new Uint16Array(height), inner = new Uint16Array(height), ignore = new Uint16Array(height);
  const topOf = (x: number, z: number) => {
    const i = Math.min(depth - 1, Math.max(0, z)) * width + Math.min(width - 1, Math.max(0, x));
    return Math.max(Math.floor(S[i]!), ground[i]!);
  };
  for (let i = 0; i < size; i++) {
    const cx = i % width, cz = (i - cx) / width, x = before.x0 + cx, z = before.z0 + cz;
    spread(before, i, state, biome);
    for (let k = 0; k < height; k++) state[k] = remap[state[k]!]!;
    const full = Math.floor(S[i]!);
    if (full <= ground[i]!) {
      out.runs[i] = pack(out, state, biome);
      continue;
    }
    spread(grown, i, inner, ignore);
    const low = Math.min(topOf(cx - 1, cz), topOf(cx + 1, cz), topOf(cx, cz - 1), topOf(cx, cz + 1));
    let deep = full;
    for (let dx = -3; dx <= 3; dx += 3) for (let dz = -3; dz <= 3; dz += 3) deep = Math.min(deep, topOf(cx + dx, cz + dz));
    const drop = full - low;
    for (let y = ground[i]!; y < full; y++) {
      const k = y - minY, down = full - 1 - y;
      if (y < deep - 4 && kept[inner[k]!] === 2) state[k] = inner[k]!;
      else if (kept[state[k]!] === 1 && down < 5) continue; // 山脚雪浅，树干树叶还露着
      else {
        state[k] = snow;
        if (y >= low && drop >= 4 && down >= 1) {
          // 陡壁上露出来的那几格：成片的石头和冰，夹着雪
          const u = x / 13 + y / 19, v = z / 13 - y / 23;
          if (rock(u, v) > 0.28) state[k] = stone;
          else if (ice(u * 0.8, v * 0.8) > 0.42) state[k] = packed;
        }
      }
    }
    const top = full - minY;
    if (drop <= 1 && powder(x / 15, z / 15) > 0.5) state[top - 1] = soft;
    else if (state[top] === air || kept[state[top]!] === 0) state[top] = layers[Math.min(7, Math.max(1, Math.round((S[i]! - full) * 8)))]!;
    if (full - ground[i]! >= 5) for (let k = top + 1; k < height; k++) state[k] = air;
    out.runs[i] = pack(out, state, biome);
  }
  return out;
};
