// 雪阵：天上展开的六角雪花大阵，全是方块；四圈一圈套一圈反着转，每拍转一格、转完定住。冰枪从阵心落下来，比山还粗。
// 图样按六角对称在格子上算一次，每圈一批实例，展开时从阵心往外一块块翻上来。S21a 看展开和落下，S21b 冰枪已经插在山里，IceCracks 沿表面爬开。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse, beatsAt } from '../手书/节拍.ts';
import { add, Blocks, planeOf, unitOf } from './散块.tsx';
import { icicleMatrix } from './冰锥.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';

type SigilCell = { x: number; y: number; d: number; tile: number; tall: number; glow: number };
const third = Math.PI / 3;

/** 点折到 0～30° 的一瓣里：along 沿瓣轴，off 离瓣轴（都 ≥ 0） */
const fold = (x: number, y: number): [number, number] => {
  const a = Math.atan2(y, x), d = Math.hypot(x, y), t = Math.abs(((a % third) + third * 1.5) % third - third / 2);
  return [d * Math.cos(t), d * Math.sin(t)];
};
/** 离折线段多远 */
const segment = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const [vx, vy] = [bx - ax, by - ay], t = clamp01(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy));
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
};

/** 四圈各自的图样（半径按 1 写）：返回 [在不在, 高几格, 料, 亮]。阵心留着让冰枪出来的六角洞 */
const rings: readonly { from: number; to: number; turn: number; lift: number; pick: (a: number, o: number, d: number) => { tall: number; tile: number; glow: number } | null }[] = [
  {
    // 阵心：六角框加六根短芒
    from: 0.13, to: 0.34, turn: 1, lift: 0,
    pick: (a, o) => {
      if (Math.abs(a - 0.165) < 0.022) return { tall: 3, tile: tiles.blue, glow: 0.9 };
      if (o < 0.022 && a < 0.33) return { tall: 3, tile: tiles.snow, glow: 0.7 };
      if (segment(a, o, 0.23, 0, 0.29, 0.075) < 0.017) return { tall: 2, tile: tiles.packed, glow: 0.6 };
      if (Math.abs(a - 0.225) < 0.012) return { tall: 1, tile: tiles.deep, glow: 0.5 };
      return null;
    },
  },
  {
    // 主枝：六根粗芒，两侧成对的斜枝，越往外越短
    from: 0.34, to: 0.80, turn: -1, lift: -3,
    pick: (a, o) => {
      if (o < 0.026 - a * 0.012) return { tall: 3, tile: tiles.snow, glow: 0.75 };
      for (const [at, long] of [[0.40, 0.20], [0.52, 0.17], [0.64, 0.11]] as const) if (segment(a, o, at, 0, at + long * 0.55, long) < 0.017) return { tall: 2, tile: tiles.packed, glow: 0.65 };
      if (a > 0.70 && a + o * 1.3 < 0.80 && o < 0.075) return { tall: 2, tile: tiles.ice, glow: 0.7 };
      return null;
    },
  },
  {
    // 暗纹框：两道六角线夹着一圈符
    from: 0.60, to: 0.93, turn: 1, lift: -6,
    pick: (a, o, d) => {
      if (Math.abs(a - 0.785) < 0.013) return { tall: 2, tile: tiles.deep, glow: 0.85 };
      if (Math.abs(a - 0.86) < 0.013) return { tall: 2, tile: tiles.deep, glow: 0.85 };
      if (a > 0.785 && a < 0.86 && Math.floor(o * 34) % 3 === 0 && hash2(Math.floor(o * 34), 2) > 0.2) return { tall: 1, tile: tiles.blue, glow: 0.8 };
      return d > 0.9 ? null : null;
    },
  },
  {
    // 外圈：正圆的框、十二颗尖
    from: 0.86, to: 1.14, turn: -1, lift: -2,
    pick: (a, o, d) => {
      const t = Math.atan2(o, a);
      if (Math.abs(d - 0.945) < 0.020) return { tall: 2, tile: tiles.packed, glow: 0.6 };
      if (d > 0.945 && d < 1.13) {
        const near = Math.min(t, third / 2 - t) * d;
        if (near < (1.13 - d) * (t < third / 4 ? 0.34 : 0.2)) return { tall: 2, tile: tiles.snow, glow: 0.7 };
      }
      return null;
    },
  },
];

export type SnowSigilProps = {
  at: V3;
  film: number;
  /** 展开 0～1 */
  open: number;
  /** 阵面朝哪（法线），默认水平 */
  normal?: V3;
  /** 半径（米） */
  radius?: number;
  /** 一格多大（米） */
  unit?: number;
  /** 亮多少：1 是平时，光被冰枪收走时往下掉 */
  power?: number;
  id?: number;
};
export const SnowSigil: React.FC<SnowSigilProps> = ({ at, film, open, normal = [0, 0, 1], radius = 60, unit = 1.25, power = 1, id = 10 }) => {
  const layers = useMemo(
    () =>
      rings.map((ring) => {
        const n = Math.ceil((radius * ring.to) / unit), cells: SigilCell[] = [];
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
          const x = (i + 0.5) * unit, y = (j + 0.5) * unit, d = Math.hypot(x, y) / radius;
          if (d < ring.from || d > ring.to) continue;
          const [a, o] = fold(x / radius, y / radius), hit = ring.pick(a, o, d);
          if (!hit) continue;
          const h = hash2(i, j, 4);
          cells.push({ x, y, d, tile: h > 0.88 ? tiles.frost : hit.tile, tall: hit.tall * (h > 0.7 ? 1.35 : 1), glow: hit.glow });
        }
        return cells;
      }),
    [radius, unit],
  );
  const [u, w] = planeOf(unitOf(normal)), beats = beatsAt(film), whole = Math.floor(beats);
  // 每拍转三十度，拍点上甩过去就定住
  const turned = whole + easeOutCubic(clamp01((beats - whole) / 0.45));
  const flash = beatPulse(film, 4);
  return (
    <group position={at} rotation={new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...w), new THREE.Vector3(...unitOf(normal))))}>
      {layers.map((cells, i) => {
        const ring = rings[i]!;
        return (
          <group key={i} position={[0, 0, ring.lift * unit]} rotation={[0, 0, ring.turn * rad(30) * turned + (1 - easeOutCubic(open)) * ring.turn * 2.4]}>
            <Blocks
              max={cells.length}
              id={id + (i % 2)}
              weight={0.8}
              reach={6}
              unit={unit}
              shadow={false}
              draw={(pen) => {
                for (const c of cells) {
                  const k = clamp01((open * 1.25 - c.d * 0.95) / 0.22);
                  if (k <= 0) continue;
                  const up = easeOutCubic(k);
                  // 从阵面外翻上来，落进自己的格
                  pen.box([c.x, c.y, (1 - up) * -14 * unit], [unit * up, unit * up, unit * c.tall * up], { tile: c.tile, glow: c.glow * (1.45 + 1.0 * flash) * power + (1 - up) * 0.8, tall: Math.max(1, c.tall) });
                }
              }}
            />
          </group>
        );
      })}
    </group>
  );
};

const lanceUnit = 2;
/** 冰枪：六棱柱身，棱上起脊、面上有斜着绕的槽，枪尖一格格收；尖在原点、身子往 −z。两米一格 */
const makeLance = () => {
  const long = 108, wide = 9, head = 46, n = wide * 2 + 7, c = (n - 1) / 2;
  const v = makeVoxels(n, n, long, [(-n / 2) * lanceUnit, (-n / 2) * lanceUnit, -long * lanceUnit], lanceUnit);
  for (let k = 0; k < long; k++) {
    const fromTip = long - 1 - k, w = fromTip < head ? wide * (fromTip / head) ** 0.94 + 0.4 : wide * (1 - 0.10 * smoothstep(head, long, fromTip));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [x, y] = [i - c, j - c], [along, off] = fold(x, y), d = Math.hypot(x, y);
      // 六个面平、六条棱往外突一格半
      const edge = Math.abs(off / Math.max(d, 0.01) - Math.sin(third / 2)) < 0.12;
      const step = hash2(i, j, 31) * 1.5, groove = Math.sin(Math.atan2(y, x) * 3 + k * 0.17) > 0.72;
      const limit = w + (edge ? 1.6 : 0) - (groove && fromTip > head * 0.7 ? 1.3 : 0) - (fromTip < head ? step * 0.5 : 0);
      if (along > limit) continue;
      const band = hash2(Math.floor((k + step * 8) / 9), i * 5 + j * 11, 8);
      putTile(v, i, j, k, edge ? (band > 0.3 ? tiles.snow : tiles.frost) : groove ? (band > 0.5 ? tiles.deep : tiles.blue) : band > 0.72 ? tiles.blue : band > 0.36 ? tiles.packed : tiles.ice);
    }
  }
  return voxelGeometry(v, { spin: false, seed: 6, glow: (i, j, k) => 0.35 + 0.45 * smoothstep(0.55, 1, k / long) + 0.3 * (1 - clamp01(Math.hypot(i - c, j - c) / wide)) });
};
let lance: THREE.BufferGeometry | null = null;

export type IceLanceProps = {
  /** 枪尖在哪 */
  tip: V3;
  /** 往哪个方向扎，默认朝下 */
  dir?: V3;
  /** 1 = 二百一十六米长、四十米粗，枪尖九十米 */
  scale?: number;
  glow?: number;
  roll?: number;
  id?: number;
};
export const IceLance: React.FC<IceLanceProps> = ({ tip, dir = [0, 0, -1], scale = 1, glow = 0.1, roll = 12, id = 12 }) => (
  <Blocks max={1} geometry={(lance ??= makeLance())} id={id} weight={1} reach={8} unit={lanceUnit * scale} draw={(pen) => pen.placed(icicleMatrix(tip, dir, scale, roll), { tile: tiles.snow, glow })} />
);

export type IceCracksProps = {
  /** 表面上的点：a 绕一圈的角度（弧度），d 离伤口多远（米）。表面长什么样只有调用方知道 */
  place: (a: number, d: number) => V3;
  /** 爬开 0～1 */
  grow: number;
  /** 爬多远（米） */
  reach?: number;
  count?: number;
  /** 缝里透出来的光有多亮；0 就是普通的冰 */
  glow?: number;
  unit?: number;
  /** 从多大的角度范围里长出来（弧度），默认一整圈 */
  span?: readonly [number, number];
  seed?: number;
  id?: number;
};
/** 冰裂纹：从伤口沿表面往外劈开的一道道折线，走着走着分叉，根上粗、梢上细 */
export const IceCracks: React.FC<IceCracksProps> = ({ place, grow, reach = 90, count = 11, glow = 0.9, unit = 2, span = [0, Math.PI * 2], seed = 12, id = 14 }) => {
  const cells = useMemo(() => {
    const r = mulberry32(seed), out: { p: V3; when: number; size: number; core: boolean }[] = [], seen = new Set<string>();
    const run = (a0: number, d0: number, long: number, depth: number) => {
      let [a, d, slant] = [a0, d0, (r() - 0.5) * 0.9];
      while (d < d0 + long) {
        // 走一截直的再猛地折一下
        if (r() > 0.80) slant = (r() - 0.5) * 2.2;
        d += unit * 0.55;
        a += (slant * unit * 0.55) / Math.max(18, d + 14);
        const k = d / reach, p = place(a, d).map((x) => (Math.floor(x / unit) + 0.5) * unit) as V3, key = p.join();
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ p, when: k, size: unit * (depth === 0 ? 1.34 - 0.24 * k : 1.12), core: depth === 0 || r() > 0.5 });
        }
        if (depth < 2 && r() > 0.93) run(a, d, (d0 + long - d) * 0.55, depth + 1);
      }
    };
    for (let i = 0; i < count; i++) run(span[0] + ((i + 0.5 + (r() - 0.5) * 0.7) / count) * (span[1] - span[0]), 0, reach * (0.55 + 0.45 * r()), 0);
    return out;
  }, [place, reach, count, unit, seed, span[0], span[1]]);
  return (
    <Blocks
      max={cells.length}
      id={id}
      weight={0.6}
      unit={unit}
      shadow={false}
      draw={(pen) => {
        for (const c of cells) {
          const k = clamp01((grow - c.when) / 0.05);
          if (k > 0) pen.box(add(c.p, [0, 0, 0]), c.size * k, { tile: c.core ? tiles.blue : tiles.frost, glow: glow * (c.core ? 1 : 0.4) + (1 - k) * 0.8 });
        }
      }}
    />
  );
};
