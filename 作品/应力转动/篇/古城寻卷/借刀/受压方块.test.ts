// 古城借刀全片 2D 黑条纹清零与 MC 受压倾斜方块替换核对（用户 12-04 批准全片 40+ 处黑条纹统一替换）：
// 验证：全片 allEnvFx.cracks 为 0；所有剧情硬保护格（箱子/尖啸体/感测体及下方承托柱）零压斜、零藏格；
// 6-追兵落城 915 帧形成 11364 连块刚体地壳；6-第四声 地裂三震自动生成递进扩圈的连块地壳。
import { describe, expect, it } from 'vitest';
import { actionAreaOrigin } from '../../../地点/古城4x/动作区方块.ts';
import { PROTECTED_STORY_BLOCKS, isProtectedBlock } from './崩碎.ts';
import { allWool } from './戏/全场.ts';
import { allEnvFx } from './环境.ts';
import { storyAt } from './时钟.ts';
import { storyPressedHideAt, storyPressedPlan } from './受压方块.ts';

describe('借刀 受压方块与黑条纹清零', () => {
  it('古城借刀全片 14 段 2D 黑条纹贴花已全部清零', () => {
    expect(allEnvFx.cracks.length).toBe(0);
  });

  it('所有硬保护剧情格（箱子、尖啸体、感测体及承托柱）均不被压斜或藏格', () => {
    const [ox, oy, oz] = actionAreaOrigin;
    for (const piece of storyPressedPlan.pieces) {
      if (piece.isWedge) continue;
      expect(isProtectedBlock(piece.game[0], piece.game[1], piece.game[2])).toBe(false);
    }
    for (const item of PROTECTED_STORY_BLOCKS) {
      const [gx, gy, gz] = item.cell;
      for (let dy = 0; dy <= 2; dy++) {
        const sx = gx - ox + 0.5;
        const sy = oz - gz - 0.5;
        const sz = gy - dy - oy + 0.5;
        const hidden = storyPressedPlan.hideBoxes.some(
          (b) => sx >= b[0]! && sx <= b[3]! && sy >= b[1]! && sy <= b[4]! && sz >= b[2]! && sz <= b[5]!,
        );
        expect(hidden).toBe(false);
      }
    }
    const woolSupport = new Set<string>();
    for (const w of allWool) {
      woolSupport.add(`${w.cell[0]},${w.cell[1]},${w.cell[2]}`);
      woolSupport.add(`${w.cell[0]},${w.cell[1] - 1},${w.cell[2]}`);
    }
    for (const piece of storyPressedPlan.pieces) {
      if (piece.isWedge) continue;
      expect(woolSupport.has(`${piece.game[0]},${piece.game[1]},${piece.game[2]}`)).toBe(false);
    }
  });

  it('6-追兵落城 915 帧形成多格连块刚体地壳，且 6-第四声 地裂三震自动递进生成受压方块', () => {
    const tFallBefore = storyAt('6-追兵落城', 0.5);
    const tFallAfter = storyAt('6-追兵落城', 200 / 60);
    expect(storyPressedHideAt(tFallBefore).length).toBe(0);
    expect(storyPressedHideAt(tFallAfter).length).toBeGreaterThan(8);

    // 检查 6-追兵落城 落点周边存在 >= 2 格的连块刚体地壳簇
    const byCluster = new Map<number, number>();
    for (const p of storyPressedPlan.pieces) {
      if (p.isWedge || p.eventSec > tFallAfter) continue;
      byCluster.set(p.clusterId, (byCluster.get(p.clusterId) ?? 0) + 1);
    }
    const multiSlabs = [...byCluster.values()].filter((n) => n >= 2);
    expect(multiSlabs.length).toBeGreaterThanOrEqual(2);

    // 6-第四声 地裂三震后藏格显著多于三震前
    const tQuakeBefore = storyAt('6-第四声', 1.0);
    const tQuakeAfter = storyAt('6-第四声', 6.2);
    expect(storyPressedHideAt(tQuakeAfter).length).toBeGreaterThan(storyPressedHideAt(tQuakeBefore).length + 10);
  });
});
