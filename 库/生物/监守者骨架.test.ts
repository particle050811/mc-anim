// 监守者骨架：静止表和模型资产逐项相同；搬走基础姿势以后 wardenPose 和搬之前（下面 legacyPose 是 12-02 之前 监守者.tsx 的原文）逐位相同；
// 不用 three 的正向运动学和 监守者.tsx 用 three 拼的矩阵对得上。
import { describe, expect, it } from 'vitest';
import type { EntityModelData, EntityPart } from '@engine/model/实体模型.tsx';
import { type AnimDef, applyAnimation, mthCos, mthSin, restPose } from '@engine/anim/关键帧动画.ts';
import raw from 'asset:模型/角色/监守者';
import { wardenBodyPoint, wardenPose, type WardenFrame, type WardenProps } from './监守者.tsx';
import { wardenChest } from '../特效/监守者音爆过程.tsx';
import { WARDEN_REST, wardenBox, wardenChestPoint, wardenPartMatrices, wardenPointOn, wardenPurePose, type WardenLayer, type WardenPartName } from './监守者骨架.ts';
import { mulberry32 } from '@engine/core/数学.ts';

type Raw = { models: { 监守者: EntityModelData }; animations: Record<string, AnimDef> };
const DATA = raw as unknown as Raw;
const MODEL = DATA.models.监守者;

const DEG = Math.fround(0.017453292);
// 12-02 之前 监守者.tsx 的 wardenPose 原文（只把 WARDEN_ANIMS 换成 DATA.animations）
const legacyPose = (props: WardenProps) => {
  const age = props.sec * 20;
  const pose = restPose(MODEL.root);
  const { head, body, left_arm, right_arm, left_leg, right_leg, left_tendril, right_tendril } = pose;
  head.rot[0] = Math.fround((props.headPitch ?? 0) * DEG);
  head.rot[1] = Math.fround((props.headYaw ?? 0) * DEG);
  const ls = props.walkCycle?.legPhase ?? 0;
  const la = props.walkCycle?.amplitude ?? 0;
  const swingAmp = Math.min(0.5, 3 * la);
  const f1 = ls * 0.8662;
  const f2 = mthCos(f1);
  const f3 = mthSin(f1);
  const f4 = Math.min(0.35, swingAmp);
  head.rot[2] += 0.3 * f3 * swingAmp;
  head.rot[0] += 1.2 * mthCos(f1 + 1.5707964) * f4;
  body.rot[2] = 0.1 * f3 * swingAmp;
  body.rot[0] = 1 * f2 * f4;
  left_leg.rot[0] = 1 * f2 * swingAmp;
  right_leg.rot[0] = 1 * mthCos(f1 + 3.1415927) * swingAmp;
  left_arm.rot[0] = -(0.8 * f2 * swingAmp);
  left_arm.rot[2] = 0;
  right_arm.rot[0] = -(0.8 * f3 * swingAmp);
  right_arm.rot[2] = 0;
  left_arm.rot[1] = 0;
  left_arm.offset = [13, -13, 1];
  right_arm.rot[1] = 0;
  right_arm.offset = [-13, -13, 1];
  const idlePhase = age * 0.1;
  const gc = mthCos(idlePhase);
  const gs = mthSin(idlePhase);
  head.rot[2] += 0.06 * gc;
  head.rot[0] += 0.06 * gs;
  body.rot[2] += 0.025 * gs;
  body.rot[0] += 0.025 * gc;
  const tf = (props.tendril ?? 0) * Math.fround(Math.cos(age * 2.25) * Math.PI * 0.10000000149011612);
  left_tendril.rot[0] = tf;
  right_tendril.rot[0] = -tf;
  const A = DATA.animations;
  if (props.攻击 !== undefined) applyAnimation(pose, A.攻击!, props.攻击);
  if (props.音爆 !== undefined) applyAnimation(pose, A.音爆!, props.音爆);
  if (props.挖地 !== undefined) applyAnimation(pose, A.挖地!, props.挖地);
  if (props.钻出 !== undefined) applyAnimation(pose, A.钻出!, props.钻出);
  if (props.吼叫 !== undefined) applyAnimation(pose, A.吼叫!, props.吼叫);
  if (props.嗅 !== undefined) applyAnimation(pose, A.嗅!, props.嗅);
  return pose;
};

const randomProps = (r: () => number, vanilla: boolean): WardenProps => {
  const p: WardenProps = { sec: r() * 40 };
  if (r() < 0.5) p.walkCycle = { legPhase: r() * 30, amplitude: r() };
  if (r() < 0.5) p.headYaw = (r() - 0.5) * 120;
  if (r() < 0.5) p.headPitch = (r() - 0.5) * 80;
  if (r() < 0.5) p.tendril = r();
  if (vanilla) for (const [k, len] of [['攻击', 0.34], ['音爆', 3], ['挖地', 5], ['钻出', 6.7], ['吼叫', 4.2], ['嗅', 4.2]] as const) if (r() < 0.3) p[k] = r() * len * 1.1;
  return p;
};

describe('监守者骨架', () => {
  it('静止表 = 模型资产（位置、方盒、父子）', () => {
    const seen: string[] = [];
    const walk = (part: EntityPart) => {
      const rest = WARDEN_REST[part.name as WardenPartName];
      expect(rest, part.name).toBeDefined();
      seen.push(part.name);
      expect(rest.offset).toEqual(part.pose.offset);
      expect(part.pose.rot).toEqual([0, 0, 0]);
      expect(rest.cubes.map((c) => ({ from: c.from, size: c.size }))).toEqual(part.cubes.map((c) => ({ from: c.from, size: c.size })));
      for (const c of part.cubes) expect(c.grow).toEqual([0, 0, 0]);
      expect([...rest.children]).toEqual(part.children.map((c) => c.name));
      part.children.forEach(walk);
    };
    walk(MODEL.root);
    expect(seen.sort()).toEqual(Object.keys(WARDEN_REST).sort());
  });

  it('不给姿势层、animGain 时 wardenPose 和搬之前逐位相同（3000 组随机输入，含原版关键帧动画）', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 3000; i++) {
      const props = randomProps(r, true);
      expect(wardenPose(props)).toEqual(legacyPose(props));
    }
  });

  it('animGain = 1 和不给一样；= 2 时原版动画的增量翻倍', () => {
    const base = { sec: 3, 吼叫: 1.6 };
    expect(wardenPose({ ...base, animGain: { 吼叫: 1 } })).toEqual(wardenPose(base));
    const rest = wardenPose({ sec: 3 });
    const one = wardenPose(base);
    const two = wardenPose({ ...base, animGain: { 吼叫: 2 } });
    for (const part of ['body', 'head', 'right_arm'] as const)
      for (let i = 0; i < 3; i++) expect(two[part]!.rot[i]! - rest[part]!.rot[i]!).toBeCloseTo(2 * (one[part]!.rot[i]! - rest[part]!.rot[i]!), 9);
  });

  it('姿势层：rot 按度加、pos 按像素加、scale 乘', () => {
    const layer: WardenLayer = { body: { rot: [30, 0, -10], pos: [0, 2, -3] }, right_leg: { scale: [1, 0.8, 1] } };
    const a = wardenPose({ sec: 1 });
    const b = wardenPose({ sec: 1, layer });
    expect(b.body!.rot[0]! - a.body!.rot[0]!).toBeCloseTo((30 * Math.PI) / 180, 12);
    expect(b.body!.rot[2]! - a.body!.rot[2]!).toBeCloseTo((-10 * Math.PI) / 180, 12);
    expect(b.body!.offset).toEqual([a.body!.offset[0]!, a.body!.offset[1]! + 2, a.body!.offset[2]! - 3]);
    expect(b.right_leg!.scale).toEqual([1, 0.8, 1]);
  });

  it('正向运动学 = three 拼的矩阵（身子方盒中心、胸口；随机姿势层、朝向、前栽）', () => {
    const r = mulberry32(11);
    for (let i = 0; i < 300; i++) {
      const props = randomProps(r, false);
      const layer: WardenLayer = { bone: { rot: [(r() - 0.5) * 60, 0, (r() - 0.5) * 20], pos: [0, (r() - 0.5) * 6, (r() - 0.5) * 6] }, body: { rot: [(r() - 0.5) * 90, (r() - 0.5) * 60, (r() - 0.5) * 30] } };
      const f: WardenFrame = { p: [(r() - 0.5) * 50, (r() - 0.5) * 50, r() * 5], entityYaw: r() * 360, forwardLean: (r() - 0.5) * 30, props: { ...props, layer } };
      const mats = wardenPartMatrices(f);
      const torso = wardenPointOn(mats, 'body', [0, -2.5, 1.5]);
      const three = wardenBodyPoint(f);
      for (let k = 0; k < 3; k++) expect(torso[k]).toBeCloseTo(three[k]!, 9);
      const chest = wardenChestPoint(f, 0.5, mats);
      const chest3 = wardenChest(f, 0.5);
      for (let k = 0; k < 3; k++) expect(chest[k]).toBeCloseTo(chest3[k]!, 9);
    }
  });

  it('碰撞箱：站直 = 脚底上 0.9×2.9；整只往上抬 5 格，箱子跟着抬', () => {
    const stand = wardenBox({ p: [3, 4, 1], entityYaw: 0, props: { sec: 0 } });
    expect(stand.height).toBeCloseTo(2.9, 1);
    expect(stand.width).toBe(0.9);
    expect(stand.base[2]).toBeCloseTo(1, 2);
    expect(stand.base[0]).toBeCloseTo(3, 1);
    const up = wardenBox({ p: [3, 4, 6], entityYaw: 90, props: { sec: 0 } });
    expect(up.base[2]).toBeCloseTo(6, 2);
    // 弓身 50°：变矮
    const bow = wardenBox({ p: [0, 0, 0], entityYaw: 0, props: { sec: 0, layer: { body: { rot: [50, 0, 0] } } } });
    expect(bow.height).toBeLessThan(2.6);
    // 纯姿态和三维矩阵用的是同一份
    expect(wardenPurePose({ sec: 2, layer: { head: { rot: [10, 0, 0] } } }).head!.rot[0]).toBeCloseTo(wardenPose({ sec: 2, layer: { head: { rot: [10, 0, 0] } } }).head!.rot[0]!, 12);
  });
});
