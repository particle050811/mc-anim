import { describe, expect, it } from 'vitest';
import { readDecl } from '../声明.ts';
import { parseFlesh } from './声明.ts';
import { moundNumbers } from './形状.ts';

const site = { name: '山', near: [0, 0, 63, 63], rounds: 10, cradle: [{ x: 5, z: 5, seed: 1, radius: 100, tall: 90 }] };
const good = { pack: '甲', far: [-64, -64, 127, 127], site: [site] };
const snow = { pack: '乙', site: '山', crown: { x: 5, z: 5, y: 200, half: 15, tall: 24 } };

describe('世界声明的 [flesh]', () => {
  it('写的米数换成模组参数后还是那个山高，写漏的取默认', () => {
    const f = parseFlesh({ ...good, snow }, ['甲', '乙'])!;
    const c = f.sites[0]!.cradles[0]!;
    expect(moundNumbers(c).height).toBeCloseTo(90, 0);
    expect(c).toMatchObject({ lift: 0, subSpires: 0, startRound: 0 });
    expect(f.snow).toMatchObject({ depth: 7, crown: { spikes: 11 } });
  });
  it.each([
    [{ ...good, far: [-60, -64, 127, 127] }, /对齐/],
    [{ ...good, far: [0, 0, 31, 63] }, /对齐/],
    [{ ...good, pack: '丙' }, /pack/],
    [{ ...good, site: [{ ...site, near: [0, 0, 191, 63] }] }, /flesh.far 里面/],
    [{ ...good, site: [{ ...site, cradle: [{ x: 99, z: 5, seed: 1, radius: 1, tall: 9 }] }] }, /不在 near/],
    [{ ...good, site: [site, { ...site, name: '另一处' }] }, /重叠/],
    [{ ...good, clear: [{ from: [0, 9, 0], to: [0, 5, 0] }] }, /小的在前/],
    [{ ...good, clear: [{ from: [0, 5, 0], to: [500, 9, 0] }] }, /flesh.far 里面/],
    [{ ...good, snow: { ...snow, site: '没有' } }, /没有这一处/],
    [{ ...good, snow: { ...snow, pack: '甲' } }, /另一个包/],
  ])('写错了就报错 %#', (raw, message) => {
    expect(() => parseFlesh(raw, ['甲', '乙'])).toThrow(message);
  });
  it('雪谷血肉的声明读得懂', () => {
    expect(readDecl('雪谷血肉').flesh?.sites.map((s) => s.name)).toEqual(['林边', '肉山']);
  });
});
