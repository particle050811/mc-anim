// 受压倾斜方块计划（库/特效/受压方块计划.ts）纯函数单元测试：
// 确定性、单格与连块刚体地壳（11364 slab 模式刚体距离守恒）、分阶段 hideGroups、surfaceOnly 脚印、硬保护区避让与 vanishAt 交棒。
import { describe, expect, it } from 'vitest';
import { blockGridOf } from '../../engine/voxel/方块格.ts';
import {
  planPressedBlocks,
  pressedHideBoxes,
  pressedHideBoxesAt,
  pressedPiecePoseAt,
  type PressedBlockPiece,
  type PressedBlockWorld,
  type PressedImpact,
} from './受压方块计划.ts';

// 造一片 13×3×13 的深板岩 + 幽匿地板（y = -2, -1 为实心，y = 0 为空气，只在 (1, 0, 0) 放一片幽匿脉络）
const makeFloorWorld = (extra?: Partial<PressedBlockWorld>): PressedBlockWorld => {
  const entries: { at: [number, number, number]; state: string }[] = [];
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -6; gz <= 6; gz++) {
      entries.push({ at: [gx, -2, gz], state: 'minecraft:deepslate[axis=y]' });
      entries.push({ at: [gx, -1, gz], state: (gx + gz) % 2 === 0 ? 'minecraft:sculk' : 'minecraft:deepslate_bricks' });
    }
  }
  entries.push({ at: [1, 0, 0], state: 'minecraft:sculk_vein[down=true,east=false,north=false,south=false,up=false,waterlogged=false,west=false]' });
  return { grid: blockGridOf(entries), origin: [0, 0, 0], ...extra };
};

// 用四元数旋转向量 (0, 0, 1)，检验方块顶面法线朝哪倾倒
const rotateUp = ([x, y, z, w]: readonly [number, number, number, number]): [number, number, number] => [
  2 * (x * z + y * w),
  2 * (y * z - x * w),
  1 - 2 * (x * x + y * y),
];

const dist3 = (a: readonly [number, number, number], b: readonly [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('planPressedBlocks', () => {
  it('同一输入确定性一致，且 hideBoxes 包含受压格与其上方幽匿脉络', () => {
    const worldA = makeFloorWorld();
    const worldB = makeFloorWorld();
    const impacts: PressedImpact[] = [{ sec: 2.0, at: [0.5, -0.5, 0], radius: 2.8, crackRadius: 4.2, strength: 2.0, wedgeCount: 4, seed: 915 }];
    const planA = planPressedBlocks(worldA, impacts);
    const planB = planPressedBlocks(worldB, impacts);

    expect(planA.pieces.length).toBeGreaterThan(15);
    expect(planA.pieces.length).toBe(planB.pieces.length);
    expect(planA.pieces[0]).toEqual(planB.pieces[0]);
    expect(planA.surfaceCracks.length).toBeGreaterThan(0);
    expect(planA.cavityFaces.faceCount).toBeGreaterThan(0);
    expect(pressedHideBoxes(planA)).toBe(planA.hideBoxes);

    // (1, 0, 0) 的幽匿脉络必须一并藏掉，防止下方块压斜后浮空
    const hasVeinHide = planA.hideBoxes.some((b) => b[0]! > 1 && b[0]! < 1.1 && b[2]! > 0 && b[2]! < 0.1);
    expect(hasVeinHide).toBe(true);
  });

  it('slab 连块地壳模式形成 2～5 格刚体板块，同簇全过程严格刚体不变形且整体内陷外翘', () => {
    const world = makeFloorWorld();
    const plan = planPressedBlocks(world, [
      { sec: 1.0, at: [0.5, -0.5, 0], radius: 3.4, strength: 2.1, clusterMode: 'slab', clusterSizeRange: [2, 5], seed: 11364 },
    ]);

    const byCluster = new Map<number, PressedBlockPiece[]>();
    for (const p of plan.pieces) {
      if (p.isWedge) continue;
      const arr = byCluster.get(p.clusterId) ?? [];
      arr.push(p);
      byCluster.set(p.clusterId, arr);
    }
    const multiClusters = [...byCluster.values()].filter((c) => c.length >= 2);
    expect(multiClusters.length).toBeGreaterThanOrEqual(4);

    // 验证每个连块刚体板块：共享枢轴与四元数，且在爆发中途与稳态任意两格间距与原位间距严格相等（误差 < 1e-5）
    for (const cluster of multiClusters) {
      expect(cluster.length).toBeLessThanOrEqual(5);
      const first = cluster[0]!;
      for (const m of cluster) {
        expect(m.pivot).toEqual(first.pivot);
        expect(m.finalQuat).toEqual(first.finalQuat);
        expect(m.startSec).toBe(first.startSec);
      }
      const a = cluster[0]!;
      const b = cluster[1]!;
      const restDist = dist3(a.restPos, b.restPos);
      for (const t of [first.startSec + first.popSec * 0.35, first.startSec + first.popSec * 0.7, first.startSec + 10]) {
        const pa = pressedPiecePoseAt(a, t);
        const pb = pressedPiecePoseAt(b, t);
        expect(Math.abs(dist3(pa.pos, pb.pos) - restDist)).toBeLessThan(1e-5);
      }
    }
  });

  it('受压方块内陷外翘（顶面法线朝向冲击中心），且中心脚底格保持微倾可站立', () => {
    const world = makeFloorWorld();
    const impacts: PressedImpact[] = [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 2.6, strength: 1.8, seed: 77 }];
    const plan = planPressedBlocks(world, impacts);

    const centerPiece = plan.pieces.find((p) => !p.isWedge && p.game[0] === 0 && p.game[1] === -1 && p.game[2] === 0);
    expect(centerPiece).toBeDefined();
    expect(Math.abs(centerPiece!.finalPos[2] - centerPiece!.restPos[2])).toBeLessThan(0.05);
    expect(centerPiece!.crackStage).toBe(9);

    const ringPieces = plan.pieces.filter((p) => !p.isWedge && !(p.game[0] === 0 && p.game[2] === 0));
    expect(ringPieces.length).toBeGreaterThan(8);
    let inwardCount = 0;
    for (const p of ringPieces) {
      const up = rotateUp(p.finalQuat);
      const toCenterX = 0.5 - p.restPos[0];
      const toCenterY = -0.5 - p.restPos[1];
      if (up[0] * toCenterX + up[1] * toCenterY > 0.05) inwardCount++;
    }
    expect(inwardCount).toBe(ringPieces.length);
  });

  it('pressedHideBoxesAt 分阶段藏格：冲击前为空、同阶段稳定引用、连续扩震递增累积', () => {
    const world = makeFloorWorld();
    const plan = planPressedBlocks(world, [
      { sec: 2.0, at: [0.5, -0.5, 0], radius: 1.8, clusterMode: 'slab', seed: 1 },
      { sec: 4.0, at: [0.5, -0.5, 0], radius: 3.2, clusterMode: 'slab', seed: 2 },
    ]);
    expect(pressedHideBoxesAt(plan, 1.9)).toEqual([]);
    const g1a = pressedHideBoxesAt(plan, 2.0);
    const g1b = pressedHideBoxesAt(plan, 3.5);
    expect(g1a.length).toBeGreaterThan(0);
    expect(g1a).toBe(g1b);
    const g2 = pressedHideBoxesAt(plan, 4.0);
    expect(g2.length).toBeGreaterThan(g1a.length);
  });

  it('exclude 跳过已炸表层格并补坑底裂纹；protect 硬保护格绝不压斜也不藏格；surfaceOnly 仅出表面裂纹', () => {
    const world = makeFloorWorld({
      exclude: (gx, gy, gz) => gx === 1 && gy === -1 && gz === 0,
      protect: (gx, gy, gz) => gx === -1 && gy === -1 && gz === 0,
    });
    const plan = planPressedBlocks(world, [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 2.5, seed: 88 }]);
    expect(plan.pieces.some((p) => !p.isWedge && p.game[0] === 1 && p.game[1] === -1 && p.game[2] === 0)).toBe(false);
    expect(plan.surfaceCracks.some((c) => c.game[0] === 1 && c.game[1] === -2 && c.game[2] === 0)).toBe(true);
    expect(plan.pieces.some((p) => !p.isWedge && p.game[0] === -1 && p.game[1] === -1 && p.game[2] === 0)).toBe(false);

    const stepPlan = planPressedBlocks(makeFloorWorld(), [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 0.8, crackRadius: 1.2, surfaceOnly: true, seed: 5 }]);
    expect(stepPlan.pieces.length).toBe(0);
    expect(stepPlan.hideBoxes.length).toBe(0);
    expect(stepPlan.surfaceCracks.length).toBeGreaterThan(0);
  });

  it('pressedPiecePoseAt 冲击前隐藏、接管后原位站岗、爆发期过冲回落、冲击后永久卡死直至 vanishAt 交棒', () => {
    const world = makeFloorWorld({
      vanishAt: (gx, gy, gz) => (gx === 0 && gy === -1 && gz === 0 ? 12.0 : Infinity),
    });
    const plan = planPressedBlocks(world, [{ sec: 5.0, at: [0.5, -0.5, 0], radius: 2.5, popSec: 0.14, wedgeCount: 2, seed: 99 }]);
    const center = plan.pieces.find((p) => !p.isWedge && p.game[0] === 0 && p.game[1] === -1 && p.game[2] === 0)!;
    const block = plan.pieces.find((p) => !p.isWedge && !(p.game[0] === 0 && p.game[2] === 0))!;
    const wedge = plan.pieces.find((p) => p.isWedge)!;

    // 冲击事件前隐藏，让原地形画
    expect(pressedPiecePoseAt(block, 4.9).scale).toEqual([0, 0, 0]);
    expect(pressedPiecePoseAt(wedge, 4.9).scale).toEqual([0, 0, 0]);

    // eventSec <= sec <= startSec 期间整格原位站岗等待波抵达
    const waitBlock = pressedPiecePoseAt(block, block.eventSec);
    expect(waitBlock.pos).toEqual(block.restPos);
    expect(waitBlock.scale).toEqual([1, 1, 1]);
    expect(waitBlock.crackStage).toBe(-1);

    // 爆发峰值期有向上过冲
    const midBlock = pressedPiecePoseAt(block, block.startSec + block.popSec * 0.55);
    expect(midBlock.pos[2]).toBeGreaterThan(block.finalPos[2]);
    expect(midBlock.crackStage).toBeGreaterThanOrEqual(0);

    // 冲击后永久卡死，直到 vanishAt 自动交棒
    const settled = pressedPiecePoseAt(block, block.startSec + 50);
    expect(settled.pos).toEqual(block.finalPos);
    expect(settled.quat).toEqual(block.finalQuat);
    expect(pressedPiecePoseAt(center, 8.0).scale).toEqual([1, 1, 1]);
    expect(pressedPiecePoseAt(center, 12.0).scale).toEqual([0, 0, 0]);
  });
});
