// 边城 B1 机械动力城墙、北门机械闸门楼、墙中塔与 63m 四角风车塔单元测试：
// 验证四条全城红线零违规、北墙瞭望段 x ∈ [16, 64] 零外凸与垛口/卫兵站位兼容、
// 角色站位零穿模、B2 运河与 B6 指挥室地块零侵占，以及机械组件与盒数预算达标。
import { describe, expect, it } from 'vitest';
import { mod } from '@engine/core/数学.ts';
import { mechBlockIndex } from '../机械动力/体素.ts';
import {
  TOWN_ELEVATIONS,
  TOWN_REDLINES,
  assertTownRedlines,
  checkTownRedlines,
} from './共用.ts';
import {
  HIDE_LEGACY_FALL_POOL,
  USE_MECH_WALLS,
  buildMechWalls,
} from './城墙.ts';

describe('边城 B1：机械城墙、北门闸门楼与 63m 风车角塔', () => {
  const part = buildMechWalls();

  it('切入开关已开启且通过全部 4 条全城硬红线校验（0 违规）', () => {
    expect(USE_MECH_WALLS).toBe(true);
    expect(HIDE_LEGACY_FALL_POOL).toBe(true);
    expect(checkTownRedlines(part)).toEqual([]);
    expect(() => assertTownRedlines(part)).not.toThrow();
  });

  it('北墙瞭望红线段 x ∈ [16, 64] 所有三层元素严格 y ≤ 203 零外凸，且垛口每 4 格两垛两缺', () => {
    const ng = TOWN_REDLINES.northGuardWallNoProtrude;
    for (const [x, y, , sx, sy] of part.cuboids) {
      if (x + sx > ng.x0 && x < ng.x1) {
        expect(y + sy).toBeLessThanOrEqual(ng.yOuter + 1e-6);
      }
    }
    for (const m of part.models) {
      if (m.x + 1 > ng.x0 && m.x < ng.x1) {
        expect(m.y + 1).toBeLessThanOrEqual(ng.yOuter + 1e-6);
      }
    }
    for (const w of part.windows) {
      const wx1 = w.facing === 'north' || w.facing === 'south' ? w.x + w.width : w.x + 1;
      const wy1 = w.facing === 'east' || w.facing === 'west' ? w.y + w.width : w.y + 1;
      if (wx1 > ng.x0 && w.x < ng.x1) {
        expect(wy1).toBeLessThanOrEqual(ng.yOuter + 1e-6);
      }
    }
    for (const sp of part.spinners) {
      if (sp.x + 1 > ng.x0 && sp.x < ng.x1) {
        expect(sp.y + 1).toBeLessThanOrEqual(ng.yOuter + 1e-6);
      }
    }
    for (const wh of part.wheels) {
      if (wh.x + 1 > ng.x0 && wh.x < ng.x1) {
        expect(wh.y + 1).toBeLessThanOrEqual(ng.yOuter + 1e-6);
      }
    }

    const hasCuboidAt = (px: number, py: number, pz: number) =>
      part.cuboids.some(
        ([x, y, z, sx, sy, sz]) => px >= x && px < x + sx && py >= y && py < y + sy && pz >= z && pz < z + sz,
      );

    // 核查 x ∈ [20, 64) 北墙外沿 y = 202.5：每 4 格两垛（z 28..30.5）两缺（z 28..28.5 脚底踏面，z ≥ 29 空净）
    for (let x = 20; x < 64; x++) {
      const merlon = mod(x, 4) === 1 || mod(x, 4) === 2;
      expect(hasCuboidAt(x + 0.5, 202.5, 28.25)).toBe(true);
      expect(hasCuboidAt(x + 0.5, 202.5, 29.5)).toBe(merlon);
      expect(hasCuboidAt(x + 0.5, 202.5, 30.25)).toBe(merlon);
    }
  });

  it('兼容 6-城墙瞭望 / 6-二人登场 全部角色站位与走道顶面 z = 28.5，且门洞与 B2/B6 预留地块零侵占', () => {
    const hitsBox = (px: number, py: number, zLo: number, zHi: number) =>
      part.cuboids.some(
        ([x, y, z, sx, sy, sz]) => px >= x && px < x + sx && py >= y && py < y + sy && z + sz > zLo && z < zHi,
      );

    // 9 名卫兵站位 + 刘心忠/黄叛站位 + B5 方案 A 起跃点：脚底有 z = 28.5 走道面，身体高度 [28.55, 30.4] 无任何方块穿模
    const standSpots: readonly [number, number][] = [
      [16.5, 196.8], // PARKOUR_LANDMARK_ANCHORS.wallTakeoff
      [21.6, 198.7], // liuStand
      [23.3, 198.7], // huangStand
      ...Array.from({ length: 9 }, (_, i): [number, number] => [24 + i * 4, 202.2]),
    ];
    for (const [sx, sy] of standSpots) {
      expect(hitsBox(sx, sy, 28.1, 28.45)).toBe(true);
      expect(hitsBox(sx, sy, TOWN_ELEVATIONS.wallWalkZ + 0.05, 30.4)).toBe(false);
    }

    // 北门主干道门洞通行净空（x ∈ [-10, 10], y ∈ [197, 203], z ∈ [0.6, 12.5]）
    for (const gx of [-9, -4, 0, 4, 9]) {
      expect(hitsBox(gx + 0.5, 200, 0.6, 12.5)).toBe(false);
    }

    // 严禁侵入 B6 指挥室地块 commandRoomPlot（x ∈ [-25, -12], y ∈ [183, 196], z ∈ [0, 12]）
    const cmd = TOWN_REDLINES.commandRoomPlot;
    for (const [x, y, z, sx, sy, sz] of part.cuboids) {
      const overlap =
        x + sx > cmd.x0 && x < cmd.x1 && y + sy > cmd.y0 && y < cmd.y1 && z + sz > cmd.z0 && z < cmd.z1;
      expect(overlap).toBe(false);
    }

    // 严禁侵入 B2 东侧水车运河地块 eastCanalPlot（x ∈ [12, 26], y ∈ [46, 196], z ∈ [0, 12]）
    const canal = TOWN_REDLINES.eastCanalPlot;
    for (const [x, y, z, sx, sy, sz] of part.cuboids) {
      const overlap =
        x + sx > canal.x0 && x < canal.x1 && y + sy > canal.y0 && y < canal.y1 && z + sz > 0 && z < 12;
      expect(overlap).toBe(false);
    }
  });

  it('完整包含四座 63m 慢速巨型风车角塔、北门真翻牌屏/绳索滑轮/飞轮与高性能合批预算', () => {
    // 四座四角 63m 风车塔：直径 21 格（radius = 10）、慢速 5~7 RPM 防 60fps 频闪
    expect(part.windmills).toHaveLength(4);
    for (const wm of part.windmills) {
      expect(wm.radius).toBeGreaterThanOrEqual(8.5);
      expect(wm.radius).toBeLessThanOrEqual(10.5);
      expect(Math.abs(wm.rpm)).toBeGreaterThanOrEqual(5);
      expect(Math.abs(wm.rpm)).toBeLessThanOrEqual(7);
      expect(Math.abs(wm.x)).toBeGreaterThanOrEqual(220);
      expect(Math.abs(wm.y)).toBeGreaterThanOrEqual(185);
    }

    // 塔顶精准达到 63m（cornerWindmillTopZ）
    const maxModelZ = Math.max(...part.models.map((m) => m.z + 1));
    expect(maxModelZ).toBe(TOWN_ELEVATIONS.cornerWindmillTopZ);

    // 北门翻牌屏（真 display_board）、绳索滑轮、黄铜飞轮、无缝工业铁窗、动态齿轮传动链齐备
    const boardIdx = mechBlockIndex('翻牌屏');
    expect(part.cuboids.some((c) => c[6] === boardIdx)).toBe(true);
    expect(part.models.some((m) => m.part === '绳索滑轮')).toBe(true);
    expect(part.models.some((m) => m.part === '压力表座')).toBe(true);
    expect(part.wheels.filter((w) => w.kind === 'flywheel').length).toBeGreaterThanOrEqual(8);
    expect(part.windows.length).toBeGreaterThan(20);
    expect(part.windows.every((w) => w.style === 'industrial')).toBe(true);
    expect(part.spinners.length).toBeGreaterThan(200);

    // 性能与几何健康度：全部长方体正尺寸且总盒数紧凑
    expect(part.cuboids.length).toBeGreaterThan(1000);
    expect(part.cuboids.length).toBeLessThan(20000);
    for (const [, , , sx, sy, sz] of part.cuboids) {
      expect(sx).toBeGreaterThan(0);
      expect(sy).toBeGreaterThan(0);
      expect(sz).toBeGreaterThan(0);
    }
  });
});
