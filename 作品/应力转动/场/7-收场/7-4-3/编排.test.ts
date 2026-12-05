// 7-4-3 回城报告第五轮（B6）纯逻辑回归测试：
// 1. 11×8×6 机械城防指挥室严格落在 B0 独占预留地块 commandRoomPlot 内且通过边城四条红线校验；
// 2. 镜 1/2 坑口运镜零高频抖动（俯仰/偏航角速度反号次数远低于旧版 38 次）；
// 3. 段.ts 与 编排.ts 的总时长、台词开口精确对齐 1/60s；
// 4. 新书页两页文案严格守住第 5 条信息边界，且右页第 3 行（下标 2）与 7-起疑 零改动兼容。
import { describe, expect, it } from 'vitest';
import { sightDir } from '@engine/core/机位.ts';
import { TOWN_REDLINES, assertTownRedlines } from '../../../地点/边城/布局/共用.ts';
import { buildRoughShaftPlan, roughShaftPressedImpact, ROUGH_SHAFT_SPEC } from '../../../地点/边城/布局/竖井几何.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import { planPressedBlocks } from '@库/特效/受压方块计划.ts';
import { shaftCellCenter } from '../../../篇/古城寻卷/边城下坠/编排.ts';
import { buildCommandRoomPart, guardRoom, toTownPoint } from '../../../地点/边城/边城室内.tsx';
import * as pit from './坑口.ts';
import * as choreo from './编排.ts';
import seg from '../../../段/7-回城报告/段.ts';

describe('7-回城报告（第五轮 B6 机械城防指挥室 + 新剧情）', () => {
  it('11×8×6 机械城防指挥室严格落在 commandRoomPlot 内、带无缝东窗与实转机械并过红线', () => {
    const part = buildCommandRoomPart();
    const plot = TOWN_REDLINES.commandRoomPlot;

    // 换算到边城局部坐标后核查每一块长方体均不越出 commandRoomPlot
    expect(part.cuboids.length).toBeGreaterThan(20);
    for (const [x, y, z, sx, sy, sz] of part.cuboids) {
      expect(sx).toBeGreaterThan(0);
      expect(sy).toBeGreaterThan(0);
      expect(sz).toBeGreaterThan(0);
      const p0 = toTownPoint(guardRoom, [x, y, z]);
      const p1 = toTownPoint(guardRoom, [x + sx, y + sy, z + sz]);
      expect(p0[0]).toBeGreaterThanOrEqual(plot.x0);
      expect(p1[0]).toBeLessThanOrEqual(plot.x1);
      expect(p0[1]).toBeGreaterThanOrEqual(plot.y0);
      expect(p1[1]).toBeLessThanOrEqual(plot.y1);
      expect(p0[2]).toBeGreaterThanOrEqual(plot.z0);
      expect(p1[2]).toBeLessThanOrEqual(plot.z1);
    }

    // 东侧 5×4 无缝连通窗（彻底取代单格杂乱铁窗）
    const eastWindow = part.windows.find((w) => w.facing === 'east');
    expect(eastWindow).toBeDefined();
    expect(eastWindow!.width).toBe(5);
    expect(eastWindow!.height).toBe(4);
    expect(eastWindow!.style).toBe('ornate');

    // 北墙真运转齿轮、飞轮、传动轴、翻牌屏与 Create 6.0 工厂仪表齐备
    expect(part.spinners.some((s) => s.part === '大齿轮')).toBe(true);
    expect(part.spinners.some((s) => s.part === '齿轮')).toBe(true);
    expect(part.spinners.some((s) => s.part === '传动杆')).toBe(true);
    expect(part.wheels.some((w) => w.kind === 'flywheel')).toBe(true);
    expect(part.models.some((m) => m.part === '翻牌屏')).toBe(true);
    expect(part.models.some((m) => m.part === '工厂仪表亮')).toBe(true);

    // 换算到边城局部坐标后校验四条红线零违规
    const townCuboids = part.cuboids.map(([x, y, z, sx, sy, sz, idx]) => [
      x + guardRoom.origin[0],
      y + guardRoom.origin[1],
      z + guardRoom.origin[2],
      sx,
      sy,
      sz,
      idx,
    ] as const);
    assertTownRedlines({ ...part, cuboids: townCuboids, models: [], windmills: [] });
  });

  it('镜 1 与镜 2 坑口运镜丝滑无高频反号抖动', () => {
    const countSignFlips = (t0: number, t1: number) => {
      const dt = 1 / 60;
      const dirs: [number, number][] = [];
      for (let t = t0; t <= t1 + 1e-6; t += dt) {
        const d = sightDir(pit.pitCam(Math.min(t, t1)));
        const yaw = Math.atan2(d[1], d[0]);
        const pitch = Math.asin(Math.max(-1, Math.min(1, d[2])));
        dirs.push([yaw, pitch]);
      }
      let flips = 0;
      for (const axis of [0, 1] as const) {
        let prevSign = 0;
        for (let i = 1; i < dirs.length; i++) {
          const delta = dirs[i]![axis]! - dirs[i - 1]![axis]!;
          if (Math.abs(delta) < 1e-4) continue;
          const s = Math.sign(delta);
          if (prevSign !== 0 && s !== prevSign) flips++;
          prevSign = s;
        }
      }
      return flips;
    };
    // 镜 1（炸出竖井仰摇再顺滑落定）最多允许 1～2 次自然仰俯转换，绝不出现旧版 38 次高频反号抖动
    expect(countSignFlips(0, pit.pitShot1End - 1 / 60)).toBeLessThanOrEqual(4);
    expect(countSignFlips(pit.pitShot1End, pit.pitShot2End - 1 / 60)).toBeLessThanOrEqual(4);
  });

  it('段.ts 时长、台词开口与编排.ts 精确一致，新书页严守信息边界且兼容 7-起疑', () => {
    expect(seg.sec).toBeCloseTo(choreo.END, 6);
    const lineCues = (seg.sound ?? []).filter((c) => c.lines !== undefined);
    expect(lineCues.map((c) => c.lines)).toEqual(['7-黄叛-活不成', '7-刘心忠-速报城主']);
    expect(lineCues[0]!.sec).toBeCloseTo(pit.huangLineSec, 6);
    expect(lineCues[1]!.sec).toBeCloseTo(pit.liuLineSec, 6);

    const [leftPage, rightPage] = choreo.bookPages;
    const fullText = [...leftPage.lines, ...rightPage.lines].join('');
    // 严格守住第 5 条信息边界：零宝藏、零古卷、零看守
    expect(fullText).not.toContain('宝藏');
    expect(fullText).not.toContain('古卷');
    expect(fullText).not.toContain('看守');
    // 精准对齐 7-起疑 thiefLine = 2
    expect(rightPage.lines[2]).toBe('未见尸首，贼人多半已死。');
    // 镜 2 末句实止（5.05s）+ 0.40s 字幕延尾必须在切进镜 3（pitShot2End = 10.95s）前收完，杜绝室内残留字幕
    expect(pit.liuLineSec + 5.05 + 0.4).toBeLessThan(pit.pitShot2End);
  });

  it('镜 1–2 刘心忠与黄叛滑刹全路径稳站平整灰砖且远离所有 11364 压斜石块 ≥ 0.8m', () => {
    const plan = buildRoughShaftPlan();
    const c = shaftCellCenter();
    const entries = plan.rimGridEntries.map((e) => ({
      at: [e.dx, e.layer === 0 ? 9 : 8, -e.dy] as [number, number, number],
      state: e.state,
    }));
    const pressed = planPressedBlocks(
      { grid: blockGridOf(entries), origin: [0.5, -0.5, 0.5], biome: 'minecraft:plains' },
      [
        roughShaftPressedImpact(3.36, [0, 0, ROUGH_SHAFT_SPEC.groundTopZ], 63601, {
          excludeCells: plan.rimExcludedCells.map(([dx, dy]) => [dx, 9, -dy]),
          extraSurfaceCracks: plan.rimExtraCracks.map(({ dx, dy, stage }) => ({ game: [dx, 9, -dy], stage })),
        }),
      ],
    );

    for (const who of ['刘', '黄'] as const) {
      for (const t of [1.65, 1.9, 2.5, 5.0, 9.0]) {
        const pose = pit.leaperPose(who, t)!;
        const dx = pose.loc[0] - c[0];
        const dy = pose.loc[1] - c[1];
        expect(pose.loc[2]).toBeCloseTo(c[2], 4);
        for (const piece of pressed.pieces) {
          if (piece.isWedge) continue;
          const edgeDist = Math.hypot(dx - piece.finalPos[0], dy - piece.finalPos[1]) - 0.5;
          expect(edgeDist).toBeGreaterThanOrEqual(0.8);
        }
      }
    }
  });
});
