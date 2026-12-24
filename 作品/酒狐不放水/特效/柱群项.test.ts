// 柱子碎了以后走哪只钟：不给 clock 照场里的秒，给了慢放的钟，碎块、落地的灰和坑一起晚。
import { describe, expect, it } from 'vitest';
import { slowMotion } from '../场/1-教堂前/戏/慢放.ts';
import { pillarMarks } from './地痕项.ts';
import { brokenFor, fallSec, landsAt, pillarGusts, pillarImpacts, type Pillar } from './柱群项.ts';

const plain: Pillar = { at: [0, 0, 0], riseAt: 1, breakAt: 3, breakDir: [1, 0, 0], style: 'slice', seed: 7 };
const clock = slowMotion({ from: 3, slowest: 3.28, to: 3.46 }), slowed: Pillar = { ...plain, clock };

describe('柱子碎的钟', () => {
  it('不给 clock 和原来一样', () => {
    expect(brokenFor(plain, 3.2)).toBe(3.2 - 3);
    expect(landsAt(plain)).toBe(3 + fallSec.slice);
    expect(brokenFor({ ...plain, breakAt: undefined }, 9)).toBe(-1);
  });
  it('给了慢放的钟，落地的时刻等于 clock.real(碎的那一刻 + 落下来要的秒数)', () => {
    const lands = clock.real(clock.act(3) + fallSec.slice);
    expect(landsAt(slowed)).toBeCloseTo(lands, 9);
    expect(lands).toBeCloseTo(3 + fallSec.slice + clock.late, 6);
    expect(brokenFor(slowed, lands)).toBeCloseTo(fallSec.slice, 6);
    expect(pillarImpacts([slowed]).at(-1)!.sec).toBeCloseTo(lands, 9);
    expect(pillarGusts([slowed]).at(-1)!.sec).toBeCloseTo(lands, 9);
    expect(pillarMarks([slowed]).at(-1)!.sec).toBeCloseTo(lands, 9);
  });
});
