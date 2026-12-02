// 链布料：目标不加速时布就是目标；身子一加速布落在后面、停下后收回；甩进方盒的推出去；乱序取帧和顺序取帧一样
import { describe, expect, it } from 'vitest';
import { defineChainCloth, type ClothBox, type ClothSample, type V3 } from './链布料.ts';

const hang = (x: number, extra: V3 = [0, 0, 0]): ClothSample['chains'][number] => ({
  points: [0, 1, 2, 3].map((k) => [x + extra[0] * k, extra[1] * k, 1 - 0.25 * k + extra[2] * k] as V3),
  center: [0, 1, 2, 3].map(() => [0, 0, 0] as V3),
  lateral: [0, 1, 2, 3].map(() => [0, 0.05, 0] as V3),
});
const settings = { start: 0, omega: [26, 16, 11], zeta: [0.7, 0.55, 0.45], maxDeviation: [0.25, 0.35, 0.45], clearance: 0.02 };
const norm = (r: Float64Array, i: number) => Math.hypot(r[i * 3]!, r[i * 3 + 1]!, r[i * 3 + 2]!);

describe('链布料', () => {
  it('不动、匀速时偏离量一直是 0', () => {
    for (const move of [() => 0, (t: number) => 2 * t]) {
      const cloth = defineChainCloth(settings, (t) => ({ chains: [hang(move(t))], boxes: [] }));
      for (const t of [0.1, 0.5, 1.3, 2]) expect(Math.max(...cloth.deviationAt(t).map(Math.abs))).toBeLessThan(1e-9);
    }
  });

  it('往 +x 加速时下摆落在后面，停住后收回来', () => {
    // 0.2～0.6 秒以 3 格/秒² 加速，之后匀速
    const pos = (t: number) => (t < 0.2 ? 0 : t < 0.6 ? 1.5 * (t - 0.2) ** 2 : 0.24 + 1.2 * (t - 0.6));
    const cloth = defineChainCloth(settings, (t) => ({ chains: [hang(pos(t))], boxes: [] }));
    const during = cloth.deviationAt(0.55);
    expect(during[9]!).toBeLessThan(-0.005);
    expect(Math.abs(during[9]!)).toBeGreaterThan(Math.abs(during[3]!));
    expect(norm(cloth.deviationAt(2.5), 3)).toBeLessThan(1e-4);
  });

  it('甩进方盒的推出去，目标本来离多远就至少离多远', () => {
    // 方盒立在链后面 0.08 格（−x 那边），链往 +x 猛加速，下摆往 −x 甩
    const box: ClothBox = { center: [-0.13, 0, 0.4], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], half: [0.05, 0.2, 0.3] };
    const pos = (t: number) => (t < 0.2 ? 0 : 20 * (t - 0.2) ** 2);
    const free = defineChainCloth(settings, (t) => ({ chains: [hang(pos(t))], boxes: [] }));
    const cloth = defineChainCloth(settings, (t) => ({ chains: [hang(pos(t))], boxes: [{ ...box, center: [box.center[0] + pos(t), 0, 0.4] }] }));
    let pushed = false;
    for (let t = 0.2; t < 0.6; t += 1 / 120) {
      const [r, rFree] = [cloth.deviationAt(t), free.deviationAt(t)];
      for (let k = 1; k < 4; k++) {
        const x = pos(t) + r[k * 3]!;
        const z = 1 - 0.25 * k + r[k * 3 + 2]!;
        // 只看方盒高度范围里的点：离方盒右面（x = 中心 + 半宽）不近于让出
        if (z > 0.1 && z < 0.7) expect(x - (box.center[0] + pos(t) + 0.05)).toBeGreaterThan(0.02 - 1e-3);
        if (rFree[k * 3]! < r[k * 3]! - 1e-3) pushed = true;
      }
    }
    expect(pushed).toBe(true);
  });

  it('乱序取帧和顺序取帧一样', () => {
    const pos = (t: number) => Math.sin(3 * t) * 0.4;
    const sample = (t: number) => ({ chains: [hang(pos(t)), hang(pos(t) + 0.1)], boxes: [] });
    const times = [1.7, 0.3, 1.1, 0.05, 2.2];
    const a = defineChainCloth({ ...settings, ring: [0, 1] }, sample);
    const b = defineChainCloth({ ...settings, ring: [0, 1] }, sample);
    const shuffled = times.map((t) => a.deviationAt(t));
    const ordered = [...times].sort((x, y) => x - y).map((t) => [t, b.deviationAt(t)] as const);
    times.forEach((t, i) => expect([...shuffled[i]!]).toEqual([...ordered.find(([s]) => s === t)![1]]));
  });

  it('跨断点（瞬移）不甩', () => {
    const pos = (t: number) => (t < 0.5 ? 0 : 5);
    const cloth = defineChainCloth({ ...settings, breakpoints: [0.5] }, (t) => ({ chains: [hang(pos(t))], boxes: [] }));
    for (const t of [0.45, 0.5, 0.52, 0.6, 1]) expect(Math.max(...cloth.deviationAt(t).map(Math.abs))).toBeLessThan(1e-9);
  });
});
