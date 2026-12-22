// S13 地缝底：左边是肉、右边是冻土和冰的断面，往左上斜着合拢，只在主角头顶破开一个口，天光从那里斜照到底；尽头一线天，光里飘雪。
// 光斑不是贴上去的：口子就是按 镜头/S13-裂缝 的主光方向挖的，影子自己照出那一块；光柱是几条半透明的台阶边薄片。
// 舞台坐标：主角在原点。镜头在 y = −5.4、胸口高，往里看。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { png } from '@engine/model/贴图.ts';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { beatPulse, beatSec, beatsAt } from '../../手书/节拍.ts';
import { sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import type { ShotFrame } from '../../手书/镜头.ts';
import { Splash, Swarm } from '../方块群.tsx';
import { beatIn, perform, type Cue } from '../戏.ts';
import { Sprouts, type Sprout } from '../血肉植被.tsx';
import { fleshSkin, frostSkin, frostTile, frostTileCount, tileCount, tileOf } from '../肉皮.ts';
import { Spores } from '../孢子.tsx';
import { makeVoxels, noise3, plainGlowMaterial, scaleHex, texelHex } from '../像素体.ts';

import malignantFlesh from 'asset:贴图/血肉方块/malignant_flesh';

/** 缝往哪边歪：和镜头里主光的方向一致（x、y、z），改了主光要一起改 */
const light: V3 = [-0.35, -0.25, 0.9];
const [leanX, leanY] = [light[0] / light[2], light[1] / light[2]];
/** 天光照到地上的那一块：中心和半径（米） */
const pool = { x: 0.3, y: 0.05, rx: 1.2, ry: 1 };
const cell = 0.5;
const tall = 10;

const build = () => {
  const flesh = makeVoxels(), frost = makeVoxels();
  const rough = noise3(61), layer = noise3(67), vein = noise3(71);
  const center = (y: number, z: number) => leanX * z + 0.35 * rough(y / 5, 3, 0);
  // 顺着光往回看都是空的，光才到得了地
  const open = (x: number, y: number, z: number) => Math.hypot((x - leanX * z - pool.x) / (pool.rx + 0.2), (y - leanY * z - pool.y) / (pool.ry + 0.2)) < 1 + 0.16 * rough(x / 1.2, y / 1.2, z / 2.5);
  // 镜头（见 镜头/S13-裂缝）到主角之间不留墙，只让两边画框里各露一条
  const sight = (x: number, y: number, z: number) => y < 0.8 && z < 3 && Math.abs(x - 0.4 + 0.074 * (y + 5.4)) < 0.41 * (y + 5.9);
  for (let k = -1; k < tall / cell; k++) for (let j = -8; j < 22; j++) for (let i = -20; i < 16; i++) {
    const [x, y, z] = [(i + 0.5) * cell, (j + 0.5) * cell, (k + 0.5) * cell];
    const off = x - center(y, z);
    const gap = lerp(2.05, 0.2, clamp01(z / 5.5)) + 0.45 * rough(y / 2.2, z / 1.6, off > 0 ? 9 : -9) + (z < 1 ? 0.3 : 0) + 2.2 * smoothstep(-2, -3.6, y);
    // 尽头封住，只留一道越往上越宽的缝
    const back = y > 7.4 + 0.8 * rough(x / 2, z / 2, 5);
    const crack = Math.abs(x + 0.75 + 0.28 * z + 0.35 * rough(1, z / 1.3, 2)) < 0.12 + 0.13 * z;
    if (k >= 0 && (back ? crack : Math.abs(off) < gap || open(x, y, z) || sight(x, y, z))) continue;
    // 只留表面附近两格，里头看不见
    if (k >= 0 && !back && Math.abs(off) > gap + 1.6 && z < tall - 1 && !open(x - 1, y, z) && !open(x + 1, y, z) && !open(x, y - 1, z) && !open(x, y + 1, z)) continue;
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
    // 它枕着的雪堆，和埋住下半身的那一堆
    const pile = 0.5 * Math.exp(-((x - 0.95) ** 2) / 0.22 - ((y - 0.25) ** 2) / 0.3) + 0.36 * Math.exp(-((x + 0.42) ** 2) / 0.12 - ((y + 0.02) ** 2) / 0.16);
    const snowy = 1 - Math.hypot((x - pool.x) / 1.6, (y - pool.y) / 1.3) + 0.45 * drift(x / 0.8, y / 0.8, 2);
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

/** 光柱：顺着主光一条条，每条三层套着、边是台阶，两头淡出去 */
const shafts = () => {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const steps = 10, long = 4.2;
  const strength = (t: number) => smoothstep(0, 0.3, t) * (1 - 0.45 * t);
  for (let n = 0; n < 8; n++) {
    const x = pool.x + (hash2(n, 3) * 2 - 1) * pool.rx * 0.8, y = pool.y + (n / 7 - 0.5) * 1.6 * pool.ry, wide = 0.05 + 0.2 * hash2(n, 5) ** 1.6;
    for (const layer of [1, 0.66, 0.33]) for (let s = 0; s < steps; s++) {
      const base = pos.length / 3;
      for (const [t, side] of [[s, -1], [s, 1], [s + 1, 1], [s + 1, -1]] as const) {
        const z = 0.1 + (t / steps) * long, k = 0.024 * strength(t / steps);
        pos.push(x + side * wide * layer + leanX * z, y + leanY * z, z);
        col.push(0.6 * k, 0.82 * k, 1.15 * k);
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
  { at: [-1.35, 0.9, 0.3], kind: 'polyp', shape: 2, scale: 1.1 },
  { at: [-1.7, -0.7, 0.4], kind: 'polyp', shape: 1, scale: 1.3 },
  { at: [1.65, 1.5, 0.4], kind: 'spikes', shape: 2, scale: 1.4 },
  { at: [-0.85, 2.6, 0.2], kind: 'spikes', shape: 0, scale: 1.3 },
  { at: [1.5, -1.6, 0.25], kind: 'spikes', shape: 1, scale: 0.9 },
];
/** 从肉壁上垂下来的筋：起点、几节 */
const cords: readonly (readonly [number, number, number, number])[] = [[-2.1, 1.2, 2.6, 7], [-2.5, 2.8, 3.2, 9], [-1.9, 4.2, 3.4, 8], [0.7, 3.6, 3.5, 6], [-2.2, -0.9, 2.5, 5], [1.4, 5.4, 3.3, 7]];
const powder = new THREE.Color('#f4f9ff');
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
      <Spores center={[-0.35, 0.2, 1.6]} size={[2.6, 3.4, 3.4]} film={film} cam={frame.cam} count={90} snow={0.96} wind={[0.12, 0.02, -0.15]} />
    </>
  );
};

// ---------- 主角 ----------
/** tip 是整只往画面右边倒下去几度，lie 是躺着的样子；头和两条手的意思同角色姿势；shake 是使劲时的抖 */
type FallPose = { tip: number; roll: number; headRoll: number; headPitch: number; headYaw: number; raiseL: number; swingL: number; raiseR: number; swingR: number; shake: number; squash: number };
const lie: FallPose = { tip: 56, roll: 6, headRoll: 14, headPitch: 14, headYaw: -8, raiseL: 6, swingL: 62, raiseR: -48, swingR: 30, shake: 0, squash: 0 };
/** 抽一下，撑一下，没撑起来：第 2 拍整个一抽；第 3 拍左手杵着地把身子撑起来、抬头看光，越撑越抖；第 4 拍手一滑，摔回去 */
const struggle: readonly Cue<FallPose>[] = [
  [2, { tip: 51, roll: 0, headRoll: -4, headPitch: 2, raiseR: 4, swingR: 58 }, { lead: 0.12, wind: 0, over: 0.3 }],
  [2.34, { tip: 56, roll: 6, headRoll: 14, headPitch: 15, raiseR: -46, swingR: 34 }, { lead: 0.24, soft: true }],
  [2.6, { raiseL: -30, swingL: 24 }, { lead: 0.24, soft: true }],
  [3, { tip: 32, roll: -3, headRoll: -20, headPitch: -16, headYaw: 10, raiseL: -60, swingL: 4, raiseR: -12, swingR: 52 }, { lead: 0.4, wind: 0.1, over: 0.12 }],
  [3.62, { tip: 28, shake: 1, headRoll: -24, headPitch: -20 }, { lead: 0.5, soft: true }],
  [3.8, { raiseL: -20, swingL: 46 }, { lead: 0.1, wind: 0 }],
  [4, { tip: 60, roll: 9, headRoll: 24, headPitch: 22, headYaw: -10, raiseL: 8, swingL: 66, raiseR: 26, swingR: 40, shake: 0, squash: -0.07 }, { lead: 0.24, wind: 0, over: 0.14 }],
  [4.5, { tip: 57, headRoll: 16, headPitch: 18, raiseR: -46, swingR: 32, squash: 0 }, { lead: 0.44, soft: true }],
];
const fallAt = (film: number, start: number) => perform(lie, struggle, beatIn(film, start));
/** 撑起来几成，心跟着它往上让 */
export const headLift = (film: number, start: number) => clamp01((lie.tip - fallAt(film, start).tip) / 26);
/** 歪倒在雪堆里，枕着右边那堆雪，下半身埋住。角色组件的 roll 是脚不动、逐节歪，倒不下去，所以在外面整只转。start 是第 1 拍 */
export const FallenHero: React.FC<{ film: number; start: number }> = ({ film, start }) => {
  const p = fallAt(film, start), breath = 0.8 * Math.sin((beatsAt(film) / 4) * Math.PI), quiver = p.shake * Math.sin(film * 62);
  const pose: React.ComponentProps<typeof SnowGolem>['pose'] = {
    roll: [2, p.roll + breath + 1.2 * quiver, p.headRoll - 2 * quiver],
    pitch: [-3, 3, p.headPitch + 1.4 * quiver],
    headYaw: p.headYaw,
    squash: p.squash,
    left: { raise: p.raiseL + 2.5 * quiver, swing: p.swingL },
    right: { raise: p.raiseR, swing: p.swingR },
  };
  return (
    <group position={[-0.3, 0.02, 0.04]} rotation={[0, rad(p.tip + quiver), 0]}>
      <SnowGolem at={[-0.34, 0, 0]} yaw={16} pose={pose} hurt={{ crack: true, bite: true }} />
    </group>
  );
};
/** 身子一动，积在南瓜和肩上的雪扑簌簌掉下来：抽的时候一点，撑起来的时候一大把 */
export const ShakenSnow: React.FC<{ film: number; start: number }> = ({ film, start }) => {
  const turn = new THREE.Quaternion(), axis = new THREE.Vector3(), beat = beatIn(film, start);
  return (
    <Ink id={6} weight={0.5} reach={1.5}>
      <Swarm
        max={80}
        write={(put) => {
          for (const [at, count, x, z] of [[2, 18, 0.72, 1.2], [3, 46, 0.45, 1.5]] as const) {
            const t = (beat - at) * beatSec + 0.05;
            if (t < 0 || t > 1) continue;
            for (let i = 0; i < count; i++) {
              const r = (k: number) => hash2(i, 733 + at, k), late = 0.14 * r(1), s = t - late;
              if (s < 0) continue;
              const p = [x + (r(2) - 0.5) * 0.75 + (r(3) - 0.35) * 0.9 * s, -0.12 + (r(4) - 0.5) * 0.6 - 0.7 * r(5) * s, z - 0.25 * r(6) + (0.5 + 1.1 * r(7)) * s - 4.6 * s * s];
              if (p[2]! < 0.35) continue;
              axis.set(r(8) - 0.5, r(9) - 0.5, r(10) - 0.5).normalize();
              put(p, lerp(0.025, 0.075, r(11) ** 2), powder, turn.setFromAxisAngle(axis, 6 * r(12) + 7 * s));
            }
          }
        }}
      />
      {/* 摔回雪堆里，溅起来一圈 */}
      <Splash at={[0.78, -0.1, 0.45]} sec={(beat - 4) * beatSec} count={56} dir={[0.1, -0.3, 1]} wide={1.1} speed={[0.9, 3]} size={[0.025, 0.085]} gravity={7} floor={0.32} life={0.8} colors={[powder]} from={0.35} seed={4} />
    </Ink>
  );
};
/** 半颗心一闪一闪用的节奏：0～1 */
export const faintHeart = (film: number) => 0.25 + 0.75 * beatPulse(film, 2.4, 0) * (Math.floor(beatsAt(film)) % 2 ? 0.55 : 1);
