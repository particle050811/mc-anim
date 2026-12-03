// 承-姿势.ts 的 bladeTipAt（纯算）对着 库/特效/拔刀剑剑技/刀位.ts 的 bladePoints（three）核：两份算法得一样，骨架或刀改了这里先红。
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@engine/core/数学.ts';
import { bladePoints } from '@库/特效/拔刀剑剑技/刀位.ts';
import { standPose, type FigurePose } from '@库/角色/骨架姿势.ts';
import { bladeTipAt } from './承-姿势.ts';

describe('承-姿势 bladeTipAt', () => {
  it('随机姿势、刀向下和 bladePoints 的刀尖一致', () => {
    const r = mulberry32(7);
    const ang = (k: number) => (r() * 2 - 1) * k;
    for (let i = 0; i < 200; i++) {
      const pose: FigurePose = {
        ...standPose([r() * 40, r() * 40, r() * 10]),
        yaw: ang(360), pitch: ang(60), squash: 0.8 + 0.2 * r(), twist: ang(70), ground: r() < 0.5 ? 0 : 1,
        armR: ang(150), armRRoll: ang(90), armRYaw: ang(90), elbowR: r() * 120, legR: ang(90), kneeR: r() * 120, legL: ang(90), kneeL: r() * 120,
      };
      const aim = { angle: r() * 360, side: ang(120) };
      const want = bladePoints(pose, aim).tip;
      const got = bladeTipAt(pose, aim);
      for (let k = 0; k < 3; k++) expect(got[k]).toBeCloseTo(want[k], 4);
    }
  });
});
