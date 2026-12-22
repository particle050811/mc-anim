// 绿血：冰锥扎进血肉溅出来的。GreenSplash 一股股亮绿的方块沿抛物线甩出去，越飞越碎，顺着飞的方向拉长；GreenTrickle 从伤口贴着面往下淌。贴图用酸液那一格，自己发光。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud } from '../血肉/块云.tsx';
import { shadeTint } from '../血肉/料.ts';
import { add, planeOf, unitOf } from './散块.tsx';

const tones = [shadeTint(1.05, 1.1, 0.95), shadeTint(0.72, 0.86, 0.6), shadeTint(0.34, 0.5, 0.3)] as const;
export type SplashProps = {
  /** 从哪些伤口、朝哪边喷 */
  from: readonly { at: V3; dir: V3 }[];
  /** 喷出来几秒了，负的不画 */
  sec: number;
  /** 一个伤口几滴 */
  count?: number;
  speed?: readonly [number, number];
  /** 一滴多大（米） */
  size?: readonly [number, number];
  gravity?: number;
  /** 几秒后落没 */
  life?: number;
  seed?: number;
  id?: number;
};
export const GreenSplash: React.FC<SplashProps> = ({ from, sec, count = 40, speed = [34, 150], size = [0.5, 1.9], gravity = 70, life = 1, seed = 1, id = 19 }) => {
  const drops = useMemo(() => {
    const r = mulberry32(seed);
    return from.flatMap(({ at, dir }) => {
      const main = unitOf(dir), [u, w] = planeOf(main), jets = Array.from({ length: 4 }, () => [(r() - 0.5) * 1.3, (r() - 0.35) * 1.3] as const);
      return Array.from({ length: count }, (_, i) => {
        // 四股：同一股的跑在一条线上，前头小而快，后头大而慢
        const [a, b] = jets[i % 4]!, t = r(), v = unitOf(add(add(main, u, a + (r() - 0.5) * 0.18), w, b + (r() - 0.5) * 0.18));
        return { at, v, fast: lerp(speed[0], speed[1], t), size: lerp(size[1], size[0], t ** 0.7) * (0.7 + 0.6 * r()), tone: tones[Math.floor(r() * 2.4)]!, late: r() * 0.05, seed: r() };
      });
    });
  }, [from, count, seed, speed[0], speed[1], size[0], size[1]]);
  return (
    <Ink id={id} weight={0.8} reach={4} unit={size[1]}>
      <BlockCloud
        capacity={drops.length}
        castShadow={false}
        write={(put) => {
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
          for (const d of drops) {
            const t = sec - d.late;
            if (t < 0 || t > life) continue;
            const out = (1 - Math.exp(-3 * t)) / 3, p = add(add(d.at, d.v, d.fast * out), [0, 0, 1], -0.5 * gravity * t * t);
            way.set(d.v[0] * d.fast, d.v[1] * d.fast, d.v[2] * d.fast - gravity * t);
            const big = d.size * smoothstep(0, 0.05, t) * (1 - smoothstep(life * 0.62, life, t));
            if (big < 0.12) continue;
            m.compose(new THREE.Vector3(...p), q.setFromUnitVectors(z, way.clone().normalize()), one);
            put(m, [big, big, big * (1 + Math.min(3.2, way.length() / 26))], { tile: 'acid', tint: d.tone, glow: 1.1, seed: d.seed, tileM: d.size });
          }
        }}
      />
    </Ink>
  );
};

export type TrickleProps = {
  /** 一道道往下淌的路：从伤口起贴着面往下的一串点，隔一米多一个 */
  paths: readonly (readonly V3[])[];
  /** 淌了几成 0～1；各道长短不一 */
  grow: number;
  /** 多粗（米） */
  wide?: number;
  seed?: number;
  id?: number;
};
export const GreenTrickle: React.FC<TrickleProps> = ({ paths, grow, wide = 1.9, seed = 1, id = 19 }) => (
  <Ink id={id} weight={0.8} reach={4} unit={wide}>
    <BlockCloud
      capacity={paths.reduce((n, path) => n + path.length, 0)}
      castShadow={false}
      write={(put) => {
        const m = new THREE.Matrix4();
        paths.forEach((path, p) => {
          const long = path.length * grow * (0.55 + 0.45 * hash2(p, 1, seed));
          path.forEach((at, i) => {
            const past = long - i;
            if (past <= 0) return;
            // 最前头鼓着一滴，后面拖得细
            const h = hash2(i, p, seed + 1), big = wide * (past < 1.3 ? 1.1 : 0.5 + 0.35 * h) * (1 - 0.3 * (i / path.length)) * Math.min(1, past * 2);
            put(m.makeTranslation(...at), [big, big, 1.6], { tile: 'acid', tint: tones[h > 0.6 ? 1 : 0], glow: 1, seed: h, tileM: 1.6 });
          });
        });
      }}
    />
  </Ink>
);
