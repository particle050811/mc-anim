// 弯折（肘、膝的几何）：不弯时一个三角都不动；弯了以后上段、下段合起来还是一个封闭的壳（不露缝），侧面不自己叠（不闪）；
// 弯曲区以外上段不动、下段绕铰链转满角，和 弯肢 下节插槽（手里的剑）的变换一样；外侧是连续的弧（相邻两片的法线差得不多），贴图跟着弯（每个顶点的贴图坐标就是弯过来的那一点原来的坐标）。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type BendParams, type Triangle, type Vertex, bend, bendVertex, vertexTableToTriangles } from '@库/角色/弯折.ts';
import { lowerPartMatrix } from './弯肢.tsx';
import { joints } from './史蒂夫关节.ts';

/** 一根腿那样的方盒（x ±2、y 0～12、z ±2，外面再套一层 ±2.25 的外层）的顶点表：每面四个顶点、法线朝外；贴图坐标 = 面上的两个坐标（看得出原来在哪） */
const boxVertices = (grow = 0): number[] => {
  const [a, b] = [
    [-2 - grow, 0 - grow, -2 - grow],
    [2 + grow, 12 + grow, 2 + grow],
  ];
  const corner = (i: number, j: number, k: number) => [[a, b][i]![0]!, [a, b][j]![1]!, [a, b][k]![2]!];
  // 贴图坐标取面上不沿法线的两个分量（侧面 (y, z)，前后面 (x, y)，顶底 (x, z)）
  const face = (n: number[], corners: number[][]) => corners.flatMap((p) => [...p, ...p.filter((_, i) => n[i] === 0), ...n]);
  return [
    ...face([-1, 0, 0], [corner(0, 0, 0), corner(0, 1, 0), corner(0, 1, 1), corner(0, 0, 1)]),
    ...face([1, 0, 0], [corner(1, 0, 0), corner(1, 0, 1), corner(1, 1, 1), corner(1, 1, 0)]),
    ...face([0, -1, 0], [corner(0, 0, 0), corner(0, 0, 1), corner(1, 0, 1), corner(1, 0, 0)]),
    ...face([0, 1, 0], [corner(0, 1, 0), corner(1, 1, 0), corner(1, 1, 1), corner(0, 1, 1)]),
    ...face([0, 0, -1], [corner(0, 0, 0), corner(1, 0, 0), corner(1, 1, 0), corner(0, 1, 0)]),
    ...face([0, 0, 1], [corner(0, 0, 1), corner(0, 1, 1), corner(1, 1, 1), corner(1, 0, 1)]),
  ];
};

/** 壳上没配上对的边有几条（每条边该被偶数个三角用到）。位置四舍五入到 1e-4 像素再比。
 *  内侧裁到角平分面的口两边各按自己的三角裁，口上的顶点对不齐但都在同一条线上（T 形接头，不是缝）：先把没配上的边在落在它中间的顶点处断开再数 */
const openEdgeCount = (triangles: readonly Triangle[]) => {
  type Edge = readonly [readonly number[], readonly number[]];
  const pointKey = (p: readonly number[]) => p.map((v) => Math.round(v * 1e4)).join(',');
  const singleEdges = (edges: readonly Edge[]) => {
    const counts = new Map<string, { edge: Edge; n: number }>();
    for (const edge of edges) {
      const [firstKey, endKey] = [pointKey(edge[0]), pointKey(edge[1])];
      if (firstKey === endKey) continue;
      const k = firstKey < endKey ? `${firstKey}|${endKey}` : `${endKey}|${firstKey}`;
      counts.set(k, { edge, n: (counts.get(k)?.n ?? 0) + 1 });
    }
    return [...counts.values()].filter((e) => e.n % 2).map((e) => e.edge);
  };
  const unpairedEdges = singleEdges(triangles.flatMap((triangle) => [0, 1, 2].map((i): Edge => [triangle[i]!.p, triangle[(i + 1) % 3]!.p])));
  const vertices = unpairedEdges.flat();
  const disconnected = unpairedEdges.flatMap(([a, b]): Edge[] => {
    const ab = b.map((v, i) => v - a[i]!);
    const lengthSq = ab.reduce((sum, v) => sum + v * v, 0);
    const middle = vertices
      .map((p) => ({ p, t: p.reduce((sum, v, i) => sum + (v - a[i]!) * ab[i]!, 0) / lengthSq }))
      .filter(({ p, t }) => t > 1e-6 && t < 1 - 1e-6 && Math.hypot(...p.map((v, i) => v - (a[i]! + ab[i]! * t))) < 1e-4)
      .sort((x, y) => x.t - y.t)
      .map(({ p }) => p);
    const polyline = [a, ...middle, b];
    return polyline.slice(1).map((p, i): Edge => [polyline[i]!, p]);
  });
  return singleEdges(disconnected).length;
};

/** 侧面（平面 x = 常数）上一点最多被几个三角盖住：在 (y, z) 上取 0.02 像素的格点，只数离三角各边都超过 1e-4 的（边上、接缝上的不算）。
 *  侧面弯完还是平的，同一面上两处料叠在一起就是闪的那种重叠 */
const maxSideCoverage = (triangles: readonly Triangle[], x: number) => {
  const step = 0.02;
  const counts = new Map<string, number>();
  let max = 0;
  for (const triangle of triangles) {
    if (!triangle.every((v) => Math.abs(v.p[0]! - x) < 1e-9)) continue;
    const pts = triangle.map((v) => [v.p[1]!, v.p[2]!] as const);
    const area = (pts[1]![0] - pts[0]![0]) * (pts[2]![1] - pts[0]![1]) - (pts[1]![1] - pts[0]![1]) * (pts[2]![0] - pts[0]![0]);
    if (Math.abs(area) < 1e-12) continue;
    const inside = (y: number, z: number) =>
      [0, 1, 2].every((i) => {
        const [p, q] = [pts[i]!, pts[(i + 1) % 3]!];
        const edgeLength = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return (Math.sign(area) * ((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (y - p[0]))) / edgeLength > 1e-4;
      });
    const [lowY, highY, lowZ, highZ] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    for (let i = Math.ceil(lowY / step); i * step <= highY; i++)
      for (let j = Math.ceil(lowZ / step); j * step <= highZ; j++) {
        if (!inside(i * step, j * step)) continue;
        const key = `${i},${j}`;
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        max = Math.max(max, n);
      }
  }
  return max;
};

describe('弯折', () => {
  const skin = vertexTableToTriangles(boxVertices());
  const outerLayer = vertexTableToTriangles(boxVertices(0.25));
  const both = [...skin, ...outerLayer];
  const params = (cut: number, hingeZ: number, angleDeg: number): BendParams => ({ cut, hingeZ, halfWidth: 2, angle: (angleDeg * Math.PI) / 180 });

  it('角是 0 时原样返回', () => {
    const { upper, lower } = bend(both, params(6, 1, 0));
    expect(upper).toEqual(both);
    expect(lower).toHaveLength(0);
  });

  it.each([
    ['膝 30 度', 6, 1, 30],
    ['膝 90 度', 6, 1, 90],
    ['膝 120 度', 6, 1, 120],
    ['肘 90 度（往前弯）', 4, -1, -90],
    ['肘 130 度', 4, -1, -130],
    ['铰链在正中 60 度', 6, 0, 60],
    ['铰链在正中 100 度', 6, 0, 100],
  ])('%s：合起来是封闭的壳，侧面不自己叠，上段、下段各在角平分面一侧', (_caseName, cut, hingeZ, angleDeg) => {
    const p = params(cut, hingeZ, angleDeg);
    for (const layer of [skin, outerLayer]) {
      const { upper, lower } = bend(layer, p);
      expect(openEdgeCount(layer)).toBe(0);
      expect(openEdgeCount([...upper, ...lower])).toBe(0);
    }
    const { upper, lower } = bend(both, p);
    for (const x of [-2.25, -2, 2, 2.25]) expect(maxSideCoverage([...upper, ...lower], x), `x = ${x}`).toBe(1);
    const [halfCos, halfSin] = [Math.cos(p.angle / 2), Math.sin(p.angle / 2)];
    const side = (v: Vertex) => halfCos * (v.p[1]! - cut) + halfSin * (v.p[2]! - hingeZ);
    for (const triangle of upper) for (const v of triangle) expect(side(v)).toBeLessThan(1e-6);
    for (const triangle of lower) for (const v of triangle) expect(side(v)).toBeGreaterThan(-1e-6);
  });

  it('弯曲区以外：上段原样不动，下段绕铰链转满角（脚底中心到了该到的地方）', () => {
    const p = params(6, 1, 90);
    const { upper, lower } = bend(skin, p);
    // 区头（y = 4）以上的顶点没动：顶面 y = 0 还在原处
    const topTris = upper.filter((triangle) => triangle.every((v) => Math.abs(v.p[1]!) < 1e-9));
    expect(topTris.length).toBeGreaterThan(0);
    // 原来 y = 12 的脚底面转 90 度后在 z = 铰z + 6 = 7 的平面上，法线朝 +z
    const bottomTris = lower.filter((triangle) => triangle.every((v) => Math.abs(v.p[2]! - 7) < 1e-9));
    expect(bottomTris.length).toBeGreaterThan(0);
    for (const triangle of bottomTris) for (const v of triangle) expect(v.n[2]!).toBeCloseTo(1, 9);
    // 区尾（y = 8）那一圈用弯曲区的算法算出来，和绕铰链转满角差不到 1e-9（下段、手里的东西和弯曲区接得上）
    const zoneEnd = bendVertex({ ...p, halfWidth: 2 + 1e-12 });
    const rigid = bendVertex(p);
    for (const [x, z] of [[-2, -2], [2, 2], [0, 0], [-2, 2]] as const) {
      const v: Vertex = { p: [x, 8, z], uv: [0, 0], n: [0, 0, 1] };
      zoneEnd(v).p.forEach((c, i) => expect(c).toBeCloseTo(rigid(v).p[i]!, 9));
    }
  });

  it('下节插槽（手里的剑）的变换和弯过去的前臂一样：握点、手的四角都对得上', () => {
    // 握点（史蒂夫装备.tsx 的 握点）、手臂方盒底面的四角
    const handPoints = [[-1, 10, -2], [-3, 10, -2], [1, 10, -2], [-3, 10, 2], [1, 10, 2]];
    for (const elbowDeg of [-15, -60, -90, -130]) {
      const angle = (elbowDeg * Math.PI) / 180;
      const matrix = lowerPartMatrix(joints.elbow, angle);
      const mapVertex = bendVertex({ ...joints.elbow, angle });
      for (const p of handPoints) {
        const slot = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(matrix);
        const bent = mapVertex({ p, uv: [0, 0], n: [0, 1, 0] }).p;
        expect([slot.x, slot.y, slot.z].map((c, i) => Math.abs(c - bent[i]!))).toEqual([0, 0, 0].map(() => expect.closeTo(0, 9)));
      }
    }
  });

  it('外侧是一段连续的弧：外侧那面的法线从 0 一片一片转到满角，相邻两片最多差 12 度（原来的折法是一下转满）', () => {
    for (const [cut, hingeZ, angleDeg, outerZ] of [
      [6, 0, 120, -1],
      [4, -1, -120, 1],
    ] as const) {
      const { upper, lower } = bend(skin, params(cut, hingeZ, angleDeg));
      // 外侧那面（膝的前面、肘的后面，原法线 ±z）上的法线都是它绕 x 转过 0～角 的样子；别的面转过去的落不进这个范围
      const signedTurn = (n: readonly number[]) => {
        const d = ((Math.atan2(n[2]!, n[1]!) - Math.atan2(outerZ, 0)) * 180) / Math.PI;
        return ((((d + 180) % 360) + 360) % 360) - 180;
      };
      const [low, high] = [Math.min(0, angleDeg) - 1e-6, Math.max(0, angleDeg) + 1e-6];
      const turned = [...upper, ...lower]
        .flatMap((triangle) => triangle.filter((v) => Math.abs(v.n[0]!) < 1e-9).map((v) => signedTurn(v.n)))
        .filter((d) => d >= low && d <= high)
        .sort((a, b) => a - b);
      const distinct = turned.filter((d, i) => i === 0 || d - turned[i - 1]! > 1e-6);
      expect(distinct[0]).toBeCloseTo(Math.min(0, angleDeg), 6);
      expect(distinct[distinct.length - 1]).toBeCloseTo(Math.max(0, angleDeg), 6);
      expect(distinct.length).toBeGreaterThan(10);
      for (let i = 1; i < distinct.length; i++) expect(distinct[i]! - distinct[i - 1]!).toBeLessThanOrEqual(12);
    }
  });

  it('贴图跟着弯：每个顶点的贴图坐标就是弯到这里的那一点原来的位置（侧面，裁出来的口上的除外）', () => {
    const p = params(6, 0, 100);
    const map = bendVertex(p);
    const [halfCos, halfSin] = [Math.cos(p.angle / 2), Math.sin(p.angle / 2)];
    const { upper, lower } = bend(skin, p);
    let checked = 0;
    for (const triangle of [...upper, ...lower])
      for (const v of triangle) {
        if (Math.abs(Math.abs(v.p[0]!) - 2) > 1e-9 || Math.abs(v.n[0]!) < 0.5) continue;
        if (Math.abs(halfCos * (v.p[1]! - p.cut) + halfSin * (v.p[2]! - p.hingeZ)) < 1e-6) continue;
        const origin = map({ p: [v.p[0]!, v.uv[0]!, v.uv[1]!], uv: [0, 0], n: [1, 0, 0] });
        origin.p.forEach((c, i) => expect(c).toBeCloseTo(v.p[i]!, 6));
        checked++;
      }
    expect(checked).toBeGreaterThan(50);
  });
});
