import { describe, expect, it } from 'vitest';
import { parseBvh } from '../../engine/anim/BVH.ts';
import { BVH_PROFILES, figureJoints, retargetBvhFrame, retargetHuman, type BvhProfile } from './动捕换算.ts';
import { standPose, type FigurePose } from './骨架姿势.ts';

// 试验用的真人骨架（厘米、Y 朝上）：零位是站直、两手下垂，脸朝 +Z、左边在 +X（右手系）。腿、臂的通道 Yrotation Zrotation Xrotation（= 场景里的 Rz·Ry·Rx）
const JOINTS: [name: string, parent: string | null, offset: [number, number, number], channels: string, end?: [number, number, number]][] = [
  ['Hips', null, [0, 95, 0], 'Xposition Yposition Zposition Yrotation Xrotation Zrotation'],
  ['RightUpLeg', 'Hips', [-9, 0, 0], 'Yrotation Zrotation Xrotation'],
  ['RightLeg', 'RightUpLeg', [0, -43, 0], 'Yrotation Zrotation Xrotation'],
  ['RightFoot', 'RightLeg', [0, -43, 0], 'Yrotation Zrotation Xrotation'],
  ['RightToe', 'RightFoot', [0, -8, 12], 'Xrotation', [0, 0, 3]],
  ['LeftUpLeg', 'Hips', [9, 0, 0], 'Yrotation Zrotation Xrotation'],
  ['LeftLeg', 'LeftUpLeg', [0, -43, 0], 'Yrotation Zrotation Xrotation'],
  ['LeftFoot', 'LeftLeg', [0, -43, 0], 'Yrotation Zrotation Xrotation'],
  ['LeftToe', 'LeftFoot', [0, -8, 12], 'Xrotation', [0, 0, 3]],
  ['Spine', 'Hips', [0, 10, 0], 'Yrotation Xrotation Zrotation'],
  ['Neck', 'Spine', [0, 40, 0], 'Yrotation Xrotation Zrotation'],
  ['Head', 'Neck', [0, 10, 0], 'Yrotation Xrotation Zrotation', [0, 15, 0]],
  ['RightArm', 'Spine', [-18, 36, 0], 'Yrotation Zrotation Xrotation'],
  ['RightForeArm', 'RightArm', [0, -28, 0], 'Yrotation Zrotation Xrotation'],
  ['RightHand', 'RightForeArm', [0, -25, 0], 'Xrotation', [0, -8, 0]],
  ['LeftArm', 'Spine', [18, 36, 0], 'Yrotation Zrotation Xrotation'],
  ['LeftForeArm', 'LeftArm', [0, -28, 0], 'Yrotation Zrotation Xrotation'],
  ['LeftHand', 'LeftForeArm', [0, -25, 0], 'Xrotation', [0, -8, 0]],
];
// 这副骨架的点名同 LaFAN1，头关节本地 +Z 朝脸前、+Y 朝头顶
const TEST_PROFILE: BvhProfile = { ...BVH_PROFILES.LaFAN1, name: '试验', headFace: [0, 0, 1], headUp: [0, 1, 0] };

/** 一帧：没写的通道是 0（根的位置是 OFFSET）；值写成「关节.通道」→ 度或厘米 */
const bvhWith = (values: Record<string, number> = {}) => {
  const lines = ['HIERARCHY'];
  const write = (name: string, depth: number) => {
    const [, parent, offset, channels, end] = JOINTS.find(([n]) => n === name)!;
    const pad = '  '.repeat(depth);
    lines.push(`${pad}${parent ? 'JOINT' : 'ROOT'} ${name}`, `${pad}{`, `${pad}  OFFSET ${offset.join(' ')}`, `${pad}  CHANNELS ${channels.split(' ').length} ${channels}`);
    for (const [child, p] of JOINTS) if (p === name) write(child, depth + 1);
    if (end) lines.push(`${pad}  End Site`, `${pad}  {`, `${pad}    OFFSET ${end.join(' ')}`, `${pad}  }`);
    lines.push(`${pad}}`);
  };
  write('Hips', 0);
  const row: number[] = [];
  for (const [name, , offset, channels] of JOINTS)
    for (const c of channels.split(' ')) {
      const fallback = c.endsWith('position') ? offset['XYZ'.indexOf(c[0]!)]! : 0;
      row.push(values[`${name}.${c}`] ?? fallback);
    }
  lines.push('MOTION', 'Frames: 1', 'Frame Time: 0.0333333', row.join(' '));
  return parseBvh(lines.join('\n'));
};
const convert = (values: Record<string, number> = {}) => retargetBvhFrame(bvhWith(values), 0, { profile: TEST_PROFILE });

const expectPose = (pose: FigurePose, want: Partial<FigurePose>, eps = 0.15) => {
  for (const [key, v] of Object.entries(want)) {
    const got = (pose as unknown as Record<string, number>)[key] ?? 0;
    expect(Math.abs(got - (v as number)), `${key}：得 ${got}，该 ${v}`).toBeLessThanOrEqual(eps);
  }
};
const ZERO: Partial<FigurePose> = { pitch: 0, twist: 0, headPitch: 0, headYaw: 0, legR: 0, legRRoll: 0, legRYaw: 0, kneeR: 0, legL: 0, legLRoll: 0, legLYaw: 0, kneeL: 0, armR: 0, armRRoll: 0, armRYaw: 0, elbowR: 0, armL: 0, armLRoll: 0, armLYaw: 0, elbowL: 0 };

describe('动捕换算：BVH 一帧 → 骨架姿势（正负号、轴、零位）', () => {
  it('站直零位：各关节 0，脸朝 BVH 的 +Z = 场景 −Y（yaw 180），脚着地', () => {
    const r = convert();
    expectPose(r.pose, { ...ZERO, ground: 1 });
    expect(Math.abs(Math.abs(r.pose.yaw!) - 180)).toBeLessThan(0.15);
    expect(r.pose.loc).toEqual([0, 0, 0]);
    expect(r.bank).toBe(0);
  });

  it('给了 yaw 就转到那个朝向，别的不变', () => {
    const turned = retargetBvhFrame(bvhWith({ 'RightUpLeg.Xrotation': -90 }), 0, { profile: TEST_PROFILE, yaw: 30 });
    expect(turned.pose.yaw).toBe(30);
    expectPose(turned.pose, { ...ZERO, legR: 90 });
  });

  it('腿：往前抬 90 → leg 90；屈膝 90（小腿往后）→ knee 90；往外张 → roll 负；脚尖外撇 → legYaw 正', () => {
    expectPose(convert({ 'RightUpLeg.Xrotation': -90 }).pose, { ...ZERO, legR: 90 });
    expectPose(convert({ 'LeftUpLeg.Xrotation': -90 }).pose, { ...ZERO, legL: 90 });
    expectPose(convert({ 'RightLeg.Xrotation': 90 }).pose, { ...ZERO, kneeR: 90 });
    expectPose(convert({ 'RightUpLeg.Xrotation': -90, 'RightLeg.Xrotation': 90 }).pose, { ...ZERO, legR: 90, kneeR: 90 });
    expectPose(convert({ 'RightUpLeg.Zrotation': -30 }).pose, { ...ZERO, legRRoll: -30 });
    expectPose(convert({ 'LeftUpLeg.Zrotation': 30 }).pose, { ...ZERO, legLRoll: -30 });
    expectPose(convert({ 'RightUpLeg.Yrotation': -20 }).pose, { ...ZERO, legRYaw: 20 });
    expectPose(convert({ 'LeftUpLeg.Yrotation': 20 }).pose, { ...ZERO, legLYaw: 20 });
    expectPose(convert({ 'RightUpLeg.Xrotation': 30 }).pose, { ...ZERO, legR: -30 });
    // 站着膝反张 15°（小腿往前拐）：方块人的膝不能反折，当伸直，大腿也不跟着拧半圈
    expectPose(convert({ 'RightLeg.Xrotation': -15 }).pose, ZERO);
  });

  it('臂：往前平举 → arm 90；侧平举 → roll −90；举过头 → arm 180；肘往前折 90 → elbow 90；前臂往里横到肚子前 → armYaw', () => {
    expectPose(convert({ 'RightArm.Xrotation': -90 }).pose, { ...ZERO, armR: 90 });
    expectPose(convert({ 'LeftArm.Xrotation': -90 }).pose, { ...ZERO, armL: 90 });
    expectPose(convert({ 'RightArm.Zrotation': -60 }).pose, { ...ZERO, armRRoll: -60 });
    expectPose(convert({ 'LeftArm.Zrotation': 60 }).pose, { ...ZERO, armLRoll: -60 });
    expectPose(convert({ 'RightArm.Zrotation': -90 }).pose, { ...ZERO, armRRoll: -90 });
    expectPose(convert({ 'RightArm.Xrotation': -180 }).pose, { ...ZERO, armR: 180 });
    expectPose(convert({ 'RightArm.Xrotation': 40 }).pose, { ...ZERO, armR: -40 });
    expectPose(convert({ 'RightForeArm.Xrotation': -90 }).pose, { ...ZERO, elbowR: 90 });
    expectPose(convert({ 'LeftForeArm.Xrotation': -90 }).pose, { ...ZERO, elbowL: 90 });
    // 右前臂往 +X（BVH 里人的左边 = 往身子中间）横过去：上臂绕自己转 90°（armRYaw 90）再往前折
    expectPose(convert({ 'RightForeArm.Zrotation': 90 }).pose, { ...ZERO, elbowR: 90, armRYaw: 90 });
    expectPose(convert({ 'LeftForeArm.Zrotation': -90 }).pose, { ...ZERO, elbowL: 90, armLYaw: -90 });
  });

  it('躯干：胸往左拧 30 → twist 30；低头 20 → headPitch −20；往左转头 30 → headYaw 30', () => {
    expectPose(convert({ 'Spine.Yrotation': 30 }).pose, { ...ZERO, twist: 30 });
    expectPose(convert({ 'Head.Xrotation': 20 }).pose, { ...ZERO, headPitch: -20 });
    expectPose(convert({ 'Head.Yrotation': 30 }).pose, { ...ZERO, headYaw: 30 });
    // 拧胸带着头：头相对胸不转
    expectPose(convert({ 'Spine.Yrotation': 30, 'Head.Yrotation': -30 }).pose, { ...ZERO, twist: 30, headYaw: -30 });
  });

  it('以髋为轴前倾 30、两腿仍竖直 → pitch −30、两腿相对躯干往前 30；整个人往左转 90 → yaw −90；侧倒 → bank', () => {
    expectPose(convert({ 'Hips.Xrotation': 30, 'RightUpLeg.Xrotation': -30, 'LeftUpLeg.Xrotation': -30 }).pose, { ...ZERO, pitch: -30, legR: 30, legL: 30 });
    const turned = convert({ 'Hips.Yrotation': 90 });
    expectPose(turned.pose, ZERO);
    expect(turned.pose.yaw).toBeCloseTo(-90, 1);
    // 往人自己的左边（BVH +X）倒 20°：绕前后轴（BVH Z）转 +20 让头往 −X……人的左边是 +X，所以转 −20
    const leaning = convert({ 'Hips.Zrotation': -20 });
    expect(leaning.bank).toBeCloseTo(20, 1);
    expectPose(leaning.pose, ZERO);
  });

  it('躯干线站直也后仰的数据（CMU 的颈根在后颈）：给 trunkLean 就把躯干扳正，腿、臂、头相对躯干跟着换', () => {
    // 上身整个往后仰 12°、两腿仍竖直
    const values = { 'Hips.Xrotation': -12, 'RightUpLeg.Xrotation': 12, 'LeftUpLeg.Xrotation': 12 };
    expectPose(convert(values).pose, { ...ZERO, pitch: 12, legR: -12, legL: -12 });
    // 当它是这份数据的站直：躯干 0、腿 0；两臂顺着后仰的身子垂下，相对扳正的胸就是往前 12，头同理抬 12
    const upright = retargetBvhFrame(bvhWith(values), 0, { profile: TEST_PROFILE, trunkLean: 12 });
    expectPose(upright.pose, { ...ZERO, armR: 12, armL: 12, headPitch: 12 });
  });

  it('腾空：整个人往上 50 厘米 → ground 0，loc 抬起来；站着 ground 1', () => {
    const jump = convert({ 'Hips.Yposition': 145 });
    expect(jump.pose.ground).toBe(0);
    expect(jump.info.footLift).toBeGreaterThan(40);
    // 髋高 145 厘米 ÷（腿长 86 × 1.09）× 12 像素 − 12 像素，身高 1.875 格
    const px = 1.875 / 32;
    expect(jump.pose.loc[2]).toBeCloseTo((12 * px * 145) / (86 * 1.09) - 12 * px, 2);
    expect(convert({ 'Hips.Yposition': 98 }).pose.ground).toBe(1);
  });
});

describe('动捕换算：方块人自己的姿势转一圈回来（figureJoints → retargetHuman）', () => {
  const cases: Partial<FigurePose>[] = [
    { pitch: -20, twist: 30, yaw: 35, legR: 40, kneeR: 60, legRRoll: -10, legRYaw: 15, legL: -20, kneeL: 30, legLRoll: -5, legLYaw: -10, armR: 70, armRRoll: -30, armRYaw: 20, elbowR: 45, armL: -40, armLRoll: -15, armLYaw: -25, elbowL: 80, headPitch: 15, headYaw: -20 },
    { pitch: 150, twist: -40, yaw: -120, legR: 110, kneeR: 140, legL: 104, kneeL: 145, armR: 200, armRRoll: 10, elbowR: 40, armL: 70, armLRoll: 22, elbowL: 115, headPitch: -20 },
    { pitch: -6, twist: -46, legR: 70, kneeR: 100, legL: 40, kneeL: 90, armR: 26, armRRoll: 44, elbowR: 70, armL: 50, armLRoll: -60, elbowL: 30, headPitch: 6 },
    // 伸直的臂：取不绕竖轴转的解，原姿势的 armYaw 得是 0
    { pitch: 10, armR: 120, armRRoll: -40, armL: -30, armLRoll: 20, legR: 20, kneeR: 10, legL: -10, kneeL: 30 },
  ];
  it.each(cases.map((c, i) => [i, c] as const))('第 %i 个', (_, partial) => {
    const pose: FigurePose = { ...standPose([3, -2, 1]), ...partial, ground: 0 };
    const back = retargetHuman(figureJoints(pose), { floor: -100 });
    const want: Partial<FigurePose> = { ...ZERO, ...partial };
    delete want.yaw;
    expectPose(back.pose, want, 0.2);
    expect(Math.abs((((back.pose.yaw ?? 0) - (pose.yaw ?? 0) + 540) % 360) - 180)).toBeLessThan(0.2);
    expect(Math.abs(back.bank)).toBeLessThan(0.2);
  });
});
