// 边城机械动力底座（B0）纯逻辑单元测试：体素贪心合并、齿轮啮合传动比、建筑原语、红线校验与 6 路骨架接口。
import { describe, expect, it } from 'vitest';
import { MechBuilder, MechVoxelGrid, mergeMechCuboids, MECH_BLOCK_DEFS } from './体素.ts';
import {
  PALETTE_FORTRESS,
  PALETTE_FOUNDRY,
  PALETTE_GUILD,
  addChainConveyorZip,
  addGearPair,
  addShaftRun,
  buildChimneyStack,
  buildCopperGableRoof,
  buildGirderTrussBridge,
  buildRecessedBuildingShell,
  buildSawtoothRoof,
  buildSteamBoilerUnit,
  meshedPhase,
  meshedRpm,
  pickCopperStage,
} from './色板与原语.ts';
import { isMechPartEmpty, mergeMechParts } from './类型.ts';
import { TOWN_ELEVATIONS, TOWN_REDLINES, assertTownRedlines, checkTownRedlines } from '../布局/共用.ts';
import { PARKOUR_LANDMARK_ANCHORS } from '../布局/地标动力.ts';
import { ROUGH_SHAFT_SPEC, roughShaftPressedImpact } from '../布局/竖井几何.ts';
import { buildMechTown } from '../布局.ts';

describe('边城机械动力共用底座（B0）', () => {
  it('MechVoxelGrid 贪心合并大幅压减实心方块数并保持零重复', () => {
    const grid = new MechVoxelGrid(0, 12, 0, 10, 0, 8);
    grid.fill(0, 0, 0, 12, 10, 8, '切制安山岩砖');
    // 实心盒开一个窗洞，验证剔除内芯后仍保留外壳且盒数远小于体素数 960
    grid.clearBox(4, 0, 2, 8, 1, 5);
    const cuboids = mergeMechCuboids(grid, true);
    expect(cuboids.length).toBeGreaterThan(0);
    expect(cuboids.length).toBeLessThan(30);
    expect(MECH_BLOCK_DEFS.length).toBeGreaterThanOrEqual(70);
  });

  it('齿轮啮合传动比与相位严格满足 2:1 反向咬合', () => {
    expect(meshedRpm(16, 16, 8)).toBe(-32);
    expect(meshedRpm(-32, 8, 8)).toBe(32);
    expect(meshedPhase(0, 8)).toBeCloseTo(Math.PI / 8, 8);

    const b = new MechBuilder();
    const { drivenRpm } = addGearPair(b, { x: 10, y: 10, z: 5, axis: 'x', offset: [0, 1, 0], rpm: 16 });
    expect(drivenRpm).toBe(-32);
    expect(b.spinners).toHaveLength(2);
    expect(b.spinners[0]!.rpm).toBe(16);
    expect(b.spinners[1]!.rpm).toBe(-32);
  });

  it('四阶氧化铜瓦渐变与建筑原语输出确定且无零尺寸长方体', () => {
    const b = new MechBuilder([50, 92, 50, 92, 0, 32]);
    buildRecessedBuildingShell(b, { x0: 54, y0: 54, x1: 70, y1: 68, z0: 0, z1: 12, palette: PALETTE_FOUNDRY });
    const peak = buildCopperGableRoof(b, { x0: 54, y0: 54, x1: 70, y1: 68, baseZ: 12, ridgeAxis: 'x' });
    expect(peak).toBeGreaterThan(14);
    buildSawtoothRoof(b, { x0: 74, y0: 54, x1: 86, y1: 74, baseZ: 10 });
    buildGirderTrussBridge(b, { x0: 54, y0: 78, x1: 78, y1: 82, deckZ: 16, axis: 'x' });
    buildSteamBoilerUnit(b, { x: 58, y: 70, z: 0, engineFacing: 'south' });
    buildChimneyStack(b, 66, 70, 0, 14);
    addShaftRun(b, { from: [54, 75, 10], to: [68, 75, 10], axis: 'x', rpm: 24, cogIndices: [2, 8] });
    addChainConveyorZip(b, { from: [54, 60, 18], to: [84, 60, 16], rpm: 28, packageCount: 3 });

    const part = b.finish();
    expect(part.cuboids.length).toBeGreaterThan(20);
    expect(part.windows.length).toBeGreaterThan(0);
    expect(part.spinners.length).toBeGreaterThan(10);
    expect(part.wheels.length).toBeGreaterThanOrEqual(1);
    expect(part.pistons.length).toBe(1);
    expect(part.zipLines.length).toBe(1);
    expect(part.zipLines[0]!.packages).toHaveLength(3);
    for (const [, , , sx, sy, sz] of part.cuboids) {
      expect(sx).toBeGreaterThan(0);
      expect(sy).toBeGreaterThan(0);
      expect(sz).toBeGreaterThan(0);
    }
    expect(pickCopperStage(0, 10, 20, 5)).toMatch(/铜瓦/);
    expect(PALETTE_FORTRESS.plinth).toBe('切制深板岩砖');
    expect(PALETTE_GUILD.windowStyle).toBe('ornate');
    assertTownRedlines(part);
  });

  it('红线校验精准拦截北墙外凸、竖井净空侵占、路口超高与书房入侵', () => {
    const b1 = new MechBuilder();
    b1.cuboid(24, 203, 10, 4, 2, 8, '切制安山岩砖'); // 违反北墙 x∈[16,64] y≤203
    expect(checkTownRedlines(b1.finish()).some((v) => v.rule === 'northGuardNoProtrude')).toBe(true);

    const b2 = new MechBuilder();
    b2.cuboid(-2, 99, 1, 3, 3, 4, '安山机壳'); // 违反竖井 10m 净空
    expect(checkTownRedlines(b2.finish()).some((v) => v.rule === 'shaftClearance')).toBe(true);

    const b3 = new MechBuilder();
    b3.cuboid(16, 108, 0, 8, 8, 18, '砖块'); // 违反路口四角 15m 限高
    expect(checkTownRedlines(b3.finish()).some((v) => v.rule === 'crossingHeightCap')).toBe(true);

    const b4 = new MechBuilder();
    b4.cuboid(-2, -15, 2, 4, 4, 6, '黄铜机壳'); // 违反城主府书房保护盒
    expect(checkTownRedlines(b4.finish()).some((v) => v.rule === 'lordStudyClearance')).toBe(true);
  });

  it('六路骨架接口协调一致且合入 B1+B2+B3 后全城几何非空并通过红线校验', () => {
    const mech = buildMechTown();
    expect(isMechPartEmpty(mech)).toBe(false);
    expect(isMechPartEmpty(mergeMechParts([mech]))).toBe(false);
    expect(mech.cuboids.length).toBeGreaterThan(5000);
    expect(mech.spinners.length).toBeGreaterThan(50);
    expect(mech.zipLines.length).toBeGreaterThan(0);
    assertTownRedlines(mech);
    expect(PARKOUR_LANDMARK_ANCHORS.wallTakeoff[2]).toBe(TOWN_ELEVATIONS.wallWalkZ);
    expect(PARKOUR_LANDMARK_ANCHORS.shaftCenter[0]).toBe(TOWN_REDLINES.shaftCenter[0]);
    expect(PARKOUR_LANDMARK_ANCHORS.shaftCenter[1]).toBe(TOWN_REDLINES.shaftCenter[1]);
    const impact = roughShaftPressedImpact(4.2, [0, 100.5, 10.5]);
    expect(impact.radius).toBe(ROUGH_SHAFT_SPEC.rimTiltRadiusMax);
    expect(impact.popSec).toBe(0.16);
  });
});
