// 古城借刀崩碎单测：
// 1. 炸开的羊毛（woolBreakPlans）每一份都要真碎到格、有碎块；
// 2. 尖啸体/感测体链与剧情箱子（#210、#240）硬保护区：任何爆山级爆炸/撞墙/音爆直接糊在上面，也绝不炸毁它们及正下方承托柱；
// 3. 跨段持续留痕（Persistent Scars）：前段炸出的巨坑与坑沿倾斜块在后续故事秒永久留存、累计递增。
import { describe, expect, it } from 'vitest';
import { cellBrokenAt, debrisPoseAt, mountainSonicTrench, mountainSphereBreak, mountainWallBreach } from '@库/特效/方块崩碎计划.ts';
import { cellMid } from './地点.ts';
import {
  CITY_MIN_BREAK_Y,
  isProtectedBlock,
  persistentScarsAt,
  planCityBreaks,
  PROTECTED_STORY_BLOCKS,
  storyBreakPlan,
  woolBreakPlans,
} from './崩碎.ts';
import { allPulses, allShrieks, allWoolGone } from './戏/全场.ts';

describe('崩碎', () => {
  it('炸开的羊毛每一份都碎到它那几格、有碎块', () => {
    const stories = [...new Set(allWoolGone.map((g) => g.story))];
    expect(woolBreakPlans.length).toBe(stories.length);
    woolBreakPlans.forEach((p, i) => {
      expect(p.stats.cells).toBe(allWoolGone.filter((g) => g.story === stories[i]).length);
      expect(p.stats.debris + p.stats.chips).toBeGreaterThan(0);
    });
  });

  it('尖啸体/感测体链与剧情箱子硬保护区：正上方直接轰爆山级巨坑/砸地/音爆也绝不被炸毁或挖空承托柱', () => {
    // 所有剧情核心方块、全场脉冲感测体、尖啸体及其正下方 2 格承托块都登记在硬保护区里
    for (const item of PROTECTED_STORY_BLOCKS) {
      const [x, y, z] = item.cell;
      expect(isProtectedBlock(x, y, z)).toBe(true);
      expect(isProtectedBlock(x, y - 1, z)).toBe(true);
      expect(isProtectedBlock(x, y - 2, z)).toBe(true);
    }
    for (const p of allPulses) expect(isProtectedBlock(...p.sensor)).toBe(true);
    for (const s of allShrieks) expect(isProtectedBlock(...s.shrieker)).toBe(true);

    // 极端压力测试：直接在四声尖啸体、第三声尖啸体、#240 箱子正上方引爆半径 8.5 格的监守者灾变级砸地 + 音爆巨沟
    const s4 = cellMid(PROTECTED_STORY_BLOCKS.find((b) => b.label === '第四声场子尖啸体')!.cell);
    const s3 = cellMid(PROTECTED_STORY_BLOCKS.find((b) => b.label === '第三声场子尖啸体')!.cell);
    const chest240 = cellMid(PROTECTED_STORY_BLOCKS.find((b) => b.label === '古卷#240箱子')!.cell);
    const stressPlan = planCityBreaks([
      mountainSphereBreak({ preset: 'wardenSlam', sec: 1.0, center: s4, radius: 8.5, seed: 901 }),
      mountainSphereBreak({ preset: 'mortarBig', sec: 2.0, center: s3, radius: 6.0, seed: 902 }),
      mountainSphereBreak({ preset: 'mortarBig', sec: 3.0, center: chest240, radius: 5.5, seed: 903 }),
      mountainSonicTrench({ sec: 4.0, from: s3, to: s4, r0: 3.0, r1: 4.5, speed: 90, seed: 904 }),
    ]);

    // 周围确实被炸出了爆山级巨坑（数百上千格）
    expect(stressPlan.stats.cells).toBeGreaterThan(500);
    // 但全部剧情受保护方块及正下方承托柱一格不损、也绝不被 rimTilt 歪掉，且不挖穿底板
    for (const c of stressPlan.cells) {
      expect(isProtectedBlock(c.game[0], c.game[1], c.game[2])).toBe(false);
      expect(c.game[1]).toBeGreaterThanOrEqual(CITY_MIN_BREAK_Y);
    }
    for (const tc of stressPlan.tiltedCells ?? []) {
      expect(isProtectedBlock(tc.game[0], tc.game[1], tc.game[2])).toBe(false);
    }
    for (const item of PROTECTED_STORY_BLOCKS) {
      const [x, y, z] = item.cell;
      expect(cellBrokenAt(stressPlan, [x, y, z], 999)).toBe(false);
      expect(cellBrokenAt(stressPlan, [x, y - 1, z], 999)).toBe(false);
      expect(cellBrokenAt(stressPlan, [x, y - 2, z], 999)).toBe(false);
    }
    expect(persistentScarsAt(100, stressPlan).protectedIntact).toBe(true);
  });

  it('跨段持续场景留痕：前段巨坑、撞穿墙洞与坑沿倾斜块在后续故事秒永久留存且累计递增', () => {
    // 1. 全场真实 storyBreakPlan 满足受保护格零损伤
    expect(persistentScarsAt(999, storyBreakPlan).protectedIntact).toBe(true);

    // 2. 跨段三波爆山级破坏按故事秒 10s → 35s → 70s 依次累计，到 120s 时全部留存
    const p1 = cellMid([-879, -51, 228]);
    const p2a = cellMid([-904, -48, 214]);
    const p2b = cellMid([-904, -48, 206]);
    const p3 = cellMid([-864, -51, 232]);
    const multiPlan = planCityBreaks([
      mountainSphereBreak({ preset: 'mortarBig', sec: 10, center: p1, radius: 5.0, seed: 701 }),
      mountainWallBreach({ path: [{ sec: 35, p: p2a }, { sec: 35.3, p: p2b }], width: 6.0, height: 5.0, seed: 702 }),
      mountainSphereBreak({ preset: 'wardenSlam', sec: 70, center: p3, radius: 7.0, seed: 703 }),
    ]);

    const t0 = persistentScarsAt(5, multiPlan);
    const t1 = persistentScarsAt(20, multiPlan);
    const t2 = persistentScarsAt(50, multiPlan);
    const t3 = persistentScarsAt(120, multiPlan);

    expect(t0.brokenCells).toBe(0);
    expect(t1.brokenCells).toBeGreaterThan(100);
    expect(t2.brokenCells).toBeGreaterThan(t1.brokenCells);
    expect(t3.brokenCells).toBeGreaterThan(t2.brokenCells);
    expect(t3.tiltedCells).toBeGreaterThan(50);
    expect(t3.protectedIntact).toBe(true);

    // 10s 炸出的坑沿倾斜方块在 120s 依然满尺寸存在（跨段永久留痕）
    const earlyTilts = (multiPlan.tiltedCells ?? []).filter((tc) => tc.event === 0);
    expect(earlyTilts.length).toBeGreaterThan(10);
    for (const tc of earlyTilts) {
      const pose = debrisPoseAt(multiPlan.debris[tc.debris]!, 120);
      expect(pose).not.toBeNull();
      expect(pose!.scale).toBeCloseTo(1, 5);
    }
  });
});
