// 山腰的孔洞：一圈粉肉边，洞里透出品红的光，逐拍一亮。到点前半拍洞口收紧、周围的肉鼓成一个包，burst 那一刻猛地撑开，喷出一股孢子：先是直直一柱，冲到头再散开、往上飘，越散越小。
// 几个洞各给各的 burst，先后错开半拍，看得清是从哪喷的。照亮洞口周围的灯用 ventLamp（灯.ts）。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { greyTint, mixRgb } from './料.ts';

const tones = { wine: greyTint('#6e1434'), crimson: greyTint('#94203e'), gum: greyTint('#d07a94'), pale: greyTint('#f3cfd2'), hot: greyTint('#ff4fd8'), core: greyTint('#ff2fc4'), pink: greyTint('#ff9ae6') };

export type Vent = {
  at: V3;
  /** 洞口朝哪 */
  out: V3;
  /** 洞口半径（米） */
  size: number;
  /** 哪一刻喷（全片秒）；不给就只亮不喷 */
  burst?: number;
  /** 喷多远：洞口半径的几倍 */
  reach?: number;
};
const rim = 12, rings = 3, puffs = 130, throat = 6;
export const SporeVents: React.FC<{ film: number; vents: readonly Vent[]; /** 往哪边飘（米每秒） */ wind?: V3 }> = ({ film, vents, wind = [4, 0, 3] }) => {
  const frames = vents.map((v) => {
    const z = new THREE.Vector3(...v.out).normalize(), x = new THREE.Vector3(0, 0, 1).cross(z).normalize();
    return { z, x, y: new THREE.Vector3().crossVectors(z, x) };
  });
  const m = new THREE.Matrix4(), spin = new THREE.Matrix4(), p = new THREE.Vector3();
  /** 洞口架子里的一点 → 场景 */
  const spot = (i: number, a: number, r: number, h: number) => p.set(...vents[i]!.at).addScaledVector(frames[i]!.x, Math.cos(a) * r).addScaledVector(frames[i]!.y, Math.sin(a) * r).addScaledVector(frames[i]!.z, h);
  const mouths = (put: PutBlock) => {
    vents.forEach((v, i) => {
      const { x, y, z } = frames[i]!, t = film - (v.burst ?? 1e6), s = v.size;
      const swell = t < 0 ? smoothstep(-0.34, -0.03, t) * (1 + 0.08 * Math.sin(film * 40)) : 0.25 * Math.exp(-t / 0.25), gape = t >= 0 ? Math.exp(-t / 0.45) : 0, beat = beatPulse(film, 4);
      const hole = s * (0.74 + 0.1 * beat - 0.42 * swell * (t < 0 ? 1 : 0) + 0.62 * gape), light = 0.55 + 0.9 * beat + 1.4 * gape + 0.8 * (t < 0 ? swell : 0);
      // 喉咙：越往里越深越亮，边上是暗肉，不是一整块平的光
      for (let a = 0; a < throat; a++) for (let b = 0; b < throat; b++) {
        const [u, w] = [((a + 0.5) / throat) * 2 - 1, ((b + 0.5) / throat) * 2 - 1], r = Math.hypot(u, w), g = hash2(a * 7 + b, i, 224), cell = (hole * 1.7) / throat;
        if (r > 1.12) continue;
        const near = clamp01(1.15 - r + 0.3 * (g - 0.5));
        m.makeBasis(x, y, z).setPosition(p.copy(spot(i, 0, 0, -s * (0.34 - 0.3 * r * r) + 0.12 * s * (g - 0.5))).addScaledVector(x, u * hole * 0.85).addScaledVector(y, w * hole * 0.85));
        put(m, [cell * 1.05, cell * 1.05, s * 0.4], { tile: near > 0.3 ? 'plainGrey' : 'fibreGrey', tint: near > 0.72 ? tones.pink : near > 0.3 ? tones.core : tones.wine, glow: near > 0.3 ? light * (0.35 + 0.8 * near) : 0, seed: g });
      }
      // 一圈圈往外的肉：里圈是粉的唇，外圈颜色并进山身；鼓的时候里圈顶得最高
      for (let q = 0; q < rings; q++) for (let k = 0; k < rim + q * 3; k++) {
        const h = hash2(k, i * 7 + q, 220), a = ((k + 0.5 * (q % 2)) / (rim + q * 3)) * Math.PI * 2, r = hole + s * (0.22 + 0.5 * q), high = s * ((0.3 - 0.26 * q + 0.24 * (h - 0.5)) + swell * (1.15 - 0.36 * q) + 0.25 * gape * (q === 0 ? 1 : 0)), big = s * (0.56 - 0.04 * q);
        m.makeBasis(x, y, z).multiply(spin.makeRotationZ(a)).setPosition(spot(i, a, r, high * 0.5 - s * 0.2));
        const skin = q === 0 ? (k % 3 ? tones.gum : tones.crimson) : q === 1 ? (h > 0.5 ? tones.crimson : tones.wine) : tones.wine;
        put(m, [big, big, high + s * 0.5], { tile: q === 0 ? 'fibreGrey' : 'grainGrey', tint: mixRgb(skin, tones.pale, q < 2 ? 0.4 * clamp01(swell) * (t < 0 ? 1 : 0) : 0), seed: h, tileM: 1 });
      }
    });
  };
  const jets = (put: PutBlock) => {
    vents.forEach((v, i) => {
      if (v.burst === undefined) return;
      const since = film - v.burst, s = v.size, far = s * (v.reach ?? 6);
      if (since <= 0 || since > 2) return;
      for (let q = 0; q < puffs; q++) {
        const [h, g, k] = [hash2(q, i, 221), hash2(q, i, 222), hash2(q, i, 223)], t = since - 0.34 * h * h, life = 0.9 + 0.8 * g;
        if (t <= 0 || t >= life) continue;
        // 先冲后停：越早出去的冲得越远，停下以后才往四周散
        const gone = 1 - Math.exp(-6.5 * t), along = far * (0.25 + 0.85 * g) * (1 - 0.45 * h) * gone, loose = smoothstep(0.12, 0.7, t), a = k * 40, wide = s * (0.32 + 0.35 * h) * (0.4 + 0.6 * gone) + s * (0.5 + 2.1 * h * g) * loose;
        const big = s * (0.13 + 0.34 * k * k) * lerp(0.7, 1.25, gone) * (1 - smoothstep(life * 0.45, life, t));
        spot(i, a, wide, along);
        m.makeRotationFromEuler(new THREE.Euler(h * 6 + t * (g - 0.5) * 5, g * 6, k * 6 + t * 2 * (h - 0.5))).setPosition(p.x + wind[0] * t * t, p.y + wind[1] * t * t, p.z + wind[2] * t * t);
        const hot = q % 9 === 0;
        put(m, [big, big, big], { tile: hot ? 'plainGrey' : 'grainGrey', tint: hot ? tones.hot : k > 0.6 ? tones.pale : k > 0.3 ? tones.gum : tones.crimson, glow: hot ? 1 : 0.22, seed: h, tileM: 1 });
      }
    });
  };
  return (
    <>
      <Ink id={18} weight={0.9} reach={6} unit={2.4}>
        <BlockCloud capacity={vents.length * (rim * rings + 9 + throat * throat)} write={mouths} />
      </Ink>
      <Ink id={19} weight={0.8} reach={6} unit={1.6}>
        <BlockCloud capacity={vents.length * puffs} write={jets} castShadow={false} />
      </Ink>
    </>
  );
};
