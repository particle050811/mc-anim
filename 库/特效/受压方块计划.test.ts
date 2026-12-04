// 受压倾斜方块计划（库/特效/受压方块计划.ts）纯函数单元测试：确定性、倾斜方向（内陷外翘）、中心可站立、exclude 避让、vanishAt 交棒、洞壁补面与爆发回落连续性。
import { describe, expect, it } from 'vitest';
import { blockGridOf } from '../../engine/voxel/方块格.ts';
import { planPressedBlocks, pressedHideBoxes, pressedPiecePoseAt, type PressedBlockWorld, type PressedImpact } from './受压方块计划.ts';

// 造一片 13×3×13 的深板岩 + 幽匿地板（y = -2, -1 为实心，y = 0 为空气，只在 (1, 0, 0) 放一片幽匿脉络）
const makeFloorWorld = (exclude?: PressedBlockWorld['exclude']): PressedBlockWorld => {
  const entries: { at: [number, number, number]; state: string }[] = [];
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = -6; gz <= 6; gz++) {
      entries.push({ at: [gx, -2, gz], state: 'minecraft:deepslate[axis=y]' });
      entries.push({ at: [gx, -1, gz], state: (gx + gz) % 2 === 0 ? 'minecraft:sculk' : 'minecraft:deepslate_bricks' });
    }
  }
  entries.push({ at: [1, 0, 0], state: 'minecraft:sculk_vein[down=true,east=false,north=false,south=false,up=false,waterlogged=false,west=false]' });
  return { grid: blockGridOf(entries), origin: [0, 0, 0], exclude };
};

// 用四元数旋转向量 (0, 0, 1)，检验方块顶面法线朝哪倾倒
const rotateUp = ([x, y, z, w]: readonly [number, number, number, number]): [number, number, number] => [
  2 * (x * z + y * w),
  2 * (y * z - x * w),
  1 - 2 * (x * x + y * y),
];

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

  it('受压方块内陷外翘（顶面法线朝向冲击中心），且中心脚底格保持微倾可站立', () => {
    const world = makeFloorWorld();
    const impacts: PressedImpact[] = [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 2.6, strength: 1.8, seed: 77 }];
    const plan = planPressedBlocks(world, impacts);

    // 中心格 (0, -1, 0) 格心 (0.5, -0.5, -0.5)
    const centerPiece = plan.pieces.find((p) => !p.isWedge && p.game[0] === 0 && p.game[1] === -1 && p.game[2] === 0);
    expect(centerPiece).toBeDefined();
    expect(Math.abs(centerPiece!.finalPos[2] - centerPiece!.restPos[2])).toBeLessThan(0.05);
    expect(centerPiece!.crackStage).toBe(9);

    // 周围格顶面法线应朝向中心点 [0.5, -0.5] 倾斜（内陷外翘）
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

  it('exclude 跳过已被炸掉的表层格，并为新露出的下层坑底补表面裂纹', () => {
    const world = makeFloorWorld((gx, gy, gz) => gx === 1 && gy === -1 && gz === 0);
    const plan = planPressedBlocks(world, [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 2.5, seed: 88 }]);
    expect(plan.pieces.some((p) => !p.isWedge && p.game[0] === 1 && p.game[1] === -1 && p.game[2] === 0)).toBe(false);
    expect(plan.surfaceCracks.some((c) => c.game[0] === 1 && c.game[1] === -2 && c.game[2] === 0)).toBe(true);
  });

  it('pressedPiecePoseAt 冲击前稳在原位、爆发期平滑过冲、冲击后永久歪斜卡死', () => {
    const world = makeFloorWorld();
    const plan = planPressedBlocks(world, [{ sec: 5.0, at: [0.5, -0.5, 0], radius: 2.5, popSec: 0.14, wedgeCount: 2, seed: 99 }]);
    const block = plan.pieces.find((p) => !p.isWedge && !(p.game[0] === 0 && p.game[2] === 0))!;
    const wedge = plan.pieces.find((p) => p.isWedge)!;

    // 冲击前
    const beforeBlock = pressedPiecePoseAt(block, block.startSec - 0.1);
    expect(beforeBlock.pos).toEqual(block.restPos);
    expect(beforeBlock.crackStage).toBe(-1);
    const beforeWedge = pressedPiecePoseAt(wedge, wedge.startSec - 0.1);
    expect(beforeWedge.scale).toEqual([0, 0, 0]);

    // 爆发峰值期有向上过冲
    const midBlock = pressedPiecePoseAt(block, block.startSec + block.popSec * 0.55);
    expect(midBlock.pos[2]).toBeGreaterThan(block.finalPos[2]);
    expect(midBlock.crackStage).toBeGreaterThanOrEqual(0);

    // 冲击后永久卡死
    const settled = pressedPiecePoseAt(block, block.startSec + 50);
    expect(settled.pos).toEqual(block.finalPos);
    expect(settled.quat).toEqual(block.finalQuat);
    expect(settled.crackStage).toBe(block.crackStage);
  });

  it('vanishAt 指定的未来炸碎时刻到达后受压方块自动隐藏交棒', () => {
    const world: PressedBlockWorld = {
      ...makeFloorWorld(),
      vanishAt: (gx, gy, gz) => (gx === 0 && gy === -1 && gz === 0 ? 12.0 : Infinity),
    };
    const plan = planPressedBlocks(world, [{ sec: 1.0, at: [0.5, -0.5, 0], radius: 2.2, seed: 101 }]);
    const center = plan.pieces.find((p) => !p.isWedge && p.game[0] === 0 && p.game[1] === -1 && p.game[2] === 0)!;
    expect(pressedPiecePoseAt(center, 5.0).scale).toEqual([1, 1, 1]);
    expect(pressedPiecePoseAt(center, 12.0).scale).toEqual([0, 0, 0]);
  });
});
