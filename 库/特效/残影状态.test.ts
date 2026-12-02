// 残影：慢了不画、快了画满、越老越淡；离本体不到 minGap 的不画（叠在身上像穿模）。
import { describe, expect, it } from 'vitest';
import { afterimageSlots } from './残影状态.ts';

// 沿 X 匀速跑（格/秒）
const running = (speed: number) => (t: number) => [speed * t, 0, 0];

describe('残影', () => {
  it('低于 minSpeed 不画；过了 fullSpeed 五个都画、最新的 opacity、越老越淡', () => {
    expect(afterimageSlots({ sec: 1, position: running(4) })).toEqual([]);
    const fast = afterimageSlots({ sec: 1, position: running(30) });
    expect(fast.map((s) => s.slot)).toEqual([0, 1, 2, 3, 4]);
    expect(fast[0]!.alpha).toBeCloseTo(0.45, 9);
    for (let i = 1; i < fast.length; i++) expect(fast[i]!.alpha).toBeLessThan(fast[i - 1]!.alpha);
  });
  it('离本体不到 minGap 格的不画', () => {
    // 6 格/秒：前 2/60、4/60 秒离本体 0.2、0.4 格（不画），前 6/60 秒 0.6 格（画）
    const slots = afterimageSlots({ sec: 1, position: running(6), minSpeed: 1, fullSpeed: 2 });
    expect(slots.map((s) => s.slot)).toEqual([2, 3, 4]);
  });
});
