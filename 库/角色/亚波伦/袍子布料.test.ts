// 袍子布料：站着不动时穿上和不穿一样；身子加速时布甩开，换回来的转角照正解正好把各节末端摆到布算出来的点上
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blendLayers } from '@engine/anim/基岩动画.ts';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { defineRobeCloth } from './袍子布料.ts';
import { robeCopyStrips, robeStrips } from './连续关节.ts';
import { animSkeletonTable, GirlYaBoLunCreature, stand } from './娘化亚波伦.tsx';

const model = GirlYaBoLunCreature.getModel();
const scale = GirlYaBoLunCreature.definition.scale!;
const strips = [...robeStrips, ...robeCopyStrips];
/** 各条布的轴心（第 1、2 节）在场景里的位置 */
const pivots = (body: { pose: { loc: readonly number[]; yaw?: number }; sec: number; bonePose: Record<string, unknown> }) => {
  const table = blendLayers([{ skeleton: animSkeletonTable(body.sec, stand) }, { skeleton: body.bonePose as never }], 'TLM');
  const world = new THREE.Matrix4().makeTranslation(body.pose.loc[0]!, body.pose.loc[1]!, body.pose.loc[2]!).multiply(new THREE.Matrix4().makeRotationZ(((body.pose.yaw ?? 0) * Math.PI) / 180));
  return strips.map((bones) => bones.slice(1).map((name) => new THREE.Vector3().setFromMatrixPosition(world.clone().multiply(skeletonMatrix(model, name, table, scale)))));
};

describe('袍子布料', () => {
  it('站着不动：穿上和不穿一模一样', () => {
    const body = (t: number) => ({ pose: { loc: [3, 4, 5], yaw: 30 }, sec: 0 * t, act: stand, bonePose: {} });
    const robe = defineRobeCloth({ start: 0, bodyAt: body });
    for (const t of [0.5, 1.7]) expect(robe.dress(t)).toEqual(body(t));
  });

  it('往前猛冲：布落在后面，换回的转角正好把各节轴心摆到布算的点上', () => {
    // 0.2 秒起以 12 格/秒² 往 +x 加速；sec 定住不放 idle，只看平移带出来的甩
    const x = (t: number) => (t < 0.2 ? 0 : 6 * (t - 0.2) ** 2);
    const body = (t: number) => ({ pose: { loc: [x(t), 0, 0], yaw: 0 }, sec: 0, act: stand, bonePose: {} });
    const robe = defineRobeCloth({ start: 0, bodyAt: body });
    const t = 0.45;
    const dressed = robe.dress(t);
    const r = robe.deviationAt(t);
    const [before, after] = [pivots(body(t)), pivots(dressed)];
    let trailing = 0;
    strips.forEach((_, c) =>
      [1, 2].forEach((k) => {
        const o = (robe.offsets[c]! + k) * 3;
        const goal = before[c]![k - 1]!.clone().add(new THREE.Vector3(r[o]!, r[o + 1]!, r[o + 2]!));
        expect(after[c]![k - 1]!.distanceTo(goal), `${strips[c]![k]} 轴心`).toBeLessThan(0.002);
        if (r[o]! < -0.002) trailing++;
      }),
    );
    // 大多数点往 −x（身后）偏
    expect(trailing).toBeGreaterThan(strips.length);
  });
});
