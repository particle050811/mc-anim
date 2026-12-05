import { expect, test } from 'vitest';
import * as THREE from 'three';
import { bladeInHand, type FigurePose, handMatrix, hipMatrix } from '@库/角色/骨架.tsx';
import { sheathConstraint } from '@库/物品/拔刀剑收刀.ts';
import { fanShots, holdSheath, times } from './03-风矢借道.ts';
import { beats } from './全场.ts';

// 6-风矢借道 李樱按刀：鞘、刀、两手照收刀约束摆（03-风矢借道.ts 的 holdSheath），手臂的关键帧是离线照约束解好的
const beat = beats['6-风矢借道'];
const H = 1.875;
/** 画出来的姿势：同 画面.tsx、姿势体检.ts，有收刀约束就过约束 */
const drawnPose = (a: number) => {
  const raw = beat.liYing(a);
  const pose = { ...raw.pose };
  if (raw.sheathing)
    sheathConstraint(pose, a, raw.sheathing, (s) => {
      const r = beat.liYing(s);
      return [r.pose, r.blade.angle, r.blade.side];
    }, 1);
  return pose;
};
const ARMS = ['armR', 'armRRoll', 'elbowR', 'armL', 'armLRoll', 'elbowL'] as const;

test('扣鞘、推锷落在 声音.ts 那两声上（按刀一镜起 + 0.04、+ 0.13）', () => {
  expect(holdSheath.sheathStart).toBeCloseTo(fanShots.grip + 0.04, 9);
  expect(holdSheath.start).toBeCloseTo(fanShots.grip + 0.13, 9);
  expect(holdSheath.tipIn).toBe(holdSheath.start);
  expect(holdSheath.sheathed).toBe(holdSheath.start);
});

test('拔刀那一下右手、刀跳得不多（鞘里的刀 → 居合上撩 draw 那一键）', () => {
  const draw = times.hitT - 4 / 60;
  const st = beat.liYing(draw);
  expect(st.blade.drawn).toBe(true);
  expect(beat.liYing(holdSheath.release[1]).sheathing).toBeUndefined();
  const handInHip = (pose: FigurePose) => hipMatrix(pose, H).invert().multiply(handMatrix(pose, H, 'R'));
  // 松手前最后一帧（第 153 帧）按着的右手、鞘里的刀
  const last = Math.floor(holdSheath.release[0] * 60) / 60;
  const raw = beat.liYing(last);
  const held = { ...raw.pose };
  const c = sheathConstraint(held, last, raw.sheathing!, (s) => {
    const r = beat.liYing(s);
    return [r.pose, r.blade.angle, r.blade.side];
  }, 1);
  const drawn = handInHip(st.pose);
  expect(new THREE.Vector3().setFromMatrixPosition(handInHip(held)).distanceTo(new THREE.Vector3().setFromMatrixPosition(drawn))).toBeLessThan(3);
  const bladeDir = new THREE.Vector3(0, 0, 1).transformDirection(drawn.multiply(new THREE.Matrix4().makeRotationFromQuaternion(bladeInHand(st.pose, st.blade.angle, st.blade.side))));
  expect((new THREE.Vector3(0, 0, 1).transformDirection(c.sheath).angleTo(bladeDir) * 180) / Math.PI).toBeLessThan(25);
});

test('约束接手的那几刻关键帧的手臂已经在约束的解上', () => {
  // 推锷：右手 IK 一下接管（wR 阶跃）、左手扶满
  const raw = beat.liYing(holdSheath.start).pose;
  const solved = drawnPose(holdSheath.start);
  for (const k of ARMS) expect(Math.abs((raw[k] ?? 0) - (solved[k] ?? 0))).toBeLessThan(0.5);
  // 提鞘半路（左手关键帧和约束的解按 k 混）
  const mid = (holdSheath.sheathStart! + holdSheath.start) / 2;
  const rawMid = beat.liYing(mid).pose;
  const solvedMid = drawnPose(mid);
  for (const k of ['armL', 'armLRoll', 'elbowL'] as const) expect(Math.abs((rawMid[k] ?? 0) - (solvedMid[k] ?? 0))).toBeLessThan(3);
});

test('从看见冷光到拔刀出鞘，画出来的手臂、胸一帧不跳 30° 以上', () => {
  let prev = drawnPose(30 / 60);
  for (let n = 31; n <= Math.ceil((times.hitT - 4 / 60) * 60); n++) {
    const cur = drawnPose(n / 60);
    for (const k of [...ARMS, 'twist', 'headYaw'] as const) expect(Math.abs((cur[k] ?? 0) - (prev[k] ?? 0)), `第 ${n} 帧 ${k}`).toBeLessThan(30);
    prev = cur;
  }
});
