import { describe, expect, test } from 'vitest';
import { pointAt } from './着地.ts';
import { sprintCadence, sprintProfile, sprintState, sprintSteps, sprintStride, type SprintSample } from './疾跑.ts';

const FPS = 60;
const D2R = Math.PI / 180;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
// 从 (3, 5) 朝 yaw 跑，地面 z = 10；速度按关键点 [秒, 米/秒] 变，周期数就是 sprintProfile 积的那一份
const run = (yaw: number, keys: [number, number][], height = 1.875) => {
  const prof = sprintProfile(keys);
  const [dx, dy] = [-Math.sin(yaw * D2R), Math.cos(yaw * D2R)];
  return (t: number): SprintSample => {
    const s = prof(t);
    return { loc: [3 + dx * s.dist, 5 + dy * s.dist, 10], yaw, cycles: s.cycles, v: s.speed, opts: { height } };
  };
};
const stateAt = (sample: (t: number) => SprintSample, t: number) => {
  const s = sample(t);
  return sprintState(s.loc, s.yaw, s.cycles, s.v, s.opts);
};
const footOf = (f: 'R' | 'L') => (f === 'R' ? 'footR' : 'footL');

describe('sprintSteps 疾跑落脚点', () => {
  // 慢的脚钉得住（按帧看到的脚底就在落脚点上，只差骨盆拧的那一点）；12 米/秒以上撑地太短，脚往前滑，一帧最多 v × 1/60 的一截
  const cases: { name: string; yaw: number; keys: [number, number][]; height: number; slack: (v: number, dt: number) => number }[] = [
    { name: '10 米/秒匀速、朝南（脚钉得住）', yaw: 180, keys: [[0, 10]], height: 1.875, slack: () => 0.03 },
    { name: '8 → 30 米/秒加速、偏左 30°、刘心忠的个子', yaw: 30, keys: [[0, 8], [1, 30]], height: 1.95, slack: (v, dt) => 0.03 + v * dt },
  ];
  for (const c of cases)
    test(`落脚的时刻是那只脚贴地的那一帧、位置对得上 pointAt：${c.name}`, () => {
      const sample = run(c.yaw, c.keys, c.height);
      const steps = sprintSteps(sample, 0, 2);
      expect(steps.length).toBeGreaterThan(8);
      steps.forEach((st, i) => {
        // 左右交替
        if (i > 0) expect(st.foot).not.toBe(steps[i - 1]!.foot);
        // 落地那一刻：这只脚在撑地，脚底就是 at、在地面上
        const s0 = stateAt(sample, st.t);
        expect(s0.stanceFoot).toBe(st.foot);
        expect(dist(pointAt(s0.pose, footOf(st.foot), c.height), st.at)).toBeLessThan(1e-9);
        expect(st.at[2]).toBeCloseTo(10, 6);
        // 按 60 帧出图：落地以后的第一帧这只脚撑地，再前一帧还没落
        const f = Math.ceil(st.t * FPS - 1e-9);
        const s1 = stateAt(sample, f / FPS);
        expect(s1.stanceFoot).toBe(st.foot);
        expect(stateAt(sample, (f - 1) / FPS).stanceFoot).not.toBe(st.foot);
        // 那一帧画出来的脚底就在落脚点上
        expect(dist(pointAt(s1.pose, footOf(st.foot), c.height), st.at)).toBeLessThan(c.slack(sample(st.t).v, f / FPS - st.t));
        // 跑的方向
        expect(st.dir[0]).toBeCloseTo(-Math.sin(c.yaw * D2R), 6);
        expect(st.dir[1]).toBeCloseTo(Math.cos(c.yaw * D2R), 6);
      });
    });

  test('匀速时一步是半个周期的路，步子之间隔半个周期', () => {
    const v = 10;
    const steps = sprintSteps(run(180, [[0, v]]), 0, 2);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.t - steps[i - 1]!.t).toBeCloseTo(0.5 / sprintCadence(v), 6);
      // 左右脚各在中线一侧（髋宽 4 像素），沿跑的方向隔半个步幅
      const along = -(steps[i]!.at[1] - steps[i - 1]!.at[1]);
      expect(along).toBeCloseTo(sprintStride(v) / 2, 2);
    }
  });

  test('段头那一刻正好落地的那一步也算，段尾以后的不算', () => {
    const steps = sprintSteps(run(180, [[0, 10]]), 0, 1);
    expect(steps[0]!.t).toBe(0);
    expect(steps[0]!.foot).toBe('R');
    expect(steps.every((s) => s.t <= 1)).toBe(true);
  });
});
