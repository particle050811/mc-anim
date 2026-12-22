// 刀身的几何：庵棟、鎬地（开樋）、镐筋、微鼓的平地、横手、切先，都是真的面，厚薄和收薄照实；刃文、地肌、微光在着色器里按这里给的坐标画（刀材质.ts），怎么放大都是清楚的。
// 泪之华：一道通长的棒樋，樋底嵌一线紫晶。閻魔刀：鎺前两道短的护摩箸（对应业火），底嵌蓝晶，切先更长。
// 站位 s 从镡（或鞘口）往刀尖量，截面里 y 朝刀背；面上的 aux 是（s, 离刃口多远, 哪个面, 刀宽），樋里的第二个数换成横过樋的 −1～1。
import { smoothstep } from '@engine/core/数学.ts';
import { bladeSpecs, type DualBladeKey } from './刀位.ts';
import { type Frame, Mesher, type V2, type V3, type V4 } from './造型.ts';

/** aux 第三个数：哪个面 */
const bladeFace = { shinogiJi: 0, ji: 1, mune: 2, groove: 3, tip: 4 } as const;

/** 刃口弧（ふくら）的指数：越小切先越尖长。镐筋离刀背占刀宽几成、庵棟高几成、平地鼓多少 */
const outlineShape: Record<DualBladeKey, { fukura: number }> = { hundredCurses: { fukura: 2.05 }, vergil: { fukura: 1.75 } };
const ridgeAt = 0.36;
const roofHeight = 0.055;
const roofWidth = 0.7;
const belly = 0.34;

/** 樋：中心在鎬地的几成处、半宽几成、槽深占半厚几成、从 s0 到 s1（两头圆收） */
type Groove = { center: number; half: number; depth: number; s0: number; s1: number };
const groovesOf = (key: DualBladeKey): Groove[] => {
  const { z, kissaki } = bladeSpecs[key];
  const length = z.tip - z.tsuba;
  if (key === 'hundredCurses') return [{ center: 0.53, half: 0.25, depth: 0.34, s0: -0.15, s1: length - kissaki - 0.42 }];
  const start = z.habaki - z.tsuba + 0.42;
  return [0.31, 0.69].map((center) => ({ center, half: 0.115, depth: 0.26, s0: start, s1: start + 5.2 }));
};

/** 樋底嵌的晶从哪到哪（站位）。泪之华的泪滴每 0.66 像素一颗（刀材质.ts 里画），长度取整数颗，最后一颗才不会切断 */
export const inlaySpan = (key: DualBladeKey): V2 => {
  const [{ s0, s1 }] = groovesOf(key) as [Groove];
  if (key === 'vergil') return [s0 + 0.08, s1 - 0.08];
  const start = bladeSpecs[key].z.habaki - bladeSpecs[key].z.tsuba + 0.35;
  return [start, start + 0.66 * Math.floor((s1 - 0.6 - start) / 0.66) - 0.02];
};

/** 站位 s 处的外形：刀背、镐筋、刃口的 y，镐筋处厚度 */
const sectionAt = (key: DualBladeKey, s: number) => {
  const { z, width, thick, kissaki } = bladeSpecs[key];
  const length = z.tip - z.tsuba;
  const yokote = length - kissaki;
  if (s <= yokote) {
    const t = Math.max(0, s / yokote);
    // 踏张：刀根那一小段略放宽
    const w = width[0] + (width[1] - width[0]) * t + 0.035 * Math.exp(-Math.max(0, s) / 1.6);
    return { w, thick: thick[0] + (thick[1] - thick[0]) * t, top: w / 2, ridge: w / 2 - ridgeAt * w, edge: -w / 2, roof: roofHeight * w };
  }
  const v = Math.min(1, (s - yokote) / kissaki);
  const w = width[1];
  const top = w / 2;
  return {
    w,
    thick: thick[1] * (1 - v) ** 0.8,
    top,
    ridge: top - ridgeAt * w * (1 - v) ** 0.86,
    edge: top - w * (1 - v ** outlineShape[key].fukura),
    roof: roofHeight * w * (1 - v) ** 0.7,
  };
};

/** 刀身圆弧：截面坐标（x, y, s）→ 出鞘坐标 */
export const bladeFrame = (key: DualBladeKey, z0 = bladeSpecs[key].z.tsuba): Frame => {
  const r = bladeSpecs[key].arcR;
  return ([x, y, s], [a, b, c]) => {
    const sin = s / r;
    const cos = Math.sqrt(1 - sin * sin);
    return [
      [x, r - r * cos + y * cos, z0 + s - y * sin],
      [a, b * cos + c * sin, -b * sin + c * cos],
    ];
  };
};

const steel = '#ffffff';

/** 一把刀的刀身，加进 steel 那一类 */
export const buildBlade = (m: Mesher, key: DualBladeKey) => {
  const { z, kissaki } = bladeSpecs[key];
  const length = z.tip - z.tsuba;
  const yokote = length - kissaki;
  const grooves = groovesOf(key);

  // 主体的站位：平均铺开，樋的两头加密（圆收的地方要圆）
  const even = Array.from({ length: 300 }, (_, i) => -0.2 + ((yokote + 0.2) * i) / 299);
  const dense = grooves.flatMap(({ half, s0, s1 }) =>
    ([[s0, 1], [s1, -1]] as const).flatMap(([c, dir]) => {
      // 圆头按角度等分，端点那一下最陡的地方才不会切成几段
      const { top, roof, ridge } = sectionAt(key, c);
      const round = half * (top - roof - ridge);
      return [...Array.from({ length: 41 }, (_, i) => c + ((i - 20) / 20) * 0.35), ...Array.from({ length: 15 }, (_, i) => c + dir * round * (1 - Math.cos((i / 14) * (Math.PI / 2))))];
    }),
  );
  const body = [...new Set([...even, ...dense].filter((s) => s >= -0.2 && s <= yokote))].sort((a, b) => a - b);
  const tip = Array.from({ length: 65 }, (_, i) => yokote + kissaki * (1 - (1 - i / 64) ** 1.5));

  // 切先里离刃口多远：对刃口那条弧量最近的距离（刃文在切先里跟着弧走）
  const tipEdge = Array.from({ length: 121 }, (_, i): V2 => {
    const s = yokote - 0.4 + ((kissaki + 0.4) * i) / 120;
    return [s, sectionAt(key, s).edge];
  });
  const fromEdge = (s: number, y: number) => {
    if (s < yokote - 0.02) return y - sectionAt(key, s).edge;
    let best = Infinity;
    for (let i = 0; i + 1 < tipEdge.length; i++) {
      const [[s0, y0], [s1, y1]] = [tipEdge[i]!, tipEdge[i + 1]!];
      const [ds, dy] = [s1 - s0, y1 - y0];
      const k = Math.min(1, Math.max(0, ((s - s0) * ds + (y - y0) * dy) / (ds * ds + dy * dy)));
      best = Math.min(best, Math.hypot(s - s0 - ds * k, y - y0 - dy * k));
    }
    return best;
  };

  for (const side of [1, -1] as const) {
    // 沿刀身铺一条带：across(s, a) 给截面里的（半厚, y），a 0～1
    const strip = (stations: readonly number[], n: number, across: (s: number, a: number) => V2, face: number, second?: (s: number, a: number, y: number) => number) => {
      const at = (u: number) => stations[Math.round(u * (stations.length - 1))]!;
      m.grid(
        stations.length - 1,
        n,
        (u, a): V3 => {
          const [x, y] = across(at(u), a);
          return [side * x, y, at(u)];
        },
        {
          color: steel,
          aux: (u, a): V4 => {
            const s = at(u);
            const y = across(s, a)[1];
            return [s, second ? second(s, a, y) : fromEdge(s, y), face, sectionAt(key, s).w];
          },
          from: (u, a) => [-side, across(at(u), a)[1], at(u)],
        },
      );
    };
    // 鎬地：肩（0）到镐筋（1）是一块平面，樋挖在里面
    const flat = (s: number, a: number): V2 => {
      const o = sectionAt(key, s);
      const shoulder = o.top - o.roof;
      return [(o.thick / 2) * (roofWidth + (1 - roofWidth) * a), shoulder + (o.ridge - shoulder) * a];
    };
    const ji = (s: number, q: number): V2 => {
      const o = sectionAt(key, s);
      return [(o.thick / 2) * (1 - q) * (1 + belly * q), o.ridge + (o.edge - o.ridge) * q];
    };
    // 樋的半宽随站位变：两头半圆收
    const halfAt = (g: Groove, s: number) => {
      const o = sectionAt(key, s);
      const round = g.half * (o.top - o.roof - o.ridge);
      const inside = Math.min(s - g.s0, g.s1 - s);
      if (inside <= 0) return 0;
      return inside >= round ? g.half : g.half * Math.sqrt(1 - ((round - inside) / round) ** 2);
    };
    const soft = 0.03; // 镐筋两侧各让出这么多，做成一条细的圆棱，才接得住一线亮光

    for (const [stations, tipPart] of [[body, false], [tip, true]] as const) {
      // 庵棟
      strip(stations, 2, (s, a) => {
        const o = sectionAt(key, s);
        return [(o.thick / 2) * roofWidth * a, o.top - o.roof * a];
      }, bladeFace.mune);
      // 切先的上半面还是鎬地：刃文的帽子只在棱线下面走，画过棱线刀尖就像透明的
      const flatFace = bladeFace.shinogiJi;
      if (tipPart) strip(stations, 2, (s, a) => flat(s, a * (1 - soft)), flatFace);
      else {
        // 平的几条带夹着樋
        const edges: ((s: number) => number)[] = [() => 0, ...grooves.flatMap((g) => [(s: number) => g.center - halfAt(g, s), (s: number) => g.center + halfAt(g, s)]), () => 1 - soft];
        for (let i = 0; i < edges.length; i += 2) {
          const [a0, a1] = [edges[i]!, edges[i + 1]!];
          strip(stations, 2, (s, a) => flat(s, a0(s) + (a1(s) - a0(s)) * a), flatFace);
        }
        for (const g of grooves) {
          const inside = stations.filter((s) => s >= g.s0 && s <= g.s1);
          strip(
            inside,
            10,
            (s, a) => {
              const k = 2 * a - 1;
              const [x, y] = flat(s, g.center + k * halfAt(g, s));
              return [x - (sectionAt(key, s).thick / 2) * g.depth * (halfAt(g, s) / g.half) * (1 - k * k) ** 0.8, y];
            },
            bladeFace.groove,
            (_, a) => 2 * a - 1,
          );
        }
      }
      // 镐筋：一条很细的圆棱
      strip(stations, 4, (s, a) => {
        const [p, c, q] = [flat(s, 1 - soft), flat(s, 1), ji(s, soft * 0.7)];
        const k = 1 - a;
        return [k * k * p[0] + 2 * k * a * c[0] + a * a * q[0], k * k * p[1] + 2 * k * a * c[1] + a * a * q[1]];
      }, tipPart ? bladeFace.tip : bladeFace.ji);
      // 平地到刃口
      strip(stations, 14, (s, a) => ji(s, soft * 0.7 + (1 - soft * 0.7) * (1 - (1 - a) ** 1.15)), tipPart ? bladeFace.tip : bladeFace.ji);
    }
  }
  return m;
};

/** 鎺、鞘口里要包住刀身：站位 s 处刀身的半高、半厚 */
export const bladeSize = (key: DualBladeKey, s: number) => {
  const o = sectionAt(key, s);
  return { top: o.top, edge: o.edge, half: o.thick / 2 };
};
