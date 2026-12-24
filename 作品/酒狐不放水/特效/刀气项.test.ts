import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { nudged, onScreen, viewOf } from './按画面.ts';
import { crossArcs, flyingArc } from './刀气项.ts';

const from: V3 = [0, 0, 1], to: V3 = [0, 12, 1];
const middle = (path: readonly V3[]) => path[(path.length - 1) / 2]!;
describe('飞出去的刀气', () => {
  it('离手以前、散完以后没有', () => {
    const arc = { sec: 1, hit: 1.3, from, to, roll: 90 };
    expect(flyingArc(arc, 1)).toHaveLength(0);
    expect(flyingArc(arc, 1.15).length).toBeGreaterThan(0);
    expect(flyingArc(arc, 1.5)).toHaveLength(0);
  });
  it('十字的两道同一刻到', () => {
    for (const arc of crossArcs({ secs: [1, 1.2], hit: 1.5, from, to })) expect(middle(flyingArc(arc, 1.5 - 1e-6)[0]!.path)[1]).toBeCloseTo(12, 2);
  });
  it('立着的那道是竖的', () => {
    const path = flyingArc({ sec: 1, hit: 1.3, from, to, roll: 90 }, 1.2)[0]!.path, tall = path[16]![2] - path[0]![2];
    expect(Math.abs(tall)).toBeGreaterThan(3);
    expect(Math.abs(path[16]![0] - path[0]![0])).toBeLessThan(1e-6);
  });
});
describe('按画面摆', () => {
  const cam = { pos: [0, 0, 1] as V3, tgt: [0, 10, 1] as V3 };
  it('往北看，画面的右边是东', () => {
    expect(viewOf(cam)[1][0]).toBeCloseTo(1);
    expect(onScreen(cam, 0)[0]).toBeCloseTo(1);
    expect(onScreen(cam, 90)[2]).toBeCloseTo(1);
    expect(nudged(cam, [0, 5, 0], 2, 3)).toEqual([2, 5, 3]);
  });
});
