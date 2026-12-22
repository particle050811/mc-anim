// 山腰的孔洞：一圈粉肉边的黑洞，随拍一张一缩；到点猛地撑开，喷出一大团孢子块，往外冲、往上翻，越散越大再缩没，后面拖一串细碎的。
// 时间都从 film 算；burst 是喷的那一刻（全片秒），late 让几个洞一个接一个喷。
import React from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { beatPulse } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, type PutBlock } from './块云.tsx';
import { greyTint } from './料.ts';

const tones = { night: greyTint('#0d020b'), wine: greyTint('#5c0f2a'), crimson: greyTint('#a01c3a'), gum: greyTint('#d07a94'), pale: greyTint('#f0c4cc'), hot: greyTint('#ff4fd8') };

export type Vent = { at: V3; /** 洞口朝哪 */ out: V3; /** 洞口半径（米） */ size: number; /** 晚几秒喷 */ late?: number };
const puffs = 120, rim = 14;
export const SporeVents: React.FC<{ film: number; vents: readonly Vent[]; burst: number; /** 喷多远：洞口半径的几倍 */ reach?: number }> = ({ film, vents, burst, reach = 5.5 }) => {
  const frames = vents.map((v) => {
    const z = new THREE.Vector3(...v.out).normalize(), x = new THREE.Vector3(0, 0, 1).cross(z).normalize();
    return { z, x, y: new THREE.Vector3().crossVectors(z, x) };
  });
  const m = new THREE.Matrix4(), spin = new THREE.Matrix4();
  const mouths = (put: PutBlock) => {
    vents.forEach((v, i) => {
      const { x, y, z } = frames[i]!, t = film - burst - (v.late ?? 0);
      const open = 0.72 + 0.1 * beatPulse(film, 4) - 0.2 * smoothstep(-0.3, -0.04, t) * (t < 0 ? 1 : 0) + (t >= 0 ? 0.75 * Math.exp(-t / 0.5) : 0);
      m.makeBasis(x, y, z).setPosition(...v.at);
      put(m, [v.size * 1.5 * open, v.size * 1.5 * open, v.size * 0.7], { tile: 'plainGrey', tint: tones.night });
      for (let q = 0; q < rim; q++) {
        const a = ((q + 0.5) / rim) * Math.PI * 2, r = v.size * open, h = hash2(q, i, 220), big = v.size * 0.52;
        m.makeBasis(x, y, z).multiply(spin.makeRotationZ(a)).setPosition(v.at[0] + (x.x * Math.cos(a) + y.x * Math.sin(a)) * r + z.x * v.size * 0.25, v.at[1] + (x.y * Math.cos(a) + y.y * Math.sin(a)) * r + z.y * v.size * 0.25, v.at[2] + (x.z * Math.cos(a) + y.z * Math.sin(a)) * r + z.z * v.size * 0.25);
        put(m, [big, big, v.size * (0.7 + 0.5 * h)], { tile: 'fibreGrey', tint: q % 3 ? tones.gum : tones.crimson, seed: h, tileM: 1 });
      }
    });
  };
  const cloud = (put: PutBlock) => {
    vents.forEach((v, i) => {
      const { x, y, z } = frames[i]!, since = film - burst - (v.late ?? 0);
      if (since <= 0) return;
      for (let q = 0; q < puffs; q++) {
        const [h, g, k] = [hash2(q, i, 221), hash2(q, i, 222), hash2(q, i, 223)], tail = q % 3 === 0, t = since - (tail ? 0.12 + 0.7 * h : 0.05 * h), life = tail ? 1 : 1.5;
        if (t <= 0 || t >= life) continue;
        const far = v.size * reach * (0.35 + 0.8 * g) * (1 - Math.exp(-5.5 * t)), wide = v.size * (0.35 + 1.5 * k) * (0.3 + far / (v.size * reach)), a = h * 40;
        const big = v.size * (tail ? 0.1 + 0.12 * g : 0.2 + 0.46 * k * k * g) * (0.5 + 0.8 * clamp01(t / 0.35)) * (1 - smoothstep(life * 0.5, life, t));
        const p = [0, 1, 2].map((c) => v.at[c]! + z.getComponent(c) * far + (x.getComponent(c) * Math.cos(a) + y.getComponent(c) * Math.sin(a)) * wide) as [number, number, number];
        m.makeRotationFromEuler(new THREE.Euler(h * 6 + t * (g - 0.5) * 4, g * 6, k * 6 + t * 2 * (h - 0.5))).setPosition(p[0], p[1], p[2] + v.size * (1.7 * t + 0.8 * t * t));
        const hot = q % 11 === 0;
        put(m, [big, big, big], { tile: hot ? 'plainGrey' : 'grainGrey', tint: hot ? tones.hot : k > 0.72 ? tones.pale : k > 0.4 ? tones.gum : g > 0.4 ? tones.crimson : tones.wine, glow: hot ? 1 : 0.12, seed: h, tileM: 1 });
      }
    });
  };
  return (
    <>
      <Ink id={18} weight={0.9} reach={6} unit={2}>
        <BlockCloud capacity={vents.length * (rim + 1)} write={mouths} />
      </Ink>
      <Ink id={19} weight={0.9} reach={6} unit={2.4}>
        <BlockCloud capacity={vents.length * puffs} write={cloud} />
      </Ink>
    </>
  );
};
