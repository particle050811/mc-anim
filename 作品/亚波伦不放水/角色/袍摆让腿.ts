// 袍摆让腿（用户 11-11「跳舞这里衣服穿模了」）：娘化亚波伦的长袍下摆是挂在 DownBody 下的一圈硬片（Skirt → 前 FrontSkirt、后 BackSkirt、
// 左右 LeftSkirt/RightSkirt，每片三节，到脚踝上面），不跟腿走；手摆的腿一叉开、一提膝，腿就从侧片、前片里戳出来。
// 包里的 walk、run 是把 FrontSkirt、BackSkirt 绕腰上的轴往前后甩（rot x 跟着腿摆），侧片两份副本挂在前后片下面跟着张开（RightSkirt2、RightSkirt3）；
// 这里照这个路子，按这一刻腿的方盒算出每组最少要甩多少：
//   侧：LeftSkirt 三份副本、前后两角（bone30、bone131）绕 Z 往外张；张开后前后正中那片（bone27、bone128）横向放宽、平移，盖住和两角之间的缝；
//   前、后：FrontSkirt、BackSkirt 绕 X 往前、往后甩（同 walk）。
// 判据：腿方盒表面的采样点落在某片的范围里（沿片面的两个方向），就不许越过这片的外表面（留 outerMargin 像素）。最少角用二分找，结果只看姿势表、和取帧顺序无关。
// 骨骼的算式同 engine/model/基岩正解.ts（测试里对过）；按组预建骨骼树并按腿方盒投影范围做精确粗筛，热路径零分配，与逐片逐点算式逐比特等价。
import * as THREE from 'three';
import type { BedrockBone, BedrockCube, BonePose } from '@engine/model/基岩模型.tsx';

type BoneTable = Readonly<Record<string, BonePose>>;
type BoneModel = { bones: readonly BedrockBone[] };

const radPerDeg = Math.PI / 180;
/** 腿上的点离片的外表面至少这么远（像素）才算盖住 */
const outerMargin = 0.15;
/** 正中片和两角在下摆处至少叠这么宽（像素）；站着时叠得比这窄的，照站着的 */
const overlapCap = 1;
/** 一组最多甩多少度（再多也不找了，按最大的算） */
const maxAngle = 75;
/** 方盒粗筛的浮点安全余量：只放宽粗筛边界，精算仍用原精确不等式 */
const cullEps = 1e-9;

const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler(0, 0, 0, 'ZYX');
const tmpScale = new THREE.Vector3();
const tmpMat = new THREE.Matrix4();
const tmpSkirtInv = new THREE.Matrix4();
const tmpLegMat = new THREE.Matrix4();

/** 一根骨骼相对父骨骼的矩阵（同 基岩正解.ts 的 skeletonMatrix 里每一节），写入 out */
const writeLocalMatrix = (out: THREE.Matrix4, bone: BedrockBone, parentPivot: readonly number[], p: BonePose | undefined): THREE.Matrix4 => {
  const rest = bone.rotation;
  const ar = p?.rot;
  const ap = p?.pos;
  const s = p?.scale;
  const dx = -(bone.pivot[0] - parentPivot[0]!);
  const dy = bone.pivot[1] - parentPivot[1]!;
  const dz = bone.pivot[2] - parentPivot[2]!;
  tmpPos.set(ap ? dx - ap[0]! : dx, ap ? dy + ap[1]! : dy, ap ? dz + ap[2]! : dz);
  const rx = (rest ? rest[0] : 0) + (ar ? ar[0]! : 0);
  const ry = (rest ? rest[1] : 0) + (ar ? ar[1]! : 0);
  const rz = (rest ? rest[2] : 0) + (ar ? ar[2]! : 0);
  tmpEuler.set(-rx * radPerDeg, -ry * radPerDeg, rz * radPerDeg, 'ZYX');
  tmpQuat.setFromEuler(tmpEuler);
  if (s === undefined) tmpScale.set(1, 1, 1);
  else if (typeof s === 'number') tmpScale.set(s, s, s);
  else tmpScale.set(s[0], s[1], s[2]);
  return out.compose(tmpPos, tmpQuat, tmpScale);
};

/** 方盒在自己骨骼坐标里的范围 [min, max]（原点 = pivot，X 取负，同 描边面），计 inflate */
const boxRange = (bone: BedrockBone, c: BedrockCube): [THREE.Vector3, THREE.Vector3] => {
  const f = c.inflate ?? 0;
  const [o, s] = [c.origin, c.size];
  return [
    new THREE.Vector3(-(o[0] + s[0]) + bone.pivot[0] - f, o[1] - bone.pivot[1] - f, o[2] - bone.pivot[2] - f),
    new THREE.Vector3(-o[0] + bone.pivot[0] + f, o[1] + s[1] - bone.pivot[1] + f, o[2] + s[2] - bone.pivot[2] + f),
  ];
};

type ChainStep = { bone: BedrockBone; parentPivot: readonly number[]; restLocal: THREE.Matrix4 };

/** 按祖先（不含）到目标骨骼的拓扑树节点，父总在子前面 */
type TreeNode = {
  bone: BedrockBone;
  parentIdx: number;
  parentPivot: readonly number[];
  restLocal: THREE.Matrix4;
  worldMat: THREE.Matrix4;
  invMat: THREE.Matrix4;
  needsInv: boolean;
};

type SkirtPiece = {
  bone: string;
  nodeIdx: number;
  a1: 0 | 1 | 2;
  a2: 0 | 1 | 2;
  axis: 0 | 1 | 2;
  min1: number;
  max1: number;
  min2: number;
  max2: number;
  face: number;
  outerSign: 1 | -1;
  /** 腿上的点最多能越过外表面多少（像素）：一般是 −outerMargin；站着时就已经越过一点的片照站着时的放宽，站姿不改 */
  tol: number;
};

type ClothGroup = {
  name: keyof Angles;
  hinges: string[];
  /** 只在 前/后 组用到对应 midGroups[midIndex]；左/右 组的片不挂在 bone27/bone128 下，无需 correctMid */
  midIndex: 0 | 1 | -1;
  pieces: SkirtPiece[];
  tree: TreeNode[];
  /** 每片 12 个标量：[a1 行 4, a2 行 4, axis 行 4]，由 updateGroupInv 填充 */
  invRows: Float64Array;
  /** 每片 7 个标量：[min1, max1, min2, max2, face, outerSign, tol] */
  pieceBounds: Float64Array;
  /** 粗筛时复用的命中片下标列表 */
  activePieces: Int32Array;
};

type LegCubeSpec = {
  /** 该方盒采样点在全局 legBuf 中的起止点号 [startPoint, endPoint) */
  startPoint: number;
  endPoint: number;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
};

type LegBoneBatch = {
  chain: ChainStep[];
  /** 局部坐标平铺 [x0, y0, z0, ...] */
  coords: Float64Array;
  cubes: LegCubeSpec[];
};

type MidEdgeSpec = {
  pivotBone: string;
  tree: TreeNode[];
  midBottomIdx: number;
  leftCornerIdx: number;
  rightCornerIdx: number;
  /** [midBottom 4角×3, leftCorner 4角×3, rightCorner 4角×3] */
  corners: Float64Array;
  staticLeft: number;
  staticRight: number;
};

/** 前、后正中那一串（顶节、下摆节）和左右两角的下摆节 */
const midGroups = [
  ['bone27', 'bone29', 'bone32', 'bone127'],
  ['bone128', 'bone130', 'bone133', 'bone136'],
] as const;

const evalChain = (out: THREE.Matrix4, chain: readonly ChainStep[], t: BoneTable): THREE.Matrix4 => {
  out.identity();
  for (let i = 0; i < chain.length; i++) {
    const step = chain[i]!;
    const p = t[step.bone.name];
    out.multiply(p === undefined ? step.restLocal : writeLocalMatrix(tmpMat, step.bone, step.parentPivot, p));
  }
  return out;
};

const evalTree = (tree: readonly TreeNode[], t: BoneTable) => {
  for (let i = 0; i < tree.length; i++) {
    const node = tree[i]!;
    const p = t[node.bone.name];
    const local = p === undefined ? node.restLocal : writeLocalMatrix(tmpMat, node.bone, node.parentPivot, p);
    if (node.parentIdx < 0) node.worldMat.copy(local);
    else node.worldMat.multiplyMatrices(tree[node.parentIdx]!.worldMat, local);
    if (node.needsInv) node.invMat.copy(node.worldMat).invert();
  }
};

const updateGroupInv = (group: ClothGroup, t: BoneTable) => {
  evalTree(group.tree, t);
  const rows = group.invRows;
  const pieces = group.pieces;
  for (let j = 0, off = 0; j < pieces.length; j++, off += 12) {
    const piece = pieces[j]!;
    const e = group.tree[piece.nodeIdx]!.invMat.elements;
    const a1 = piece.a1;
    const a2 = piece.a2;
    const ax = piece.axis;
    rows[off] = e[a1]!;
    rows[off + 1] = e[a1 + 4]!;
    rows[off + 2] = e[a1 + 8]!;
    rows[off + 3] = e[a1 + 12]!;
    rows[off + 4] = e[a2]!;
    rows[off + 5] = e[a2 + 4]!;
    rows[off + 6] = e[a2 + 8]!;
    rows[off + 7] = e[a2 + 12]!;
    rows[off + 8] = e[ax]!;
    rows[off + 9] = e[ax + 4]!;
    rows[off + 10] = e[ax + 8]!;
    rows[off + 11] = e[ax + 12]!;
  }
};

/** 这一刻腿在 Skirt 坐标里的采样点和各方盒 OBB（中心 + 三半轴向量，每盒 12 个标量），一帧算一次 */
const writePosedLegPoints = (
  outCoords: Float64Array,
  outBoxObb: Float64Array,
  skirtChain: readonly ChainStep[],
  batches: readonly LegBoneBatch[],
  t: BoneTable,
) => {
  evalChain(tmpSkirtInv, skirtChain, t).invert();
  let dst = 0;
  let obbDst = 0;
  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b]!;
    evalChain(tmpLegMat, batch.chain, t);
    tmpLegMat.premultiply(tmpSkirtInv);
    const e = tmpLegMat.elements;
    const m0 = e[0]!, m1 = e[1]!, m2 = e[2]!;
    const m4 = e[4]!, m5 = e[5]!, m6 = e[6]!;
    const m8 = e[8]!, m9 = e[9]!, m10 = e[10]!;
    const m12 = e[12]!, m13 = e[13]!, m14 = e[14]!;
    const src = batch.coords;
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i]!, y = src[i + 1]!, z = src[i + 2]!;
      outCoords[dst++] = m0 * x + m4 * y + m8 * z + m12;
      outCoords[dst++] = m1 * x + m5 * y + m9 * z + m13;
      outCoords[dst++] = m2 * x + m6 * y + m10 * z + m14;
    }
    for (let c = 0; c < batch.cubes.length; c++) {
      const cube = batch.cubes[c]!;
      // OBB 中心
      outBoxObb[obbDst++] = m0 * cube.cx + m4 * cube.cy + m8 * cube.cz + m12;
      outBoxObb[obbDst++] = m1 * cube.cx + m5 * cube.cy + m9 * cube.cz + m13;
      outBoxObb[obbDst++] = m2 * cube.cx + m6 * cube.cy + m10 * cube.cz + m14;
      // 三条半轴向量 u, v, w
      outBoxObb[obbDst++] = m0 * cube.hx;
      outBoxObb[obbDst++] = m1 * cube.hx;
      outBoxObb[obbDst++] = m2 * cube.hx;
      outBoxObb[obbDst++] = m4 * cube.hy;
      outBoxObb[obbDst++] = m5 * cube.hy;
      outBoxObb[obbDst++] = m6 * cube.hy;
      outBoxObb[obbDst++] = m8 * cube.hz;
      outBoxObb[obbDst++] = m9 * cube.hz;
      outBoxObb[obbDst++] = m10 * cube.hz;
    }
  }
};

/** 单点针对指定片子集（或全部片）是否穿出且未被盖住 */
const isPointExposedFull = (invRows: Float64Array, pieceBounds: Float64Array, pieceCount: number, px: number, py: number, pz: number): boolean => {
  let pierced = false;
  for (let j = 0, rOff = 0, bOff = 0; j < pieceCount; j++, rOff += 12, bOff += 7) {
    const q1 = invRows[rOff]! * px + invRows[rOff + 1]! * py + invRows[rOff + 2]! * pz + invRows[rOff + 3]!;
    if (q1 < pieceBounds[bOff]! || q1 > pieceBounds[bOff + 1]!) continue;
    const q2 = invRows[rOff + 4]! * px + invRows[rOff + 5]! * py + invRows[rOff + 6]! * pz + invRows[rOff + 7]!;
    if (q2 < pieceBounds[bOff + 2]! || q2 > pieceBounds[bOff + 3]!) continue;
    const qa = invRows[rOff + 8]! * px + invRows[rOff + 9]! * py + invRows[rOff + 10]! * pz + invRows[rOff + 11]!;
    const v = pieceBounds[bOff + 5]! * (qa - pieceBounds[bOff + 4]!);
    if (v > pieceBounds[bOff + 6]!) pierced = true;
    else return false;
  }
  return pierced;
};

/**
 * 查这组里是否有任一点穿出，返回首个暴露点序号（无暴露返回 -1）。
 * 先测上次见证点以加速二分；未命中时按腿方盒的 OBB 精确投影区间剔除不可能相交的片，再测方盒内采样点。
 */
const findFirstExposed = (
  group: ClothGroup,
  t: BoneTable,
  legCoords: Float64Array,
  boxObb: Float64Array,
  boxRanges: Int32Array,
  boxCount: number,
  pointCount: number,
  witness: number,
): number => {
  updateGroupInv(group, t);
  const rows = group.invRows;
  const bounds = group.pieceBounds;
  const pieceCount = group.pieces.length;
  if (witness >= 0 && witness < pointCount) {
    const pOff = witness * 3;
    if (isPointExposedFull(rows, bounds, pieceCount, legCoords[pOff]!, legCoords[pOff + 1]!, legCoords[pOff + 2]!)) return witness;
  }
  const active = group.activePieces;
  for (let b = 0, obbOff = 0; b < boxCount; b++, obbOff += 12) {
    const cx = boxObb[obbOff]!, cy = boxObb[obbOff + 1]!, cz = boxObb[obbOff + 2]!;
    const ux = boxObb[obbOff + 3]!, uy = boxObb[obbOff + 4]!, uz = boxObb[obbOff + 5]!;
    const vx = boxObb[obbOff + 6]!, vy = boxObb[obbOff + 7]!, vz = boxObb[obbOff + 8]!;
    const wx = boxObb[obbOff + 9]!, wy = boxObb[obbOff + 10]!, wz = boxObb[obbOff + 11]!;
    let activeCount = 0;
    for (let j = 0, rOff = 0, bOff = 0; j < pieceCount; j++, rOff += 12, bOff += 7) {
      const a0 = rows[rOff]!, a1 = rows[rOff + 1]!, a2 = rows[rOff + 2]!, a3 = rows[rOff + 3]!;
      const c1 = a0 * cx + a1 * cy + a2 * cz + a3;
      const e1 = Math.abs(a0 * ux + a1 * uy + a2 * uz) + Math.abs(a0 * vx + a1 * vy + a2 * vz) + Math.abs(a0 * wx + a1 * wy + a2 * wz) + cullEps;
      if (c1 + e1 < bounds[bOff]! || c1 - e1 > bounds[bOff + 1]!) continue;
      const b0 = rows[rOff + 4]!, b1 = rows[rOff + 5]!, b2 = rows[rOff + 6]!, b3 = rows[rOff + 7]!;
      const c2 = b0 * cx + b1 * cy + b2 * cz + b3;
      const e2 = Math.abs(b0 * ux + b1 * uy + b2 * uz) + Math.abs(b0 * vx + b1 * vy + b2 * vz) + Math.abs(b0 * wx + b1 * wy + b2 * wz) + cullEps;
      if (c2 + e2 < bounds[bOff + 2]! || c2 - e2 > bounds[bOff + 3]!) continue;
      active[activeCount++] = j;
    }
    if (activeCount === 0) continue;
    const start = boxRanges[b * 2]!;
    const end = boxRanges[b * 2 + 1]!;
    for (let i = start, pOff = start * 3; i < end; i++, pOff += 3) {
      if (i === witness) continue;
      const px = legCoords[pOff]!, py = legCoords[pOff + 1]!, pz = legCoords[pOff + 2]!;
      let pierced = false;
      let covered = false;
      for (let k = 0; k < activeCount; k++) {
        const j = active[k]!;
        const rOff = j * 12;
        const bOff = j * 7;
        const q1 = rows[rOff]! * px + rows[rOff + 1]! * py + rows[rOff + 2]! * pz + rows[rOff + 3]!;
        if (q1 < bounds[bOff]! || q1 > bounds[bOff + 1]!) continue;
        const q2 = rows[rOff + 4]! * px + rows[rOff + 5]! * py + rows[rOff + 6]! * pz + rows[rOff + 7]!;
        if (q2 < bounds[bOff + 2]! || q2 > bounds[bOff + 3]!) continue;
        const qa = rows[rOff + 8]! * px + rows[rOff + 9]! * py + rows[rOff + 10]! * pz + rows[rOff + 11]!;
        const v = bounds[bOff + 5]! * (qa - bounds[bOff + 4]!);
        if (v > bounds[bOff + 6]!) pierced = true;
        else {
          covered = true;
          break;
        }
      }
      if (pierced && !covered) return i;
    }
  }
  return -1;
};

/**
 * 这一组里腿穿出来、没被盖住的点：越过了某片的外表面，同组也没有别的片把它包在里面（侧片三份副本叠在一起、正中和两角边上叠着，
 * 一份歪开了另一份还盖着就不算露）。返回 [点号, 片号, 越过多少]
 */
const exposedPoints = (group: ClothGroup, t: BoneTable, legCoords: Float64Array, pointCount: number): [number, number, number][] => {
  updateGroupInv(group, t);
  const rows = group.invRows;
  const bounds = group.pieceBounds;
  const pieceCount = group.pieces.length;
  const exposed: [number, number, number][] = [];
  for (let i = 0, pOff = 0; i < pointCount; i++, pOff += 3) {
    const px = legCoords[pOff]!, py = legCoords[pOff + 1]!, pz = legCoords[pOff + 2]!;
    let covered = false;
    let bestPiece = -1;
    let bestV = -Infinity;
    for (let j = 0, rOff = 0, bOff = 0; j < pieceCount; j++, rOff += 12, bOff += 7) {
      const q1 = invRowsAt(rows, rOff, px, py, pz);
      if (q1 < bounds[bOff]! || q1 > bounds[bOff + 1]!) continue;
      const q2 = invRowsAt(rows, rOff + 4, px, py, pz);
      if (q2 < bounds[bOff + 2]! || q2 > bounds[bOff + 3]!) continue;
      const qa = invRowsAt(rows, rOff + 8, px, py, pz);
      const v = bounds[bOff + 5]! * (qa - bounds[bOff + 4]!);
      if (v > bounds[bOff + 6]!) {
        if (bestPiece < 0 || v > bestV) {
          bestPiece = j;
          bestV = v;
        }
      } else {
        covered = true;
        break;
      }
    }
    if (bestPiece >= 0 && !covered) exposed.push([i, bestPiece, bestV]);
  }
  return exposed;
};

const invRowsAt = (rows: Float64Array, off: number, px: number, py: number, pz: number) =>
  rows[off]! * px + rows[off + 1]! * py + rows[off + 2]! * pz + rows[off + 3]!;

/** 正中片下摆的左右边、两角下摆朝里的那条边（模型 x，像素；Skirt 坐标的 x 取负就是模型 x） */
const evalMidEdge = (spec: MidEdgeSpec, t: BoneTable) => {
  evalTree(spec.tree, t);
  const c = spec.corners;
  const negXRange = (mat: THREE.Matrix4, base: number): [number, number] => {
    const e = mat.elements;
    const e0 = e[0]!, e4 = e[4]!, e8 = e[8]!, e12 = e[12]!;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let k = 0; k < 12; k += 3) {
      const vx = -(e0 * c[base + k]! + e4 * c[base + k + 1]! + e8 * c[base + k + 2]! + e12);
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
    }
    return [minX, maxX];
  };
  const [midRight, midLeft] = negXRange(spec.tree[spec.midBottomIdx]!.worldMat, 0);
  const [leftInner] = negXRange(spec.tree[spec.leftCornerIdx]!.worldMat, 12);
  const [, rightInner] = negXRange(spec.tree[spec.rightCornerIdx]!.worldMat, 24);
  return { midLeft, midRight, leftInner, rightInner };
};

const prepCache = new WeakMap<BoneModel, ReturnType<typeof prepareGeometry>>();
const prepareGeometry = (g: BoneModel) => {
  const boneMap = new Map(g.bones.map((b) => [b.name, b]));
  const childrenByParent = new Map<string, BedrockBone[]>();
  for (const b of g.bones) if (b.parent) childrenByParent.set(b.parent, [...(childrenByParent.get(b.parent) ?? []), b]);
  const descendants = (boneName: string): BedrockBone[] => (childrenByParent.get(boneName) ?? []).flatMap((b) => [b, ...descendants(b.name)]);

  const buildChain = (ancestor: string, boneName: string): ChainStep[] => {
    const raw: BedrockBone[] = [];
    for (let b = boneMap.get(boneName); b && b.name !== ancestor; b = b.parent ? boneMap.get(b.parent) : undefined) raw.unshift(b);
    let parentPivot: readonly number[] = boneMap.get(ancestor)!.pivot;
    return raw.map((bone) => {
      const restLocal = writeLocalMatrix(new THREE.Matrix4(), bone, parentPivot, undefined);
      const step: ChainStep = { bone, parentPivot, restLocal };
      parentPivot = bone.pivot;
      return step;
    });
  };

  const chainCache = new Map<string, ChainStep[]>();
  const getChain = (ancestor: string, boneName: string): ChainStep[] => {
    const key = `${ancestor}\0${boneName}`;
    let c = chainCache.get(key);
    if (!c) chainCache.set(key, (c = buildChain(ancestor, boneName)));
    return c;
  };

  const relativeTo = (ancestor: string, boneName: string, t: BoneTable): THREE.Matrix4 => evalChain(new THREE.Matrix4(), getChain(ancestor, boneName), t);

  const buildSubtree = (ancestor: string, targetBones: Iterable<string>, invTargets: ReadonlySet<string>): { tree: TreeNode[]; idxByName: Map<string, number> } => {
    const tree: TreeNode[] = [];
    const idxByName = new Map<string, number>();
    const ancestorPivot = boneMap.get(ancestor)!.pivot;
    const ensure = (name: string): number => {
      const existing = idxByName.get(name);
      if (existing !== undefined) return existing;
      const bone = boneMap.get(name)!;
      const parentIdx = bone.parent === ancestor ? -1 : ensure(bone.parent!);
      const parentPivot = parentIdx < 0 ? ancestorPivot : tree[parentIdx]!.bone.pivot;
      const idx = tree.length;
      tree.push({
        bone,
        parentIdx,
        parentPivot,
        restLocal: writeLocalMatrix(new THREE.Matrix4(), bone, parentPivot, undefined),
        worldMat: new THREE.Matrix4(),
        invMat: new THREE.Matrix4(),
        needsInv: invTargets.has(name),
      });
      idxByName.set(name, idx);
      return idx;
    };
    for (const name of targetBones) ensure(name);
    return { tree, idxByName };
  };

  // 腿：大腿、小腿、脚上所有方盒，表面按 4×4×4 的格子取点，按骨骼平铺合并并保留每盒局部 OBB
  const legBatches: LegBoneBatch[] = [];
  const boxRangeList: number[] = [];
  let totalLegPoints = 0;
  for (const rootName of ['LeftLeg', 'RightLeg'] as const) {
    for (const b of [boneMap.get(rootName)!, ...descendants(rootName)]) {
      if (!b.cubes?.length) continue;
      const rawCoords: number[] = [];
      const cubes: LegCubeSpec[] = [];
      for (const c of b.cubes) {
        const [a, z] = boxRange(b, c);
        const startPoint = totalLegPoints + rawCoords.length / 3;
        const n = 3;
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n; j++)
            for (let k = 0; k <= n; k++) {
              if (i !== 0 && i !== n && j !== 0 && j !== n && k !== 0 && k !== n) continue;
              rawCoords.push(a.x + ((z.x - a.x) * i) / n, a.y + ((z.y - a.y) * j) / n, a.z + ((z.z - a.z) * k) / n);
            }
        const endPoint = totalLegPoints + rawCoords.length / 3;
        cubes.push({
          startPoint,
          endPoint,
          cx: (a.x + z.x) * 0.5,
          cy: (a.y + z.y) * 0.5,
          cz: (a.z + z.z) * 0.5,
          hx: (z.x - a.x) * 0.5,
          hy: (z.y - a.y) * 0.5,
          hz: (z.z - a.z) * 0.5,
        });
        boxRangeList.push(startPoint, endPoint);
      }
      if (!rawCoords.length) continue;
      totalLegPoints += rawCoords.length / 3;
      legBatches.push({ chain: buildChain('DownBody', b.name), coords: new Float64Array(rawCoords), cubes });
    }
  }
  const skirtChain = buildChain('DownBody', 'Skirt');
  const legBuf = new Float64Array(totalLegPoints * 3);
  const legBoxCount = boxRangeList.length / 2;
  const legBoxRanges = new Int32Array(boxRangeList);
  const legBoxObb = new Float64Array(legBoxCount * 12);

  // 片：静止姿势下最薄的轴，朝外 = 离腰的竖轴远的那一边
  const buildGroup = (name: keyof Angles, hinges: string[], midIndex: 0 | 1 | -1, roots: string[], exclude?: string[]): ClothGroup => {
    const removedNames = new Set((exclude ?? []).flatMap((n) => [n, ...descendants(n).map((b) => b.name)]));
    const bones = roots.flatMap((r) => [boneMap.get(r)!, ...descendants(r)]).filter((b) => !removedNames.has(b.name));
    const pieceBoneNames = new Set(bones.filter((b) => b.cubes?.length).map((b) => b.name));
    const { tree, idxByName } = buildSubtree('Skirt', pieceBoneNames, pieceBoneNames);
    const pieces: SkirtPiece[] = [];
    for (const b of bones) {
      for (const c of b.cubes ?? []) {
        const [min, max] = boxRange(b, c);
        const size = [max.x - min.x, max.y - min.y, max.z - min.z];
        const axis = size.indexOf(Math.min(...size)) as 0 | 1 | 2;
        const m = relativeTo('Skirt', b.name, {});
        const center = min.clone().add(max).multiplyScalar(0.5);
        const centerS = center.clone().applyMatrix4(m);
        // 腰的竖轴上同高的那一点：Skirt 坐标的原点在 Skirt 的 pivot (0, 23.85, 0.1)，DownBody 的竖轴在 x = 0、z = −0.1
        const axisPoint = new THREE.Vector3(0, centerS.y, -0.1).applyMatrix4(m.clone().invert());
        const outerSign = center.getComponent(axis) > axisPoint.getComponent(axis) ? 1 : -1;
        const a1: 0 | 1 | 2 = axis === 0 ? 1 : 0;
        const a2: 0 | 1 | 2 = axis === 2 ? 1 : 2;
        pieces.push({
          bone: b.name,
          nodeIdx: idxByName.get(b.name)!,
          a1,
          a2,
          axis,
          min1: min.getComponent(a1),
          max1: max.getComponent(a1),
          min2: min.getComponent(a2),
          max2: max.getComponent(a2),
          face: outerSign > 0 ? max.getComponent(axis) : min.getComponent(axis),
          outerSign,
          tol: -outerMargin,
        });
      }
    }
    return {
      name,
      hinges,
      midIndex,
      pieces,
      tree,
      invRows: new Float64Array(pieces.length * 12),
      pieceBounds: new Float64Array(pieces.length * 7),
      activePieces: new Int32Array(pieces.length),
    };
  };

  const groups: Record<keyof Angles, ClothGroup> = {
    前: buildGroup('前', ['FrontSkirt'], 0, ['FrontSkirt'], ['LeftSkirt2', 'RightSkirt2']),
    后: buildGroup('后', ['BackSkirt'], 1, ['BackSkirt'], ['LeftSkirt3', 'RightSkirt3']),
    左: buildGroup('左', ['LeftSkirt', 'LeftSkirt2', 'LeftSkirt3', 'bone30', 'bone131'], -1, ['LeftSkirt', 'LeftSkirt2', 'LeftSkirt3']),
    右: buildGroup('右', ['RightSkirt', 'RightSkirt2', 'RightSkirt3', 'bone125', 'bone134'], -1, ['RightSkirt', 'RightSkirt2', 'RightSkirt3']),
  };

  // 每根铰往外甩用哪个转角通道、正负：前后片绕 X，侧片、两角绕 Z；试转一度，这一串下摆那节离腰的竖轴远了就是往外
  const channels = new Map<string, { axis: 0 | 2; sign: 1 | -1 }>();
  for (const group of Object.values(groups))
    for (const hinge of group.hinges) {
      const axis = group.name === '前' || group.name === '后' ? 0 : 2;
      let bottomBone = boneMap.get(hinge)!;
      while (childrenByParent.get(bottomBone.name)?.length) bottomBone = childrenByParent.get(bottomBone.name)![0]!;
      const offAxis = (angle: number) => {
        const r = [0, 0, 0];
        r[axis] = angle;
        const p = new THREE.Vector3().applyMatrix4(relativeTo('Skirt', bottomBone.name, { [hinge]: { rot: r } }));
        return Math.hypot(p.x, p.z);
      };
      channels.set(hinge, { axis, sign: offAxis(1) > offAxis(-1) ? 1 : -1 });
    }

  // 静止姿势标定每片容差并填进 pieceBounds
  writePosedLegPoints(legBuf, legBoxObb, skirtChain, legBatches, {});
  for (const group of Object.values(groups)) {
    updateGroupInv(group, {});
    const rows = group.invRows;
    const bounds = group.pieceBounds;
    for (let j = 0, rOff = 0, bOff = 0; j < group.pieces.length; j++, rOff += 12, bOff += 7) {
      const piece = group.pieces[j]!;
      let maxOvershoot = -Infinity;
      for (let i = 0, pOff = 0; i < totalLegPoints; i++, pOff += 3) {
        const px = legBuf[pOff]!, py = legBuf[pOff + 1]!, pz = legBuf[pOff + 2]!;
        const q1 = invRowsAt(rows, rOff, px, py, pz);
        if (q1 < piece.min1 || q1 > piece.max1) continue;
        const q2 = invRowsAt(rows, rOff + 4, px, py, pz);
        if (q2 < piece.min2 || q2 > piece.max2) continue;
        const qa = invRowsAt(rows, rOff + 8, px, py, pz);
        const v = piece.outerSign * (qa - piece.face);
        if (v > maxOvershoot) maxOvershoot = v;
      }
      piece.tol = Math.max(-outerMargin, maxOvershoot + 0.01);
      bounds[bOff] = piece.min1;
      bounds[bOff + 1] = piece.max1;
      bounds[bOff + 2] = piece.min2;
      bounds[bOff + 3] = piece.max2;
      bounds[bOff + 4] = piece.face;
      bounds[bOff + 5] = piece.outerSign;
      bounds[bOff + 6] = piece.tol;
    }
  }

  // 前后正中片与两角下摆的静态重叠与骨骼树
  const midSpecs: MidEdgeSpec[] = midGroups.map(([pivotBone, midBottom, leftCornerBottom, rightCornerBottom]) => {
    const { tree, idxByName } = buildSubtree('Skirt', [midBottom, leftCornerBottom, rightCornerBottom], new Set());
    const corners = new Float64Array(36);
    const fillCorners = (boneName: string, base: number) => {
      const b = boneMap.get(boneName)!;
      const [a, z] = boxRange(b, b.cubes![0]!);
      for (let k = 0; k < 4; k++) {
        corners[base + k * 3] = k & 1 ? z.x : a.x;
        corners[base + k * 3 + 1] = a.y;
        corners[base + k * 3 + 2] = k & 2 ? z.z : a.z;
      }
    };
    fillCorners(midBottom, 0);
    fillCorners(leftCornerBottom, 12);
    fillCorners(rightCornerBottom, 24);
    const spec: MidEdgeSpec = {
      pivotBone,
      tree,
      midBottomIdx: idxByName.get(midBottom)!,
      leftCornerIdx: idxByName.get(leftCornerBottom)!,
      rightCornerIdx: idxByName.get(rightCornerBottom)!,
      corners,
      staticLeft: 0,
      staticRight: 0,
    };
    const e = evalMidEdge(spec, {});
    spec.staticLeft = Math.min(overlapCap, e.midLeft - e.leftInner);
    spec.staticRight = Math.min(overlapCap, e.rightInner - e.midRight);
    return spec;
  });

  return { relativeTo, skirtChain, legBatches, legBuf, legBoxObb, legBoxRanges, legBoxCount, totalLegPoints, groups, channels, midSpecs };
};
type Prep = ReturnType<typeof prepareGeometry>;

const addRotate = (t: BoneTable, boneName: string, axis: number, angle: number): BonePose => {
  const r = [...(t[boneName]?.rot ?? [0, 0, 0])];
  r[axis] = r[axis]! + angle;
  return { ...t[boneName], rot: r };
};

/** 写入一组的各铰转角到目标表（angle === 0 时保持 basePose 原值） */
const applySwingInPlace = (prep: Prep, group: ClothGroup, basePose: BoneTable, target: Record<string, BonePose>, angle: number) => {
  if (angle === 0) {
    for (const hinge of group.hinges) {
      const orig = basePose[hinge];
      if (orig === undefined) delete target[hinge];
      else target[hinge] = orig;
    }
    return;
  }
  for (const hinge of group.hinges) {
    const c = prep.channels.get(hinge)!;
    target[hinge] = addRotate(basePose, hinge, c.axis, c.sign * angle);
  }
};

/** 修正单侧（前或后）正中片：横向放宽、平移，使下摆与两角至少叠静态重叠宽 */
const applyMidCorrection = (spec: MidEdgeSpec, basePose: BoneTable, target: Record<string, BonePose>): boolean => {
  const pivotBone = spec.pivotBone;
  // 先还原基准姿势再量当前下摆位置，防止上次试探值残留
  const orig = basePose[pivotBone];
  if (orig === undefined) delete target[pivotBone];
  else target[pivotBone] = orig;
  const { midLeft, midRight, leftInner, rightInner } = evalMidEdge(spec, target);
  const targetLeft = Math.max(midLeft, leftInner + spec.staticLeft);
  const targetRight = Math.min(midRight, rightInner - spec.staticRight);
  if (targetLeft - midLeft < 1e-6 && midRight - targetRight < 1e-6) return false;
  // 绕 pivot（模型 x = 0）横向缩放 w、再平移 d：[midRight, midLeft] → [targetRight, targetLeft]
  const w = (targetLeft - targetRight) / (midLeft - midRight);
  const d = targetLeft - midLeft * w;
  const p = orig?.pos ?? [0, 0, 0];
  target[pivotBone] = { ...orig, scale: [w, 1, 1], pos: [p[0]! + d, p[1]!, p[2]!] };
  return true;
};

type Angles = { 前: number; 后: number; 左: number; 右: number };
const groupOrder = ['左', '右', '前', '后'] as const;

const compose = (prep: Prep, t: BoneTable, angles: Angles): Record<string, BonePose> => {
  const pose: Record<string, BonePose> = { ...t };
  for (const k of groupOrder) {
    if (angles[k] !== 0) applySwingInPlace(prep, prep.groups[k], t, pose, angles[k]);
  }
  for (const spec of prep.midSpecs) applyMidCorrection(spec, t, pose);
  return pose;
};

/** 别的组照 angles 摆着，这一组最少甩几度就不被穿出（0 = 本来就没穿；到 maxAngle 还穿就给 maxAngle） */
const minAngle = (prep: Prep, k: keyof Angles, t: BoneTable, angles: Angles): number => {
  const group = prep.groups[k];
  // 预先合好其余三组的铰角；二分期间只原地改当前组的铰和对应的正中片
  const trial: Record<string, BonePose> = { ...t };
  for (const other of groupOrder) {
    if (other !== k && angles[other] !== 0) applySwingInPlace(prep, prep.groups[other], t, trial, angles[other]);
  }
  const midSpec = group.midIndex >= 0 ? prep.midSpecs[group.midIndex]! : undefined;
  let witness = -1;
  const tryAngle = (a: number): boolean => {
    applySwingInPlace(prep, group, t, trial, a);
    if (midSpec) applyMidCorrection(midSpec, t, trial);
    const hit = findFirstExposed(group, trial, prep.legBuf, prep.legBoxObb, prep.legBoxRanges, prep.legBoxCount, prep.totalLegPoints, witness);
    if (hit >= 0) {
      witness = hit;
      return true;
    }
    return false;
  };
  if (!tryAngle(0)) return 0;
  if (tryAngle(maxAngle)) return maxAngle;
  let lo = 0;
  let hi = maxAngle;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (tryAngle(mid)) lo = mid;
    else hi = mid;
  }
  return hi;
};

/**
 * 给合好的姿势表（动画 + 手摆的姿势），返回袍摆各骨骼要盖上去的姿势（只含改了的骨骼；转角加在表里原有的上面）、各组甩的角度、还剩几片被穿出。
 * 两侧和前后互相牵连（侧片副本挂在前后片下，两角跟着侧片张），轮流解几遍，直到都不穿或者解满 4 轮。
 */
export const hemYieldLeg = (g: BoneModel, t: BoneTable): { bonePose: Record<string, BonePose>; angle: Angles; remain: number } => {
  let prep = prepCache.get(g);
  if (!prep) prepCache.set(g, (prep = prepareGeometry(g)));
  writePosedLegPoints(prep.legBuf, prep.legBoxObb, prep.skirtChain, prep.legBatches, t);
  const angles: Angles = { 前: 0, 后: 0, 左: 0, 右: 0 };
  let merged: Record<string, BonePose> = {};
  let allClear = false;
  for (let iteration = 0; iteration < 4; iteration++) {
    for (const k of groupOrder) angles[k] = minAngle(prep, k, t, angles);
    merged = compose(prep, t, angles);
    allClear = true;
    for (const k of groupOrder) {
      if (findFirstExposed(prep.groups[k], merged, prep.legBuf, prep.legBoxObb, prep.legBoxRanges, prep.legBoxCount, prep.totalLegPoints, -1) >= 0) {
        allClear = false;
        break;
      }
    }
    if (allClear) break;
  }
  const bonePose: Record<string, BonePose> = {};
  for (const [boneName, p] of Object.entries(merged)) if (p !== t[boneName]) bonePose[boneName] = p;
  const remain = allClear ? 0 : groupOrder.reduce((s, k) => s + exposedPoints(prep.groups[k], merged, prep.legBuf, prep.totalLegPoints).length, 0);
  return { bonePose, angle: angles, remain };
};

/** 核对用：照 hemYieldLeg 解出来的样子，列出还露在外面的腿上的点（哪一组、越过哪一片、越过多少像素、点在 Skirt 坐标里的位置） */
export const hemPierceDetails = (g: BoneModel, t: BoneTable): { group: string; bone: string; overshoot: number; points: number[] }[] => {
  const r = hemYieldLeg(g, t);
  const prep = prepCache.get(g)!;
  const merged = compose(prep, t, r.angle);
  writePosedLegPoints(prep.legBuf, prep.legBoxObb, prep.skirtChain, prep.legBatches, t);
  return Object.values(prep.groups).flatMap((group) =>
    exposedPoints(group, merged, prep.legBuf, prep.totalLegPoints).map(([i, j, v]) => ({
      group: group.name,
      bone: group.pieces[j]!.bone,
      overshoot: v,
      points: [prep.legBuf[i * 3]!, prep.legBuf[i * 3 + 1]!, prep.legBuf[i * 3 + 2]!],
    })),
  );
};

/** 测试用：祖先 坐标 ← 名 的骨骼坐标（本文件自己的骨骼算式，和 基岩正解.ts 对） */
export const relativeMatrix = (g: BoneModel, ancestor: string, boneName: string, t: BoneTable): THREE.Matrix4 => {
  let prep = prepCache.get(g);
  if (!prep) prepCache.set(g, (prep = prepareGeometry(g)));
  return prep.relativeTo(ancestor, boneName, t);
};
