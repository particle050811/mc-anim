import { describe, expect, it } from 'vitest';
import { FULL_CELL, aabbBox, boxDepth, columnGround, escapeAlong, exitAlong, footGround, nearestSolid, pointDepth, raycast, segmentHit, sightHit, solidAtPoint, sphereSweep, type CellBox, type CellShapes } from './体素碰撞.ts';

// 小世界（Z 朝上）：k = −1 一层地板（i、j 在 −5～9）；i = 3 一堵墙（k 0～2）；(5, 0, 0) 下半砖；(6, 0, 0) 朝 +x 的楼梯（下半 + 东半上层）；(0, 0, 3) 悬着一格
const slab: CellBox[] = [[0, 0, 0, 1, 1, 0.5]];
const stairs: CellBox[] = [[0, 0, 0, 1, 1, 0.5], [0.5, 0, 0.5, 1, 1, 1]];
const world: CellShapes = (i, j, k) => {
  if (i < -5 || i > 9 || j < -5 || j > 9) return null;
  if (k === -1) return FULL_CELL;
  if (i === 3 && k >= 0 && k <= 2) return FULL_CELL;
  if (i === 5 && j === 0 && k === 0) return slab;
  if (i === 6 && j === 0 && k === 0) return stairs;
  if (i === 0 && j === 0 && k === 3) return FULL_CELL;
  return null;
};

describe('体素碰撞', () => {
  it('点在不在实心里、陷多深', () => {
    expect(solidAtPoint(world, [0.5, 0.5, 0.5])).toBeNull();
    expect(solidAtPoint(world, [3.2, 0.5, 0.5])?.cell).toEqual([3, 0, 0]);
    // 贴着面不算进去（半开区间）
    expect(solidAtPoint(world, [0.5, 0.5, 0])).toBeNull();
    expect(pointDepth(world, [3.3, 0.5, 1.5])).toBeCloseTo(0.3);
    expect(pointDepth(world, [3.8, 0.5, 1.5])).toBeCloseTo(0.2);
    expect(pointDepth(world, [0.5, 0.5, -0.25])).toBeCloseTo(0.25);
    expect(pointDepth(world, [0.5, 0.5, 0.5])).toBe(0);
  });

  it('沿轴走出实心：连着的格接着走，同一格里挨着的盒子也接着走', () => {
    // 墙三格高：从 k=0 的中间往上走要穿过 0.5 + 2 格
    expect(escapeAlong(world, [3.5, 0.5, 0.5], 2, 1)).toBeCloseTo(2.5);
    expect(escapeAlong(world, [3.5, 0.5, 0.5], 2, 1, 1)).toBe(1);
    // 楼梯：从下半往上，落在东半上层里接着走到格顶
    expect(escapeAlong(world, [6.75, 0.5, 0.25], 2, 1)).toBeCloseTo(0.75);
    expect(escapeAlong(world, [6.25, 0.5, 0.25], 2, 1)).toBeCloseTo(0.25);
  });

  it('方盒陷进墙多深，碰到哪几格', () => {
    // 宽 0.6 的箱子贴墙插进去 0.25
    const r = boxDepth(world, aabbBox([2.65, 0.2, 0.0], [3.25, 0.8, 1.8]), { minDepth: 0.1 });
    expect(r.depth).toBeCloseTo(0.25);
    expect(r.cells.length).toBeGreaterThan(0);
    expect(r.cells.every((c) => c[0] === 3)).toBe(true);
    // 站在地上（脚底正好在地面）不算陷
    expect(boxDepth(world, aabbBox([0.2, 0.2, 0], [0.8, 0.8, 1.8])).depth).toBe(0);
    // 周围一格形状都没有直接是 0
    expect(boxDepth(world, aabbBox([0.2, 5.2, 5], [0.8, 5.8, 6])).depth).toBe(0);
  });

  it('射线逐格走到头一处实心', () => {
    expect(raycast(world, [0.5, 0.5, 1.5], [1, 0, 0], 10)).toEqual({ dist: 2.5, cell: [3, 0, 1], normal: [-1, 0, 0] });
    expect(raycast(world, [0.5, 0.5, 1.5], [0, 0, -2], 10)).toMatchObject({ dist: 1.5, normal: [0, 0, 1] });
    expect(raycast(world, [0.5, 0.5, 1.5], [1, 0, 0], 2)).toBeNull();
    // 斜着落到下半砖顶上（半格高）
    const hit = raycast(world, [5.5, 0.5, 2], [0, 0, -1], 5);
    expect(hit?.cell).toEqual([5, 0, 0]);
    expect(hit?.dist).toBeCloseTo(1.5);
    // 起点在实心里是 0
    expect(raycast(world, [3.5, 0.5, 0.5], [1, 0, 0], 5)).toMatchObject({ dist: 0, normal: null });
    // 终点前留一点：终点贴着墙面不算挡
    expect(segmentHit(world, [0.5, 0.5, 1.5], [3, 0.5, 1.5], 0.05)).toBeNull();
    expect(segmentHit(world, [0.5, 0.5, 1.5], [4, 0.5, 1.5])?.cell).toEqual([3, 0, 1]);
  });

  it('起点在实心里：先走出这片实心（挨着的格连着走）再找', () => {
    // 墙里 (3.25, 0.5, 1.5) 往 −x 走 0.25 出墙；往 −z 走要穿过墙的半格、一格再穿地板（k −1）一格
    expect(exitAlong(world, [3.25, 0.5, 1.5], [-1, 0, 0], 10)).toBeCloseTo(0.25);
    expect(exitAlong(world, [3.25, 0.5, 1.5], [0, 0, -1], 10)).toBeCloseTo(2.5);
    expect(exitAlong(world, [0.5, 0.5, 1.5], [1, 0, 0], 10)).toBe(0);
    // 往 −x 出墙以后什么都碰不到；往 +x 出墙后 10 格内也没有
    expect(sightHit(world, [3.25, 0.5, 1.5], [-1, 0, 0], 10)).toBeNull();
    // 悬着的那格（0, 0, 3）：从墙顶层里往西上方看过去，出墙后碰到它，距离从起点算
    const hit = sightHit(world, [3.5, 0.5, 2.5], [-3, 0, 1], 10);
    expect(hit?.cell).toEqual([0, 0, 3]);
    // 碰到它的东面 x = 1：沿 x 走了 2.5、沿 z 走了 2.5 / 3
    expect(hit?.dist).toBeCloseTo(Math.hypot(2.5, 2.5 / 3));
    expect(segmentHit(world, [3.5, 0.5, 0.5], [0.5, 0.5, 0.5], 0, true)).toBeNull();
    expect(segmentHit(world, [3.5, 0.5, 0.5], [0.5, 0.5, 0.5])).toMatchObject({ dist: 0 });
  });

  it('球扫线段、最近的实心', () => {
    expect(sphereSweep(world, [2.7, -2, 1], [2.7, 2, 1], 0.4).clear).toBe(false);
    expect(sphereSweep(world, [2.4, -2, 1], [2.4, 2, 1], 0.4).clear).toBe(true);
    const r = sphereSweep(world, [0.5, 0.5, 1.5], [5, 0.5, 1.5], 0.3);
    expect(r.clear).toBe(false);
    if (!r.clear) {
      expect(r.cell).toEqual([3, 0, 1]);
      expect(r.at[0]).toBeGreaterThan(2.6);
      expect(r.at[0]).toBeLessThan(2.8);
    }
    expect(nearestSolid(world, [2.85, 0.5, 1.5], 0.2).dist).toBeCloseTo(0.15);
    expect(nearestSolid(world, [2.5, 0.5, 1.5], 0.2).dist).toBe(Infinity);
  });

  it('找地面：往下第一个能站的面、压着的不算、脚下方形取最高', () => {
    expect(columnGround(world, 0.5, 1.5, 2)).toBe(0);
    expect(columnGround(world, 5.5, 0.5, 2)).toBeCloseTo(0.5);
    expect(columnGround(world, 6.25, 0.5, 2)).toBeCloseTo(0.5);
    expect(columnGround(world, 6.75, 0.5, 2)).toBeCloseTo(1);
    // 起点在墙顶下面：墙顶（z 3）高过起点，从起点往下找；墙里各格顶面都被压着，一直落到墙底下……墙底是地板（k −1），地板顶被墙压着，再往下没有了
    expect(columnGround(world, 3.5, 0.5, 2.5, 3)).toBeNull();
    // 墙上面能站：顶面 z 3
    expect(columnGround(world, 3.5, 0.5, 4)).toBe(3);
    // 悬着的那格顶 z 4；它下面 (0,0,2) 是空的，从 2.5 往下找到地板
    expect(columnGround(world, 0.5, 0.5, 2.5)).toBe(0);
    expect(columnGround(world, 0.5, 0.5, 5)).toBe(4);
    // 脚下方形一角搭在下半砖上
    expect(footGround(world, 4.8, 0.5, 2, 0.3)).toBeCloseTo(0.5);
    expect(footGround(world, 4.6, 0.5, 2, 0.3)).toBe(0);
    // 范围外什么都没有
    expect(columnGround(world, 20.5, 0.5, 2)).toBeNull();
  });
});
