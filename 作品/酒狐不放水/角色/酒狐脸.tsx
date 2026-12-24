// 酒狐脸上的眼睛、睫毛、嘴、红晕、汗珠：照 酒狐表情.ts 给的数现拼一张网格，挂在模型的 Head 骨骼上（原点 = 头的 pivot，单位模型像素，+X 是她的右手边，正面 −Z）。
// 睁着眼的样子和模型原来的一格不差（位置、颜色都从模型、贴图上量的），再往下合、往里拧都从这个样子变过去。全是直边、平涂的小块，不描边、不磨圆，和模型自己的嘴、眼皮一个画法。
// 同一层上不叠面：眼睛按竖条切开，每条里从下眼皮到上睫毛依次是哪个颜色就铺哪个颜色，合上的部分不画、露出头自己的皮肤，远了也不闪。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, clamp01, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { gritTeeth, mouthOf, type FoxFace, type ToothPiece } from './酒狐表情.ts';

type Side = 1 | -1;
type Point = readonly [number, number, number];
type Tint = readonly [number, number, number];
const tint = (hex: string, dim = 1): Tint => { const c = new THREE.Color(hex); return [c.r * dim, c.g * dim, c.b * dim]; };
const blend = (a: Tint, b: Tint, k: number): Tint => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** 从九胡的贴图上取的颜色 */
const color = {
  whiteTop: tint('#bbc6d0'), white: tint('#e3e1e9'), iris: tint('#d04d41'), irisLow: tint('#fda656'), pupil: tint('#79323d'), dot: tint('#f8f8f8'),
  lash: tint('#3c2a3d'), wing: tint('#583a5b'), skin: tint('#feedde'), blush: tint('#f7a39c'), blushLine: tint('#ea7f80'),
  litIris: tint('#ff3a22'), litIrisLow: tint('#ff8a2e'), mouth: tint('#ef8a8a'), tooth: tint('#fdf7f0'), wine: tint('#7e283b'), gloom: tint('#393576'), sweat: tint('#7cc4e8'), sweatLight: tint('#f4fcff'),
} as const;

/** 一张带顶点色的网格：一片片往里加四边形 */
class Sheet {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  quad(p: readonly Point[], c: Tint, n: Point = [0, 0, -1]) {
    const start = this.pos.length / 3, [a, b, , d] = p as readonly [Point, Point, Point, Point];
    // 双面材质按绕向翻法线，左右两只眼绕向相反，不理顺就一只亮一只暗
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, g = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const facing = (e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2];
    for (const v of facing < 0 ? [...p].reverse() : p) { this.pos.push(...v); this.nor.push(...n); this.col.push(...c); }
    this.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  /** 竖条：左右两边各从 lo 到 hi，朝前 */
  strip(xa: number, xb: number, loA: number, hiA: number, loB: number, hiB: number, z: number, c: Tint) {
    if (hiA - loA < 1e-4 && hiB - loB < 1e-4) return;
    this.quad([[xa, loA, z], [xb, loB, z], [xb, Math.max(loB, hiB), z], [xa, Math.max(loA, hiA), z]], c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return g;
  }
}

// ── 眼睛 ──
// u 从鼻子那边往外量：0～2 是眼白。y 从头的 pivot（下巴）往上量，眼睛占 1～3
const eyeInner = 1.4;
const eyeLow = 1, eyeHigh = 3;
const layer = { skin: -3.52, shade: -3.53, line: -3.537, eye: -3.545, mouth: -3.54, lashBack: -3.4, lash: -3.825, wing: -4.025 } as const;
/** 睫毛绕这一点拧 */
const hinge = 1.475;
/** 笑眯眯的睫毛折成三段：中间一段平，两头往下折 */
const bends: readonly (readonly [u: number, down: number])[] = [[-0.125, 0.34], [0.5, 0], [1.2, 0], [1.875, 0.44]];
const foldAt = (u: number) => { let i = 0; while (i < bends.length - 2 && bends[i + 1]![0] < u) i++; const [p, q] = [bends[i]!, bends[i + 1]!]; return lerp(p[1], q[1], (u - p[0]) / (q[0] - p[0])); };
type Lids = { upper: (u: number) => number; lower: number; thick: number; shut: number; bend: number; lash: (u: number) => number };
const lidsOf = (f: FoxFace, side: Side): Lids => {
  const closed = clamp01(side > 0 ? f.lidR : f.lidL), brow = f.brow + (f.tilt ?? 0) * side, squint = clamp01(f.squint ?? 0);
  const shut = smoothstep01((closed - 0.72) / 0.28), bend = (f.arc ?? 0) * shut;
  const slope = Math.tan(rad((f.frown >= 0 ? 15 : 12) * f.frown * (1 - 0.7 * shut)));
  const drop = 1.42 * closed + (brow < 0 ? -brow * 0.42 : -brow * 0.34) * (1 - shut);
  const lash = (u: number) => 2.85 - drop + (u - hinge) * slope + bend * (0.3 - foldAt(u));
  // 合到底时上下眼皮并在一条线上
  return { lash, lower: eyeLow + 0.34 * squint + 0.35 * shut, upper: (u) => (shut >= 1 ? -Infinity : Math.min(eyeHigh, lash(u) + 0.03)), thick: lerp(1, 0.7, shut), shut, bend };
};

const eye = (s: Sheet, glow: Sheet, f: FoxFace, side: Side) => {
  const x = (u: number) => side * (eyeInner + u), lids = lidsOf(f, side), size = f.pupil ?? 1;
  // 她往左看：两只眼都往 −X 挪，右眼是往里、左眼是往外
  const shiftU = -side * clamp(f.look[0], -1, 1) * 0.46, shiftY = clamp(f.look[1], -1, 1) * 0.4;
  const open = clamp01((lids.upper(0.8) - lids.lower) / 1.2), gloom = clamp01(f.gloom ?? 0);
  const iris = { a: 0.125 + shiftU, b: 1.525 + shiftU, lo: eyeLow + shiftY, hi: eyeHigh + shiftY };
  // 眼皮压下来时虹膜上半截的红、瞳孔跟着往下让一点，露出来的还是红眼睛，不是一片橙
  const seen = (lids.upper(0.8) + lids.lower) / 2, half = open > 0.1 ? Math.min(2, seen) + shiftY : 2 + shiftY;
  const [pw, ph, py] = [0.275 * size, 0.45 * size, open > 0.1 ? Math.min(2, seen + 0.12) + shiftY : 2 + shiftY], pc = 0.825 + shiftU;
  // 高光总在画面的同一边；上眼皮压下来时跟着往下让，瞪着也留一点亮
  const dotU = (side > 0 ? 0.24 : 1.475) + shiftU * 0.8, dotY = Math.min(2.6 + shiftY, lids.upper(dotU) - 0.24);
  const rects = [
    { a: 0, b: 2, lo: eyeLow, hi: 2, c: color.white }, { a: 0, b: 2, lo: 2, hi: eyeHigh, c: color.whiteTop },
    { a: iris.a, b: iris.b, lo: iris.lo, hi: half, c: color.irisLow }, { a: iris.a, b: iris.b, lo: half, hi: iris.hi + 0.5, c: color.iris },
    { a: pc - pw, b: pc + pw, lo: py - ph, hi: py + ph, c: color.pupil },
    ...(open > 0.25 && gloom < 0.5 ? [{ a: dotU - 0.25, b: dotU + 0.25, lo: dotY - 0.15, hi: dotY + 0.15, c: color.dot }] : []),
  ];
  const cuts = [...new Set([...Array.from({ length: 17 }, (_, i) => i / 8), ...rects.flatMap((r) => [r.a, r.b])])].filter((u) => u >= 0 && u <= 2).sort((p, q) => p - q);
  for (let i = 1; i < cuts.length; i++) {
    const [ua, ub] = [cuts[i - 1]!, cuts[i]!], um = (ua + ub) / 2;
    if (ub - ua < 1e-6) continue;
    const [ta, tb, la] = [lids.upper(ua), lids.upper(ub), lids.lower], [xa, xb] = [x(ua), x(ub)];
    const here = rects.filter((r) => um > r.a && um < r.b), ys = [...new Set([eyeLow, eyeHigh, ...here.flatMap((r) => [r.lo, r.hi])])].filter((y) => y >= eyeLow && y <= eyeHigh).sort((p, q) => p - q);
    for (let j = 1; j < ys.length; j++) {
      const [ya, yb] = [ys[j - 1]!, ys[j]!], top = here.findLast((r) => (ya + yb) / 2 > r.lo && (ya + yb) / 2 < r.hi);
      if (!top) continue;
      // 紧挨睫毛那一条压暗，像睫毛投下来的影子
      const cast = 0.26, band = (lo: (u: number, t: number) => number, hi: (u: number, t: number) => number, dim: number) => {
        const [loA, hiA, loB, hiB] = [Math.max(ya, la, lo(ua, ta)), Math.min(yb, ta, hi(ua, ta)), Math.max(ya, la, lo(ub, tb)), Math.min(yb, tb, hi(ub, tb))];
        if (hiA <= loA && hiB <= loB) return;
        const k = dim * (1 - 0.5 * gloom), c: Tint = top.c === color.dot ? top.c : [top.c[0] * k, top.c[1] * k, top.c[2] * k];
        s.strip(xa, xb, loA, hiA, loB, hiB, layer.eye, c);
        if (top.c === color.iris || top.c === color.irisLow || top.c === color.dot) glow.strip(xa, xb, loA, hiA, loB, hiB, layer.eye - 0.01, top.c === color.iris ? color.litIris : top.c === color.irisLow ? color.litIrisLow : top.c);
      };
      band(() => -Infinity, (_u, t) => t - cast, 1);
      band((_u, t) => t - cast, () => Infinity, 0.62);
    }
  }
  lashes(s, lids, x);
};

/** 上睫毛：里面一长条、外面一截翘出来的，都有厚度 */
const lashes = (s: Sheet, lids: Lids, x: (u: number) => number) => {
  const box = (ua: number, ub: number, lo: (u: number) => number, hi: (u: number) => number, front: number, c: Tint) => {
    const back = layer.lashBack, [xa, xb] = [x(ua), x(ub)], [la, ha, lb, hb] = [lo(ua), hi(ua), lo(ub), hi(ub)], out = Math.sign(xb - xa);
    s.quad([[xa, la, front], [xb, lb, front], [xb, hb, front], [xa, ha, front]], c);
    s.quad([[xa, ha, front], [xb, hb, front], [xb, hb, back], [xa, ha, back]], c, [0, 1, 0]);
    s.quad([[xa, la, back], [xb, lb, back], [xb, lb, front], [xa, la, front]], c, [0, -1, 0]);
    s.quad([[xb, lb, front], [xb, lb, back], [xb, hb, back], [xb, hb, front]], c, [out, 0, 0]);
    s.quad([[xa, la, back], [xa, la, front], [xa, ha, front], [xa, ha, back]], c, [-out, 0, 0]);
  };
  const knots = Math.abs(lids.bend) > 0.02 ? bends.map(([u]) => u) : [bends[0]![0], bends[bends.length - 1]![0]];
  for (let i = 1; i < knots.length; i++) box(knots[i - 1]!, knots[i]!, lids.lash, (u) => lids.lash(u) + lids.thick, layer.lash, color.lash);
  // 外面那截：低半格；笑弯了眼就缩短，挂在梢上往下垂
  const smile = Math.max(0, lids.bend), tail = (u: number) => lids.lash(1.875) - 0.5 - 0.35 * smile * (u - 1.875);
  box(1.875, lerp(2.975, 2.4, smile), tail, (u) => tail(u) + lerp(1, 0.85, lids.shut), layer.wing, color.wing);
};

// ── 嘴 ──
/** 咬紧的牙：和脸一个色相、只亮一点，线用酒红，不用纯白纯黑（用户给亚波伦呲牙定的，12-23） */
const toothColor: Record<ToothPiece['part'], Tint> = { upper: tint('#fffaf2', 1.12), lower: tint('#fbe9e2', 1.06), gap: tint('#c98a92'), edge: color.wine, fang: tint('#fffaf2', 1.12) };
/** 往外垫几层（模型像素）：叠着的才分层，隔开些远了也不闪 */
const toothLift: Record<ToothPiece['part'], number> = { upper: 0.016, lower: 0.016, gap: 0.016, edge: 0.024, fang: 0.032 };
/** 上下沿之间一格一格平涂；gape 是张到几倍，绕着嘴正中竖着拉 */
const mouth = (s: Sheet, f: FoxFace) => {
  const { top, low, fang, teeth } = mouthOf(f.mouth), gape = f.gape ?? 1, mid = (Math.max(...top.map((p) => p[1])) + Math.min(...low.map((p) => p[1]))) / 2;
  const put = ([x, y]: readonly [number, number], z: number): Point => [-x, mid + (y - mid) * gape, z];
  const fill = (a: readonly (readonly [number, number])[], b: readonly (readonly [number, number])[], z: number, c: Tint) => { for (let i = 1; i < a.length; i++) s.quad([put(b[i - 1]!, z), put(b[i]!, z), put(a[i]!, z), put(a[i - 1]!, z)], c); };
  // 咬着牙时嘴的底色从鲑鱼粉变成酒红：粉的和脸一个颜色，远看分不出嘴在哪
  fill(top, low, layer.mouth, teeth > 0 ? blend(color.mouth, color.wine, clamp01(teeth)) : color.mouth);
  for (const { part, corners } of gritTeeth(mouthOf(f.mouth))) s.quad(corners.map((p) => put(p, layer.mouth - toothLift[part])), toothColor[part]);
  // 虎牙：上沿往下两颗小三角
  if (fang > 0.05) for (const i of [2, 6]) { const [x, y] = top[i]!, w = 0.12 * fang; s.quad([put([x - w, y + 0.02], layer.mouth - 0.008), put([x + w, y + 0.02], layer.mouth - 0.008), put([x, y - 0.26 * fang], layer.mouth - 0.008), put([x, y - 0.26 * fang], layer.mouth - 0.008)], color.tooth); }
};

// ── 红晕、汗 ──
/** 腮上一块粉，上面几道细斜线 */
const cheeks = (s: Sheet, blush: number) => {
  if (blush <= 0.01) return;
  for (const side of [1, -1] as const) {
    const box = (xa: number, xb: number, lo: number, hi: number, lean: number, z: number, c: Tint) => s.quad([[xa, lo, z], [xb, lo, z], [xb - lean, hi, z], [xa - lean, hi, z]], c);
    box(side * 2.05, side * 3.4, 0.3, 0.8, 0, layer.skin, blend(color.skin, color.blush, 0.3 * blush));
    for (let i = 0; i < 4; i++) { const x = side * 2.7 + (i - 1.5) * 0.27 + 0.1; box(x - 0.04, x + 0.04, 0.34, 0.88, 0.2, layer.skin - 0.006, blend(color.skin, color.blushLine, 0.95 * blush)); }
  }
};
/** 汗珠：一小块蓝，上头收成尖，左上角一格亮 */
const sweatDrop = (s: Sheet, k: number) => {
  if (k <= 0.05) return;
  const [cx, cy, r, z] = [-3.0, 0.72, 0.2 * k, -3.62];
  s.quad([[cx - r, cy - r, z], [cx + r, cy - r, z], [cx + r, cy + 0.55 * r, z], [cx - r, cy + 0.55 * r, z]], color.sweat);
  s.quad([[cx - r, cy + 0.55 * r, z], [cx + r, cy + 0.55 * r, z], [cx, cy + 2.1 * r, z], [cx, cy + 2.1 * r, z]], color.sweat);
  s.quad([[cx + 0.15 * r, cy - 0.1 * r, z - 0.01], [cx + 0.65 * r, cy - 0.1 * r, z - 0.01], [cx + 0.65 * r, cy + 0.5 * r, z - 0.01], [cx + 0.15 * r, cy + 0.5 * r, z - 0.01]], color.sweatLight);
};

/** 眉眼间那层阴影：平涂的两级，硬边。压在皮肤上面、眼睛下面 */
const shadeOf = (rows: readonly (readonly [from: number, to: number, alpha: number])[]) => {
  const g = new THREE.BufferGeometry(), pos = rows.flatMap(([hi, lo]) => [3.5, hi, layer.shade, -3.5, hi, layer.shade, 3.5, lo, layer.shade, -3.5, lo, layer.shade]), col = rows.flatMap(([, , a]) => Array.from({ length: 4 }, () => [1, 1, 1, a]).flat());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(rows.flatMap((_, i) => [0, 1, 3, 0, 3, 2].map((j) => i * 4 + j)));
  return g;
};
const shadeGeometry = shadeOf([[5.5, 2.75, 1], [2.75, 2, 0.55]]);
/** 黑脸：影子压到眼睛一半，边是齐的；额头垂下来五道长短不一的竖线 */
const gloomGeometry = shadeOf([[5.5, 1.62, 1]]);
const gloomLines: readonly (readonly [x: number, to: number])[] = [[1.12, 2.1], [0.6, 1.35], [0.08, 1.95], [-0.44, 1.05], [-0.98, 1.7]];

/** 挂到模型 Head 骨骼上的脸 */
export const FoxFaceMesh: React.FC<{ face: FoxFace }> = ({ face }) => {
  const key = JSON.stringify(face);
  const [solid, lit] = useMemo(() => {
    const f = JSON.parse(key) as FoxFace, s = new Sheet(), g = new Sheet();
    eye(s, g, f, 1);
    eye(s, g, f, -1);
    mouth(s, f);
    cheeks(s, f.blush ?? 0);
    sweatDrop(s, f.sweat ?? 0);
    if ((f.gloom ?? 0) > 0.02) for (const [x, to] of gloomLines) { const lo = lerp(4.4, to, clamp01(f.gloom!)); s.quad([[x - 0.1, lo, layer.line], [x + 0.1, lo, layer.line], [x + 0.1, 4.6, layer.line], [x - 0.1, 4.6, layer.line]], color.gloom); }
    return [s.build(), g.build()];
  }, [key]);
  useEffect(() => () => { solid.dispose(); lit.dispose(); }, [solid, lit]);
  const shade = face.shade ?? 0, gloom = face.gloom ?? 0, glow = (0.14 + 0.7 * (face.glow ?? 0)) * (1 - gloom);
  return (
    <>
      <mesh geometry={solid} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} /></mesh>
      {shade > 0.01 && <mesh geometry={shadeGeometry} renderOrder={1}><meshBasicMaterial vertexColors color="#2a1022" transparent opacity={0.62 * shade} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
      {gloom > 0.01 && <mesh geometry={gloomGeometry} renderOrder={1}><meshBasicMaterial vertexColors color="#5b5070" transparent opacity={0.8 * gloom} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
      {/* 虹膜和高光总带一点自己的亮：战场是暗的，背着光也要认得出她在看哪 */}
      <mesh geometry={lit} renderOrder={2}><meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} opacity={glow} depthWrite={false} side={THREE.DoubleSide} /></mesh>
    </>
  );
};
