// B5 工班纯逻辑单测：验证 6-二人登场 方案 A 城墙跃出 + 6-追进竖井 立体跑酷锚点对齐、零穿模、B4 卫兵承托与 C2 丝滑运镜红线。
import { describe, expect, it } from 'vitest';
import { borderTownPos } from '../../../../地点/主世界/主世界116.ts';
import { buildMechLandmarks, PARKOUR_LANDMARK_ANCHORS } from '../../../../地点/边城/布局/地标动力.ts';
import { buildMechWalls } from '../../../../地点/边城/布局/城墙.ts';
import { buildRoughShaftPlan, roughShaftPressedImpact, ROUGH_SHAFT_SPEC } from '../../../../地点/边城/布局/竖井几何.ts';
import { blockGridOf } from '@engine/voxel/方块格.ts';
import { mod } from '@engine/core/数学.ts';
import { planPressedBlocks } from '@库/特效/受压方块计划.ts';
import { sightDir } from '@engine/core/机位.ts';
import {
  camPose,
  cues,
  guardPoseAt,
  guardPositions,
  huangPanState,
  huangZipHandWorldAt,
  lastSec,
  liuXinzhongState,
  PARKOUR_BEATS,
  rightHandOffset,
  toSec,
} from '../编排.ts';

const toLocal = (w: readonly number[]): [number, number, number] => [
  w[0]! - borderTownPos[0],
  w[1]! - borderTownPos[1],
  w[2]! - borderTownPos[2],
];

describe('边城 B5 跑酷动作、锚点对齐与 C2 运镜约束', () => {
  it('6-二人登场 方案 A：废除跳水池跳切，末 2 秒双人从城墙内沿跃出且零穿墙', () => {
    expect(cues.cutToPit).toBeCloseTo(8.0, 6);
    expect(cues.jumpCut).toBe(cues.cutToPit);
    expect(cues.splashShot).toBe(cues.cutToPit);

    // 城墙前半段站位与旧版一致
    const hStart = toLocal(huangPanState(0).pose.loc);
    const lStart = toLocal(liuXinzhongState(0).pose.loc);
    expect(hStart[2]).toBeCloseTo(28.5, 4);
    expect(lStart[2]).toBeCloseTo(28.5, 4);

    // 末帧双人已跃离城墙俯冲至东运河/铜瓦挑台上空
    const hEnd = toLocal(huangPanState(cues.cutToPit - 1 / 60).pose.loc);
    const lEnd = toLocal(liuXinzhongState(cues.cutToPit - 1 / 60).pose.loc);
    expect(hEnd[1]).toBeLessThan(188);
    expect(hEnd[2]).toBeLessThan(25);
    expect(lEnd[1]).toBeLessThan(180);
    expect(lEnd[2]).toBeLessThan(18);
  });

  it('6-追进竖井 锚点对齐：铜瓦挑台、两跨滑索右手抓链、大水车轮顶与龙门蹬跳台严格贴合', () => {
    const t0 = cues.cutToPit;

    // 1. 黄叛落踏北工坊氧化铜瓦挑台（实心顶面 z = 15.5）
    const hCopper = toLocal(huangPanState(t0 + PARKOUR_BEATS.huangCopperLand + 0.02).pose.loc);
    expect(hCopper[2]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.firstCopperRoof[2], 3);
    expect(hCopper[0]).toBeGreaterThanOrEqual(18);
    expect(hCopper[0]).toBeLessThanOrEqual(21);
    expect(hCopper[1]).toBeGreaterThanOrEqual(176);
    expect(hCopper[1]).toBeLessThanOrEqual(178);

    // 2. 黄叛两跨 Create 6.0 铁链滑索期间右手精准锁死西股铁链下沿（误差 < 0.05m）
    for (const u of [0.6, 0.72, 0.8, 1.05, 1.18, 1.28]) {
      const t = t0 + u;
      const pose = huangPanState(t).pose;
      const off = rightHandOffset(pose, 1.875);
      const hand: [number, number, number] = [pose.loc[0]! + off[0], pose.loc[1]! + off[1], pose.loc[2]! + off[2]];
      const chain = huangZipHandWorldAt(t);
      expect(chain).not.toBeNull();
      const err = Math.hypot(hand[0] - chain![0], hand[1] - chain![1], hand[2] - (chain![2] - 0.04));
      expect(err).toBeLessThan(0.001);
    }

    // 3. 刘心忠精准踩上第 3 座核心 5m 大水车轮顶 waterwheelRimPad [15.5, 130.5, 6.94]
    const lWheel3 = toLocal(liuXinzhongState(t0 + PARKOUR_BEATS.liuWheel3Hit + 0.03).pose.loc);
    expect(lWheel3[0]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[0], 3);
    expect(lWheel3[1]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[1], 3);
    expect(lWheel3[2]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.waterwheelRimPad[2], 3);

    // 4. 双人先后落踏井北龙门南挑实心工业铁台 gantryLaunch（x∈[3,6], y∈[112,114], z=11.2）
    const lGantry = toLocal(liuXinzhongState(t0 + PARKOUR_BEATS.liuGantryLand + 0.04).pose.loc);
    const hGantry = toLocal(huangPanState(t0 + PARKOUR_BEATS.huangGantryLand + 0.06).pose.loc);
    expect(lGantry[2]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.gantryLaunch[2], 3);
    expect(hGantry[2]).toBeCloseTo(PARKOUR_LANDMARK_ANCHORS.gantryLaunch[2], 3);
    expect(lGantry[0]).toBeGreaterThanOrEqual(3);
    expect(hGantry[0]).toBeLessThanOrEqual(6);

    // 5. 双人扎入粗糙竖井核心净空 r <= 2.05m
    const [sx, sy] = PARKOUR_LANDMARK_ANCHORS.shaftCenter;
    const lCross = toLocal(liuXinzhongState(t0 + PARKOUR_BEATS.liuShaftCross).pose.loc);
    const hCross = toLocal(huangPanState(t0 + PARKOUR_BEATS.huangShaftCross).pose.loc);
    expect(Math.hypot(lCross[0] - sx, lCross[1] - sy)).toBeLessThan(1.5);
    expect(Math.hypot(hCross[0] - sx, hCross[1] - sy)).toBeLessThan(1.5);
  });

  it('全段 60fps 零穿 B1/B2 实心体、相机严守主街净空走廊（防合 B3 穿楼）且满足第 1 条丝滑运镜红线', () => {
    const land = buildMechLandmarks();
    const walls = buildMechWalls();
    const boxes: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[] = [];
    for (const part of [land, walls]) {
      for (const c of part.cuboids) boxes.push({ x0: c[0], x1: c[0] + c[3], y0: c[1], y1: c[1] + c[4], z0: c[2], z1: c[2] + c[5] });
      for (const m of part.models) {
        if (m.part === '吊灯笼' || m.part === '立灯笼' || m.part === '铁栏杆') continue;
        boxes.push({ x0: m.x, x1: m.x + 1, y0: m.y, y1: m.y + 1, z0: m.z, z1: m.z + 1 });
      }
    }
    const hitsAny = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
      boxes.some((b) => b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1);

    const dt = 1 / 60;
    const dirs: [number, number, number][] = [];
    const positions: [number, number, number][] = [];

    for (let f = 0; f <= 269; f++) {
      const t = toSec('6-3-10', f * dt);
      const cam = camPose(t);
      const camL = toLocal(cam.pos);
      // 严守主干大街开阔走廊 x ∈ [-10, 12]，合入 B3 后 100% 零穿楼
      expect(camL[0]).toBeGreaterThan(-10.5);
      expect(camL[0]).toBeLessThan(12);
      expect(hitsAny(camL[0] - 0.35, camL[0] + 0.35, camL[1] - 0.35, camL[1] + 0.35, camL[2] - 0.35, camL[2] + 0.35)).toBe(false);

      const hp = huangPanState(t);
      if (hp.present) {
        const p = toLocal(hp.pose.loc);
        if (p[2] > 0.6) expect(hitsAny(p[0] - 0.22, p[0] + 0.22, p[1] - 0.22, p[1] + 0.22, p[2] + 0.25, p[2] + 1.65)).toBe(false);
      }
      const lp = liuXinzhongState(t);
      if (lp.present) {
        const p = toLocal(lp.pose.loc);
        if (p[2] > 0.6) expect(hitsAny(p[0] - 0.22, p[0] + 0.22, p[1] - 0.22, p[1] + 0.22, p[2] + 0.25, p[2] + 1.75)).toBe(false);
      }
      dirs.push(sightDir(cam));
      positions.push(cam.pos);
    }

    let maxAlpha = 0;
    let maxTurn = 0;
    for (let i = 1; i < dirs.length - 1; i++) {
      const d0 = dirs[i - 1]!;
      const d1 = dirs[i]!;
      const d2 = dirs[i + 1]!;
      const dd = Math.hypot(d2[0] - 2 * d1[0] + d0[0], d2[1] - 2 * d1[1] + d0[1], d2[2] - 2 * d1[2] + d0[2]);
      maxAlpha = Math.max(maxAlpha, ((dd * 180) / Math.PI) / (dt * dt));

      const v0 = [positions[i]![0] - positions[i - 1]![0], positions[i]![1] - positions[i - 1]![1], positions[i]![2] - positions[i - 1]![2]];
      const v1 = [positions[i + 1]![0] - positions[i]![0], positions[i + 1]![1] - positions[i]![1], positions[i + 1]![2] - positions[i]![2]];
      const s0 = Math.hypot(...v0);
      const s1 = Math.hypot(...v1);
      if (s0 > 0.01 && s1 > 0.01) {
        const cos = Math.max(-1, Math.min(1, (v0[0]! * v1[0]! + v0[1]! * v1[1]! + v0[2]! * v1[2]!) / (s0 * s1)));
        maxTurn = Math.max(maxTurn, (Math.acos(cos) * 180) / Math.PI);
      }
    }
    expect(maxAlpha).toBeLessThan(220);
    expect(maxTurn).toBeLessThan(3.0);
  });

  it('全段 60fps 零穿滑索动态纸箱包裹盒（含 Span 1/2 进出与跨中继链轮全线留足安全净距）', () => {
    const land = buildMechLandmarks();
    const dt = 1 / 60;
    const margin = 0.12;
    for (let f = 0; f <= 269; f++) {
      const sec = f * dt;
      const t = toSec('6-3-10', sec);
      const actors = [huangPanState(t), liuXinzhongState(t)]
        .filter((a) => a.present)
        .map((a) => toLocal(a.pose.loc));

      for (const spec of land.zipLines) {
        if (!spec.packages || spec.packages.length === 0) continue;
        const ax = spec.from[0] + 0.5;
        const ay = spec.from[1] + 0.5;
        const az = spec.from[2] + 0.5;
        const dx = spec.to[0] - spec.from[0];
        const dy = spec.to[1] - spec.from[1];
        const dz = spec.to[2] - spec.from[2];
        const horiz = Math.hypot(dx, dy);
        const length = Math.hypot(dx, dy, dz);
        const perpX = horiz > 1e-4 ? -dy / horiz : 1;
        const perpY = horiz > 1e-4 ? dx / horiz : 0;
        const sag = spec.sag ?? 0.35;
        const speedMps = 2 * Math.PI * (spec.rpm / 60) * (spec.wheelRadius ?? 0.95);
        const cycleDist = length * 2;
        for (const pkg of spec.packages) {
          const rawDist = mod(pkg.offset * cycleDist + speedMps * sec, cycleDist);
          const forward = rawDist <= length;
          const u = forward ? rawDist / length : 2 - rawDist / length;
          const side = forward ? 1 : -1;
          const px = ax + dx * u + perpX * 0.72 * side;
          const py = ay + dy * u + perpY * 0.72 * side;
          const pz = az + dz * u - 4 * sag * u * (1 - u) - (pkg.dropZ ?? 0.9);
          const half = 0.5 * (pkg.scale ?? 0.72) + margin;
          for (const p of actors) {
            const hitX = p[0] + 0.28 > px - half && p[0] - 0.28 < px + half;
            const hitY = p[1] + 0.28 > py - half && p[1] - 0.28 < py + half;
            const hitZ = p[2] + 1.78 > pz - half && p[2] < pz + half;
            expect(hitX && hitY && hitZ).toBe(false);
          }
        }
      }
    }
  });

  it('9 名卫兵在末帧全部稳站平整街面、远离所有 11364 压斜块 ≥ 0.6m 且零贴身重叠', () => {
    const shaft = buildRoughShaftPlan();
    const [sx, sy] = PARKOUR_LANDMARK_ANCHORS.shaftCenter;
    const entries = shaft.rimGridEntries.map((e) => ({
      at: [e.dx, e.layer === 0 ? 9 : 8, -e.dy] as [number, number, number],
      state: e.state,
    }));
    const grid = blockGridOf(entries);
    const pressed = planPressedBlocks(
      { grid, origin: [0.5, -0.5, 0.5], biome: 'minecraft:plains' },
      [
        roughShaftPressedImpact(3.36, [0, 0, ROUGH_SHAFT_SPEC.groundTopZ], 63601, {
          excludeCells: shaft.rimExcludedCells.map(([dx, dy]) => [dx, 9, -dy]),
          extraSurfaceCracks: shaft.rimExtraCracks.map(({ dx, dy, stage }) => ({ game: [dx, 9, -dy], stage })),
        }),
      ],
    );

    const stops: [number, number][] = [];
    for (let i = 0; i < guardPositions.length; i++) {
      const g = guardPoseAt(lastSec, i);
      expect(g.stride).toBe(0);
      const dx = g.pos[0] - sx;
      const dy = g.pos[1] - sy;
      stops.push([dx, dy]);
      const ix = Math.round(dx) + 11;
      const iy = Math.round(dy) + 11;
      const h = shaft.pitSurface.depthGrid[ix]?.[iy];
      // 全员稳站平整街面（h === 0，z === 0.5），绝不踩入低洼深坑
      expect(h).toBe(0);
      expect(g.pos[2]).toBeCloseTo(0.5, 4);
      // 距离每一块 11364 压斜方块边缘至少 0.6m
      for (const piece of pressed.pieces) {
        if (piece.isWedge) continue;
        const edgeDist = Math.hypot(dx - piece.finalPos[0], dy - piece.finalPos[1]) - 0.5;
        expect(edgeDist).toBeGreaterThanOrEqual(0.6);
      }
    }
    // 任意两名卫兵平面间距 ≥ 2.0m，彻底消除 Guard 5/7 重叠
    for (let i = 0; i < stops.length; i++) {
      for (let j = i + 1; j < stops.length; j++) {
        const d = Math.hypot(stops[i]![0] - stops[j]![0], stops[i]![1] - stops[j]![1]);
        expect(d).toBeGreaterThanOrEqual(2.0);
      }
    }
  });
});
