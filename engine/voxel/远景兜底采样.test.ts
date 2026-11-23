// fallbackSampler 和原来渲染时主世界兜底的写法（照抄在下面）逐点相等：合包烘焙给存档外写粗高度图用它，选区段要和以前一样估距离。
// 点阵跨着导入范围的边、远景网格的边和交界修正的边。
import { describe, expect, it } from 'vitest';
import type { Seam } from './交界修正.ts';

const { fallbackHeightRange, fallbackSampler } = await import('./远景兜底采样.ts');
const { seamCorrection } = await import('./交界修正.ts');
const { buildDetailLayer, distantTop } = await import('./远景网格.ts');
const { coarseHeightAt } = await import('./区段包.ts');
type DistantGrid = import('./远景网格.ts').DistantGrid;
type CoarseHeightMap = import('./区段包.ts').CoarseHeightMap;

const origin: [number, number, number] = [100, 64, -200];
const coarse: CoarseHeightMap = { cell: 16, x0: -96, y0: -64, nx: 12, ny: 8, height: new Int16Array(96).map((_, k) => (k % 11 === 5 ? -32768 : ((k * 29) % 70) - 10)) };
const nx = 40, nz = 30;
const grid: DistantGrid = {
  packName: '测试-远景',
  x0: -400,
  z0: -600,
  step: 32,
  nx,
  nz,
  seaLevel: 63,
  height: new Int16Array(nx * nz).map((_, k) => 40 + ((k * 13) % 50)),
  biomeIndex: new Uint8Array(nx * nz),
  biomeNames: ['minecraft:plains'],
  biomeTemperature: [0.8],
  layers: [buildDetailLayer('中', { step: 16, tileEdge: 64, n: 4, tile: [[0, -256], [64, -256]] }, new Int16Array(32).map((_, k) => ((k * 7) % 41) - 20))],
};
const seam: Seam = { x0: -160, y0: -112, cellSize: 16, nx: 22, ny: 15, deltas: new Int16Array(22 * 15).map((_, k) => ((k * 17) % 61) - 30), basis: { coarseHeightFingerprint: '对不上', farLayers: [] } };
const points: [number, number][] = [];
for (let y = -700; y <= 600; y += 13.7) for (let x = -620; x <= 900; x += 11.3) points.push([x, y]);

// 原来渲染时 buildOverworld 里的写法
const before = (seamOrNull: Seam | null) => {
  const [ox, oy, oz] = origin;
  const correction = seamOrNull ? seamCorrection(seamOrNull, origin) : undefined;
  const distantGround = (x: number, y: number) => {
    const groundY = distantTop(grid, x + ox, oz - y) + (correction ? correction(x + ox, oz - y) : 0);
    return Math.max(Math.round(groundY) + 1 - oy, grid.seaLevel - oy);
  };
  return (x: number, y: number) => {
    const coarseTop = coarseHeightAt(coarse, x, y);
    return coarseTop === -Infinity ? distantGround(x, y) : coarseTop;
  };
};

describe('远景兜底采样', () => {
  it.each([
    ['带交界修正', seam],
    ['不修交界', null],
  ] as const)('%s：和原来的写法逐点相等', (_name, seamOrNull) => {
    const sample = fallbackSampler(coarse, grid, seamOrNull, origin);
    const reference = before(seamOrNull);
    const fromSampler = points.map(([x, y]) => sample(x, y));
    expect(points.map(([x, y]) => reference(x, y))).toEqual(fromSampler);
    // 点阵确实跨着导入范围的边
    expect(points.some(([x, y]) => coarseHeightAt(coarse, x, y) === -Infinity)).toBe(true);
    expect(points.some(([x, y]) => coarseHeightAt(coarse, x, y) !== -Infinity)).toBe(true);
  });

  it('竖直范围：远景最高处加树高，补充包的顶也算', () => {
    const maxHeight = Math.max(...grid.height);
    expect(maxHeight + 1 - origin[1] + 26).toBeGreaterThan(20);
    expect(fallbackHeightRange([-128, 20], grid, origin, 26)).toEqual([-128, maxHeight + 1 - origin[1] + 26]);
    expect(fallbackHeightRange([-128, 60], grid, origin, 10, 500)).toEqual([-128, 500]);
  });
});
