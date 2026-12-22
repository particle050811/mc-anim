// 双刀的鞘：鞘口中心在原点、沿 +Z，和刀身同一段圆弧（坐标见 刀位.ts）。朝外的那面是 −X（佩在左腰时），栗形、下绪的结、坠子都在这一侧。
// 泪之华：夜紫的漆，鞘口那头撒金粉、往鞘尾淡成黑，高莳绘的花枝和飘下去的花瓣，鞘口金箍上吊一块星空方牌。
// 閻魔刀：黑漆透蓝，鞘口那头一截刻棱，两道责金，鞘尾窜起一圈掐金丝的蓝珐琅火舌，吊一面净玻璃镜。
import { lerp, smoothstep } from '@engine/core/数学.ts';
import { sheathLength, type DualBladeKey } from './刀位.ts';
import { pattern } from './刀材质.ts';
import { bladeFrame } from './刀身造型.ts';
import { enamelFlame, flame, flameJewel, flower, mirror, palette, tearWire, wedge, type Parts } from './柄造型.ts';
import { arcPoints, bandProfile, beadProfile, hash, linear, openAtEdge, oval, ovalLoop, sectionPoint, spline, tau, type V2, type V3 } from './造型.ts';

const mouth = { hx: 0.47, hy: 0.76, power: 2.25 };
/** 鞘尾收到鞘口的几成 */
const taper = 0.84;
const section = oval(mouth.hx, mouth.hy, mouth.power, 360);
const perimeter = section[section.length - 1]!.arc;
const lacquerColor: Record<DualBladeKey, readonly [string, string]> = { hundredCurses: ['#34145f', '#0c0719'], vergil: ['#0d1a36', '#060a14'] };

/** 沿鞘的几处位置（站位，像素） */
const layout = { koiguchi: 0.78, ringBand: 1.62, kurigata: 3.55, bow: 4.95 };
const ribs = { from: 2.2, to: 7.3, spacing: 0.17 };

const scaleAt = (key: DualBladeKey, s: number) => 1 + (taper - 1) * Math.min(1, Math.max(0, s / sheathLength(key))) ** 1.15;
/** 鞘面上的点（没弯之前）：弧长 a（0 = +X 面正中，±perimeter/2 = −X 面正中），站位 s，离漆面多高 */
const onSaya = (key: DualBladeKey, a: number, s: number, h: number): V3 => {
  const { p, n } = sectionPoint(section, a);
  const k = scaleAt(key, s);
  return [p[0] * k + n[0] * h, p[1] * k + n[1] * h, s];
};
/** 贴在 face 那一面上的平面坐标：x 沿鞘（往鞘尾），y 沿弧（往刀背），h 高 */
const onSide = (key: DualBladeKey, face: 1 | -1, s0 = 0) => (x: number, y: number, h: number): V3 => onSaya(key, face === 1 ? y : perimeter / 2 - y, s0 + x, h);

const buildBody = (parts: Parts, key: DualBladeKey) => {
  const length = sheathLength(key);
  const [near, far] = lacquerColor[key].map(linear) as [V3, V3];
  const ribbed = key === 'vergil';
  const rows = ribbed ? 760 : 240;
  const at = (u: number) => lerp(0.02, length - 0.3, u);
  // 刻棱：一道道圆背的箍，凹下去的地方积着暗
  const rib = (s: number) => (ribbed && s > ribs.from && s < ribs.to ? Math.abs(Math.sin((Math.PI * (s - ribs.from)) / ribs.spacing)) ** 0.55 : 1);
  parts.of('lacquer').grid(
    rows,
    120,
    (u, v) => onSaya(key, v * perimeter, at(u), 0.03 * (rib(at(u)) - 1)),
    {
      color: (u) => {
        const k = smoothstep(0.12, 0.78, u);
        return [lerp(near[0], far[0], k), lerp(near[1], far[1], k), lerp(near[2], far[2], k)];
      },
      closeV: true,
      aux: (u, v) => [at(u), v * perimeter, 0.3 + 0.7 * rib(at(u)), 0],
      from: (u) => [0, 0, at(u)],
    },
  );
};

/** 按比例缩过的截面（箍、金具用） */
const sectionAt = (key: DualBladeKey, s: number, count = 160) => {
  const k = scaleAt(key, s);
  return oval(mouth.hx * k, mouth.hy * k, mouth.power, count);
};

const buildMouth = (parts: Parts, key: DualBladeKey) => {
  const c = palette[key];
  const base = sectionAt(key, 0.3);
  const end = layout.koiguchi;
  const slot = ovalLoop(wedge(key, 0.1));
  // 口面：金的，中间开着包住鎺的缝，缝里是黑的
  parts.of('gold').plate(ovalLoop(base, 0.075), [slot], 0, 0.1, { bevel: 0.03, segments: 4, color: c.gold, pattern: pattern.hammer, bulge: 0.12 });
  parts.of('dark').plate(ovalLoop(base, -0.02), [], 0.62, 0.66, { color: '#050507', ao: 0 });
  const wall = wedge(key, 0.1);
  parts.of('dark').grid(2, wall.length - 1, (u, v) => { const { p } = wall[Math.round(v * (wall.length - 1))]!; return [p[0], p[1], 0.04 + u * 0.6]; }, { color: '#0b0a10', closeV: true, aux: [0, 0, 0.05, 0], from: (_, v) => { const { p, n } = wall[Math.round(v * (wall.length - 1))]!; return [p[0] + n[0], p[1] + n[1], 0.3]; } });
  parts.of('dark').collar(base, bandProfile(0.09, end - 0.06, 0.075, 0.02, 0.05), { color: c.dark, pattern: pattern.nanako });
  parts.of('gold').collar(base, beadProfile(0.1, 0.038, 0.07), { color: c.paleGold, pattern: pattern.rope });
  parts.of('gold').collar(base, bandProfile(end - 0.12, end, 0.105, 0.03), { color: c.gold });
  parts.of('gold').collar(base, beadProfile(end - 0.15, 0.024, 0.085), { color: c.paleGold, pattern: pattern.beads });
  for (const face of [1, -1] as const) {
    const place = (x: number, y: number, h: number): V3 => {
      const { p, n } = sectionPoint(base, (face === 1 ? y : base[base.length - 1]!.arc / 2 - y));
      return [p[0] + n[0] * (0.08 + h), p[1] + n[1] * (0.08 + h), 0.37 + x];
    };
    if (key === 'hundredCurses') {
      flower(parts, [0, 0], 0.2, 0.04, place, { color: c.paleGold, heart: 'gem', n: [20, 9] });
      for (const dir of [1, -1]) {
        tearWire(parts, [0, dir * 0.35], (-dir * Math.PI) / 2, 0.24, 0.16, 0.018, place, c.paleGold);
        for (const [y, r] of [[0.375, 0.03], [0.54, 0.024], [0.66, 0.018]] as const) parts.of('gold').bead(place(0, dir * y, 0.006), r, { color: c.paleGold, n: [8, 14] });
      }
    } else for (let i = 0; i < 9; i++) flame(parts, [-0.17, (i - 4) * 0.15], (i - 4) * 0.12, 0.34 - 0.018 * Math.abs(i - 4), 0.052, i < 4 ? -0.9 : 0.9, 0.04, place, i % 2 ? c.gold : c.paleGold, [18, 6]);
  }
};

/** 责金：一道细金箍 */
const goldBand = (parts: Parts, key: DualBladeKey, s: number, width: number) => {
  const c = palette[key];
  const base = sectionAt(key, s);
  parts.of('gold').collar(base, bandProfile(s - width / 2, s + width / 2, 0.055, 0.02), { color: c.gold });
  for (const z of [s - width / 2, s + width / 2]) parts.of('gold').collar(base, beadProfile(z, 0.022, 0.012), { color: c.paleGold, pattern: pattern.rope });
};

/** 吊坠子的环在鞘面外多远 */
const ringLift = 0.15;
const buildRing = (parts: Parts, key: DualBladeKey) => {
  const c = palette[key];
  goldBand(parts, key, layout.ringBand, 0.3);
  const place = onSide(key, -1, layout.ringBand);
  // 一朵小座子，伸出一个环
  if (key === 'hundredCurses') flower(parts, [0, 0], 0.17, 0.05, (x, y, h) => place(x, y, 0.055 + h), { color: c.paleGold, n: [18, 8] });
  else mirror(parts, [0, 0], 0.12, (x, y, h) => place(x, y, 0.05 + h), c.paleGold, 0.05);
  parts.of('gold').tube(Array.from({ length: 16 }, (_, i): V3 => place(0.075 * Math.cos((i / 16) * tau), 0, ringLift + 0.02 + 0.075 * Math.sin((i / 16) * tau))), 0.022, { color: c.paleGold, closed: true, steps: 40, sides: 10 });
};

/** 栗形和下绪：鞘侧一个穿绳的钮，绳在鞘上绕几圈，正面打一个蝴蝶结 */
const sageoColor: Record<DualBladeKey, string> = { hundredCurses: '#b79be8', vergil: '#2f6ad2' };
const buildSageo = (parts: Parts, key: DualBladeKey) => {
  const c = palette[key];
  const color = sageoColor[key];
  const silk = parts.of('silk');
  const knob = onSide(key, -1, layout.kurigata);
  // 栗形：一颗卧着的椭圆钮，底下一圈金座，绳从它两侧的金眼里穿出来，背上贴一枚小金饰
  const dome = (x: number, y: number) => 0.02 + 0.27 * (1 - Math.min(1, (x / 0.44) ** 2 + (y / 0.2) ** 2)) ** 0.375;
  parts.of('dark').grid(18, 56, (u, v) => { const r = Math.sin((u * Math.PI) / 2); const [x, y] = [0.44 * r * Math.cos(v * tau), 0.2 * r * Math.sin(v * tau)]; return knob(x, y, dome(x, y)); }, { color: c.dark, closeV: true, aux: (u, v) => [0.44 * u * Math.cos(v * tau), 0.2 * u * Math.sin(v * tau), 1, pattern.none], from: knob(0, 0, -0.4) });
  parts.of('gold').tube(Array.from({ length: 32 }, (_, i): V3 => knob(0.46 * Math.cos((i / 32) * tau), 0.22 * Math.sin((i / 32) * tau), 0.025)), 0.032, { color: c.gold, closed: true, steps: 90, sides: 10, pattern: pattern.rope });
  for (const dir of [1, -1]) parts.of('gold').tube(Array.from({ length: 16 }, (_, i): V3 => knob(0.095 * Math.cos((i / 16) * tau), dir * (0.17 - 0.025 * Math.sin((i / 16) * tau)), 0.13 + 0.075 * Math.sin((i / 16) * tau))), 0.022, { color: c.paleGold, closed: true, steps: 40, sides: 8 });
  if (key === 'hundredCurses') flower(parts, [0, 0], 0.13, 0.03, (x, y, h) => knob(x, y, dome(x, y) + 0.004 + h), { color: c.paleGold, turn: 0, n: [18, 8] });
  else for (const [x, y, size] of [[0.2, 0.045, 0.3], [0.24, -0.005, 0.42], [0.2, -0.055, 0.28]] as const) flame(parts, [x, y], Math.PI + 0.12, size, 0.036, -0.5, 0.022, (px, py, h) => knob(px, py, dome(px, py) + 0.004 + h), c.paleGold, [26, 8]);

  // 绕圈的绳：每圈是一条闭合的扁绳
  const loopAt = (s: number, r = 0.055) => silk.tube(Array.from({ length: 40 }, (_, i): V3 => onSaya(key, (i / 40) * perimeter, s, r * 0.55)), r, { color, closed: true, sides: 16, steps: 240, pattern: pattern.braidRound });
  for (const s of [2.62, 2.74, 2.86]) loopAt(s);
  for (const s of [-0.18, -0.06, 0.06, 0.18]) loopAt(layout.bow + s);
  // 从栗形的眼里穿过去、连到两边绕圈的绳
  for (const dir of [1, -1]) silk.tube([knob(0, dir * 0.02, 0.13), knob(0.02, dir * 0.24, 0.13), knob(0.35, dir * 0.36, 0.08), knob(0.9, dir * 0.3, 0.06), knob(layout.bow - layout.kurigata - 0.15, dir * 0.16, 0.1)], 0.05, { color, sides: 16, steps: 90, pattern: pattern.braidRound });
  for (const dir of [1, -1]) silk.tube([knob(-0.02, dir * 0.2, 0.13), knob(-0.3, dir * 0.33, 0.07), knob(-0.58, dir * 0.41, 0.045), knob(-0.8, dir * 0.43, 0.0)], 0.05, { color, sides: 16, steps: 60, pattern: pattern.braidRound });

  // 蝴蝶结：两边各两圈大小不一的环，正中一个金座压住
  const bow = onSide(key, -1, layout.bow);
  for (const dir of [1, -1])
    for (const [size, tilt, h] of [[1, 0.1, 0.17], [0.74, -0.14, 0.13]] as const) {
      const ring: V2[] = [[0, 0.02], [0.24, 0.2], [0.55, 0.3], [0.84, 0.23], [0.92, 0.0], [0.78, -0.2], [0.5, -0.24], [0.22, -0.12], [0, -0.02]];
      silk.tube(ring.map(([x, y], i): V3 => bow(dir * x * size, (y + tilt * x) * size, h - 0.05 * Math.sin((i / 8) * Math.PI) + (i > 4 ? 0.02 : 0))), 0.055, { color, sides: 16, steps: 130, pattern: pattern.braidRound });
    }
  for (const x of [-0.07, 0, 0.07]) silk.tube(arcPoints(0, 0.1, 0.17, -20, 200, 10).map(([y, h]): V3 => bow(x, y, h * 0.9)), 0.045, { color, sides: 16, steps: 40, pattern: pattern.braidRound });
  if (key === 'hundredCurses') flower(parts, [0, 0], 0.2, 0.06, (x, y, h) => bow(x, y, 0.27 + h), { color: c.paleGold, heart: 'gem', turn: 0, n: [20, 9] });
  else mirror(parts, [0, 0], 0.15, (x, y, h) => bow(x, y, 0.26 + h), c.paleGold, 0.07);
};

const buildKojiri = (parts: Parts, key: DualBladeKey) => {
  const c = palette[key];
  const length = sheathLength(key);
  const start = length - 1.55;
  const base = sectionAt(key, length - 0.8, 200);
  const total = base[base.length - 1]!.arc;
  const around = openAtEdge(base);
  // 前沿的花样：泪之华是连着的花瓣口，閻魔刀是一圈火尖
  const lip = (arc: number) => {
    const t = (arc / total) * (key === 'hundredCurses' ? 6 : 8);
    const x = t - Math.floor(t);
    return key === 'hundredCurses' ? 0.24 * Math.sin(Math.PI * x) ** 0.6 : 0.42 * (1 - Math.abs(2 * x - 1)) ** 1.5;
  };
  const out = 0.07;
  const round = 0.24;
  const rows: V2[] = [[0, 0], [out, 0.0], [out + 0.012, 0.03], [out + 0.004, 0.12], [out, 0.5], [out + 0.01, 0.8], ...arcPoints(0, 0, 1, 0, 90, 12).map(([x, y]): V2 => [out - round + round * x, 1 + (round * y) / 1.31])];
  const shell = key === 'hundredCurses' ? 'gold' : 'dark';
  const color = key === 'hundredCurses' ? c.gold : c.iron;
  parts.of(shell).grid(
    rows.length - 1,
    base.length - 1,
    (u, v): V3 => {
      const [r, f] = rows[Math.round(u * (rows.length - 1))]!;
      const { p, n, arc } = around[Math.round(v * (base.length - 1))]!;
      return [p[0] + n[0] * r, p[1] + n[1] * r, lerp(start - lip(arc), length - round, Math.min(1, f)) + Math.max(0, f - 1) * 1.31];
    },
    {
      color,
      closeV: true,
      // 花纹的坐标跟着真的位置走。按行数给的话前沿高低不平的地方格子是斜的，两个三角的坡度对不上，高光里会出一排梳齿
      aux: (u, v) => {
        const [, f] = rows[Math.round(u * (rows.length - 1))]!;
        const { arc } = around[Math.round(v * (base.length - 1))]!;
        return [arc, lerp(-lip(arc), 1.31, Math.min(1, f)) + Math.max(0, f - 1) * 1.31, 1, pattern.hammer];
      },
      from: () => [0, 0, length - 0.9],
    },
  );
  parts.of(shell).plate(ovalLoop(base, out - round + 0.002), [], length - 0.1, length, { color, pattern: pattern.hammer, bulge: 0.35 });
  if (key === 'vergil') {
    // 黑铁的帽身上再包一圈金的火口
    parts.of('gold').grid(
      6,
      base.length - 1,
      (u, v): V3 => {
        const { p, n, arc } = around[Math.round(v * (base.length - 1))]!;
        const r = out + 0.012 + 0.01 * Math.sin(Math.PI * u);
        return [p[0] + n[0] * r, p[1] + n[1] * r, lerp(start - lip(arc), start + 0.24, u)];
      },
      { color: c.gold, closeV: true, aux: (u, v) => { const { arc } = around[Math.round(v * (base.length - 1))]!; return [arc, lerp(-lip(arc), 0.24, u), 1, pattern.hammer]; }, from: () => [0, 0, start] },
    );
    parts.of('gold').collar(base, beadProfile(start + 0.25, 0.028, out + 0.004), { color: c.paleGold, pattern: pattern.rope });
  }
  // 沿前沿一道金线
  parts.of('gold').tube(base.filter((_, i) => i % 2 === 0 && i < base.length - 1).map(({ p, n, arc }): V3 => [p[0] + n[0] * (out + 0.004), p[1] + n[1] * (out + 0.004), start - lip(arc) + 0.012]), 0.026, { color: c.paleGold, closed: true, sides: 10, steps: 420 });
  parts.of('gold').collar(base, bandProfile(length - 0.52, length - 0.38, out + 0.035, 0.02), { color: c.paleGold });
  for (const face of [1, -1] as const) {
    const place = (x: number, y: number, h: number): V3 => {
      const { p, n } = sectionPoint(base, face === 1 ? y : total / 2 - y);
      return [p[0] + n[0] * (out + h), p[1] + n[1] * (out + h), length - 1.0 + x];
    };
    if (key === 'hundredCurses') {
      flower(parts, [0, 0], 0.27, 0.05, place, { color: c.paleGold, heart: 'gem', turn: 0 });
      for (const dir of [1, -1]) {
        tearWire(parts, [0, dir * 0.44], (-dir * Math.PI) / 2, 0.26, 0.17, 0.019, place, c.paleGold);
        for (const [y, r] of [[0.465, 0.034], [0.64, 0.025]] as const) parts.of('gold').bead(place(0, dir * y, 0.006), r, { color: c.paleGold, n: [8, 14] });
      }
    } else {
      mirror(parts, [0.27, 0], 0.15, place, c.paleGold, 0.07);
      flameJewel(parts, [0.27, 0], 0.138, Math.PI, place, { side: 4, reach: 0.33, width: 0.07, height: 0.04, colors: [c.gold, c.paleGold], n: [26, 8] });
    }
  }
};

/** 高莳绘：贴着漆面鼓起薄薄一层，泪之华是金花枝，閻魔刀是蓝珐琅的火舌 */
const buildMakie = (parts: Parts, key: DualBladeKey) => {
  const c = palette[key];
  const length = sheathLength(key);
  for (const face of [1, -1] as const) {
    const place = onSide(key, face);
    if (key === 'hundredCurses') {
      // 花枝从下绪那边伸出来，开三大两小五朵，越往鞘尾越散，剩下花瓣和泪滴飘着
      const branch = spline([[6.03, -0.47], [7.0, -0.2], [8.0, 0.14], [9.1, 0.02], [10.2, -0.2], [11.4, -0.02], [12.7, 0.2]]);
      parts.of('gold').leaf(branch, (t) => 0.024 * (1 - 0.65 * t), (_, a) => 0.02 * Math.sqrt(1 - a * a), place, { color: c.gold, n: [160, 5] });
      for (const [t, dir, size] of [[0.1, -1, 0.75], [0.22, 1, 0.8], [0.36, -1, 0.6], [0.5, 1, 0.55], [0.63, -1, 0.7], [0.77, 1, 0.5], [0.88, -1, 0.42]] as const) {
        const p = branch(t);
        flame(parts, p, dir * 0.85, size, 0.02, dir * 0.8, 0.018, place, c.gold, [26, 5]);
        const tipAt: V2 = [p[0] + size * 0.62, p[1] + dir * size * 0.72];
        parts.of('gold').bead(place(tipAt[0], tipAt[1], 0.006), [0.03, 0.03, 0.03], { color: c.paleGold, n: [6, 10] });
      }
      for (const [x, y, r, turn] of [[7.05, 0.12, 0.42, 0.3], [8.55, -0.24, 0.36, 0.9], [9.75, 0.2, 0.33, 0.1], [11.2, -0.24, 0.24, 0.6], [12.75, 0.16, 0.2, 0.2]] as const) flower(parts, [x, y], r, 0.03, place, { color: c.paleGold, turn, heart: r > 0.3 ? 'gem' : 'gold', n: [20, 8] });
      for (let i = 0; i < 26; i++) {
        const seed = i * 17 + (face === 1 ? 0 : 900);
        const x = 12.2 + 6.0 * ((i + 0.6 * hash(seed)) / 26);
        const y = (hash(seed + 1) - 0.5) * 1.05;
        const a = hash(seed + 2) * tau;
        const size = 0.09 + 0.08 * hash(seed + 3) * (1 - (i / 26) * 0.4);
        parts.of('gold').leaf(
          (t) => [x + Math.cos(a) * size * 2 * (t - 0.5) - Math.sin(a) * size * 0.3 * Math.sin(Math.PI * t), y + Math.sin(a) * size * 2 * (t - 0.5) + Math.cos(a) * size * 0.3 * Math.sin(Math.PI * t)],
          (t) => size * 0.56 * Math.sin(Math.PI * t ** 0.66) ** 0.85,
          (t, b) => 0.02 * Math.sqrt(1 - b * b) * (0.65 + 0.35 * Math.min(1, Math.abs(b) * 4)) * (0.5 + 0.5 * Math.sin(Math.PI * t)),
          place,
          { color: i % 3 ? c.paleGold : c.gold, n: [14, 6] },
        );
      }
    } else {
      // 业火从鞘尾的火口往鞘口窜：八条蓝珐琅的火舌被同一阵风吹着，走势一样、长短不一，根上正好一条挨一条，不会互相缠。前面再压一排短的金火
      const [root, spacing] = [length - 1.5, perimeter * taper / 16];
      const sway = (x: number) => 0.21 * Math.sin(1.7 * x + 0.3) * smoothstep(0, 1.5, x);
      const tongues = [1.3, 2.2, 1.6, 3.0, 3.9, 2.4, 3.2, 1.8];
      for (const [i, long] of tongues.entries()) {
        const y0 = (i - 3.5) * spacing;
        const path = (t: number): V2 => [root - t * long, y0 + sway(t * long) + 0.06 * t ** 3];
        enamelFlame(parts, path, spacing * 0.66, 0.03, place, { gold: c.paleGold, wire: 0.015, seed: i * 0.61, n: [52, 10] });
      }
      const front = (x: number, y: number, h: number) => place(x, y, h + 0.03);
      for (let i = 0; i < 8; i++) flame(parts, [root + 0.05, (i - 3) * spacing - 0.12], Math.PI + 0.12, 0.62 + 0.3 * hash(i * 9 + (face === 1 ? 1 : 77)), 0.075, -0.75, 0.04, front, i % 2 ? c.gold : c.paleGold, [28, 8]);
      for (let i = 0; i < 16; i++) {
        const seed = i * 23 + (face === 1 ? 5 : 700);
        const r = 0.014 + 0.018 * hash(seed);
        // 飞出去的火星，隔两颗有一颗是蓝的
        const at = place(length - 4.6 - 5.4 * hash(seed + 1) ** 1.4, (hash(seed + 2) - 0.5) * 1.05, 0.002);
        if (i % 3) parts.of('gold').bead(at, [r, r, r], { color: c.paleGold, n: [5, 9] });
        else parts.of('gem').bead(at, [r * 1.3, r * 1.3, r * 1.3], { color: '#ffffff', aux: [0, 0, 1, 3], n: [8, 12] });
      }
    }
  }
};

/** 坠子、下绪的绳头挂在哪（鞘坐标，弯过以后），和那里鞘面朝外的方向 */
export const sheathHangPoints = (key: DualBladeKey): { charm: V3; tails: V3; out: V3 } => {
  const bend = bladeFrame(key, 0);
  const hangAt = (s: number, h: number) => bend(onSide(key, -1, s)(0, 0, h), [-1, 0, 0])[0];
  return { charm: hangAt(layout.ringBand, ringLift + 0.05), tails: hangAt(layout.bow, 0.2), out: [-1, 0, 0] };
};

export const buildSheath = (parts: Parts, key: DualBladeKey) => {
  parts.within(bladeFrame(key, 0), () => {
    buildBody(parts, key);
    buildMouth(parts, key);
    buildRing(parts, key);
    buildSageo(parts, key);
    if (key === 'vergil') goldBand(parts, key, ribs.to + 0.12, 0.22);
    goldBand(parts, key, 6.05 - (key === 'vergil' ? 4 : 0), 0.16);
    buildKojiri(parts, key);
    buildMakie(parts, key);
  });
};
