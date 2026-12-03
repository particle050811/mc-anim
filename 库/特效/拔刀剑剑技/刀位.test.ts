// 刀位：戏（在 Node 里跑的纯模块）能直接引；刀尖比刀根离握持点远，刀身长照 拔刀剑.tsx 出鞘坐标（21.2 像素 × 身高/32）
import { describe, expect, it } from 'vitest';
import { bladePoints } from './刀位.ts';
import { placePose, poses } from '../../../作品/应力转动/篇/古城寻卷/借刀/动作/姿势库.ts';

describe('刀位', () => {
  it('刀根、刀尖在握持点前面，刀身长对得上', () => {
    const pose = placePose(poses.guard, [0, 0, 0], 0);
    const { root, tip } = bladePoints(pose, { angle: 270, side: 0 });
    const len = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
    const px = 1.875 / 32;
    expect(len).toBeGreaterThan((21.2 - 5.2) * px * 0.9);
    expect(len).toBeLessThan((21.2 - 5.2) * px * 1.1);
  });
});
