// 风矢：同一刻算两遍一样；任意时刻往后挪一点点，每片光的位置走得不比风快（不快放、不每帧重新随机），亮度不跳；风比箭快（放箭后风线跑在箭尖前面、风套从箭身边超过去）；
// 扇叶转角连续、越转越快、满速糊成盘；放箭前、打中后不画飞的箭；打中事件落在打中点；贴地时出火花、离地高了不出；关掉飞行那一截时只画到放箭。
import { describe, expect, it } from 'vitest';
import type { V3 } from '../../engine/core/坐标.ts';
import { homingVec as v } from './追踪弹道.ts';
import { FAN_MAX_DEG_PER_SEC, windArrowAt, windArrowDust, windArrowGlows, windArrowImpact, windArrowLights, windArrowPlan, windArrowPuffs, windArrowSlots, windArrowTubes, windFanAt, type WindArrowPlan } from './风矢计划.ts';

const tip: V3 = [0, 0, 0.6];
const plan = windArrowPlan({ tip, hitAt: [120, 0, 0.6], spinStart: 1, release: 2.2, groundZ: 0, dustSpan: [0, 30], seed: 5 });

/** 往后挪 dt：后一刻的每片光在前一刻里找离它最近的一片（按两端点），找不到（离得比 bound 远）的算新出生的；配上的比亮度差 */
const drift = (p: WindArrowPlan, t: number, dt: number, bound: number) => {
  const before = windArrowGlows(p, t);
  const after = windArrowGlows(p, t + dt);
  const cell = (q: V3) => q.map((c) => Math.floor(c / bound)).join(',');
  const grid = new Map<string, typeof before>();
  for (const g of before) {
    const key = cell(g.a);
    grid.set(key, [...(grid.get(key) ?? []), g]);
  }
  let unmatched = 0;
  let fadeSum = 0;
  for (const h of after) {
    const [cx, cy, cz] = h.a.map((c) => Math.floor(c / bound));
    let best: { d: number; alpha: number } | undefined;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const g of grid.get(`${cx! + i},${cy! + j},${cz! + k}`) ?? []) {
            // 同一处叠着的芯和晕（同端点、不同粗细颜色）不互相配
            if (g.color.some((c, n) => Math.abs(c - h.color[n]!) > 0.05) || Math.abs(g.w - h.w) > 0.25 * h.w + 1e-4) continue;
            const d = Math.max(v.len(v.sub(h.a, g.a)), v.len(v.sub(h.b ?? h.a, g.b ?? g.a)));
            if (!best || d < best.d) best = { d, alpha: g.alpha };
          }
    if (!best || best.d > bound) unmatched++;
    else fadeSum += Math.abs(h.alpha - best.alpha);
  }
  return { count: after.length, unmatched, meanFade: fadeSum / Math.max(1, after.length - unmatched) };
};

describe('风矢', () => {
  it('同一刻算两遍一样', () => {
    for (const t of [1.3, 2.0, 2.21, 2.3, 2.5]) expect(windArrowGlows(plan, t)).toEqual(windArrowGlows(plan, t));
  });

  it('不快放、不每帧重新随机：往后挪 0.1 毫秒，九成七以上的光片在前一刻 1.25 × 风速 × dt 以内找得到自己，亮度平均变不到 0.005', () => {
    const dt = 1e-4;
    for (let i = 0; i < 40; i++) {
      const t = 1.05 + i * 0.0437;
      if (Math.abs(t - plan.release) < 2e-4) continue;
      const d = drift(plan, t, dt, 1.25 * plan.windSpeed * dt);
      if (d.count === 0) continue;
      expect(d.unmatched / d.count).toBeLessThan(0.03);
      expect(d.meanFade).toBeLessThan(0.005);
    }
  });

  it('风比箭快：放箭后 0.05 秒最远的风线跑在箭尖前面；风套从箭身后出生、超到箭前面', () => {
    expect(plan.windSpeed).toBeGreaterThan(2 * plan.arrowSpeed);
    const t = plan.release + 0.05;
    const arrowTip = v.dot(v.sub(windArrowAt(plan, t)!.p, plan.arrowStart), plan.dir) + 0.225;
    const farthest = Math.max(...windArrowGlows(plan, t).map((g) => v.dot(v.sub(g.b ?? g.a, plan.arrowStart), plan.dir)));
    expect(farthest).toBeGreaterThan(arrowTip + 5);
  });

  it('扇叶：转角连续、越转越快，满速一帧 240°（糊满一圈）；放箭后淡出', () => {
    let prev = windFanAt(plan, plan.spinStart);
    let prevStep = 0;
    for (let t = plan.spinStart + 1 / 60; t < plan.spinStart + plan.spinUpSec; t += 1 / 60) {
      const cur = windFanAt(plan, t);
      const step = cur.angleDeg - prev.angleDeg;
      expect(step).toBeGreaterThanOrEqual(prevStep - 1e-6);
      expect(step).toBeLessThanOrEqual(FAN_MAX_DEG_PER_SEC / 60 + 1e-6);
      prev = cur;
      prevStep = step;
    }
    const full = windFanAt(plan, plan.release - 0.01);
    expect(full.speedFrac).toBeCloseTo(1, 6);
    expect(full.blurDeg).toBe(90);
    expect(windFanAt(plan, plan.release + 0.6).visible).toBe(0);
  });

  it('箭：放箭前、打中后不画；打中事件在打中点、方向朝前', () => {
    expect(windArrowAt(plan, plan.release - 0.001)).toBeUndefined();
    expect(windArrowAt(plan, plan.hitSec)).toBeUndefined();
    const mid = windArrowAt(plan, plan.release + 0.1)!;
    expect(mid.p[0]).toBeCloseTo(tip[0] - 0.225 + 30, 6);
    const hit = windArrowImpact(plan);
    expect(hit.at[0]).toBeCloseTo(120, 6);
    expect(hit.sec).toBeCloseTo(plan.release + 120 / 300, 9);
  });

  it('贴地（离地 0.6 格）时一路出火花、扬尘；离地 5 格的不出', () => {
    const t = plan.release + 0.2;
    const sparks = Array.from({ length: 200 }, (_, k) => windArrowSlots.groundSparkAt(plan, k, 0)).filter(Boolean);
    expect(sparks.length).toBeGreaterThan(40);
    expect(windArrowPuffs(plan, t).length).toBeGreaterThan(40);
    const high = windArrowPlan({ tip: [0, 0, 5], hitAt: [120, 0, 5], spinStart: 1, release: 2.2, groundZ: 0, seed: 5 });
    for (let k = 0; k < 200; k++) expect(windArrowSlots.groundSparkAt(high, k, 0)).toBeUndefined();
  });

  it('火花落地弹一下、不钻到地下；吸气的一颗一路往进风口收', () => {
    for (let k = 0; k < 120; k++) {
      const s = windArrowSlots.groundSparkAt(plan, k, 0);
      if (!s) continue;
      for (let tau = 0; tau < s.life; tau += 0.01) expect(windArrowSlots.sparkPos(s, 0, tau)[2]).toBeGreaterThanOrEqual(-1e-9);
    }
    const motes = windArrowSlots.intakeMotes(plan, plan.spinStart + 0.9);
    expect(motes.length).toBeGreaterThan(60);
    const later = windArrowSlots.intakeMotes(plan, plan.spinStart + 0.9 + 0.05);
    for (const m of motes) {
      const n = later.find((x) => x.k === m.k);
      if (n) expect(v.len(v.sub(n.p, plan.intake))).toBeLessThan(v.len(v.sub(m.p, plan.intake)) + 1e-9);
    }
  });

  it('吸气是一股股往里旋的流线：每股的折线头尾相接、一路转同一个方向、头比尾离进风口近', () => {
    const t = plan.spinStart + 0.85;
    const motes = windArrowSlots.intakeMotes(plan, t);
    expect(motes.length).toBeGreaterThan(30);
    expect(motes.length).toBeLessThan(140);
    for (const m of motes.slice(0, 20)) {
      const tail = windArrowSlots.intakePos(plan, m.k, Math.max(0, m.x - 0.3));
      expect(v.len(v.sub(m.p, plan.intake))).toBeLessThan(v.len(v.sub(tail, plan.intake)) + 1e-9);
    }
  });

  it('风扇的两盏灯乘 fanVisibility，箭身的光不乘；给了 sparkSpan 贴地那盏只在那一截里亮', () => {
    const lit = (p: WindArrowPlan, t: number, vis = 1) => windArrowLights(p, t, vis);
    expect(lit(plan, plan.release - 0.1, 0).every((l) => l.intensity === 0)).toBe(true);
    const flying = lit(plan, plan.release + 0.1, 0);
    expect(flying.some((l) => l.intensity > 0)).toBe(true);
    const span = windArrowPlan({ tip, hitAt: [120, 0, 0.6], spinStart: 1, release: 2.2, groundZ: 0, sparkSpan: [60, 70], seed: 5 });
    const ground = (t: number) => lit(span, t).filter((l) => l.color === '#ffc060').length;
    expect(ground(span.release + 30 / 300)).toBe(0);
    expect(ground(span.release + 65 / 300)).toBe(1);
  });

  it('关掉飞行那一截：放箭的气流锥照画，箭飞出 30 格以后路上什么都不画、没有空气管子和箭身的光', () => {
    const off = windArrowPlan({ tip, hitAt: [120, 0, 0.6], spinStart: 1, release: 2.2, groundZ: 0, dustSpan: [0, 30], flight: false, seed: 5 });
    expect(windArrowGlows(off, off.release + 0.02).length).toBeGreaterThan(20);
    const far = (p: WindArrowPlan, t: number) => windArrowGlows(p, t).filter((g) => g.a[0] > 100).length;
    expect(far(plan, plan.release + 0.36)).toBeGreaterThan(10);
    expect(far(off, off.release + 0.36)).toBe(0);
    expect(windArrowGlows(off, off.release + 0.7)).toHaveLength(0);
    expect(windArrowDust(off, off.release + 0.1)).toHaveLength(0);
    expect(windArrowPuffs(off, off.release + 0.2).every((q) => q.p[0] < 5)).toBe(true);
    expect(windArrowTubes(off)).toHaveLength(0);
    expect(windArrowLights(off, off.release + 0.2)).toHaveLength(0);
  });
});
