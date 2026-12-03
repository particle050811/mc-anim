// 史蒂夫的关节：膝是 0 时根矩阵和库里原版那套一模一样；蹲腿角让脚底在髋正下方；髋跟着膝弯往下沉；画出来的脚底就在脚底算法说的地方；盔甲块怎么跟关节。
import { describe, expect, it } from 'vitest';
import { stevePose, steveRootMatrix } from '@库/角色/史蒂夫.tsx';
import { bendVertex } from '@库/角色/弯折.ts';
import { joints, jointRootMatrix, meshSection, footOffset, legExtend, squatLegAngle, hipHeight } from './史蒂夫关节.ts';

describe('史蒂夫关节', () => {
  it('膝弯了以后画出来的脚底（弯折.ts 弯过去的腿）就在 footOffset 说的地方：脚在弯曲区以外，跟着小腿绕铰链转满角', () => {
    const { cut, halfWidth } = joints.knee;
    expect(cut + halfWidth).toBeLessThan(12 - 2);
    for (const knee of [10, 30, 60, 90, 120]) {
      const mapVertex = bendVertex({ ...joints.knee, angle: (knee * Math.PI) / 180 });
      const { alongLeg, 后: back } = footOffset(knee);
      // 脚底中心、脚尖、脚跟（腿方盒底面 y = 12，z 0、−2、+2）
      for (const z of [0, -2, 2]) {
        const [, y, zBent] = mapVertex({ p: [0, 12, z], uv: [0, 0], n: [0, 1, 0] }).p;
        const [c, s] = [Math.cos((knee * Math.PI) / 180), Math.sin((knee * Math.PI) / 180)];
        expect(y).toBeCloseTo(alongLeg - z * s, 9);
        expect(zBent).toBeCloseTo(back + z * c, 9);
      }
    }
  });

  it('蹲下时画出来最低的还是脚底：弯过去的膝（连裤子那层）不比脚底的角低', () => {
    // 腿的外层方盒（x ±2.25、y −0.25～12.25、z ±2.25）的各面，大腿抬到蹲腿角
    const [low, high] = [-2.25, 2.25];
    const corners = (y: number) => [low, high].flatMap((x) => [low, high].map((z) => [x, y, z]));
    const faceStrip = (fixedAxis: 0 | 2, value: number) =>
      Array.from({ length: 50 }, (_, i) => -0.25 + (12.5 * i) / 49).flatMap((y) => [low, high].map((w) => (fixedAxis === 0 ? [value, y, w] : [w, y, value])));
    const points = [...corners(-0.25), ...corners(12.25), ...faceStrip(0, low), ...faceStrip(0, high), ...faceStrip(2, low), ...faceStrip(2, high)];
    for (const knee of [30, 60, 90, 120]) {
      const mapVertex = bendVertex({ ...joints.knee, angle: (knee * Math.PI) / 180 });
      const legRad = (squatLegAngle(knee) * Math.PI) / 180;
      const depth = (p: readonly number[]) => p[1]! * Math.cos(legRad) + p[2]! * Math.sin(legRad);
      const bentDepth = (p: number[]) => depth(mapVertex({ p, uv: [0, 0], n: [0, 1, 0] }).p);
      const footDepth = Math.max(...corners(12.25).map(bentDepth));
      expect(Math.max(...points.map(bentDepth))).toBeCloseTo(footDepth, 9);
    }
  });

  it('膝是 0 时根矩阵同 steveRootMatrix（腿怎么摆、前倾、贴不贴地都一样）', () => {
    for (const poseOverride of [{}, { legR: 40, legL: -40, ground: 1 }, { legR: 40, legL: -40, ground: 0.5, pitch: -12 }, { legR: -70, legL: -70, ground: 1 }]) {
      const pose = { ...stevePose([3, 4, 5], 30), ...poseOverride };
      const [firstMatrix, steveElems] = [jointRootMatrix(pose).elements, steveRootMatrix(pose).elements];
      firstMatrix.forEach((v, i) => expect(v).toBeCloseTo(steveElems[i]!, 9));
    }
  });

  it('蹲腿角：大腿抬到这个角，脚底中心在髋正下方；膝越弯髋越低', () => {
    let prevHeight = 12;
    for (const knee of [30, 60, 90, 120]) {
      const legPitch = squatLegAngle(knee);
      expect(legExtend(legPitch, knee).前).toBeCloseTo(0, 9);
      const height = hipHeight({ ...stevePose([0, 0, 0], 0), legR: legPitch, legL: legPitch, kneeR: knee, kneeL: knee, ground: 1 });
      expect(height).toBeLessThan(prevHeight);
      prevHeight = height;
    }
  });

  it('盔甲块跟关节：跨过关节的正方盒折，斜的、只探过一点的整块跟上半节', () => {
    const slab = (low: number, height: number, n: number[] = [0, 0, 1]) => [low, height, low, height].flatMap((y, i) => [i < 2 ? -2 : 2, y, 3, 0, 0, ...n]);
    expect(meshSection(slab(-2.7, 11.3), joints.knee.cut)).toBe('弯');
    expect(meshSection(slab(-2, 5), joints.elbow.cut)).toBe('上');
    expect(meshSection(slab(-5, 10, [0, 0.6, 0.8]), joints.elbow.cut)).toBe('上');
    expect(meshSection(slab(7, 12.5), joints.knee.cut)).toBe('下');
  });
});
