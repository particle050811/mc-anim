import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bladeCenterY, PART_Z } from './拔刀剑刀身.ts';
import { KATANA_DIMS, sheathCenterY, SHEATH_HANG_QUAT } from './拔刀剑.tsx';
import { SHEATH_MOUNT, bladeInSheath, originalTiming, sheathConstraint, sheathInsertProgress, sheathPhaseAt, sheathRecoilOffset, type SheathTiming } from './拔刀剑收刀.ts';
import { bladeInHand, handMatrix, hipMatrix, standPose, type FigurePose } from '../角色/骨架.tsx';

const makePose = (patch: Partial<FigurePose> = {}): FigurePose => ({
  ...standPose([0, 0, 0]),
  yaw: 0,
  pitch: -10,
  headPitch: 4,
  headYaw: -16,
  twist: 0,
  armR: 44,
  armRRoll: -44,
  elbowR: 18,
  armL: 14,
  armLRoll: 26,
  elbowL: 58,
  legR: 24,
  kneeR: 32,
  legL: -16,
  kneeL: 22,
  ...patch,
});

describe('拔刀剑精确收刀', () => {
  it('两段式入鞘进度曲线单调递增，在末段加速合锷', () => {
    const snap = { snapAt: 0.72, pauseFrac: 0.85 };
    expect(sheathInsertProgress(0, snap)).toBe(0);
    expect(sheathInsertProgress(snap.snapAt, snap)).toBeCloseTo(snap.pauseFrac, 6);
    expect(sheathInsertProgress(1, snap)).toBe(1);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = sheathInsertProgress(i / 100, snap);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    // 末段发力推进速度应高于顿点前夕
    const vBefore = sheathInsertProgress(0.71, snap) - sheathInsertProgress(0.66, snap);
    const vAfter = sheathInsertProgress(1.0, snap) - sheathInsertProgress(0.95, snap);
    expect(vAfter).toBeGreaterThan(vBefore * 1.5);
  });

  it('合锷微回弹起止为 0、中途正值沿鞘尾方向', () => {
    const recoil = { px: 0.55, dur: 0.11 };
    expect(sheathRecoilOffset(-0.01, recoil)).toBe(0);
    expect(sheathRecoilOffset(0, recoil)).toBe(0);
    expect(sheathRecoilOffset(0.02, recoil)).toBeGreaterThan(0.25);
    expect(sheathRecoilOffset(0.02, recoil)).toBeLessThanOrEqual(recoil.px);
    expect(sheathRecoilOffset(0.11, recoil)).toBe(0);
  });

  it('不传新可选字段时保持 6-斩娜迦 原版行为', () => {
    const raw = (t: number): [FigurePose, number, number] => [makePose({ twist: 0, armR: 50, armRRoll: -20, elbowR: 20 }), 140, 40];
    const p = raw(144)[0];
    const res = sheathConstraint(p, 144, originalTiming, raw, 24);
    expect(res.bladeOut).toBe(true);
    expect(res.blade).toBeDefined();
    // 起点之前回到标准左腰挂法
    const before = sheathConstraint(raw(138)[0], 138, originalTiming, raw, 24);
    const q = new THREE.Quaternion().setFromRotationMatrix(before.sheath);
    expect(Math.abs(q.dot(SHEATH_HANG_QUAT))).toBeCloseTo(1, 5);
  });

  it('四阶段收刀全程严守佩刀弯向（刃朝下朝外不翻面）、沿鞘弧无穿模、逐帧连续无瞬移', () => {
    const timing: SheathTiming = {
      sheathStart: 3.37,
      start: 3.46,
      tipIn: 3.64,
      sheathed: 3.86,
      release: [4.0, 4.28],
      bulge: [1.0, 3.8, 1.5],
      via: [0, 1, 0.25],
      clickSnap: { snapAt: 0.72, pauseFrac: 0.85 },
      clickRecoil: { px: 0.55, dur: 0.11 },
    };

    expect(sheathPhaseAt(3.35, timing)).toBe('before');
    expect(sheathPhaseAt(3.40, timing)).toBe('prepare');
    expect(sheathPhaseAt(3.55, timing)).toBe('align');
    expect(sheathPhaseAt(3.75, timing)).toBe('insert');
    expect(sheathPhaseAt(3.92, timing)).toBe('hold');
    expect(sheathPhaseAt(4.10, timing)).toBe('return');
    expect(sheathPhaseAt(4.30, timing)).toBe('after');

    const raw = (t: number): [FigurePose, number, number] => {
      const k = Math.min(1, Math.max(0, (t - 3.46) / (3.64 - 3.46)));
      return [makePose({ twist: -14 + 18 * k }), 126, 62];
    };

    const mountMat = new THREE.Matrix4().makeTranslation(SHEATH_MOUNT[0], SHEATH_MOUNT[1], SHEATH_MOUNT[2]);
    let prevGrip: THREE.Vector3 | undefined;
    let prevTip: THREE.Vector3 | undefined;
    let prevQuat: THREE.Quaternion | undefined;

    for (let f = Math.round(3.35 * 60); f <= Math.round(4.32 * 60); f++) {
      const t = f / 60;
      const [basePose, bAng, bSide] = raw(t);
      const pose = { ...basePose };
      const res = sheathConstraint(pose, t, timing, raw, 1);

      // 鞘的刀背方向（+Y）在髋坐标系中始终朝上（Z > 0），刃口（-Y）朝下
      const sheathSpine = new THREE.Vector3(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(res.sheath));
      expect(sheathSpine.z).toBeGreaterThan(0.5);

      const sheathInHip = mountMat.clone().multiply(res.sheath);

      if (t >= timing.start && t < timing.sheathed) {
        expect(res.bladeOut).toBe(true);
        expect(res.blade).toBeDefined();
        const bladeInHip = sheathInHip.clone().multiply(res.blade!);
        // 刀身刀背（+Y）在髋坐标系中始终朝上（Z > 0.35），刃口（-Y）始终朝下朝外，绝不翻面
        const bladeSpine = new THREE.Vector3(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(bladeInHip));
        expect(bladeSpine.z).toBeGreaterThan(0.35);

        const grip = new THREE.Vector3(0, 0, 0).applyMatrix4(bladeInHip);
        const tip = new THREE.Vector3(0, bladeCenterY(PART_Z.tip), PART_Z.tip).applyMatrix4(bladeInHip);
        const quat = new THREE.Quaternion().setFromRotationMatrix(bladeInHip);

        // 逐帧连续性：60fps 下握点、刀尖（21.2 像素长，11 帧扫过 ~160° 中段峰值约 11～12 像素/帧）与朝向均无跳变瞬移
        if (prevGrip && prevTip && prevQuat) {
          expect(grip.distanceTo(prevGrip)).toBeLessThan(3.5);
          expect(tip.distanceTo(prevTip)).toBeLessThan(13.0);
          expect(quat.angleTo(prevQuat)).toBeLessThan(0.7); // 旋转平滑连续
        }
        prevGrip = grip;
        prevTip = tip;
        prevQuat = quat;

        // 推刀入鞘阶段（tipIn → sheathed）：已在鞘内的每一截刀身中心线与鞘中心线精确重合，绝不穿出鞘侧壁
        if (t >= timing.tipIn) {
          for (let z = PART_Z.tsuba; z <= PART_Z.tip; z += 1.5) {
            const ptInSheath = new THREE.Vector3(0, bladeCenterY(z), z).applyMatrix4(res.blade!);
            if (ptInSheath.z >= 0 && ptInSheath.z <= KATANA_DIMS.sheathLen) {
              expect(Math.abs(ptInSheath.x)).toBeLessThan(1e-4);
              // 切先末端多翘 0.06 像素（拔刀剑刀身.ts TIP_LIFT），鞘半高 0.55，留 0.1 像素内完全在鞘腔内
              expect(Math.abs(ptInSheath.y - sheathCenterY(ptInSheath.z))).toBeLessThan(0.1);
            }
          }
        }
      } else if (t >= timing.sheathed && t < timing.release[1]) {
        expect(res.bladeOut).toBe(false);
        expect(res.blade).toBeUndefined();
      }

      // 在 start 交棒处，右手握点与原手位连续（无跳变）
      if (Math.abs(t - timing.start) < 0.01) {
        const handMat = hipMatrix(pose, 1.875).invert().multiply(handMatrix(pose, 1.875, 'R'));
        const handPos = new THREE.Vector3(0, 0, 0).applyMatrix4(handMat);
        const expectedHand = new THREE.Vector3(0, 0, 0).applyMatrix4(
          hipMatrix(basePose, 1.875).invert().multiply(handMatrix(basePose, 1.875, 'R')),
        );
        expect(handPos.distanceTo(expectedHand)).toBeLessThan(0.25);
        // 核对 bladeInHand 签名不变
        expect(bladeInHand(basePose, bAng, bSide)).toBeInstanceOf(THREE.Quaternion);
      }
    }

    // 核对合锷瞬间存在微小回弹位移
    const atClick = sheathConstraint(raw(timing.sheathed)[0], timing.sheathed, timing, raw, 1);
    const afterClick = sheathConstraint(raw(timing.sheathed + 0.02)[0], timing.sheathed + 0.02, timing, raw, 1);
    const pClick = new THREE.Vector3().setFromMatrixPosition(atClick.sheath);
    const pAfter = new THREE.Vector3().setFromMatrixPosition(afterClick.sheath);
    expect(pAfter.distanceTo(pClick)).toBeGreaterThan(0.2);
    expect(pAfter.distanceTo(pClick)).toBeLessThan(0.8);

    // bladeInSheath(0) 让护手精确落在鞘口原点
    const tsubaAtMouth = new THREE.Vector3(0, 0, PART_Z.tsuba).applyMatrix4(bladeInSheath(0));
    expect(tsubaAtMouth.length()).toBeLessThan(1e-6);
  });
});
