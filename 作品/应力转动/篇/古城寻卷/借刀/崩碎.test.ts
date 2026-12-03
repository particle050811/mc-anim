// 炸开的羊毛（woolBreakPlans）每一份都要真碎到格、有碎块：方块崩碎计划不碎方块格最外一层，单格羊毛的格子不垫空气就一格都碎不了，
// 画面上羊毛凭空没了（12-03 看片丙：7-借刀 黄叛脚边那格、7-监守者钻出 那格）
import { describe, expect, it } from 'vitest';
import { woolBreakPlans } from './崩碎.ts';
import { allWoolGone } from './戏/全场.ts';

describe('崩碎', () => {
  it('炸开的羊毛每一份都碎到它那几格、有碎块', () => {
    const stories = [...new Set(allWoolGone.map((g) => g.story))];
    expect(woolBreakPlans.length).toBe(stories.length);
    woolBreakPlans.forEach((p, i) => {
      expect(p.stats.cells).toBe(allWoolGone.filter((g) => g.story === stories[i]).length);
      expect(p.stats.debris + p.stats.chips).toBeGreaterThan(0);
    });
  });
});
