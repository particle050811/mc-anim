// 巨眼射出的品红光束，全是硬边：里面一根方的白芯，一节粗一节细地往前推；外面套着一只只方环，顺着光束一节节打过去；再外面一层平涂的品红光套和绕着转的小方块。
// 打中的地方炸开一圈光刺，碎块往来路和四周溅。power 0～1 是开火的进度：先从眼睛伸到目标，再撑满粗细。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, mod, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import type { Lamp } from '../手书/布光.ts';
import { beatPulse } from '../手书/节拍.ts';
import { Ink } from '../手书/画布.tsx';
import { BlockCloud, PropCloud, type PutBlock, type PutProp } from './块云.tsx';
import { bakeBoxes, fangBoxes } from './盒子.ts';
import { greyTint, type Rgb } from './料.ts';

const tones = { white: greyTint('#fff0fb'), pink: greyTint('#ff9be8'), magenta: greyTint('#f322cf'), deep: greyTint('#8a0c94'), dark: greyTint('#34063e') };
const flareRamp = [[0, '#fff0fb'], [0.3, '#ff9be8'], [0.65, '#f322cf'], [1, '#7a0a90']] as const;
const flare = bakeBoxes(fangBoxes({ length: 1, width: 0.16, bend: 0, steps: 7, tip: 0.18, ramp: flareRamp }).map((box) => ({ ...box, tile: 'plainGrey' as const, glow: 0.9 })));

/** 打中处、沿途照亮周围的灯 */
export const beamLamps = (from: V3, to: V3, width: number, power = 1): Lamp[] => [
  { pos: to, radius: width * 9, color: '#ff62cf', strength: 2.2 * power, wrap: 0.35, glow: 0.5 },
  { pos: [lerp(from[0], to[0], 0.4), lerp(from[1], to[1], 0.4), lerp(from[2], to[2], 0.4)], radius: width * 7, color: '#ff4fc4', strength: 1.1 * power, wrap: 0.35 },
];

export type BeamProps = {
  film: number;
  from: V3;
  to: V3;
  /** 光套有多粗（米），白芯约它的四成 */
  width?: number;
  power?: number;
  /** 打中处削下来的碎块什么颜色（打在雪上就给雪白） */
  debris?: Rgb;
  seed?: number;
};
export const Beam: React.FC<BeamProps> = ({ film, from, to, width = 7, power = 1, debris = greyTint('#eef4ff'), seed = 0 }) => {
  const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), full = way.length(), z = way.clone().normalize();
  const reach = clamp01(power / 0.35), long = full * reach, thick = width * (0.35 + 0.65 * smoothstep(0.25, 0.7, power)) * (1 + 0.12 * beatPulse(film, 5));
  const y = new THREE.Vector3(0, 0, 1).addScaledVector(z, -z.z).normalize(), x = new THREE.Vector3().crossVectors(y, z);
  const basis = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a);
  const m = new THREE.Matrix4(), rest = new THREE.Matrix4();
  const hull = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.05, 0.62), transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  useEffect(() => () => hull.dispose(), [hull]);
  const core = (put: PutBlock) => {
    if (long < 0.5) return;
    // 白芯：一节节粗细不一，整串往前推
    const step = width * 1.5, shift = mod(film * width * 13, step), count = Math.ceil(long / step) + 2;
    for (let i = -1; i < count; i++) {
      const s0 = Math.max(0, i * step + shift), s1 = Math.min(long, (i + 1) * step + shift);
      if (s1 - s0 < 0.05) continue;
      const id = i - Math.floor((film * width * 13) / step), h = hash2(mod(id, 97), 1, seed), w = thick * (mod(id, 3) === 0 ? 0.5 : 0.3 + 0.12 * h);
      put(m.multiplyMatrices(basis, rest.makeTranslation(0, 0, (s0 + s1) / 2)), [w, w, s1 - s0], { tile: 'plainGrey', tint: tones.white, glow: 1.5, seed: h });
      // 贴着白芯的四条粉边，错着来，断断续续
      for (let q = 0; q < 4; q++) {
        const g = hash2(mod(id, 97), 2 + q, seed);
        if (g < 0.35) continue;
        const c = (q * Math.PI) / 2, off = thick * 0.34;
        put(m.multiplyMatrices(basis, rest.makeTranslation(Math.cos(c) * off, Math.sin(c) * off, lerp(s0, s1, 0.5))), [thick * 0.2, thick * 0.2, (s1 - s0) * (0.4 + 0.5 * g)], { tile: 'plainGrey', tint: g > 0.7 ? tones.pink : tones.magenta, glow: 1.1, seed: g });
      }
    }
  };
  const rings = (put: PutBlock) => {
    if (long < width) return;
    // 方环：四根条子拼成一个框，隔一段一只，打得比白芯快
    const gap = width * 2.3, shift = mod(film * width * 17, gap), count = Math.ceil(long / gap) + 1;
    for (let i = 0; i < count; i++) {
      const s = i * gap + shift;
      if (s > long) break;
      const id = mod(i - Math.floor((film * width * 17) / gap), 89), h = hash2(id, 9, seed), r = thick * (0.44 + 0.16 * h) * smoothstep(0, width * 1.2, s), bar = thick * (0.15 + 0.06 * h), deep = width * (0.3 + 0.4 * h);
      for (let q = 0; q < 4; q++) {
        const flat = q % 2 === 0, sign = q < 2 ? 1 : -1;
        rest.makeRotationZ(id * 0.35).multiply(new THREE.Matrix4().makeTranslation(flat ? sign * r : 0, flat ? 0 : sign * r, s));
        put(m.multiplyMatrices(basis, rest), flat ? [bar, r * 2 + bar, deep] : [r * 2 + bar, bar, deep], { tile: 'plainGrey', tint: h > 0.5 ? tones.magenta : tones.deep, glow: 0.95, seed: h, tileM: bar });
      }
    }
    // 绕着转的小方块
    const chips = Math.round(full / width) * 5;
    for (let i = 0; i < chips; i++) {
      const [h, g] = [hash2(i, 11, seed), hash2(i, 12, seed)], s = mod(h * full + film * width * (8 + 9 * g), full);
      if (s > long) continue;
      const turn = g * 40 + film * (3 + 4 * h) * (i % 2 ? 1 : -1), r = thick * (0.72 + 0.5 * h), big = width * (0.08 + 0.12 * g);
      rest.makeRotationZ(turn).multiply(new THREE.Matrix4().makeTranslation(r, 0, s)).multiply(new THREE.Matrix4().makeRotationX(turn * 1.3));
      put(m.multiplyMatrices(basis, rest), [big, big, big * 2.2], { tile: 'plainGrey', tint: i % 3 ? tones.magenta : tones.dark, glow: i % 3 ? 0.9 : 0.1, seed: g });
    }
  };
  const struck = smoothstep(0.3, 0.45, power);
  /** 从 at 出发，绕着 axis 张开 open 弧度的一圈光刺 */
  const burst = (put: PutProp, at: THREE.Vector3, axis: THREE.Vector3, count: number, open: readonly [number, number], size: number, salt: number) => {
    const u = new THREE.Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize(), v = new THREE.Vector3().crossVectors(axis, u);
    for (let i = 0; i < count; i++) {
      const [h, g] = [hash2(i, salt, seed), hash2(i, salt + 1, seed)], turn = ((i + 0.7 * (h - 0.5)) / count) * Math.PI * 2, wide = lerp(open[0], open[1], g);
      const dir = axis.clone().multiplyScalar(Math.cos(wide)).addScaledVector(u, Math.cos(turn) * Math.sin(wide)).addScaledVector(v, Math.sin(turn) * Math.sin(wide));
      const s = size * (0.55 + 0.75 * h) * (1 + 0.22 * Math.sin(film * 24 + i * 2.4)), fat = size * (0.7 + 0.6 * g);
      m.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)).setPosition(at.clone().addScaledVector(dir, thick * 0.16));
      put(m.scale(new THREE.Vector3(fat, fat, s)), { seed: h });
    }
  };
  const flares = (put: PutProp) => {
    if (power <= 0) return;
    burst(put, a, z, 11, [0.7, 1.35], thick * 1.5, 21);
    if (struck > 0) burst(put, new THREE.Vector3(...to), z.clone().negate(), 22, [0.6, 1.62], thick * 2.6 * struck, 31);
  };
  const chunks = (put: PutBlock) => {
    if (struck <= 0) return;
    const back = z.clone().negate(), end = new THREE.Vector3(...to);
    for (let i = 0; i < 46; i++) {
      const [h, g, k] = [hash2(i, 41, seed), hash2(i, 42, seed), hash2(i, 43, seed)], t = mod(film * (0.9 + 0.7 * g) + h, 1);
      const turn = h * 47, wide = 0.5 + 1.1 * g, speed = width * (3.2 + 4.6 * k);
      const dir = back.clone().multiplyScalar(Math.cos(wide)).addScaledVector(x, Math.cos(turn) * Math.sin(wide)).addScaledVector(y, Math.sin(turn) * Math.sin(wide));
      const big = width * (0.1 + 0.2 * k * k) * (1 - smoothstep(0.65, 1, t)) * struck, hot = i % 4 === 0;
      m.makeRotationFromEuler(new THREE.Euler(t * 9 * h, t * 8 * g, turn)).setPosition(end.x + dir.x * speed * t, end.y + dir.y * speed * t, end.z + dir.z * speed * t - width * 3.4 * t * t);
      put(m, [big, big, big], { tile: hot ? 'plainGrey' : 'grainGrey', tint: hot ? tones.pink : debris, glow: hot ? 1.1 : 0.05, seed: k });
    }
  };
  const middle = a.clone().addScaledVector(z, long / 2);
  return (
    <>
      <Ink id={26} weight={0}>
        <BlockCloud capacity={Math.ceil(full / (width * 1.5) + 4) * 5} write={core} castShadow={false} />
      </Ink>
      <Ink id={27} weight={0.7} reach={10} unit={width * 0.35}>
        <BlockCloud capacity={Math.ceil(full / (width * 2.3) + 3) * 4 + Math.round(full / width) * 5} write={rings} castShadow={false} />
        <PropCloud geometry={flare} capacity={33} write={flares} castShadow={false} />
      </Ink>
      <Ink id={28} weight={1} reach={8} unit={width * 0.3}>
        <BlockCloud capacity={46} write={chunks} />
      </Ink>
      {long > 1 && [1.05, 1.5].map((k) => (
        <mesh key={k} material={hull} position={middle} quaternion={new THREE.Quaternion().setFromRotationMatrix(basis)} scale={[thick * k, thick * k, long]}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
      ))}
    </>
  );
};
