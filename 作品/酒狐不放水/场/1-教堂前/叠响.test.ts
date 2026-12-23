// 叠响收敛：单独一条不动、挤在一起的收到上限附近、配乐不动。
import { describe, expect, it } from 'vitest';
import type { SceneSound } from './戏/类型.ts';
import { crowd, settleCrowd } from './叠响.ts';

const hit = (sec: number, peakDb: number, name: string): SceneSound => ({ asset: '音效/entity.generic.explode.1', 在: { sec }, peakDb, name });

describe('叠响收敛', () => {
  it('单独一条再响也不动，隔得开的也不动', () => {
    const list = [hit(1, -6, '甲'), hit(2, -6, '乙')];
    expect(settleCrowd(list)).toEqual(list);
  });
  it('十条挤在一起，加起来离上限不远，谁轻谁重的次序不变', () => {
    const list = Array.from({ length: 10 }, (_, i) => hit(5 + i * 0.01, i === 0 ? -8 : -11, `第${i}`)), out = settleCrowd(list);
    const sum = 10 * Math.log10(out.reduce((s, x) => s + 10 ** (x.peakDb! / 10), 0));
    expect(sum).toBeLessThan(crowd.ceiling + 2);
    expect(out[0]!.peakDb!).toBeGreaterThan(out[1]!.peakDb!);
  });
  it('点名要盖过歌的那一拍不收', () => {
    const list = [hit(9, -8, '甲'), hit(9.01, -8, '乙')];
    expect(settleCrowd(list, [[8.9, 9.1]])).toEqual(list);
    expect(settleCrowd(list)[0]!.peakDb!).toBeLessThan(-8);
  });
  it('配乐和按响度定的底噪不动', () => {
    const music: SceneSound = { asset: '配乐/战斗/雨爱DJ', 在: { sec: 0 }, loudness: -16, name: '歌' };
    expect(settleCrowd([music, hit(0, -6, '甲'), hit(0.01, -6, '乙')])[0]).toEqual(music);
  });
});
