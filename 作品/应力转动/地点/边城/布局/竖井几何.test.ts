// B4 粗糙不平整塌陷竖井几何、地质分层、角色承托、断裂铜管与 11364 连块压斜地壳集成单测。
import { describe, expect, it } from 'vitest';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import { planPressedBlocks, pressedPiecePoseAt, type PressedBlockPiece, type PressedBlockWorld } from '@库/特效/受压方块计划.ts';
import {
  ROUGH_SHAFT_SPEC,
  SHAFT_ACTOR_FOOTHOLDS,
  USE_ROUGH_SHAFT,
  buildRoughShaftPlan,
  isRoughShaftCut,
  roughShaftPressedImpact,
} from './竖井几何.ts';
import { TOWN_REDLINES } from './共用.ts';

const dist3 = (a: readonly [number, number, number], b: readonly [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('边城粗糙不平整塌陷竖井（B4）', () => {
  it('确定性一致且启用总开关，核心通道 144 层贯通且轮廓非圆非方', () => {
    expect(USE_ROUGH_SHAFT).toBe(true);
    const planA = buildRoughShaftPlan(20261204);
    const planB = buildRoughShaftPlan(20261204);
    expect(planA).toBe(planB);

    // 核心通行净空 r <= 2.0 必须从地表到古城洞顶 100% 贯通（不阻挡李樱、压路机滚筒与 7-4-3 跃井）
    for (let dz = 0; dz >= -143; dz--) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.hypot(dx, dy) <= 2.0) {
            expect(isRoughShaftCut(dx, dy, dz)).toBe(true);
          }
        }
      }
    }

    // 统计井口各方位角最大塌陷半径，确认是明显不规则多边形（极差 >= 1.2 格，非圆非方）
    const sectorMaxR: number[] = [];
    for (let s = 0; s < 12; s++) {
      const ang = (s / 12) * Math.PI * 2;
      let maxR = 0;
      for (let step = 1; step <= 10; step++) {
        const dx = Math.round(Math.cos(ang) * step);
        const dy = Math.round(Math.sin(ang) * step);
        if (isRoughShaftCut(dx, dy, 0)) maxR = Math.max(maxR, Math.hypot(dx, dy));
      }
      sectorMaxR.push(maxR);
    }
    expect(Math.max(...sectorMaxR) - Math.min(...sectorMaxR)).toBeGreaterThanOrEqual(1.2);
  });

  it('地质分层完整呈现，街面压斜块绝无安山机壳，断裂铜管仅露头于地下断面', () => {
    const plan = buildRoughShaftPlan();
    const byLayer = (dzLo: number, dzHi: number) =>
      new Set(plan.wallVoxels.filter((v) => v.dz >= dzLo && v.dz <= dzHi).map((v) => v.material));

    // 表层街面：平滑石半砖与少量切制安山岩/裂纹石砖
    const surfaceMats = byLayer(0, 0);
    expect(surfaceMats.has('smooth_stone_slab')).toBe(true);

    // 泥土砂砾层（dz = -4..-1）
    const dirtMats = byLayer(-4, -1);
    expect(dirtMats.has('dirt')).toBe(true);
    expect(dirtMats.has('gravel')).toBe(true);

    // 主岩层（dz = -108..-5）：石头、安山岩、圆石 + 铜/煤/锌矿
    const stoneMats = byLayer(-108, -5);
    expect(stoneMats.has('stone')).toBe(true);
    expect(stoneMats.has('andesite')).toBe(true);
    expect(stoneMats.has('cobblestone')).toBe(true);
    expect(stoneMats.has('copper_ore') || stoneMats.has('zinc_ore') || stoneMats.has('coal_ore')).toBe(true);

    // 深板岩层与幽匿洞顶（dz = -144..-110）
    const deepMats = byLayer(-144, -110);
    expect(deepMats.has('deepslate')).toBe(true);
    expect(deepMats.has('sculk')).toBe(true);

    // 街面压斜连块地壳零机壳污染
    for (const entry of plan.rimGridEntries) {
      if (entry.layer === 0) {
        expect(entry.state.includes('casing')).toBe(false);
        expect(entry.state.includes('dirt')).toBe(false);
      }
    }
    for (const rim of plan.tiltedRim) {
      expect(rim.part).not.toContain('机壳');
    }

    // 断裂铜管/金属桁架全部严格位于地下断面 dz <= -1，且都在竖井 10m 净空内；金属桁架成对沿正交主轴紧密相接无断缝
    expect(plan.brokenConduits.length).toBeGreaterThanOrEqual(10);
    for (const c of plan.brokenConduits) {
      expect(c.dz).toBeLessThanOrEqual(-1);
      expect(c.dz).toBeGreaterThanOrEqual(-4);
      expect(Math.hypot(c.dx, c.dy)).toBeLessThan(TOWN_REDLINES.shaftClearRadius);
    }
    const girders = plan.brokenConduits.filter((c) => c.part === '金属桁架X' || c.part === '金属桁架Z');
    expect(girders.length).toBeGreaterThanOrEqual(4);
    expect(girders.length % 2).toBe(0);
    for (let i = 0; i < girders.length; i += 2) {
      const a = girders[i]!;
      const b = girders[i + 1]!;
      // 正交连续校验：只沿自身主轴步进 0.78 格（另轴差 0），杜绝斜向悬浮断缝
      if (a.part === '金属桁架X') {
        expect(Math.abs(a.dy - b.dy)).toBeLessThan(1e-6);
        expect(Math.abs(a.dx - b.dx)).toBeLessThanOrEqual(0.85);
      } else {
        expect(Math.abs(a.dx - b.dx)).toBeLessThan(1e-6);
        expect(Math.abs(a.dy - b.dy)).toBeLessThanOrEqual(0.85);
      }
    }
    // 3D OBB 零穿模二轮精修：彻底清零 rimWedges 半埋碎块，杜绝斜插穿模进压斜石砖
    expect(plan.rimWedges).toHaveLength(0);
  });

  it('既有 9 名卫兵与 2 名追兵全部 13 个立足点精确承托零悬空，填块与井壁互斥覆盖全 144 层', () => {
    const plan = buildRoughShaftPlan();
    const hw = plan.pitSurface.halfWidth;
    const hAt = (dx: number, dy: number) => plan.pitSurface.depthGrid[dx + hw]![dy + hw]!;

    // +0.5 震起石台承托点（Guard 0 / Guard 7 / Guard 8 / Huang 起跳）
    for (const [dx, dy] of SHAFT_ACTOR_FOOTHOLDS.heavedHalf) {
      expect(hAt(dx, dy)).toBe(0.5);
    }
    // 0.0 平地立足点（Guard 1 / 2 / 3 及退步区）
    for (const [dx, dy] of SHAFT_ACTOR_FOOTHOLDS.flatClear) {
      expect(hAt(dx, dy)).toBe(0);
    }
    // -0.5 石半砖剥落平台（Guard 4 / 5、7-4-3 刘/黄落点）
    for (const [dx, dy] of SHAFT_ACTOR_FOOTHOLDS.strippedBench) {
      expect(hAt(dx, dy)).toBe(-0.5);
    }
    // -1.5 西侧塌方台阶（Guard 6）
    for (const [dx, dy] of SHAFT_ACTOR_FOOTHOLDS.westStepBench) {
      expect(hAt(dx, dy)).toBe(-1.5);
    }

    // 逐格砸穿填块必须覆盖 dz = 0 到 -143 的每一层（零断层）且与静态井壁严格互斥
    const wallSet = new Set(plan.wallVoxels.map((v) => `${v.dx},${v.dy},${v.dz}`));
    const fillLayers = new Set<number>();
    for (const f of plan.fillVoxels) {
      expect(wallSet.has(`${f.dx},${f.dy},${f.dz}`)).toBe(false);
      fillLayers.add(f.dz);
    }
    for (let dz = 0; dz >= -143; dz--) {
      expect(fillLayers.has(dz)).toBe(true);
    }
  });

  it('对接 @库/特效/受压方块计划.ts（11364 slab 模式）：连块刚体距离守恒且避让卫兵立足点', () => {
    const plan = buildRoughShaftPlan();
    const entries = plan.rimGridEntries.map((e) => ({
      at: [e.dx, e.layer === 0 ? 9 : 8, -e.dy] as [number, number, number],
      state: e.state,
    }));
    const grid = blockGridOf(entries);
    const world: PressedBlockWorld = {
      grid,
      origin: [0.5, -0.5, 0.5],
      biome: 'minecraft:plains',
    };
    const impact = roughShaftPressedImpact(3.36, [0, 0, ROUGH_SHAFT_SPEC.groundTopZ], 63601, {
      excludeCells: plan.rimExcludedCells.map(([dx, dy]) => [dx, 9, -dy]),
      extraSurfaceCracks: plan.rimExtraCracks.map(({ dx, dy, stage }) => ({ game: [dx, 9, -dy], stage })),
    });
    const pressed = planPressedBlocks(world, [impact]);

    // 连块成簇检查（2～5 格刚体板块）
    const byCluster = new Map<number, PressedBlockPiece[]>();
    for (const p of pressed.pieces) {
      if (p.isWedge) continue;
      // 严守竖井 10m 净空红线
      expect(Math.hypot(p.finalPos[0], p.finalPos[1])).toBeLessThan(TOWN_REDLINES.shaftClearRadius);
      const list = byCluster.get(p.clusterId) ?? [];
      list.push(p);
      byCluster.set(p.clusterId, list);
    }
    const multiClusters = [...byCluster.values()].filter((c) => c.length >= 2);
    expect(multiClusters.length).toBeGreaterThanOrEqual(10);

    // 验证刚体间距不变量（< 1e-5）
    for (const cl of multiClusters) {
      const a = cl[0]!;
      const b = cl[1]!;
      const restDist = dist3(a.restPos, b.restPos);
      for (const t of [a.startSec + a.popSec * 0.4, a.startSec + a.popSec * 0.8, a.startSec + 10]) {
        const pa = pressedPiecePoseAt(a, t);
        const pb = pressedPiecePoseAt(b, t);
        expect(Math.abs(dist3(pa.pos, pb.pos) - restDist)).toBeLessThan(1e-5);
      }
    }

    // 卫兵平地立足格绝不被压斜翻起穿腿，外圈平街面裂纹收敛为稀疏极轻散点不盖章
    const excludedSet = new Set(plan.rimExcludedCells.map(([dx, dy]) => `${dx},${dy}`));
    for (const p of pressed.pieces) {
      if (p.isWedge) continue;
      const dx = p.game[0];
      const dy = -p.game[2];
      expect(excludedSet.has(`${dx},${dy}`)).toBe(false);
    }
    expect(pressed.surfaceCracks.length).toBeGreaterThan(0);
    expect(pressed.surfaceCracks.length).toBeLessThanOrEqual(25);
  });
});
