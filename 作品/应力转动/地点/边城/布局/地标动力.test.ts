// B2 工班（52m 中央应力钟楼、东运河 5m 大水车阵、Create 6.0 链式滑索、井北龙门桁架与跑酷锚点）单元测试。
import { describe, expect, it } from 'vitest';
import { TOWN_ELEVATIONS, TOWN_REDLINES, assertTownRedlines, checkTownRedlines } from './共用.ts';
import { PARKOUR_LANDMARK_ANCHORS, USE_MECH_PLAZA, buildMechLandmarks } from './地标动力.ts';
import type { MechCuboid } from '../机械动力/类型.ts';

const hasSolidTopAt = (cuboids: readonly MechCuboid[], x: number, y: number, expectedTopZ: number, eps = 0.02): boolean =>
  cuboids.some(
    ([cx, cy, cz, sx, sy, sz]) =>
      x >= cx - eps &&
      x <= cx + sx + eps &&
      y >= cy - eps &&
      y <= cy + sy + eps &&
      Math.abs(cz + sz - expectedTopZ) <= eps,
  );

describe('边城 B2 地标动力（52m 应力钟楼 / 5m 运河大水车 / Create 6.0 滑索 / 龙门桁架）', () => {
  const part = buildMechLandmarks();

  it('开启 USE_MECH_PLAZA 且通过全部 4 条边城硬红线校验（0 违规）', () => {
    expect(USE_MECH_PLAZA).toBe(true);
    expect(checkTownRedlines(part)).toEqual([]);
    expect(() => assertTownRedlines(part)).not.toThrow();

    // 显式核对所有 Layer 1 长方体尺寸为正
    expect(part.cuboids.length).toBeGreaterThan(200);
    for (const [, , , sx, sy, sz] of part.cuboids) {
      expect(sx).toBeGreaterThan(0);
      expect(sy).toBeGreaterThan(0);
      expect(sz).toBeGreaterThan(0);
    }

    // 显式核对城主府书房保护盒（7-起疑）零侵入
    const ls = TOWN_REDLINES.lordStudyClearance;
    const hitStudy = part.cuboids.filter(
      ([x, y, z, sx, sy, sz]) => x + sx > ls.x0 && x < ls.x1 && y + sy > ls.y0 && y < ls.y1 && z + sz > ls.z0 && z < ls.z1,
    );
    expect(hitStudy).toEqual([]);
  });

  it('52m 中央应力钟楼精确封顶 z = 52 并含四面 ornate 拱窗、飞轮、发条轴承与广场锅炉地沟', () => {
    const [cx, cy] = PARKOUR_LANDMARK_ANCHORS.clocktowerCenter;
    let towerMaxZ = 0;
    for (const [x, y, z, sx, sy, sz] of part.cuboids) {
      if (x + sx > cx - 10 && x < cx + 10 && y + sy > cy - 10 && y < cy + 10) {
        towerMaxZ = Math.max(towerMaxZ, z + sz);
      }
    }
    expect(towerMaxZ).toBeCloseTo(TOWN_ELEVATIONS.clocktowerTopZ, 3);

    const ornateWindows = part.windows.filter((w) => w.style === 'ornate');
    expect(ornateWindows.length).toBeGreaterThanOrEqual(16);

    const clockworkBearings = part.models.filter((m) => m.part === '发条轴承');
    expect(clockworkBearings).toHaveLength(4);

    const plazaPistons = part.pistons.filter((p) => p.network === 'plaza_steam');
    expect(plazaPistons).toHaveLength(4);

    const trenchSpinners = part.spinners.filter((s) => s.network === 'plaza_trench');
    expect(trenchSpinners.length).toBeGreaterThan(100);
  });

  it('东运河含 5 座 5m 真 OBJ 大水车、动画水面与严格 2:1 反向咬合齿轮组', () => {
    const largeWheels = part.wheels.filter((w) => w.kind === 'largeWater');
    expect(largeWheels).toHaveLength(5);

    for (const [wx, wy, wz] of [PARKOUR_LANDMARK_ANCHORS.canalNorthGateWaterwheel, ...PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels]) {
      const hit = largeWheels.find((w) => w.x === wx && w.y === wy && w.z === wz && w.axis === 'x');
      expect(hit).toBeDefined();

      // 每座大水车东西两侧均须有精确 2:1 反向啮合的 16 齿大齿轮（+10）与 8 齿小齿轮（-20）
      for (const gx of [12, 17]) {
        const driver = part.spinners.find((s) => s.part === '大齿轮' && s.x === gx && s.y === wy && s.z === 4);
        const driven = part.spinners.find((s) => s.part === '齿轮' && s.x === gx && s.y === wy + 1 && s.z === 5);
        expect(driver?.rpm).toBe(10);
        expect(driven?.rpm).toBe(-20);
        expect(driven?.phase).toBeCloseTo(Math.PI / 8, 6);
      }
    }

    // 动画水面 z = 2.35 覆盖所有 5 座大水车底缘（2.062m）
    expect(part.waters.length).toBeGreaterThanOrEqual(1);
    const canalWater = part.waters[0]!;
    expect(canalWater.z).toBeGreaterThan(2.1);
    expect(canalWater.z).toBeLessThan(2.6);
    expect(canalWater.y0).toBeLessThanOrEqual(48);
    expect(canalWater.y1).toBeGreaterThanOrEqual(195);
  });

  it('Create 6.0 高空 chain_conveyor 滑索网与 PARKOUR_LANDMARK_ANCHORS 几何体 100% 严丝合缝', () => {
    // 4 跨连续滑索 + 3 处终端独立链轮座 + 主跨双端链轮座 = 5 个无重叠真 OBJ 链轮节点
    expect(part.zipLines).toHaveLength(4);
    const totalPackages = part.zipLines.reduce((acc, zl) => acc + (zl.packages?.length ?? 0), 0);
    expect(totalPackages).toBeGreaterThanOrEqual(10);
    expect(part.staticObjs.filter((o) => o.kind === 'chainCasing')).toHaveLength(3);
    expect(part.wheels.filter((w) => w.kind === 'chainWheel')).toHaveLength(3);

    // 核对各跨端点中心精确对齐 zipNorthPulley / zipMidCanalPulley / zipSouthPulley / zipGantryPulley
    const span1 = part.zipLines[0]!;
    expect([span1.from[0] + 0.5, span1.from[1] + 0.5, span1.from[2] + 0.5]).toEqual(PARKOUR_LANDMARK_ANCHORS.zipNorthPulley);
    expect([span1.to[0] + 0.5, span1.to[1] + 0.5, span1.to[2] + 0.5]).toEqual(PARKOUR_LANDMARK_ANCHORS.zipMidCanalPulley);

    const span2 = part.zipLines[1]!;
    expect([span2.to[0] + 0.5, span2.to[1] + 0.5, span2.to[2] + 0.5]).toEqual(PARKOUR_LANDMARK_ANCHORS.zipSouthPulley);

    const span3 = part.zipLines[2]!;
    expect([span3.to[0] + 0.5, span3.to[1] + 0.5, span3.to[2] + 0.5]).toEqual(PARKOUR_LANDMARK_ANCHORS.zipGantryPulley);

    // 核对铜瓦着陆踏板 firstCopperRoof 落在实心长方体顶面上
    const [rx, ry, rz] = PARKOUR_LANDMARK_ANCHORS.firstCopperRoof;
    expect(hasSolidTopAt(part.cuboids, rx, ry, rz)).toBe(true);

    // 核对大水车顶部轮缘踏点 waterwheelRimPad 精确对齐第 3 座 5m 大水车顶部（半径 2.438m）
    const [wwx, wwy, wwz] = PARKOUR_LANDMARK_ANCHORS.canalLargeWaterwheels[2]!;
    expect(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[0]).toBeCloseTo(wwx + 0.5, 2);
    expect(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[1]).toBeCloseTo(wwy + 0.5, 2);
    expect(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[2]).toBeCloseTo(wwz + 0.5 + 2.438, 2);

    // 核对井北龙门桁架南挑蹬跳台 gantryLaunch 落在实心长方体顶面且距竖井心 ≥ 11.5m
    const [gx, gy, gz] = PARKOUR_LANDMARK_ANCHORS.gantryLaunch;
    expect(hasSolidTopAt(part.cuboids, gx, gy, gz)).toBe(true);
    const [sx, sy] = TOWN_REDLINES.shaftCenter;
    expect(Math.hypot(gx - sx, gy - sy)).toBeGreaterThanOrEqual(11.5);
  });
});
