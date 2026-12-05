// 弯折：把挂在一根肢体上的面（皮肤方盒、外层、盔甲网格）在关节处连续地弯过去，给肘和膝用（亚波伦不放水的史蒂夫、应力转动的追兵两人）。纯计算、不碰 three。
// 用户 11-10 定史蒂夫加关节；用户 12-01 定关节要连续（「不应该弄成分格的方块……就像 Blender 里面那样应该是可以自然弯曲的」），原来上下两节斜接、外侧补弧面的折法换成这里的弯法。
// 坐标是部件里的模型像素（y 朝下 = 顺着肢体往手、脚去，z 朝后）。铰链平行 x 轴，过 (y = 切, z = 铰z)；角（弧度）绕 +x 右手：正 = 下段往 +z（后）弯（膝），负 = 往 −z（前）弯（肘）。
// - 弯曲区 y ∈ 切 ± 半宽：面先沿肢体切成薄片，每个截面整片转 角 × smoothstep，排在一条弯过去的中轴上（像弯一根管子）。区外上段不动，下段整块绕铰链转满角：
//   和 弯肢 的下节插槽、史蒂夫关节.ts 的脚底算法是同一个变换。中轴的 z 按角现算，让区尾正好接上下段。
// - 不让顶点直接绕铰链转 角 × w：那样点到铰链的距离不变，外侧在弯曲区两头鼓出一块、内侧凹进去（Agent 12-01 画侧面轮廓比过）。
// - 角大时内侧的料互相吃进去（侧面是平的，两层叠在一起会闪）：上段（原来 y ≤ 切 的面）只留角平分面这一侧，下段只留另一侧。切面弯过去正好落在角平分面上、
//   上下两段关于它镜像，裁出来的口对得上；内侧不挤时一个三角也不裁。
// - 贴图坐标照插值带过去（贴图跟着弯），法线跟截面一起转（明暗连续）。角 = 0 时原样返回，一个三角都不动。
import { lerpV, smoothstep01 } from '@engine/core/数学.ts';

export type Vertex = { p: readonly number[]; uv: readonly number[]; n: readonly number[] };
export type Triangle = readonly [Vertex, Vertex, Vertex];

/** 顶点表（每顶点 8 个数：x y z、u v、法线 x y z；四个顶点一个四边形，同 库/角色/网格盔甲.tsx）→ 三角，绕向照 (0,1,2)(0,2,3) */
export const vertexTableToTriangles = (vertices: readonly number[]): Triangle[] => {
  if (vertices.length % 32) throw new Error(`顶点表转三角：长度 ${vertices.length} 不是 32 的倍数`);
  const vertexAt = (i: number): Vertex => ({ p: vertices.slice(i * 8, i * 8 + 3), uv: vertices.slice(i * 8 + 3, i * 8 + 5), n: vertices.slice(i * 8 + 5, i * 8 + 8) });
  const triangles: Triangle[] = [];
  for (let q = 0; q < vertices.length / 8; q += 4) {
    const [a, b, c, d] = [vertexAt(q), vertexAt(q + 1), vertexAt(q + 2), vertexAt(q + 3)];
    triangles.push([a, b, c], [a, c, d]);
  }
  return triangles;
};

const lerpVertex = (a: Vertex, b: Vertex, t: number): Vertex => ({ p: lerpV(a.p, b.p, t), uv: lerpV(a.uv, b.uv, t), n: lerpV(a.n, b.n, t) });

type Face = { ny: number; nz: number; d: number };
const tolerance = 1e-7;
const sideOf = (face: Face, v: Vertex) => {
  const f = face.ny * v.p[1]! + face.nz * v.p[2]! - face.d;
  return Math.abs(f) < tolerance ? 0 : f;
};
// 边和面的交点：一律从 f < 0 的那头往 f > 0 的那头插，两侧各裁一遍算出来的是同一个数（接缝不裂）
const intersect = (a: Vertex, fa: number, b: Vertex, fb: number): Vertex => (fa < 0 ? lerpVertex(a, b, fa / (fa - fb)) : lerpVertex(b, a, fb / (fb - fa)));

/** 留下 面 的一侧（留 = −1：ny·y + nz·z ≤ d；+1：≥ d）。裁出来的多边形照原来的绕向扇形拆回三角 */
export const clipByPlane = (triangles: readonly Triangle[], face: Face, keepSide: 1 | -1): Triangle[] => {
  const kept: Triangle[] = [];
  for (const triangle of triangles) {
    const f = [sideOf(face, triangle[0]) * keepSide, sideOf(face, triangle[1]) * keepSide, sideOf(face, triangle[2]) * keepSide];
    if (f[0]! >= 0 && f[1]! >= 0 && f[2]! >= 0) {
      kept.push(triangle);
      continue;
    }
    if (f[0]! <= 0 && f[1]! <= 0 && f[2]! <= 0) continue;
    const clippedPolygon: Vertex[] = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (f[i]! >= 0) clippedPolygon.push(triangle[i]!);
      if (f[i]! * f[j]! < 0) clippedPolygon.push(intersect(triangle[i]!, f[i]! * keepSide, triangle[j]!, f[j]! * keepSide));
    }
    for (let i = 1; i + 1 < clippedPolygon.length; i++) kept.push([clippedPolygon[0]!, clippedPolygon[i]!, clippedPolygon[i + 1]!]);
  }
  return kept;
};

/** 凸多边形按面切成负侧、正侧两块，顶点照原来的顺序（交点同 clipByPlane 的算法，两块共用同一个数）；整块躺在面上的只归负侧，免得两边各留一份叠在一起 */
const splitPolygon = (polygon: readonly Vertex[], face: Face): { negative: Vertex[]; positive: Vertex[] } => {
  const f = polygon.map((v) => sideOf(face, v));
  if (f.every((v) => v <= 0)) return { negative: [...polygon], positive: [] };
  if (f.every((v) => v >= 0)) return { negative: [], positive: [...polygon] };
  const [negative, positive]: [Vertex[], Vertex[]] = [[], []];
  for (let i = 0; i < polygon.length; i++) {
    const j = (i + 1) % polygon.length;
    if (f[i]! <= 0) negative.push(polygon[i]!);
    if (f[i]! >= 0) positive.push(polygon[i]!);
    if (f[i]! * f[j]! < 0) {
      const crossing = intersect(polygon[i]!, f[i]!, polygon[j]!, f[j]!);
      negative.push(crossing);
      positive.push(crossing);
    }
  }
  return { negative, positive };
};
const fan = (polygon: readonly Vertex[]): Triangle[] => Array.from({ length: Math.max(0, polygon.length - 2) }, (_, i): Triangle => [polygon[0]!, polygon[i + 1]!, polygon[i + 2]!]);

export type BendJoint = {
  /** 关节在肢体上的位置（部件里的 y，像素）：弯曲区的正中 */
  cut: number;
  /** 铰链的 z（像素）：弯曲区以下那段整块绕它转满角 */
  hingeZ: number;
  /** 弯曲区往上、往下各多长（像素） */
  halfWidth: number;
};
export type BendParams = BendJoint & {
  /** 弧度，正 = 下段往 +z 弯；在 ±180 度以内 */
  angle: number;
  /** 弯曲区里沿肢体每多少像素切一刀，不给 = 0.25（半宽 2 像素、角 120 度时一片最多转 11 度，轮廓看不出棱） */
  sliceStep?: number;
};

// 5 点 Gauss–Legendre（[−1, 1] 上的节点和权）
const gaussNodes = [-0.906179845938664, -0.5384693101056831, 0, 0.5384693101056831, 0.906179845938664];
const gaussWeights = [0.2369268850561891, 0.4786286704993665, 0.5688888888888889, 0.4786286704993665, 0.2369268850561891];

/** 中轴从区头走到 s 处（顺肢体量，像素）挪了多少：∫(cos 转角 − 1, sin 转角)，转角 = 角 × smoothstep(s ÷ 区长)。y 减掉走过的长度再积，角很小时不丢精度 */
const axisShift = (angle: number, zoneLength: number, s: number): [number, number] => {
  const panelCount = 4;
  const panelWidth = s / panelCount;
  let [dy, dz] = [0, 0];
  for (let k = 0; k < panelCount; k++)
    for (let j = 0; j < gaussNodes.length; j++) {
      const turn = angle * smoothstep01(((k + 0.5 + 0.5 * gaussNodes[j]!) * panelWidth) / zoneLength);
      const weight = 0.5 * panelWidth * gaussWeights[j]!;
      dy -= weight * 2 * Math.sin(turn / 2) ** 2;
      dz += weight * Math.sin(turn);
    }
  return [dy, dz];
};

const rotateYZ = (v: readonly number[], cos: number, sin: number): number[] => [v[0]!, v[1]! * cos - v[2]! * sin, v[1]! * sin + v[2]! * cos];

type Section = { y: number; z: number; cos: number; sin: number };

// 弯法本身：区里每个截面在哪、转多少，顶点怎么挪，截面上到哪为止弯过去还在角平分面这一侧
const makeBender = ({ cut, hingeZ, halfWidth, angle }: BendParams) => {
  const [zoneStart, zoneEnd, zoneLength] = [cut - halfWidth, cut + halfWidth, 2 * halfWidth];
  const [midDy, midDz] = axisShift(angle, zoneLength, halfWidth);
  // 中轴的 z：让区正中（切面）的截面弯过去以后过铰链。这一截面转了半个角，于是落在角平分面上，上下两半关于它镜像，区尾的截面就是下段绕铰链转满角的样子
  const axisZ = hingeZ - midDz - midDy / Math.tan(angle / 2);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [halfCos, halfSin] = [Math.cos(angle / 2), Math.sin(angle / 2)];
  // 区里同一个 y 的顶点在同一个截面上（薄片的切线上一排一排的），截面只算一次
  const sections = new Map<number, Section>();
  const sectionAt = (y: number): Section => {
    let section = sections.get(y);
    if (!section) {
      const s = y - zoneStart;
      const turn = angle * smoothstep01(s / zoneLength);
      const [dy, dz] = axisShift(angle, zoneLength, s);
      sections.set(y, (section = { y: y + dy, z: axisZ + dz, cos: Math.cos(turn), sin: Math.sin(turn) }));
    }
    return section;
  };
  const place = (v: Vertex, section: Section, offset: number): Vertex => ({ p: [v.p[0]!, section.y - offset * section.sin, section.z + offset * section.cos], uv: v.uv, n: rotateYZ(v.n, section.cos, section.sin) });
  const map = (v: Vertex): Vertex => {
    const [y, z] = [v.p[1]!, v.p[2]!];
    if (y <= zoneStart) return v;
    if (y >= zoneEnd) return { p: [v.p[0]!, cut + (y - cut) * cos - (z - hingeZ) * sin, hingeZ + (y - cut) * sin + (z - hingeZ) * cos], uv: v.uv, n: rotateYZ(v.n, cos, sin) };
    return place(v, sectionAt(y), z - axisZ);
  };
  /** 区里 y 处的截面上，离中轴多远（沿截面量、带正负，在弯的内侧）的那一点弯过去正好落在角平分面上；再往内侧的料会吃进另一半。
   *  上半区：截面所在的直线和角平分面的交点；正中那一截面就是角平分面，取极限（曲率半径）。下半区照镜像取 2·切 − y 那一截面的 */
  const limitOffset = (y: number): number => {
    const mirrored = Math.min(y, 2 * cut - y);
    if (mirrored >= cut - 1e-9) return zoneLength / (1.5 * angle);
    const section = sectionAt(mirrored);
    return -(halfCos * (section.y - cut) + halfSin * (section.z - hingeZ)) / (halfSin * section.cos - halfCos * section.sin);
  };
  /** 裁到界线上的顶点：放到它那一截面上正好落在角平分面的那一点（上下两半裁出来的口落在同一处，不裂） */
  const snapToBisector = (v: Vertex): Vertex => place(v, sectionAt(v.p[1]!), limitOffset(v.p[1]!));
  return { axisZ, halfCos, halfSin, map, limitOffset, snapToBisector };
};

/** 一个顶点弯过去以后在哪、法线朝哪（x 不动）：区头以上原样，区里按截面现算，区尾以下绕铰链转满角。不管内侧裁不裁；测试、算脚底用 */
export const bendVertex = (bendParams: BendParams): ((v: Vertex) => Vertex) => (bendParams.angle === 0 ? (v) => v : makeBender(bendParams).map);

/** 上段（原来 y ≤ 切 的面）、下段（y ≥ 切），都已经弯好、在部件坐标里，直接放一起画 */
export const bend = (triangles: readonly Triangle[], bendParams: BendParams): { upper: Triangle[]; lower: Triangle[] } => {
  const { cut, hingeZ, halfWidth, angle } = bendParams;
  if (angle === 0) return { upper: [...triangles], lower: [] };
  const bender = makeBender(bendParams);
  // 切薄片：区头以上一份，区里每片一份，区尾以下一份；切面 y = 切 是其中一刀，上段、下段从这里分开
  const sliceCount = Math.max(1, Math.round(halfWidth / (bendParams.sliceStep ?? 0.25)));
  const planeY = (k: number) => cut + (halfWidth * k) / sliceCount;
  // 每个三角从上往下一刀一刀切，剩下的一块留成一个多边形接着切（每刀都拆回三角再切的话，三角数一路翻倍）
  const pieces: Triangle[][] = Array.from({ length: 2 * sliceCount + 2 }, () => []);
  for (const triangle of triangles) {
    let rest: readonly Vertex[] = triangle;
    for (let k = -sliceCount; k <= sliceCount && rest.length >= 3; k++) {
      const { negative, positive } = splitPolygon(rest, { ny: 1, nz: 0, d: planeY(k) });
      pieces[k + sliceCount]!.push(...fan(negative));
      rest = positive;
    }
    pieces[2 * sliceCount + 1]!.push(...fan(rest));
  }
  // 内侧裁掉会吃进另一半的料：在原来的坐标里裁，再弯（先弯再裁的话，伸进折叠处的平三角整个翻过来，裁不干净）。
  // 区外两段的界线是角平分面（下段按转回去的位置）；区里每片的界线取两刀上界线点的连线，裁出来的顶点再放到角平分面上
  const { halfCos, halfSin } = bender;
  const bent = (list: readonly Triangle[], mapVertex: (v: Vertex) => Vertex) => list.map((triangle): Triangle => [mapVertex(triangle[0]), mapVertex(triangle[1]), mapVertex(triangle[2])]);
  const bentPieces = pieces.map((piece, i): Triangle[] => {
    if (i === 0) return bent(clipByPlane(piece, { ny: halfCos, nz: halfSin, d: halfCos * cut + halfSin * hingeZ }, -1), bender.map);
    if (i === pieces.length - 1) return bent(clipByPlane(piece, { ny: halfCos, nz: -halfSin, d: halfCos * cut - halfSin * hingeZ }, 1), bender.map);
    const [topY, bottomY] = [planeY(i - 1 - sliceCount), planeY(i - sliceCount)];
    const [topZ, bottomZ] = [bender.axisZ + bender.limitOffset(topY), bender.axisZ + bender.limitOffset(bottomY)];
    const chordLength = Math.hypot(bottomY - topY, bottomZ - topZ);
    const [ny, nz] = [-(bottomZ - topZ) / chordLength, (bottomY - topY) / chordLength];
    const limitLine = { ny, nz, d: ny * topY + nz * topZ };
    const axisSide = ny * (topY + bottomY) * 0.5 + nz * bender.axisZ - limitLine.d < 0 ? -1 : 1;
    return bent(clipByPlane(piece, limitLine, axisSide), (v) => (sideOf(limitLine, v) === 0 ? bender.snapToBisector(v) : bender.map(v)));
  });
  return { upper: bentPieces.slice(0, sliceCount + 1).flat(), lower: bentPieces.slice(sliceCount + 1).flat() };
};

/** 三角 → 不带索引的顶点数组（位置、法线、贴图坐标），法线归一 */
export const trianglesToArrays = (triGroups: readonly (readonly Triangle[])[]): { positions: Float32Array; normals: Float32Array; uv: Float32Array } => {
  const count = triGroups.reduce((sum, triangles) => sum + triangles.length, 0) * 3;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let k = 0;
  for (const triangles of triGroups)
    for (const triangle of triangles)
      for (const v of triangle) {
        positions.set(v.p, k * 3);
        const vecLength = Math.hypot(v.n[0]!, v.n[1]!, v.n[2]!) || 1;
        normals.set([v.n[0]! / vecLength, v.n[1]! / vecLength, v.n[2]! / vecLength], k * 3);
        uv.set(v.uv, k * 2);
        k++;
      }
  return { positions, normals, uv };
};
