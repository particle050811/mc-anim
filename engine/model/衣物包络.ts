import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { boneGeometry, type BedrockBone, type BedrockModel, type BonePose } from './基岩模型.tsx';
import { skeletonMatrix } from './基岩正解.ts';

const radPerDeg = Math.PI / 180;

type ShellSpec = { referenceBone: string; shellRoot: string; innerRoot: string; heights: number[]; rays: number; closedAbove: number };

// 与 engine/model/基岩正解.ts 的 skeletonMatrix 算式等价的缓存求解器：预建骨骼拓扑、每帧各骨骼只算一次并复用 scratch 对象，零行为变化且避免全量测试并发超时
const createPoseMatrixSolver = (model: BedrockModel, neededBoneNames: Iterable<string>) => {
  const boneByName = new Map(model.bones.map((bone) => [bone.name, bone]));
  const chainOrder: BedrockBone[] = [];
  const added = new Set<string>();
  const addWithParents = (name: string) => {
    if (added.has(name)) return;
    const bone = boneByName.get(name);
    if (!bone) throw new Error(`骨骼矩阵：模型里没有骨骼 ${name}`);
    if (bone.parent) addWithParents(bone.parent);
    added.add(name);
    chainOrder.push(bone);
  };
  for (const name of neededBoneNames) addWithParents(name);

  const indexByName = new Map(chainOrder.map((bone, index) => [bone.name, index]));
  const parentIndices = chainOrder.map((bone) => (bone.parent ? indexByName.get(bone.parent)! : -1));
  const parentPivots = chainOrder.map((bone) => (bone.parent ? boneByName.get(bone.parent)!.pivot : ([0, 0, 0] as const)));
  const rootMatrix = new Matrix4().makeRotationX(Math.PI / 2);
  const worldMatrices = chainOrder.map(() => new Matrix4());
  const localMatrix = new Matrix4();
  const scratchPos = new Vector3();
  const scratchQuat = new Quaternion();
  const scratchEuler = new Euler(0, 0, 0, 'ZYX');
  const scratchScale = new Vector3();

  return {
    indexOf: (name: string) => indexByName.get(name)!,
    worldMatrices,
    solve: (pose: Record<string, BonePose>) => {
      for (let i = 0; i < chainOrder.length; i++) {
        const bone = chainOrder[i]!;
        const parentIdx = parentIndices[i]!;
        const parentPivot = parentPivots[i]!;
        const p = pose[bone.name];
        const s = p?.scale ?? 1;
        if (typeof s === 'number') scratchScale.set(s, s, s);
        else scratchScale.set(s[0], s[1], s[2]);
        const rest = bone.rotation ?? [0, 0, 0];
        const ar = p?.rot ?? [0, 0, 0];
        const ap = p?.pos ?? [0, 0, 0];
        scratchPos.set(-(bone.pivot[0] - parentPivot[0]!) - ap[0]!, bone.pivot[1] - parentPivot[1]! + ap[1]!, bone.pivot[2] - parentPivot[2]! + ap[2]!);
        scratchEuler.set(-(rest[0] + ar[0]!) * radPerDeg, -(rest[1] + ar[1]!) * radPerDeg, (rest[2] + ar[2]!) * radPerDeg, 'ZYX');
        scratchQuat.setFromEuler(scratchEuler);
        localMatrix.compose(scratchPos, scratchQuat, scratchScale);
        worldMatrices[i]!.multiplyMatrices(parentIdx >= 0 ? worldMatrices[parentIdx]! : rootMatrix, localMatrix);
      }
    },
  };
};

export const bindShellProbe = (model: BedrockModel, { referenceBone, shellRoot, innerRoot, heights, rays, closedAbove }: ShellSpec) => {
  if (![referenceBone, shellRoot, innerRoot].every(name => model.bones.some(bone => bone.name === name)) || !Number.isInteger(rays) || rays < 3 || !heights.length || !heights.every(Number.isFinite) || !Number.isFinite(closedAbove)) throw Error('无效的布料包络配置');
  const bones = new Map(model.bones.map(bone => [bone.name, bone]));
  const under = (bone: BedrockBone, root: string): boolean => bone.name === root || !!bone.parent && under(bones.get(bone.parent)!, root);
  const parts = model.bones.flatMap(bone => {
    const skirt = under(bone, shellRoot);
    if (!skirt && !under(bone, innerRoot)) return [];
    const geometry = boneGeometry(bone, model.texW, model.texH);
    if (!geometry) return [];
    const position = geometry.getAttribute('position');
    const vertexCount = position.count;
    const localCoords = new Float64Array(vertexCount * 3);
    const transformedCoords = new Float64Array(vertexCount * 3);
    const restCoords = new Float64Array(vertexCount * 3);
    const restMatrix = skeletonMatrix(model, referenceBone, {}, 1).invert().multiply(skeletonMatrix(model, bone.name, {}, 1));
    const tmp = new Vector3();
    for (let index = 0; index < vertexCount; index++) {
      tmp.fromBufferAttribute(position, index);
      const off = index * 3;
      localCoords[off] = tmp.x;
      localCoords[off + 1] = tmp.y;
      localCoords[off + 2] = tmp.z;
      tmp.applyMatrix4(restMatrix);
      restCoords[off] = tmp.x;
      restCoords[off + 1] = tmp.y;
      restCoords[off + 2] = tmp.z;
    }
    const indices = Uint32Array.from(geometry.index!.array);
    geometry.dispose();
    return [{ name: bone.name, skirt, vertexCount, localCoords, transformedCoords, restCoords, indices }];
  });

  if (![true, false].every(kind => parts.some(part => part.skirt === kind))) throw Error('碰撞对缺少可采样几何');
  const solver = createPoseMatrixSolver(model, [referenceBone, ...parts.map((part) => part.name)]);
  const refIdx = solver.indexOf(referenceBone);
  const partBoneIndices = parts.map((part) => solver.indexOf(part.name));
  const heightArr = Float64Array.from(heights);
  const heightCount = heightArr.length;
  const eastArr = new Float64Array(rays);
  const northArr = new Float64Array(rays);
  for (let index = 0; index < rays; index++) {
    const angle = (index * 2 * Math.PI) / rays;
    eastArr[index] = Math.sin(angle);
    northArr[index] = Math.cos(angle);
  }
  const cloth = new Float64Array(heightCount * rays);
  const limbs = new Float64Array(heightCount * rays);
  const pelvisInv = new Matrix4();
  const relMatrix = new Matrix4();

  return (pose: Record<string, BonePose>) => {
    solver.solve(pose);
    pelvisInv.copy(solver.worldMatrices[refIdx]!).invert();
    cloth.fill(0);
    limbs.fill(0);
    let rise = 0, swing = 0;
    for (let partIdx = 0; partIdx < parts.length; partIdx++) {
      const part = parts[partIdx]!;
      relMatrix.multiplyMatrices(pelvisInv, solver.worldMatrices[partBoneIndices[partIdx]!]!);
      if (relMatrix.determinant() === 0) continue;
      const e = relMatrix.elements;
      const e0 = e[0]!, e1 = e[1]!, e2 = e[2]!, e3 = e[3]!;
      const e4 = e[4]!, e5 = e[5]!, e6 = e[6]!, e7 = e[7]!;
      const e8 = e[8]!, e9 = e[9]!, e10 = e[10]!, e11 = e[11]!;
      const e12 = e[12]!, e13 = e[13]!, e14 = e[14]!, e15 = e[15]!;
      const src = part.localCoords;
      const dst = part.transformedCoords;
      const rest = part.restCoords;
      const isSkirt = part.skirt;
      for (let v = 0; v < part.vertexCount; v++) {
        const off = v * 3;
        const x = src[off]!, y = src[off + 1]!, z = src[off + 2]!;
        const w = 1 / (e3 * x + e7 * y + e11 * z + e15);
        const tx = (e0 * x + e4 * y + e8 * z + e12) * w;
        const ty = (e1 * x + e5 * y + e9 * z + e13) * w;
        const tz = (e2 * x + e6 * y + e10 * z + e14) * w;
        dst[off] = tx;
        dst[off + 1] = ty;
        dst[off + 2] = tz;
        if (isSkirt) {
          const ry = rest[off + 1]!;
          if (ry < closedAbove) {
            const dy = ty - ry;
            if (dy > rise) rise = dy;
            const dSwing = Math.hypot(tx - rest[off]!, tz - rest[off + 2]!);
            if (dSwing > swing) swing = dSwing;
          }
        }
      }
      const depths = isSkirt ? cloth : limbs;
      const indices = part.indices;
      for (let index = 0; index < indices.length; index += 3) {
        const i0 = indices[index]! * 3;
        const i1 = indices[index + 1]! * 3;
        const i2 = indices[index + 2]! * 3;
        const x0 = dst[i0]!, y0 = dst[i0 + 1]!, z0 = dst[i0 + 2]!;
        const x1 = dst[i1]!, y1 = dst[i1 + 1]!, z1 = dst[i1 + 2]!;
        const x2 = dst[i2]!, y2 = dst[i2 + 1]!, z2 = dst[i2 + 2]!;
        const bottom = y0 < y1 ? (y0 < y2 ? y0 : y2) : (y1 < y2 ? y1 : y2);
        const top = y0 > y1 ? (y0 > y2 ? y0 : y2) : (y1 > y2 ? y1 : y2);
        for (let row = 0; row < heightCount; row++) {
          const height = heightArr[row]!;
          if (height < bottom || height >= top) continue;
          let count = 0;
          let sx = 0, sz = 0, ex = 0, ez = 0;
          if ((y0 > height) !== (y1 > height)) {
            const t = (height - y0) / (y1 - y0);
            sx = x0 + (x1 - x0) * t;
            sz = z0 + (z1 - z0) * t;
            count = 1;
          }
          if ((y1 > height) !== (y2 > height)) {
            const t = (height - y1) / (y2 - y1);
            const px = x1 + (x2 - x1) * t;
            const pz = z1 + (z2 - z1) * t;
            if (count === 0) { sx = px; sz = pz; count = 1; }
            else { ex = px; ez = pz; count = 2; }
          }
          if ((y2 > height) !== (y0 > height)) {
            const t = (height - y2) / (y0 - y2);
            const px = x2 + (x0 - x2) * t;
            const pz = z2 + (z0 - z2) * t;
            if (count === 0) { sx = px; sz = pz; count = 1; }
            else if (count === 1) { ex = px; ez = pz; count = 2; }
            else count = 3;
          }
          if (count !== 2) continue;
          const dx = ex - sx;
          const dz = ez - sz;
          const rowOff = row * rays;
          for (let column = 0; column < rays; column++) {
            const east = eastArr[column]!;
            const north = northArr[column]!;
            const first = sx * north - sz * east;
            const last = ex * north - ez * east;
            if ((first > 0) === (last > 0)) continue;
            const ratio = first / (first - last);
            const radius = (sx + ratio * dx) * east + (sz + ratio * dz) * north;
            const cell = rowOff + column;
            if (radius > depths[cell]!) depths[cell] = radius;
          }
        }
      }
    }
    let exposure = 0, where = '';
    for (let row = 0; row < heightCount; row++) {
      const height = heightArr[row]!;
      const rowOff = row * rays;
      for (let column = 0; column < rays; column++) {
        const cell = rowOff + column;
        const skin = limbs[cell]!;
        const fabric = cloth[cell]!;
        if ((height >= closedAbove || fabric > 0) && skin - fabric > exposure) {
          exposure = skin - fabric;
          where = `${height}/${column}`;
        }
      }
    }
    return { rise, swing, exposure, where };
  };
};
