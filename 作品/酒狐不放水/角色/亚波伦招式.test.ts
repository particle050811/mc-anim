// 亚波伦的招式：亚波伦骨架.ts 里照抄的轴心、转角和正片模型对得上，杖、手、蛛腿的位置算得准，对准场景里一点的蛛腿真落在那一点上。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { V3 } from '@engine/core/坐标.ts';
import type { BedrockBone, BonePose } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { GirlYaBoLunCreature, holdWandPose, raisedPose, stand } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { fingers, limbBones, limbTips, slideOf, toScene, wandLine, type Bones, type Finger, type Side } from './亚波伦骨架.ts';
import { herPoses, herTrack, stabAt, stabPoint, type HerPoseName } from './亚波伦招式.ts';

const model = GirlYaBoLunCreature.getModel({}), scale = GirlYaBoLunCreature.definition.scale!, names = Object.keys(herPoses) as HerPoseName[];
const place = { loc: [3, -5, 2], yaw: 37 } as const, base: Bones = { ...raisedPose.站, MAllBody: { rot: [9, 0, -6] } };
const posed = (pose: Parameters<typeof herTrack>[0][number]['pose']) => herTrack([{ t: 0, pose }])(0, base, place);
/** 真模型里一根骨骼（像素坐标）上的一点在场景里哪儿 */
const onBone = (bones: Bones, name: string, p: V3): V3 => {
  const at = new THREE.Matrix4().makeTranslation(...place.loc).multiply(new THREE.Matrix4().makeRotationZ((place.yaw * Math.PI) / 180)).multiply(skeletonMatrix(model, name, bones as Record<string, BonePose>, scale));
  return new THREE.Vector3(...p).applyMatrix4(at).toArray();
};
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));

describe('亚波伦的招式', () => {
  it('杖尖、杖尾、左手：和真模型的骨骼正解对得上', () => {
    for (const name of names) {
      const bones = posed(name), real = holdWandPose({ pose: { loc: [...place.loc], yaw: place.yaw }, sec: 0, act: stand, bonePose: bones as Record<string, BonePose>, gripOffset: slideOf(bones) }), mine = wandLine(bones);
      // 杖头比杖身的中轴偏半个像素，差这一点不算
      expect(apart(toScene(mine.tip, bones, place), real.tip), `${name} 杖尖`).toBeLessThan(0.03);
      expect(apart(toScene(mine.tail, bones, place), real.tail), `${name} 杖尾`).toBeLessThan(0.03);
      expect(apart(toScene(mine.left, bones, place), onBone(bones, 'LeftForeArm', [0.08, -5.78, 0.5])), `${name} 左手`).toBeLessThan(0.01);
    }
  });

  it('蛛腿：没人动时和模型原样一样；摆开以后三根爪的尖和真模型的方盒末端对得上', () => {
    for (const [name, p] of Object.entries(limbBones(undefined))) for (const v of [...p.rot!, ...(p.pos ?? []), ...((p.scale as number[] | undefined) ?? [1]).map((s) => s - 1)]) expect(Math.abs(v), name).toBeLessThan(1e-6);
    const last: Record<Side, Record<Finger, string>> = { L: { outer: 'bone39', middle: 'bone36', inner: 'bone34' }, R: { outer: 'bone49', middle: 'bone46', inner: 'bone44' } };
    for (const name of ['legCoil', 'legStab', 'legShield'] as const) {
      const bones = posed(name), tips = limbTips(bones);
      for (const side of ['L', 'R'] as const) for (const finger of fingers) {
        const bone = model.bones.find((b) => b.name === last[side][finger]) as BedrockBone, { origin: [x, y, z], size: [w, h, d] } = bone.cubes![0]!, end = side === 'L' ? x + w : x;
        expect(apart(toScene(tips[side][finger], bones, place), onBone(bones, bone.name, [bone.pivot[0] - end, y + h / 2 - bone.pivot[1], z + d / 2 - bone.pivot[2]])), `${name} ${side} ${finger}`).toBeLessThan(0.05);
      }
    }
  });

  it('蛛腿刺向场景里的一点：不管身子怎么斜、离多远，爪尖都围着那一点', () => {
    for (const target of [[2.2, -3.1, 3.4], [1.4, -2.4, 2.6], [3.6, -3.4, 4.4]] as V3[]) {
      const bones = posed(stabAt(target)), tips = limbTips(bones), center = fingers.flatMap((f) => [tips.L[f], tips.R[f]]).map((p) => toScene(p, bones, place)), stretch = apart(target, place.loc) / stabPoint[1];
      expect(Math.min(...center.map((p) => apart(p, target)))).toBeLessThan(0.16 * Math.max(1, stretch));
      expect(Math.max(...center.map((p) => apart(p, target)))).toBeLessThan(0.7 * Math.max(1, stretch));
    }
  });
});
