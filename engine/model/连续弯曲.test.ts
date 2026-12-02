// 连续弯曲：离关节远的顶点和刚体一样，弯曲区里连续不裂，姿势为零时原样
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { BedrockBone, BonePose } from './基岩模型.tsx';
import { boneMatrixTable, deformBendChain, prepareBendChain } from './连续弯曲.ts';

const box = (origin: [number, number, number], size: [number, number, number]) => ({ origin, size, uv: [0, 0] as [number, number] });
// 上臂 y 5～10、前臂 y 0～5（肘在 y 5），前臂上挂一圈袖口（自己会转）
const bones: BedrockBone[] = [
  { name: 'Upper', pivot: [0, 10, 0], cubes: [box([-1, 5, -1], [2, 5, 2])] },
  { name: 'Lower', parent: 'Upper', pivot: [0, 5, 0], cubes: [box([-1, 0, -1], [2, 5, 2])] },
  { name: 'Cuff', parent: 'Lower', pivot: [0, 2, 0], cubes: [box([-1.5, 1, -1.5], [3, 2, 3])] },
];
const model = { bones, texW: 16, texH: 16 };
const chain = { bones: ['Upper', 'Lower'], extras: ['Cuff'], halfWidth: 1, slices: 6 };

const deformed = (pose: Record<string, BonePose>) => {
  const prepared = prepareBendChain(model, chain);
  const rest = boneMatrixTable(bones, prepared.owners);
  const current = boneMatrixTable(bones, prepared.owners, pose);
  return { prepared, rest, current, ...deformBendChain(prepared, rest, current) };
};
const vec = (a: Float32Array, i: number) => new THREE.Vector3().fromArray(a, i * 3);

describe('连续弯曲', () => {
  it('姿势为零时顶点不动', () => {
    const { prepared, position } = deformed({});
    for (let i = 0; i < prepared.vertexOwner.length; i++) expect(vec(position, i).distanceTo(vec(prepared.rest, i))).toBeLessThan(1e-5);
  });

  it('离肘远的顶点和刚体一样，袖口跟着前臂和自己的转角走', () => {
    const pose = { Upper: { rot: [20, 0, 10] }, Lower: { rot: [-90, 0, 0] }, Cuff: { rot: [0, 30, 0] } };
    const { prepared, rest, current, position } = deformed(pose);
    let checked = 0;
    for (let i = 0; i < prepared.vertexOwner.length; i++) {
      const p = vec(prepared.rest, i);
      const owner = prepared.owners[prepared.vertexOwner[i]!]!;
      // 弯曲区 y 4～6 以外
      const rigidOwner = p.y >= 6 ? 'Upper' : p.y <= 4 ? owner : null;
      if (!rigidOwner || (p.y >= 6 && owner !== 'Upper')) continue;
      const rigid = p.clone().applyMatrix4(current(rigidOwner).clone().multiply(rest(rigidOwner).clone().invert()));
      expect(vec(position, i).distanceTo(rigid)).toBeLessThan(1e-4);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('弯 90 度时同一个静止位置算出同一点，接缝不裂', () => {
    const { prepared, position } = deformed({ Lower: { rot: [-90, 0, 0] } });
    const byRest = new Map<string, THREE.Vector3>();
    let shared = 0;
    for (let i = 0; i < prepared.vertexOwner.length; i++) {
      if (prepared.owners[prepared.vertexOwner[i]!] === 'Cuff') continue;
      const key = vec(prepared.rest, i).toArray().map((x) => x.toFixed(4)).join(',');
      const seen = byRest.get(key);
      if (seen) (expect(vec(position, i).distanceTo(seen)).toBeLessThan(1e-5), shared++);
      else byRest.set(key, vec(position, i));
    }
    expect(shared).toBeGreaterThan(20);
  });
});
