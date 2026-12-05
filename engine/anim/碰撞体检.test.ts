import { describe, expect, it } from 'vitest';
import type { Cam } from '../core/机位.ts';
import type { V3 } from '../core/坐标.ts';
import { FULL_CELL, aabbBox, boxPoint, type CellShapes, type SolidBox } from '../core/体素碰撞.ts';
import {
  auditBladeStrikes,
  auditCollisions,
  lineSolidDistance,
  markOffset,
  pointBoxDistance,
  pointSegmentDistance,
  projectPoint,
  screenGap,
  segmentBoxDepth,
  segmentBoxDistance,
  segmentSegmentDistance,
  viewOf,
  type AuditActor,
  type AuditFrame,
  type BladeLine,
  type BladeStrike,
} from './碰撞体检.ts';

// 场景坐标（Z 朝上）：k = −1 一层地板；x 10～12 一堵三格厚、四格高的墙（k 0～3）；范围 x、y −60～60
const world: CellShapes = (i, j, k) => {
  if (i < -60 || i > 60 || j < -60 || j > 60) return null;
  if (k === -1) return FULL_CELL;
  if (i >= 10 && i <= 12 && k >= 0 && k <= 3) return FULL_CELL;
  return null;
};
const person = (feet: V3, standing = true): AuditActor => ({
  who: '甲',
  parts: [{ name: '身', box: aabbBox([feet[0] - 0.3, feet[1] - 0.3, feet[2]], [feet[0] + 0.3, feet[1] + 0.3, feet[2] + 1.8]) }],
  ...(standing ? { standing: { feet, halfWidth: 0.3 } } : {}),
  chest: [feet[0], feet[1], feet[2] + 1.3],
  head: [feet[0], feet[1], feet[2] + 1.7],
});
const side: Cam = { pos: [5, -8, 1.6], tgt: [5, 0, 1.2], lens: 24 };
const frame = (n: number, actor: AuditActor, cam: Cam = side, shot = '甲'): AuditFrame => ({ frame: n, shot, cam: { ...cam, tgt: cam.tgt }, world, actors: [actor] });
const opts = { fps: 60, aspect: 16 / 9 };

describe('碰撞体检', () => {
  it('撞了没碎：快着贴上墙没碎的记一条；碎了的、慢的、脚踩地面的不记', () => {
    const fast: V3 = [20, 0, 0];
    // 人身子前沿离墙面 0.05（贴上），跑 20 格/秒
    const runner = (feet: V3, v: V3, legs = false): AuditActor => ({
      ...person(feet, true),
      parts: [
        { name: '右腿', box: aabbBox([feet[0] - 0.1, feet[1] - 0.1, feet[2]], [feet[0] + 0.1, feet[1] + 0.1, feet[2] + 0.75]) },
        ...(legs ? [] : [{ name: '身子', box: aabbBox([feet[0] - 0.3, feet[1] - 0.3, feet[2] + 0.75], [feet[0] + 0.3, feet[1] + 0.3, feet[2] + 1.8]) }]),
      ],
      velocity: v,
    });
    const impact = (near: 'recent' | 'earlier' | null) => ({ brokeNear: () => near, blockName: () => 'minecraft:deepslate_bricks' });
    const at = (n: number, a: AuditActor, near: 'recent' | 'earlier' | null) => ({ ...frame(n, a, { pos: [6, -8, 1.6], tgt: [9, 0, 1.2], lens: 24 }), impact: impact(near) });
    const hit = auditCollisions([at(0, runner([9.65, 0, 0], fast), null)], opts).findings.filter((f) => f.kind === '撞了没碎');
    expect(hit).toHaveLength(1);
    expect(hit[0]).toMatchObject({ who: '甲', worst: expect.closeTo(20), unit: '格/秒' });
    expect(hit[0]!.cells.every((c) => c[0] === 10)).toBe(true);
    // 墙 3 格厚：撞不穿，建议撞出坑
    expect(hit[0]!.hint).toContain('撞出一个坑');
    // 这一下附近碎了、走得慢、只有腿踩着地板跑：都不算
    expect(auditCollisions([at(0, runner([9.65, 0, 0], fast), 'recent')], opts).findings.filter((f) => f.kind === '撞了没碎')).toEqual([]);
    expect(auditCollisions([at(0, runner([9.65, 0, 0], [3, 0, 0]), null)], opts).findings.filter((f) => f.kind === '撞了没碎')).toEqual([]);
    expect(auditCollisions([at(0, runner([5, 0, 0], fast, true), null)], opts).findings.filter((f) => f.kind === '撞了没碎')).toEqual([]);
    // 正往外离开墙的不算
    expect(auditCollisions([at(0, runner([9.65, 0, 0], [-20, 0, 0]), null)], opts).findings.filter((f) => f.kind === '撞了没碎')).toEqual([]);
  });

  it('走进墙里：连着的帧并成一条，报最深', () => {
    // 第 10 帧起前沿贴着墙面（9.7 + 0.3 = 10，不算），之后每帧往里 0.03：第 13 帧 0.09 不报，第 14 帧 0.12 起报
    const frames = Array.from({ length: 20 }, (_, n) => frame(n, person([n < 10 ? 5 : 9.7 + (n - 10) * 0.03, 0, 0]), { pos: [6, -8, 1.6], tgt: [9, 0, 1.2], lens: 24 }));
    const r = auditCollisions(frames, opts);
    const clip = r.findings.filter((f) => f.kind === '穿模');
    expect(clip).toHaveLength(1);
    expect(clip[0]!.first).toBe(14);
    expect(clip[0]!.last).toBe(19);
    expect(clip[0]!.frames).toBe(6);
    expect(clip[0]!.worst).toBeCloseTo(0.27);
    expect(clip[0]!.seen).toBe(6);
    expect(clip[0]!.cells.every((c) => c[0] === 10)).toBe(true);
    expect(r.subjects).toEqual([{ shot: '甲', first: 0, last: 19, who: '甲' }]);
  });

  it('站着的脚底悬空、陷地；腾空的不查脚；记在不在画里', () => {
    // 第 10 帧陷地的人在镜头背后
    const frames = [frame(0, person([5, 0, 0])), frame(1, person([5, 0, 0.3])), frame(2, person([5, 0, -0.35])), frame(3, person([5, 0, 2], false)), frame(10, person([5, -12, -0.35]))];
    const r = auditCollisions(frames, opts);
    expect(r.findings.find((f) => f.kind === '悬空')).toMatchObject({ first: 1, last: 1, worst: expect.closeTo(0.3), seen: 1 });
    expect(r.findings.filter((f) => f.kind === '陷地')).toMatchObject([{ first: 2, last: 2, worst: expect.closeTo(0.35), seen: 1 }, { first: 10, seen: 0 }]);
    // 陷地 0.35 的那一帧身子也插进地板 0.35
    expect(r.findings.find((f) => f.kind === '穿模')).toMatchObject({ first: 2, last: 2 });
    expect(r.findings.filter((f) => f.first === 3)).toEqual([]);
  });

  it('镜头在墙里、贴着墙；主体被墙挡住、前景挡屏', () => {
    const who = person([5, 0, 0]);
    const frames = [
      frame(0, who, { pos: [10.5, 0, 1.6], tgt: [5, 0, 1.2], lens: 24 }, '墙里'),
      // 背贴着墙（墙在镜头后面 0.1 米）看人：墙不在视锥里，不算贴墙
      frame(1, who, { pos: [9.9, 0, 1.6], tgt: [5, 0, 1.2], lens: 24 }, '背墙'),
      // 脸冲着墙：墙面在镜头前 0.2 米，近裁面前 0.15 米
      frame(2, who, { pos: [9.8, 0, 1.6], tgt: [20, 0, 1.6], lens: 24 }, '面墙'),
      // 墙东边隔着三格厚的墙看他
      frame(3, who, { pos: [14, 0, 1.6], tgt: [5, 0, 1.2], lens: 24 }, '隔墙'),
    ];
    const r = auditCollisions(frames, opts);
    expect(r.findings.find((f) => f.kind === '镜头入墙')).toMatchObject({ first: 0, worst: expect.closeTo(0.5) });
    expect(r.findings.filter((f) => f.kind === '镜头贴墙')).toMatchObject([{ shot: '面墙', worst: expect.closeTo(0.15), unit: '米' }]);
    // 墙里的镜头看得穿自己所在的这片墙：看得见人，不算被挡、挡屏
    expect(r.findings.filter((f) => f.kind === '主体被挡').map((f) => f.shot)).toEqual(['隔墙']);
    expect(r.findings.find((f) => f.kind === '主体被挡')!.worst).toBeCloseTo(1);
    expect(r.findings.filter((f) => f.kind === '前景挡屏').map((f) => f.shot).sort()).toEqual(['隔墙', '面墙'].sort());
  });

  it('镜头在墙里：出了这片墙再碰到的才算挡；看得穿的（sight 里没有的）不挡', () => {
    // 镜头在 x 10～12 的墙里，人在西边 x −5，中间 x 0 那一格有根柱子（只在 y 20 那一列）
    const pillar: CellShapes = (i, j, k) => (k === -1 || (i >= 10 && i <= 12 && k >= 0 && k <= 3) || (i === 0 && j === 20 && k >= 0 && k <= 3) ? FULL_CELL : null);
    const cam: Cam = { pos: [10.5, 20.5, 1.6], tgt: [-5, 20.5, 1.2], lens: 24 };
    const at = (sight?: CellShapes) => auditCollisions([{ frame: 0, shot: '墙里', cam, world: pillar, ...(sight ? { sight } : {}), actors: [person([-5, 20.5, 0])] }], opts).findings;
    expect(at().find((f) => f.kind === '主体被挡')).toMatchObject({ worst: expect.closeTo(9.5, 1) });
    // 柱子换成看得穿的（栅栏）：挡视线的形状里没有它
    expect(at(world).filter((f) => f.kind === '主体被挡')).toEqual([]);
  });

  it('前景只算镜头到主体的前一半：挨着远处主体的墙不算', () => {
    // 一整面墙（y = wallY 那一层），人在 20 米外
    const wallAt = (wallY: number): CellShapes => (i, j, k) => (j === wallY && Math.abs(i) <= 20 && Math.abs(k) <= 10 ? FULL_CELL : null);
    const cam: Cam = { pos: [0, -10, 1.6], tgt: [0, 10, 1.2], lens: 24 };
    const share = (wallY: number) => auditCollisions([{ frame: 0, shot: '远', cam, world: wallAt(wallY), actors: [person([0, 10, 0], false)] }], opts).findings.filter((f) => f.kind === '前景挡屏');
    expect(share(6)).toEqual([]);
    expect(share(-6)).toMatchObject([{ worst: expect.closeTo(100) }]);
  });

  it('主体太小、出画；看点附近没人就不认主体', () => {
    const who = person([5, 0, 0]);
    const frames = [
      frame(0, who, { pos: [5, -80, 1.6], tgt: [5, 0, 1.2], lens: 24 }, '远'),
      frame(1, who, { pos: [5, -8, 1.6], tgt: [5, 0, 1.2], lens: 24 }, '甩'),
      frame(2, who, { pos: [5, -8, 1.6], tgt: [5, 0, 1.2], lens: 24, roll: 0 }, '甩'),
      frame(3, who, { pos: [-20, -8, 1.6], tgt: [-30, 0, 1.2], lens: 24 }, '空'),
      // 脸部特写：胸口在画框下面，头在画里，不算出画
      frame(4, who, { pos: [5, -1, 1.7], tgt: [5, 0, 1.7], lens: 50 }, '特写'),
    ];
    // 第 2 帧镜头转开（看点不动、人挪到身后）
    frames[2] = { ...frames[2]!, actors: [person([5, -12, 0])] };
    const r = auditCollisions(frames, opts);
    expect(r.findings.find((f) => f.kind === '主体太小')).toMatchObject({ shot: '远', level: '提示' });
    expect(r.findings.find((f) => f.kind === '主体太小')!.worst).toBeLessThan(6);
    expect(r.findings.filter((f) => f.kind === '主体出画')).toMatchObject([{ shot: '甩', first: 2 }]);
    expect(r.subjects.find((s) => s.shot === '空')!.who).toBeNull();
  });

  it('范围外的不查，报提示', () => {
    const r = auditCollisions([{ ...frame(0, person([5, 0, 0])), covered: (p) => p[2] < 1 }], opts);
    expect(r.findings.map((f) => [f.kind, f.who])).toEqual([['范围外', '甲'], ['范围外', '镜头']]);
  });

  it('投影：看点在画面正中，往上的点 y 为正', () => {
    const v = viewOf({ pos: [0, -10, 0], tgt: [0, 0, 0], lens: 18 }, 16 / 9);
    expect(projectPoint(v, [0, 0, 0])).toEqual([0, 0, 10]);
    const up = projectPoint(v, [0, 0, 1])!;
    expect(up[1]).toBeGreaterThan(0);
    // 焦距 18：水平半视角 45°，10 米外 x = 10 正好在画面右边
    expect(projectPoint(v, [10, 0, 0])![0]).toBeCloseTo(1);
    expect(projectPoint(v, [0, -20, 0])).toBeNull();
    // roll 180：画面倒过来
    expect(projectPoint(viewOf({ pos: [0, -10, 0], tgt: [0, 0, 0], lens: 18, roll: 180 }, 16 / 9), [0, 0, 1])![1]).toBeLessThan(0);
  });
});

// ---------- 刀：几何和每一下 ----------
const lcg = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const lerp3 = (a: readonly number[], b: readonly number[], t: number): V3 => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as V3;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
/** 随机的斜方盒（平行六面体，棱不互相垂直），边长 0.2～1.2 */
const randomBox = (r: () => number): SolidBox => {
  const v = (k: number): V3 => [(r() * 2 - 1) * k, (r() * 2 - 1) * k, (r() * 2 - 1) * k];
  const edges = [0, 1, 2].map((i) => {
    const e: V3 = [0, 0, 0];
    e[i] = 0.2 + r();
    return [0, 1, 2].map((k) => e[k]! + v(0.25)[k]!) as V3;
  }) as unknown as readonly [V3, V3, V3];
  return { origin: v(1), edges };
};
/** 方盒表面密铺的点（暴力参照：点到盒的距离 = 到表面最近的点） */
const surface = (b: SolidBox, n = 48): V3[] => {
  const out: V3[] = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const [u, v] = [i / n, j / n];
      out.push(boxPoint(b, 0, u, v), boxPoint(b, 1, u, v), boxPoint(b, u, 0, v), boxPoint(b, u, 1, v), boxPoint(b, u, v, 0), boxPoint(b, u, v, 1));
    }
  return out;
};
/** 点在不在盒里（按三个系数：解 origin + Σ cᵢ·edgeᵢ = p） */
const inside = (b: SolidBox, p: readonly number[]) => {
  const [a, c, e] = b.edges;
  const d = [0, 1, 2].map((i) => p[i]! - b.origin[i]!);
  const det = (x: readonly number[], y: readonly number[], z: readonly number[]) => x[0]! * (y[1]! * z[2]! - y[2]! * z[1]!) - y[0]! * (x[1]! * z[2]! - x[2]! * z[1]!) + z[0]! * (x[1]! * y[2]! - x[2]! * y[1]!);
  const D = det(a, c, e);
  const k = [det(d, c, e) / D, det(a, d, e) / D, det(a, c, d) / D];
  return k.every((x) => x >= 0 && x <= 1);
};

describe('刀的几何', () => {
  it('点到线段、线段到线段：和沿线密取点的暴力结果一样', () => {
    expect(pointSegmentDistance([0, 1, 0], [-1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(pointSegmentDistance([3, 0, 0], [-1, 0, 0], [1, 0, 0])).toBeCloseTo(2);
    // 平行、交叉、退化成点
    expect(segmentSegmentDistance([0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0])).toBeCloseTo(1);
    expect(segmentSegmentDistance([-1, 0, 0], [1, 0, 0], [0, -1, 0.5], [0, 1, 0.5])).toBeCloseTo(0.5);
    expect(segmentSegmentDistance([0, 0, 0], [0, 0, 0], [2, 0, 0], [2, 0, 0])).toBeCloseTo(2);
    const r = lcg(3);
    const pt = (): V3 => [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2];
    for (let n = 0; n < 200; n++) {
      const [a, b, c, d] = [pt(), pt(), pt(), pt()];
      let brute = Infinity;
      for (let i = 0; i <= 200; i++) brute = Math.min(brute, pointSegmentDistance(lerp3(a, b, i / 200), c, d));
      const got = segmentSegmentDistance(a, b, c, d);
      expect(got).toBeLessThanOrEqual(brute + 1e-9);
      expect(got).toBeGreaterThan(brute - 0.03);
    }
  });

  it('点到斜方盒的距离：在里面是 0，在外面和表面密铺的最近点一样', () => {
    const r = lcg(11);
    for (let n = 0; n < 40; n++) {
      const box = randomBox(r);
      const pts = surface(box);
      for (let k = 0; k < 6; k++) {
        const p: V3 = [r() * 5 - 2.5, r() * 5 - 2.5, r() * 5 - 2.5];
        const got = pointBoxDistance(p, box);
        if (inside(box, p)) expect(got).toBeLessThan(1e-9);
        else {
          const brute = Math.min(...pts.map((q) => dist(p, q)));
          expect(got).toBeLessThanOrEqual(brute + 1e-9);
          expect(got).toBeGreaterThan(brute - 0.03);
        }
      }
    }
  });

  it('线段插进斜方盒多深：段上各点到表面最近距离的最大值；没碰上是 0，此时线段到盒的距离和暴力的一样', () => {
    // 轴对齐 2×1×0.4 的盒，竖着穿过正中：最深 0.2（离上下面）
    const slab = aabbBox([-1, -0.5, -0.2], [1, 0.5, 0.2]);
    expect(segmentBoxDepth([0, 0, -1], [0, 0, 1], slab).depth).toBeCloseTo(0.2);
    expect(segmentBoxDepth([0, 0, -1], [0, 0, 1], slab).at[2]).toBeCloseTo(0, 5);
    // 横着从 x 中线穿过：最深 0.2（还是离上下面最近）
    expect(segmentBoxDepth([-3, 0, 0], [3, 0, 0], slab).depth).toBeCloseTo(0.2);
    // 擦着上面过、在外面
    expect(segmentBoxDepth([-3, 0, 0.3], [3, 0, 0.3], slab).depth).toBe(0);
    expect(segmentBoxDistance([-3, 0, 0.3], [3, 0, 0.3], slab)).toBeCloseTo(0.1);
    const r = lcg(29);
    for (let n = 0; n < 40; n++) {
      const box = randomBox(r);
      const pts = surface(box, 32);
      const a: V3 = [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2];
      const b: V3 = [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2];
      const samples = Array.from({ length: 121 }, (_, i) => lerp3(a, b, i / 120));
      const { depth } = segmentBoxDepth(a, b, box);
      const inner = samples.filter((p) => inside(box, p));
      if (inner.length) {
        const brute = Math.max(...inner.map((p) => Math.min(...pts.map((q) => dist(p, q)))));
        expect(depth).toBeGreaterThan(brute - 0.03);
        expect(segmentBoxDistance(a, b, box)).toBe(0);
      } else {
        expect(depth).toBeLessThan(0.02);
        const brute = Math.min(...samples.map((p) => Math.min(...pts.map((q) => dist(p, q)))));
        const got = segmentBoxDistance(a, b, box);
        expect(got).toBeLessThanOrEqual(brute + 1e-6);
        expect(got).toBeGreaterThan(brute - 0.05);
      }
    }
  });

  it('画面上差多少像素：顺着视线差开的是 0（这一镜看不出），横着差开的按画面高 2160 折像素', () => {
    // 焦距 18 水平半视角 45°，16:9：一格在 10 米外是 1920 / 10 像素
    const v = viewOf({ pos: [0, -10, 0], tgt: [0, 0, 0], lens: 18 }, 16 / 9);
    const box = [{ name: '身', box: aabbBox([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]) }];
    expect(lineSolidDistance([[-0.2, -2, 0], [0.2, -2, 0]], box[0]!)).toBeCloseTo(1.5);
    expect(screenGap(v, [[-0.2, -2, 0], [0.2, -2, 0]], box)).toBe(0);
    // 盒的右轮廓是近面的角（x 0.5、深 9.5），刀在 x 1.5、深 10
    expect(screenGap(v, [[1.5, 0, -0.2], [1.5, 0, 0.2]], box)).toBeCloseTo(1920 * (1.5 / 10 - 0.5 / 9.5), 3);
    // 带半径的球：近的那头的深度折半径
    expect(screenGap(v, [[1.5, 0, -0.2], [1.5, 0, 0.2]], [{ name: '炮', seg: [[0, 0, 0], [0, 0, 0]], radius: 0.5 }])).toBeCloseTo(1920 * (1.5 - 0.5) / 10, 3);
    expect(screenGap(v, [[0, -20, 0], [0, -15, 0]], box)).toBeNull();
  });

  it('刀身到带半径的线段（箭、杖、炮）：中心线距离减半径，碰上是 0', () => {
    const blade: BladeLine = [[0, 0, 0], [1, 0, 0]];
    expect(lineSolidDistance(blade, { name: '炮', seg: [[0.5, 0, 1], [0.5, 0, 1]], radius: 0.3 })).toBeCloseTo(0.7);
    expect(lineSolidDistance(blade, { name: '箭', seg: [[0.5, -1, 0.05], [0.5, 1, 0.05]], radius: 0.05 })).toBe(0);
  });

  it('打出来的东西离刀：touch 取最近、along 取最远、cover 看刀身离那条线；给了 from 就跟那几点比', () => {
    const blade: BladeLine = [[0, 0, 0], [1, 0, 0]];
    expect(markOffset({ what: '火花', points: [[0.5, 0.3, 0]] }, blade)).toBeCloseTo(0.3);
    // 照刀刃画的一溜：一头贴着刀、一头偏出去 0.5
    expect(markOffset({ what: '刀刃火花', points: [[0, 0, 0], [1, 0.5, 0]], fit: 'along' }, blade)).toBeCloseTo(0.5);
    // 斩击弧弧头那条半径从刀根顺着刀身出去：刀身都在线上；半径转 90° 横过来：刀尖离线 1
    expect(markOffset({ what: '弧头', points: [[0, 0, 0], [1.3, 0, 0]], fit: 'cover' }, blade)).toBeCloseTo(0);
    expect(markOffset({ what: '弧头', points: [[0, 0, 0], [0, 1.3, 0]], fit: 'cover' }, blade)).toBeCloseTo(1);
    expect(markOffset({ what: '炸点', points: [[3, 0, 0]], from: [[2, 0, 0]] }, blade)).toBeCloseTo(1);
  });
});

describe('刀', () => {
  // 刀从 (x, 0, 1.2) 沿 +y 伸出 1 格；靶子是站在原点的人（0.6 宽、1.8 高的一块）
  const bladeAt = (x: number, y0 = -0.5): BladeLine => [[x, y0, 1.2], [x, y0 + 1, 1.2]];
  const target = person([0, 0, 0], false);
  const cam: Cam = { pos: [0, -6, 1.4], tgt: [0, 0, 1.2], lens: 24 };
  const at = (n: number, line: BladeLine, striking: string[] = []): AuditFrame => ({ frame: n, shot: '砍', cam, world: () => null, actors: [target], blades: [{ who: '乙', name: '刀', line, striking }] });

  it('刀穿身：插进别人身子、又不在砍他的帧连成一条；在砍他、自己拿的刀、擦着皮的不报', () => {
    // 第 0～4 帧刀在 x = 0（身子正中，插进 0.3），第 5 帧贴着皮（x = 0.33），第 6 帧拔出来
    const frames = [0, 1, 2, 3, 4].map((n) => at(n, bladeAt(0))).concat([at(5, bladeAt(0.33)), at(6, bladeAt(1))]);
    const r = auditCollisions(frames, opts).findings.filter((f) => f.kind === '刀穿身');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ who: '甲', part: '刀进身', first: 0, last: 4, frames: 5, seen: 5, worst: expect.closeTo(0.3) });
    expect(auditCollisions([0, 1, 2].map((n) => at(n, bladeAt(0), ['甲'])), opts).findings.filter((f) => f.kind === '刀穿身')).toEqual([]);
    const own = [0, 1, 2].map((n): AuditFrame => ({ ...at(n, bladeAt(0)), blades: [{ who: '甲', name: '刀', line: bladeAt(0) }] }));
    expect(auditCollisions(own, opts).findings.filter((f) => f.kind === '刀穿身')).toEqual([]);
    // 手臂也算
    const armed: AuditActor = { ...person([5, 0, 0], false), who: '丙', parts: [], arms: [{ name: '右前臂', box: aabbBox([5.3, -0.1, 0.8], [5.5, 0.1, 1.5]) }] };
    const arm = auditCollisions([0, 1, 2].map((n) => ({ ...at(n, bladeAt(5.4)), actors: [armed] })), opts).findings.filter((f) => f.kind === '刀穿身');
    expect(arm).toMatchObject([{ who: '丙', part: '刀进右前臂', worst: expect.closeTo(0.1) }]);
  });

  const solids = target.parts.map((p) => ({ name: p.name, box: p.box }));
  // 刀在第 frame + k 帧的 x：从 x0 起每帧往靶子挪 step
  const strike = (o: Partial<BladeStrike> & { x0: number; step?: number }): BladeStrike => ({
    frame: 10,
    shot: '砍',
    what: '砍中',
    who: '乙',
    blade: bladeAt(o.x0),
    target: { who: '甲', solids },
    around: (k) => ({ blade: bladeAt(o.x0 - (o.step ?? 0) * k), solids }),
    ...o,
  });

  it('砍中够不着、碎早了：刀离目标表面超过 0.2；往后找到刀哪一帧才碰上；碎的那一下刀刚走 3 帧以内的不算', () => {
    // 身子半宽 0.3：刀在 x = 0.4 离表面 0.1 算碰上，x = 0.9 离 0.6
    expect(auditBladeStrikes([strike({ x0: 0.4 })])).toEqual([]);
    const far = auditBladeStrikes([strike({ x0: 0.9, step: 0.1 })]);
    expect(far).toMatchObject([{ kind: '砍中够不着', who: '甲', part: '砍中', first: 10, worst: expect.closeTo(0.6), frames: 1 }]);
    // 每帧挪 0.1：第 4 帧以后到 x = 0.5（离表面 0.2）
    expect(far[0]!.hint).toContain('刀晚 4 帧（第 14 帧）才碰上');
    expect(auditBladeStrikes([strike({ x0: 0.9, step: 0.1, breaks: true, what: '砍死' })])).toMatchObject([{ kind: '碎早了', part: '砍死' }]);
    // 刀往外走（2 帧前还在 x = 0.5）：碎的这一下不算早；没碎的照报够不着，写刀早几帧碰过
    expect(auditBladeStrikes([strike({ x0: 0.7, step: -0.1, breaks: true })])).toEqual([]);
    expect(auditBladeStrikes([strike({ x0: 0.7, step: -0.1 })])[0]!.hint).toContain('刀早 2 帧（第 8 帧）碰过');
    // 刀在鞘里：值记 Infinity
    expect(auditBladeStrikes([strike({ x0: 0, blade: null })])).toMatchObject([{ kind: '砍中够不着', worst: Infinity }]);
  });

  it('火花离刀：够着了才看跟刀比的火花；没够着时跟劈开处比的炸点照查', () => {
    // 火花离刀身 0.1（刀尖外 0.1、刀面上 0.1）：不报
    expect(auditBladeStrikes([strike({ x0: 0.4, marks: [{ what: '火花', points: [[0.4, 0.6, 1.2]] }, { what: '火花', points: [[0.4, 0.2, 1.3]] }] })])).toEqual([]);
    // 火花偏出去 0.6：报；没够着时同一个火花不再另报
    const off = [{ what: '火花', points: [[1.0, 0.5, 1.2]] as V3[] }];
    expect(auditBladeStrikes([strike({ x0: 0.4, marks: off })])).toMatchObject([{ kind: '火花离刀', part: '砍中·火花', worst: expect.closeTo(0.6) }]);
    expect(auditBladeStrikes([strike({ x0: 0.9, marks: off })]).map((f) => f.kind)).toEqual(['砍中够不着']);
    const blast = [{ what: '炸点', points: [[3, 0, 1.2]] as V3[], from: [[0.3, 0, 1.2]] as V3[], tol: 0.6 }];
    expect(auditBladeStrikes([strike({ x0: 0.9, breaks: true, marks: blast })]).map((f) => f.kind).sort()).toEqual(['火花离刀', '碎早了']);
    // 没有目标（斩击弧）：只看打出来的东西
    expect(auditBladeStrikes([{ frame: 3, shot: '砍', what: '斩击弧', who: '乙', blade: bladeAt(0), marks: [{ what: '弧头', points: [[0, -0.5, 1.2], [1.3, -0.5, 1.2]], fit: 'cover', tol: 0.55 }] }])).toMatchObject([{ kind: '火花离刀', who: '乙', part: '斩击弧·弧头', worst: expect.closeTo(1) }]);
  });
});
