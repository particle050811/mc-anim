// 雪傀儡泰坦的雪身和木头胳膊怎么堆（一格 1 米）。比例就是原版放大 25.6 倍：下身 18 见方、高 18，上身 14 见方、高 15，南瓜 16 见方（南瓜.ts），合计 49 米。
// 要纯白、干净、大（用户 12-22）：四面都是平的，一个颜色，只有很浅的方块缝；缺口、凸块只在竖棱和底座，一条棱一两处。面上撒凸块会投下一道道斜影，看着像一堆烂方块。
// 身上只有雪、煤扣子和木头胳膊，不挂冰、不长角、不戴东西（用户 12-07）。扣子是原版贴图上就有的，平着嵌在雪里。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, randInt } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { buildPile, type BlockPile, type FaceDir, type FaceLook, type PileGeometry, type Rgb } from './方块堆.ts';
import { glowSlots, tileIndex } from './方块材质.ts';
import { linearHex, shadeRgb } from './南瓜.ts';

export const titanSize = { lower: 18, lowerTall: 18, upper: 14, upperTall: 15, head: 16 } as const;

/** 棱上的缺口、贴着棱的凸块：角（0/1 = 小头/大头）、从哪层起、几层高、沿哪面多宽 */
type Chip = { x: 0 | 1; y: 0 | 1; z: number; h: number; w: number; d: number };
type Trunk = { wide: number; tall: number; margin: number; chips: readonly Chip[]; lumps: readonly Chip[]; buttons: readonly number[] };
const trunks: Record<'lower' | 'upper', Trunk> = {
  lower: {
    wide: titanSize.lower,
    tall: titanSize.lowerTall,
    margin: 2,
    chips: [{ x: 0, y: 0, z: 17, h: 1, w: 2, d: 1 }, { x: 0, y: 0, z: 9, h: 2, w: 1, d: 1 }, { x: 1, y: 0, z: 16, h: 2, w: 1, d: 1 }, { x: 1, y: 0, z: 17, h: 1, w: 1, d: 3 }, { x: 0, y: 1, z: 16, h: 2, w: 1, d: 2 }, { x: 1, y: 1, z: 17, h: 1, w: 3, d: 1 }, { x: 1, y: 1, z: 7, h: 3, w: 1, d: 1 }],
    lumps: [{ x: 1, y: 0, z: 6, h: 2, w: 2, d: 1 }, { x: 0, y: 1, z: 5, h: 2, w: 1, d: 2 }],
    buttons: [14, 9, 4],
  },
  upper: {
    wide: titanSize.upper,
    tall: titanSize.upperTall,
    margin: 2,
    chips: [{ x: 1, y: 0, z: 4, h: 2, w: 1, d: 1 }, { x: 0, y: 0, z: 0, h: 1, w: 1, d: 2 }, { x: 0, y: 1, z: 6, h: 2, w: 1, d: 1 }, { x: 1, y: 1, z: 0, h: 1, w: 2, d: 1 }],
    lumps: [{ x: 0, y: 0, z: 9, h: 1, w: 2, d: 1 }],
    buttons: [11, 6, 1],
  },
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

const snowWhite = linearHex('#ffffff');
const packed = ['#cfdef5', '#b4cbee', '#9fbce8', '#e4edfb'].map(linearHex);
/** 扣子从左上到右下由灰到黑，照原版那四个像素 */
const buttonTone = (i: number, j: number) => linearHex(['#8c8c8c', '#666666', '#444444', '#333333', '#262626', '#141414', '#0a0a0a'][i + j]!);

const inChip = (c: Chip, wide: number, x: number, y: number, z: number, out = 0) => {
  const dx = c.x ? wide - 1 + out - x : x + out, dy = c.y ? wide - 1 + out - y : y + out;
  return z >= c.z && z < c.z + c.h && dx >= 0 && dy >= 0 && dx < c.w + out && dy < c.d + out;
};

const trunkPile = (name: 'lower' | 'upper', damage: TitanDamage): BlockPile => {
  const { wide, tall, margin: m, chips, lumps, buttons } = trunks[name];
  const lower = name === 'lower';
  // 扣子：四格见方去掉四角，是个圆的
  const mid = wide / 2 - 2;
  const buttonAt = (x: number, z: number): [number, number] | null => {
    const i = x - mid;
    for (const b of buttons) {
      const j = b + 3 - z;
      if (i >= 0 && i < 4 && j >= 0 && j < 4 && !((i === 0 || i === 3) && (j === 0 || j === 3))) return [i, j];
    }
    return null;
  };
  const lost = (x: number, y: number, z: number) => !lower && wound(x, y, z, damage) > 0;
  // 芯子坐标，可以出界到 margin 里
  const base = (x: number, y: number, z: number): boolean => {
    if (z < 0 || z >= tall) return false;
    if (x >= 0 && y >= 0 && x < wide && y < wide) return !chips.some((c) => inChip(c, wide, x, y, z));
    if (lumps.some((c) => inChip(c, wide, x, y, z, 1))) return true;
    if (!lower) return false;
    // 底座：最底下两层往外铺，像自己压出来的雪台
    const offX = x < 0 ? -x : x >= wide ? x - wide + 1 : 0, offY = y < 0 ? -y : y >= wide ? y - wide + 1 : 0;
    const far = Math.max(offX, offY), k = hash2(Math.floor((x + 40) / 3), Math.floor((y + 40) / 3), 71);
    return z === 0 ? far <= (k > 0.55 ? 2 : 1) && !(offX && offY && far > 1) : z === 1 && far === 1 && !(offX && offY) && k > 0.45;
  };
  // 底座顶上露出来的那圈积雪：外圈薄、里圈厚，三格一变
  const cap = (x: number, y: number, z: number): number => {
    if (!lower || z !== tall || !base(x, y, z - 1)) return 0;
    const ring = Math.min(x, wide - 1 - x, y, wide - 1 - y);
    const k = hash2(Math.floor(x / 3) * 13 + 5, Math.floor(y / 3) * 7, 61);
    return ring < 0 || ring > 3 ? 0 : ring === 0 ? (k > 0.6 ? 0.5 : 0.25) : ring === 1 ? (k > 0.4 ? 0.75 : 0.5) : 1;
  };
  const tallAt = (gx: number, gy: number, z: number): number => {
    const [x, y] = [gx - m, gy - m];
    if (lost(x, y, z)) return 0;
    return base(x, y, z) ? 1 : cap(x, y, z);
  };
  const look = (gx: number, gy: number, z: number, dir: FaceDir): FaceLook => {
    const [x, y] = [gx - m, gy - m];
    const n = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]][dir]!;
    if (!lower && wound(x + n[0]!, y + n[1]!, z + n[2]!, damage) > 0) {
      // 断面：压实的雪，发蓝、深浅不一，零星几格还烧着
      const k = hash2(x * 11 + z * 3 + 200, y * 5 + z * 29, 7), hot = hash2(x * 5 + 9, y * 13 + z * 7, 83);
      return { tile: tileIndex.packed, color: packed[Math.floor(k * packed.length)]!, glow: [glowSlots.ember, hot > 0.9 ? 1 : hot > 0.72 ? 0.22 : 0.05] };
    }
    const spot = dir === 2 && y === 0 && z < tall ? buttonAt(x, z) : null;
    return spot ? { tile: tileIndex.coal, color: buttonTone(...spot) } : { tile: tileIndex.snow, color: snowWhite };
  };
  return {
    size: [wide + m * 2, wide + m * 2, tall + 1],
    origin: [-wide / 2 - m, -wide / 2 - m, 0],
    solid: (gx, gy, z) => tallAt(gx, gy, z) > 0,
    height: tallAt,
    look,
    rim: (gx, gy, z) => {
      const edge = (v: number) => v <= 0 || v >= wide - 1;
      return [edge(gx - m), edge(gy - m), z >= tall - 1 || z === 0 || (lower && z <= 1)].filter(Boolean).length >= 2;
    },
    seed: lower ? 3 : 8,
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

// —— 胳膊：云杉原木拼的枝条，沿 +z 长，根在 z = 0。两格粗，往手腕变细，带疤和岔枝，指头一格粗
const bark = ['#a06a2c', '#8f5d28', '#7f5223', '#ad7734'].map(linearHex);
const ringWood = linearHex('#d9a55c');

type LimbShape = { length: number; reach: number; /** 芯子是两格粗的，往回挪半格才居中 */ even?: boolean; keep: (x: number, y: number, z: number) => boolean; seed: number };
const limbPile = ({ length, reach, even, keep, seed }: LimbShape): BlockPile => {
  const n = reach * 2 + 1;
  return {
    size: [n, n, length],
    origin: [-n / 2 - (even ? 0.5 : 0), -n / 2 - (even ? 0.5 : 0), 0],
    solid: (gx, gy, z) => keep(gx - reach, gy - reach, z),
    look: (gx, gy, z, dir) => {
      const k = hash2((gx - reach) * 9 + 50, (gy - reach) * 5 + Math.floor(z / 3) * 17, seed);
      return dir >= 4 ? { tile: tileIndex.ring, color: ringWood } : { tile: tileIndex.bark, color: shadeRgb(bark[Math.floor(k * bark.length)]!, 0.92 + 0.16 * hash2(gx * 3 + z, gy, seed + 2)) };
    },
    rim: () => true,
    seed,
  };
};
const square = (x: number, y: number) => (x === 0 || x === 1) && (y === 0 || y === 1);
const limbs = {
  /** 上臂 12 米：两格粗，隔一段鼓一个疤，近肘处一截断枝 */
  arm: { length: 12, reach: 3, even: true, seed: 101, keep: (x, y, z) => square(x, y) || (z < 2 && Math.max(Math.abs(x), Math.abs(y)) <= 1 && Math.abs(x) + Math.abs(y) < 2) || (z >= 5 && z < 7 && x === -1 && y === 0) || (y === 1 && ((x === 2 && z === 9) || (x === 3 && (z === 9 || z === 10)))) },
  /** 前臂 13 米：两格粗，后半截只剩一格半，半路岔出一根小枝 */
  forearm: {
    length: 13,
    reach: 4,
    even: true,
    seed: 111,
    keep: (x, y, z) => (z < 7 ? square(x, y) : square(x, y) && !(x === 1 && y === 1)) || (y === 0 && ((x === -1 && (z === 4 || z === 5)) || (x === -2 && (z === 5 || z === 6)) || (x === -3 && z >= 6 && z <= 8) || (x === -4 && (z === 8 || z === 9)))),
  },
  /** 肘、肩的树瘤 */
  knot: { length: 4, reach: 2, even: true, seed: 121, keep: (x, y, z) => x >= -1 && y >= -1 && (square(x, y) || ((z === 1 || z === 2) && (x === 0 || x === 1 || y === 0 || y === 1))) },
  /** 腕：手指从这里分叉 */
  palm: { length: 2, reach: 1, seed: 131, keep: (x, y, z) => y === 0 && (z === 1 || x === 0) },
  finger: { length: 6, reach: 0, seed: 141, keep: () => true },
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
    parts.push(one(r() < 0.5 ? snowWhite : packed[i % packed.length]!, r() < 0.2 ? 0.8 : 0.04).applyMatrix4(m));
    i++;
  }
  const inner = mergeGeometries(parts)!;
  return (rubble = { rim: new THREE.BufferGeometry(), inner, triangles: inner.index!.count / 3 });
};
