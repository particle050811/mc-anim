// 冻裂炸开的冰雪：IceBurst 一把碎块飞出去（能朝镜头飞）；FrostRays 霜爆，一排排冰块往外辐射；FrostFloor 一地结霜往外铺，边上是尖的。
// 都是「炸开后几秒」的函数：先猛地冲出去、随即被风阻拖住，像定格漫画那样悬着，再慢慢落。
import React, { useMemo } from 'react';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { add, Blocks, chunkGeometry, planeOf, unitOf } from './散块.tsx';
import { tiles } from './体素.ts';

const icy = [tiles.packed, tiles.ice, tiles.blue, tiles.frost, tiles.snow, tiles.packed, tiles.ice, tiles.snow] as const;

export type IceBurstProps = {
  at: V3;
  /** 炸开后几秒，负的不画 */
  sec: number;
  /** 主方向，默认朝上 */
  dir?: V3;
  /** 0 全沿主方向，1 往四面八方 */
  spread?: number;
  count?: number;
  /** 最慢、最快（米每秒，刚炸开时） */
  speed?: readonly [number, number];
  /** 块大小（米），小的多大的少 */
  size?: readonly [number, number];
  gravity?: number;
  /** 风阻：越大越快悬住 */
  drag?: number;
  /** 几秒后缩没；不给就一直在 */
  life?: number;
  /** 起点散在多大一团里（米） */
  from?: number;
  /** 不许往哪边飞：方位（弧度）和左右各让开多少。中间站着人时朝镜头那一片让出来，碎冰不糊在身上 */
  aside?: { angle: number; half: number };
  /** 默认投影；挨着白身子的关掉 */
  shadow?: boolean;
  seed?: number;
  palette?: readonly number[];
  id?: number;
  reach?: number;
};
export const IceBurst: React.FC<IceBurstProps> = ({ at, sec, dir = [0, 0, 1], spread = 0.6, count = 160, speed = [18, 70], size = [0.5, 3], gravity = 14, drag = 2.6, life = 0, from = 3, aside, shadow = true, seed = 1, palette = icy, id = 23, reach }) => {
  const pieces = useMemo(() => {
    const r = mulberry32(seed), main = unitOf(dir), [u, w] = planeOf(main);
    /** 落在让开的那一片里的，按比例匀到两边去 */
    const clear = (v: V3, least = 0): V3 => {
      if (!aside) return v;
      const flat = Math.max(least, Math.hypot(v[0], v[1])), turn = (((Math.atan2(v[1], v[0]) - aside.angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const a = aside.angle + aside.half + (turn / (Math.PI * 2)) * (Math.PI * 2 - 2 * aside.half);
      return [Math.cos(a) * flat, Math.sin(a) * flat, v[2]];
    };
    return Array.from({ length: count }, (_, i) => {
      const angle = r() * Math.PI * 2, open = spread * Math.PI * Math.sqrt(r()) * (spread > 0.95 ? 1 : 0.62);
      const v = add(add([main[0] * Math.cos(open), main[1] * Math.cos(open), main[2] * Math.cos(open)], u, Math.sin(open) * Math.cos(angle)), w, Math.sin(open) * Math.sin(angle));
      const big = r() ** 2.6;
      return {
        v: clear(v, 0.3), shape: i % 4,
        fast: lerp(speed[0], speed[1], r() ** 0.8) * lerp(1, 0.55, big),
        size: lerp(size[0], size[1], big),
        start: clear([(r() - 0.5) * 2 * from, (r() - 0.5) * 2 * from, (r() - 0.5) * 2 * from], from * 0.8),
        axis: [r() - 0.5, r() - 0.5, r() - 0.5] as V3, turn: r() * 6.28, rate: (r() - 0.5) * 9,
        tile: palette[Math.floor(r() * palette.length)]!, glow: r() * 0.5,
      };
    });
  }, [count, seed, spread, from, dir[0], dir[1], dir[2], speed[0], speed[1], size[0], size[1], palette, aside?.angle, aside?.half]);
  if (sec < 0 || (life > 0 && sec > life)) return null;
  const out = (1 - Math.exp(-drag * sec)) / drag;
  return (
    <>
      {[0, 1, 2, 3].map((shape) => (
        <Blocks
          key={shape}
          max={count}
          id={id}
          shadow={shadow}
          {...(reach ? { reach } : {})}
          {...(shape > 0 ? { geometry: chunkGeometry(shape) } : {})}
          unit={Math.max(0.4, size[0])}
          draw={(pen) => {
            for (const p of pieces) {
              if (p.shape !== shape) continue;
              const keep = life > 0 ? 1 - smoothstep(life * 0.6, life, sec) : 1;
              const pos = add(add(add(at, p.start), p.v, p.fast * out), [0, 0, 1], -0.5 * gravity * sec * sec * 0.6);
              pen.spun(pos, p.size * keep * smoothstep(-0.02, 0.05, sec), p.axis, p.turn + p.rate * out * 2.4, { tile: p.tile, glow: p.glow });
            }
          }}
        />
      ))}
    </>
  );
};

export type FrostRaysProps = { at: V3; sec: number; /** 炸到多远（米） */ radius?: number; /** 朝哪半边；不给就是整个球 */ dir?: V3; rays?: number; size?: number; life?: number; seed?: number; id?: number; reach?: number };
/** 霜爆：几十条线，每条是一串越往外越小的方块，朝外弹开（参考片 18.4 秒那一下） */
export const FrostRays: React.FC<FrostRaysProps> = ({ at, sec, radius = 30, dir, rays = 34, size = 2, life = 0.9, seed = 5, id = 24, reach }) => {
  const lines = useMemo(() => {
    const r = mulberry32(seed);
    return Array.from({ length: rays }, (_, i) => {
      const z = 1 - (2 * (i + 0.5)) / rays, a = i * 2.39996 + r() * 0.4, flat = Math.sqrt(1 - z * z);
      let d: V3 = [flat * Math.cos(a), flat * Math.sin(a), z];
      if (dir) d = unitOf(add(d, unitOf(dir), 0.9));
      return { d, far: 0.6 + 0.5 * r(), many: 6 + Math.floor(r() * 5), size: 0.7 + 0.6 * r(), tile: icy[Math.floor(r() * 5)]!, wobble: r() };
    });
  }, [rays, seed, dir?.[0], dir?.[1], dir?.[2]]);
  if (sec < 0 || sec > life) return null;
  const open = 1 - Math.exp(-7 * sec), fade = 1 - smoothstep(life * 0.45, life, sec);
  return (
    <>
      {[0, 1, 2].map((shape) => (
        <Blocks
          key={shape}
          max={rays * 4}
          geometry={chunkGeometry(shape)}
          id={id}
          weight={0.45}
          unit={size}
          {...(reach ? { reach } : {})}
          draw={(pen) => {
            lines.forEach((l, i) => {
              const [u, w] = planeOf(l.d);
              for (let k = 0; k < l.many; k++) {
                if ((i + k) % 3 !== shape) continue;
                const h = hash2(i, k, seed + 2), t = (k + 0.2 + 0.9 * h) / l.many, far = radius * l.far * (0.12 + 0.88 * t) * open;
                // 大小悬殊、左右错开、各转各的，不排成一串珠子；越往外越碎
                const wide = size * (0.5 + 1.6 * t), off = (hash2(i, k, seed) - 0.5) * wide, off2 = (hash2(i, k, seed + 1) - 0.5) * wide;
                const big = size * l.size * (1.5 - 1.15 * t) * (0.35 + 1.1 * h * h) * fade;
                if (big < size * 0.12) continue;
                pen.spun(add(add(add(at, l.d, far), u, off), w, off2), big, [h - 0.5, l.wobble - 0.5, 0.4], h * 6.28 + sec * (h - 0.5) * 7, { tile: h > 0.66 ? tiles.snow : l.tile, glow: 0.5 * fade });
              }
            });
          }}
        />
      ))}
    </>
  );
};

export type FrostFloorProps = {
  center: V3;
  /** 铺满时多远（米） */
  radius?: number;
  /** 0～1 铺开多少 */
  grow: number;
  /** 地面高（传进来的 x、y 和 center 同一套坐标），不给就是平的 */
  ground?: (x: number, y: number) => number;
  /** 一格多大（米） */
  unit?: number;
  /** 冰脊最高几格 */
  ridge?: number;
  /** 哪几圈立起一排冰棱（占 radius 的几成），由里到外 */
  crests?: readonly number[];
  seed?: number;
  id?: number;
};
/** 一地结霜：从中心一圈圈往外铺，每隔一段隆起一圈冰棱，十来道尖角冲在前面；刚结上的那一圈发亮、拱起来 */
export const FrostFloor: React.FC<FrostFloorProps> = ({ center, radius = 40, grow, ground, unit = 1, ridge = 4, crests = [0.3, 0.55, 0.8], seed = 7, id = 25 }) => {
  const cells = useMemo(() => {
    const r = mulberry32(seed);
    const arms = Array.from({ length: 13 }, (_, i) => ({ a: ((i + (r() - 0.5) * 0.7) / 13) * Math.PI * 2, wide: 0.05 + 0.07 * r(), long: 0.62 + 0.38 * r(), bend: (r() - 0.5) * 0.35 }));
    const n = Math.ceil(radius / unit);
    const list: { x: number; y: number; z: number; when: number; tile: number; tall: number; pop: number }[] = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i + 0.5) * unit, y = (j + 0.5) * unit, d = Math.hypot(x, y) / radius;
      if (d > 1) continue;
      const a = Math.atan2(y, x);
      let front = 0.40, spine = 0;
      for (const arm of arms) {
        const off = Math.abs(((a - arm.a - arm.bend * d + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
        const k = Math.max(0, 1 - off / (arm.wide + 0.10));
        front = Math.max(front, 0.36 + arm.long * 0.64 * k ** 0.7);
        spine = Math.max(spine, clamp01(1 - (off * d * radius) / (unit * 1.7)) * smoothstep(0.10, 0.22, d) * clamp01((arm.long + 0.02 - d) * 3));
      }
      const h = hash2(i, j, seed);
      const rim = front - d + (h - 0.5) * 0.16;
      if (rim < 0) continue;
      // 圈和圈之间平整，圈上立一排高低不齐的冰棱
      const ring = crests.some((c) => Math.abs(d - c + 0.012 * Math.sin(a * 9)) * radius < unit * 0.95);
      const tall = spine > 0.25 ? 1 + Math.floor(spine * ridge * (0.35 + 0.9 * h) * (1 - 0.6 * d)) : ring ? 1 + Math.floor(h * h * (ridge + 1.5)) : h > 0.985 ? 1 : 0.28;
      const tile = spine > 0.25 || ring ? (h > 0.6 ? tiles.blue : h > 0.25 ? tiles.packed : tiles.ice) : rim < 0.07 ? tiles.frost : h > 0.93 ? tiles.packed : h > 0.70 ? tiles.frost : tiles.snow;
      list.push({ x: center[0] + x, y: center[1] + y, z: ground ? ground(center[0] + x, center[1] + y) : center[2], when: d * 0.90 + h * 0.04, tile, tall, pop: h });
    }
    return list.sort((a, b) => a.when - b.when);
  }, [center[0], center[1], center[2], radius, unit, ridge, crests.join(), seed, ground]);
  return (
    <Blocks
      max={cells.length}
      id={id}
      weight={0.6}
      unit={unit}
      draw={(pen) => {
        for (const c of cells) {
          const k = (grow - c.when) / 0.07;
          if (k <= 0) break;
          // 刚结上的一圈先拱起来、发亮，再落平
          const up = easeOutCubic(Math.min(1, k)), fresh = Math.exp(-0.9 * k), tall = unit * (c.tall * up + 1.5 * fresh * Math.min(1, k * 2) * (0.4 + c.pop));
          pen.box([c.x, c.y, c.z + tall / 2 - 0.02], [unit, unit, tall], { tile: c.tile, glow: (c.tall >= 1 ? 0.55 : 0.2) + 1.1 * fresh, tall: Math.max(1, tall / unit) });
        }
      }}
    />
  );
};
