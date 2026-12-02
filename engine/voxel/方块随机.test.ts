// 方块随机.ts：种子、随机源、挑候选。固定的几组是拿 1.20.1 客户端 jar 里的 Mth.getSeed、LegacyRandomSource 直接跑出来的（12-01，反射调混淆名 apa.b、dhl），
// 其余随机坐标和 BigInt 照原版写的参考实现逐个比。
import { describe, expect, it } from 'vitest';
import { blockSeed48, pickWeighted, variantRoll } from './方块随机.ts';

// [x, y, z, Mth.getSeed, 模式 0 的 (int) nextLong, 模式 1 的]
const fromGame: [number, number, number, bigint, number, number][] = [
  [0, 0, 0, 0n, -723955400, 406937919],
  [1, 2, 3, -33674130277896n, -488468722, -1662720172],
  [-1, -1, -1, 60311958933234n, -1077455664, -993718539],
  [-87, 96, -482, 38977087171530n, -218484405, 1316615219],
  [-6144, 0, 2048, 129795799616797n, -119776657, -454750653],
  [2147, -64, -30000, -181632684326n, -635922508, -344756669],
  [123456, 250, -654321, -49746002041913n, -880726037, -1684180396],
];

const M = 0x5deece66dn, MASK = (1n << 48n) - 1n;
const refSeed = (x: number, y: number, z: number) => {
  let l = BigInt.asIntN(64, BigInt(Math.imul(x, 3129871)) ^ (BigInt(z) * 116129781n) ^ BigInt(y));
  l = BigInt.asIntN(64, l * l * 42317861n + l * 11n);
  return l >> 16n;
};
class RefRandom {
  s: bigint;
  constructor(seed: bigint) { this.s = (seed ^ M) & MASK; }
  next32() { this.s = (this.s * M + 0xbn) & MASK; return Number(BigInt.asIntN(32, this.s >> 16n)); }
  nextLong() { const i = BigInt(this.next32()), j = BigInt(this.next32()); return BigInt.asIntN(64, (i << 32n) + j); }
}
const refRoll = (x: number, y: number, z: number, mode: number) => {
  let r = new RefRandom(refSeed(x, y, z));
  if (mode === 1) r = new RefRandom(r.nextLong());
  return Number(BigInt.asIntN(32, r.nextLong()));
};

describe('方块随机', () => {
  it('和游戏跑出来的一样', () => {
    for (const [x, y, z, seed, roll0, roll1] of fromGame) {
      const [hi, lo] = blockSeed48(x, y, z);
      expect((BigInt(hi) << 24n) | BigInt(lo)).toBe(BigInt.asUintN(48, seed));
      expect(variantRoll(x, y, z, 0)).toBe(roll0);
      expect(variantRoll(x, y, z, 1)).toBe(roll1);
    }
  });
  it('随机坐标和 BigInt 参考实现一样', () => {
    let s = 1;
    const rnd = (n: number) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) % n);
    for (let n = 0; n < 2000; n++) {
      const x = rnd(4000000) - 2000000, y = rnd(448) - 64, z = rnd(4000000) - 2000000;
      expect(variantRoll(x, y, z, 0)).toBe(refRoll(x, y, z, 0));
      expect(variantRoll(x, y, z, 1)).toBe(refRoll(x, y, z, 1));
    }
  });
  it('按权重挑：|roll| % 总权重 落在哪一段', () => {
    const weightEnd = [10, 20, 21, 22]; // 暮色木板：10、10、1、1
    for (const [x, y, z] of fromGame) {
      const index = Math.abs(refRoll(x, y, z, 0)) % 22;
      expect(pickWeighted(x, y, z, 0, weightEnd, 0, 4)).toBe(index < 10 ? 0 : index < 20 ? 1 : index < 21 ? 2 : 3);
    }
  });
});
