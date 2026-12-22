// 雪傀儡泰坦的雪身和木头胳膊怎么堆（一格 1 米）。比例照原版放大 25.6 倍：下身 17 见方、高 18，上身 15 见方、高 15，南瓜 16 见方（南瓜.ts），合计 49 米。
// 凹凸不撒噪点：每面随机摆几块两三格宽的「雪板」，凸出或凹进一格，棱上缺几口，看着是垒出来的，近看有东西，远看还是一个干净的方身子。
// 身上只有雪、煤扣子和木头胳膊，不挂冰、不长角、不戴东西（用户 12-07）。扣子是原版贴图上就有的，两像素见方，放大成三格。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, randInt, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { buildPile, type BlockPile, type FaceDir, type FaceLook, type PileGeometry, type Rgb } from './方块堆.ts';
import { glowSlots, tileIndex } from './方块材质.ts';
import { linearHex, shadeRgb } from './南瓜.ts';

export const titanSize = { lower: 17, lowerTall: 18, upper: 15, upperTall: 15, head: 16 } as const;

type Slab = { face: 0 | 1 | 2 | 3; u: number; v: number; w: number; h: number; out: 1 | -1 };
type Notch = { x: number; y: number; z: number; w: number; d: number; h: number };
type Trunk = { wide: number; tall: number; margin: V3; slabs: readonly Slab[]; notches: readonly Notch[]; buttons: readonly number[] };

/** 随机摆雪板：都挨着竖棱，面中间留白，只零星一两格凹凸；避开正面中间一列的扣子，互相不挨着 */
const scatterSlabs = (wide: number, tall: number, seed: number, each: number, low: number): Slab[] => {
  const r = mulberry32(seed);
  const slabs: Slab[] = [];
  for (const face of [0, 1, 2, 3] as const) {
    const placed: Slab[] = [];
    for (let tries = 0; tries < 300 && placed.length < each; tries++) {
      const small = placed.length >= each - 2;
      const w = small ? 1 : randInt(r, 2, 4), h = small ? 1 : randInt(r, 1, 2);
      const u = small ? randInt(r, 2, wide - 3) : r() < 0.5 ? randInt(r, 0, 1) : wide - w - randInt(r, 0, 1);
      const s: Slab = { face, u, v: randInt(r, low, tall - h - 2), w, h, out: r() < (small ? 0.4 : 0.62) ? 1 : -1 };
      const mid = (wide - 1) / 2;
      if (face === 2 && s.u - 1 <= mid + 2 && s.u + s.w >= mid - 2) continue;
      if (placed.some((q) => s.u <= q.u + q.w && q.u <= s.u + s.w && s.v <= q.v + q.h + 1 && q.v <= s.v + s.h + 1)) continue;
      placed.push(s);
    }
    slabs.push(...placed);
  }
  return slabs;
};

/** 棱上的缺口：竖棱各两处，上角掉一块，上棱偶尔一小截。多了像城垛 */
const scatterNotches = (wide: number, tall: number, seed: number): Notch[] => {
  const r = mulberry32(seed);
  const notches: Notch[] = [];
  const far = wide - 1;
  for (const [x, y] of [[0, 0], [far, 0], [0, far], [far, far]] as const) {
    for (let i = 0; i < 2; i++) {
      const h = randInt(r, 1, 3);
      notches.push({ x, y, z: randInt(r, 1 + i * Math.floor(tall / 2), Math.floor(tall / 2) * (i + 1) - h), w: 1, d: 1, h });
    }
    const wide2 = randInt(r, 1, 3), deep2 = randInt(r, 1, 2);
    if (r() < 0.8) notches.push({ x: x ? far - wide2 + 1 : 0, y, z: tall - 1, w: wide2, d: 1, h: 1 }, { x, y: y ? far - deep2 + 1 : 0, z: tall - 1, w: 1, d: deep2, h: 1 });
  }
  return notches;
};

const trunks: Record<'lower' | 'upper', Trunk> = {
  lower: { wide: titanSize.lower, tall: titanSize.lowerTall, margin: [2, 2, 2], slabs: scatterSlabs(titanSize.lower, titanSize.lowerTall, 77, 6, 4), notches: scatterNotches(titanSize.lower, titanSize.lowerTall, 5), buttons: [15, 10, 5] },
  upper: { wide: titanSize.upper, tall: titanSize.upperTall, margin: [3, 2, 2], slabs: scatterSlabs(titanSize.upper, titanSize.upperTall, 31, 5, 1), notches: scatterNotches(titanSize.upper, titanSize.upperTall, 12), buttons: [12, 7, 2] },
};

/** 哪些地方没了：胸口被光束削（0～1），右臂连肩炸断（0/1） */
export type TitanDamage = { chest?: number; broken?: boolean };

const lumpy = (x: number, y: number, z: number, seed: number) => hash2(Math.floor(x / 2) * 7 + Math.floor(z / 2) * 131, Math.floor(y / 2), seed) * 0.65 + hash2(x * 3 + z * 57, y, seed + 1) * 0.35;

/** 上身的格 (x, y, z)（0 起，芯子坐标）在伤里的深度：> 0 是没了，越大越深 */
const wound = (x: number, y: number, z: number, damage: TitanDamage) => {
  const w = titanSize.upper;
  const [cx, cy, cz] = [x + 0.5 - w / 2, y + 0.5 - w / 2, z + 0.5];
  let deep = -9;
  const chest = damage.chest ?? 0;
  if (chest > 0) {
    // 光束从正面打在两颗扣子之间：一个豁口，越削越深越宽，边上是乱的
    const reach = 1.5 + 6.2 * chest, r = Math.hypot(cx * 0.92, (cz - 8) * 1.05);
    const bowl = reach * (1 - (r / (2.2 + 5.6 * chest)) ** 2);
    deep = Math.max(deep, bowl + (lumpy(x, y, z, 91) - 0.5) * 2.4 - (cy + w / 2));
  }
  if (damage.broken) {
    const d = Math.hypot((cx + 9.2) / 9.6, (cy - 0.5) / 12.5, (cz - 13.6) / 9.4);
    deep = Math.max(deep, (1 - d) * 9 + (lumpy(x, y, z, 17) - 0.5) * 3.4);
  }
  return deep;
};

const whites = ['#ffffff', '#ffffff', '#f6faff', '#edf5ff', '#e2eefc'].map(linearHex);
const packed = ['#c3d6f2', '#aac4ea', '#96b4e2', '#dbe7fa'].map(linearHex);
const button = ['#919191', '#6a6a6a', '#444444', '#6a6a6a', '#3c3c3c', '#1c1c1c', '#444444', '#1c1c1c', '#090909'].map(linearHex);

const trunkPile = (name: 'lower' | 'upper', damage: TitanDamage): BlockPile => {
  const { wide, tall, margin, slabs, notches, buttons } = trunks[name];
  const [mx, my, mz] = margin;
  const size: V3 = [wide + mx * 2, wide + my * 2, tall + mz];
  const inCore = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < wide && y < wide && z < tall;
  const slabAt = (face: number, u: number, v: number) => slabs.find((s) => s.face === face && u >= s.u && u < s.u + s.w && v >= s.v && v < s.v + s.h)?.out ?? 0;
  const mid = (wide - 1) / 2;
  const buttonAt = (x: number, z: number) => Math.abs(x - mid) <= 1 && buttons.some((b) => Math.abs(z - b) <= 1);
  const lost = (x: number, y: number, z: number) => name === 'upper' && wound(x, y, z, damage) > 0;
  // 芯子坐标（可以出界到 margin 里）
  const base = (x: number, y: number, z: number): boolean => {
    if (z < 0) return false;
    if (inCore(x, y, z)) {
      if (notches.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.d && z >= q.z && z < q.z + q.h)) return false;
      if (x === 0 && slabAt(0, y, z) < 0) return false;
      if (x === wide - 1 && slabAt(1, y, z) < 0) return false;
      if (y === 0 && slabAt(2, x, z) < 0) return false;
      if (y === wide - 1 && slabAt(3, x, z) < 0) return false;
      return true;
    }
    const offX = x < 0 ? -x : x >= wide ? x - wide + 1 : 0, offY = y < 0 ? -y : y >= wide ? y - wide + 1 : 0;
    if (z < tall) {
      if (offX === 1 && offY === 0 && slabAt(x < 0 ? 0 : 1, y, z) > 0) return true;
      if (offY === 1 && offX === 0 && (slabAt(y < 0 ? 2 : 3, x, z) > 0 || (y < 0 && buttonAt(x, z)))) return true;
      if (name === 'lower') {
        // 底座埋在自己压出来的雪里：最底下几层往外铺
        const spread = z === 0 ? 1.75 : z === 1 ? 1.2 : z === 2 ? 0.55 : 0;
        const far = Math.max(offX, offY) + (offX && offY ? 0.7 : 0);
        return far <= spread + (hash2(x >> 1, (y >> 1) * 9 + 3, 71) - 0.4) * 1.3 && z < 3;
      }
      // 肩：胳膊根外面鼓出来的雪，托着头两边
      const up = z - 8;
      if (offY === 0 && offX >= 1 && y >= 2 && y <= wide - 3 && up >= 0) {
        const span = Math.abs(y - mid);
        const limit = up >= 5 ? 2.2 : up >= 2 ? 2.6 : 1.4;
        return offX <= limit - (span > 3 ? 1 : 0) - (hash2(x + 40, y * 3 + z, 23) < 0.18 ? 1 : 0);
      }
      return false;
    }
    return false;
  };
  // 顶上的雪层：底座四周一圈，越靠上身越厚，肩头几片。高度是原版雪层的八分之几，两三格一变，免得参差像城垛
  const cap = (x: number, y: number, z: number): number => {
    if (z < 1 || base(x, y, z) || !base(x, y, z - 1)) return 0;
    const k = hash2(((x + 40) >> 1) * 13 + 5, ((y + 40) >> 1) * 7 + z, 61);
    if (name === 'lower') {
      if (z < tall) return z < 4 && k > 0.4 ? (1 + Math.floor(k * 4)) / 8 : 0;
      const ring = Math.min(x, wide - 1 - x, y, wide - 1 - y);
      return ring > 2 ? 0 : ring >= 1 ? 1 : (2 + 2 * Math.floor(k * 3)) / 8;
    }
    return x < 0 || x >= wide ? (2 + 2 * Math.floor(k * 3)) / 8 : 0;
  };
  // 底座顶上贴着上身的那圈再垒一层
  const pileOn = (x: number, y: number, z: number): number => {
    if (name !== 'lower' || z !== tall + 1) return 0;
    const ring = Math.min(x, wide - 1 - x, y, wide - 1 - y);
    const k = hash2((x >> 1) * 5 + 2, (y >> 1) * 11, 67);
    return ring === 1 && k > 0.5 ? (2 + 2 * Math.floor((k - 0.5) * 6)) / 8 : 0;
  };
  const tallAt = (gx: number, gy: number, gz: number): number => {
    const [x, y, z] = [gx - mx, gy - my, gz];
    if (lost(x, y, z)) return 0;
    if (base(x, y, z)) return 1;
    const layer = cap(x, y, z) || pileOn(x, y, z);
    return layer && !lost(x, y, z - 1) ? layer : 0;
  };
  const solid = (gx: number, gy: number, gz: number) => tallAt(gx, gy, gz) > 0;
  const look = (gx: number, gy: number, gz: number, dir: FaceDir): FaceLook => {
    const [x, y, z] = [gx - mx, gy - my, gz];
    if (y === -1 && name && x >= 0 && x < wide && z < tall && buttonAt(x, z)) {
      const b = buttons.find((v) => Math.abs(z - v) <= 1)!;
      return { tile: tileIndex.coal, color: button[(b + 1 - z) * 3 + (x - mid + 1)]! };
    }
    const n = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]][dir]!;
    const torn = name === 'upper' && (wound(x, y, z, damage) > -2.2 || wound(x + n[0]!, y + n[1]!, z + n[2]!, damage) > 0);
    const k = hash2(x * 11 + z * 3 + 200, y * 5 + z * 29, 7);
    if (torn && wound(x + n[0]!, y + n[1]!, z + n[2]!, damage) > 0) {
      // 断面：压实的雪，发蓝、一格深一格浅，零星几格还烧着
      const skin = x === 0 || y === 0 || x === wide - 1 || y === wide - 1;
      const hot = hash2(x * 5 + 9, y * 13 + z * 7, 83);
      return { tile: tileIndex.packed, color: skin ? whites[2]! : packed[Math.floor(k * packed.length)]!, glow: [glowSlots.ember, hot > 0.9 ? 1 : hot > 0.72 ? 0.22 : 0.05] };
    }
    // 整堆往下略发青，同原版贴图底下那几行
    const low = 1 - 0.12 * (1 - smoothstep(0, 5, z));
    const tone = whites[Math.floor(k * whites.length)]!;
    const outward = x < 0 || y < 0 || x >= wide || y >= wide;
    const color: Rgb = [tone[0] * low * (outward ? 1 : 0.985), tone[1] * (low + 0.03 * (1 - low)), tone[2]];
    return { tile: tileIndex.snow, color };
  };
  return {
    size,
    origin: [-wide / 2 - mx, -wide / 2 - my, 0],
    solid,
    height: tallAt,
    look,
    rim: (gx, gy, gz) => {
      const [x, y, z] = [gx - mx, gy - my, gz];
      const near = (v: number, end: number) => v <= 0 || v >= end - 1;
      return [near(x, wide), near(y, wide), z >= tall - 1 || (name === 'lower' && z <= 2)].filter(Boolean).length >= 2 || x < -1 || x > wide || (name === 'lower' && (x < -1 || y < -1 || y > wide));
    },
    seed: name === 'lower' ? 3 : 8,
  };
};

const cache = new Map<string, PileGeometry>();
/** 只建一次，按键取 */
export const cachedPile = (key: string, make: () => BlockPile): PileGeometry => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = buildPile(make())));
  return g;
};

/** 胸口的伤分成几档，档之间换几何 */
const chestSteps = 12;
export const trunkGeometry = (name: 'lower' | 'upper', damage: TitanDamage = {}): PileGeometry => {
  const chest = name === 'upper' ? Math.round((damage.chest ?? 0) * chestSteps) / chestSteps : 0;
  const broken = name === 'upper' && !!damage.broken;
  return cachedPile(`${name}|${chest}|${broken}`, () => trunkPile(name, { chest, broken }));
};

// —— 胳膊：云杉原木拼的枝条，沿 +z 长，根在 z = 0。三格粗，去掉一部分棱角，往手腕方向变细
const bark = ['#a06a2c', '#8f5d28', '#7f5223', '#ad7734'].map(linearHex);
const ringWood = linearHex('#d9a55c');

type LimbShape = { length: number; reach: number; keep: (x: number, y: number, z: number) => boolean; seed: number };
const limbPile = ({ length, reach, keep, seed }: LimbShape): BlockPile => {
  const n = reach * 2 + 1;
  return {
    size: [n, n, length],
    origin: [-n / 2, -n / 2, 0],
    solid: (gx, gy, z) => keep(gx - reach, gy - reach, z),
    look: (gx, gy, z, dir) => {
      const k = hash2((gx - reach) * 9 + 50, (gy - reach) * 5 + Math.floor(z / 3) * 17, seed);
      return dir >= 4 ? { tile: tileIndex.ring, color: ringWood } : { tile: tileIndex.bark, color: shadeRgb(bark[Math.floor(k * bark.length)]!, 0.92 + 0.16 * hash2(gx * 3 + z, gy, seed + 2)) };
    },
    rim: () => true,
    seed,
  };
};
const corner = (x: number, y: number) => Math.abs(x) === 1 && Math.abs(y) === 1;
const limbs = {
  /** 上臂 12 米：三格粗，棱角一段有一段没有 */
  arm: { length: 12, reach: 1, seed: 101, keep: (x, y, z) => !corner(x, y) || hash2(x * 3 + 7, y * 5 + Math.floor(z / 4) * 11, 103) > 0.5 },
  /** 前臂 12 米：根上三格，往手腕收成两格；半路岔出一截小枝 */
  forearm: {
    length: 12,
    reach: 4,
    seed: 111,
    keep: (x, y, z) =>
      z < 5
        ? Math.max(Math.abs(x), Math.abs(y)) <= 1 && (!corner(x, y) || hash2(x * 3 + 7, y * 5 + Math.floor(z / 3) * 11, 113) > 0.6)
        : (x === 0 || x === 1) && (y === 0 || y === 1) ? true : z < 8 && Math.abs(x) + Math.abs(y) <= 1 ? true : y === 0 && ((x === -2 && (z === 6 || z === 7)) || (x === -3 && (z === 7 || z === 8 || z === 9)) || (x === -1 && z === 6)),
  },
  /** 肘、肩的树瘤 */
  knot: { length: 5, reach: 2, seed: 121, keep: (x, y, z) => Math.abs(x) + Math.abs(y) + Math.abs(z - 2) <= 3 && Math.max(Math.abs(x), Math.abs(y), Math.abs(z - 2)) <= (hash2(x * 5 + z, y * 3, 127) > 0.7 ? 2 : 1) },
  palm: { length: 3, reach: 2, seed: 131, keep: (x, y, z) => Math.abs(y) <= (z === 0 ? 0 : 1) && Math.abs(x) <= (z === 2 ? 2 : 1) && !(Math.abs(y) === 1 && Math.abs(x) >= 1) },
  /** 手指两节：第一节根上两格粗 */
  finger: { length: 5, reach: 1, seed: 141, keep: (x, y, z) => (x === 0 && y === 0) || (z < 2 && (x === 1 || x === 0) && (y === 1 || y === 0)) },
  tip: { length: 5, reach: 0, seed: 151, keep: () => true },
} satisfies Record<string, LimbShape>;
export type LimbName = keyof typeof limbs;
export const limbLength = { arm: limbs.arm.length, forearm: limbs.forearm.length, palm: limbs.palm.length, finger: limbs.finger.length, tip: limbs.tip.length } as const;
export const limbGeometry = (name: LimbName) => cachedPile(`木${name}`, () => limbPile(limbs[name]));

/** 断面上歪七扭八卡着的散雪块：合成一个几何，挂在上身里 */
let rubble: PileGeometry | null = null;
export const rubbleGeometry = (): PileGeometry => {
  if (rubble) return rubble;
  const one = (color: Rgb, hot: number) =>
    buildPile({ size: [1, 1, 1], origin: [-0.5, -0.5, -0.5], solid: (x, y, z) => x === 0 && y === 0 && z === 0, look: () => ({ tile: tileIndex.packed, color, glow: [glowSlots.ember, hot] }) }).rim;
  const r = mulberry32(2024);
  const parts: THREE.BufferGeometry[] = [];
  const w = titanSize.upper;
  for (let i = 0, tries = 0; i < 26 && tries < 4000; tries++) {
    const [x, y, z] = [randInt(r, 0, w - 1), randInt(r, 0, w - 1), randInt(r, 3, titanSize.upperTall - 1)];
    const deep = wound(x, y, z, { broken: true });
    if (deep <= 0 || deep > 1.5) continue;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x + 0.5 - w / 2, y + 0.5 - w / 2, z + 0.3),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 1.4 - 0.7, r() * 1.4 - 0.7, r() * Math.PI)),
      new THREE.Vector3().setScalar(0.75 + r() * 0.7),
    );
    parts.push(one(r() < 0.5 ? whites[1]! : packed[i % packed.length]!, r() < 0.2 ? 0.8 : 0.04).applyMatrix4(m));
    i++;
  }
  const inner = mergeGeometries(parts)!;
  return (rubble = { rim: new THREE.BufferGeometry(), inner, triangles: inner.index!.count / 3 });
};
