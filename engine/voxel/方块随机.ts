// 方块按坐标挑随机模型：照原版 1.20.1（反编译核过）的 Mth.getSeed、LegacyRandomSource、WeightedBakedModel、MultiPartBakedModel。
// 游戏建区块网格时每块方块 种子 = Mth.getSeed(x, y, z)，随机源按种子重置后取模型（ModelBlockRenderer 每个朝向都重置，挑到的是同一个）：
//   变体写成列表的（模式 0）：下标 = |(int) 随机源(种子).nextLong()| % 总权重，再按权重落到哪一项（WeightedRandom.getWeightedItem）；
//   多部件（模式 1）：k = 随机源(种子).nextLong()，每个部件各用 随机源(k) 照上面挑，所以权重表一样的部件挑同一个下标。
// (int) nextLong() 就是第二次 next(32)；Math.abs(Integer.MIN_VALUE) 还是负的，取到它时 getWeightedItem 落在第一项。
// 64 位乘法拆成 16 位一段算、48 位的随机源状态拆成两个 24 位（JS 数在 2^53 以内是准的），比 BigInt 快得多；单测拿 BigInt 逐个对。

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

// 64 位整数按 16 位分四段（低位在前），乘法取模 2^64
const mul64 = (a: number[], b: number[]): number[] => {
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    let carry = 0;
    for (let j = 0; i + j < 4; j++) {
      const t = out[i + j]! + a[i]! * b[j]! + carry;
      out[i + j] = t % 65536;
      carry = Math.floor(t / 65536);
    }
  }
  return out;
};
const add64 = (a: number[], b: number[]): number[] => {
  const out = [0, 0, 0, 0];
  let carry = 0;
  for (let i = 0; i < 4; i++) {
    const t = a[i]! + b[i]! + carry;
    out[i] = t % 65536;
    carry = t >= 65536 ? 1 : 0;
  }
  return out;
};
// 有符号整数（|v| < 2^53）→ 四段补码
const limbs = (v: number): number[] => {
  let lo = v % 4294967296;
  if (lo < 0) lo += 4294967296;
  const hi = Math.floor(v / 4294967296) >>> 0;
  return [lo & 0xffff, lo >>> 16, hi & 0xffff, hi >>> 16];
};
const MUL_42317861 = limbs(42317861);
const MUL_11 = limbs(11);

/** Mth.getSeed(x, y, z) 的低 48 位，拆成 [高 24 位, 低 24 位]（随机源只用这么多） */
export const blockSeed48 = (x: number, y: number, z: number): [number, number] => {
  // (long)(x * 3129871) ^ (long)z * 116129781L ^ (long)y；x * 3129871 是 int 乘法（会溢出）
  const a = limbs(Math.imul(x, 3129871)), b = limbs(z * 116129781), c = limbs(y);
  const l = [a[0]! ^ b[0]! ^ c[0]!, a[1]! ^ b[1]! ^ c[1]!, a[2]! ^ b[2]! ^ c[2]!, a[3]! ^ b[3]! ^ c[3]!];
  // l = l * l * 42317861 + l * 11，再 >> 16：结果的低 48 位是 l 的第 16～63 位
  const r = add64(mul64(mul64(l, l), MUL_42317861), mul64(l, MUL_11));
  return [(r[2]! >>> 8) | (r[3]! << 8), r[1]! | ((r[2]! & 0xff) << 16)];
};

/** (int) nextLong()：模式 0 是 随机源(种子) 的，模式 1 是 随机源(随机源(种子).nextLong()) 的（见文件头） */
export const variantRoll = (x: number, y: number, z: number, mode: number): number => {
  const [hi, lo] = blockSeed48(x, y, z);
  setSeed(hi, lo);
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
