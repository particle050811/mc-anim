import { describe, expect, it } from 'vitest';
import { G4 } from '../../../地点/古城4x/古城4x坐标.ts';
import { blockAt, cityCovered, cityShapes, groundTopAt, routeContacts, segmentClear, solidAt } from './古城碰撞.ts';

// 格和高度都是 anim world block 对片场存档查过的（动作区方块.test.ts 同一份方块格）
describe('古城碰撞', () => {
  it('哪格实心、方块是什么、在不在范围里', () => {
    expect(solidAt([-880, -51, 228])).toBe(true); // 裂纹深板岩瓦
    expect(solidAt([-880, -50, 228])).toBe(false); // 幽匿脉络
    expect(blockAt([-880, -51, 228])).toBe('minecraft:cracked_deepslate_tiles');
    expect(cityCovered(G4(-880.5, -50, 228.5))).toBe(true);
    expect(cityCovered(G4(-880.5, -10, 228.5))).toBe(false); // 方块格只到 y −25
  });

  it('找地面：城地面高低不一（西边兵营一带地面方块在 y −51，北墙脚在 y −52）', () => {
    // G4 的 z 是场景 Z：地面方块 y −51 的顶 = 游戏 y −50 = 场景 0
    expect(groundTopAt(...xy(-1068.5, 196.5), G4(0, -51, 0)[2])).toBe(G4(0, -50, 0)[2]);
    expect(groundTopAt(...xy(-1078.5, 196.5), G4(0, -51, 0)[2])).toBe(G4(0, -51, 0)[2]);
    expect(groundTopAt(...xy(-863.5, 215.5), G4(0, -50, 0)[2])).toBe(G4(0, -51, 0)[2]);
    // 北墙顶走道（y −46 一层羊毛）上：(−806, 212) 那格没铺，往下掉到 y −50 的顶；脚下方形一角搭着旁边的羊毛就站得住
    expect(groundTopAt(...xy(-805.5, 212.5), G4(0, -45, 0)[2])).toBe(G4(0, -49, 0)[2]);
    expect(groundTopAt(...xy(-805.1, 212.5), G4(0, -45, 0)[2], { halfWidth: 0.3 })).toBe(G4(0, -45, 0)[2]);
  });

  it('球扫线段、路线撞墙的时刻', () => {
    // 北墙（z 213 一排深板岩砖，y −51、−50）：从墙南边往北穿过去会撞上
    const r = segmentClear(G4(-863.5, -49.5, 216.5), G4(-863.5, -49.5, 210.5), 0.3);
    expect(r.clear).toBe(false);
    if (!r.clear) expect(r.cell[2]).toBe(213);
    expect(segmentClear(G4(-863.5, -45.5, 216.5), G4(-863.5, -45.5, 216.0), 0.3).clear).toBe(true);
    // 6-破墙追击 黄叛一肩撞穿墙顶拱门：脚底在 y −45，往西跑，先撞上拱脚
    const walls = routeContacts({ from: G4(-831.5, -45, 211.5), to: G4(-842.5, -45, 211.5), t0: 0, t1: 1, radius: 0.3, height: 1.8 });
    expect(walls.length).toBeGreaterThan(0);
    expect(walls[0]!.cells.every((c) => c[0] <= -833 && c[0] >= -842)).toBe(true);
    expect(walls[0]!.t).toBeGreaterThan(0);
  });

  it('碎了的格去掉、放的羊毛加上', () => {
    const removed = cityShapes({ removed: () => true });
    expect(solidAt([-880, -51, 228], removed)).toBe(false);
    const wool = cityShapes({ placed: (x, y, z) => (x === -880 && y === -50 && z === 228 ? [[0, 0, 0, 1, 1, 1]] : undefined) });
    expect(solidAt([-880, -50, 228], wool)).toBe(true);
    expect(groundTopAt(...xy(-879.5, 228.5), G4(0, -49, 0)[2], { shapes: wool })).toBe(G4(0, -49, 0)[2]);
  });
});

/** 游戏 (x, z) → 场景 (x, y) */
function xy(x: number, z: number): [number, number] {
  const p = G4(x, 0, z);
  return [p[0], p[1]];
}
