// 酸液池：一汪荧光绿的胃酸。形状是半米一格拼的，液面是会流动的像素花纹（按拍的八分之一换一次，不逐帧变），
// 上面鼓方块泡泡，拍点上破开、溅几滴；边上一圈肉唇，挡在里面的一侧被照绿。亮度大于 1，泛光由画布做；照到别处的绿光用 acidLamps 写进 look.lamps。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import type { Lamp } from '../手书/布光.ts';
import { beatPulse, beatSec, beatsAt } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import { Swarm } from './方块群.tsx';
import { blendHex, makeVoxels, noise3, plainGlowMaterial, scaleHex, texelHex } from './像素体.ts';

import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';

export type AcidPoolSpec = {
  /** 池子中心，z 是周围地面的高度 */
  at: V3;
  /** 东西、南北大约多长（米） */
  size: readonly [number, number];
  seed?: number;
  /** 液面比地面高多少（米）。地面平的时候用正的小数，靠一圈肉唇兜住；真挖了坑就给负数，并把 lip 关小 */
  level?: number;
  /** 肉唇多高（米） */
  lip?: number;
};
const grid = 0.5;
type Shape = { cells: Set<string>; w: number; d: number; x0: number; y0: number; distance: (x: number, y: number) => number };
/** 池子占哪些半米格：椭圆加噪声，边上凹凸 */
const poolShape = ({ at, size, seed = 1 }: AcidPoolSpec): Shape => {
  const wobble = noise3(seed * 11 + 3);
  const [w, d] = [Math.ceil(size[0] / grid) + 2, Math.ceil(size[1] / grid) + 2];
  const [x0, y0] = [Math.round(at[0] / grid - w / 2) * grid, Math.round(at[1] / grid - d / 2) * grid];
  const cells = new Set<string>();
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const [x, y] = [(x0 + (i + 0.5) * grid - at[0]) / (size[0] / 2), (y0 + (j + 0.5) * grid - at[1]) / (size[1] / 2)];
    if (Math.hypot(x, y) + 0.32 * wobble(x * 1.4, y * 1.4, seed) < 0.98) cells.add(`${i},${j}`);
  }
  // 离岸多远（米），给液面画岸边的暗圈
  const distance = (x: number, y: number) => {
    const [ci, cj] = [Math.floor((x - x0) / grid), Math.floor((y - y0) / grid)];
    if (!cells.has(`${ci},${cj}`)) return 0;
    let best = 1.2;
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) {
      if (cells.has(`${i},${j}`)) continue;
      const dx = Math.max(x0 + i * grid - x, 0, x - x0 - (i + 1) * grid), dy = Math.max(y0 + j * grid - y, 0, y - y0 - (j + 1) * grid);
      best = Math.min(best, Math.hypot(dx, dy));
    }
    return best;
  };
  return { cells, w, d, x0, y0, distance };
};

/** 液面：不受光的底色，花纹在着色器里按世界的 1/16 米取整 */
const makeAcidMaterial = () => {
  const step = { value: 0 }, beat = { value: 0 }, bright = { value: 1 };
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.acidStep = step;
    shader.uniforms.acidBeat = beat;
    shader.uniforms.acidBright = bright;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float shore;\nvarying float vShore;\nvarying vec2 vAcid;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vShore = shore;\n  vAcid = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying float vShore; varying vec2 vAcid;
uniform float acidStep; uniform float acidBeat; uniform float acidBright;
float acidHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float acidNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( acidHash( i ), acidHash( i + vec2( 1, 0 ) ), f.x ), mix( acidHash( i + vec2( 0, 1 ) ), acidHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
  vec2 q = floor( vAcid * 16.0 ) / 16.0;
  float flow = acidNoise( q * 2.1 + vec2( acidStep * 0.09, acidStep * 0.05 ) ) * 0.6 + acidNoise( q * 5.3 - vec2( acidStep * 0.13, - acidStep * 0.07 ) ) * 0.4;
  float rim = smoothstep( 0.0, 0.34, vShore + ( acidHash( q * 16.0 + 3.0 ) - 0.5 ) * 0.12 );
  // 四档色：岸边深绿、底色、亮绿、近白的亮纹
  vec3 acid = mix( vec3( 0.03, 0.12, 0.004 ), vec3( 0.16, 0.50, 0.012 ), rim );
  acid = mix( acid, vec3( 0.42, 0.95, 0.05 ), step( 0.50, flow ) * step( 0.5, rim ) );
  acid = mix( acid, vec3( 1.05, 1.75, 0.32 ), step( 0.655, flow ) * step( 0.7, rim ) );
  diffuseColor.rgb = acid * acidBright * ( 1.0 + 0.35 * acidBeat );`,
      );
  };
  material.customProgramCacheKey = () => '生物-酸液面';
  return { material, step, beat, bright };
};

const bubbleSkin = new THREE.Color('#8fe022'), bubbleTop = new THREE.Color('#d8ff6a'), bubbleShine = new THREE.Color('#ffffff'), dropColor = new THREE.Color('#c4ff3c');

export type AcidPoolProps = AcidPoolSpec & {
  /** 全片秒 */
  film: number;
  bright?: number;
  /** 泡泡多少，1 = 平常 */
  bubbles?: number;
  ink?: number;
};
export const AcidPool: React.FC<AcidPoolProps> = ({ at, size, seed = 1, level = 0.1, lip = 0.3, film, bright = 1, bubbles = 1, ink = 4 }) => {
  const spec = useMemo((): AcidPoolSpec => ({ at, size, seed, level, lip }), [at.join(), size.join(), seed, level, lip]);
  const { surface, rim, sites } = useMemo(() => {
    const shape = poolShape(spec);
    const pos: number[] = [], shore: number[] = [], idx: number[] = [];
    // 液面切到八分之一米一格，岸边的暗圈才跟得上轮廓
    const fine = grid / 4;
    const sites: { x: number; y: number }[] = [];
    for (const key of shape.cells) {
      const [i, j] = key.split(',').map(Number) as [number, number];
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        const [x, y] = [shape.x0 + i * grid + a * fine, shape.y0 + j * grid + b * fine];
        const base = pos.length / 3;
        for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
          pos.push(x + dx * fine, y + dy * fine, 0);
          shore.push(shape.distance(x + (0.02 + dx * 0.96) * fine, y + (0.02 + dy * 0.96) * fine));
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const [cx, cy] = [shape.x0 + (i + 0.5) * grid, shape.y0 + (j + 0.5) * grid];
      if (shape.distance(cx, cy) > 0.24 && hash2(i, j, seed * 3) < 0.34) sites.push({ x: cx + (hash2(i, j, 5) - 0.5) * 0.3, y: cy + (hash2(i, j, 6) - 0.5) * 0.3 });
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    surface.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1));
    surface.setIndex(idx);

    // 肉唇：池子外一圈四分之一格宽的格子，一像素一格地堆高低，朝里的一侧往下淌
    const flesh = png(malignantFlesh), bump = noise3(seed * 19 + 7);
    const v = makeVoxels();
    const high = Math.round((spec.lip ?? 0.3) * 16);
    const [left, near] = [Math.round(shape.x0 * 16), Math.round(shape.y0 * 16)];
    if (high > 0) {
      for (let tx = left - 12; tx < left + shape.w * 8 + 12; tx++) for (let ty = near - 12; ty < near + shape.d * 8 + 12; ty++) {
        const [x, y] = [(tx + 0.5) / 16, (ty + 0.5) / 16];
        const inside = shape.cells.has(`${Math.floor((x - shape.x0) / grid)},${Math.floor((y - shape.y0) / grid)}`);
        let gap = 9;
        const [ci, cj] = [Math.floor((x - shape.x0) / grid), Math.floor((y - shape.y0) / grid)];
        for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
          if (shape.cells.has(`${i},${j}`) === inside) continue;
          const dx = Math.max(shape.x0 + i * grid - x, 0, x - shape.x0 - (i + 1) * grid), dy = Math.max(shape.y0 + j * grid - y, 0, y - shape.y0 - (j + 1) * grid);
          gap = Math.min(gap, Math.hypot(dx, dy));
        }
        const wave = bump(x * 1.6, y * 1.6, 0);
        // 岸上：离液面近的地方最高，往外坡下去；水里只留一圈窄的
        const height = inside ? (gap < 0.1 + 0.05 * wave ? high * 0.62 : 0) : high * (1 - smoothstep(0.06, 0.52 + 0.2 * wave, gap)) * (0.85 + 0.4 * wave);
        const tall = Math.round(height);
        for (let k = 0; k < tall; k++) {
          const c = texelHex(flesh, tx, ty + k * 3)!;
          v.set(tx, ty, k, k === tall - 1 ? (inside ? blendHex(c, 0x6f8f1c, 0.4) : c) : scaleHex(c, 0.7));
        }
      }
    }
    return { surface, rim: high > 0 ? v.geometry(1 / 16) : null, sites };
  }, [spec, seed]);
  useEffect(
    () => () => {
      surface.dispose();
      rim?.dispose();
    },
    [surface, rim],
  );
  const acid = useMemo(() => makeAcidMaterial(), []);
  useEffect(() => () => acid.material.dispose(), [acid]);
  acid.step.value = Math.floor(beatsAt(film) * 8);
  acid.beat.value = beatPulse(film, 4);
  acid.bright.value = bright;
  const z = at[2] + level;
  const live = Math.round(sites.length * bubbles);
  return (
    <Ink id={ink} weight={0.9} reach={1.5}>
      <mesh geometry={surface} material={acid.material} position={[0, 0, z]} />
      {rim && <mesh geometry={rim} material={plainGlowMaterial()} position={[0, 0, at[2]]} castShadow receiveShadow />}
      <Swarm
        max={Math.max(1, sites.length * 5)}
        kind="light"
        write={(put) => {
          sites.slice(0, live).forEach((site, i) => {
            // 两拍、三拍或四拍一个泡：慢慢鼓起来，正好在拍上破
            const beats = 2 + (i % 3), phase = (((beatsAt(film) + (i % beats)) / beats) % 1 + 1) % 1;
            const grow = clamp01(phase * 1.15), big = lerp(3, 6.5, hash2(i, seed, 8)) / 16;
            const w = big * (0.35 + 0.65 * Math.sqrt(grow)), tall = big * 0.62 * grow;
            if (tall < 0.02) return;
            put([site.x, site.y, z + tall * 0.35], [w, w, tall * 0.7], bubbleSkin.clone().multiplyScalar(bright));
            put([site.x, site.y, z + tall * 0.8], [w * 0.68, w * 0.68, tall * 0.4], bubbleTop.clone().multiplyScalar(bright * 1.15));
            if (grow > 0.45) put([site.x - w * 0.2, site.y - w * 0.36, z + tall * 0.72], [w * 0.2, w * 0.2, tall * 0.3], bubbleShine.clone().multiplyScalar(bright * 1.9));
          });
        }}
      />
      <Swarm
        max={Math.max(1, sites.length * 6)}
        kind="light"
        write={(put) => {
          sites.slice(0, live).forEach((site, i) => {
            const beats = 2 + (i % 3), phase = (((beatsAt(film) + (i % beats)) / beats) % 1 + 1) % 1;
            const t = phase * beats * beatSec;
            if (t > 0.62) return;
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2 + hash2(i, k, 9) * 0.8, speed = 0.35 + 0.5 * hash2(i, k, 10), rise = 1.5 + 1.3 * hash2(i, k, 11);
              const h = rise * t - 4.9 * t * t;
              if (h < 0) continue;
              put([site.x + Math.cos(a) * speed * t, site.y + Math.sin(a) * speed * t, z + h + 0.03], (0.075 - 0.03 * hash2(i, k, 12)) * (1 - t * 0.7), dropColor.clone().multiplyScalar(bright * 1.3));
            }
          });
        }}
      />
    </Ink>
  );
};

/** 一汪池子配两盏绿灯：一盏贴着液面照近处，一盏抬高些照到旁边的人和草。strength 1 适合昏暗的场 */
export const acidLamps = ({ at, size, level = 0.1 }: AcidPoolSpec, film: number, strength = 1): Lamp[] => {
  const throb = 0.85 + 0.3 * beatPulse(film, 3.5), reach = Math.max(size[0], size[1]);
  return [
    { pos: [at[0], at[1], at[2] + level + 0.35], radius: reach * 0.75 + 1, color: '#8dff1e', strength: 1.9 * strength * throb, wrap: 0.3 },
    { pos: [at[0], at[1], at[2] + level + 1.1], radius: reach * 0.9 + 2.4, color: '#9dff3a', strength: 0.7 * strength * throb, wrap: 0.5 },
  ];
};
