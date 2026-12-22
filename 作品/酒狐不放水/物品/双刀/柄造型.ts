// 双刀的柄：鎺、切羽、缘、鲛皮、柄卷、目贯、柄头。两把同一个做法、配色对着来：泪之华紫绳压珠白的鲛皮，閻魔刀白绳压藏青的鲛皮。
// 柄卷照实物的走法：两股带子从中线的交叉点出去，绕过刀背、刃口到另一面再交叉，一上一下轮着压，中间留出菱形窗，窗里一粒粒鲛皮是真的圆粒。
// 两把各有一个纹样，从鎺、目贯、柄头一路用到鞘：泪之华是花和泪滴，閻魔刀是业火和净玻璃镜。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { bladeSpecs, type DualBladeKey } from './刀位.ts';
import { pattern, type Cloth } from './刀材质.ts';
import { bladeSize } from './刀身造型.ts';
import { arcPoints, bandProfile, beadProfile, type Bins, closedSection, hash, linear, oval, ovalLoop, sectionPoint, tau, type Oval, type V2, type V3 } from './造型.ts';

export type Parts = Bins<Cloth>;

export const palette: Record<DualBladeKey, { cord: string; cordDark: string; same: string; sameSeam: string; gold: string; paleGold: string; dark: string; iron: string }> = {
  hundredCurses: { cord: '#4c2791', cordDark: '#2e1661', same: '#efe6f4', sameSeam: '#8f7ba8', gold: '#e2b25c', paleGold: '#f0d08a', dark: '#2c2136', iron: '#3a3442' },
  vergil: { cord: '#eceff6', cordDark: '#c3cbdc', same: '#24468f', sameSeam: '#0c1838', gold: '#dfae52', paleGold: '#efcf88', dark: '#1a2030', iron: '#33373f' },
};

/** 平面图形放到 z = z0 的面上，up 1 朝刀尖、−1 朝柄尾 */
export const onFace = (z0: number, up: 1 | -1) => (x: number, y: number, h: number): V3 => [x, y, z0 + up * h];

// ── 纹样 ──
/** 一朵花：petals 片泪滴形的花瓣围着花心，瓣面沿中线起一道脊、往瓣尖收。place 决定贴在哪 */
export const flower = (parts: Parts, center: V2, radius: number, height: number, place: (x: number, y: number, h: number) => V3, o: { color: string; petals?: number; turn?: number; heart?: 'gem' | 'gold'; n?: V2 }) => {
  const { petals = 6, turn = Math.PI / 2, heart = 'gold' } = o;
  for (let i = 0; i < petals; i++) {
    const a = turn + (i / petals) * tau;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = (t: number) => radius * (0.14 + 0.86 * t);
    parts.of('gold').leaf(
      (t) => [center[0] + c * reach(t), center[1] + s * reach(t)],
      (t) => radius * 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.04) ** 1.35) ** 0.8,
      (t, x) => height * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * t))) * (1 - x * x) ** 0.6 * (0.72 + 0.28 * Math.min(1, Math.abs(x) * 5)),
      place,
      { color: o.color, aux: (u, v) => [u, v, 0.35 + 0.65 * Math.sin(Math.PI * v) ** 0.5 * smoothstep(0, 0.35, u), pattern.none], n: o.n ?? [22, 10] },
    );
  }
  const [x, y, z] = place(center[0], center[1], height * 0.5);
  if (heart === 'gem') parts.of('gem').bead([x, y, z], radius * 0.2, { color: '#ffffff', aux: [0, 0, 1, 3], n: [16, 30] });
  else parts.of('gold').bead([x, y, z], radius * 0.16, { color: o.color, n: [8, 12] });
};

/** 火舌的中线：从 base 往 dir 方向窜出去，走向先往回让一点、再越卷越急，bend 是尖上总共拐了多少（弧度，正负决定朝哪边卷） */
const flamePath = (base: V2, dir: number, length: number, bend: number) => {
  const steps = 40;
  const path: V2[] = [base];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const a = dir + bend * (1.35 * t ** 1.7 - 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.6)));
    const [x, y] = path[i]!;
    path.push([x + (Math.cos(a) * length) / steps, y + (Math.sin(a) * length) / steps]);
  }
  return (t: number): V2 => {
    const f = Math.min(steps - 1e-6, Math.max(0, t * steps));
    const i = Math.floor(f);
    const [p, q] = [path[i]!, path[i + 1]!];
    return [p[0] + (q[0] - p[0]) * (f - i), p[1] + (q[1] - p[1]) * (f - i)];
  };
};
/** 火舌各处的半宽：根上宽、肚子略鼓、尖细 */
const flameWidth = (width: number) => (t: number) => width * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.95))) * (1 - t) ** 0.72;

/** 尖上厚度也收到零，不然侧看是一截钝口 */
const tipFall = (t: number) => Math.sqrt(Math.max(0, 1 - t ** 3));

/** 一条金火舌 */
export const flame = (parts: Parts, base: V2, dir: number, length: number, width: number, bend: number, height: number, place: (x: number, y: number, h: number) => V3, color: string, n: V2 = [22, 8]) =>
  parts.of('gold').leaf(
    flamePath(base, dir, length, bend),
    flameWidth(width),
    (t, a) => height * (1 - 0.5 * t) * tipFall(t) * (1 - a * a) ** 0.6 * (0.7 + 0.3 * Math.min(1, Math.abs(a) * 4)),
    place,
    { color, aux: (u, v) => [u, v, 0.3 + 0.7 * Math.sin(Math.PI * v) ** 0.5, pattern.none], n },
  );

/** 一条珐琅火舌：蓝晶的火苗，两边各一道金丝，到尖上合成一股。path 是中线，width 是根上的半宽，wire 是金丝的半径，seed 让每条里面的亮纹不一样 */
export const enamelFlame = (parts: Parts, path: (t: number) => V2, width: number, height: number, place: (x: number, y: number, h: number) => V3, o: { gold: string; wire: number; seed: number; n?: V2 }) => {
  const n = o.n ?? [30, 8];
  const wide = flameWidth(width);
  parts.of('gem').leaf(path, wide, (t, a) => height * tipFall(t) * (1 - a * a) ** 0.6, place, { color: '#ffffff', aux: (u, v) => [u, v * 2 - 1, o.seed, 2], n });
  const edge = (side: 1 | -1) =>
    Array.from({ length: n[0] + 1 }, (_, i): V3 => {
      const t = i / n[0];
      const e = 0.004;
      const [p, q] = [path(Math.max(0, t - e)), path(Math.min(1, t + e))];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const [x, y] = path(t);
      const w = side * wide(t);
      return place(x - ((q[1] - p[1]) / l) * w, y + ((q[0] - p[0]) / l) * w, height * 0.18 * tipFall(t));
    });
  for (const side of [1, -1] as const) parts.of('gold').tube(edge(side), (t) => o.wire * (1 - 0.35 * t) * (0.35 + 0.65 * tipFall(t)), { color: o.gold, sides: 7, steps: n[0] * 2 });
};

/**
 * 火焔宝珠：火舌贴着镜圈从两侧往 up 方向窜，越靠上越长，正中一条最高，合起来是一滴火（和泪之华的泪滴对着）。
 * radius 是火根离镜心多远，藏在圈底下；from 是最靠下那条离 up 几弧度。enamel 给金丝半径时做成蓝珐琅的火，不给是金火
 */
export const flameJewel = (parts: Parts, center: V2, radius: number, up: number, place: (x: number, y: number, h: number) => V3, o: { side: number; reach: number; width: number; height: number; colors: readonly [string, string]; from?: number; enamel?: number; n?: V2 }) => {
  const put = (turn: number, dir: number, length: number, bend: number, i: number) => {
    const base: V2 = [center[0] + radius * Math.cos(up + turn), center[1] + radius * Math.sin(up + turn)];
    const width = o.width * (0.62 + 0.38 * (length / o.reach));
    if (o.enamel) enamelFlame(parts, flamePath(base, up + dir, length, bend), width, o.height, place, { gold: o.colors[1], wire: o.enamel, seed: i * 0.37, n: o.n });
    else flame(parts, base, up + dir, length, width, bend, o.height, place, o.colors[i % 2 ? 0 : 1], o.n ?? [22, 8]);
  };
  for (const side of [1, -1] as const)
    for (let i = 0; i < o.side; i++) {
      const k = o.side > 1 ? i / (o.side - 1) : 1;
      // 左右错开一点，不死板对称。靠下的短，拐得也缓，不然里侧的金丝会打结
      const length = o.reach * lerp(0.46, 0.86, k) * (side === 1 ? 1 : 0.94);
      put(side * lerp(o.from ?? 2.05, 0.42, k), side * lerp(1.5, 0.42, k), length, -side * lerp(1.25, 0.85, k), i + (side === 1 ? 0 : 1));
    }
  put(0, 0.2, o.reach * 1.16, -0.5, o.side);
};

/** 镜（磨圆的宝石）：金圈里一颗扁圆的蓝晶 */
export const mirror = (parts: Parts, center: V2, radius: number, place: (x: number, y: number, h: number) => V3, gold: string, height = radius * 0.5) => {
  parts.of('gem').grid(
    10,
    28,
    (u, v) => {
      const r = radius * 0.86 * u;
      return place(center[0] + r * Math.cos(v * tau), center[1] + r * Math.sin(v * tau), height * (0.35 + 0.65 * Math.sqrt(1 - 0.92 * u * u)));
    },
    { color: '#ffffff', aux: (u, v) => [u * Math.cos(v * tau), u * Math.sin(v * tau), 1 - u, 1], closeV: true, from: place(center[0], center[1], -1) },
  );
  parts.of('gold').tube(
    Array.from({ length: 24 }, (_, i): V3 => place(center[0] + radius * 0.93 * Math.cos((i / 24) * tau), center[1] + radius * 0.93 * Math.sin((i / 24) * tau), height * 0.42)),
    radius * 0.15,
    { color: gold, closed: true, sides: 10, steps: 48 },
  );
};

/** 泪滴：尖头朝 dir，磨圆的晶，外面可以包一圈金边。length 尖到圆头 */
export const tearPath = (center: V2, dir: number, length: number, width: number) => {
  // 泪滴的轮廓：圆头半径 = 半宽，两侧顺着收到尖
  const n = 40;
  const pts: V2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * tau;
    const along = Math.cos(t);
    const across = Math.sin(t) * Math.sin(t / 2) ** 1.35;
    pts.push([center[0] + Math.cos(dir) * along * (length / 2) - Math.sin(dir) * across * (width / 2) * 1.12, center[1] + Math.sin(dir) * along * (length / 2) + Math.cos(dir) * across * (width / 2) * 1.12]);
  }
  return pts;
};
/** 一圈金丝弯成的泪滴，尖朝 dir */
export const tearWire = (parts: Parts, center: V2, dir: number, length: number, width: number, r: number, place: (x: number, y: number, h: number) => V3, color: string) =>
  parts.of('gold').tube(tearPath(center, dir, length, width).map(([x, y]) => place(x, y, r * 0.5)), r, { color, closed: true, sides: 10, steps: 72 });
export const tearGem = (parts: Parts, center: V2, dir: number, length: number, width: number, height: number, place: (x: number, y: number, h: number) => V3) => {
  const edge = tearPath(center, dir, length, width);
  // 鼓的中心靠圆头那边
  const heart: V2 = [center[0] - Math.cos(dir) * length * 0.16, center[1] - Math.sin(dir) * length * 0.16];
  parts.of('gem').grid(
    9,
    edge.length,
    (u, v) => {
      const p = edge[Math.round(v * edge.length) % edge.length]!;
      return place(heart[0] + (p[0] - heart[0]) * u, heart[1] + (p[1] - heart[1]) * u, height * Math.sqrt(1 - 0.96 * u * u));
    },
    { color: '#ffffff', aux: (u, v) => [u * Math.cos(v * tau), u * Math.sin(v * tau), 1 - u, 0], closeV: true, from: place(heart[0], heart[1], -1) },
  );
};

// ── 鎺、切羽 ──
/** 包着刀身的楔形截面：刀背宽、刃口窄，out 往外多少 */
export const wedge = (key: DualBladeKey, out: number): Oval => {
  const { top, edge, half } = bladeSize(key, 0.6);
  const w = half + out;
  const right: V2[] = [
    [w * 0.62, top + out * 0.9],
    [w * 0.98, top - 0.12],
    [w * 1.05, top - 0.36],
    [w * 0.9, 0],
    [w * 0.62, edge + 0.24],
    [w * 0.4, edge + 0.04],
  ];
  return closedSection([[0, top + out], ...right.map(([x, y]): V2 => [-x, y]), [0, edge - out * 0.8], ...right.slice().reverse()], 120);
};

/** 楔形截面在高度 y 处的半宽（+X 侧）：纹样要贴着这个面 */
const wedgeHalfWidth = (section: Oval, y: number) => {
  let best = 0;
  for (let i = 0; i + 1 < section.length; i++) {
    const [a, b] = [section[i]!.p, section[i + 1]!.p];
    if (a[0] > 0 && b[0] > 0 && (a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) best = Math.max(best, a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
  }
  return best;
};

const buildHabaki = (parts: Parts, key: DualBladeKey) => {
  const { z } = bladeSpecs[key];
  const { gold, paleGold } = palette[key];
  const m = parts.of('gold');
  const { top, edge } = bladeSize(key, 0.6);
  const middle = (top + edge) / 2;
  const halfHeight = (top - edge) / 2;
  // 两层：里层长、外层短一截，前沿各有花样。泪之华是两瓣一尖的花口，閻魔刀是中间挑起的火尖
  const front = (y: number, rise: number) => {
    const t = Math.min(1, Math.abs((y - middle) / halfHeight));
    if (key === 'vergil') return rise * (1 - t) ** 1.7;
    const lobe = Math.abs(Math.sin(t * Math.PI * 1.5 + Math.PI / 2));
    return rise * (0.35 * lobe ** 0.7 + 0.65 * (1 - t) ** 2.2);
  };
  const layer = (out: number, z0: number, end: number, rise: number, color: string, kind: number) => {
    const section = wedge(key, out);
    const total = section[section.length - 1]!.arc;
    // 沿刀长：根部略厚，前端倒圆收进去
    // 锉纹锉到前沿的一道细槽为止，再往前是光边：一直锉到倒圆上，高光会碎成锯齿
    const filed = kind === pattern.file;
    const groove: V2[] = filed ? [[0.0015, 0.84], [-0.012, 0.86], [0.001, 0.88]] : [];
    const rows: V2[] = [[0.012, 0], [0.008, 0.35], [0.004, 0.7], ...groove, [0, 0.93], ...Array.from({ length: 6 }, (_, i): V2 => { const a = ((i + 1) / 6) * (Math.PI / 2); return [-0.035 * (1 - Math.cos(a)), 0.93 + 0.07 * Math.sin(a)]; }), [-out * 0.9, 1.0]];
    m.grid(
      rows.length - 1,
      section.length - 1,
      (u, v): V3 => {
        const [dr, f] = rows[Math.round(u * (rows.length - 1))]!;
        const { p, n } = section[Math.round(v * (section.length - 1))]!;
        return [p[0] + n[0] * dr, p[1] + n[1] * dr, lerp(z0, end + front(p[1], rise), f)];
      },
      { color, closeV: true, aux: (u, v) => { const f = rows[Math.round(u * (rows.length - 1))]![1]; return [v * total, f * (end - z0), 1, filed && f > 0.85 ? pattern.none : kind]; }, from: (_, v) => [0, section[Math.round(v * (section.length - 1))]!.p[1], z0] },
    );
  };
  const start = z.tsuba - 0.03;
  layer(0.045, start, z.habaki - 0.16, 0.16, paleGold, pattern.none);
  layer(0.088, start, z.habaki - 0.52, key === 'vergil' ? 0.24 : 0.2, gold, pattern.file);
  // 两侧的纹样，贴着外层的弧面
  const face = wedge(key, 0.092);
  for (const side of [1, -1] as const) {
    const at = (x: number, y: number, h: number): V3 => [side * (wedgeHalfWidth(face, y) + h), y, x];
    const cz = z.tsuba + (z.habaki - 0.52 - z.tsuba) * 0.52;
    if (key === 'hundredCurses') flower(parts, [cz, middle + 0.16], 0.2, 0.035, at, { color: paleGold, turn: 0, heart: 'gem' });
    else mirror(parts, [cz, middle + 0.14], 0.13, at, paleGold, 0.05);
  }
};

/** 切羽：镡两面各一片薄金垫，边上一圈细齿 */
const buildSeppa = (parts: Parts, key: DualBladeKey) => {
  const { z } = bladeSpecs[key];
  const { gold, paleGold } = palette[key];
  const washer = (z0: number, z1: number, hx: number, hy: number, color: string) => {
    const section = oval(hx, hy, 2.2, 720);
    const loop = section.slice(0, -1).map(({ p, n, arc }): V2 => {
      const tooth = 0.013 * Math.cos(arc * tau * 9);
      return [p[0] + n[0] * tooth, p[1] + n[1] * tooth];
    });
    parts.of('gold').plate(loop, [], z0, z1, { bevel: 0.012, segments: 2, color, crease: 60, pattern: pattern.hammer, bulge: 0.4 });
  };
  washer(z.tsubaHilt - 0.075, z.tsubaHilt - 0.03, 0.5, 0.66, gold);
  washer(z.tsubaHilt - 0.035, z.tsubaHilt + 0.01, 0.55, 0.71, paleGold);
  washer(z.tsuba - 0.01, z.tsuba + 0.035, 0.5, 0.7, paleGold);
};

// ── 柄芯、鲛皮、柄卷 ──
const core = { hx: 0.375, hy: 0.49, power: 2.35 };
const strapHeight = 0.056;
/** 立鼓：柄中间略收腰，两头张开 */
const waist = (key: DualBladeKey, z: number) => {
  const { wrap0, wrap1 } = bladeSpecs[key].z;
  const t = (z - (wrap0 + wrap1) / 2) / ((wrap1 - wrap0) / 2);
  return 0.97 + 0.075 * t * t;
};
const section = oval(core.hx, core.hy, core.power, 360);
const perimeter = section[section.length - 1]!.arc;
/** 柄面上的点：弧长 a（0 = +X 面正中，往刀背那边走为正）、z、离柄芯多高 */
const onCore = (key: DualBladeKey, a: number, z: number, h: number): V3 => {
  const { p, n } = sectionPoint(section, a);
  const k = waist(key, z);
  return [p[0] * k + n[0] * h, p[1] * k + n[1] * h, z];
};

/** 柄卷的走法 */
const wrap = {
  /** 同一面上两个交叉点隔多远（像素） */
  spacing: 0.7,
  /** 交叉处带子的宽、绕过边上时的宽 */
  narrow: 0.25,
  wide: 0.375,
  /** 交叉处走得陡、边上走得平：越大越陡 */
  steep: 3.1,
  overshoot: 0.05,
};
/** 从一个交叉点（0）绕到另一面的交叉点（1），沿 z 走了几成 */
const advance = (t: number) => {
  const x = 2 * t - 1;
  return 0.5 + 0.5 * Math.sign(x) * Math.abs(x) ** wrap.steep + wrap.overshoot * Math.sin(tau * t) * Math.sqrt(1 - Math.abs(x));
};
const strapWidth = (t: number) => lerp(wrap.narrow, wrap.wide, smoothstep(0.02, 0.3, Math.min(t, 1 - t)));
/** +X 面第一个交叉点的 z */
const firstCross = (key: DualBladeKey) => bladeSpecs[key].z.wrap0 + wrap.spacing * 0.25;

/** 菱形窗里：a 弧长（离这一面中线）、z 处离两边的带子还有多远（像素，负 = 在带子底下） */
const windowRoom = (key: DualBladeKey, face: 1 | -1, a: number, z: number) => {
  const t = Math.min(1, Math.abs(a) / (perimeter / 2));
  const origin = firstCross(key) + (face === 1 ? 0 : wrap.spacing / 2);
  const q = (((z - origin) / wrap.spacing) % 1 + 1) % 1;
  const f = advance(t) / 2;
  const slope = (((advance(Math.min(1, t + 0.02)) - advance(Math.max(0, t - 0.02))) / 0.04) * wrap.spacing) / 2 / (perimeter / 2);
  const cos = 1 / Math.sqrt(1 + slope * slope);
  return (Math.min(q - f, 1 - f - q) * wrap.spacing) * cos - strapWidth(t) / 2;
};

const buildGrip = (parts: Parts, key: DualBladeKey) => {
  const { z } = bladeSpecs[key];
  const c = palette[key];
  const [z0, z1] = [z.wrap0 - 0.05, z.wrap1 + 0.05];
  // 柄芯（鲛皮的底）
  parts.of('same').grid(40, 96, (u, v) => onCore(key, v * perimeter, lerp(z0, z1, u), 0), { color: c.sameSeam, closeV: true, aux: (u, v) => [v * perimeter, lerp(z0, z1, u), 0.35, 0], from: (u) => [0, 0, lerp(z0, z1, u)] });

  // 目贯：每面一处，占住一个菱形窗
  const emblems = ([1, -1] as const).map((face) => {
    const origin = firstCross(key) + (face === 1 ? 0 : wrap.spacing / 2) + wrap.spacing / 2;
    const k = Math.round((-2.2 - origin) / wrap.spacing);
    return { face, z: origin + k * wrap.spacing };
  });
  // 鲛皮的粒：六角密排，抖一点，大小不一，中线上隔一段一颗大的
  const step = 0.062;
  const same = parts.of('same');
  const grain = linear(c.same);
  for (const face of [1, -1] as const) {
    const emblem = emblems.find((e) => e.face === face)!;
    let row = 0;
    for (let a = -0.44; a <= 0.44; a += step * 0.866, row++) {
      let i = 0;
      for (let zz = z.wrap0 + (row % 2 ? step / 2 : 0); zz < z.wrap1; zz += step, i++) {
        const seed = row * 131 + i * 7 + (face === 1 ? 0 : 5003);
        const aa = a + (hash(seed) - 0.5) * 0.014;
        const z2 = zz + (hash(seed + 1) - 0.5) * 0.014;
        const inside = windowRoom(key, face, aa, z2);
        if (inside < -0.012) continue;
        if (Math.hypot(aa, z2 - emblem.z) < 0.13) continue;
        // 贴着带子的几粒压小，不从带子边上顶出来
        const r = (0.024 + 0.011 * hash(seed + 2)) * (0.62 + 0.38 * smoothstep(-0.012, 0.03, inside));
        const [cx, cy, cz] = onCore(key, aa + (face === 1 ? 0 : perimeter / 2), z2, 0.002);
        const { n } = sectionPoint(section, aa + (face === 1 ? 0 : perimeter / 2));
        const shade = 0.84 + 0.2 * hash(seed + 3);
        const room = Math.min(1, Math.max(0.35, 0.45 + inside * 7));
        // 半颗扁珠
        same.grid(
          4,
          14,
          (u, v) => {
            const [s, h] = [Math.sin((u * Math.PI) / 2) * r, Math.cos((u * Math.PI) / 2) * r * 0.85];
            const [q, w] = [Math.cos(v * tau) * s, Math.sin(v * tau) * s];
            return [cx + n[0] * h - n[1] * q, cy + n[1] * h + n[0] * q, cz + w];
          },
          { color: () => [grain[0] * shade, grain[1] * shade, grain[2] * shade], aux: [aa, z2, room, 0], closeV: true, from: [cx - n[0], cy - n[1], cz] },
        );
      }
    }
  }
  for (const { face, z: at } of emblems) {
    const place = (x: number, y: number, h: number) => onCore(key, y + (face === 1 ? 0 : perimeter / 2), at + x, h);
    if (key === 'hundredCurses') flower(parts, [0, 0], 0.215, 0.085, place, { color: c.paleGold, turn: 0, heart: 'gem' });
    else {
      // 火尖朝镡：刀竖起来时火往上窜
      const raised = (x: number, y: number, h: number) => place(x, y, h + 0.03);
      mirror(parts, [-0.075, 0], 0.092, raised, c.paleGold, 0.06);
      flameJewel(parts, [-0.075, 0], 0.087, 0, raised, { side: 2, from: 1.15, reach: 0.265, width: 0.05, height: 0.034, colors: [c.gold, c.paleGold] });
    }
  }

  // 两股带子：t 每走 1 就从一个交叉点绕半圈到另一面的交叉点
  const from = -2;
  const to = Math.ceil(((z.wrap1 - firstCross(key)) / wrap.spacing) * 2) + 2;
  const perTurn = 44;
  const silk = parts.of('silk');
  const cord = linear(c.cord);
  const seam = linear(c.cordDark);
  for (const strand of [1, -1] as const) {
    const middle = (t: number): V2 => {
      const k = Math.floor(t);
      const f = t - k;
      return [strand * t * (perimeter / 2), firstCross(key) + (k + advance(f)) * (wrap.spacing / 2)];
    };
    const n = (to - from) * perTurn;
    // 只留落在柄卷范围里的一段
    const inside = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n).filter((t) => {
      const [, zz] = middle(t);
      return zz > z.wrap0 - 0.2 && zz < z.wrap1 + 0.2;
    });
    const at = (u: number) => inside[Math.round(u * (inside.length - 1))]!;
    const runs = [0];
    for (let i = 1; i < inside.length; i++) {
      const [p, q] = [middle(inside[i - 1]!), middle(inside[i]!)];
      runs.push(runs[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1]));
    }
    const across = (v: number) => -Math.cos(v * Math.PI);
    const shape = (t: number, b: number) => {
      const e = 0.004;
      const [p, q] = [middle(t - e), middle(t + e)];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [ta, tz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      const [a, zz] = middle(t);
      const k = Math.round(t);
      const f = t - Math.floor(t);
      const w = strapWidth(f) / 2;
      const away = Math.abs(t - k) * (perimeter / 2);
      // 交叉处轮着压：同一面上一个交叉点这股在上、下一个那股在上
      const over = (((Math.floor(k / 2) % 2) + 2) % 2 === 0) === (strand === 1);
      const bump = 1 - smoothstep(0.08, 0.36, away);
      const ends = smoothstep(0, 0.22, Math.min(zz - z.wrap0, z.wrap1 - zz));
      const lift = (over ? 0.98 * strapHeight * bump : -0.12 * strapHeight * bump) * ends;
      const thick = strapHeight * (over ? 1 + 0.22 * bump : 1 - 0.1 * bump);
      // 截面：两边圆、中间平，靠交叉处中间折起一道脊
      const dome = (1 - Math.abs(b) ** 5) ** 0.6;
      const h = lift * dome ** 0.3 + thick * dome * (1 + 0.16 * bump * (1 - Math.abs(b))) - 0.008;
      const zc = zz + ta * b * w * strand;
      return { a: a - tz * b * w * strand, z: Math.min(z.wrap1 + 0.04, Math.max(z.wrap0 - 0.04, zc)), h, over, bump };
    };
    silk.grid(
      inside.length - 1,
      16,
      (u, v) => {
        const s = shape(at(u), across(v));
        return onCore(key, s.a, s.z, s.h);
      },
      {
        color: (u, v) => {
          const b = Math.abs(across(v));
          const s = shape(at(u), across(v));
          const k = 0.72 * smoothstep(0.72, 1, b) + (s.over ? 0 : 0.35 * s.bump);
          return [lerp(cord[0], seam[0], k), lerp(cord[1], seam[1], k), lerp(cord[2], seam[2], k)];
        },
        aux: (u, v) => {
          const b = across(v);
          const s = shape(at(u), b);
          return [runs[Math.round(u * (inside.length - 1))]!, b, (1 - 0.6 * smoothstep(0.7, 1, Math.abs(b))) * (s.over ? 1 : 1 - 0.45 * s.bump), pattern.braidFlat];
        },
        from: (u, v) => {
          const s = shape(at(u), across(v));
          return onCore(key, s.a, s.z, s.h - 0.3);
        },
      },
    );
  }
};

// ── 缘、柄头 ──
const buildFuchi = (parts: Parts, key: DualBladeKey) => {
  const { z } = bladeSpecs[key];
  const c = palette[key];
  const k = waist(key, z.wrap1);
  const base = oval(core.hx * k, core.hy * k, core.power, 160);
  const [z0, z1] = [z.wrap1 - 0.03, z.fuchi + 0.01];
  parts.of('dark').collar(base, bandProfile(z0 + 0.05, z1 - 0.04, 0.095, 0.02, 0.12), { color: c.dark, pattern: pattern.nanako });
  parts.of('gold').collar(base, beadProfile(z0 + 0.04, 0.036, 0.075), { color: c.gold, pattern: pattern.rope });
  parts.of('gold').collar(base, bandProfile(z1 - 0.075, z1, 0.125, 0.025), { color: c.gold });
  // 两侧的金纹
  for (const face of [1, -1] as const) {
    const place = (x: number, y: number, h: number): V3 => {
      const { p, n } = sectionPoint(base, y + (face === 1 ? 0 : base[base.length - 1]!.arc / 2));
      return [p[0] + n[0] * (0.1 + h), p[1] + n[1] * (0.1 + h), (z0 + z1) / 2 - 0.01 + x];
    };
    if (key === 'hundredCurses') {
      flower(parts, [0, 0], 0.13, 0.035, place, { color: c.paleGold, turn: Math.PI / 2, n: [18, 8] });
      // 两边各一枝往外伸的藤，挂三滴泪
      for (const dir of [1, -1])
        for (const [i, d] of [0.2, 0.32, 0.43].entries())
          parts.of('gold').leaf((t) => [0.075 * (t - 0.5) * (i % 2 ? 1 : -1), dir * (d + 0.09 * t)], (t) => 0.034 * Math.sin(Math.PI * t ** 0.7) ** 0.9, (_, a) => 0.03 * Math.sqrt(1 - a * a), place, { color: c.gold, aux: (_, v) => [0, 0, 0.4 + 0.6 * Math.sin(Math.PI * v), 0], n: [12, 6] });
    } else {
      for (const dir of [1, -1])
        for (const [i, d] of [0.02, 0.14, 0.26, 0.38].entries()) flame(parts, [-0.13, dir * d], dir * 0.5, 0.25 - 0.02 * i, 0.04, dir * 0.8, 0.035, place, i % 2 ? c.gold : c.paleGold, [14, 6]);
    }
  }
};

const buildKashira = (parts: Parts, key: DualBladeKey) => {
  const { z } = bladeSpecs[key];
  const c = palette[key];
  const k = waist(key, z.wrap0);
  const base = oval(core.hx * k, core.hy * k, core.power, 160);
  const [end, start] = [z.kashira, z.wrap0 + 0.05];
  const body = key === 'hundredCurses' ? 'gold' : 'dark';
  const bodyColor = key === 'hundredCurses' ? c.gold : c.iron;
  // 帽身：端面微鼓，肩上一圈大圆角
  const round = 0.2;
  const out = 0.085;
  const shoulder = arcPoints(out - round, end + round, round, -90, 0, 14);
  parts.of(body).collar(base, [[out - round - 0.06, end - 0.004], ...shoulder, [out + 0.006, (end + start) / 2 - 0.04], [out, start - 0.16]], { color: bodyColor, pattern: pattern.hammer });
  parts.of(body).plate(ovalLoop(base, out - round - 0.055), [], end - 0.004, end + 0.1, { color: bodyColor, pattern: pattern.hammer, bulge: 0.06 });
  parts.of('gold').collar(base, bandProfile(start - 0.17, start - 0.05, 0.118, 0.03), { color: c.gold });
  parts.of('gold').collar(base, beadProfile(start - 0.03, 0.034, 0.07), { color: c.paleGold, pattern: pattern.rope });
  if (body === 'dark') parts.of('gold').collar(base, beadProfile(end + round + 0.02, 0.02, out - 0.006), { color: c.gold });
  // 端面那块平板的边上压一道细金线
  parts.of('gold').tube(ovalLoop(base, out - round - 0.055).filter((_, i) => i % 4 === 0).map(([x, y]): V3 => [x, y, end - 0.004]), 0.013, { color: c.paleGold, closed: true, sides: 10, steps: 200 });
  // 端面的纹
  const cap = onFace(end - 0.004, -1);
  if (key === 'hundredCurses') flower(parts, [0, 0.05], 0.2, 0.05, cap, { color: c.paleGold, heart: 'gem' });
  else {
    mirror(parts, [0, -0.085], 0.11, cap, c.paleGold, 0.05);
    flameJewel(parts, [0, -0.085], 0.102, Math.PI / 2, cap, { side: 4, reach: 0.25, width: 0.05, height: 0.033, colors: [c.gold, c.paleGold] });
  }
  // 两侧的纹：泪之华是一朵半开的花和两滴泪，閻魔刀是一排火舌
  for (const face of [1, -1] as const) {
    const place = (x: number, y: number, h: number): V3 => {
      const { p, n } = sectionPoint(base, y + (face === 1 ? 0 : base[base.length - 1]!.arc / 2));
      return [p[0] + n[0] * (out + h), p[1] + n[1] * (out + h), (end + start) / 2 - 0.05 + x];
    };
    if (key === 'hundredCurses') {
      // 正中一朵花，两边各一滴泪，散几粒小珠
      flower(parts, [0.02, 0], 0.155, 0.04, place, { color: c.paleGold, turn: 0, heart: 'gem' });
      for (const dir of [1, -1]) {
        tearWire(parts, [0.02, dir * 0.275], (-dir * Math.PI) / 2, 0.19, 0.12, 0.015, place, c.paleGold);
        for (const [x, y, r] of [[0.02, 0.295, 0.024], [0.13, 0.2, 0.018], [-0.09, 0.2, 0.018], [0.02, 0.42, 0.02]] as const) parts.of('gold').bead(place(x, dir * y, 0.006), r, { color: c.paleGold, n: [8, 14] });
      }
    } else for (const [i, d] of [-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].entries()) flame(parts, [0.13, d], Math.PI, 0.27 - 0.03 * Math.abs(i - 2.5), 0.045, d < 0 ? 0.7 : -0.7, 0.04, place, i % 2 ? c.paleGold : c.gold, [16, 6]);
  }
  // 挂绳的环
  parts.of('gold').tube(Array.from({ length: 16 }, (_, i): V3 => [0.085 * Math.cos((i / 16) * tau), charmAt(key)[1] + 0.03, end - 0.03 + 0.085 * Math.sin((i / 16) * tau)]), 0.024, { color: c.paleGold, closed: true, steps: 40, sides: 10 });
};

/** 柄头挂绳的地方（出鞘坐标） */
export const charmAt = (key: DualBladeKey): V3 => [0, -0.3, bladeSpecs[key].z.kashira - 0.09];

export const buildHilt = (parts: Parts, key: DualBladeKey) => {
  buildGrip(parts, key);
  buildFuchi(parts, key);
  buildKashira(parts, key);
  buildSeppa(parts, key);
  buildHabaki(parts, key);
};
