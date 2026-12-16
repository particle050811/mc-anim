// 方块按坐标挑随机模型：照原版 1.20.1（反编译核过）的 Mth.getSeed、LegacyRandomSource、WeightedBakedModel、MultiPartBakedModel。
// 游戏建区块网格时每块方块 种子 = Mth.getSeed(x, y, z)，随机源按种子重置后取模型（ModelBlockRenderer 每个朝向都重置，挑到的是同一个）：
//   变体写成列表的（模式 0）：下标 = |(int) 随机源(种子).nextLong()| % 总权重，再按权重落到哪一项（WeightedRandom.getWeightedItem）；
//   多部件（模式 1）：k = 随机源(种子).nextLong()，每个部件各用 随机源(k) 照上面挑，所以权重表一样的部件挑同一个下标。
// (int) nextLong() 就是第二次 next(32)；Math.abs(Integer.MIN_VALUE) 还是负的，取到它时 getWeightedItem 落在第一项。
// 64 位乘法拆成 32 × 32 → 64（16 位一段）算、48 位的随机源状态拆成两个 24 位（JS 数在 2^53 以内是准的），都不分配，比 BigInt 快得多；单测拿 BigInt 逐个对。

const M_LO = 0xece66d; // 0x5DEECE66D 的低 24 位
const M_HI = 0x5de; // 高 11 位
const TWO24 = 0x1000000;

// 随机源状态（48 位，hi、lo 各 24 位），模块里复用，免得每块方块分配
let stateHi = 0;
let stateLo = 0;

// setSeed：(种子 ^ 0x5DEECE66D) & (2^48 − 1)，种子给低 48 位的两段
const setSeed = (hi24: number, lo24: number) => {
  stateHi = (hi24 ^ M_HI) & 0xffffff;
  stateLo = (lo24 ^ M_LO) & 0xffffff;
};
// next(32)：状态 = 状态 × 0x5DEECE66D + 0xB（模 2^48），返回 (int)(状态 >> 16)
const next32 = () => {
  const t = stateLo * M_LO + 0xb;
  const lo = t % TWO24;
  stateHi = (stateHi * M_LO + stateLo * M_HI + Math.floor(t / TWO24)) % TWO24;
  stateLo = lo;
  return (stateHi * 256 + Math.floor(stateLo / 65536)) | 0;
};

// 64 位整数存成 (高 32 位, 低 32 位) 两个无符号数，结果放模块变量里（不分配）；算法和着色器（材质.ts 的 exactVariantGlsl）一句对一句
let outHi = 0;
let outLo = 0;
// 32 × 32 → 64 位：拆成 16 位一段，每段乘积 < 2^32，double 算得准
const mulFull = (a: number, b: number) => {
  const a0 = a & 0xffff, a1 = a >>> 16, b0 = b & 0xffff, b1 = b >>> 16;
  const p00 = a0 * b0, p01 = a0 * b1, p10 = a1 * b0, p11 = a1 * b1;
  const mid = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
  outLo = (((mid & 0xffff) << 16) | (p00 & 0xffff)) >>> 0;
  outHi = (p11 + (p01 >>> 16) + (p10 >>> 16) + (mid >>> 16)) >>> 0;
};
// 乘法取模 2^64
const mul64 = (aHi: number, aLo: number, bHi: number, bLo: number) => {
  mulFull(aLo, bLo);
  outHi = (outHi + Math.imul(aHi, bLo) + Math.imul(aLo, bHi)) >>> 0;
};
// 有符号 32 位整数 → 64 位补码的高 32 位
const signHi = (v: number) => (v < 0 ? 0xffffffff : 0);

export type VariantLookup = { count: Uint8Array; from: Int32Array; mode: Uint8Array; weightEnd: Int32Array };

// 变体号跟在普通方块之后。模式 2 是暮色巨型方块，同一组 4×4×4 里按坐标余数挑模型。
export const variantPicker = (lookup: VariantLookup) => (voxel: number, x: number, y: number, z: number) => {
  const count = lookup.count[voxel];
  if (!count) return voxel;
  const from = lookup.from[voxel]!, mode = lookup.mode[voxel]!;
  const index = mode === 2 ? ((x & 3) * 4 + (y & 3)) * 4 + (z & 3) : pickWeighted(x, y, z, mode, lookup.weightEnd, from, count);
  return lookup.count.length + from + index;
};

/** Mth.getSeed(x, y, z) 的低 48 位，拆成 [高 24 位, 低 24 位]（随机源只用这么多） */
export const blockSeed48 = (x: number, y: number, z: number): [number, number] => {
  seedInto(x, y, z);
  return [seedHi, seedLo];
};
let seedHi = 0;
let seedLo = 0;
const seedInto = (x: number, y: number, z: number) => {
  // (long)(x * 3129871) ^ (long)z * 116129781L ^ (long)y；x * 3129871 是 int 乘法（会溢出）
  const xm = Math.imul(x, 3129871);
  mul64(signHi(z), z >>> 0, 0, 116129781);
  const lHi = (signHi(xm) ^ outHi ^ signHi(y)) >>> 0, lLo = ((xm >>> 0) ^ outLo ^ (y >>> 0)) >>> 0;
  // l = l * l * 42317861 + l * 11，再 >> 16：结果的低 48 位是 l 的第 16～63 位
  mul64(lHi, lLo, lHi, lLo);
  mul64(outHi, outLo, 0, 42317861);
  const sqHi = outHi, sqLo = outLo;
  mul64(lHi, lLo, 0, 11);
  const lo = (sqLo + outLo) >>> 0;
  const hi = (sqHi + outHi + (lo < sqLo ? 1 : 0)) >>> 0;
  // 第 16～63 位拆成 24 + 24：高 24 位是 hi 的第 8～31 位，低 24 位是 hi 的低 8 位接 lo 的高 16 位
  seedHi = hi >>> 8;
  seedLo = ((hi & 0xff) << 16) | (lo >>> 16);
};

/** (int) nextLong()：模式 0 是 随机源(种子) 的，模式 1 是 随机源(随机源(种子).nextLong()) 的（见文件头） */
export const variantRoll = (x: number, y: number, z: number, mode: number): number => {
  seedInto(x, y, z);
  setSeed(seedHi, seedLo);
  if (mode === 1) {
    // k = nextLong() = ((long) i << 32) + j（有符号）；新随机源只要 k 的低 48 位：低 32 位是 j，第 32～47 位是 i 加上 j 为负时借的 −1
    const i = next32(), j = next32();
    const lo32 = j >>> 0, mid16 = (i + (j < 0 ? -1 : 0)) & 0xffff;
    setSeed((lo32 >>> 24) | (mid16 << 8), lo32 & 0xffffff);
  }
  next32();
  return next32();
};

/** 挑第几项（WeightedRandom.getWeightedItem）：weightEnd[from + n] = 前 n + 1 项的权重和，总权重是最后一项 */
export const pickWeighted = (x: number, y: number, z: number, mode: number, weightEnd: ArrayLike<number>, from: number, count: number): number => {
  const roll = variantRoll(x, y, z, mode);
  if (roll === -2147483648) return 0;
  const index = Math.abs(roll) % weightEnd[from + count - 1]!;
  for (let n = 0; n < count; n++) if (index < weightEnd[from + n]!) return n;
  return 0;
};
