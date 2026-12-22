// 雪阵：天上展开的六角雪花大阵，全是方块。整张在一个平面上、当一整块匀速慢转，从阵心往外一格格亮出来。冰枪从阵心落下来，比山还粗。
// 阵面要和画面平行（normal 给镜头的反方向），投影出来才是正圆。分圈错开深浅、各转各的、一拍甩一格，看着是整张在扭（用户 12-22「魔法阵居然也扭曲变形，感觉有点诡异」）。
// S21a 看展开和落下，S21b 冰枪已经插在山里，IceCracks 沿表面爬开。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { realSec } from '../演出/节拍.ts';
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

/** 四圈各自的图样（半径按 1 写）：高几格、料、亮。两圈叠着的地方算里面那圈的。阵心留着让冰枪出来的六角洞 */
const rings: readonly { from: number; to: number; pick: (a: number, o: number, d: number) => { tall: number; tile: number; glow: number } | null }[] = [
  {
    // 阵心：六角框加六根短芒
    from: 0.13, to: 0.34,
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
    from: 0.34, to: 0.80,
    pick: (a, o) => {
      if (o < 0.026 - a * 0.012) return { tall: 3, tile: tiles.snow, glow: 0.75 };
      for (const [at, long] of [[0.40, 0.20], [0.52, 0.17], [0.64, 0.11]] as const) if (segment(a, o, at, 0, at + long * 0.55, long) < 0.017) return { tall: 2, tile: tiles.packed, glow: 0.65 };
      if (a > 0.70 && a + o * 1.3 < 0.80 && o < 0.075) return { tall: 2, tile: tiles.ice, glow: 0.7 };
      return null;
    },
  },
  {
    // 暗纹框：两道六角线夹着一圈符
    from: 0.60, to: 0.93,
    pick: (a, o) => {
      if (Math.abs(a - 0.785) < 0.013) return { tall: 2, tile: tiles.deep, glow: 0.85 };
      if (Math.abs(a - 0.86) < 0.013) return { tall: 2, tile: tiles.deep, glow: 0.85 };
      if (a > 0.785 && a < 0.86 && Math.floor(o * 34) % 3 === 0 && hash2(Math.floor(o * 34), 2) > 0.2) return { tall: 1, tile: tiles.blue, glow: 0.8 };
      return null;
    },
  },
  {
    // 外圈：正圆的框、十二颗尖
    from: 0.86, to: 1.14,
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
  /** 整张每秒转几度 */
  spin?: number;
  id?: number;
};
export const SnowSigil: React.FC<SnowSigilProps> = ({ at, film, open, normal = [0, 0, 1], radius = 60, unit = 1.25, power = 1, spin = 9, id = 10 }) => {
  const cells = useMemo(() => {
    const n = Math.ceil((radius * 1.14) / unit), list: SigilCell[] = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i + 0.5) * unit, y = (j + 0.5) * unit, d = Math.hypot(x, y) / radius, [a, o] = fold(x / radius, y / radius);
      const hit = rings.reduce<ReturnType<(typeof rings)[number]['pick']>>((found, ring) => found ?? (d < ring.from || d > ring.to ? null : ring.pick(a, o, d)), null);
      if (!hit) continue;
      const h = hash2(i, j, 4);
      list.push({ x, y, d, tile: h > 0.88 ? tiles.frost : hit.tile, tall: hit.tall * (h > 0.7 ? 1.35 : 1), glow: hit.glow });
    }
    return list;
  }, [radius, unit]);
  const facing = unitOf(normal), [u, w] = planeOf(facing), breathe = 1.75 + 0.25 * Math.sin(film * 3.1);
  return (
    <group position={at} rotation={new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...w), new THREE.Vector3(...facing)))}>
      <group rotation={[0, 0, rad(spin * realSec(film))]}>
        <Blocks
          max={cells.length}
          id={id}
          weight={0.8}
          reach={6}
          unit={unit}
          shadow={false}
          still
          draw={(pen) => {
            for (const c of cells) {
              // 从阵心往外一圈圈长出来，格子就在自己的位置上长大，不从别处飞过来
              const up = smoothstep(0, 1, (open * 1.42 - c.d) / 0.28);
              if (up > 0.02) pen.box([c.x, c.y, 0], [unit * up, unit * up, unit * c.tall * up], { tile: c.tile, glow: c.glow * breathe * power + 1.2 * up * (1 - up), tall: Math.max(1, c.tall) });
            }
          }}
        />
      </group>
    </group>
  );
};

const lanceUnit = 2, lanceLong = 108;
/** 冰枪：六棱柱身，棱上起脊、面上有斜着绕的槽，枪尖一格格收；尖在原点、身子往 −z。两米一格 */
const makeLance = () => {
  const long = lanceLong, wide = 9, head = 46, n = wide * 2 + 7, c = (n - 1) / 2;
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
let lance: { shape: THREE.BufferGeometry; /** 从尾数起第几排从第几个顶点序号画起 */ rows: number[] } | null = null;
const lanceParts = () => {
  if (lance) return lance;
  const shape = makeLance(), at = shape.getAttribute('position'), rows: number[] = [];
  for (let q = 0; q < at.count / 4; q++) rows[Math.round(Math.min(at.getZ(q * 4), at.getZ(q * 4 + 1), at.getZ(q * 4 + 2)) / lanceUnit) + lanceLong] ??= q * 6;
  return (lance = { shape, rows });
};

export type IceLanceProps = {
  /** 枪尖在哪 */
  tip: V3;
  /** 往哪个方向扎，默认朝下 */
  dir?: V3;
  /** 1 = 二百一十六米长、四十米粗，枪尖九十米 */
  scale?: number;
  glow?: number;
  roll?: number;
  /** 从枪尖往回露出来几米，后面的不画；不给就是整根 */
  shown?: number;
  /** 真 = 不跟着山摆（还在半空的） */
  still?: boolean;
  id?: number;
};
export const IceLance: React.FC<IceLanceProps> = ({ tip, dir = [0, 0, -1], scale = 1, glow = 0.1, roll = 12, shown = Infinity, still = false, id = 12 }) => {
  const { shape, rows } = lanceParts(), hidden = Math.max(0, lanceLong - Math.ceil(shown / (lanceUnit * scale)));
  return <Blocks max={1} geometry={shape} from={rows[Math.min(hidden, lanceLong - 1)] ?? 0} id={id} weight={1} reach={8} unit={lanceUnit * scale} still={still} draw={(pen) => pen.placed(icicleMatrix(tip, dir, scale, roll), { tile: tiles.snow, glow })} />;
};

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
