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

type TestObb = {
  c: [number, number, number];
  axes: [[number, number, number], [number, number, number], [number, number, number]];
  half: [number, number, number];
};

const rotV3 = (
  [qx, qy, qz, qw]: readonly [number, number, number, number],
  [vx, vy, vz]: readonly [number, number, number],
): [number, number, number] => {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
};

const obbFromPiece = (p: PressedBlockPiece): TestObb => ({
  c: [p.finalPos[0], p.finalPos[1], p.finalPos[2]],
  axes: [rotV3(p.finalQuat, [1, 0, 0]), rotV3(p.finalQuat, [0, 1, 0]), rotV3(p.finalQuat, [0, 0, 1])],
  half: [p.size[0] * 0.5, p.size[1] * 0.5, p.size[2] * 0.5],
});

const aabbObb = (c: [number, number, number]): TestObb => ({
  c,
  axes: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  half: [0.5, 0.5, 0.5],
});

/** 独立 15 轴 3D OBB SAT 穿透深度测量（无穿透返回 0） */
const satPenetrationDepth = (a: TestObb, b: TestObb): number => {
  const dx = a.c[0] - b.c[0];
  const dy = a.c[1] - b.c[1];
  const dz = a.c[2] - b.c[2];
  const axes: [number, number, number][] = [...a.axes, ...b.axes];
  for (const u of a.axes) {
    for (const v of b.axes) {
      axes.push([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    }
  }
  let minOv = Infinity;
  for (const [lx0, ly0, lz0] of axes) {
    const len = Math.hypot(lx0, ly0, lz0);
    if (len < 1e-6) continue;
    const lx = lx0 / len;
    const ly = ly0 / len;
    const lz = lz0 / len;
    const rA =
      Math.abs(lx * a.axes[0][0] + ly * a.axes[0][1] + lz * a.axes[0][2]) * a.half[0] +
      Math.abs(lx * a.axes[1][0] + ly * a.axes[1][1] + lz * a.axes[1][2]) * a.half[1] +
      Math.abs(lx * a.axes[2][0] + ly * a.axes[2][1] + lz * a.axes[2][2]) * a.half[2];
    const rB =
      Math.abs(lx * b.axes[0][0] + ly * b.axes[0][1] + lz * b.axes[0][2]) * b.half[0] +
      Math.abs(lx * b.axes[1][0] + ly * b.axes[1][1] + lz * b.axes[1][2]) * b.half[1] +
      Math.abs(lx * b.axes[2][0] + ly * b.axes[2][1] + lz * b.axes[2][2]) * b.half[2];
    const ov = rA + rB - Math.abs(dx * lx + dy * ly + dz * lz);
    if (ov <= 0) return 0;
    if (ov < minOv) minOv = ov;
  }
  return Number.isFinite(minOv) ? minOv : 0;
};

/** 测量整份计划中所有压斜块与完好静态邻格、跨簇相邻板块的 3D OBB 最大穿透深度 */
const measureMaxPenetrations = (
  world: PressedBlockWorld,
  plan: ReturnType<typeof planPressedBlocks>,
  atSec: number,
): { maxStatic: number; maxInterCluster: number; maxWedge: number } => {
  const [ox, oy, oz] = world.origin;
  const activeBlocks = plan.pieces.filter((p) => !p.isWedge && p.eventSec <= atSec && p.vanishSec > atSec);
  const activeWedges = plan.pieces.filter((p) => p.isWedge && p.eventSec <= atSec && p.vanishSec > atSec);
  const activeKeySet = new Set(activeBlocks.map((p) => `${p.game[0]},${p.game[1]},${p.game[2]}`));
  const blockObbs = activeBlocks.map((p) => ({ p, obb: obbFromPiece(p) }));

  const staticNear = (p: PressedBlockPiece): TestObb[] => {
    const out: TestObb[] = [];
    const gx0 = Math.floor(p.finalPos[0] + ox);
    const gz0 = Math.floor(oz - p.finalPos[1]);
    const gy0 = p.game[1];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = gx0 + dx;
          const ny = gy0 + dy;
          const nz = gz0 + dz;
          const v = world.grid.voxelAt(nx, ny, nz);
          if (!v || !world.grid.table.blockProps.full[v]) continue;
          if (world.exclude?.(nx, ny, nz, atSec)) continue;
          if (activeKeySet.has(`${nx},${ny},${nz}`)) continue;
          out.push(aabbObb([nx - ox + 0.5, oz - nz - 0.5, ny - oy + 0.5]));
        }
      }
    }
    return out;
  };

  let maxStatic = 0;
  let maxInterCluster = 0;
  for (let i = 0; i < blockObbs.length; i++) {
    const a = blockObbs[i]!;
    for (const sb of staticNear(a.p)) {
      const d = satPenetrationDepth(a.obb, sb);
      if (d > maxStatic) maxStatic = d;
    }
    for (let j = i + 1; j < blockObbs.length; j++) {
      const b = blockObbs[j]!;
      if (a.p.clusterId === b.p.clusterId) continue;
      const d = satPenetrationDepth(a.obb, b.obb);
      if (d > maxInterCluster) maxInterCluster = d;
    }
  }

  let maxWedge = 0;
  const wedgeObbs = activeWedges.map((p) => ({ p, obb: obbFromPiece(p) }));
  for (let i = 0; i < wedgeObbs.length; i++) {
    const w = wedgeObbs[i]!;
    for (const sb of staticNear(w.p)) {
      const d = satPenetrationDepth(w.obb, sb);
      if (d > maxWedge) maxWedge = d;
    }
    for (const b of blockObbs) {
      const d = satPenetrationDepth(w.obb, b.obb);
      if (d > maxWedge) maxWedge = d;
    }
    for (let j = i + 1; j < wedgeObbs.length; j++) {
      const d = satPenetrationDepth(w.obb, wedgeObbs[j]!.obb);
      if (d > maxWedge) maxWedge = d;
    }
  }
  return { maxStatic, maxInterCluster, maxWedge };
};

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

  it('3D OBB SAT 零穿模门禁：古城连续平地（slab + single + 多波扩震 + 碎块）与完好静砖/跨簇板块穿透均 <= 0.05 格', () => {
    // 1) 连续平地单次猛砸（slab + 碎块）
    const floorWorld = makeFloorWorld();
    const slabPlan = planPressedBlocks(floorWorld, [
      {
        sec: 1.0,
        at: [0.5, -0.5, 0],
        radius: 3.4,
        crackRadius: 4.8,
        strength: 2.2,
        clusterMode: 'slab',
        clusterSizeRange: [2, 5],
        tiltRangeDeg: [20, 42],
        reliefScale: 1.1,
        wedgeCount: 6,
        seed: 11364,
      },
    ]);
    const slabStat = measureMaxPenetrations(floorWorld, slabPlan, 10.0);
    expect(slabStat.maxStatic).toBeLessThanOrEqual(0.04);
    expect(slabStat.maxInterCluster).toBeLessThanOrEqual(0.05);
    expect(slabStat.maxWedge).toBeLessThanOrEqual(0.04);

    // 确认保留了真实立体倾斜角度（未靠拍平作弊）且同簇刚体间距严格 < 1e-5
    const byC = new Map<number, PressedBlockPiece[]>();
    let sumTiltDeg = 0;
    let ringN = 0;
    for (const p of slabPlan.pieces) {
      if (p.isWedge) continue;
      const arr = byC.get(p.clusterId) ?? [];
      arr.push(p);
      byC.set(p.clusterId, arr);
      if (!(p.game[0] === 0 && p.game[2] === 0)) {
        const up = rotateUp(p.finalQuat);
        sumTiltDeg += (Math.acos(Math.min(1, Math.max(-1, up[2]))) * 180) / Math.PI;
        ringN++;
      }
    }
    expect(sumTiltDeg / Math.max(1, ringN)).toBeGreaterThanOrEqual(14);
    for (const cl of byC.values()) {
      if (cl.length < 2) continue;
      const dRest = dist3(cl[0]!.restPos, cl[1]!.restPos);
      const dFinal = dist3(cl[0]!.finalPos, cl[1]!.finalPos);
      expect(Math.abs(dFinal - dRest)).toBeLessThan(1e-5);
    }

    // 2) single 模式 + 多波递进扩震（模拟 6-第四声）
    const waveWorld = makeFloorWorld();
    const wavePlan = planPressedBlocks(waveWorld, [
      { sec: 1.0, at: [0.5, -0.5, 0], radius: 1.8, strength: 1.2, clusterMode: 'single', seed: 737 },
      { sec: 3.0, at: [0.5, -0.5, 0], radius: 3.3, strength: 2.0, clusterMode: 'slab', clusterSizeRange: [2, 4], seed: 738 },
    ]);
    const w1 = measureMaxPenetrations(waveWorld, wavePlan, 2.0);
    expect(w1.maxStatic).toBeLessThanOrEqual(0.05);
    expect(w1.maxInterCluster).toBeLessThanOrEqual(0.05);
    const w2 = measureMaxPenetrations(waveWorld, wavePlan, 5.0);
    expect(w2.maxStatic).toBeLessThanOrEqual(0.05);
    expect(w2.maxInterCluster).toBeLessThanOrEqual(0.05);
  });

  it('3D OBB SAT 零穿模门禁：边城竖井环带（中心空洞 + 卫兵平地排除格 + 外圈完好平地）穿透 <= 0.05 格且刚体漂移 < 1e-5', () => {
    const entries: { at: [number, number, number]; state: string }[] = [];
    const excluded: [number, number, number][] = [
      [0, 9, -6],
      [-1, 9, -6],
      [5, 9, -2],
    ];
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        const r = Math.hypot(dx, dy);
        if (r < 3.6) continue; // 竖井中心塌陷空洞
        entries.push({ at: [dx, 8, -dy], state: 'minecraft:cobblestone' });
        entries.push({ at: [dx, 9, -dy], state: 'minecraft:stone_bricks' });
      }
    }
    const shaftWorld: PressedBlockWorld = {
      grid: blockGridOf(entries),
      origin: [0.5, -0.5, 0.5],
      biome: 'minecraft:plains',
    };
    const shaftPlan = planPressedBlocks(shaftWorld, [
      {
        sec: 3.36,
        at: [0, 0, 10.5],
        radius: 6.4,
        crackRadius: 7.4,
        strength: 2.1,
        clusterMode: 'slab',
        clusterSizeRange: [2, 5],
        keepCenterStandable: false,
        tiltRangeDeg: [20, 42],
        reliefScale: 1.05,
        crackStageRange: [1, 5],
        wedgeCount: 0,
        excludeCells: excluded,
        seed: 63601,
      },
    ]);

    const stat = measureMaxPenetrations(shaftWorld, shaftPlan, 10.0);
    expect(stat.maxStatic).toBeLessThanOrEqual(0.04);
    expect(stat.maxInterCluster).toBeLessThanOrEqual(0.05);

    const byCluster = new Map<number, PressedBlockPiece[]>();
    for (const p of shaftPlan.pieces) {
      if (p.isWedge) continue;
      const arr = byCluster.get(p.clusterId) ?? [];
      arr.push(p);
      byCluster.set(p.clusterId, arr);
    }
    const multi = [...byCluster.values()].filter((c) => c.length >= 2);
    expect(multi.length).toBeGreaterThanOrEqual(8);
    for (const cl of multi) {
      const dRest = dist3(cl[0]!.restPos, cl[1]!.restPos);
      for (const t of [cl[0]!.startSec + cl[0]!.popSec * 0.4, cl[0]!.startSec + 5]) {
        const pa = pressedPiecePoseAt(cl[0]!, t);
        const pb = pressedPiecePoseAt(cl[1]!, t);
        expect(Math.abs(dist3(pa.pos, pb.pos) - dRest)).toBeLessThan(1e-5);
      }
    }
  });
});
