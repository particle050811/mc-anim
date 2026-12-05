import { describe, expect, it } from 'vitest';
import { buildKatanaSheathePlan } from './收刀.ts';
import { beat, times } from '../戏/07-第四声.ts';
import { actionTime } from '../戏/类型.ts';

describe('借刀共用四阶段收刀编排', () => {
  it('buildKatanaSheathePlan 节点严格递增，甩刀刃口恒朝下朝外且在 click 归鞘', () => {
    const plan = buildKatanaSheathePlan({ chiburiStart: 3.31, click: 3.86 });
    const m = plan.marks;
    expect(m.chiburiStart).toBe(3.31);
    expect(m.sheathStart).toBeGreaterThan(m.chiburiStart);
    expect(m.chiburiPeak).toBeGreaterThan(m.chiburiStart);
    expect(m.chiburiEnd).toBeGreaterThan(m.chiburiPeak);
    expect(m.tipIn).toBeGreaterThan(m.chiburiEnd);
    expect(m.click).toBe(3.86);
    expect(m.releaseStart).toBeGreaterThan(m.click);
    expect(m.releaseEnd).toBeGreaterThan(m.releaseStart);

    // 甩刀阶段刀身方向 angle ∈ (90°, 180°)，刃口 −Y 恒朝下朝外、绝不翻面
    for (let t = m.chiburiStart; t < m.chiburiEnd; t += 1 / 120) {
      const b = plan.bladeAt(t);
      expect(b.drawn).toBe(true);
      expect(b.angle).toBeGreaterThan(90);
      expect(b.angle).toBeLessThan(180);
    }
    expect(plan.bladeAt(m.click - 0.001).drawn).toBe(true);
    expect(plan.bladeAt(m.click).drawn).toBe(false);
    // 交棒时刻 armRYaw 为 0，保证与两骨解析 IK 坐标系无缝衔接
    const endKey = plan.keys.find((k) => Math.abs(k.t - m.chiburiEnd) < 1e-6);
    expect(endKey?.pose.armRYaw).toBe(0);
  });

  it('6-第四声 收刀合锷「咔」精准落在 3.350s（第 201 帧），保留 0.6s 死静落点', () => {
    // 6-第四声 两次停顿合计 8 帧（0.1333s）：画面秒 3.30s 仍在推刀（drawn=true），3.35s 合锷（drawn=false）；12-05 叫完到收刀压短（看片丙表 A）
    const aBefore = actionTime(3.3, beat.stops);
    const aAt = actionTime(3.35, beat.stops);
    expect(beat.liYing(aBefore).blade.drawn).toBe(true);
    expect(beat.liYing(aAt).blade.drawn).toBe(false);
    expect(beat.liYing(aBefore).sheathing?.sheathed).toBe(times.CLICK);
    expect(beat.liYing(aBefore).sheathing?.release[1]).toBeLessThan(times.endA);
  });
});
