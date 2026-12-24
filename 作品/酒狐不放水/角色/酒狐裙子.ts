// 酒狐的裙子：模型原样是挂在腰上的十二条硬片，一跑、一弓步就各翘各的，大腿从缝里露出来。这里把它们当成连着的一整圈布来算：十二条褶、每条三节，褶和褶的边共用一个点，不会裂开；前后正中那两条中间再多一道折线，能往两腿中间陷。
// 每一刻先算出这圈布垂着该在哪（drapeAt）：往下垂，大腿抬起来就搭在大腿上、过了膝盖再垂下去，跪下就铺在地上；再让它带着重力、迎面的气流、自己的惯性在这个位置外面晃，往里不许穿进腿里。
// 裙底不能露（九胡.tsx 文件头「反重力裙子」，用户 10-06）：晃出去最多 `reach`，往外抬最多 `lift`，风再大、转得再快、翻跟头都掀不过去。贴图和厚度还是原来那些硬片，跟着布上的点一起弯（酒狐裙面.tsx 画）。
// 坐标：场景的东、北、上，以她脚下那一点为原点，单位像素。纯计算。
import * as THREE from 'three';
import { clamp, lerp, mod, rad, smoothstep } from '@engine/core/数学.ts';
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
type Texel = readonly [number, number];
/** 一片硬片上的第 f 个面：四个角（左上、右上、右下、左下）和贴图 */
const faceOf = (g: THREE.BufferGeometry, f: number) => { const p = g.getAttribute('position'), t = g.getAttribute('uv'); return { v: [0, 1, 2, 3].map((i) => vec().fromBufferAttribute(p, f * 4 + i)), w: [0, 1, 2, 3].map((i): Texel => [t.getX(f * 4 + i), t.getY(f * 4 + i)]) }; };
/** 静止时围裙朝前的那几面，靠外的在前 */
const apronFront = apron.flatMap((name) => {
  const g = restGeometry(name), depth = ({ v }: ReturnType<typeof faceOf>) => v.reduce((a, b) => a + b.z, 0);
  return Array.from({ length: g.getAttribute('position').count / 24 }, (_, cube) => [0, 1, 2, 3, 4, 5].map((f) => faceOf(g, cube * 6 + f)).reduce((a, b) => (depth(b) < depth(a) ? b : a)));
}).sort((a, b) => a.v[0]!.z - b.v[0]!.z);
/** 裙子上这一小块要是整个盖在围裙底下，回来围裙那儿的贴图：褶折得狠了会从围裙里顶出来一点，顶出来的也得是白的 */
const underApron = (corners: readonly THREE.Vector3[]): Texel[] | undefined => {
  const onFace = ({ v }: (typeof apronFront)[number], x: number, y: number): Texel => { const [a, b, , d] = v as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], [bx, by, dx, dy] = [b.x - a.x, b.y - a.y, d.x - a.x, d.y - a.y], det = bx * dy - by * dx; return [((x - a.x) * dy - (y - a.y) * dx) / det, ((y - a.y) * bx - (x - a.x) * by) / det]; };
  const covered = (x: number, y: number) => apronFront.find((face) => onFace(face, x, y).every((k) => k >= 0 && k <= 1)), edge = 0.35;
  // 朝里的那面不算：从底下看见的是裙子的里子
  if (e3.crossVectors(e1.subVectors(corners[3]!, corners[0]!), e2.subVectors(corners[1]!, corners[0]!)).normalize().z > 0.3) return undefined;
  if (!corners.every((c) => [[edge, 0], [-edge, 0], [0, -edge]].every(([x, y]) => covered(c.x + x!, c.y + y!)))) return undefined;
  const face = covered(corners.reduce((a, c) => a + c.x / 4, 0), corners.reduce((a, c) => a + c.y / 4, 0));
  return face && corners.map((c) => { const [x, y] = onFace(face, c.x, c.y); return [0, 1].map((k) => lerp(lerp(face.w[0]![k]!, face.w[1]![k]!, x), lerp(face.w[3]![k]!, face.w[2]![k]!, x), y)) as [number, number]; });
};
/** 褶和褶叠着的地方最多伸过布点那条线多少像素：再长，布一折那截就直着支出去成了一根刺 */
const pleatLap = 0.3;
/** 贴图、三角形和每个顶点绑在哪。围裙一片盖着好几块布，横竖都切开跟着折 */
export const skirtSkin = (() => {
  const binds: Bind[] = [], uv: number[] = [], index: number[] = [];
  const quad = (points: readonly THREE.Vector3[], texels: readonly Texel[], patchOf: (v: THREE.Vector3) => Bind) => {
    const at = binds.length;
    points.forEach((p, i) => { binds.push(patchOf(p)); uv.push(...texels[i]!); });
    index.push(at, at + 3, at + 2, at, at + 2, at + 1);
  };
  const faces = (name: string, pieces: readonly [across: number, down: number], patchOf: (v: THREE.Vector3) => Bind, texelsOf?: (corners: readonly THREE.Vector3[]) => Texel[] | undefined) => {
    const g = restGeometry(name);
    for (let f = 0; f < g.getAttribute('position').count / 4; f++) {
      const { v, w } = faceOf(g, f);
      const at = (x: number, y: number) => v[0]!.clone().lerp(v[1]!, x).lerp(v[3]!.clone().lerp(v[2]!, x), y), tex = (x: number, y: number) => [0, 1].map((k) => lerp(lerp(w[0]![k]!, w[1]![k]!, x), lerp(w[3]![k]!, w[2]![k]!, x), y)) as [number, number];
      const nx = v[0]!.distanceTo(v[1]!) > 1.5 ? pieces[0] : 1, ny = Math.abs(v[0]!.y - v[3]!.y) > 1.5 ? pieces[1] : 1;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const [x0, x1, y0, y1] = [i / nx, (i + 1) / nx, j / ny, (j + 1) / ny];
        const corners = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
        quad(corners, texelsOf?.(corners) ?? [tex(x0, y0), tex(x1, y0), tex(x1, y1), tex(x0, y1)], patchOf);
      }
    }
  };
  const nearest = (patches: readonly number[], v: THREE.Vector3) => patches.map((patch) => bindTo(patch, v)).reduce((x, y) => (y.off < x.off ? y : x));
  // 身后几条上一节比布点那一排长一截：每个角绑在它真正落进去的那一节，接头两边是同一个点，折弯了也不裂开
  strips.forEach((names, s) => names.forEach((name, row) => {
    const inFront = s < 2 || s === strips.length - 1, parts = patchesOf(s).length, onto = patchesOf(s).flatMap((p) => [row - 1, row, row + 1].filter((r) => r >= 0 && r < rows - 1).map((r) => r * cols + p));
    faces(name, inFront ? [4, 4] : [parts * 2, 3], (v) => { const b = nearest(onto, v), lap = pleatLap / wide[b.patch - (b.patch % cols) + ((b.patch + cols - 1) % cols)]!; return { ...b, s: clamp(b.s, -lap, 1 + lap) }; }, inFront ? underApron : undefined);
  }));
  // 里衬：布点连成的一整张，夹在布的里外两面中间，用那条布朝外那一面的贴图。条和条、节和节的边各弯各的，折得狠了会错开一线，从那儿看进去还是裙子
  strips.forEach((names, s) => names.forEach((name, row) => {
    const g = restGeometry(name), sides = Array.from({ length: g.getAttribute('position').count / 4 }, (_, f) => faceOf(g, f)), centre = (v: readonly THREE.Vector3[]) => v.reduce((a, b) => a.add(b), vec()).divideScalar(v.length), box = centre(sides.map(({ v }) => centre(v))), away = vec().set(box.x, 0, box.z);
    const facing = ({ v }: (typeof sides)[number]) => centre(v).sub(box).normalize().dot(away), { w } = sides.reduce((a, b) => (facing(b) > facing(a) ? b : a)), patches = patchesOf(s), n = 3;
    const tex = (x: number, y: number) => [0, 1].map((k) => lerp(lerp(w[0]![k]!, w[1]![k]!, x), lerp(w[3]![k]!, w[2]![k]!, x), y));
    // 四个点拧着的时候一整块的两个三角会鼓出去，切细了才跟布的里外两面贴着
    patches.forEach((patch, i) => { for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const at = binds.length;
      for (const [x, y] of [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]] as const) { binds.push({ patch: row * cols + patch, s: x / n, r: y / n, d: 0 }); uv.push(...tex((i + x / n) / patches.length, y / n)); }
      index.push(at, at + 3, at + 2, at, at + 2, at + 1);
    } });
  }));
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
/** 一条腿上的一节：从哪到哪；它自己的右手边是哪边（腿往外张、拧着的时候跟着转） */
export type Limb = { from: V3; to: V3; right: V3 };
/** 这一刻的身子：上身骨骼在哪、怎么转，弯腰几度，右大腿、右小腿、左大腿、左小腿，腾空了多少（0～1），地面多高（不知道就给 −∞），两条腿摆成什么样（legShape） */
export type SkirtBody = { p: THREE.Vector3; q: THREE.Quaternion; bend: number; limbs: readonly Limb[]; aloft: number; floor: number; legs: LegShape };
/** 踩着地的时候布怎么收，看两条腿：squat 两条大腿都朝一边抬了四五十度（蹲、滑铲；跑步交错那一下只略微朝前，不算）；kneelR、kneelL 弓步、单膝跪，一边膝盖压得很低，抬着的是右腿、左腿。都是几成 */
export type LegShape = { squat: number; kneelR: number; kneelL: number };
export const legShape = (limbs: readonly Limb[], floor: number): LegShape => {
  const [thighR, , thighL] = limbs as [Limb, Limb, Limb, Limb], [r, l] = [thighR, thighL].map(({ from, to }) => new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize()) as [THREE.Vector3, THREE.Vector3];
  const plumb = (d: THREE.Vector3) => Math.acos(clamp(-d.z, -1, 1)), ahead = (r.x * l.x + r.y * l.y) / (Math.hypot(r.x, r.y) * Math.hypot(l.x, l.y) || 1), squat = smoothstep(-0.2, 0.4, ahead) * smoothstep(0.65, 1, Math.min(plumb(r), plumb(l)));
  const [kneeR, kneeL] = [thighR.to[2], thighL.to[2]], low = Math.min(kneeR, kneeL), kneel = (1 - squat) * smoothstep(8, 5.5, low - floor) * smoothstep(0, 2.5, thighR.from[2] - low);
  return { squat, kneelR: kneel * smoothstep(0.5, 2, kneeR - kneeL), kneelL: kneel * smoothstep(0.5, 2, kneeL - kneeR) };
};
/** 布的状态：点的位置和速度。第 0 排钉在腰上 */
export type Cloth = { x: Float64Array; v: Float64Array };
/** 顶着布的一根圆柱：根在哪、朝哪、多长、多粗；管哪几排布；round 两头是圆的（胯），腿那几节大腿根以上归胯管 */
type Rod = { root: THREE.Vector3; axis: THREE.Vector3; length: number; thick: number; rows: readonly number[]; round?: boolean };
/** 这一刻布垂着该在哪、每个点和每一列朝外是哪边、往里还能让多少（到腿的表面），重力有多管用，最多晃出去几成，哪几个点故意陷在两腿中间、不让腿顶出来（几成），哪几个点贴着腿、晃得小（几成），胯和四节腿 */
type Drape = { x: Float64Array; out: Float64Array; sides: Float64Array; slack: Float64Array; heavy: number; sway: number; sunk: Float64Array; held: Float64Array; rods: readonly Rod[]; floor: number };

const gravity = 520, air = 2.6, memory = 110, substep = 1 / 180, passes = 4;
/** 每一排最多晃出去多远（像素）；横着最多拉开到静止时的几倍（褶子是能打开的） */
const reach = [0, 1.1, 3.4, 6.2], open = [1, 1.15, 1.45, 1.75];
/** 晃出去的里面，往上掀最多占几成：跑起来往后拖就好，不能翻起来 */
const rise = 0.55;
/** 每一节最多往外抬多少度：身前、身侧、身后。身后收得紧，小腿往后勾起来的时候宁可让它穿过裙摆；离了地常从下面往上拍，更紧 */
const lift = { ground: [[78, 92, 84], [44, 54, 60], [30, 38, 52]], air: [[84, 98, 80], [40, 48, 48], [20, 26, 30]] } as const;
/** 离了地、躺平、倒过来：裙摆收到几成，晃出去也只许几成；单膝跪着裙摆压在腿和地上，也只许晃这么多 */
const tucked = { flare: 0.42, reach: 0.5 };
/** 哪一列归哪条腿：0 右腿、1 左腿、−1 前后正中，两条腿都沾一点 */
const legOf = (c: number) => (c % backCol === 0 ? -1 : c < backCol ? 1 : 0);
/** 正中那两列让一条腿带起来几成：抬着的腿从旁边顶出去，正中那道褶顺着大腿里侧垂下来，挡住底下和撑着地的那条腿 */
const midShare = 0.35;
/**
 * 每一列贴着自己那条腿的时候挨在哪儿：从腿的中线往外、往前多少像素。air 腾空、蹲下时贴过去几成（里侧贴紧，外侧留着飘），high 腾空又把这条腿抬高了几成（不然大腿底下的布往下坠开，从前面、下面看得进去），
 * up 踩着地、这条腿抬起来时几成（里侧那道褶挪到大腿的内沿，整条大腿盖得住）。身子放平、倒过来，全都贴紧
 */
const hug: readonly { out: number; fore: number; air: number; high: number; up: number }[] = [{ out: -1.9, fore: 2.65, air: 1, high: 1, up: 1 }, { out: 2.4, fore: 2.9, air: 0.7, high: 0.7, up: 0.5 }, { out: 2.9, fore: 1.4, air: 0.5, high: 0.6, up: 0 }, { out: 2.9, fore: -1.4, air: 0.5, high: 0.85, up: 0 }, { out: 2.3, fore: -2.8, air: 0.85, high: 1, up: 0 }, { out: -1.9, fore: -2.65, air: 1, high: 1, up: 0 }];
/** 贴得越紧裙摆那一排越挨着腿面：离中线往外、往前最多这么多 */
const cuff = { out: 2.25, fore: 2.55 };
/** 正中两列腾空、蹲下时从胯底下绕过去，在两腿中间交叉合上：身前那列拉到靠前那条腿的里侧后沿，身后那列拉到另一条腿的里侧前沿，从脚底往上看也是闭着的 */
const crossed = { out: -2.1, front: -3.2, back: 2.8 };
/** 身后的布最多跟着小腿折多少：再弯就让小腿从裙摆里穿出去 */
const backBend = 0.6;
/** 两条腿一起抬，整圈最多跟着裹过去多少：再高前片就翻到胸口上了 */
const wrapLimit = rad(82);
/** 大腿、小腿当成多粗的圆柱，已经算上布的厚度 */
const thick = [3.05, 2.8] as const;
const zAxis = new THREE.Vector3(0, 0, 1), xAxis = new THREE.Vector3(1, 0, 0);
const flat = (v: THREE.Vector3, up: THREE.Vector3) => v.addScaledVector(up, -v.dot(up));
const [g1, g2] = [vec(), vec()];
/** 从 p 转到 q 走 k 成：方向沿弧转，长度直着变。改的是 p */
const swing = (p: THREE.Vector3, q: THREE.Vector3, k: number) => { const n = p.length() || 1, m = q.length() || 1; return p.divideScalar(n).applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(p, q.clone().divideScalar(m)), k)).multiplyScalar(lerp(n, m, k)); };
/** 布不许叫胯和腿顶穿：每个点、每块布的中间、下沿和两边的中点，陷进去就把下面那排点往外推（上面那排归上一排管，一起推会越拽越长），总共不超过 3 像素，看得见的每一节也不许拽过原来的一倍半。改的是 x，回来推之前的。腿那几节两头各管到膝盖外面一点，再多布就在膝盖上翻起来。sides 是每列朝外的方向，绕开胯用它；绕开腿照布朝外的方向 */
const clearBody = (x: Float64Array, out: Float64Array, sides: Float64Array, rods: readonly Rod[], sunk: Float64Array): Float64Array => {
  const before = x.slice();
  const push = (nodes: readonly number[], low: readonly number[], rod: Rod) => {
    g1.set(0, 0, 0); g2.set(0, 0, 0);
    for (const i of nodes) { g1.x += x[i * 3]!; g1.y += x[i * 3 + 1]!; g1.z += x[i * 3 + 2]!; }
    for (const i of low) { const [from, k] = rod.round ? [sides, (i % cols) * 3] as const : [out, i * 3] as const; g2.x += from[k]!; g2.y += from[k + 1]!; g2.z += from[k + 2]!; }
    g1.divideScalar(nodes.length).sub(rod.root);
    const along = g1.dot(rod.axis);
    if (!rod.round && (along < 0.8 || along > rod.length + 0.8)) return;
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
  for (let i = cols; i < count; i++) {
    g2.fromArray(before, i * 3); g1.fromArray(x, i * 3).sub(g2).clampLength(0, 3).add(g2);
    if (sunk[i] === 0) { g2.fromArray(x, (i - cols) * 3); g1.sub(g2).clampLength(0, 1.55 * tall[i]!).add(g2); }
    g1.toArray(x, i * 3);
  }
  return before;
};
/** 躲腿躲到地底下的提回来 */
const aboveFloor = (x: Float64Array, floor: number) => { for (let i = cols * 3 + 2; i < x.length; i += 3) x[i] = Math.max(x[i]!, floor + 0.4); };
/** 胯：底下那三块（九胡.tsx 文件头），横着的一根，跟着上身转 */
const hipRod = (b: SkirtBody): Rod => ({ root: vec().set(-hipHalf, hipLow, 0).applyQuaternion(b.q).add(b.p), axis: vec().set(1, 0, 0).applyQuaternion(b.q), length: hipHalf * 2, thick: 2.75, rows: [0, 1], round: true });
/** 正中两列从胯底下绕过去，离胯的中线多远：底下那三块的前后下沿，加上布的一半厚 */
const hipThick = 2.9;
const hipHalf = 1.9, hipLow = 18.95 - 19.7, /** 底下那三块的下沿、前沿，上身骨骼的坐标 */ hipFloor = 17.8 - 19.7, hipFront = -2.1;

/** 一条腿：髋在哪，大腿朝哪、多长，它的前面和外侧，膝盖弯多少（弧度） */
type Leg = { hip: THREE.Vector3; axis: THREE.Vector3; fore: THREE.Vector3; across: THREE.Vector3; length: number; bend: number };
/** 顺着腿的表面从大腿根往下走 s 像素到哪：离中线往外 out、往前 fore。前面绕过膝盖是一段圆弧；后面抄近路，最多跟着小腿折 backBend */
const onLeg = ({ hip, axis, fore: ahead, across, length, bend }: Leg, out: number, fore: number, s: number, to: THREE.Vector3) => {
  const turn = fore > 0 ? bend : Math.min(bend, backBend), corner = fore > 0 ? length : length + fore * Math.tan(turn / 2);
  to.copy(hip).addScaledVector(across, out);
  if (s <= corner) return to.addScaledVector(axis, s).addScaledVector(ahead, fore);
  const round = fore > 0 ? Math.min(turn, (s - corner) / fore) : turn, [cos, sin] = [Math.cos(round), Math.sin(round)], past = fore > 0 ? Math.max(0, s - corner - fore * turn) : s - corner - fore * Math.tan(turn / 2);
  return to.addScaledVector(axis, length + past * cos + fore * sin).addScaledVector(ahead, fore * cos - past * sin);
};
/** 一段长 long 的布从 from 垂到腿上，落在大腿根往下多少像素 */
const landsAt = (leg: Leg, out: number, fore: number, from: THREE.Vector3, long: number) => {
  const start = onLeg(leg, out, fore, 0, g1).sub(from), ahead = -start.dot(leg.axis);
  return ahead + Math.sqrt(Math.max(long * long - start.lengthSq() + ahead * ahead, (0.4 * long) ** 2));
};
/** 从 from 拉到 to 的一根绷紧的线，绕开胯：way 1 从身后经裆底往前绕，−1 从身前往后绕。两头是上身骨骼的坐标；回来总长、走 l 像素到哪 */
const tautUnder = (from: V3, to: V3, way: 1 | -1): { length: number; at: (l: number) => THREE.Vector3 } => {
  // 从侧面看：离胯的中线多远、朝哪（0 往下，往前为正）
  const polar = ([, y, z]: V3) => [Math.max(hipThick, Math.hypot(y - hipLow, z)), Math.atan2(-z, hipLow - y)] as const, [ra, a] = polar(from), [rb, z] = polar(to);
  const point = (r: number, angle: number) => [r * Math.cos(angle), r * Math.sin(angle)] as const, turn = mod(way * (z - a) + Math.PI / 2, Math.PI * 2) - Math.PI / 2, leave = Math.acos(hipThick / ra), land = Math.acos(hipThick / rb), arc = turn - leave - land;
  const start = point(ra, a), end = point(rb, z), [la, lb] = [Math.sqrt(ra * ra - hipThick * hipThick), Math.sqrt(rb * rb - hipThick * hipThick)], around = arc > 0 ? la + hipThick * arc + lb : Math.hypot(end[0] - start[0], end[1] - start[1]), length = Math.hypot(around, to[0] - from[0]);
  const mix = (p: readonly [number, number], q: readonly [number, number], k: number) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)] as const;
  return {
    length, at: (l) => {
      const k = Math.min(1, l / length), go = k * around, past = go - la - hipThick * arc;
      const [down, ahead] = arc <= 0 ? mix(start, end, k) : go < la ? mix(start, point(hipThick, a + way * leave), go / la) : past < 0 ? point(hipThick, a + way * (leave + (go - la) / hipThick)) : mix(point(hipThick, z - way * land), end, past / (lb || 1));
      return vec().set(lerp(from[0], to[0], k), hipLow - down, -ahead);
    },
  };
};
const drapeAt = (b: SkirtBody): Drape => {
  const x = new Float64Array(count * 3), sides = new Float64Array(cols * 3), slack = new Float64Array(count), bodyUp = vec().set(0, 1, 0).applyQuaternion(b.q), belt = b.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(xAxis, rad(b.bend * 0.5)));
  const heavy = smoothstep(-0.1, 0.55, bodyUp.z), pivot = vec().set(...beltPivot), origin = pivot.clone().applyQuaternion(b.q).add(b.p);
  // 裙子的竖直：大半认地心，小半跟身子；躺平了、倒过来就全跟身子
  const up = vec().set(0, 1, 0).applyQuaternion(belt), upright = new THREE.Quaternion().setFromUnitVectors(up, up.clone().lerp(zAxis, 0.62 * heavy).normalize()), hang = upright.multiply(belt);
  up.set(0, 1, 0).applyQuaternion(hang);
  const front = vec().set(0, 0, -1).applyQuaternion(hang), a = vec(), free = vec(), m = vec(), raise = vec(), side = vec();
  const limbs = b.limbs.map(({ from, to, right }, k) => {
    const root = vec().set(...from), axis = vec().set(...to).sub(root), length = axis.length() || 1, down = -axis.divideScalar(length).dot(up), away = flat(axis.clone(), up), s = away.length(), across = flat(vec().set(...right), axis).normalize();
    return { root, axis, length, across, fore: across.clone().cross(axis), thick: thick[k % 2]!, rows: k % 2 ? [1, 2] : [0, 1, 2], tilt: Math.atan2(s, down), away: s > 1e-4 ? away.divideScalar(s) : front.clone() };
  });
  // 两条大腿一起往一边抬（蹲、团身、空翻、滑铲）：整圈跟着裹过去，对面那片兜到大腿底下，从前面、从下面都看不进去；前片过了膝盖照小腿往下垂
  const [thighR, shinR, thighL, shinL] = limbs as [(typeof limbs)[0], (typeof limbs)[0], (typeof limbs)[0], (typeof limbs)[0]], along = thighR.away.clone().multiplyScalar(thighR.tilt).addScaledVector(thighL.away, thighL.tilt).normalize();
  const common = (r: (typeof limbs)[0], l: (typeof limbs)[0]) => clamp(Math.min(r.tilt * r.away.dot(along), l.tilt * l.away.dot(along)), 0, wrapLimit);
  // loose：1 是踩着地、身子立着，腾空、躺平往 0 走。kneeling 弓步、单膝跪：身前照样搭在抬着的腿上，身后正中那几列从底下往前兜，贴着抬着的大腿下沿，从前面、后面、下面看进来都是布
  const loose = heavy * (1 - b.aloft), [kneelR, kneelL] = [loose * b.legs.kneelR, loose * b.legs.kneelL], kneeling = Math.min(1, kneelR + kneelL);
  // 整圈裹住、正中往两腿中间陷几成：腾空，或者踩着地蹲下、滑铲
  const pinch = (1 - kneeling) * Math.max(smoothstep(0, 0.5, 1 - loose), b.legs.squat), both = common(thighR, thighL) * pinch;
  // 跪着拧上身，裙摆搭在腿上不跟着转：腰上那圈转过去多少，下面两排就转回来多少
  const hips = flat(thighR.root.clone().sub(thighL.root), up).normalize(), belly = vec().set(1, 0, 0).applyQuaternion(hang), stay = new THREE.Quaternion().setFromAxisAngle(up, kneeling * Math.atan2(m.crossVectors(belly, hips).dot(up), belly.dot(hips)));
  const sunk = new Float64Array(count), held = new Float64Array(count);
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
        const mine = legOf(c);
        if ((r === 1 && k % 2) || mine === 1 - (k >> 1)) return;
        const w = (mine < 0 ? midShare : 1) * Math.max(0, seen[k >> 1]!.dot(l.away)) ** 1.5;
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
    for (const r of [2, 3]) { sunk[cols * r + c] = Math.max(sunk[cols * r + c]!, k); held[cols * r + c] = Math.max(held[cols * r + c]!, k); }
  };
  // 贴着腿走：从上一排的点出发，布够得着腿上的哪儿就落在哪儿，再顺着腿往下铺一节
  const legs = ([[thighR, shinR, 1], [thighL, shinL, -1]] as const).map(([thigh, shin, side]): Leg => ({ hip: thigh.root, axis: thigh.axis, fore: thigh.fore, across: thigh.across.clone().multiplyScalar(side), length: thigh.length, bend: Math.max(0, Math.atan2(-shin.axis.dot(thigh.fore), shin.axis.dot(thigh.axis))) })) as [Leg, Leg];
  /** 躺平、倒过来：没有往脚那头垂的劲，裙摆全贴着腿 */
  const level = 1 - heavy;
  legs.forEach((leg, k) => {
    const limb = k ? thighL : thighR, ahead = limb.tilt * limb.away.dot(front), raised = smoothstep(rad(18), rad(55), ahead);
    hug.forEach(({ out, fore, air, high, up: onGround }, i) => {
      const c = k ? 1 + i : cols - 1 - i, share = Math.max(pinch * lerp(lerp(air, high, raised), 1, level), loose * (1 - kneeling) * raised * onGround);
      if (share === 0) return;
      const s = landsAt(leg, out, fore, m.fromArray(x, (cols + c) * 3), tall[cols * 2 + c]!), near = pinch * Math.max(level, fore < 0 ? raised : 0), hem = [Math.min(out, lerp(out, cuff.out, near)), Math.sign(fore) * Math.min(Math.abs(fore), lerp(Math.abs(fore), cuff.fore, near))] as const;
      bring(c, onLeg(leg, out, fore, s, vec()), onLeg(leg, ...hem, s + tall[cols * 3 + c]!, vec()), share);
      // 外侧这几列看得见，腿照样不许从布里顶出来
      if (i > 0 && i < 5) for (const r of [2, 3]) sunk[cols * r + c] = 0;
      held[cols * 2 + c] = held[cols * 3 + c] = share;
    });
  });
  if (pinch > 0) {
    // 哪条腿靠前：右腿靠前是 1。并着的时候偏一边，免得两层布正好对称、两边各留一道缝
    const lead = smoothstep(rad(-18), rad(4), Math.atan2(thighR.axis.dot(front), -thighR.axis.dot(up)) - Math.atan2(thighL.axis.dot(front), -thighL.axis.dot(up))), toBody = b.q.clone().invert();
    for (const [c, fore, way, near] of [[0, crossed.front, -1, lead], [backCol, crossed.back, 1, 1 - lead]] as const) {
      const at = m.fromArray(x, (cols + c) * 3).sub(b.p).applyQuaternion(toBody).toArray(), first = tall[cols * 2 + c]!, whole = first + tall[cols * 3 + c]!;
      const [r, l] = legs.map((leg) => {
        const lineTo = (s: number) => tautUnder(at, onLeg(leg, crossed.out, fore, s, side).sub(b.p).applyQuaternion(toBody).toArray(), way);
        // 布到头的时候正好落在腿沿上：对半找
        let [near0, far] = [4, 16];
        for (let i = 0; i < 7; i++) { const s = (near0 + far) / 2; if (lineTo(s).length < whole) near0 = s; else far = s; }
        const line = lineTo(near0);
        return [line.at(first), line.at(whole)].map((v) => v.applyQuaternion(b.q).add(b.p));
      }) as [[THREE.Vector3, THREE.Vector3], [THREE.Vector3, THREE.Vector3]];
      bring(c, l[0].lerp(r[0], near), l[1].lerp(r[1], near), pinch);
    }
  }
  for (const [raised, toward, k] of [[thighR, 1, kneelR], [thighL, -1, kneelL]] as const) {
    if (k === 0) continue;
    // 正中那列和抬着的腿那边一列：第二排从那三块的前沿底下绕过去，裙摆贴住抬着的大腿的下沿；正中那列的裙摆挨着大腿里侧往上收一点，不留缝
    const below = flat(up.clone().negate(), raised.axis).normalize(), middle = thighR.root.clone().add(thighL.root).multiplyScalar(0.5);
    for (const [c, across, down] of [[backCol + toward, 1.8, 1.6], [backCol, -0.9, 0.2]] as const) {
      const two = vec().set(across * toward, hipFloor, hipFront).applyQuaternion(b.q).add(b.p).addScaledVector(up, -0.9).addScaledVector(raised.away, -0.5), three = raised.root.clone().addScaledVector(raised.axis, 4).addScaledVector(below, down);
      bring(c, two, three.addScaledVector(hips, across * toward - side.copy(three).sub(middle).dot(hips)), k);
    }
  }
  if (held.some((k) => k > 0)) clearBody(x, outwardOf(x), sides, rods, sunk);
  for (let i = cols; i < count; i++) slack[i] = clamp(Math.min(...rods.map((l) => { side.fromArray(x, i * 3).sub(l.root); const t = clamp(side.dot(l.axis), 0, l.length); return side.addScaledVector(l.axis, -t).length() - l.thick; })), 0, 2.4);
  return { x, out, sides, slack, heavy, sway: lerp(tucked.reach, 1, loose) * lerp(1, tucked.reach, kneeling), sunk, held, rods, floor: b.floor };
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

/** 从 a 过到 b，k 成 */
export const mixLegs = (a: LegShape, b: LegShape, k: number): LegShape => ({ squat: lerp(a.squat, b.squat, k), kneelR: lerp(a.kneelR, b.kneelR, k), kneelL: lerp(a.kneelL, b.kneelL, k) });
const mixBody = (a: SkirtBody, b: SkirtBody, k: number): SkirtBody => {
  const at = (p: V3, q: V3): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  return { p: a.p.clone().lerp(b.p, k), q: a.q.clone().slerp(b.q, k), bend: lerp(a.bend, b.bend, k), aloft: lerp(a.aloft, b.aloft, k), legs: mixLegs(a.legs, b.legs, k), limbs: b.limbs.map((l, i) => ({ from: at(a.limbs[i]!.from, l.from), to: at(a.limbs[i]!.to, l.to), right: at(a.limbs[i]!.right, l.right) })), floor: k < 1 ? Math.min(a.floor, b.floor) : b.floor };
};
/** 走 sec 秒到 at 那一刻：身子从 from 动到 to，flow 迎面的气流（像素/秒），push 她自己的加速度（像素/秒²） */
export const stepCloth = (c: Cloth, from: SkirtBody, to: SkirtBody, at: number, sec: number, flow: V3, push: V3) => {
  const n = Math.max(1, Math.round(sec / substep));
  for (let i = 1; i <= n; i++) stepOnce(c, drapeAt(mixBody(from, to, i / n)), at - sec + (sec * i) / n, sec / n, flow, push);
};

const p = new Float64Array(count * 3), pushed = new Float64Array(count * 3);
/** 腿把布顶开的那一截，几成不算成速度：全算的话布挨一下就弹出去老远，裙角一翘一翘的 */
const dull = 0.9;
/** 一小步：先照受的力走，再反复收拾——布不能拉长、不能晃过头、不能穿进腿里 */
const stepOnce = (c: Cloth, d: Drape, t: number, h: number, flow: V3, push: V3) => {
  const pace = Math.hypot(...flow), weight = gravity * (0.12 + 0.88 * d.heavy), /** 从脚下往上吹（往下掉得快）：本来最容易掀起来，许它晃的就更少 */ sway = d.sway * lerp(1, 0.35, smoothstep(60, 200, flow[2]));
  for (let i = 0; i < cols * 3; i++) p[i] = d.x[i]!;
  pushed.fill(0);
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
      const a = i * 3, most = reach[Math.floor(i / cols)]! * sway * (1 - 0.92 * d.held[i]!);
      let x = p[a]! - d.x[a]!, y = p[a + 1]! - d.x[a + 1]!, z = p[a + 2]! - d.x[a + 2]!;
      const inward = -(x * d.out[a]! + y * d.out[a + 1]! + z * d.out[a + 2]!) - d.slack[i]!;
      if (inward > 0) { x += d.out[a]! * inward; y += d.out[a + 1]! * inward; z += d.out[a + 2]! * inward; }
      const n = Math.hypot(x, y, z), k = n > most ? most / n : 1;
      p[a] = d.x[a]! + x * k; p[a + 1] = d.x[a + 1]! + y * k; p[a + 2] = d.x[a + 2]! + Math.min(z * k, most * rise);
    }
    if (pass > 1) { const before = clearBody(p, d.out, d.sides, d.rods, d.sunk); for (let j = cols * 3; j < count * 3; j++) pushed[j] = pushed[j]! + p[j]! - before[j]!; }
    aboveFloor(p, d.floor);
  }
  for (let j = 0; j < count * 3; j++) { c.v[j] = j < cols * 3 ? 0 : clamp((p[j]! - pushed[j]! * dull - c.x[j]!) / h, -420, 420); c.x[j] = p[j]!; }
};
/** 围裙的外面离布多远，再加上飘带自己的一半厚（像素） */
const overApron = 2.3;
/** 腰前的飘带搭在围裙外面：p（场景坐标、相对脚下、像素）陷进围裙里多少，照围裙朝外的方向推出来，回来的是要挪的那一截。挨着的几块布按远近混着算，从一块滑到另一块不会跳 */
export const outOfApron = ({ x }: Cloth, p: THREE.Vector3, out: THREE.Vector3) => {
  let share = 0, height = 0;
  out.set(0, 0, 0);
  for (const row of [0, 1, 2]) for (const c of [cols - 2, cols - 1, 0, 1]) {
    const at = [row * cols + c, row * cols + next(c), (row + 1) * cols + c, (row + 1) * cols + next(c)] as const;
    corner(x, at[0], q00); corner(x, at[1], q10); corner(x, at[2], q01); corner(x, at[3], q11);
    ps.copy(q10).sub(q00).add(q11).sub(q01).multiplyScalar(0.5); pr.copy(q01).sub(q00).add(q11).sub(q10).multiplyScalar(0.5);
    pn.crossVectors(pr, ps).normalize();
    e1.copy(p).sub(q00.add(q10).add(q01).add(q11).multiplyScalar(0.25));
    const near = (t: number) => Math.max(0, 1 - Math.abs(t)), w = near(e1.dot(ps) / ps.lengthSq()) * near(e1.dot(pr) / pr.lengthSq());
    share += w; height += w * e1.dot(pn); out.addScaledVector(pn, w);
  }
  return share < 1e-6 ? out.set(0, 0, 0) : out.normalize().multiplyScalar(Math.max(0, overApron - height / share) * smoothstep(0, 0.4, share));
};
/** 布的点换到上身骨骼自己的坐标，画的时候挂在那根骨骼上 */
export const clothOnBody = (c: Cloth, b: SkirtBody): Float64Array => {
  const back = b.q.clone().invert(), a = vec(), out = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) a.fromArray(c.x, i * 3).sub(b.p).applyQuaternion(back).toArray(out, i * 3);
  return out;
};
