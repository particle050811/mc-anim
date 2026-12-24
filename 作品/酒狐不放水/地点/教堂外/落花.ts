// 落花铺成什么样（纯函数，坐标照 战场.ts：x 东、z 南）：靠林子和院墙根厚，场中间稀，顺着风成条成堆。
// 特效/花瓣.tsx 照它撒地上的花瓣，战场材质.ts 照它给远处看不清一片片花瓣的地面染一点粉。
import { clamp01, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { fractal } from '../基地/搭建.ts';
import { arenaGap, inPlot } from './战场.ts';

/** 场上平常的风往西北吹（全场.ts 的 windAt）：顺风的单位向量（x、z） */
const [wx, wz] = [-0.85, -0.53];
/** 撒花瓣的范围（格）：打斗的场地连同四周一圈林子 */
export const petalArea = { x0: -62, x1: 158, z0: 84, z1: 208 } as const;

/** 这一格花瓣多密，0～1 */
export const petalDensity = (x: number, z: number): number => {
  const gap = arenaGap(x, z), rows = fractal((x * wx + z * wz) * 0.15, z * wx - x * wz, 4.4, 301), heap = fractal(x, z, 13, 317);
  const edge = smoothstep(-13, 5, gap + 6 * heap) * (0.42 + 0.7 * smoothstep(-0.35, 0.3, rows));
  // 院墙根：风刮不走，堆成一溜；宽窄跟着堆的起伏变，两头渐渐没有
  const wall = z >= 97 ? smoothstep(9 + 9 * heap, 0, z - 97) * smoothstep(-24, 4, x) * smoothstep(112, 86, x) * (0.5 + 0.5 * smoothstep(-0.4, 0.2, rows)) : 0;
  const open = 0.02 + 0.62 * smoothstep(0.1, 0.42, rows) * (0.45 + 0.55 * smoothstep(-45, -5, gap));
  return clamp01(Math.max(open, edge, wall));
};

/** 比平时多积了多厚（0～1），特效/花瓣.tsx 每一刻填，地面的着色器读它 */
export const petalPile = { value: 0 };

export type PetalBed = {
  /** 每片四个数：场景坐标 x、y，垫起来多高，朝向（弧度） */
  bed: Float32Array;
  /** 每片四个数：第几张贴图、多大、两个随机数 */
  trait: Float32Array;
  /** 平时就在的有几片；后面的留给「过了很久，越积越厚」 */
  usual: number;
  total: number;
};
/** 一格最密铺几片 */
const thick = 30;
export const scatterPetals = (): PetalBed => {
  const rand = mulberry32(941), usual: number[][] = [], later: number[][] = [], { x0, x1, z0, z1 } = petalArea;
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) {
      if (inPlot(x, z)) continue;
      const gap = arenaGap(x, z), d = petalDensity(x + 0.5, z + 0.5) * (gap > 12 ? 0.3 : 1), mound = 0.2 * smoothstep(0.5, 1, d);
      const put = (into: number[][], n: number, lift: number) => {
        for (let i = 0; i < n; i++) into.push([x + rand(), -(z + rand()), lift + mound * rand(), rand() * Math.PI * 2, Math.floor(rand() * 12), 0.08 + 0.05 * rand(), rand(), rand()]);
      };
      put(usual, Math.floor(d * thick + rand()), 0);
      put(later, gap > 12 ? 0 : Math.floor(5 + 9 * d + rand()), 0.03);
    }
  // 后来的打乱：越积越厚时满场一起添，不是一行一行地长
  for (let i = later.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [later[i], later[j]] = [later[j]!, later[i]!];
  }
  const all = [...usual, ...later], bed = new Float32Array(all.length * 4), trait = new Float32Array(all.length * 4);
  all.forEach((p, i) => {
    bed.set(p.slice(0, 4), i * 4);
    trait.set(p.slice(4), i * 4);
  });
  return { bed, trait, usual: usual.length, total: all.length };
};
