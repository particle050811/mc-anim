import { expect, it } from 'vitest';
import { terrainInRegions } from './局部地形.ts';
import type { VoxelSource } from './生成.ts';

it('局部地形先沿用来源的换级，保留相切和接缝的两格，圆外不另建网格', () => {
  const q = (i: number, j: number, L = 0) => ({ i, j, L });
  const base: VoxelSource = { 采样: () => {}, coarsestLevel: 2, sections: () => null };
  const source = { ...base, resolveSections: () => [q(-1, 0), q(0, 0), q(1, 0), q(0, 1), q(1, 1), q(2, 0, 2)] };
  const limited = terrainInRegions(source, [{ x: 2, y: 2, radius: 60 }, { x: 504, y: 2, radius: 0 }]);
  expect(limited.resolveSections!([q(10, 0)])).toEqual([q(-1, 0), q(0, 0), q(1, 0), q(0, 1), q(2, 0, 2)]);
  expect(terrainInRegions(source, []).resolveSections!([])).toEqual([]);
  expect(terrainInRegions(base, [{ x: -50, y: -50, radius: 1 }]).resolveSections!([q(0, 0), q(-1, -1)])).toEqual([q(-1, -1)]);
});
