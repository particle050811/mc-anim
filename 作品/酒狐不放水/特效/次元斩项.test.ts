// 核对悬着的斩线：入鞘以前全亮着，入鞘以后 28 帧内收拾干净；次元斩·绝铺得满画面、不钻地、不反色；库里乙版不写新参数时照旧反色。
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { vDot, vSub } from '@库/特效/向量.ts';
import { swordArtFrame } from '@库/特效/拔刀剑剑技/剑技.ts';
import { farCuts, fullCut } from './次元斩项.ts';
import { viewOf } from './按画面.ts';

const frame = 1 / 60;
describe('隔空次元斩', () => {
  const cut = farCuts({ sec: 10, lit: 9.6, at: [[0, 0, 2], [8, 3, 2], [15, -2, 2]], lines: 14 });
  it('先亮着，入鞘以后才裂，28 帧内没了', () => {
    expect(cut.ribbons(9.6)).toHaveLength(0);
    expect(cut.ribbons(10 - 6 * frame)).toHaveLength(3 * 14);
    expect(cut.ribbons(10 - frame)).toHaveLength(3 * 14);
    expect(cut.ribbons(10 + 4 * frame).length).toBeGreaterThan(3 * 14);
    expect(cut.ribbons(10 + 28 * frame)).toHaveLength(0);
  });
  it('几团同一刻裂', () => expect(new Set(cut.arts.map((a) => (a.kind === 'jc' ? a.jc.sec : NaN)))).toEqual(new Set([10])));
});
describe('次元斩·绝', () => {
  const cam = { pos: [0, 0, 1.6] as V3, tgt: [20, 0, 1.5] as V3, lens: 34 }, cut = fullCut({ sec: 10, cam, at: [18, 2, 1.3], ground: 0 }), [f, r, u] = viewOf(cam), wide = 18 / cam.lens, high = (wide * 9) / 16;
  const covered = (t: number) => { const hit = new Set<string>(); for (const b of cut.ribbons(t)) for (let i = 1; i < b.path.length; i++) for (let k = 0; k < 8; k++) { const p = b.path[i - 1]!.map((v, j) => v + ((b.path[i]![j]! - v) * k) / 8), d = vSub(p, cam.pos), z = vDot(d, f), x = vDot(d, r) / z / wide, y = vDot(d, u) / z / high; if (Math.abs(x) < 1 && Math.abs(y) < 1) hit.add(`${Math.floor((x + 1) * 5)},${Math.floor((y + 1) * 3)}`); } return hit.size; };
  it('越铺越满，入鞘前铺满整个画面', () => {
    const steps = [6, 20, 34, 47].map((n) => covered(10 - (48 - n) * frame));
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(steps[3]).toBeGreaterThanOrEqual(58);
  });
  it('线不钻到地底下', () => { for (const b of cut.ribbons(10 - frame)) for (const p of b.path) expect(p[2]).toBeGreaterThan(0.04); });
  it('从头到尾不反色，28 帧内收拾干净', () => {
    for (let i = -48; i < 40; i++) { const { shatter } = swordArtFrame(cut.arts, 10 + i * frame); expect(shatter?.invert ?? 0).toBe(0); if (i >= 28) expect(shatter).toBeNull(); }
    expect(cut.ribbons(10 + 28 * frame)).toHaveLength(0);
  });
  it('库里的乙版不写新参数就照旧', () => {
    const plain = swordArtFrame([{ kind: 'jc', jc: { sec: 10, center: [18, 2, 1.3], variant: 'B' } }], 10);
    expect(plain.shatter?.invert).toBe(1);
  });
});
