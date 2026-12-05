// 刀位：不引 three 的 bladePoints（着地.ts 的 heldPointAt）和画面上那串矩阵（骨架.tsx handMatrix × bladeInHand × 拔刀剑.tsx 刀身中心线）算的逐点一样；
// 随机姿势把扭腰、前倾、竖向压缩、转身、肩肘、左右手都摆一遍
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bladeInHand, handMatrix } from '../../角色/骨架.tsx';
import { standPose, type FigurePose } from '../../角色/骨架姿势.ts';
import { heldPointAt } from '../../角色/着地.ts';
import { bladeCenterY } from '../../物品/拔刀剑.tsx';
import { liYingTrailPts } from '../夜幕刀光/刀位点.ts';
import { bladePoints } from './刀位.ts';

const lcg = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

const viaMatrices = (pose: FigurePose, aim: { angle: number; side: number }, z: number, height: number, hand: 'R' | 'L') => {
  const m = handMatrix(pose, height, hand).multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(pose, aim.angle, aim.side, hand)));
  const q = new THREE.Vector3(0, bladeCenterY(z), z).applyMatrix4(m);
  return [q.x, q.y, q.z];
};

describe('刀位', () => {
  it('和 骨架.tsx 的矩阵算法逐点一样', () => {
    const r = lcg(7);
    const deg = (span: number) => (r() * 2 - 1) * span;
    for (let i = 0; i < 300; i++) {
      const pose: FigurePose = {
        ...standPose([deg(50), deg(50), deg(5)]),
        pitch: deg(60), squash: 0.6 + r() * 0.5, yaw: deg(180), twist: deg(70), ground: r() < 0.5 ? 1 : r(),
        armR: deg(180), armRRoll: deg(90), armRYaw: deg(60), elbowR: deg(120),
        armL: deg(180), armLRoll: deg(90), armLYaw: deg(60), elbowL: deg(120),
        legR: deg(90), legL: deg(90), kneeR: r() * 120, kneeL: r() * 120,
      };
      const aim = { angle: r() * 360, side: deg(80) };
      const height = 1.5 + r();
      const { root, tip } = bladePoints(pose, aim, height);
      const want = { root: viaMatrices(pose, aim, liYingTrailPts.root, height, 'R'), tip: viaMatrices(pose, aim, liYingTrailPts.tip, height, 'R') };
      for (const k of [0, 1, 2]) {
        expect(root[k]).toBeCloseTo(want.root[k]!, 9);
        expect(tip[k]).toBeCloseTo(want.tip[k]!, 9);
      }
      const z = r() * 21.2;
      const left = heldPointAt(pose, aim, [0, bladeCenterY(z), z], height, 'handL');
      const wantLeft = viaMatrices(pose, aim, z, height, 'L');
      for (const k of [0, 1, 2]) expect(left[k]).toBeCloseTo(wantLeft[k]!, 9);
    }
  });
});
