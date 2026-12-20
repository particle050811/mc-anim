/// <reference lib="esnext.float16" />
// 方块网格展开：把 .bin 里留下的面（arrangeFaces 的结果）展开成每个网格的顶点数组。不依赖 three，在方块网格工人（方块网格工人.ts）里跑，
// 主线程（方块网格.tsx）只拿这些数组建 BufferGeometry 和材质。算式和先后照原来在主线程上的 build，结果逐位一样。
import type { ArrangeFacesResult, ExtraFaces } from './方块网格补面.ts';
import type { BlockMeshInfo } from './方块网格信息.ts';
import { isLittleEndian } from './方块网格面.ts';

type V3 = [number, number, number];

/** 一个网格的顶点数组；layer 是 info.layers 的下标，unlit 不受光照，under 是垫在自发光表面下面先画的那层（renderOrder −1） */
export type ExpandedMesh = {
  layer: number;
  unlit: boolean;
  under: boolean;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  col: Float32Array;
  cn: 3 | 4;
  rect: Float32Array | Uint16Array;
  idx: Uint16Array | Uint32Array;
  sphere: [number, number, number, number];
  hideGroup?: Float32Array;
};

// 顶点色是游戏里乘在贴图上的系数（染色 × 环境光遮蔽），游戏在 sRGB 数值上直接相乘；three 在线性空间里乘，所以先换算
const LIN = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2));

// 自发光的半透明方块（暮色传送门）：亮度 11、露天，按贴图原色画不受光照影响。半透明面游戏里按远近逐面排序，这里同网格的面只按导出顺序画；
// 传送门方块底下还有一层水色半透明面，按导出顺序会盖到紫色表面上。所以 glow 盒子里的半透明面单独拿出：最上层（表面）不受光照、和别的半透明物一起按远近排序，下面那层先画。只有给了 glow 的场景受影响
const quadCenter = (view: DataView, at: number, stride: number): V3 => {
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let k = 0; k < 4; k++) {
    cx += view.getFloat32(at + k * stride, true) / 4;
    cy -= view.getFloat32(at + k * stride + 8, true) / 4;
    cz += view.getFloat32(at + k * stride + 4, true) / 4;
  }
  return [cx, cy, cz];
};
const inBox = ([x, y, z]: V3, [x0, y0, z0, x1, y1, z1]: number[]) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1;

export type ExpandInfo = Pick<BlockMeshInfo, 'layers' | 'vertexBytes' | 'rects'>;

// 图集通常按二的幂对齐。逐项验证压缩后能精确还原原 Float32，非对齐图集或旧浏览器走原宽度。
const atlasRects = (rects: ExpandInfo['rects']) => {
  const full = (rects ?? []).map((r) => new Float32Array(r));
  if (typeof Float16Array !== 'undefined') {
    const half = full.map((r) => new Float16Array(r));
    if (half.every((r, i) => r.every((v, k) => Object.is(v, full[i]![k]))))
      return { ArrayType: Uint16Array, values: half.map((r) => new Uint16Array(r.buffer)) };
  }
  return { ArrayType: Float32Array, values: full };
};

// 静态方块网格没有形变目标。和 three r186 的 computeBoundingSphere 一样先取包围盒中心，
// 再求最远顶点距离。在工人里算完，主线程不必为每个刚挂上的网格再遍历两遍顶点。
const meshSphere = (pos: Float32Array): ExpandedMesh['sphere'] => {
  if (!pos.length) return [0, 0, 0, 0];
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
  let max = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const dx = pos[i] - x, dy = pos[i + 1] - y, dz = pos[i + 2] - z;
    max = Math.max(max, dx * dx + dy * dy + dz * dz);
  }
  return [x, y, z, Math.sqrt(max)];
};

// 自发光的半透明方块（暮色力场）：模型里 forge_data 亮度 15、shade false，游戏里不受光照、按贴图原色画。受光的话夕阳把紫色照成浅粉、高光一盖更透，
// 后面露天的地方像墙缺了块（6-1-9b 终焉城堡，用户 10-19 指出）。fullbright 盒子里单面的半透明面走不受光照的材质；双面的是盔甲架这类实体，照常受光
// faces：arrangeFaces 的结果（clearPlants、hide、hideBlocks、timedHideBlocks、patchEdges 已算进去）。返回的先后就是网格挂进场景的先后
export const expandMeshes = (info: ExpandInfo, data: Uint8Array, { keep: keeps, extra, keepHideGroup }: ArrangeFacesResult, { glow, fullbright }: { glow?: number[][]; fullbright?: number[][] }): ExpandedMesh[] => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const stride = info.vertexBytes;
  const aligned = isLittleEndian && data.byteOffset % 4 === 0 && stride % 4 === 0;
  const f32 = aligned ? new Float32Array(data.buffer, data.byteOffset, data.byteLength >> 2) : null;
  const u32 = aligned ? new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2) : null;
  const strideF = stride >> 2;
  const atlas = atlasRects(info.rects);
  const flatRects = atlas.values.length ? new atlas.ArrayType(atlas.values.length * 4) : null;
  if (flatRects) atlas.values.forEach((r, i) => flatRects.set(r, i * 4));
  // 一层里挑出来的这些面（null = 整层）加上另加的面（extra：按方块藏切开的大面、补边补的面）做成一个网格
  const makeMesh = (li: number, keep: number[] | null, ex: ExtraFaces | null, unlit: boolean, under: boolean, keepGroupArr: Uint16Array | null, groupByQuad: Uint16Array | null): ExpandedMesh => {
    const layer = info.layers[li];
    const own = keep ? keep.length : layer.quads;
    const quads = own + (ex ? ex.r.length : 0);
    const vertCount = quads * 4;
    const pos = new Float32Array(vertCount * 3);
    const nor = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    // 半透明层带顶点透明度：实体半透明画的（终焉城堡里幽灵似的盔甲架）是 38/255，不读的话画成实心。别的层、整层不透明的不带（不换着色器）
    let cn: 3 | 4 = 3;
    if (layer.name === 'translucent')
      for (let i = 0; i < own * 4 && cn === 3; i++) if (data[layer.byteOffset + (keep ? keep[i >> 2] * 4 + (i & 3) : i) * stride + 23]! < 255) cn = 4;
    // 混合半透明层的补面没有 alpha，沿用零值，避免把补面画成实心。
    const col = new Float32Array(vertCount * cn);
    const rect = new atlas.ArrayType(vertCount * 4);
    // WebGL2 将 65535 视为图元重启标记。
    const idx = quads < 16384 ? new Uint16Array(quads * 6) : new Uint32Array(quads * 6);
    const needHideGroup = !!(keepGroupArr || groupByQuad || ex?.hideGroup);
    const hideGroup = needHideGroup ? new Float32Array(vertCount) : undefined;
    const fast = f32 !== null && u32 !== null && (layer.byteOffset & 3) === 0;
    if (fast) {
      const baseB = layer.byteOffset;
      const baseF = baseB >> 2;
      const hasRect = stride >= 28 && flatRects !== null;
      for (let qIdx = 0; qIdx < own; qIdx++) {
        const srcQuad = keep ? keep[qIdx]! : qIdx;
        const gVal = keepGroupArr ? keepGroupArr[qIdx]! : groupByQuad ? groupByQuad[srcQuad]! : 0;
        let atB = baseB + srcQuad * 4 * stride;
        let atF = baseF + srcQuad * 4 * strideF;
        let vi = qIdx * 4;
        for (let c = 0; c < 4; c++, vi++, atB += stride, atF += strideF) {
          const p3 = vi * 3;
          pos[p3] = f32[atF]!;
          pos[p3 + 1] = -f32[atF + 2]!;
          pos[p3 + 2] = f32[atF + 1]!;
          const u2 = vi * 2;
          uv[u2] = f32[atF + 3]!;
          uv[u2 + 1] = f32[atF + 4]!;
          const cc = vi * cn;
          col[cc] = LIN[data[atB + 20]!]!;
          col[cc + 1] = LIN[data[atB + 21]!]!;
          col[cc + 2] = LIN[data[atB + 22]!]!;
          if (cn === 4) col[cc + 3] = data[atB + 23]! / 255;
          if (hasRect) {
            const rectIdx = u32[atF + 6]!;
            if (rectIdx > 0) {
              const rOff = (rectIdx - 1) * 4;
              const dOff = vi * 4;
              rect[dOff] = flatRects[rOff]!;
              rect[dOff + 1] = flatRects[rOff + 1]!;
              rect[dOff + 2] = flatRects[rOff + 2]!;
              rect[dOff + 3] = flatRects[rOff + 3]!;
            }
          }
          if (hideGroup) hideGroup[vi] = gVal;
        }
      }
    } else {
      for (let i = 0; i < own * 4; i++) {
        const qIdx = i >> 2;
        const srcQuad = keep ? keep[qIdx]! : qIdx;
        const at = layer.byteOffset + (srcQuad * 4 + (i & 3)) * stride;
        pos[i * 3] = view.getFloat32(at, true);
        pos[i * 3 + 1] = -view.getFloat32(at + 8, true);
        pos[i * 3 + 2] = view.getFloat32(at + 4, true);
        uv[i * 2] = view.getFloat32(at + 12, true);
        uv[i * 2 + 1] = view.getFloat32(at + 16, true);
        col[i * cn] = LIN[view.getUint8(at + 20)];
        col[i * cn + 1] = LIN[view.getUint8(at + 21)];
        col[i * cn + 2] = LIN[view.getUint8(at + 22)];
        if (cn === 4) col[i * cn + 3] = view.getUint8(at + 23) / 255;
        // 早期导出的是 24 字节一个顶点、没有贴图号（也没有合并出来的面）
        const rectIdx = stride >= 28 ? view.getUint32(at + 24, true) : 0;
        if (rectIdx > 0 && flatRects) {
          const rOff = (rectIdx - 1) * 4;
          const dOff = i * 4;
          rect[dOff] = flatRects[rOff]!;
          rect[dOff + 1] = flatRects[rOff + 1]!;
          rect[dOff + 2] = flatRects[rOff + 2]!;
          rect[dOff + 3] = flatRects[rOff + 3]!;
        }
        if (hideGroup) hideGroup[i] = keepGroupArr ? keepGroupArr[qIdx]! : groupByQuad ? groupByQuad[srcQuad]! : 0;
      }
    }
    // 另加的面：位置是 bin 坐标（游戏坐标减 origin），同样换成参考模型坐标；顶点色是 0～255（切开的大面插值过，不一定是整数）
    if (ex) {
      const exG = ex.hideGroup;
      for (let j = 0; j < ex.r.length * 4; j++) {
        const i = own * 4 + j;
        pos[i * 3] = ex.pos[j * 3]!;
        pos[i * 3 + 1] = -ex.pos[j * 3 + 2]!;
        pos[i * 3 + 2] = ex.pos[j * 3 + 1]!;
        uv[i * 2] = ex.uv[j * 2]!;
        uv[i * 2 + 1] = ex.uv[j * 2 + 1]!;
        for (let k = 0; k < 3; k++) col[i * cn + k] = Math.pow(ex.col[j * 3 + k]! / 255, 2.2);
        const rectIdx = ex.r[j >> 2]!;
        if (rectIdx > 0 && flatRects) {
          const rOff = (rectIdx - 1) * 4;
          const dOff = i * 4;
          rect[dOff] = flatRects[rOff]!;
          rect[dOff + 1] = flatRects[rOff + 1]!;
          rect[dOff + 2] = flatRects[rOff + 2]!;
          rect[dOff + 3] = flatRects[rOff + 3]!;
        }
        if (hideGroup) hideGroup[i] = exG ? exG[j >> 2]! : 0;
      }
    }
    // 面法线 = (v1 − v0) × (v3 − v0) 归一。算式照 THREE.Vector3 的 sub、cross、normalize 写开（结果逐位一样）
    for (let quad = 0; quad < quads; quad++) {
      const p = quad * 12;
      const cx = pos[p]!, cy = pos[p + 1]!, cz = pos[p + 2]!;
      const ux = pos[p + 3]! - cx, uy = pos[p + 4]! - cy, uz = pos[p + 5]! - cz;
      const vx = pos[p + 9]! - cx, vy = pos[p + 10]! - cy, vz = pos[p + 11]! - cz;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const nxI = nx * inv, nyI = ny * inv, nzI = nz * inv;
      for (let k = p; k < p + 12; k += 3) {
        nor[k] = nxI;
        nor[k + 1] = nyI;
        nor[k + 2] = nzI;
      }
      const firstVert = quad * 4, i6 = quad * 6;
      idx[i6] = firstVert;
      idx[i6 + 1] = firstVert + 1;
      idx[i6 + 2] = firstVert + 2;
      idx[i6 + 3] = firstVert;
      idx[i6 + 4] = firstVert + 2;
      idx[i6 + 5] = firstVert + 3;
    }
    return { layer: li, unlit, under, pos, nor, uv, col, cn, rect, idx, sphere: meshSphere(pos), ...(hideGroup ? { hideGroup } : {}) };
  };
  const meshes: ExpandedMesh[] = [];
  info.layers.forEach((layer, li) => {
    let keep = keeps[li];
    const ex = extra[li].r.length ? extra[li] : null;
    const layerGroups = keepHideGroup?.[li] ?? null;
    // 若 glow / fullbright 会拆分 keep，先把分组号映射回原面序号
    let groupByQuad: Uint16Array | null = null;
    const splitByGlow = !!(glow?.length && layer.name === 'translucent');
    const splitByFullbright = !!(fullbright?.length && layer.name === 'translucent' && !layer.doubleSide);
    if (layerGroups && (splitByGlow || splitByFullbright)) {
      groupByQuad = new Uint16Array(layer.quads);
      if (keep) for (let i = 0; i < keep.length; i++) groupByQuad[keep[i]!] = layerGroups[i]!;
      else groupByQuad.set(layerGroups);
    }
    // glow 盒子里的半透明面拿出来：每个盒子里最高的那层是自发光表面，其余的垫在下面先画（见上面 quadCenter 前的说明）
    const surface: number[] = [];
    const under: number[] = [];
    if (splitByGlow) {
      const all = keep ?? Array.from({ length: layer.quads }, (_, q) => q);
      const box = all.map((quad) => {
        const center = quadCenter(view, layer.byteOffset + quad * 4 * stride, stride);
        return { q: quad, z: center[2], b: glow!.findIndex((g) => inBox(center, g)) };
      });
      const top = glow!.map((_, i) => Math.max(-Infinity, ...box.filter((e) => e.b === i).map((e) => e.z)));
      keep = [];
      for (const entry of box) {
        if (entry.b < 0) keep.push(entry.q);
        else if (entry.z > top[entry.b] - 0.01) surface.push(entry.q);
        else under.push(entry.q);
      }
    }
    // fullbright 盒子里的单面半透明面拿出来，不受光照（见上面 inBox 后的说明）
    if (splitByFullbright) {
      const all = keep ?? Array.from({ length: layer.quads }, (_, q) => q);
      const inside = (quad: number) => fullbright!.some((b) => inBox(quadCenter(view, layer.byteOffset + quad * 4 * stride, stride), b));
      const bright = all.filter(inside);
      keep = all.filter((quad) => !inside(quad));
      if (bright.length) meshes.push(makeMesh(li, bright, null, true, false, null, groupByQuad));
    }
    const directGroups = groupByQuad ? null : layerGroups;
    if (!keep || keep.length || ex) meshes.push(makeMesh(li, keep, ex, false, false, directGroups, groupByQuad));
    if (under.length) meshes.push(makeMesh(li, under, null, false, true, null, groupByQuad));
    if (surface.length) meshes.push(makeMesh(li, surface, null, true, false, null, groupByQuad));
  });
  return meshes;
};

/** 转交回主线程的缓冲（每个数组一块，互不共用） */
export const meshTransfers = (meshes: ExpandedMesh[]): ArrayBuffer[] =>
  meshes.flatMap((m) => [m.pos, m.nor, m.uv, m.col, m.rect, m.idx, ...(m.hideGroup ? [m.hideGroup] : [])].map((a) => a.buffer as ArrayBuffer));
