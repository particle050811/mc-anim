// 追踪弹道：同样的输入出一样的路径；追得上横着跑的目标；每一步转的角不超过上限；最后一刻闪开就擦过去、失锁、拐不回来、撞地；齐射先散开再收拢；
// 任意两帧之间位置连续；劈开的两半往两边分、一半炸一半熄、不钻到地下。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { cutShell, flyHoming, halfStateAt, homingStateAt, homingVec as v, homingVolley, pathBlast, pathImpact, type TargetFn } from './追踪弹道.ts';

const ground = -1;
// 目标：从 (30, 0) 往 +y 以 8 格/秒跑（胸口离地 1 格）
const runner: TargetFn = (t) => [30, -6 + 8 * t, ground + 1];
const angleBetween = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, v.dot(v.norm(a), v.norm(b)))));

describe('追踪弹道', () => {
  it('同样的输入，路径逐个样本一样', () => {
    const shot = { from: [0, 0, 1] as V3, dir: [1, 0, 0.3] as V3, launchSec: 0, target: runner, groundZ: ground };
    expect(flyHoming(shot)).toEqual(flyHoming(shot));
  });

  it('追得上横着跑的目标：打中，打中点离目标不到近炸半径', () => {
    const path = flyHoming({ from: [0, 0, 1], dir: [1, 0, 0.3], launchSec: 0, target: runner, groundZ: ground });
    expect(path.end.kind).toBe('hit');
    expect(v.len(v.sub(path.end.at, runner(path.end.sec)))).toBeLessThan(0.75);
    expect(pathImpact(path)?.speed).toBeCloseTo(50, 3);
    expect(pathBlast(path)?.cause).toBe('hit');
  });

  it('每一步转过的角不超过 maxTurnDegPerSec × 步长', () => {
    const path = flyHoming({ from: [0, 0, 1], dir: [0, 1, 0.5], launchSec: 0, target: runner, groundZ: ground, maxTurnDegPerSec: 150 });
    const limit = ((150 * Math.PI) / 180) * path.stepSec;
    for (let i = 1; i < path.samples.length - 1; i++) {
      if (path.lostSec !== undefined && path.launchSec + i * path.stepSec > path.lostSec) break;
      expect(angleBetween(path.samples[i - 1]!.v, path.samples[i]!.v)).toBeLessThanOrEqual(limit + 1e-9);
    }
  });

  it('最后一刻闪开：擦过去、失锁，失锁后水平方向不再变、落地炸', () => {
    // 先往 +y 跑；不闪的话 0.6 秒被打中。0.5 秒起 0.1 秒里往回（−y，横着弹道）闪 3 格；早于 0.15 秒闪的话导引追得回来（照样打中）
    const dodge: TargetFn = (t) => {
      const k = Math.min(1, Math.max(0, (t - 0.5) / 0.1));
      return [30, -6 + 8 * t - 3 * k * k * (3 - 2 * k), ground + 1];
    };
    expect(flyHoming({ from: [0, 0, 1], dir: [1, 0, 0.3], launchSec: 0, target: runner, groundZ: ground }).end.sec).toBeCloseTo(0.6, 2);
    const path = flyHoming({ from: [0, 0, 1], dir: [1, 0, 0.3], launchSec: 0, target: dodge, groundZ: ground });
    expect(path.end.kind).toBe('ground');
    expect(path.closest.dist).toBeGreaterThan(0.7);
    expect(path.closest.dist).toBeLessThan(4);
    expect(path.lostSec).toBeDefined();
    const after = path.samples.filter((_, i) => path.launchSec + i * path.stepSec > path.lostSec! + 1e-9);
    const h0 = v.norm([after[0]!.v[0], after[0]!.v[1], 0]);
    for (const s of after) expect(angleBetween([s.v[0], s.v[1], 0], h0)).toBeLessThan(1e-6);
    expect(path.end.at[2]).toBeCloseTo(ground, 6);
  });

  it('齐射：导引开始时几发互相张开（两两夹角 ≥ 20°），最后都在目标 1 格以内炸', () => {
    const paths = homingVolley({ from: [0, 0, 2], launchSec: 0, target: runner, count: 5, groundZ: ground, seed: 3 });
    expect(paths).toHaveLength(5);
    const dirs = paths.map((p) => homingStateAt(p, p.launchSec + 0.09)!.v);
    for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) expect((angleBetween(dirs[i]!, dirs[j]!) * 180) / Math.PI).toBeGreaterThan(20);
    for (const p of paths) {
      expect(p.end.kind).toBe('hit');
      expect(v.len(v.sub(p.end.at, runner(p.end.sec)))).toBeLessThan(1);
    }
    // 不是同一刻到：先后错开
    const ends = paths.map((p) => p.end.sec).sort((a, b) => a - b);
    expect(ends[ends.length - 1]! - ends[0]!).toBeGreaterThan(0.03);
  });

  it('任意两帧（1/60 秒）之间位置连续：位移不超过速度 × 1/60 再多一点', () => {
    const path = flyHoming({ from: [0, 0, 1], dir: [1, 0, 0.3], launchSec: 0.013, target: runner, groundZ: ground });
    let prev = homingStateAt(path, path.launchSec)!;
    for (let t = path.launchSec + 1 / 60; t < path.end.sec; t += 1 / 60) {
      const cur = homingStateAt(path, t)!;
      expect(v.len(v.sub(cur.p, prev.p))).toBeLessThan((50 / 60) * 1.01);
      prev = cur;
    }
    expect(homingStateAt(path, path.launchSec - 0.01)).toBeUndefined();
    expect(homingStateAt(path, path.end.sec)).toBeUndefined();
  });

  it('劈开：两半往劈开面两边分，一半到时炸（出爆炸事件）、一半熄了落地躺着、不钻到地下', () => {
    const path = flyHoming({ from: [0, 0, 1], dir: [1, 0, 0.3], launchSec: 0, target: runner, groundZ: ground });
    const sec = path.end.sec - 0.1;
    const cut = cutShell({ path, sec, bladeDir: [0, 0, -1], groundZ: ground });
    const [a, b] = cut.halves;
    expect(v.dot(v.sub(a.p0, b.p0), cut.normal)).toBeGreaterThan(0.2);
    expect(cut.blasts).toHaveLength(1);
    expect(cut.blasts[0]!.sec).toBeCloseTo(sec + 0.16, 9);
    expect(halfStateAt(cut, a, cut.blasts[0]!.sec)).toBeUndefined();
    for (let t = sec; t < sec + 2; t += 1 / 60) {
      const s = halfStateAt(cut, b, t)!;
      expect(s.p[2]).toBeGreaterThanOrEqual(ground + 0.12 - 1e-9);
    }
    expect(halfStateAt(cut, b, sec + 3)!.landed).toBe(true);
    // 两半分开的速度（相对弹原来的速度）互相反向
    const rel = (h: typeof a) => v.dot(v.sub(h.v0, v.scale(cut.vel, 0.55)), cut.normal);
    expect(rel(a) * rel(b)).toBeLessThan(0);
  });
});
