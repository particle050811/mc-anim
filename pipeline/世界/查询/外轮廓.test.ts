import { expect, test } from 'vitest';
import { flankTable } from './外轮廓.ts';

const origin = [0, 64, -4096] as const, spot = { axis: [0, 0], base: 0, tall: 40 } as const;
/** 一座圆台：底半径 40、每高 2 米收 1 米，外面铺一层薄血肉；side 一侧开一个一格宽的孔 */
const cone = (hole = false, mouth = false) => ({
  列: (x: number, z: number) => {
    const y = -4097 - z, r = Math.hypot(x + 0.5, y + 0.5), top = Math.min(44, Math.floor((40 - r) * 2));
    const segment = top < 0 ? [{ state: 'mod:flesh', bottom: 62, topY: 63 }] : [{ state: 'mod:flesh', bottom: 50, topY: 64 + top }];
    if (hole && y === 0 && x > 20) segment.splice(0, 1, { state: 'minecraft:air', bottom: 74, topY: 200 }, { state: 'mod:flesh', bottom: 50, topY: 73 });
    if (mouth && Math.abs(y) < 3 && x > 6) segment.splice(0, 1, { state: 'minecraft:air', bottom: 80, topY: 90 }, { state: 'mod:flesh', bottom: 50, topY: Math.min(79, 64 + top) });
    return { yBottom: 50, yTop: 200, segment } as never;
  },
});

test('圆台各角一样远，越高越细；山外薄薄一层不算山', () => {
  const radii = flankTable((s) => s.startsWith('mod:'), cone(), origin, spot);
  expect(radii).toHaveLength(11);
  for (const [k, row] of radii.entries()) {
    expect(row).toHaveLength(72);
    for (const r of row) expect(Math.abs(r - (40 - k * 2))).toBeLessThanOrEqual(1.5);
  }
});
test('一格宽的孔不会把那个角的点吸进去', () => {
  const [whole, holed] = [cone(), cone(true)].map((c) => flankTable((s) => s.startsWith('mod:'), c, origin, spot));
  expect(Math.abs(whole![5]![0]! - holed![5]![0]!)).toBeLessThanOrEqual(1);
});
test('山顶以上取下面最近的一层', () => {
  const radii = flankTable((s) => s.startsWith('mod:'), cone(), origin, { ...spot, tall: 80 });
  expect(radii.at(-1)![0]).toBeGreaterThan(0);
});
test('洞口当蒙着皮，不量到山肚子里', () => {
  const [whole, open] = [cone(), cone(false, true)].map((c) => flankTable((s) => s.startsWith('mod:'), c, origin, spot));
  expect(Math.abs(whole![5]![0]! - open![5]![0]!)).toBeLessThanOrEqual(2.5);
});
