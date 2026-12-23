// 酒狐脸上的眼睛、睫毛、嘴、红晕、汗珠：照 酒狐表情.ts 给的数现拼一张网格，挂在模型的 Head 骨骼上（原点 = 头的 pivot，单位模型像素，+X 是她的右手边，正面 −Z）。
// 睁着眼的样子和模型原来的一格不差（位置、颜色都从模型、贴图上量的），再往下合、往里拧、往上弯都从这个样子变过去。
// 同一层上不叠面：眼睛按竖条切开，每条里从下眼皮到上睫毛依次是哪个颜色就铺哪个颜色，合上的部分不画、露出头自己的皮肤，远了也不闪。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clamp, clamp01, lerp, rad, smoothstep01 } from '@engine/core/数学.ts';
import { mouthOf, type FoxFace } from './酒狐表情.ts';

type Side = 1 | -1;
type Point = readonly [number, number, number];
type Tint = readonly [number, number, number];
const tint = (hex: string, dim = 1): Tint => { const c = new THREE.Color(hex); return [c.r * dim, c.g * dim, c.b * dim]; };
const blend = (a: Tint, b: Tint, k: number): Tint => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** 从九胡的贴图上取的颜色 */
const color = {
  whiteTop: tint('#bbc6d0'), white: tint('#e3e1e9'), iris: tint('#d04d41'), irisLow: tint('#fda656'), pupil: tint('#79323d'), dot: tint('#f8f8f8'),
  lash: tint('#3c2a3d'), wing: tint('#583a5b'), skin: tint('#feedde'), lid: tint('#f6c9b6'), under: tint('#c98f82'), blush: tint('#f58f8c'),
  litIris: tint('#ff3a22'), litIrisLow: tint('#ff8a2e'), lip: tint('#8f3a44'), mouth: tint('#7a2433'), tongue: tint('#e8848e'), tooth: tint('#fbf6f0'), sweat: tint('#a9dcf5'), sweatLight: tint('#f4fcff'),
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
const layer = { skin: -3.52, shade: -3.53, eye: -3.545, mouth: -3.54, lashBack: -3.4, lash: -3.825, wing: -4.025 } as const;
/** 睫毛绕这一点拧 */
const hinge = 1.475;
type Lids = { upper: (u: number) => number; lower: (u: number) => number; thick: number; shut: number; bend: number; lash: (u: number) => number };
const lidsOf = (f: FoxFace, side: Side): Lids => {
  const closed = clamp01(side > 0 ? f.lidR : f.lidL), brow = f.brow + (f.tilt ?? 0) * side, squint = clamp01(f.squint ?? 0);
  const shut = smoothstep01((closed - 0.72) / 0.28), bend = (f.arc ?? 0) * shut;
  const slope = Math.tan(rad((f.frown >= 0 ? 17 : 13) * f.frown * (1 - 0.7 * shut)));
  const drop = 1.5 * closed + (brow < 0 ? -brow * 0.42 : -brow * 0.34) * (1 - shut);
  const lash = (u: number) => 2.85 - drop + (u - hinge) * slope + bend * 0.62 * (0.75 - ((u - 1) / 1.1) ** 2);
  // 合到底时上下眼皮并在一条线上
  const rise = 0.34 * squint + 0.35 * shut, lower = (u: number) => eyeLow + rise * (1 - 0.35 * ((u - 1) / 1) ** 2);
  return { lash, lower, upper: (u) => (shut >= 1 ? -Infinity : Math.min(eyeHigh, lash(u) + 0.03)), thick: lerp(1, 0.36, smoothstep01((closed - 0.35) / 0.65)), shut, bend };
};

const eye = (s: Sheet, glow: Sheet, f: FoxFace, side: Side) => {
  const x = (u: number) => side * (eyeInner + u), lids = lidsOf(f, side), size = f.pupil ?? 1;
  // 她往左看：两只眼都往 −X 挪，右眼是往里、左眼是往外
  const shiftU = -side * clamp(f.look[0], -1, 1) * 0.46, shiftY = clamp(f.look[1], -1, 1) * 0.4;
  const open = clamp01((lids.upper(0.8) - lids.lower(0.8)) / 1.2);
  const iris = { a: 0.125 + shiftU, b: 1.525 + shiftU, lo: eyeLow + shiftY, hi: eyeHigh + shiftY };
  // 眼皮压下来时虹膜上半截的红、瞳孔跟着往下让一点，露出来的还是红眼睛，不是一片橙
  const seen = (lids.upper(0.8) + lids.lower(0.8)) / 2, half = open > 0.1 ? Math.min(2, seen) + shiftY : 2 + shiftY;
  const [pw, ph, py] = [0.275 * size, 0.45 * size, open > 0.1 ? Math.min(2, seen + 0.12) + shiftY : 2 + shiftY], pc = 0.825 + shiftU;
  // 高光总在画面的同一边；上眼皮压下来时跟着往下让，瞪着也留一点亮
  const dotU = (side > 0 ? 0.24 : 1.475) + shiftU * 0.8, dotY = Math.min(2.6 + shiftY, lids.upper(dotU) - 0.24);
  const rects = [
    { a: 0, b: 2, lo: eyeLow, hi: 2, c: color.white }, { a: 0, b: 2, lo: 2, hi: eyeHigh, c: color.whiteTop },
    { a: iris.a, b: iris.b, lo: iris.lo, hi: half, c: color.irisLow }, { a: iris.a, b: iris.b, lo: half, hi: iris.hi + 0.5, c: color.iris },
    { a: pc - pw, b: pc + pw, lo: py - ph, hi: py + ph, c: color.pupil },
    ...(open > 0.25 ? [{ a: dotU - 0.25, b: dotU + 0.25, lo: dotY - 0.15, hi: dotY + 0.15, c: color.dot }] : []),
  ];
  const cuts = [...new Set([...Array.from({ length: 17 }, (_, i) => i / 8), ...rects.flatMap((r) => [r.a, r.b])])].filter((u) => u >= 0 && u <= 2).sort((p, q) => p - q);
  for (let i = 1; i < cuts.length; i++) {
    const [ua, ub] = [cuts[i - 1]!, cuts[i]!], um = (ua + ub) / 2;
    if (ub - ua < 1e-6) continue;
    const [ta, tb, la, lb] = [lids.upper(ua), lids.upper(ub), lids.lower(ua), lids.lower(ub)], [xa, xb] = [x(ua), x(ub)];
    const here = rects.filter((r) => um > r.a && um < r.b), ys = [...new Set([eyeLow, eyeHigh, ...here.flatMap((r) => [r.lo, r.hi])])].filter((y) => y >= eyeLow && y <= eyeHigh).sort((p, q) => p - q);
    for (let j = 1; j < ys.length; j++) {
      const [ya, yb] = [ys[j - 1]!, ys[j]!], top = here.findLast((r) => (ya + yb) / 2 > r.lo && (ya + yb) / 2 < r.hi);
      if (!top) continue;
      // 紧挨睫毛那一条压暗，像睫毛投下来的影子
      const cast = 0.26, band = (lo: (u: number, t: number) => number, hi: (u: number, t: number) => number, dim: number) => {
        const [loA, hiA, loB, hiB] = [Math.max(ya, la, lo(ua, ta)), Math.min(yb, ta, hi(ua, ta)), Math.max(yb > ya ? ya : yb, lb, lo(ub, tb)), Math.min(yb, tb, hi(ub, tb))];
        if (hiA <= loA && hiB <= loB) return;
        const c: Tint = top.c === color.dot ? top.c : [top.c[0] * dim, top.c[1] * dim, top.c[2] * dim];
        s.strip(xa, xb, loA, hiA, loB, hiB, layer.eye, c);
        if (top.c === color.iris || top.c === color.irisLow || top.c === color.dot) glow.strip(xa, xb, loA, hiA, loB, hiB, layer.eye - 0.01, top.c === color.iris ? color.litIris : top.c === color.irisLow ? color.litIrisLow : top.c);
      };
      band(() => -Infinity, (_u, t) => t - cast, 1);
      band((_u, t) => t - cast, () => Infinity, 0.62);
    }
    // 上眼皮：睫毛压下来以后露出来的那一片；下眼皮：顶上来时底下一道线
    if (lids.lash((ua + ub) / 2) < eyeHigh - 0.05) s.strip(xa, xb, Math.max(eyeLow, lids.lash(ua)), eyeHigh + 0.08, Math.max(eyeLow, lids.lash(ub)), eyeHigh + 0.08, layer.skin, color.lid);
    const line = 0.075 * smoothstep01((f.squint ?? 0) / 0.3) * (1 - lids.shut);
    if (line > 0.01) s.strip(xa, xb, la - line, la, lb - line, lb, layer.skin, color.under);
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
  const steps = Math.abs(lids.bend) > 0.02 ? 8 : 1, inner = [-0.125, 1.875] as const;
  for (let i = 0; i < steps; i++) box(lerp(inner[0], inner[1], i / steps), lerp(inner[0], inner[1], (i + 1) / steps), lids.lash, (u) => lids.lash(u) + lids.thick, layer.lash, color.lash);
  // 外面那截：睁着时低半格，合上以后贴着那条线往下垂；笑弯了眼就缩短
  const hang = lerp(0.5, 0.16, lids.shut), tall = lerp(1, 0.42, lids.shut), end = lerp(2.975, 2.45, Math.max(0, lids.bend));
  const at = (u: number) => lids.lash(Math.min(u, 2.2)) - hang - 0.18 * lids.shut * (u - 1.875);
  box(1.875, end, at, (u) => at(u) + tall, layer.wing, color.wing);
};

// ── 嘴 ──
const mouth = (s: Sheet, f: FoxFace) => {
  const m = mouthOf(f.mouth), gape = f.gape ?? 1, n = 26, line = 0.055;
  const mid = (k: number) => m.y + m.smile * (k * k * 1.6 - 0.55) + m.skew * k + m.wave * Math.sin(k * Math.PI * 2.5) - m.cat * Math.abs(Math.sin(k * Math.PI)) + m.cat * 0.4;
  // 上沿平、下沿圆；宽嘴的上沿比小嘴更平
  const flat = lerp(2, 5, clamp01((m.w - 0.4) / 0.5));
  const top = (k: number) => mid(k) + m.up * gape * (1 - Math.abs(k) ** flat), low = (k: number) => mid(k) - m.down * gape * (1 - Math.abs(k) ** lerp(2, 3.2, clamp01((m.w - 0.4) / 0.5)));
  for (let i = 0; i < n; i++) {
    const [ka, kb] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n], km = (ka + kb) / 2, [xa, xb] = [-ka * m.w, -kb * m.w];
    const [ta, tb, la, lb] = [top(ka), top(kb), low(ka), low(kb)], rim = line * (1 - 0.45 * km ** 4);
    const put = (loA: number, hiA: number, loB: number, hiB: number, c: Tint) => s.strip(xa, xb, loA, hiA, loB, hiB, layer.mouth, c);
    // 唇线：张开时上下各一道，闭着就并成一道
    put(ta, ta + rim, tb, tb + rim, color.lip);
    put(la - rim, la, lb - rim, lb, color.lip);
    const gap = Math.min(ta - la, tb - lb);
    if (gap < 0.02) continue;
    if (m.grit > 0.5) {
      // 咬着牙：上下两排，中间一道缝，竖着几道牙缝
      const seam = 0.03, cut = Math.abs((((km * 3.5) % 1) + 1) % 1 - 0.5) > 0.44, mA = (ta + la) / 2, mB = (tb + lb) / 2, white = cut ? blend(color.tooth, color.mouth, 0.4) : color.tooth;
      put(la, mA - seam, lb, mB - seam, white); put(mA - seam, mA + seam, mB - seam, mB + seam, color.mouth); put(mA + seam, ta, mB + seam, tb, white);
      continue;
    }
    const band = (y: number) => Math.min(m.teeth * clamp01(gape), y * 0.5);
    // 虎牙：左右各一颗，从上沿往下尖
    const fangAt = (k: number) => m.fang * 0.3 * Math.max(0, 1 - Math.abs(Math.abs(k) - 0.6) / 0.2);
    const toothA = ta - Math.min(ta - la, band(ta - la) + fangAt(ka)), toothB = tb - Math.min(tb - lb, band(tb - lb) + fangAt(kb));
    const tongueTop = (k: number, y0: number, y1: number) => Math.min(y1, y0 + m.tongue * 0.42 * (y1 - y0) * Math.max(0, 1 - (k / 0.78) ** 2) + 0.0001);
    const gA = Math.min(toothA, tongueTop(ka, la, ta)), gB = Math.min(toothB, tongueTop(kb, lb, tb));
    put(la, gA, lb, gB, color.tongue); put(gA, toothA, gB, toothB, color.mouth); put(toothA, ta, toothB, tb, color.tooth);
  }
  // 闭着的嘴露一颗虎牙
  if (m.fang > 0 && m.up + m.down < 0.05) {
    const k0 = -0.55 * Math.sign(m.skew || 1), y = (k: number) => mid(k), w = 0.13 / m.w, d = 0.2 * m.fang;
    s.quad([[-(k0 - w) * m.w, y(k0 - w), layer.mouth - 0.01], [-(k0 + w) * m.w, y(k0 + w), layer.mouth - 0.01], [-k0 * m.w, y(k0) - d, layer.mouth - 0.01], [-k0 * m.w, y(k0) - d, layer.mouth - 0.01]], color.tooth);
  }
};

// ── 红晕、汗 ──
const cheeks = (s: Sheet, blush: number) => {
  if (blush <= 0.01) return;
  for (const side of [1, -1] as const) for (let i = 0; i < 3; i++) {
    const x = side * (2.05 + i * 0.42), lean = 0.14;
    s.quad([[x - 0.1, 0.46, layer.skin], [x + 0.1, 0.46, layer.skin], [x + 0.1 - lean, 0.88, layer.skin], [x - 0.1 - lean, 0.88, layer.skin]], blend(color.skin, color.blush, 0.8 * blush));
  }
};
const sweatDrop = (s: Sheet, k: number) => {
  if (k <= 0.05) return;
  const [cx, cy, r, z] = [-2.95, 0.78, 0.17 * k, -3.62], n = 10;
  const edge = (i: number): [number, number] => { const a = (i / n) * Math.PI * 2, up = Math.max(0, Math.sin(a)); return [cx + Math.cos(a) * r * (1 - 0.75 * up ** 2), cy + Math.sin(a) * r + up ** 3 * r * 1.1]; };
  for (let i = 0; i < n; i++) { const [p, q] = [edge(i), edge(i + 1)]; s.quad([[cx, cy, z], [p[0], p[1], z + 0.06], [q[0], q[1], z + 0.06], [q[0], q[1], z + 0.06]], i > n / 2 ? color.sweat : blend(color.sweat, color.sweatLight, 0.45)); }
  s.quad([[cx + 0.03, cy - 0.02, z - 0.01], [cx + 0.09 * k, cy - 0.02, z - 0.01], [cx + 0.09 * k, cy + 0.07 * k, z - 0.01], [cx + 0.03, cy + 0.07 * k, z - 0.01]], color.sweatLight);
};

/** 眉眼间那层阴影：从刘海根往下淡到颧骨，压在皮肤上面、眼睛下面 */
const shadeGeometry = (() => {
  const g = new THREE.BufferGeometry(), rows: readonly (readonly [number, number])[] = [[5.5, 1], [3, 0.95], [2, 0.6], [1.1, 0]];
  const pos = rows.flatMap(([y]) => [3.5, y, layer.shade, -3.5, y, layer.shade]), col = rows.flatMap(([, a]) => [1, 1, 1, a, 1, 1, 1, a]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(rows.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]));
  return g;
})();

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
    return [s.build(), g.build()];
  }, [key]);
  useEffect(() => () => { solid.dispose(); lit.dispose(); }, [solid, lit]);
  const shade = face.shade ?? 0, glow = 0.14 + 0.7 * (face.glow ?? 0);
  return (
    <>
      <mesh geometry={solid} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} /></mesh>
      {shade > 0.01 && <mesh geometry={shadeGeometry} renderOrder={1}><meshBasicMaterial vertexColors color="#2a1022" transparent opacity={0.62 * shade} depthWrite={false} side={THREE.DoubleSide} /></mesh>}
      {/* 虹膜和高光总带一点自己的亮：战场是暗的，背着光也要认得出她在看哪 */}
      <mesh geometry={lit} renderOrder={2}><meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} opacity={glow} depthWrite={false} side={THREE.DoubleSide} /></mesh>
    </>
  );
};
