import { describe, expect, it } from 'vitest';
import type { Cam } from '../core/机位.ts';
import type { V3 } from '../core/坐标.ts';
import { FULL_CELL, aabbBox, type CellShapes } from '../core/体素碰撞.ts';
import { auditCollisions, projectPoint, viewOf, type AuditActor, type AuditFrame } from './碰撞体检.ts';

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
