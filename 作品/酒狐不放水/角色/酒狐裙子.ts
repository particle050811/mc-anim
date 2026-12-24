// 酒狐的裙子：模型原样是挂在腰上的十二条硬片，一跑、一弓步就各翘各的，大腿从缝里露出来。这里把它们当成连着的一整圈布来算：十二条褶、每条三节，褶和褶的边共用一个点，不会裂开；前后正中那两条中间再多一道折线，能往两腿中间陷。
// 每一刻先算出这圈布垂着该在哪（drapeAt）：往下垂，大腿抬起来就搭在大腿上、过了膝盖再垂下去，跪下就铺在地上；再让它带着重力、迎面的气流、自己的惯性在这个位置外面晃，往里不许穿进腿里。
// 裙底不能露（九胡.tsx 文件头「反重力裙子」，用户 10-06）：晃出去最多 `reach`，往外抬最多 `lift`，风再大、转得再快、翻跟头都掀不过去。贴图和厚度还是原来那些硬片，跟着布上的点一起弯（酒狐裙面.tsx 画）。
// 坐标：场景的东、北、上，以她脚下那一点为原点，单位像素。纯计算。
import * as THREE from 'three';
import { clamp, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import type { BedrockBone } from '@engine/model/基岩模型.tsx';
import { skeletonMatrix } from '@engine/model/基岩正解.ts';
import { boneGeometry } from '@engine/model/基岩骨骼.ts';
import foxModel from 'asset:模型/角色/九胡';

const model = foxModel as unknown as { texW: number; texH: number; bones: BedrockBone[] };
/** 一圈十二条，从身前正中往她左手边数；每条从腰到裙摆三节 */
const strips = [['FM', 'FM1', 'FM2'], ['FL', 'FL1', 'FL2'], ['LF', 'LF2', 'LF3'], ['LM', 'LM2', 'LM3'], ['LB', 'LB2', 'LB3'], ['BL', 'BL2', 'BL3'], ['BM', 'BM2', 'BM3'], ['BR', 'BR2', 'BR3'], ['RB', 'RB2', 'RB3'], ['RM', 'RM2', 'RM3'], ['RF', 'RF2', 'RF3'], ['FR', 'FR1', 'FR2']] as const;
/** 身前的围裙，盖在布的外面 */
const apron = ['FFM1', 'FFM1_1', 'FFM2', 'FFM2_1', 'FFM3', 'FFM3_1'] as const;
export const skirtBones: readonly string[] = [...strips.flat(), ...apron];
/** 一圈十四列点：0 是身前正中，7 是身后正中，其余是褶和褶的边；第 c 块布在第 c − 1 列和第 c 列中间 */
export const skirtCols = strips.length + 2;
const cols = skirtCols, rows = 4, count = cols * rows, backCol = cols / 2;
const next = (c: number) => (c + 1) % cols;
/** 第 s 条褶是哪几块布：前后正中的两条各切成两块 */
const patchesOf = (s: number): readonly number[] => (s === 0 ? [0, 1] : s < 6 ? [s + 1] : s === 6 ? [backCol, backCol + 1] : [s + 2]);

// ── 静止的形状：上身骨骼（UpBody）自己的坐标，x 往右、y 往上、z 往后 ──
const toBody = skeletonMatrix(model, 'UpBody', {}, 1).invert();
const bones = new Map(model.bones.map((b) => [b.name, b]));
const restGeometry = (name: string) => boneGeometry(bones.get(name)!, model.texW, model.texH)!.applyMatrix4(toBody.clone().multiply(skeletonMatrix(model, name, {}, 1)));
/** 一片硬片的中间面四个角：厚一像素，挨得最近的两个角取中点 */
const middle = (name: string): V3[] => {
  const p = restGeometry(name).getAttribute('position'), all: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); if (!all.some((q) => q.distanceTo(v) < 0.01)) all.push(v); }
  const seen = new Set<THREE.Vector3>(), out: V3[] = [];
  for (const v of all) {
    if (seen.has(v)) continue;
    const mate = all.filter((q) => q !== v && !seen.has(q)).reduce((a, b) => (a.distanceTo(v) < b.distanceTo(v) ? a : b));
    seen.add(v).add(mate);
    out.push(v.clone().add(mate).multiplyScalar(0.5).toArray());
  }
  return out;
};
const azimuth = ([x, , z]: V3) => Math.atan2(-x, -z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 每个点静止时在哪：第 r 排第 c 列在 (r·cols + c)·3 */
export const restNodes = (() => {
  const sum = new Float64Array(count * 3), n = new Float64Array(count);
  strips.forEach((names, s) => names.forEach((name, row) => {
    const corners = middle(name), mid = corners.reduce<V3>((a, b) => [a[0] + b[0] / 4, a[1] + b[1] / 4, a[2] + b[2] / 4], [0, 0, 0]);
    for (const p of corners) {
      const patches = patchesOf(s), i = (row + (p[1] < mid[1] ? 1 : 0)) * cols + (wrap(azimuth(p) - azimuth(mid)) > 0 ? patches[patches.length - 1]! : (patches[0]! + cols - 1) % cols);
      p.forEach((v, k) => { sum[i * 3 + k]! += v; });
      n[i]!++;
    }
  }));
  const at = sum.map((v, i) => v / (n[Math.floor(i / 3)] || 1));
  for (let r = 0; r < rows; r++) for (const c of [0, backCol]) for (let k = 0; k < 3; k++) at[(r * cols + c) * 3 + k] = (at[(r * cols + ((c + cols - 1) % cols)) * 3 + k]! + at[(r * cols + c + 1) * 3 + k]!) / 2;
  return at;
})();
const restOf = (i: number): V3 => [restNodes[i * 3]!, restNodes[i * 3 + 1]!, restNodes[i * 3 + 2]!];
const distance = (a: number, b: number) => Math.hypot(...restOf(a).map((v, k) => v - restOf(b)[k]!));
const tall = Float64Array.from({ length: count }, (_, i) => (i < cols ? 0 : distance(i, i - cols)));
const wide = Float64Array.from({ length: count }, (_, i) => distance(i, i - (i % cols) + next(i % cols)));
/** 腰带那根骨骼（clothe）的关节：上身弯下去，整圈裙子往回转一半（九胡.tsx） */
const beltPivot: V3 = [0, 22.81974 - 19.7, -0.0674];

// ── 贴图的硬片绑在哪几个点上 ──
type Nodes = ArrayLike<number>;
type Bind = { patch: number; s: number; r: number; d: number };
const vec = () => new THREE.Vector3();
const corner = (nodes: Nodes, i: number, out: THREE.Vector3) => out.set(nodes[i * 3]!, nodes[i * 3 + 1]!, nodes[i * 3 + 2]!);
const e1 = vec(), e2 = vec(), e3 = vec(), q00 = vec(), q10 = vec(), q01 = vec(), q11 = vec(), ps = vec(), pr = vec(), pn = vec(), spot = vec();
/** 每个点朝外的法线：挨着它的几块布平均，厚度沿着它长，折起来的地方里外两层不打架 */
export const outwardOf = (nodes: Nodes): Float64Array => {
  const n = new Float64Array(count * 3);
  for (let i = 0; i < count - cols; i++) {
    const right = i - (i % cols) + next(i % cols), around = [i, right, i + cols, right + cols] as const;
    // 从外面看：列往她左手边数，排往下数
    e1.subVectors(corner(nodes, around[3], e1), corner(nodes, around[0], e3));
    e2.subVectors(corner(nodes, around[2], e2), corner(nodes, around[1], e3));
    e3.crossVectors(e2, e1);
    for (const k of around) { n[k * 3]! += e3.x; n[k * 3 + 1]! += e3.y; n[k * 3 + 2]! += e3.z; }
  }
  for (let i = 0; i < count; i++) corner(n, i, e3).normalize().toArray(n, i * 3);
  return n;
};
/** 第 patch 块布（排·cols + 条）上横着 s、竖着 r、往外 d 的那一点。normals 给每个点的法线，不给就用这一块自己的（量绑点时用，平滑的会跑飞） */
const onPatch = (nodes: Nodes, normals: Nodes | undefined, { patch, s, r, d }: Bind, out: THREE.Vector3) => {
  const strip = patch % cols, top = patch - strip, a = (strip + cols - 1) % cols, at = [top + a, top + strip, top + cols + a, top + cols + strip] as const;
  const w = [(1 - s) * (1 - r), s * (1 - r), (1 - s) * r, s * r] as const;
  pn.set(0, 0, 0); out.set(0, 0, 0);
  corner(nodes, at[0], q00); corner(nodes, at[1], q10); corner(nodes, at[2], q01); corner(nodes, at[3], q11);
  [q00, q10, q01, q11].forEach((q, k) => { out.addScaledVector(q, w[k]!); if (normals) pn.addScaledVector(corner(normals, at[k]!, e3), w[k]!); });
  ps.copy(q10).sub(q00).multiplyScalar(1 - r).addScaledVector(q11, r).addScaledVector(q01, -r);
  pr.copy(q01).sub(q00).multiplyScalar(1 - s).addScaledVector(q11, s).addScaledVector(q10, -s);
  if (!normals) pn.crossVectors(pr, ps);
  return out.addScaledVector(pn.normalize(), d);
};
const bindTo = (patch: number, v: THREE.Vector3): Bind & { off: number } => {
  const b: Bind = { patch, s: 0.5, r: 0.5, d: 0 }, m = new THREE.Matrix3();
  for (let i = 0; i < 16; i++) {
    const miss = v.clone().sub(onPatch(restNodes, undefined, b, spot));
    miss.applyMatrix3(m.set(ps.x, pr.x, pn.x, ps.y, pr.y, pn.y, ps.z, pr.z, pn.z).invert());
    b.s += miss.x; b.r += miss.y; b.d += miss.z;
  }
  const out = (t: number) => Math.max(0, t - 1, -t);
  return { ...b, off: out(b.s) * 4 + out(b.r) * 7 + Math.max(0, Math.abs(b.d) - 1.6) };
};
/** 围裙再往外让多少像素：布折起来的时候不从底下冒出来 */
const apronGap = 0.65;
/** 贴图、三角形和每个顶点绑在哪。围裙一片盖着好几块布，横竖都切开跟着折 */
export const skirtSkin = (() => {
  const binds: Bind[] = [], uv: number[] = [], index: number[] = [];
  const quad = (points: readonly THREE.Vector3[], texels: readonly (readonly [number, number])[], patchOf: (v: THREE.Vector3) => Bind) => {
    const at = binds.length;
    points.forEach((p, i) => { binds.push(patchOf(p)); uv.push(...texels[i]!); });
    index.push(at, at + 3, at + 2, at, at + 2, at + 1);
  };
  const faces = (name: string, pieces: readonly [across: number, down: number], patchOf: (v: THREE.Vector3) => Bind) => {
    const g = restGeometry(name), p = g.getAttribute('position'), t = g.getAttribute('uv');
    for (let f = 0; f < p.count; f += 4) {
      // 面的四个角：左上、右上、右下、左下
      const v = [0, 1, 2, 3].map((i) => vec().fromBufferAttribute(p, f + i)), w = [0, 1, 2, 3].map((i) => [t.getX(f + i), t.getY(f + i)] as const);
      const at = (x: number, y: number) => v[0]!.clone().lerp(v[1]!, x).lerp(v[3]!.clone().lerp(v[2]!, x), y), tex = (x: number, y: number) => [0, 1].map((k) => lerp(lerp(w[0]![k]!, w[1]![k]!, x), lerp(w[3]![k]!, w[2]![k]!, x), y)) as [number, number];
      const nx = v[0]!.distanceTo(v[1]!) > 1.5 ? pieces[0] : 1, ny = Math.abs(v[0]!.y - v[3]!.y) > 1.5 ? pieces[1] : 1;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const [x0, x1, y0, y1] = [i / nx, (i + 1) / nx, j / ny, (j + 1) / ny];
        quad([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], [tex(x0, y0), tex(x1, y0), tex(x1, y1), tex(x0, y1)], patchOf);
      }
    }
  };
  const nearest = (patches: readonly number[], v: THREE.Vector3) => patches.map((patch) => bindTo(patch, v)).reduce((x, y) => (y.off < x.off ? y : x));
  strips.forEach((names, s) => names.forEach((name, row) => faces(name, [patchesOf(s).length, 1], (v) => nearest(patchesOf(s).map((p) => row * cols + p), v))));
  const cloth = index.length, front = [cols - 2, cols - 1, 0, 1, 2, 3].flatMap((p) => [0, 1, 2].map((row) => row * cols + p));
  for (const name of apron) faces(name, [6, 4], (v) => { const b = nearest(front, v); return { ...b, d: b.d + apronGap }; });
  return { binds, uv: Float32Array.from(uv), index, /** 前多少个下标是裙子，后面的是围裙 */ cloth };
})();
/** 布的点（上身骨骼的坐标）→ 每个顶点的位置和法线 */
export const skirtVertices = (nodes: Nodes) => {
  const { binds } = skirtSkin, normals = outwardOf(nodes), position = new Float32Array(binds.length * 3), normal = new Float32Array(binds.length * 3), v = [vec(), vec(), vec(), vec()] as const, n = vec();
  for (let i = 0; i < binds.length; i += 4) {
    v.forEach((p, k) => onPatch(nodes, normals, binds[i + k]!, p).toArray(position, (i + k) * 3));
    // 用两条对角线，四个角不共面也稳
    n.crossVectors(e1.subVectors(v[3], v[1]), e2.subVectors(v[2], v[0])).normalize();
    for (let k = 0; k < 4; k++) n.toArray(normal, (i + k) * 3);
  }
  return { position, normal };
};

// ── 算布 ──
/** 一条腿上的一节：从哪到哪 */
export type Limb = { from: V3; to: V3 };
/** 这一刻的身子：上身骨骼在哪、怎么转，弯腰几度，右大腿、右小腿、左大腿、左小腿，腾空了多少（0～1），地面多高（不知道就给 −∞） */
export type SkirtBody = { p: THREE.Vector3; q: THREE.Quaternion; bend: number; limbs: readonly Limb[]; aloft: number; floor: number };
/** 布的状态：点的位置和速度。第 0 排钉在腰上 */
export type Cloth = { x: Float64Array; v: Float64Array };
/** 顶着布的一根圆柱：根在哪、朝哪、多长、多粗；管哪几排布；round 两头是圆的（胯），腿那几节大腿根以上归胯管 */
type Rod = { root: THREE.Vector3; axis: THREE.Vector3; length: number; thick: number; rows: readonly number[]; round?: boolean };
/** 这一刻布垂着该在哪、每个点和每一列朝外是哪边、往里还能让多少（到腿的表面），重力有多管用，最多晃出去几成，哪几个点故意陷在两腿中间、不让腿顶出来（几成），胯和四节腿 */
type Drape = { x: Float64Array; out: Float64Array; sides: Float64Array; slack: Float64Array; heavy: number; sway: number; sunk: Float64Array; rods: readonly Rod[]; floor: number };

const gravity = 520, air = 2.6, memory = 110, substep = 1 / 180, passes = 4;
/** 每一排最多晃出去多远（像素）；横着最多拉开到静止时的几倍（褶子是能打开的） */
const reach = [0, 1.1, 3.4, 6.2], open = [1, 1.15, 1.45, 1.75];
/** 晃出去的里面，往上掀最多占几成：跑起来往后拖就好，不能翻起来 */
const rise = 0.55;
/** 每一节最多往外抬多少度：身前、身侧、身后。身后收得紧，小腿往后勾起来的时候宁可让它穿过裙摆；离了地常从下面往上拍，更紧 */
const lift = { ground: [[78, 92, 84], [44, 54, 60], [30, 38, 52]], air: [[84, 98, 80], [40, 48, 48], [20, 26, 30]] } as const;
/** 离了地、躺平、倒过来：裙摆收到几成，晃出去也只许几成；单膝跪着裙摆压在腿和地上，也只许晃这么多 */
const tucked = { flare: 0.42, reach: 0.5 };
/** 离了地、两条腿一起抬的时候往两腿中间陷、把中间那道缝堵上的几列：陷几成、往她左边偏多少、过了正中再往对面多少（像素）。身后三列全兜进去；身前主要是正中那道折，两边照旧搭在大腿上 */
const pinned = new Map<number, { share: number; left: number; past: number }>([[0, { share: 1, left: 0, past: 3.2 }], [1, { share: 0.3, left: 0.9, past: 0 }], [cols - 1, { share: 0.3, left: -0.9, past: 0 }], [backCol, { share: 1, left: 0, past: 1.4 }], [backCol - 1, { share: 1, left: 1.1, past: 0.4 }], [backCol + 1, { share: 1, left: -1.1, past: 0.4 }]]);
/** 两条腿一起抬，整圈最多跟着裹过去多少：再高前片就翻到胸口上了 */
const wrapLimit = rad(82);
/** 大腿、小腿当成多粗的圆柱，已经算上布的厚度 */
const thick = [2.7, 2.65] as const;
const zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0);
const flat = (v: THREE.Vector3, up: THREE.Vector3) => v.addScaledVector(up, -v.dot(up));
const [g1, g2] = [vec(), vec()];
/** 从 p 转到 q 走 k 成：方向沿弧转，长度直着变。改的是 p */
const swing = (p: THREE.Vector3, q: THREE.Vector3, k: number) => { const n = p.length() || 1, m = q.length() || 1; return p.divideScalar(n).applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(p, q.clone().divideScalar(m)), k)).multiplyScalar(lerp(n, m, k)); };
/** 布不许叫胯和腿顶穿：每个点、每块布的中间、下沿和两边的中点，陷进去就把下面那排点往外推（上面那排归上一排管，一起推会越拽越长），总共不超过 3 像素。sides 是每列朝外的方向，绕开胯用它；绕开腿照布朝外的方向 */
const clearBody = (x: Float64Array, out: Float64Array, sides: Float64Array, rods: readonly Rod[], sunk: Float64Array) => {
  const before = x.slice();
  const push = (nodes: readonly number[], low: readonly number[], rod: Rod) => {
    g1.set(0, 0, 0); g2.set(0, 0, 0);
    for (const i of nodes) { g1.x += x[i * 3]!; g1.y += x[i * 3 + 1]!; g1.z += x[i * 3 + 2]!; }
    for (const i of low) { const [from, k] = rod.round ? [sides, (i % cols) * 3] as const : [out, i * 3] as const; g2.x += from[k]!; g2.y += from[k + 1]!; g2.z += from[k + 2]!; }
    g1.divideScalar(nodes.length).sub(rod.root);
    const along = g1.dot(rod.axis);
    if (!rod.round && (along < 0.8 || along > rod.length)) return;
    g1.addScaledVector(rod.axis, -clamp(along, 0, rod.length));
    const gap = g1.lengthSq() - rod.thick * rod.thick;
    if (gap >= 0) return;
    if (!rod.round) flat(g2, rod.axis);
    if (g2.lengthSq() < 1e-6) return;
    g2.normalize();
    const lean = g1.dot(g2), need = Math.min(1.6, (-lean + Math.sqrt(lean * lean - gap)) * (nodes.length > low.length ? 1.6 : 1));
    for (const i of low) { const n = need * (1 - (rod.round && i < cols * 2 ? 0 : sunk[i]!)); x[i * 3]! += g2.x * n; x[i * 3 + 1]! += g2.y * n; x[i * 3 + 2]! += g2.z * n; }
  };
  for (const rod of rods) for (const row of rod.rows) for (let c = 0; c < cols; c++) {
    const i = row * cols + c, right = row * cols + next(c), below = i + cols, across = right + cols, edge = [below, across];
    push([below], [below], rod); push(edge, edge, rod); push([i, right, below, across], edge, rod); push([i, below], [below], rod);
  }
  for (let i = cols * 3; i < x.length; i += 3) {
    const n = Math.hypot(x[i]! - before[i]!, x[i + 1]! - before[i + 1]!, x[i + 2]! - before[i + 2]!);
    if (n > 3) for (let k = 0; k < 3; k++) x[i + k] = lerp(before[i + k]!, x[i + k]!, 3 / n);
  }
};
/** 躲腿躲到地底下的提回来 */
const aboveFloor = (x: Float64Array, floor: number) => { for (let i = cols * 3 + 2; i < x.length; i += 3) x[i] = Math.max(x[i]!, floor + 0.4); };
/** 胯：底下那三块（九胡.tsx 文件头），横着的一根，跟着上身转 */
const hipRod = (b: SkirtBody): Rod => ({ root: vec().set(-hipHalf, hipLow, 0).applyQuaternion(b.q).add(b.p), axis: vec().set(1, 0, 0).applyQuaternion(b.q), length: hipHalf * 2, thick: 2.75, rows: [0, 1], round: true });
const hipHalf = 1.9, hipLow = 18.95 - 19.7, /** 底下那三块的下沿、前沿，上身骨骼的坐标 */ hipFloor = 17.8 - 19.7, hipFront = -2.1;

const drapeAt = (b: SkirtBody): Drape => {
  const x = new Float64Array(count * 3), sides = new Float64Array(cols * 3), slack = new Float64Array(count), bodyUp = vec().set(0, 1, 0).applyQuaternion(b.q), belt = b.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, rad(b.bend * 0.5)));
  const heavy = smoothstep(-0.1, 0.55, bodyUp.z), pivot = vec().set(...beltPivot), origin = pivot.clone().applyQuaternion(b.q).add(b.p);
  // 裙子的竖直：大半认地心，小半跟身子；躺平了、倒过来就全跟身子
  const up = vec().set(0, 1, 0).applyQuaternion(belt), upright = new THREE.Quaternion().setFromUnitVectors(up, up.clone().lerp(zAxis, 0.62 * heavy).normalize()), hang = upright.multiply(belt);
  up.set(0, 1, 0).applyQuaternion(hang);
  const front = vec().set(0, 0, -1).applyQuaternion(hang), a = vec(), free = vec(), m = vec(), raise = vec(), side = vec();
  const limbs = b.limbs.map(({ from, to }, k) => {
    const root = vec().set(...from), axis = vec().set(...to).sub(root), length = axis.length() || 1, down = -axis.divideScalar(length).dot(up), away = flat(axis.clone(), up), s = away.length();
    return { root, axis, length, thick: thick[k % 2]!, rows: k % 2 ? [1, 2] : [0, 1, 2], tilt: Math.atan2(s, down), away: s > 1e-4 ? away.divideScalar(s) : front.clone() };
  });
  // 两条大腿一起往一边抬（蹲、团身、空翻、滑铲）：整圈跟着裹过去，对面那片兜到大腿底下，从前面、从下面都看不进去；前片过了膝盖照小腿往下垂
  const [thighR, shinR, thighL, shinL] = limbs as [(typeof limbs)[0], (typeof limbs)[0], (typeof limbs)[0], (typeof limbs)[0]], along = thighR.away.clone().multiplyScalar(thighR.tilt).addScaledVector(thighL.away, thighL.tilt).normalize();
  const common = (r: (typeof limbs)[0], l: (typeof limbs)[0]) => clamp(Math.min(r.tilt * r.away.dot(along), l.tilt * l.away.dot(along)), 0, wrapLimit);
  // 整圈裹住、正中往两腿中间陷（pinch）：腾空时，或者踩着地两条大腿都朝一边抬了四五十度。跑步交错那一下两条腿也都略微朝前，不能裹一下又放开
  const loose = heavy * (1 - b.aloft), fromPlumb = (r: Rod) => Math.acos(clamp(-r.axis.z, -1, 1)), bothUp = smoothstep(-0.2, 0.4, thighR.away.dot(thighL.away)) * smoothstep(0.65, 1, Math.min(fromPlumb(thighR), fromPlumb(thighL)));
  /** 弓步、单膝跪：一边膝盖压得很低，另一边抬着。身前照样搭在抬着的腿上，身后正中那几列从底下往前兜，贴着抬着的大腿下沿，从前面、后面、下面看进来都是布 */
  const kneeR = b.limbs[0]!.to[2], kneeL = b.limbs[2]!.to[2], kneeling = heavy * (1 - bothUp) * smoothstep(8, 5.5, Math.min(kneeR, kneeL) - b.floor) * smoothstep(0.5, 2, Math.abs(kneeR - kneeL)) * smoothstep(0, 2.5, thighR.root.z - Math.min(kneeR, kneeL));
  const pinch = (1 - kneeling) * Math.max(smoothstep(0, 0.5, 1 - loose), bothUp), both = common(thighR, thighL) * pinch;
  /** 两条大腿有多并着：一前一后劈开的时候，身前只有正中那道折往中间陷，不把旁边那道拽进抬着的腿里 */
  const together = smoothstep(0.3, 0.8, thighR.axis.dot(thighL.axis));
  // 跪着拧上身，裙摆搭在腿上不跟着转：腰上那圈转过去多少，下面两排就转回来多少
  const hips = flat(thighR.root.clone().sub(thighL.root), up).normalize(), belly = vec().set(1, 0, 0).applyQuaternion(hang), stay = new THREE.Quaternion().setFromAxisAngle(up, kneeling * Math.atan2(m.crossVectors(belly, hips).dot(up), belly.dot(hips)));
  const sunk = new Float64Array(count);
  const hem = common(shinR, shinL), wrapAxis = vec().crossVectors(along, up).normalize(), snug = lerp(tucked.flare, 1, loose);
  /** 没有腿顶着，第 r 排的点从上一排往哪边垂 */
  const plumb = (r: number, i: number) => {
    free.set(...restOf(i)).sub(m.set(...restOf(i - cols)));
    if (r > 1) { free.x *= lerp(0.75, 1, snug); free.z *= snug; }
    free.applyQuaternion(hang).applyQuaternion(stay).normalize();
    if (kneeling > 0 && r < 3) { side.set(...restOf(i)).sub(pivot).applyQuaternion(hang); free.addScaledVector(m.copy(side).applyQuaternion(stay).sub(side), 0.5 / tall[i]!).normalize(); }
    return free;
  };
  /** a 是从上一排照 free 垂下来的这一点；够到地就往外铺 */
  const spread = (i: number) => {
    const L = tall[i]!;
    if (a.z >= b.floor + 0.6) return;
    a.addScaledVector(free, -L);
    const z = clamp((b.floor + 0.6 - a.z) / L, -1, 1), out = side.set(free.x, free.y, 0);
    if (out.length() < 0.2) out.copy(m.set(...restOf(i)).setY(0).applyQuaternion(hang)).setZ(0);
    a.addScaledVector(out.normalize(), L * Math.sqrt(1 - z * z));
    a.z += L * z;
  };
  for (let c = 0; c < cols; c++) {
    a.set(...restOf(c)).sub(pivot).applyQuaternion(belt).add(origin).toArray(x, c * 3);
    const ahead = flat(side.set(...restOf(cols * 2 + c)).setY(0).applyQuaternion(hang), up).normalize().dot(along);
    side.toArray(sides, c * 3);
    // 这一条褶在每条腿的哪一边：腿朝它抬才搭得着
    const place = vec().set(...restOf(cols * 2 + c)).sub(pivot).applyQuaternion(hang).applyQuaternion(stay).add(origin), seen = [0, 1].map((leg) => flat(place.clone().sub(limbs[leg * 2]!.root), up).normalize());
    for (let r = 1; r < rows; r++) {
      const i = r * cols + c, L = tall[i]!;
      plumb(r, i).applyAxisAngle(wrapAxis, r === 1 ? both * lerp(0.12, 0.62, (ahead + 1) / 2) : r === 2 ? both * lerp(0.9, 1, (ahead + 1) / 2) : lerp(both * 0.9, Math.min(both, hem + 0.35), (ahead + 1) / 2));
      raise.set(0, 0, 0);
      let raised = 0;
      limbs.forEach((l, k) => {
        if (r === 1 && k % 2) return;
        const w = Math.max(0, seen[k >> 1]!.dot(l.away)) ** 1.5;
        if (w < 1e-3) return;
        m.copy(flat(side.copy(free), up)).normalize().multiplyScalar(1 - 0.6 * w).addScaledVector(l.away, 0.6 * w).normalize();
        const tilt = l.tilt * w, fore = m.dot(front), row = r - 1, most = (way: number) => lerp(lift.air[way]![row]!, lift.ground[way]![row]!, 1 - b.aloft), limit = Math.max(rad(lerp(most(1), most(fore > 0 ? 0 : 2), fore * fore)), both + 0.1);
        // 这一节的下端刚好贴着腿的表面，要往外抬到几度
        side.copy(a).sub(l.root);
        const clear = side.dot(m) * Math.cos(tilt) + side.dot(up) * Math.sin(tilt) - l.thick, need = tilt - Math.asin(clamp(clear / L, -0.6, 1)), own = Math.atan2(free.dot(m), -free.dot(up));
        const more = Math.max(0, Math.min(need, limit) - own) * smoothstep(0, 0.3, w);
        raise.addScaledVector(m, more);
        raised = Math.max(raised, more);
      });
      const size = raise.length();
      if (size > 1e-6) free.applyAxisAngle(side.crossVectors(raise.divideScalar(size), up).normalize(), Math.min(size, raised));
      a.addScaledVector(free, L);
      spread(i);
      a.toArray(x, i * 3);
    }
  }
  const out = outwardOf(x), rods: readonly Rod[] = [hipRod(b), ...limbs];
  clearBody(x, out, sides, rods, sunk);
  aboveFloor(x, b.floor);
  /** 第 c 列的下面两排往 two、three 兜 k 成。每一节是荡过去的，不是直着抽过去：抽到半路裙摆比裆还高，底下就空了 */
  const bring = (c: number, two: THREE.Vector3, three: THREE.Vector3, k: number) => {
    const [r1, r2, r3] = [1, 2, 3].map((r) => vec().fromArray(x, (cols * r + c) * 3)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3], lower = swing(r3.sub(r2), three.clone().sub(two), k), upper = swing(r2.sub(r1), two.clone().sub(r1), k).add(r1);
    upper.toArray(x, (cols * 2 + c) * 3);
    lower.add(upper).toArray(x, (cols * 3 + c) * 3);
    for (const r of [2, 3]) sunk[cols * r + c] = Math.max(sunk[cols * r + c]!, k);
  };
  if (pinch > 0) for (const [c, { share, left, past }] of pinned) {
    // 两条腿上同样远的两点，正中间；能陷多深看两腿离得多开
    const [two, three] = [2, 3].map((r) => {
      const down = r === 2 ? 6.6 : 10.8, on = (thigh: Rod, shin: Rod, to: THREE.Vector3) => (down < thigh.length ? to.copy(thigh.root).addScaledVector(thigh.axis, down) : to.copy(shin.root).addScaledVector(shin.axis, down - thigh.length));
      on(thighR, shinR, g1); on(thighL, shinL, g2);
      const across = side.copy(g2).sub(g1), half = across.length() / 2, centre = g1.clone().add(g2).multiplyScalar(0.5);
      across.normalize();
      const off = flat(a.fromArray(x, (r * cols + c) * 3).sub(centre), across).normalize(), room = Math.sqrt(Math.max(0, 4.2 - half * half));
      return centre.addScaledVector(off, room > 0 ? room : -past).addScaledVector(across, left);
    }) as [THREE.Vector3, THREE.Vector3];
    bring(c, two, three, pinch * share * (share < 1 ? together : 1));
  }
  if (kneeling > 0) {
    // 正中那列和抬着的腿那边一列：第二排从那三块的前沿底下绕过去，裙摆贴住抬着的大腿的下沿；正中那列的裙摆挨着大腿里侧往上收一点，不留缝
    const [raised, toward] = kneeR > kneeL ? [thighR, 1] as const : [thighL, -1] as const, below = flat(up.clone().negate(), raised.axis).normalize(), middle = thighR.root.clone().add(thighL.root).multiplyScalar(0.5);
    for (const [c, across, down] of [[backCol + toward, 1.8, 1.6], [backCol, -0.9, 0.2]] as const) {
      const two = vec().set(across * toward, hipFloor, hipFront).applyQuaternion(b.q).add(b.p).addScaledVector(up, -0.9).addScaledVector(raised.away, -0.5), three = raised.root.clone().addScaledVector(raised.axis, 4).addScaledVector(below, down);
      bring(c, two, three.addScaledVector(hips, across * toward - side.copy(three).sub(middle).dot(hips)), kneeling);
    }
  }
  for (let i = cols; i < count; i++) slack[i] = clamp(Math.min(...rods.map((l) => { side.fromArray(x, i * 3).sub(l.root); const t = clamp(side.dot(l.axis), 0, l.length); return side.addScaledVector(l.axis, -t).length() - l.thick; })), 0, 2.4);
  return { x, out, sides, slack, heavy, sway: lerp(tucked.reach, 1, loose) * lerp(1, tucked.reach, kneeling), sunk, rods, floor: b.floor };
};
export const freshCloth = (b: SkirtBody): Cloth => ({ x: drapeAt(b).x, v: new Float64Array(count * 3) });
export const copyCloth = (c: Cloth): Cloth => ({ x: c.x.slice(), v: c.v.slice() });
/** 同一刻的两份布，换过去 k 成 */
export const mixCloth = (a: Cloth, b: Cloth, k: number): Cloth => ({ x: a.x.map((v, i) => lerp(v, b.x[i]!, k)), v: a.v.map((v, i) => lerp(v, b.v[i]!, k)) });
/** 瞬移、换场、一帧里翻过去大半圈：跟着身子整个搬过去，再收拾到新姿势搭得住的地方（腿可能已经换了样子） */
export const carryCloth = (c: Cloth, from: SkirtBody, to: SkirtBody, at: number) => {
  const turn = to.q.clone().multiply(from.q.clone().invert()), a = vec();
  for (let i = 0; i < count; i++) a.fromArray(c.x, i * 3).sub(from.p).applyQuaternion(turn).add(to.p).toArray(c.x, i * 3);
  c.v.fill(0);
  stepOnce(c, drapeAt(to), at, substep, [0, 0, 0], [0, 0, 0]);
  c.v.fill(0);
};

const mixBody = (a: SkirtBody, b: SkirtBody, k: number): SkirtBody => {
  const at = (p: V3, q: V3): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  return { p: a.p.clone().lerp(b.p, k), q: a.q.clone().slerp(b.q, k), bend: lerp(a.bend, b.bend, k), aloft: lerp(a.aloft, b.aloft, k), limbs: b.limbs.map((l, i) => ({ from: at(a.limbs[i]!.from, l.from), to: at(a.limbs[i]!.to, l.to) })), floor: k < 1 ? Math.min(a.floor, b.floor) : b.floor };
};
/** 走 sec 秒到 at 那一刻：身子从 from 动到 to，flow 迎面的气流（像素/秒），push 她自己的加速度（像素/秒²） */
export const stepCloth = (c: Cloth, from: SkirtBody, to: SkirtBody, at: number, sec: number, flow: V3, push: V3) => {
  const n = Math.max(1, Math.round(sec / substep));
  for (let i = 1; i <= n; i++) stepOnce(c, drapeAt(mixBody(from, to, i / n)), at - sec + (sec * i) / n, sec / n, flow, push);
};

const p = new Float64Array(count * 3);
/** 一小步：先照受的力走，再反复收拾——布不能拉长、不能晃过头、不能穿进腿里 */
const stepOnce = (c: Cloth, d: Drape, t: number, h: number, flow: V3, push: V3) => {
  const pace = Math.hypot(...flow), weight = gravity * (0.12 + 0.88 * d.heavy), /** 从脚下往上吹（往下掉得快）：本来最容易掀起来，许它晃的就更少 */ sway = d.sway * lerp(1, 0.35, smoothstep(60, 200, flow[2]));
  for (let i = 0; i < cols * 3; i++) p[i] = d.x[i]!;
  for (let i = cols; i < count; i++) {
    // 风里一鼓一鼓的：一波一波往裙摆传，每条褶错开
    const row = Math.floor(i / cols), beat = pace * 1.3 * (row / 3) * Math.sin(t * 34 - row * 1.5 + (i % cols) * 2.2);
    for (let k = 0; k < 3; k++) {
      const j = i * 3 + k, up = j - cols * 3, want = d.x[j]! - d.x[up]! - (c.x[j]! - c.x[up]!);
      c.v[j] = c.v[j]! + (air * (flow[k]! - c.v[j]!) - push[k]! + memory * want + beat * d.out[j]! - (k === 2 ? weight : 0)) * h;
      p[j] = c.x[j]! + c.v[j]! * h;
    }
  }
  const pull = (i: number, j: number, want: number, wi: number, wj: number) => {
    const [a, b] = [i * 3, j * 3], x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, z = p[b + 2]! - p[a + 2]!, n = Math.hypot(x, y, z) || 1, k = (n - want) / n / (wi + wj);
    p[a]! += x * k * wi; p[a + 1]! += y * k * wi; p[a + 2]! += z * k * wi;
    p[b]! -= x * k * wj; p[b + 1]! -= y * k * wj; p[b + 2]! -= z * k * wj;
  };
  for (let pass = 0; pass < passes; pass++) {
    for (let i = cols; i < count; i++) pull(i - cols, i, tall[i]!, i < cols * 2 ? 0 : 0.45, 1);
    for (let i = cols; i < count; i++) {
      const j = i - (i % cols) + next(i % cols), most = wide[i]! * open[Math.floor(i / cols)]!, least = wide[i]! * 0.5, n = Math.hypot(p[j * 3]! - p[i * 3]!, p[j * 3 + 1]! - p[i * 3 + 1]!, p[j * 3 + 2]! - p[i * 3 + 2]!);
      if (n > most) pull(i, j, most, 1, 1);
      else if (n < least) pull(i, j, lerp(n, least, 0.4), 1, 1);
    }
    for (let i = cols; i < count; i++) {
      const a = i * 3, most = reach[Math.floor(i / cols)]! * sway * (1 - 0.7 * d.sunk[i]!);
      let x = p[a]! - d.x[a]!, y = p[a + 1]! - d.x[a + 1]!, z = p[a + 2]! - d.x[a + 2]!;
      const inward = -(x * d.out[a]! + y * d.out[a + 1]! + z * d.out[a + 2]!) - d.slack[i]!;
      if (inward > 0) { x += d.out[a]! * inward; y += d.out[a + 1]! * inward; z += d.out[a + 2]! * inward; }
      const n = Math.hypot(x, y, z), k = n > most ? most / n : 1;
      p[a] = d.x[a]! + x * k; p[a + 1] = d.x[a + 1]! + y * k; p[a + 2] = d.x[a + 2]! + Math.min(z * k, most * rise);
    }
    if (pass > 1) clearBody(p, d.out, d.sides, d.rods, d.sunk);
    aboveFloor(p, d.floor);
  }
  for (let j = 0; j < count * 3; j++) { c.v[j] = j < cols * 3 ? 0 : clamp((p[j]! - c.x[j]!) / h, -420, 420); c.x[j] = p[j]!; }
};
/** 布的点换到上身骨骼自己的坐标，画的时候挂在那根骨骼上 */
export const clothOnBody = (c: Cloth, b: SkirtBody): Float64Array => {
  const back = b.q.clone().invert(), a = vec(), out = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) a.fromArray(c.x, i * 3).sub(b.p).applyQuaternion(back).toArray(out, i * 3);
  return out;
};
