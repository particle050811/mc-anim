// 连续弯曲：离关节远的顶点和刚体一样，弯曲区里连续不裂，姿势为零时原样
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { BedrockBone, BonePose } from './基岩模型.tsx';
import { boneMatrixTable, deformBendChain, prepareBendChain, type PreparedChain } from './连续弯曲.ts';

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

/** 照定义用 three 的向量、四元数逐个顶点算：成品是拆成标量、去重过的，每个比特都要和它一样 */
const deformByVectors = (prepared: PreparedChain, restMatrix: (name: string) => THREE.Matrix4, currentMatrix: (name: string) => THREE.Matrix4) => {
  const { bones: chainBones, joints, owners, ownerSegment } = prepared;
  const motionOf = (name: string) => currentMatrix(name).clone().multiply(restMatrix(name).clone().invert());
  const motion = chainBones.map(motionOf);
  const steps = joints.map((j, k) => {
    const [t, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    motion[k]!.clone().invert().multiply(motion[k + 1]!).decompose(t, q, s);
    return { q, s, tau: j.pivot.clone().multiply(s).applyQuaternion(q).add(t).sub(j.pivot), pivot: j.pivot };
  });
  const extraMotion = owners.map((name, o) => (o < chainBones.length ? null : motion[ownerSegment[o]!]!.clone().invert().multiply(motionOf(name))));
  const rootNormal = new THREE.Matrix3().getNormalMatrix(motion[0]!);
  const count = prepared.vertexOwner.length, position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const p = vec(prepared.rest, v), n = vec(prepared.normals, v), e = extraMotion[prepared.vertexOwner[v]!];
    if (e) (p.applyMatrix4(e), n.applyMatrix3(new THREE.Matrix3().getNormalMatrix(e)));
    for (let k = steps.length - 1; k >= 0; k--) {
      const w = prepared.weights[v * steps.length + k]!, st = steps[k]!;
      if (w === 0) continue;
      const q = new THREE.Quaternion().slerp(st.q, w), s = new THREE.Vector3(1 + (st.s.x - 1) * w, 1 + (st.s.y - 1) * w, 1 + (st.s.z - 1) * w);
      p.sub(st.pivot).multiply(s).applyQuaternion(q).add(st.pivot).addScaledVector(st.tau, w);
      n.applyQuaternion(q);
    }
    p.applyMatrix4(motion[0]!).toArray(position, v * 3);
    n.applyMatrix3(rootNormal).normalize().toArray(normal, v * 3);
  }
  return { position, normal };
};
const bits = (a: Float32Array) => new Uint32Array(a.buffer, a.byteOffset, a.length);

describe('连续弯曲', () => {
  it('和照定义写的向量版逐位相同：两节带袖口、三节带缩放', () => {
    const spin = (seed: number): BonePose => ({ rot: [0, 1, 2].map((k) => 150 * Math.sin(seed * 7.3 + k * 2.1)), pos: [Math.sin(seed), Math.cos(seed * 3), 0.3 * seed] });
    const three: BedrockBone[] = [...bones.slice(0, 2), { name: 'Hand', parent: 'Lower', pivot: [0.5, 1, 0.2], rotation: [5, -10, 20], cubes: [box([-1, -3, -1], [2, 4, 2])] }, { name: 'Ring', parent: 'Hand', pivot: [0, -1, 0], cubes: [box([-1.2, -2, -1.2], [2.4, 1, 2.4])] }];
    const cases = [{ model, chain }, { model: { bones: three, texW: 16, texH: 16 }, chain: { bones: ['Upper', 'Lower', 'Hand'], extras: ['Ring'], halfWidth: 1.4, slices: 5 } }];
    for (const one of cases) {
      const prepared = prepareBendChain(one.model, one.chain), rest = boneMatrixTable(one.model.bones, prepared.owners);
      expect(prepared.distinct.source.length).toBeLessThan(prepared.vertexOwner.length / 2);
      for (let seed = 0; seed < 12; seed++) {
        const pose = Object.fromEntries(prepared.owners.map((name, i) => [name, seed ? { ...spin(seed + i * 0.37), scale: seed % 3 ? 1 : [1, 0.6 + 0.1 * i, 1.2] as [number, number, number] } : {}]));
        const current = boneMatrixTable(one.model.bones, prepared.owners, pose);
        const [made, wanted] = [deformBendChain(prepared, rest, current), deformByVectors(prepared, rest, current)];
        expect(bits(made.position)).toEqual(bits(wanted.position));
        expect(bits(made.normal)).toEqual(bits(wanted.normal));
      }
    }
  });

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
