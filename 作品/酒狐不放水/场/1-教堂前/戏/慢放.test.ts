// 慢放的钟：两头接得上，进先快后缓、出一路加速，中间没有平台；换算来回对得上，打中的时刻落在拍上。
import { describe, expect, it } from 'vitest';
import { foxPoses } from '../../../角色/酒狐姿势.ts';
import { b } from './交接.ts';
import { slowMotion } from './慢放.ts';

const frame = 1 / 60, slowest = 10, slow = slowMotion({ from: slowest - 18 * frame, slowest, to: slowest + 10 * frame, low: 0.22 });
const during = Array.from({ length: 28 * 8 + 1 }, (_, i) => slowest - 18 * frame + (i * frame) / 8);

describe('慢放', () => {
  it('两头照常走：慢之前一样，慢完了固定晚一截', () => {
    expect(slow.act(9)).toBe(9);
    expect(slow.act(12)).toBeCloseTo(12 - slow.late, 9);
    expect(slow.late / frame).toBeGreaterThan(11);
    expect(slow.late / frame).toBeLessThan(17);
  });
  it('速度接得上，一帧之内不跳；只有一处最慢，没有平台', () => {
    const rates = during.map(slow.rate);
    for (let i = 8; i < rates.length; i++) expect(Math.abs(rates[i]! - rates[i - 8]!)).toBeLessThan(0.26);
    expect(Math.min(...rates)).toBeCloseTo(0.22, 3);
    expect(rates.filter((r) => r < 0.22 * 1.06).length / 8).toBeLessThan(6);
    const low = rates.indexOf(Math.min(...rates));
    for (let i = 1; i < rates.length; i++) expect(Math.sign(rates[i]! - rates[i - 1]!) * (i <= low ? -1 : 1)).toBeGreaterThanOrEqual(-1e-9);
  });
  it('走了多远和速度对得上，两边换算来回一样', () => {
    for (const t of during) {
      expect((slow.act(t + 1e-4) - slow.act(t - 1e-4)) / 2e-4).toBeCloseTo((slow.rate(t + 1e-4) + slow.rate(t - 1e-4)) / 2, 2);
      expect(slow.real(slow.act(t))).toBeCloseTo(t, 7);
    }
    for (const a of [9, 9.9, 10, 10.2, 12]) expect(slow.act(slow.real(a))).toBeCloseTo(a, 7);
  });
  it('姿势每一帧都照慢的钟走，打中的那一帧正好到位', () => {
    const clock = slowMotion({ from: b(5, 3), slowest: b(6), to: b(6, 0.4) }), hit = clock.act(b(6, 1)), [first, last] = clock.poses(b(5), b(7), [{ t: hit - 0.3, pose: 'iai' }, { t: hit, pose: 'riseEnd', ease: 'linear' }]);
    const pose = first!.pose as (t: number) => typeof foxPoses.riseEnd;
    expect(last!.pose).toBe(pose);
    expect(pose(b(6, 1)).armR[0]).toBeCloseTo(foxPoses.riseEnd.armR[0], 6);
    expect(clock.keys([{ t: hit }])[0]!.t).toBeCloseTo(b(6, 1), 7);
  });
  it('时刻写反了就报错', () => expect(() => slowMotion({ from: 2, slowest: 1, to: 3 })).toThrow());
});
