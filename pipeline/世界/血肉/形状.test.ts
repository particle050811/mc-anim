import { describe, expect, it } from 'vitest';
import { moundNumbers, moundSpheres, type Cradle } from './形状.ts';

const cradle: Cradle = { x: -2784, z: -2272, lift: 0, seed: 1, radius: 127, height: 60, subSpires: 3, maxBuildHeight: 320, seaLevel: 63, temperature: 0.5, humidity: 0.4, startRound: 0 };
// 真服里模组自己算出来的（sourcing/flesh 写的 spheres.tsv），主峰底、中、顶和三座副峰各取几个：[x, y, z, 半径]
const real = [
  [-2783.5, 27.5, -2271.5, 27.922], [-2782.221, 68.33, -2272.09, 24.41], [-2777.875, 150.881, -2271.724, 15.939], [-2774.653, 254.444, -2272.364, 10.383],
  [-2782.062, 27.5, -2244.096, 29.403], [-2778.703, 125.657, -2244.735, 13.857], [-2776.042, 187.364, -2244.789, 4.973],
  [-2757.057, 134.398, -2286.75, 5.077], [-2802.649, 134.175, -2285.02, 5.056],
];

describe('肉山外形球', () => {
  it('和模组真算出来的逐球对得上，个数也一样', () => {
    const mine = moundSpheres(cradle, 27);
    expect(mine).toHaveLength(64);
    for (const [x, y, z, r] of real) expect(Math.min(...mine.map((m) => Math.hypot(m.x - x!, m.y - y!, m.z - z!, m.r - r!)))).toBeLessThan(0.002);
  });
  it('换算成米数：山高封顶在 maxBuildHeight − seaLevel，底半径含壁厚', () => {
    const n = moundNumbers(cradle);
    expect(n.height).toBe(257);
    expect(n.baseRadius).toBeCloseTo(27.922, 3);
  });
});
