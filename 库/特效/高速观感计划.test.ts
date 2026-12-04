// 超高速观感计划单测：守确定性、低速自动隐形、高速连续无跳变、定向推冲环寿命与动态光/扭曲产出。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import {
  boostRingGlows,
  boostRingLights,
  boostRingShocks,
  boostRingSlicesAt,
  dashKinematicsAt,
  dashRibbonSamples,
  rocketJumpFxSpec,
  speedStreaksGlows,
  windConeStateAt,
  type SpeedDashSpec,
} from './高速观感计划.ts';

describe('高速观感计划', () => {
  const dash: SpeedDashSpec = {
    t0: 1.0,
    t1: 2.0,
    // 匀速 70 格/秒沿 +X 冲刺
    posAt: (t): V3 => [(t - 1.0) * 70, 0, 2],
    seed: 19,
  };

  it('低速不触发，高速窗内输出连续破风锥、流线与动能缎带且完全确定', () => {
    const slow: SpeedDashSpec = { t0: 0, t1: 2, posAt: (t) => [t * 8, 0, 1] };
    expect(dashKinematicsAt(slow, 1.0)).toBeNull();
    expect(windConeStateAt(slow, 1.0)).toBeNull();
    expect(speedStreaksGlows(slow, 1.0).glows).toHaveLength(0);

    const k1 = dashKinematicsAt(dash, 1.4)!;
    expect(k1.speed).toBeCloseTo(70, 2);
    expect(k1.dir[0]).toBeCloseTo(1, 4);
    expect(k1.power).toBeGreaterThan(0.9);

    const cA = windConeStateAt(dash, 1.4)!;
    const cB = windConeStateAt(dash, 1.4)!;
    expect(cA).toEqual(cB);
    expect(cA.rings.length).toBeGreaterThanOrEqual(2);
    expect(cA.apex[0]).toBeGreaterThan(k1.pos[0]);

    const s1 = speedStreaksGlows(dash, 1.4);
    const s2 = speedStreaksGlows(dash, 1.4 + 1 / 60);
    expect(s1.glows.length).toBeGreaterThan(15);
    expect(s2.glows.length).toBeGreaterThan(15);
    expect(dashRibbonSamples(dash, 1.4)!.samples.length).toBe(15);
  });

  it('火箭跳快捷构造器产出推进气环、动态光与双层冲击扭曲，超时自动归零', () => {
    const rj = rocketJumpFxSpec({
      t0: 3.0,
      t1: 4.2,
      blastAt: [0, 0, 0.5],
      launchDir: [0.6, 0, 0.8],
      posAt: (t): V3 => [(t - 3.0) * 45, 0, 1 + (t - 3.0) * 55 - 16 * (t - 3.0) ** 2],
      seed: 77,
    });
    expect(boostRingSlicesAt(rj.boost, 2.99)).toHaveLength(0);
    expect(boostRingSlicesAt(rj.boost, 3.08).length).toBeGreaterThanOrEqual(2);
    expect(boostRingSlicesAt(rj.boost, 4.0)).toHaveLength(0);
    expect(boostRingGlows(rj.boost, 3.03).glows.length).toBeGreaterThan(15);
    expect(boostRingLights([rj.boost], 3.02).length).toBe(1);
    expect(boostRingShocks([rj.boost]).length).toBe(2);
    expect(windConeStateAt(rj.dash, 3.25)).not.toBeNull();
  });
});
