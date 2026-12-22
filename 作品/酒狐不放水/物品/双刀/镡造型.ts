// 双刀的镡。泪之华：六瓣的花，赤铜地打鱼子，包一圈金边，每瓣开一个泪滴形的窗，嵌一颗紫晶的泪。
// 閻魔刀：四瓣木瓜形的黑铁厚边，四个窗里是同一个方向卷出去的金火舌（业火轮），四角各嵌一颗小蓝镜。两面都做，侧看有厚度、有层次。
import { bladeSpecs, type DualBladeKey } from './刀位.ts';
import { pattern } from './刀材质.ts';
import { flame, mirror, onFace, palette, tearGem, tearPath, type Parts } from './柄造型.ts';
import { bandProfile, oval, ovalLoop, tau, type V2, type V3 } from './造型.ts';

/** 几个圆并在一起的瓣形轮廓：count 瓣，圆心离中心 d、半径 r，瓣尖再挑起 tip；sx、sy 是横竖的比例 */
const petalOutline = (o: { count: number; d: number; r: number; tip: number; turn: number; sx: number; sy: number }, inset = 0, n = 360): V2[] => {
  const sector = tau / o.count;
  const raw = Array.from({ length: n }, (_, i): V2 => {
    const a = (i / n) * tau;
    const delta = ((((a - o.turn + sector / 2) % sector) + sector) % sector) - sector / 2;
    const r = o.d * Math.cos(delta) + Math.sqrt(Math.max(0, o.r ** 2 - (o.d * Math.sin(delta)) ** 2)) + o.tip * Math.exp(-((delta / 0.13) ** 2));
    return [r * Math.cos(a) * o.sx, r * Math.sin(a) * o.sy];
  });
  if (!inset) return raw;
  return raw.map((p, i): V2 => {
    const [a, b] = [raw[(i + n - 1) % n]!, raw[(i + 1) % n]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * inset, p[1] + ((b[0] - a[0]) / l) * inset];
  });
};

/** 沿轮廓绕一圈的管 */
const ringTube = (parts: Parts, loop: readonly V2[], z: number, r: number, color: string, kind: number = pattern.none, every = 3) =>
  parts.of('gold').tube(loop.filter((_, i) => i % every === 0).map(([x, y]): V3 => [x, y, z]), r, { color, closed: true, sides: 16, steps: Math.ceil(loop.length * 1.2), pattern: kind });

const buildTearTsuba = (parts: Parts) => {
  const { z } = bladeSpecs.hundredCurses;
  const c = palette.hundredCurses;
  const middle = (z.tsubaHilt + z.tsuba) / 2;
  const half = (z.tsuba - z.tsubaHilt) / 2;
  const shape = { count: 6, d: 0.77, r: 0.64, tip: 0.05, turn: Math.PI / 2, sx: 0.98, sy: 1.04 };
  // 边：一圈赤铜的带子，上下两道金线夹着它，侧看是金、黑、金三层；里口再压一道细金线
  parts.of('dark').plate(petalOutline(shape, 0.02), [petalOutline(shape, 0.15)], middle - half + 0.045, middle + half - 0.045, { bevel: 0.035, segments: 4, color: c.dark, crease: 50, wallPattern: pattern.nanako, bulge: 0.15 });
  for (const up of [1, -1] as const) {
    ringTube(parts, petalOutline(shape, 0.02), middle + up * (half - 0.052), 0.05, c.gold);
    ringTube(parts, petalOutline(shape, 0.145), middle + up * (half - 0.06), 0.022, c.paleGold);
  }
  // 地：比边低一层，六瓣各开一个泪窗
  const tears = Array.from({ length: 6 }, (_, i) => {
    const a = Math.PI / 2 + (i / 6) * tau;
    const at: V2 = [Math.cos(a) * 0.965 * shape.sx, Math.sin(a) * 0.965 * shape.sy];
    return { a, at };
  });
  const [length, width] = [0.5, 0.3];
  parts.of('dark').plate(
    petalOutline(shape, 0.12),
    tears.map(({ a, at }) => tearPath(at, a + Math.PI, length, width)),
    middle - 0.13,
    middle + 0.13,
    { bevel: 0.02, segments: 3, color: c.dark, crease: 40, pattern: pattern.nanako, bulge: 0.12 },
  );
  for (const up of [1, -1] as const) {
    const face = onFace(middle + up * 0.13, up);
    for (const { a, at } of tears) {
      tearGem(parts, at, a + Math.PI, length * 0.96, width * 0.96, 0.085, onFace(middle + up * 0.055, up));
      ringTube(parts, tearPath(at, a + Math.PI, length * 1.06, width * 1.12), middle + up * 0.135, 0.026, c.paleGold, pattern.none, 1);
      // 泪窗两边各一条金筋，从花心往瓣的肩上弯
      for (const side of [1, -1]) {
        const rib = (t: number): V2 => {
          const r = 0.62 + 0.56 * t;
          const b = a + side * (0.4 - 0.17 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) - 0.05 * t);
          return [Math.cos(b) * r * shape.sx, Math.sin(b) * r * shape.sy];
        };
        parts.of('gold').leaf(rib, (t) => 0.022 * (1 - 0.5 * t) * Math.min(1, (1 - t) * 6 + 0.15), (_, x) => 0.03 * Math.sqrt(1 - x * x), face, { color: c.gold, n: [18, 5] });
      }
    }
    // 瓣与瓣之间一粒金珠
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / 6) * tau;
      parts.of('gold').bead([Math.cos(a) * 1.0 * shape.sx, Math.sin(a) * 1.0 * shape.sy, middle + up * 0.13], [0.055, 0.055, 0.045], { color: c.paleGold, n: [8, 14] });
    }
    // 切羽台：中间一块椭圆的台子，绳纹的边
    const table = oval(0.57, 0.73, 2.2, 160);
    parts.of('dark').plate(ovalLoop(table), [], up > 0 ? middle + 0.1 : middle - half - 0.005, up > 0 ? middle + half + 0.005 : middle - 0.1, { bevel: 0.03, segments: 3, color: c.dark, bulge: 0.1 });
    ringTube(parts, ovalLoop(table, 0.02), middle + up * 0.155, 0.032, c.gold, pattern.rope);
  }
};

const buildFlameTsuba = (parts: Parts) => {
  const { z } = bladeSpecs.vergil;
  const c = palette.vergil;
  const middle = (z.tsubaHilt + z.tsuba) / 2;
  const half = (z.tsuba - z.tsubaHilt) / 2;
  const shape = { count: 4, d: 0.5, r: 0.88, tip: 0, turn: 0, sx: 0.95, sy: 1.05 };
  const outer = petalOutline(shape);
  const inner = petalOutline(shape, 0.2);
  // 黑铁的厚边，外沿嵌一道金线
  parts.of('dark').plate(outer, [inner], middle - half, middle + half, { bevel: 0.075, segments: 6, color: c.iron, crease: 40, pattern: pattern.hammer, wallPattern: pattern.hammer, bulge: 0.2 });
  ringTube(parts, petalOutline(shape, -0.004), middle, 0.036, c.gold);
  const table = oval(0.6, 0.76, 2.2, 160);
  // 台子腰上一圈金箍，火从箍上长出来；直接插进黑铁里，暗处看着像断口
  parts.of('gold').collar(table, bandProfile(middle - 0.125, middle + 0.125, 0.045, 0.02), { color: c.gold, pattern: pattern.hammer });
  for (const up of [1, -1] as const) {
    ringTube(parts, petalOutline(shape, 0.185), middle + up * (half - 0.03), 0.026, c.gold);
    parts.of('dark').plate(ovalLoop(table), [], up > 0 ? middle : middle - half - 0.005, up > 0 ? middle + half + 0.005 : middle, { bevel: 0.03, segments: 3, color: c.dark, pattern: pattern.nanako, bulge: 0.1 });
    ringTube(parts, ovalLoop(table, 0.015), middle + up * 0.165, 0.034, c.gold, pattern.rope);
    // 火舌：每个窗里三条，朝同一个方向卷，两面对着做成一片有厚度的
    const place = onFace(middle + up * 0.012, up);
    for (let q = 0; q < 4; q++)
      for (const [i, offset] of [-0.42, -0.06, 0.3].entries()) {
        const a = (q / 4) * tau + offset;
        // 根收进中间的台子里，露在外面的只有火
        const r = 0.4 + 0.17 * Math.abs(Math.sin(a));
        const size = [0.65, 0.77, 0.67][i]!;
        flame(parts, [Math.cos(a) * r, Math.sin(a) * r], a - 0.35, size, 0.1, 1.5, 0.1, place, i === 1 ? c.paleGold : c.gold, [26, 10]);
      }
    // 四角的筋，头上一颗蓝镜
    for (let q = 0; q < 4; q++) {
      const a = (q / 4 + 1 / 8) * tau;
      const [x, y] = [Math.cos(a) * shape.sx, Math.sin(a) * shape.sy];
      parts.of('dark').leaf((t) => [x * (0.55 + 0.55 * t), y * (0.55 + 0.55 * t)], () => 0.075, (_, b) => 0.13 * Math.sqrt(1 - b * b), place, { color: c.iron, aux: (u, v) => [u, v, 1, pattern.hammer], n: [10, 8] });
      mirror(parts, [x * 0.92, y * 0.92], 0.105, onFace(middle + up * 0.11, up), c.paleGold, 0.07);
    }
  }
};

export const buildTsuba = (parts: Parts, key: DualBladeKey) => (key === 'hundredCurses' ? buildTearTsuba(parts) : buildFlameTsuba(parts));
