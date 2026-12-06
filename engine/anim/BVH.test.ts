import { describe, expect, it } from 'vitest';
import { axisRotation, bvhJointIndex, bvhWorld, formatBvh, mulMat3, mulMat3Vec, parseBvh, sliceBvh } from './BVH.ts';

// 两节的小骨架：根带位置、ZXY 转；子关节只有转动、带末端
const SMALL = `HIERARCHY
ROOT Hips
{
  OFFSET 1 2 3
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT Leg
  {
    OFFSET 0 -10 0
    CHANNELS 3 Zrotation Yrotation Xrotation
    End Site
    {
      OFFSET 0 -5 0
    }
  }
}
MOTION
Frames: 2
Frame Time: 0.0333333
10 20 30 0 0 0 0 0 0
0 100 0 90 0 0 0 0 -90
`;

const near = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, Math.round(-Math.log10(eps))));

describe('BVH 读', () => {
  it('骨架、通道、帧', () => {
    const bvh = parseBvh(SMALL);
    expect(bvh.joints.map((j) => j.name)).toEqual(['Hips', 'Leg']);
    expect(bvh.joints[1]!.parent).toBe(0);
    expect(bvh.joints[1]!.channelStart).toBe(6);
    expect(bvh.joints[1]!.end).toEqual([0, -5, 0]);
    expect(bvh.channelCount).toBe(9);
    expect(bvh.frameCount).toBe(2);
    expect(bvh.frameTime).toBeCloseTo(1 / 30, 6);
    expect(bvhJointIndex(bvh, 'Leg')).toBe(1);
    expect(bvhJointIndex(bvh, '没有')).toBe(-1);
  });

  it('根的位置取通道值、不加 OFFSET；子关节用 OFFSET', () => {
    const w = bvhWorld(parseBvh(SMALL), 0);
    near(w.position[0]!, [10, 20, 30]);
    near(w.position[1]!, [10, 10, 30]);
    near(w.end[1]!, [10, 5, 30]);
  });

  it('转动按通道顺序连乘：根 Zrotation 90 把子关节的 −Y 转到 +X，子关节 Xrotation −90 再把末端转到 +Z（本地轴）', () => {
    const w = bvhWorld(parseBvh(SMALL), 1);
    // 根绕 Z 转 90：OFFSET (0,−10,0) → (10,0,0)
    near(w.position[1]!, [10, 100, 0]);
    // 子关节本地 Rx(−90)：(0,−5,0) → (0,0,5)；再经根的 Rz(90)：x、y 换，z 不动
    near(w.end[1]!, [10, 100, 5]);
  });

  it('ZXY 和 XYZ 的连乘顺序不同', () => {
    const zxy = mulMat3(mulMat3(axisRotation('Z', 30), axisRotation('X', 40)), axisRotation('Y', 50));
    const text = SMALL.replace('Frames: 2', 'Frames: 1').replace(/\n0 100 0 90 0 0 0 0 -90\n/, '\n').replace('10 20 30 0 0 0 0 0 0', '0 0 0 30 40 50 0 0 0');
    const w = bvhWorld(parseBvh(text), 0);
    near(w.position[1]!, mulMat3Vec(zxy, [0, -10, 0]));
  });

  it('非根关节带位置通道（Bandai Namco 那样）：平移取通道值', () => {
    const text = `HIERARCHY
ROOT A
{
  OFFSET 0 0 0
  CHANNELS 3 Xposition Yposition Zposition
  JOINT B
  {
    OFFSET 5 0 0
    CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
    End Site
    {
      OFFSET 1 0 0
    }
  }
}
MOTION
Frames: 1
Frame Time: 0.1
0 0 0 5 1 0 0 0 0
`;
    const w = bvhWorld(parseBvh(text), 0);
    near(w.position[1]!, [5, 1, 0]);
  });

  it('写回再读：骨架和帧一样；截一段', () => {
    const bvh = parseBvh(SMALL);
    const again = parseBvh(formatBvh(bvh));
    expect(again.joints).toEqual(bvh.joints);
    expect(Array.from(again.motion)).toEqual(Array.from(bvh.motion));
    const tail = sliceBvh(bvh, 1, 2);
    expect(tail.frameCount).toBe(1);
    near(bvhWorld(tail, 0).end[1]!, [10, 100, 5]);
    const every2 = sliceBvh(bvh, 0, 2, 2);
    expect(every2.frameCount).toBe(1);
    expect(every2.frameTime).toBeCloseTo(2 / 30, 6);
    near(bvhWorld(every2, 0).position[0]!, [10, 20, 30]);
  });

  it('坏文件报错', () => {
    expect(() => parseBvh('HIERARCHY ROOT A { OFFSET 0 0 0 }')).toThrow(/MOTION/);
    expect(() => parseBvh(SMALL.replace('Xrotation\n', 'Wrotation\n'))).toThrow(/通道/);
    expect(() => parseBvh(SMALL.replace('Frames: 2', 'Frames: 3'))).toThrow(/不够/);
  });
});
