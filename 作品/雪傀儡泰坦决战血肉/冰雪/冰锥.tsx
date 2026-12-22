// 方块冰锥：三十米上下长，从根到尖一格格收细，收到一格；几根细冰棱贴着锥面顺着长，根部挂霜。环在泰坦身边的和扎在山上的是同一批。
// 一根是一整块体素网格（尖在原点、身子往 −z 伸），几种样子各建一次，悬着、扎着、从地里刺出来都只摆矩阵。
// 用法：IceRing 绕着一个中心悬一圈、尖朝目标、能后缩蓄力；IceHits 扎在一组「位置加方向」上，根部炸冰花、往外爬霜；IceRows 从地里一排排刺出来。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { sway } from '../手书/摆动.ts';
import { add, Blocks, planeOf, unitOf } from './散块.tsx';
import { makeVoxels, putTile, tiles, voxelGeometry } from './体素.ts';

/** 冰锥的料比世界的方块小一号：一格 0.65 米，收细的台阶才够密 */
export const icicleUnit = 0.65;
/** long 是几格长，wide 是根部半宽几格：长宽比不低于 6 */
export type IcicleShape = { long: number; wide: number; seed: number };
/** 一根冰锥（尖在原点，身子往 −z）。根最粗，一条条冰柱长短不齐地往尖上收，收到一格；几根细冰棱贴着锥面顺着长，根部断口参差、挂霜 */
export const icicleGeometry = ({ long, wide, seed }: IcicleShape) => {
  const r = mulberry32(seed);
  const half = Math.ceil(wide) + 4, n = half * 2 + 1, c = half, rootAt = 3;
  const v = makeVoxels(n, n, long + rootAt + 1, [(-half - 0.5) * icicleUnit, (-half - 0.5) * icicleUnit, (-long - rootAt) * icicleUnit], icicleUnit);
  // 锥心偏开半格不到，四边的条就不在同一处收，台阶一格一格错开
  const lean = r() * Math.PI * 2, [ox, oy] = [Math.cos(lean) * 0.32, Math.sin(lean) * 0.32];
  const offAt = (i: number, j: number) => {
    const [a, b] = [Math.abs(i - c - ox), Math.abs(j - c - oy)];
    return Math.max(a, b) * 0.62 + Math.hypot(a, b) * 0.38;
  };
  const near = offAt(c, c), taper = wide + 0.75 - near;
  /** 离轴 off 的那条伸到离根几格。收得比直线略快：半截就细了一半多，斜着看、扎进去一截也还读得成锥 */
  const curve = 0.82;
  const endOf = (off: number) => long * (1 - Math.max(0, (off - near) / taper) ** curve);
  const stripe = (i: number, j: number, k: number) => {
    const rooty = k / long, h = hash2(i * 3 + 1, j * 5 + 2, seed), band = hash2(Math.floor((k + h * 17) / 11), i * 7 + j * 13, seed + 1);
    if (rooty < 0.05 + 0.10 * h) return h > 0.4 ? tiles.frost : tiles.snow;
    if (rooty < 0.20 && band > 0.74) return tiles.frost;
    return band > 0.70 ? tiles.blue : band > 0.36 ? tiles.packed : tiles.ice;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const off = offAt(i, j);
    if (off > wide + 0.35) continue;
    const end = endOf(off) - (off > near ? hash2(i, j, seed + 7) * 1.2 : 0);
    // 根端收成钝圆的断口，不留一把长短不齐的条
    const root = Math.round(((off - near) / taper) ** 2 * 3.4 - rootAt + hash2(i, j, seed + 3));
    for (let k = root; k < end; k++) putTile(v, i, j, k + rootAt, stripe(i, j, k));
  }
  // 冰棱：一格粗，贴着锥面走，走到一半多断掉
  const ribs = 4;
  for (let s = 0; s < ribs; s++) {
    const angle = lean + ((s + 0.2 + 0.6 * r()) / ribs) * Math.PI * 2, from = Math.floor(long * (0.10 + 0.16 * r())), to = from + long * (0.26 + 0.30 * r());
    for (let k = from; k < to; k++) {
      const surface = near + taper * Math.max(0, 1 - k / long) ** (1 / curve);
      const reachOut = surface + 0.55 - Math.max(0, k - to + 5) * 0.12;
      putTile(v, Math.round(c + ox + Math.cos(angle) * reachOut), Math.round(c + oy + Math.sin(angle) * reachOut), k + rootAt, s % 2 ? tiles.ice : tiles.packed);
    }
  }
  return voxelGeometry(v, {
    spin: false,
    seed,
    // 尖和芯透光多，根上被霜盖住
    glow: (i, j, k) => 0.20 + 0.60 * smoothstep(0.35, 1, (k - rootAt) / long) + 0.22 * (1 - clamp01(offAt(i, j) / wide)),
  });
};

/** 几种长短粗细（格）：27～36 米长，四到六米粗 */
export const icicleShapes: readonly IcicleShape[] = [
  { long: 56, wide: 4.1, seed: 11 },
  { long: 50, wide: 3.8, seed: 29 },
  { long: 45, wide: 3.4, seed: 43 },
  { long: 52, wide: 3.4, seed: 57 },
  { long: 42, wide: 3, seed: 71 },
];
/** 第 i 种有多长（米） */
export const icicleLength = (i: number) => icicleShapes[i]!.long * icicleUnit;
const built = new Map<number, THREE.BufferGeometry>();
const shapeGeometry = (i: number) => {
  let g = built.get(i);
  if (!g) built.set(i, (g = icicleGeometry(icicleShapes[i]!)));
  return g;
};

const zAxis = new THREE.Vector3(0, 0, 1);
/** 尖落在 tip、朝 dir 的摆法。roll 绕自己的轴转（度） */
export const icicleMatrix = (tip: V3, dir: V3, scale: number, roll = 0, out = new THREE.Matrix4()) => {
  const q = new THREE.Quaternion().setFromUnitVectors(zAxis, new THREE.Vector3(...dir).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(zAxis, rad(roll)));
  return out.compose(new THREE.Vector3(...tip), q, new THREE.Vector3(scale, scale, scale));
};

export type IciclePlace = { shape: number; tip: V3; dir: V3; scale: number; roll?: number; /** 这一根自己再多亮多少 */ glow?: number };
/** 一批冰锥：同一种样子合进一个 InstancedMesh。glow 0～1 是额外透出的光 */
export const Icicles: React.FC<{ places: readonly IciclePlace[]; glow?: number; id?: number; reach?: number; shadow?: boolean }> = ({ places, glow = 0, id = 20, reach = 6, shadow = true }) => {
  const m = new THREE.Matrix4();
  // 根数会随时间变：按 32 一档留位子，网格不逐帧重建
  const max = Math.ceil((places.length + 1) / 32) * 32;
  return icicleShapes.map((_, shape) => (
    <Blocks
      key={shape}
      max={max}
      geometry={shapeGeometry(shape)}
      id={id}
      weight={1}
      reach={reach}
      unit={1.5}
      shadow={shadow}
      draw={(pen) => {
        for (const p of places) if (p.shape === shape && p.scale > 1e-3) pen.placed(icicleMatrix(p.tip, p.dir, p.scale, p.roll, m), { tile: tiles.snow, glow: glow + (p.glow ?? 0) });
      }}
    />
  ));
};

/**
 * 环阵的队形（舞台坐标，以泰坦胸口为原点、镜头在 −y 一侧；forward 顺着目标方向，单位是 radius）：
 * 背后五根一道弧，中间领头、上下依次落后；头顶两根压阵；镜头这边的只放在脚下和左右两头，近大远小，不挡脸和胸口。
 */
const formation: readonly { forward: number; side: number; up: number; shape: number; scale: number }[] = [
  { forward: 0.66, side: 0.60, up: 0.06, shape: 0, scale: 1.1 },
  { forward: 0.46, side: 0.76, up: 0.42, shape: 3, scale: 1.05 },
  { forward: 0.48, side: 0.70, up: -0.32, shape: 1, scale: 1.05 },
  { forward: 0.14, side: 0.70, up: 0.76, shape: 1, scale: 1 },
  { forward: 0.16, side: 0.82, up: -0.60, shape: 2, scale: 1 },
  { forward: 0.34, side: 0.05, up: 0.88, shape: 0, scale: 1 },
  { forward: -0.22, side: -0.30, up: 0.80, shape: 3, scale: 0.95 },
  { forward: -0.62, side: 0.42, up: 0.50, shape: 4, scale: 1 },
  { forward: -0.70, side: 0.50, up: 0.12, shape: 2, scale: 1 },
  { forward: -0.62, side: 0.42, up: -0.26, shape: 4, scale: 1 },
  { forward: 0.92, side: -0.26, up: -0.52, shape: 0, scale: 1 },
  { forward: 0.30, side: -0.84, up: -0.72, shape: 1, scale: 1 },
  { forward: -1.00, side: -0.60, up: 0.26, shape: 3, scale: 1 },
  { forward: -0.98, side: -0.78, up: -0.42, shape: 1, scale: 1 },
];

/** 冲过头再弹回来的弹出，0 → 1 */
const pop = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);

export type IceRingProps = {
  /** 悬在谁周围（泰坦胸口） */
  center: V3;
  /** 尖朝哪一点 */
  aim: V3;
  /** 全片秒，起伏跟着拍子 */
  film: number;
  /** 队形多大（米） */
  radius?: number;
  /** 一齐后缩 0～1（冲过头可以略超），越缩越亮 */
  pull?: number;
  /** 开始凝冰以后几秒：一根接一根从根往尖长出来，长成那一下闪一闪。不给就是早就都在 */
  sec?: number;
  /** 每根隔几秒 */
  gap?: number;
  /** 松手以后几秒，负的是还没松：一根跟一根朝目标射出去，第一根和最后一根差三帧 */
  loose?: number;
  id?: number;
};
/** 凝成的先后：背后领头那根先，头顶、脚下、两头跟上，不按左右顺序走 */
const order = [0, 5, 2, 7, 4, 9, 1, 11, 6, 3, 8, 10, 13, 12] as const;
/** 一圈十四根悬着的冰锥，尖都朝 aim。各长各的、各晃各的，只有 pull 那一下是一齐的 */
export const IceRing: React.FC<IceRingProps> = ({ center, aim, film, radius = 34, pull = 0, sec = 9, gap = 0.032, loose = -1, id }) => {
  const axis = unitOf(add(aim, center, -1));
  // 队形只在水平面里跟着目标转，仰角留给每根自己
  const flat = unitOf([axis[0], axis[1], 0]), side: V3 = [-flat[1], flat[0], 0];
  const places = formation.map((p, i): IciclePlace => {
    const bob = 0.7 * Math.sin(film * (1.7 + 1.5 * hash2(i, 1)) + hash2(i, 5) * 6.28), born = sec - order[i]! * gap, k = pop(born / 0.15), out = radius;
    const long = icicleLength(p.shape) * p.scale;
    const middle = add(add(add(center, flat, p.forward * out), side, p.side * out), [0, 0, 1], p.up * out + bob);
    // 大家基本平行，只朝目标略微收拢
    const dir = unitOf(add(axis, unitOf(add(aim, middle, -1)), 0.35));
    const flown = Math.max(0, loose - order[i]! * 0.0038), shot = 340 * flown + 2400 * flown * flown;
    // 从根上长出来：根不动，尖往前伸
    return { shape: p.shape, tip: add(middle, dir, long * (k - 0.5) - pull * (15 + 7 * hash2(i, 2)) + shot), dir, scale: p.scale * k, roll: hash2(i, 3) * 360, glow: born > 0 ? 1.9 * Math.exp(-born * 9) : 0 };
  });
  // 不投影：影子落在泰坦身上会把白身子切花
  return <Icicles places={places} glow={Math.max(0, pull) * 1.5} shadow={false} reach={1.2} {...(id ? { id } : {})} />;
};

export type IceHit = {
  /** 扎进去的那一点（表面上） */
  at: V3;
  /** 往哪个方向扎 */
  dir: V3;
  /** 那里的表面朝外的方向；不给就当正对着来的方向 */
  normal?: V3;
  shape?: number;
  scale?: number;
  /** 比整批晚几秒 */
  delay?: number;
};
export type IceHitsProps = {
  hits: readonly IceHit[];
  /** 扎上以后几秒；负的是还在飞 */
  sec: number;
  /** 再往里进一截 0～1（S19a 第 2 拍） */
  push?: number;
  /** 霜从伤口爬开多少 0～1 */
  frost?: number;
  /** 霜爬多远（米） */
  frostReach?: number;
  /** 把一点挪到表面上（给了霜才严丝合缝地贴着台阶）；不给就贴着切平面 */
  snap?: (p: V3) => V3;
  /** 霜的一格多大（米），跟着被扎的东西的方块来 */
  unit?: number;
  film: number;
  /** 不画扎进去的那根，只要伤口边的冰刺和霜（冰枪的豁口用） */
  bare?: boolean;
  id?: number;
};
/** 扎满：和环阵同一批冰锥，尖扎进去一截，根部炸开一圈短冰刺，霜从伤口一格格往外爬 */
export const IceHits: React.FC<IceHitsProps> = ({ hits, sec, push = 0, frost = 1, frostReach = 13, snap, unit = 2, film, bare = false, id = 20 }) => {
  const blooms = useMemo(
    () =>
      hits.map((hit, h) => {
        const r = mulberry32(h * 97 + 13), n = unitOf(hit.normal ?? [-hit.dir[0], -hit.dir[1], -hit.dir[2]]), [u, w] = planeOf(n);
        const turn = r() * 6.28, count = 7 + Math.floor(r() * 3);
        const spikes = Array.from({ length: count }, (_, i) => {
          const a = turn + ((i + 0.5 * r()) / count) * Math.PI * 2, open = 0.62 + 0.55 * r();
          const dir = unitOf(add(add([n[0] * Math.cos(open), n[1] * Math.cos(open), n[2] * Math.cos(open)], u, Math.sin(open) * Math.cos(a)), w, Math.sin(open) * Math.sin(a)));
          return { dir, shape: 2 + (i % 3), scale: (0.20 + 0.22 * r() ** 1.5) * (hit.scale ?? 1), out: 1.2 + r() * 1.4, late: r() * 0.09, roll: r() * 360 };
        });
        // 霜：七八条枝子往外爬，枝子上再分叉，中间一团是满的
        const cells: { p: V3; when: number; tile: number; size: number }[] = [];
        const seen = new Set<string>();
        const drop = (a: number, b: number, when: number, thick: number) => {
          const flat = add(add(hit.at, u, a), w, b), q = snap ? snap(flat) : flat;
          const p = q.map((x) => (Math.floor(x / unit) + 0.5) * unit) as V3, key = p.join();
          if (seen.has(key)) return;
          seen.add(key);
          const v = hash2(Math.round(p[0] * 3), Math.round(p[1] * 5), Math.round(p[2] * 7));
          cells.push({ p, when, tile: v > 0.74 ? tiles.packed : v > 0.55 ? tiles.ice : v > 0.30 ? tiles.frost : tiles.snow, size: unit * (1.06 + 0.16 * thick * v) });
        };
        const step = unit * 0.7, inner = frostReach * 0.30;
        for (let b = -inner; b <= inner; b += step) for (let a = -inner; a <= inner; a += step) if (Math.hypot(a, b) < inner * (0.7 + 0.5 * r())) drop(a, b, Math.hypot(a, b) / frostReach * 0.8, 1);
        const crawl = (a0: number, b0: number, heading: number, from: number, long: number, depth: number) => {
          let [a, b, t] = [a0, b0, heading];
          for (let d = 0; d < long; d += step) {
            a += Math.cos(t) * step;
            b += Math.sin(t) * step;
            t += (r() - 0.5) * 0.75;
            const when = from + d / frostReach * 0.9;
            drop(a, b, when, 1);
            if (d < long * 0.55) drop(a - Math.sin(t) * step, b + Math.cos(t) * step, when, 0.5);
            if (depth < 2 && r() > 0.80) crawl(a, b, t + (r() > 0.5 ? 0.9 : -0.9), when, (long - d) * 0.6, depth + 1);
          }
        };
        const arms = 7;
        for (let i = 0; i < arms; i++) crawl(0, 0, turn + (i / arms) * 6.28 + r() * 0.5, 0, frostReach * (0.6 + 0.5 * r()), 0);
        return { spikes, cells };
      }),
    [hits, frostReach, unit, snap],
  );
  const places: IciclePlace[] = [];
  hits.forEach((hit, h) => {
    const t = sec - (hit.delay ?? 0), dir = unitOf(hit.dir), shape = hit.shape ?? h % icicleShapes.length, scale = hit.scale ?? 1;
    const long = icicleLength(shape) * scale;
    // 飞着的一秒两百米；扎上以后颤几下
    const shiver = t < 0 ? 0 : Math.exp(-t * 9) * Math.sin(t * 60) * 0.9;
    const depth = t < 0 ? t * 200 : long * (0.05 + 0.15 * push) + shiver;
    if (!bare) places.push({ shape, tip: add(hit.at, dir, depth), dir, scale, roll: h * 77 });
    for (const s of blooms[h]!.spikes) {
      const grow = pop((t - 0.03 - s.late) / 0.16) * (1 + 0.10 * push);
      if (grow <= 0) continue;
      const size = icicleLength(s.shape) * s.scale;
      places.push({ shape: s.shape, tip: add(add(hit.at, s.dir, size * grow - size * 0.12), s.dir, s.out * 0.4), dir: s.dir, scale: s.scale, roll: s.roll });
    }
  });
  const total = blooms.reduce((n, b) => n + b.cells.length, 0);
  return (
    <>
      <Icicles places={places} glow={0.4 * Math.exp(-Math.max(0, sec) * 5)} id={id} />
      <Blocks
        max={Math.max(1, total)}
        id={id + 1}
        weight={0.7}
        unit={unit}
        draw={(pen) => {
          hits.forEach((hit, h) => {
            const t = sec - (hit.delay ?? 0);
            if (t < 0) return;
            const pulse = 0.25 + 0.2 * Math.max(0, sway(film, { flip: h % 2 === 0 }));
            for (const c of blooms[h]!.cells) {
              const k = pop((frost - c.when) / 0.10);
              if (k > 0) pen.box(c.p, c.size * Math.min(1.05, k), { tile: c.tile, glow: pulse });
            }
          });
        }}
      />
    </>
  );
};

export type IceRowsProps = {
  /** 从哪里往哪里刺过去（地面上） */
  from: V3;
  to: V3;
  /** 几秒前开始的 */
  sec: number;
  /** 刺过去的速度（米每秒） */
  speed?: number;
  /** 这一带多宽（米） */
  width?: number;
  /** 每排隔多远（米） */
  gap?: number;
  /** 头、尾那几排多大 */
  sizes?: readonly [number, number];
  ground?: (x: number, y: number) => number;
  seed?: number;
  id?: number;
};
/** 地刺：一排接一排从地里刺出来，越往前越高，都朝前倾 */
export const IceRows: React.FC<IceRowsProps> = ({ from, to, sec, speed = 160, width = 22, gap = 7, sizes = [0.35, 0.95], ground, seed = 9, id = 21 }) => {
  const spikes = useMemo(() => {
    const r = mulberry32(seed), way = add(to, from, -1), long = Math.hypot(...way), ahead = unitOf(way), side: V3 = unitOf([-ahead[1], ahead[0], 0]);
    const list: { root: V3; dir: V3; shape: number; scale: number; when: number; roll: number }[] = [];
    for (let d = 0; d <= long; d += gap) {
      const k = d / long, across = 3 + Math.round((width / 8) * (0.5 + 0.5 * k));
      for (let i = 0; i < across; i++) {
        const o = ((i + 0.5) / across - 0.5) * width * (0.45 + 0.55 * k) + (r() - 0.5) * 3, p = add(add(from, ahead, d + (r() - 0.5) * gap * 0.8), side, o);
        const mid = 1 - Math.abs(i + 0.5 - across / 2) / across;
        const scale = (sizes[0] + (sizes[1] - sizes[0]) * k) * (0.55 + 0.5 * mid + 0.25 * r());
        list.push({ root: [p[0], p[1], ground ? ground(p[0], p[1]) : p[2]], dir: unitOf(add(add([0, 0, 1], ahead, 0.42 + 0.3 * r()), side, (o / width) * 0.7)), shape: Math.floor(r() * 5), scale, when: d / speed + r() * 0.03, roll: r() * 360 });
      }
    }
    return list;
  }, [from[0], from[1], from[2], to[0], to[1], to[2], width, gap, sizes[0], sizes[1], speed, seed, ground]);
  const places = spikes.flatMap((s): IciclePlace[] => {
    const up = pop((sec - s.when) / 0.14);
    if (up <= 0) return [];
    const long = icicleLength(s.shape) * s.scale;
    return [{ shape: s.shape, tip: add(s.root, s.dir, long * (up - 0.12)), dir: s.dir, scale: s.scale, roll: s.roll }];
  });
  return places.length ? <Icicles places={places} id={id} /> : null;
};
