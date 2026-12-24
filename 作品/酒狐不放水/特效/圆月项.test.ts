// 核对圆月斩：转满那一刻刚好接成一整圈，之后往外推，24 帧没了。
import { expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import { moonRing, type MoonRing } from './圆月项.ts';

const ring: MoonRing = { sec: 5, hit: 5 + 10 / 60, at: [0, 0, 1], radius: 3 };
const turned = (path: readonly V3[]) => path.slice(1).reduce((sum, p, i) => { const q = path[i]!, a = Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]); return sum + Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }, 0) * (180 / Math.PI);
it('起刀以前、散完以后什么都不画', () => { expect(moonRing(ring, 5)).toHaveLength(0); expect(moonRing(ring, ring.hit + 24 / 60)).toHaveLength(0); });
it('转到一半只有半圈，转满以后几层都接成整圈', () => {
  expect(turned(moonRing(ring, 5 + 4 / 60)[0]!.path)).toBeLessThan(200);
  for (const b of moonRing(ring, ring.hit + 4 / 60).slice(0, 5)) expect(turned(b.path)).toBeGreaterThan(355);
});
it('砍到以后往外推', () => { const far = (t: number) => Math.hypot(...(moonRing(ring, t)[0]!.path[3]! as [number, number, number])); expect(far(ring.hit + 10 / 60)).toBeGreaterThan(far(ring.hit) + 0.5); });
