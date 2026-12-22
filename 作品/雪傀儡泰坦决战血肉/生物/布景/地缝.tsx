// S13 地缝底：左边是肉、右边是冻土和冰的断面，往左上斜着裂开，天光正好顺着缝斜照到底，落在主角身上；尽头一线天，光里飘雪。
// 光带不是贴上去的：缝就是按 镜头/S13-裂缝 的主光方向歪的，影子自己照出那一条；光柱是几片半透明的硬边薄片。
// 舞台坐标：主角在原点。镜头在 y = −5.4、胸口高，往里看。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import type { GolemPose } from '../../角色/雪傀儡.tsx';
import { beatPulse, beatsAt } from '../../手书/节拍.ts';
import { sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import type { ShotFrame } from '../../手书/镜头.ts';
import { Swarm } from '../方块群.tsx';
import { Sprouts, type Sprout } from '../血肉植被.tsx';
import { fleshSkin, frostSkin, frostTile, frostTileCount, tileCount, tileOf } from '../肉皮.ts';
import { Spores } from '../孢子.tsx';
import { makeVoxels, noise3, plainGlowMaterial, scaleHex, texelHex } from '../像素体.ts';

import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';

/** 缝往哪边歪：和镜头里主光的方向一致（x、y、z），改了主光要一起改 */
const light: V3 = [-0.35, -0.25, 0.9];
const cell = 0.5;
const tall = 10;

const build = () => {
  const flesh = makeVoxels(), frost = makeVoxels();
  const rough = noise3(61), layer = noise3(67), vein = noise3(71);
  const center = (y: number, z: number) => (light[0] / light[2]) * z + 0.45 * rough(y / 5, 3, 0);
  for (let k = -1; k < tall / cell; k++) for (let j = -8; j < 22; j++) for (let i = -20; i < 16; i++) {
    const [x, y, z] = [(i + 0.5) * cell, (j + 0.5) * cell, (k + 0.5) * cell];
    const off = x - center(y, z);
    const gap = lerp(2.35, 0.5, clamp01(z / 8)) + 0.55 * rough(y / 2.2, z / 1.6, off > 0 ? 9 : -9) + (z < 1 ? 0.35 : 0);
    // 尽头封住，只留一道越往上越宽的缝
    const back = y > 7.4 + 0.8 * rough(x / 2, z / 2, 5);
    const crack = Math.abs(x - 0.35 - 0.12 * z + 0.4 * rough(1, z / 1.3, 2)) < 0.16 + 0.11 * z;
    if (k >= 0 && (back ? crack : Math.abs(off) < gap)) continue;
    // 只留表面附近两格，里头看不见
    if (k >= 0 && !back && Math.abs(off) > gap + 1.6 && z < tall - 1) continue;
    const eaten = vein(x / 2.2, y / 2.2, z / 2.2) + (off < 0 ? 0.55 : -0.42) - (z - 2) * 0.03;
    if (eaten > 0) {
      const n = rough(x / 1.4 + 20, y / 1.4, z / 1.4);
      flesh.set(i, j, k, n > 0.3 ? tileOf.malignant : n < -0.4 ? tileOf.throat : Math.abs(vein(x + 9, y, z * 2)) < 0.12 ? tileOf.smooth : tileOf.primal);
    } else {
      const s = z + 0.7 * layer(x / 3, y / 3, 0);
      const ice = Math.abs(layer(x / 2.6 + 7, y / 2.6, z / 0.9)) < 0.16;
      frost.set(i, j, k, s > 6.4 ? frostTile.snow : ice || (s > 3.6 && s < 4.6) ? (hash2(i, k, j) > 0.3 ? frostTile.ice : frostTile.darkIce) : s < 1.1 ? frostTile.darkDirt : frostTile.dirt);
    }
  }
  return { flesh: flesh.tileGeometry(cell, [0, 0, 0], tileCount), frost: frost.tileGeometry(cell, [0, 0, 0], frostTileCount) };
};

/** 缝底的碎肉和残雪：八分之一米一格的高低。雪留在光照得到的那一条上，主角半埋在里头 */
const rubble = () => {
  const c = 0.125, v = makeVoxels(), image = png(malignantFlesh);
  const bump = noise3(83), clump = noise3(89), drift = noise3(97);
  const heightAt = (i: number, j: number) => {
    const [x, y] = [(i + 0.5) * c, (j + 0.5) * c];
    const lumps = Math.max(0, 0.28 * bump(x / 0.7, y / 0.7, 0) + 0.3 * clump(x / 1.7, y / 1.7, 1)) + 0.05;
    const side = 0.55 * smoothstep(1.2, 2.6, Math.abs(x)) + 0.35 * smoothstep(-2.4, -3.8, y) * smoothstep(0.4, 1.5, Math.abs(x - 0.3));
    const pile = 0.36 * Math.exp(-((x - 0.5) ** 2) / 0.42 - ((y - 0.2) ** 2) / 0.35);
    const snowy = 1 - Math.hypot((x - 0.1) / 1.25, (y + 0.05) / 1.05) + 0.5 * drift(x / 0.8, y / 0.8, 2);
    return { snow: snowy > 0.12, h: Math.max(1, Math.round((lumps * (snowy > 0.12 ? 0.35 : 1) + side + pile + (snowy > 0.12 ? 0.12 : 0)) / c)) };
  };
  for (let i = -26; i < 26; i++) for (let j = -34; j < 60; j++) {
    const { h, snow } = heightAt(i, j);
    const low = Math.min(h - 1, heightAt(i + 1, j).h, heightAt(i - 1, j).h, heightAt(i, j - 1).h, heightAt(i, j + 1).h);
    for (let k = Math.max(0, low); k < h; k++) {
      const grain = hash2(i, j, k);
      const red = texelHex(image, i * 2 + k, j * 2 + k * 3)!;
      v.set(i, j, k, snow ? (grain > 0.8 ? 0xd9ecf7 : 0xffffff) : grain > 0.965 ? 0xe8d2b0 : scaleHex(red, k === h - 1 ? 1 : 0.7));
    }
  }
  return v.geometry(c);
};

/** 光柱：顺着主光的几片薄片，前后错开、宽窄不一，叠起来中间亮两边淡，边是硬的 */
const shafts = () => {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const steps = 5;
  for (let n = 0; n < 9; n++) {
    const y = -1.5 + n * 0.42, x = -0.45 + 0.9 * hash2(n, 3), wide = 0.16 + 0.42 * hash2(n, 5);
    for (let s = 0; s < steps; s++) {
      const base = pos.length / 3;
      for (const [t, side] of [[s, -1], [s, 1], [s + 1, 1], [s + 1, -1]] as const) {
        const z = 0.15 + (t / steps) * 6.5;
        pos.push(x + side * wide + (light[0] / light[2]) * z, y + (light[1] / light[2]) * z, z);
        const k = 0.035 + 0.02 * s;
        col.push(0.62 * k, 0.8 * k, 1.1 * k);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
};
const resources = () => ({ ...build(), rubble: rubble(), shafts: shafts(), beam: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }) });
let shared: ReturnType<typeof resources> | null = null;

const sprouts: readonly Sprout[] = [
  { at: [-1.5, 0.7, 0.35], kind: 'bud', scale: 1.1 },
  { at: [-1.95, -0.6, 0.45], kind: 'polyp', shape: 1, scale: 1.3 },
  { at: [1.75, 1.4, 0.4], kind: 'spikes', shape: 2, scale: 1.5 },
  { at: [-0.95, 2.6, 0.2], kind: 'spikes', shape: 0, scale: 1.3 },
  { at: [1.35, -1.5, 0.25], kind: 'polyp', shape: 2, scale: 1 },
];
/** 从肉壁上垂下来的筋：起点、几节 */
const cords: readonly (readonly [number, number, number, number])[] = [[-2.1, 1.2, 2.6, 7], [-2.5, 2.8, 3.2, 9], [-1.9, 4.2, 3.4, 8], [0.7, 3.6, 3.5, 6], [-2.2, -0.9, 2.5, 5], [1.4, 5.4, 3.3, 7]];
const cordColors = ['#3d0b1a', '#5d162b', '#8a2a44'].map((c) => new THREE.Color(c));

export const CreviceSet: React.FC<{ film: number; frame: ShotFrame }> = ({ film, frame }) => {
  const r = useMemo(() => (shared ??= resources()), []);
  const turn = new THREE.Quaternion(), euler = new THREE.Euler();
  return (
    <>
      <mesh geometry={r.flesh} material={fleshSkin()} castShadow receiveShadow />
      <mesh geometry={r.frost} material={frostSkin()} castShadow receiveShadow />
      <mesh geometry={r.rubble} material={plainGlowMaterial()} castShadow receiveShadow />
      <mesh geometry={r.shafts} material={r.beam} />
      <Ink id={4} weight={0.8} reach={1.5}>
        <Sprouts list={sprouts} film={film} groove={0.5} />
        <Swarm
          max={80}
          shadow
          write={(put) => {
            for (const [n, [x, y, z, joints]] of cords.entries()) {
              const p = [x, y, z];
              for (let k = 0; k < joints; k++) {
                const a = 0.035 * sway(film, { delay: 0.06 * k + 0.05 * n }) * (k + 1);
                const long = 0.2, dx = Math.sin(a) * long, dz = -Math.cos(a) * long;
                put([p[0]! + dx / 2, p[1]!, p[2]! + dz / 2], [0.085 - 0.006 * k, 0.085 - 0.006 * k, long * 1.1], cordColors[(k + n) % 3]!, turn.setFromEuler(euler.set(0, -a, 0)));
                p[0]! += dx;
                p[2]! += dz;
              }
            }
          }}
        />
      </Ink>
      <Spores center={[-0.7, 0.6, 1.9]} size={[2.6, 5, 4.4]} film={film} cam={frame.cam} count={110} snow={0.94} wind={[0.12, 0.02, -0.2]} minPixels={3.5} />
    </>
  );
};

/** 主角歪倒的样子：半身埋在残雪里，靠着右边的雪堆。twitch 那一拍头动一下（分镜第 3 拍） */
export const crevicePose = (film: number, twitch: number): { at: V3; yaw: number; pose: GolemPose } => {
  const t = film - twitch;
  const jerk = t < 0 ? 0 : Math.exp(-3.2 * t) * Math.cos(t * 13) + 0.35 * clamp01(t * 6);
  const breath = 0.6 * Math.sin((beatsAt(film) / 4) * Math.PI);
  return {
    at: [-0.18, 0, 0.06],
    yaw: 24,
    pose: { roll: [44 + breath, 9, 10 - 13 * jerk], pitch: [-6, 4, 14 - 10 * jerk], headYaw: -10 + 7 * jerk, left: { raise: -8, swing: 24 }, right: { raise: 12 + 4 * jerk, swing: 38 } },
  };
};
/** 半颗心一闪一闪用的节奏：0～1 */
export const faintHeart = (film: number) => 0.25 + 0.75 * beatPulse(film, 2.4, 0) * (Math.floor(beatsAt(film)) % 2 ? 0.55 : 1);
