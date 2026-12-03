// 核对-方块崩碎 的三个例子在真的古城4x 方块格上：都碎了格、碎的是墙和地、藏格盒子按事件分组且同组同一个数组。
import { describe, expect, it } from 'vitest';
import { exampleEvents, examplePlan, keySec } from './例子.ts';
import { timeline } from './视图.ts';
import { cellBrokenAt, hideBoxesAt } from '@库/特效/方块崩碎计划.ts';

describe('核对-方块崩碎 的例子', () => {
  const plan = examplePlan();
  it('关键时刻落在各自的镜头里；碎之前那张（开藏前 0.1 秒）也在，上一个例子的碎块那时都缩没了', () => {
    const names = ['① 冲撞穿墙', '② 迫击炮坑', '③ 音爆隧道'];
    [keySec.charge, keySec.mortar, keySec.boom].forEach((sec, e) => {
      const pe = plan.perEvent[e]!;
      const before = Math.min(sec, pe.hideSec) - 0.1;
      for (const t of [before, sec, sec + 1.5]) expect(timeline.at(t).v.name).toBe(names[e]);
      if (e > 0) for (const di of [...plan.perEvent[e - 1]!.debris, ...plan.perEvent[e - 1]!.chips]) expect(plan.debris[di]!.goneSec).toBeLessThan(before);
    });
  });
  it('三个事件都碎了格，各有整块碎块', () => {
    expect(exampleEvents.length).toBe(3);
    for (const pe of plan.perEvent) {
      expect(pe.cells.length).toBeGreaterThan(3);
      expect(pe.debris.length).toBeGreaterThan(0);
    }
    expect(plan.perEvent[2]!.debris.length).toBeLessThanOrEqual(500); // 锥默认最多 500 块大碎块，装不下的格只出碎渣和粒子
  });
  it('冲撞：大道中墙 x −904 那一列在 1.0 秒碎，墙两边不碎', () => {
    expect(cellBrokenAt(plan, [-904, -48, 210], 0.99)).toBe(false);
    expect(cellBrokenAt(plan, [-904, -48, 210], 1.0)).toBe(true);
    expect(cellBrokenAt(plan, [-907, -48, 210], 10)).toBe(false);
  });
  it('藏格：事件开始前不藏，三组各在自己事件头一格碎的时刻换', () => {
    expect(hideBoxesAt(plan, 0)).toEqual([]);
    expect(plan.hideGroups.map((g) => g.sec)).toEqual(plan.perEvent.map((pe) => pe.hideSec));
    expect(hideBoxesAt(plan, 1.2)).toBe(hideBoxesAt(plan, 1.3));
    expect(hideBoxesAt(plan, 6)).not.toBe(hideBoxesAt(plan, 1.3));
  });
});
