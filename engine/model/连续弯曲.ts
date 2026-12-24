// 连续弯曲：把一串骨骼（上臂、前臂；一条袍带的几节）上的方盒合成一份网格，关节附近一段里按离关节的远近渐进地转，弯处是一段连续的弧，
// 不像刚体那样两块方盒在关节处折角、露缝、互相插进去（用户 12-01「关节应该是连续的，就像 Blender 里面那样应该是可以自然弯曲的」）。
// 做法：在静止的模型空间里（像素，X 已取负，同 基岩模型.tsx 的骨骼 group），链上第 i 个关节（第 i 根骨骼的轴心 ci）这一刻相对上一节的运动
// Δi = 绕 ci 转 Qi 再平移 ti。顶点照它静止时沿肢体方向离 ci 多远取权 wi（弯曲区 ±半宽 里 smoothstep 从 0 到 1），
// 位置 = G0 · Δ1^w1 · … · Δn^wn · E · p，Δ^w = 绕 ci 转 slerp(1, Q, w)、平移 w·t；E 是挂在链上的子孙骨骼（袖子）自己相对那一节的运动。
// 权全 0 或全 1 的顶点和刚体一模一样，所以挂在下节的东西（鞋、手、杖）照旧对得上；同一个静止位置算出来的是同一个点，接缝不裂。
// 弯曲区里的面先沿肢体方向切成薄片，弯起来才圆；贴图坐标照插值，法线跟着转。纯计算，不碰渲染。
import * as THREE from 'three';
import { smoothstep01 } from '../core/数学.ts';
import { boneGeometry, type BedrockBone, type BonePose } from './基岩骨骼.ts';

/** 一条弯曲链：骨骼 从上往下，相邻两根之间是一个关节（在下面那根的轴心）；子孙 = 方盒也跟着一起弯的子孙骨骼（喇叭袖） */
export type BendChain = { bones: readonly string[]; extras?: readonly string[]; halfWidth: number; slices?: number };

type Vert = { p: THREE.Vector3; n: THREE.Vector3; uv: [number, number] };
type Tri = [Vert, Vert, Vert];
type Joint = { pivot: THREE.Vector3; axis: THREE.Vector3; halfWidth: number };
/**
 * 一条链里算得着的顶点：三角不共用顶点，同一个角在几块薄片里重复好几遍；静止位置、法线、主人、各关节权全一样的只算一次，结果照抄。
 * 切面上的顶点权也就那么几个值，每个值的 slerp 一帧只算一次。
 */
type DistinctVerts = {
  /** 每个顶点抄哪一个 */
  of: Uint32Array;
  /** 每一个取哪个顶点的静止数据 */
  source: Uint32Array;
  /** 每一个在每个关节用第几档权，−1 = 权是 0，这个关节不动它 */
  level: Int32Array;
  /** 每个关节有哪几档权 */
  levels: readonly Float32Array[];
};
/** 准备好的一条链：三角都在静止模型空间；每个顶点记它归哪根骨骼（链上第几节、或哪根子孙）、各关节的权 */
export type PreparedChain = {
  bones: readonly string[];
  joints: readonly Joint[];
  /** 每个顶点：静止位置、法线、贴图坐标、各关节权、主人（骨骼名）、主人挂在链上第几节 */
  rest: Float32Array;
  normals: Float32Array;
  uv: Float32Array;
  weights: Float32Array;
  owners: readonly string[];
  ownerSegment: readonly number[];
  vertexOwner: Uint16Array;
  distinct: DistinctVerts;
};

const degToRad = Math.PI / 180;

/** 骨骼坐标系 → 模型像素空间（X 取负、Y 朝上，同 基岩模型.tsx 摆骨骼 group 的算式，不带最外层转到场景坐标那一下） */
export const boneMatrixTable = (bones: readonly BedrockBone[], names: Iterable<string>, pose: Readonly<Record<string, BonePose>> = {}) => {
  const byName = new Map(bones.map((b) => [b.name, b]));
  const memo = new Map<string, THREE.Matrix4>();
  const matrixOf = (name: string): THREE.Matrix4 => {
    const hit = memo.get(name);
    if (hit) return hit;
    const bone = byName.get(name);
    if (!bone) throw new Error(`连续弯曲：模型里没有骨骼 ${name}`);
    const parent = bone.parent && byName.has(bone.parent) ? byName.get(bone.parent)! : undefined;
    const parentPivot = parent?.pivot ?? [0, 0, 0];
    const p = pose[name];
    const s = p?.scale ?? 1;
    const sv = typeof s === 'number' ? [s, s, s] : s;
    const rest = bone.rotation ?? [0, 0, 0];
    const ar = p?.rot ?? [0, 0, 0];
    const ap = p?.pos ?? [0, 0, 0];
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(-(bone.pivot[0] - parentPivot[0]!) - ap[0]!, bone.pivot[1] - parentPivot[1]! + ap[1]!, bone.pivot[2] - parentPivot[2]! + ap[2]!),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-(rest[0] + ar[0]!) * degToRad, -(rest[1] + ar[1]!) * degToRad, (rest[2] + ar[2]!) * degToRad, 'ZYX')),
      new THREE.Vector3(sv[0], sv[1], sv[2]),
    );
    const m = parent ? matrixOf(parent.name).clone().multiply(local) : local;
    memo.set(name, m);
    return m;
  };
  for (const n of names) matrixOf(n);
  return matrixOf;
};

const lerpVert = (a: Vert, b: Vert, t: number): Vert => ({
  p: a.p.clone().lerp(b.p, t),
  n: a.n.clone().lerp(b.n, t).normalize(),
  uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * t, a.uv[1] + (b.uv[1] - a.uv[1]) * t],
});
/** 一刀平面（n·x = d）把三角切成两边，照原绕向扇形拆回三角；同一条边两边插出来的是同一个点 */
const splitByPlane = (tris: readonly Tri[], normal: THREE.Vector3, d: number): Tri[] => {
  const out: Tri[] = [];
  const eps = 1e-6;
  for (const t of tris) {
    const f = t.map((v) => v.p.dot(normal) - d);
    if (f.every((x) => x >= -eps) || f.every((x) => x <= eps)) {
      out.push(t);
      continue;
    }
    for (const sideSign of [1, -1]) {
      const poly: Vert[] = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        const [fi, fj] = [f[i]! * sideSign, f[j]! * sideSign];
        if (fi >= -eps) poly.push(t[i]!);
        if ((fi > eps && fj < -eps) || (fi < -eps && fj > eps)) {
          // 一律从 f 小的那头往大的那头插，两边切出同一个点
          const [lo, hi, flo, fhi] = f[i]! < f[j]! ? [t[i]!, t[j]!, f[i]!, f[j]!] : [t[j]!, t[i]!, f[j]!, f[i]!];
          poly.push(lerpVert(lo, hi, -flo / (fhi - flo)));
        }
      }
      for (let k = 1; k + 1 < poly.length; k++) out.push([poly[0]!, poly[k]!, poly[k + 1]!]);
    }
  }
  return out;
};

/** 骨骼上的方盒 → 静止模型空间的三角（顶点、法线、贴图坐标照 boneGeometry） */
const restTriangles = (bone: BedrockBone, texW: number, texH: number, rest: THREE.Matrix4): Tri[] => {
  const g = boneGeometry(bone, texW, texH);
  if (!g) return [];
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const index = g.getIndex();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(rest);
  const vert = (i: number): Vert => ({
    p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(rest),
    n: new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(normalMatrix).normalize(),
    uv: [uv.getX(i), uv.getY(i)],
  });
  const tris: Tri[] = [];
  const count = index ? index.count : pos.count;
  for (let k = 0; k < count; k += 3) {
    const [a, b, c] = index ? [index.getX(k), index.getX(k + 1), index.getX(k + 2)] : [k, k + 1, k + 2];
    tris.push([vert(a), vert(b), vert(c)]);
  }
  g.dispose();
  return tris;
};

/** 按位比（−0 和 0 算两个），抄过去的和自己算的一个比特都不差。开放寻址的散列表：一条链几千个顶点，拿字符串当键要几百毫秒 */
const distinctVerts = (rest: Float32Array, normals: Float32Array, weights: Float32Array, vertexOwner: Uint16Array, jointCount: number): DistinctVerts => {
  const count = vertexOwner.length, width = 7 + jointCount, keys = new Uint32Array(count * width);
  const [r, n, w] = [rest, normals, weights].map((a) => new Uint32Array(a.buffer, a.byteOffset, a.length)) as [Uint32Array, Uint32Array, Uint32Array];
  for (let v = 0; v < count; v++) {
    const at = v * width;
    keys[at] = vertexOwner[v]!;
    for (let k = 0; k < 3; k++) (keys[at + 1 + k] = r[v * 3 + k]!, keys[at + 4 + k] = n[v * 3 + k]!);
    for (let k = 0; k < jointCount; k++) keys[at + 7 + k] = w[v * jointCount + k]!;
  }
  const size = 2 ** Math.ceil(Math.log2(count * 2 + 1)), slots = new Int32Array(size).fill(-1);
  const of = new Uint32Array(count), source: number[] = [], level: number[] = [];
  const levelMaps = Array.from({ length: jointCount }, () => new Map<number, number>());
  const sameKey = (a: number, b: number) => {
    for (let k = 0; k < width; k++) if (keys[a * width + k] !== keys[b * width + k]) return false;
    return true;
  };
  for (let v = 0; v < count; v++) {
    let hash = 0;
    for (let k = 0; k < width; k++) hash = Math.imul(hash ^ keys[v * width + k]!, 0x9e3779b1) ^ (hash >>> 15);
    let slot = (hash ^ (hash >>> 16)) & (size - 1);
    while (slots[slot]! >= 0 && !sameKey(source[slots[slot]!]!, v)) slot = (slot + 1) & (size - 1);
    if (slots[slot]! < 0) {
      slots[slot] = source.length;
      source.push(v);
      for (let k = 0; k < jointCount; k++) {
        const value = weights[v * jointCount + k]!, map = levelMaps[k]!;
        if (value !== 0 && !map.has(value)) map.set(value, map.size);
        level.push(value === 0 ? -1 : map.get(value)!);
      }
    }
    of[v] = slots[slot]!;
  }
  return { of, source: Uint32Array.from(source), level: Int32Array.from(level), levels: levelMaps.map((m) => Float32Array.from(m.keys())) };
};

const chainCache = new WeakMap<object, Map<string, PreparedChain>>();

/** 把链上（连子孙）的方盒切好、算好权。按模型对象和链的写法缓存 */
export const prepareBendChain = (model: { bones: readonly BedrockBone[]; texW: number; texH: number }, chain: BendChain): PreparedChain => {
  const key = JSON.stringify(chain);
  const perModel = chainCache.get(model) ?? new Map<string, PreparedChain>();
  chainCache.set(model, perModel);
  const hit = perModel.get(key);
  if (hit) return hit;
  const byName = new Map(model.bones.map((b) => [b.name, b]));
  const owners = [...chain.bones, ...(chain.extras ?? [])];
  const restOf = boneMatrixTable(model.bones, owners);
  // 子孙挂在链上哪一节：顺着父骨骼往上找到的第一根链上骨骼
  const ownerSegment = owners.map((name) => {
    for (let b = byName.get(name); b; b = b.parent ? byName.get(b.parent) : undefined) {
      const i = chain.bones.indexOf(b.name);
      if (i >= 0) return i;
    }
    throw new Error(`连续弯曲：${name} 不在链 ${chain.bones.join('→')} 下面`);
  });
  const segmentTris = owners.map((name) => restTriangles(byName.get(name)!, model.texW, model.texH, restOf(name)));
  const centroid = (seg: number) => {
    const c = new THREE.Vector3();
    let n = 0;
    segmentTris.forEach((tris, o) => {
      if (ownerSegment[o] !== seg || o >= chain.bones.length) return;
      for (const t of tris) for (const v of t) (c.add(v.p), n++);
    });
    return n ? c.divideScalar(n) : new THREE.Vector3().setFromMatrixPosition(restOf(chain.bones[seg]!));
  };
  const joints: Joint[] = chain.bones.slice(1).map((name, k) => {
    const pivot = new THREE.Vector3().setFromMatrixPosition(restOf(name));
    const axis = centroid(k + 1).sub(centroid(k)).normalize();
    return { pivot, axis, halfWidth: chain.halfWidth };
  });
  const slices = chain.slices ?? 8;
  const rest: number[] = [], normals: number[] = [], uvs: number[] = [], weights: number[] = [];
  const vertexOwner: number[] = [];
  segmentTris.forEach((tris, o) => {
    let cut = tris;
    for (const j of joints) {
      const base = j.pivot.dot(j.axis);
      for (let s = 0; s <= slices; s++) cut = splitByPlane(cut, j.axis, base - j.halfWidth + (2 * j.halfWidth * s) / slices);
    }
    for (const t of cut)
      for (const v of t) {
        rest.push(v.p.x, v.p.y, v.p.z);
        normals.push(v.n.x, v.n.y, v.n.z);
        uvs.push(v.uv[0], v.uv[1]);
        for (const j of joints) weights.push(smoothstep01(((v.p.clone().sub(j.pivot).dot(j.axis)) + j.halfWidth) / (2 * j.halfWidth)));
        vertexOwner.push(o);
      }
  });
  const packed = { rest: new Float32Array(rest), normals: new Float32Array(normals), weights: new Float32Array(weights), vertexOwner: Uint16Array.from(vertexOwner) };
  const prepared: PreparedChain = {
    bones: chain.bones, joints, owners, ownerSegment, ...packed, uv: new Float32Array(uvs),
    distinct: distinctVerts(packed.rest, packed.normals, packed.weights, packed.vertexOwner, joints.length),
  };
  perModel.set(key, prepared);
  return prepared;
};

/** 这一刻链上所有顶点的位置、法线（模型像素空间）。骨骼矩阵 = boneMatrixTable 照这一刻的姿势表取 */
export const deformBendChain = (prepared: PreparedChain, restMatrix: (name: string) => THREE.Matrix4, currentMatrix: (name: string) => THREE.Matrix4) => {
  const { bones, joints, owners, ownerSegment } = prepared;
  // 每节的「运动」G = W·R⁻¹：静止模型空间的点照这一节这一刻搬到哪
  const motion = bones.map((name) => currentMatrix(name).clone().multiply(restMatrix(name).clone().invert()));
  const steps = joints.map((j, k) => {
    const delta = motion[k]!.clone().invert().multiply(motion[k + 1]!);
    const [t, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    delta.decompose(t, q, s);
    // Δ(p) = Q·S·p + t = Q·S·(p − c) + c + τ，τ = t + Q·S·c − c
    const tau = j.pivot.clone().multiply(s).applyQuaternion(q).add(t).sub(j.pivot);
    return { q, s, tau, pivot: j.pivot };
  });
  // 子孙自己相对挂的那一节的运动 E = G节⁻¹ · G子孙
  const extraMotion = owners.map((name, o) => (o < bones.length ? null : motion[ownerSegment[o]!]!.clone().invert().multiply(currentMatrix(name).clone().multiply(restMatrix(name).clone().invert()))));
  const extraNormal = extraMotion.map((m) => (m ? new THREE.Matrix3().getNormalMatrix(m) : null));
  const rootNormal = new THREE.Matrix3().getNormalMatrix(motion[0]!);
  // 往下是每帧几千个顶点的热点：拆成标量写，运算次序照 three 的 Vector3、Quaternion 一步不改，结果逐位相同（连续弯曲.test.ts 拿向量写法对）
  const { distinct, rest, normals } = prepared;
  // 每个关节一张表：头 6 个是轴心和 τ，后面每档权 8 个数。不造带数字的对象字面量：渲染页的 V8 会在数字一会儿整一会儿小时崩（库/特效/光片项.ts）
  const turned = steps.map(({ q, s, tau, pivot }, k) => {
    const levels = distinct.levels[k]!, table = new Float64Array(6 + levels.length * 8), qw = new THREE.Quaternion();
    pivot.toArray(table, 0);
    tau.toArray(table, 3);
    levels.forEach((w, i) => {
      qw.identity().slerp(q, w);
      table.set([w, qw.x, qw.y, qw.z, qw.w, 1 + (s.x - 1) * w, 1 + (s.y - 1) * w, 1 + (s.z - 1) * w], 6 + i * 8);
    });
    return table;
  });
  const jointCount = steps.length, root = motion[0]!.elements, rootN = rootNormal.elements;
  const onePosition = new Float32Array(distinct.source.length * 3), oneNormal = new Float32Array(distinct.source.length * 3);
  for (let u = 0; u < distinct.source.length; u++) {
    const v = distinct.source[u]!, o = prepared.vertexOwner[v]!;
    let x = rest[v * 3]!, y = rest[v * 3 + 1]!, z = rest[v * 3 + 2]!;
    let nx = normals[v * 3]!, ny = normals[v * 3 + 1]!, nz = normals[v * 3 + 2]!;
    const extra = extraMotion[o];
    if (extra) {
      const e = extra.elements, m = extraNormal[o]!.elements;
      const ax = x, ay = y, az = z, bx = nx, by = ny, bz = nz;
      const w = 1 / (e[3]! * ax + e[7]! * ay + e[11]! * az + e[15]!);
      x = (e[0]! * ax + e[4]! * ay + e[8]! * az + e[12]!) * w;
      y = (e[1]! * ax + e[5]! * ay + e[9]! * az + e[13]!) * w;
      z = (e[2]! * ax + e[6]! * ay + e[10]! * az + e[14]!) * w;
      nx = m[0]! * bx + m[3]! * by + m[6]! * bz;
      ny = m[1]! * bx + m[4]! * by + m[7]! * bz;
      nz = m[2]! * bx + m[5]! * by + m[8]! * bz;
    }
    for (let k = jointCount - 1; k >= 0; k--) {
      const level = distinct.level[u * jointCount + k]!;
      if (level < 0) continue;
      const table = turned[k]!, at = 6 + level * 8, px = table[0]!, py = table[1]!, pz = table[2]!;
      const w = table[at]!, qx = table[at + 1]!, qy = table[at + 2]!, qz = table[at + 3]!, qw = table[at + 4]!;
      const vx = (x - px) * table[at + 5]!, vy = (y - py) * table[at + 6]!, vz = (z - pz) * table[at + 7]!;
      const cx = 2 * (qy * vz - qz * vy), cy = 2 * (qz * vx - qx * vz), cz = 2 * (qx * vy - qy * vx);
      x = vx + qw * cx + qy * cz - qz * cy + px + table[3]! * w;
      y = vy + qw * cy + qz * cx - qx * cz + py + table[4]! * w;
      z = vz + qw * cz + qx * cy - qy * cx + pz + table[5]! * w;
      const dx = 2 * (qy * nz - qz * ny), dy = 2 * (qz * nx - qx * nz), dz = 2 * (qx * ny - qy * nx);
      const mx = nx, my = ny, mz = nz;
      nx = mx + qw * dx + qy * dz - qz * dy;
      ny = my + qw * dy + qz * dx - qx * dz;
      nz = mz + qw * dz + qx * dy - qy * dx;
    }
    const w = 1 / (root[3]! * x + root[7]! * y + root[11]! * z + root[15]!);
    onePosition[u * 3] = (root[0]! * x + root[4]! * y + root[8]! * z + root[12]!) * w;
    onePosition[u * 3 + 1] = (root[1]! * x + root[5]! * y + root[9]! * z + root[13]!) * w;
    onePosition[u * 3 + 2] = (root[2]! * x + root[6]! * y + root[10]! * z + root[14]!) * w;
    const lx = rootN[0]! * nx + rootN[3]! * ny + rootN[6]! * nz, ly = rootN[1]! * nx + rootN[4]! * ny + rootN[7]! * nz, lz = rootN[2]! * nx + rootN[5]! * ny + rootN[8]! * nz;
    const inverse = 1 / (Math.sqrt(lx * lx + ly * ly + lz * lz) || 1);
    oneNormal[u * 3] = lx * inverse;
    oneNormal[u * 3 + 1] = ly * inverse;
    oneNormal[u * 3 + 2] = lz * inverse;
  }
  const count = prepared.vertexOwner.length;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const from = distinct.of[v]! * 3, to = v * 3;
    position[to] = onePosition[from]!;
    position[to + 1] = onePosition[from + 1]!;
    position[to + 2] = onePosition[from + 2]!;
    normal[to] = oneNormal[from]!;
    normal[to + 1] = oneNormal[from + 1]!;
    normal[to + 2] = oneNormal[from + 2]!;
  }
  return { position, normal };
};
