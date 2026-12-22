// 南瓜头照原版贴图一个像素一格堆出来，外面不贴任何东西（用户 12-07）。小雪傀儡和泰坦同一份：
//   小的一格是一个贴图像素，外皮是平的，刻孔挖浅一点；泰坦一格 1 米，棱线凹下去一格，刻孔挖四格深。
// 从正外面看，每一格的颜色就是贴图那个像素，所以远看还是原版那张脸。
// 刻孔像素 = carved_pumpkin 和 jack_o_lantern 不一样、且刻过的那张是黑的。光在洞底中间，洞口一圈和洞壁留黑，那张凶脸的黑眼眶才在（用户 12-22）。
// 裂法只有一份：从头顶斜穿它的左眼、嘴角到下巴，再从左眼往旁边岔一道。小雪傀儡受伤只裂这条线，泰坦照它碎成三瓣，前后看得出是同一道伤。
import * as THREE from 'three';
import { srgbToLinear } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { openOutward, type BlockPile, type FaceDir, type FaceLook, type Rgb } from './方块堆.ts';
import { glowSlots, tileIndex } from './方块材质.ts';

import carvedPumpkin from 'asset:贴图/雪原方块/carved_pumpkin';
import jackOLantern from 'asset:贴图/雪原方块/jack_o_lantern';
import pumpkinSide from 'asset:贴图/雪原方块/pumpkin_side';
import pumpkinTop from 'asset:贴图/雪原方块/pumpkin_top';

export const pumpkinCells = 16;
const n = pumpkinCells;

export const linearHex = (hex: string): Rgb => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
export const shadeRgb = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

const byte = (image: Png, x: number, y: number, c: number) => image.px[(y * image.w + x) * 4 + c]!;
const pixel = (image: Png, x: number, y: number): Rgb => [0, 1, 2].map((c) => srgbToLinear(byte(image, x, y, c) / 255)) as unknown as Rgb;
const luma = (image: Png, x: number, y: number) => 0.299 * byte(image, x, y, 0) + 0.587 * byte(image, x, y, 1) + 0.114 * byte(image, x, y, 2);

type Carving = { slot: number; /** 洞底多亮：靠边一圈是 0，留着黑眼眶 */ power: number };
let carvings: (Carving | null)[] | null = null;
/** 正面第 (x, row) 个像素是不是刻孔（row 从上往下数）：哪一处、多亮。画面左边那只是它的右眼 */
export const carvingAt = (x: number, row: number): Carving | null => {
  if (!carvings) {
    const carved = png(carvedPumpkin), lit = png(jackOLantern);
    const isHole = (px: number, y: number) => px >= 0 && y >= 0 && px < n && y < n && luma(carved, px, y) < 40 && [0, 1, 2].some((c) => byte(carved, px, y, c) !== byte(lit, px, y, c));
    carvings = [];
    for (let y = 0; y < n; y++)
      for (let px = 0; px < n; px++) {
        const bright = luma(lit, px, y);
        const step = bright > 235 ? 1 : bright > 212 ? 0.62 : 0.2;
        const shut = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([i, j]) => !isHole(px + i!, y + j!)).length;
        // 眼睛：贴着边的洞底是黑的，光缩在中间；嘴只有两行高，中间那行亮，牙缝是黑的
        const power = y > 8 ? (y === 11 ? step : y === 10 ? 0.25 * step : 0) : shut === 0 ? step : shut === 1 ? 0.22 * step : 0;
        carvings.push(isHole(px, y) ? { slot: y > 8 ? glowSlots.mouth : px < 8 ? glowSlots.right : glowSlots.left, power } : null);
      }
  }
  return x < 0 || row < 0 || x >= n || row >= n ? null : carvings[row * n + x]!;
};

/** 朝 dir 的外皮上，格 (x, y, z) 对着哪个像素：贴图列、行 */
const skinPixel = (x: number, y: number, z: number, dir: FaceDir): [number, number] =>
  dir === 0 ? [n - 1 - y, n - 1 - z] : dir === 1 ? [y, n - 1 - z] : dir === 2 ? [x, n - 1 - z] : dir === 3 ? [n - 1 - x, n - 1 - z] : dir === 4 ? [x, y] : [x, n - 1 - y];
const skinImage = (dir: FaceDir) => png(dir === 2 ? carvedPumpkin : dir >= 4 ? pumpkinTop : pumpkinSide);

// 裂缝：主缝在每一行走到哪一列（它左边是第一瓣），岔缝在每一列走到哪一行（上面是第二瓣）；往里深走时左右错一格
const mainCrack = [12, 12, 11, 11, 11, 10, 10, 9, 9, 8, 7, 7, 6, 5, 5, 4];
const sideCrack = [8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 7, 8, 8, 9, 8, 8];
const crackDrift = [0, 0, -1, -1, 0, 1, 1, 0, 0, -1, -1, -2, -2, -1, -1, 0];
export const shardOf = (x: number, y: number, z: number): 0 | 1 | 2 => {
  const row = n - 1 - z;
  if (x < mainCrack[row]! + crackDrift[y]!) return 0;
  return row < sideCrack[x]! + (y > 9 ? 1 : 0) - (y % 5 === 3 ? 1 : 0) ? 1 : 2;
};
/** 受伤那条线在外皮上经过的像素：正面、它左手边那面、顶面 */
const woundPixels = new Set([
  ...mainCrack.map((x, row) => `2,${x},${row}`),
  '2,12,8', '2,13,8', '2,14,9', '2,15,9', '2,13,1', '2,14,2',
  '1,0,9', '1,1,9', '1,2,8', '1,3,8', '1,4,9', '1,5,9', '1,2,10',
  '5,12,15', '5,11,14', '5,11,13', '5,10,12', '5,10,11', '5,11,10', '5,10,9', '5,10,8', '5,9,7', '5,12,12', '5,13,11',
]);

export type PumpkinOptions = {
  /** 棱线凹下去一格（泰坦） */
  ridges: boolean;
  /** 刻孔挖几格深 */
  depth: number;
  /** 外皮上那道裂纹 */
  wound?: boolean;
  /** 里面掏空、只要裂开的第几瓣 */
  shard?: 0 | 1 | 2;
};

const pulp = '#f0a63c', char = '#2d0003', soot = '#441300';

export const pumpkinPile = ({ ridges, depth, wound = false, shard }: PumpkinOptions): BlockPile => {
  const side = png(pumpkinSide), front = png(carvedPumpkin), top = png(pumpkinTop);
  // 棱线：贴图上的深色竖纹。挨着刻孔的不凹，免得和眼睛、嘴连成一片认不出脸；最底下两行整行都深，只凹最黑的几格
  const nearCarving = (px: number, row: number) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => carvingAt(px + i, row + j)));
  const isRidge = (dir: FaceDir, px: number, row: number) => !(dir === 2 && nearCarving(px, row)) && luma(dir === 2 ? front : dir >= 4 ? top : side, px, row) < (dir >= 4 ? 104 : row >= 14 ? 90 : 112);
  const outer = (x: number, y: number, z: number): FaceDir[] => {
    const dirs: FaceDir[] = [];
    if (x === 0) dirs.push(0);
    if (x === n - 1) dirs.push(1);
    if (y === 0) dirs.push(2);
    if (y === n - 1) dirs.push(3);
    if (z === n - 1) dirs.push(5);
    return dirs;
  };
  const isWound = (x: number, y: number, z: number) => outer(x, y, z).some((dir) => woundPixels.has(`${dir},${skinPixel(x, y, z, dir).join(',')}`));
  const isCarved = (x: number, y: number, z: number) => y < depth && carvingAt(x, n - 1 - z) !== null;
  const hollow = (x: number, y: number, z: number) => shard !== undefined && x > 2 && x < n - 3 && y > depth && y < n - 3 && z > 2 && z < n - 3;
  const solid = (x: number, y: number, z: number) => {
    if (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n) return false;
    if (isCarved(x, y, z) || hollow(x, y, z)) return false;
    if (wound && isWound(x, y, z)) return false;
    if (ridges && outer(x, y, z).some((dir) => isRidge(dir, ...skinPixel(x, y, z, dir)))) return false;
    return shard === undefined || shardOf(x, y, z) === shard;
  };
  const steps: readonly (readonly [number, number, number])[] = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
  const look = (x: number, y: number, z: number, dir: FaceDir): FaceLook => {
    const row = n - 1 - z;
    const [dx, dy, dz] = steps[dir]!;
    const [ax, ay, az] = [x + dx, y + dy, z + dz];
    // 刻孔的底和四壁：贴图上的黑，只有最里头一格壁沾一点光
    const own = carvingAt(x, row), next = carvingAt(ax, n - 1 - az);
    if (dir === 2 && y === depth && own) return { tile: tileIndex.rind, color: linearHex(own.power < 0.3 ? char : soot), glow: [own.slot, own.power] };
    if (dir !== 2 && dir !== 3 && ay < depth && next && !own) {
      return { tile: tileIndex.rind, color: linearHex(y === 0 ? '#5a2404' : y === 1 ? soot : char), glow: [next.slot, y === depth - 1 ? 0.1 * Math.min(1, next.power * 2) + 0.03 : 0.012] };
    }
    // 裂开的断面、空壳里面：外皮一格是焦的，往里是果肉，照里面的光
    if (shard !== undefined) {
      const inBox = ax >= 0 && ay >= 0 && az >= 0 && ax < n && ay < n && az < n;
      const deep = Math.min(x, n - 1 - x, y, n - 1 - y, z, n - 1 - z);
      if (inBox && (hollow(ax, ay, az) || shardOf(ax, ay, az) !== shard) && !(deep === 0 && openOutward(solid, [n, n, n], x, y, z, dir))) {
        return { tile: tileIndex.rind, color: deep === 0 ? linearHex(soot) : shadeRgb(linearHex(pulp), 0.8 + 0.3 * hash2(x + y * 16, z, 5)), glow: [glowSlots.crack, hollow(ax, ay, az) ? 0.8 : [0.03, 0.16, 0.34, 0.5][Math.min(deep, 3)]!] };
      }
    }
    if (wound && ax >= 0 && ay >= 0 && az >= 0 && ax < n && ay < n && az < n && isWound(ax, ay, az)) {
      const inner = hash2(ax * 5 + ay, az * 3 + ay, 9);
      // 缝底多数是焦黑的，隔几格露一点果肉；缝壁一侧亮一侧暗，看得出厚度
      if (outer(ax, ay, az).some((d) => d === (dir as number))) return { tile: tileIndex.rind, color: inner < 0.34 ? linearHex(pulp) : linearHex(inner < 0.7 ? char : soot), glow: [glowSlots.crack, inner < 0.34 ? 1 : 0.45] };
      return { tile: tileIndex.rind, color: linearHex(dir === 5 || dir === 0 ? '#ffc264' : '#6b2c04'), glow: [glowSlots.crack, 0.12] };
    }
    if (openOutward(solid, [n, n, n], x, y, z, dir)) {
      const [px, py] = skinPixel(x, y, z, dir);
      const c = pixel(skinImage(dir), px, py);
      // 泰坦的瓜棱已经凹下去有影子，贴图上的褐色往深橙提，不然整张脸发脏
      return { tile: tileIndex.rind, color: ridges && c[0] < 0.42 ? (linearHex('#b85c0a').map((v, i) => v * 0.7 + c[i]! * 0.3) as unknown as Rgb) : c };
    }
    // 棱线沟的两壁：用这一格自己外皮的颜色压暗
    const own2 = outer(x, y, z)[0] ?? dir;
    const [px, py] = skinPixel(x, y, z, own2);
    return { tile: tileIndex.rind, color: shadeRgb(pixel(skinImage(own2), px, py), 0.66) };
  };
  return {
    size: [n, n, n],
    origin: [-n / 2, -n / 2, 0],
    solid,
    look,
    // 外框：十二条棱上的格子；泰坦的竖棱是凹的，往里再算一格
    rim: (x, y, z) => [x, y, z].filter((v) => Math.min(v, n - 1 - v) <= (ridges ? 1 : 0)).length >= 2,
    seed: 40 + (shard ?? 0),
  };
};
