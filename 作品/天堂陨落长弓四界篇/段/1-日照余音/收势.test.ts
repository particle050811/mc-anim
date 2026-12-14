import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { expect, it } from 'vitest';
import { boneGeometry } from '@engine/model/基岩模型.tsx';
import { boneMatrixTable, deformBendChain, prepareBendChain } from '@engine/model/连续弯曲.ts';
import { segFps, segFrameCount } from '@engine/段/段定义.ts';
import { splitCells } from '../../场/1-天陨/星弓/像素弓臂.ts';
import { gripDepth, relicGeometry } from '../../场/1-天陨/神弓.tsx';
import { witchRig } from '../../场/1-天陨/酒狐.tsx';
import seg from './段.ts';
import { quietWitch } from './收势.ts';

it('悬空收势逐帧检查断星与衣物、身体和四肢的三角面，只允许左手接触，握点不滑动', () => {
  const { model, units, chains } = witchRig;
  const bent = new Set(chains.flatMap(chain => chain.bones));
  const rigid = model.bones.flatMap(bone => {
    if (bent.has(bone.name)) return [];
    const geometry = boneGeometry(bone, model.texW, model.texH);
    return geometry ? [{ name: bone.name, geometry }] : [];
  });
  // 每帧只更新弯曲后的顶点，三角面的拓扑不变，包围盒树可以原位更新。
  const limbs = chains.map(chain => {
    const prepared = prepareBendChain(model, chain);
    const geometry = new T.BufferGeometry();
    const vertices = new T.BufferAttribute(prepared.rest.slice(), 3);
    geometry.setAttribute('position', vertices);
    const bounds = new MeshBVH(geometry, { indirect: true });
    geometry.boundsTree = bounds;
    return { prepared, geometry, vertices, bounds };
  });
  const rest = boneMatrixTable(model.bones, []);
  // 片尾早已结束回弹，断星的静止网格就是这一镜的实物形状。
  const prop = relicGeometry(splitCells());
  const tree = new MeshBVH(prop);
  const scale = new T.Matrix4().makeScale(units, units, units);
  const grip = new T.Vector3(-1, 1, 0).multiplyScalar(gripDepth * Math.SQRT1_2);
  const expected = new T.Vector3(0, -1, 0);
  try {
    for (let frame = 0; frame < segFrameCount(seg, segFps); frame++) {
      const state = quietWitch(frame / segFps);
      const bone = boneMatrixTable(model.bones, [], state.pose);
      const toProp = new T.Matrix4().compose(state.center, state.bowRotation, new T.Vector3().setScalar(state.artScale))
        .invert().multiply(scale);
      const contact: string[] = [];
      for (const { name, geometry } of rigid) {
        const transform = bone(name);
        if (Math.abs(transform.determinant()) < 1e-12) continue;
        const local = toProp.clone().multiply(transform);
        if (tree.intersectsGeometry(geometry, local)) contact.push(name);
        if (name === 'LeftHand') {
          expect(grip.clone().applyMatrix4(local.invert()).distanceTo(expected), '握点偏移，段内帧 ' + frame).toBeLessThan(1e-6);
        }
      }
      // 与画面使用同一份连续弯曲网格，不能拿关节两端的直方盒代替袖口和膝盖。
      for (const { prepared, geometry, vertices, bounds } of limbs) {
        vertices.array.set(deformBendChain(prepared, rest, bone).position);
        geometry.computeBoundingBox();
        bounds.refit();
        if (tree.intersectsGeometry(geometry, toProp)) contact.push(prepared.bones[0]!);
      }
      expect(contact, '接触部位，段内帧 ' + frame).toEqual(['LeftHand']);
    }
  } finally {
    for (const { geometry } of limbs) geometry.dispose();
    prop.dispose();
    for (const { geometry } of rigid) geometry.dispose();
  }
});
