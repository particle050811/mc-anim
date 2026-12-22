// 血肉块：小的用 Biomancy 原模型（嘴凹进去、牙凸出来、眼珠鼓出来），随拍压扁再弹起；大的是一只十米高的原始血肉块，
// 按半米的格子重新搭（原模型只有 16 像素宽，放到十米一个像素有六十厘米，糊成一片），嘴是一圈会收放的唇肉，里头四圈牙。
// 站着的时候只压扁、拉长、斜着晃，底面贴着地；只有自己的戏里写了蹦（戏.ts 的 leap）才离地。朝向同角色/雪傀儡.tsx：yaw 0 = 朝 −y。
// 长眼的那种眼珠子会转：贴图上的瞳孔抹成眼白，另放一颗能挪的。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, lerp, rad, smoothstep } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { boneEuler, boneGeometry, type BedrockBone } from '@engine/model/基岩骨骼.ts';
import { png } from '@engine/model/贴图.ts';
import { pixelTexture } from '../角色/像素箱.ts';
import { beatPulse, beatsAt } from '../手书/节拍.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { eyeRed, findSpots, fleshPalette, makeSkinMaterial, reliefGeometry, repaint, type Relief, type Spot } from './浮雕.ts';
import { blendHex, makeGlowMaterial, makeVoxels, noise3, plainGlowMaterial, scaleHex, type Voxels } from './像素体.ts';
import { front, maw } from './补光.ts';
import { fleshSkin, tileCount, tileOf } from './肉皮.ts';

import blobModel from 'asset:模型/血肉重铸/肉块';
import primordialTexture from 'asset:贴图/血肉重铸/肉块';
import hostileTexture from 'asset:贴图/血肉方块/flesh_blob_hostile';
import watcherTexture from 'asset:贴图/血肉方块/flesh_blob_watcher';

// ---------- 小血肉块 ----------
export type BlobSkin = 'primordial' | 'hostile' | 'watcher';
type BlobPart = { name: string; geometry: THREE.BufferGeometry; pivot: V3 };
type BlobRig = { map: THREE.Texture; body: BlobPart; turn: THREE.Euler; lumps: BlobPart[]; eyes: (Spot & { pivot: V3 })[] };

const blobRelief = (color: number, x: number, y: number): Relief | null => {
  if (fleshPalette.bone.has(color)) return { rise: 1.1 };
  if (fleshPalette.eyeWhite.has(color)) return { rise: 0.9, glow: 1 };
  if (fleshPalette.pupil.has(color)) return { rise: 0.9, glow: 0.05 };
  if (fleshPalette.spark.has(color)) return { rise: 0.4, glow: 0.5 };
  // 嘴在展开图左上角那一面，越靠喉咙越亮
  if (fleshPalette.maw.has(color) && x < 16 && y < 16) return { rise: -3.4, glow: 0.5 * clamp01(1.15 - Math.hypot(x - 7.5, y - 7) / 5.5) };
  return null;
};
const blobRigs = new Map<BlobSkin, BlobRig>();
const blobRigOf = (skin: BlobSkin) => {
  let rig = blobRigs.get(skin);
  if (rig) return rig;
  const painted = png(skin === 'hostile' ? hostileTexture : skin === 'watcher' ? watcherTexture : primordialTexture);
  const image = repaint(painted, fleshPalette.pupil, 0xebe7e7), eyes: BlobRig['eyes'] = [];
  const model = blobModel as unknown as { texW: number; texH: number; bones: BedrockBone[] };
  const parts = model.bones.flatMap((bone): BlobPart[] => {
    const flat = boneGeometry(bone, model.texW, model.texH);
    if (!flat) return [];
    const pivot: V3 = [-bone.pivot[0], bone.pivot[1], bone.pivot[2]];
    if (skin === 'watcher') eyes.push(...findSpots(flat, painted, (color) => fleshPalette.eyeWhite.has(color) || fleshPalette.pupil.has(color)).map((spot) => ({ ...spot, pivot })));
    return [{ name: bone.name, geometry: reliefGeometry(flat, image, 1, blobRelief), pivot }];
  });
  const body = parts.find((part) => part.name === 'body')!;
  const turn = boneEuler(model.bones.find((bone) => bone.name === 'body')!.rotation ?? [0, 0, 0]);
  rig = { map: pixelTexture(image), body, turn, lumps: parts.filter((part) => part !== body), eyes };
  blobRigs.set(skin, rig);
  return rig;
};

export type BlobPose = {
  /** 摆动剩几成 */
  groove: number;
  /** 竖向压扁（负）或拉长 */
  squash: number;
  /** 每高 1 米往正面、往左探出去几米 */
  lean: number;
  side: number;
  /** 拧几度 */
  twist: number;
  /** 离地几米、往前走了几米 */
  hop: number;
  ahead: number;
  /** 眼珠盯住 gazeAt 几成：0 = 各看各的乱转，1 = 全盯着 */
  stare: number;
  /** 喉咙多亮几倍 */
  flare: number;
};
export const blobRest: BlobPose = { groove: 1, squash: 0, lean: 0, side: 0, twist: 0, hop: 0, ahead: 0, stare: 0, flare: 0 };

export type BlobProps = {
  skin?: BlobSkin;
  /** 底面中心，z 就是地面高度 */
  at: V3;
  yaw?: number;
  /** 1 = 一米见方 */
  scale?: number;
  /** 全片秒 */
  film: number;
  seed?: number;
  groove?: number;
  flip?: boolean;
  /** 眼睛和喉咙的红光，刻度同血肉家畜 */
  eyes?: number;
  ink?: number;
  /** 描边远近的倍数（见 手书/受光.ts）。站在虚焦里的给 0.3～0.4，就不描边 */
  inkReach?: number;
  /** 演到哪个姿势：戏.ts 的 perform、leap */
  pose?: Partial<BlobPose>;
  /** 盯着场景里哪一点 */
  gazeAt?: V3;
};

const iris = new THREE.MeshBasicMaterial({ color: '#0b0204' }), irisBox = new THREE.BoxGeometry(1, 1, 1);
export const FleshBlob: React.FC<BlobProps> = ({ skin = 'hostile', at, yaw = 0, scale = 1, film, seed = 0, groove = 1, flip = false, eyes = 0, ink = 6, inkReach = 2, pose, gazeAt }) => {
  const rig = useMemo(() => blobRigOf(skin), [skin]);
  const paint = useMemo(() => makeSkinMaterial(rig.map), [rig]);
  useEffect(() => () => paint.material.dispose(), [paint]);
  const p: BlobPose = { ...blobRest, ...pose };
  paint.glow.value = eyes * (1 + p.flare);
  paint.tint.value.copy(eyeRed);

  const own = Math.max(1e-3, groove * p.groove * lerp(0.85, 1.2, hash2(seed, 1)));
  const delay = 0.04 * hash2(seed, 2);
  const s = sway(film, { delay, lead: lerp(0.38, 0.5, hash2(seed, 3)), flip, overshoot: 0.24 }) * own;
  // 甩过中线时拉长，拍上落定时拍扁
  const q = Math.max(0.35, 1 + beatSquash(film, 0.24 * own, delay) + 0.1 * own * (1 - Math.min(1, Math.abs(s / own))) + p.squash);
  const w = 1 / Math.sqrt(q);
  const jelly = new THREE.Matrix4().set(w, -0.26 * s - p.side, 0, 0, 0, q, 0, 0, 0, 0.05 * (q - 1) - p.lean, w, 0, 0, 0, 0, 1);
  const facing = rad(yaw), face = rad(yaw + p.twist);
  const place: V3 = [at[0] + Math.sin(facing) * p.ahead, at[1] - Math.cos(facing) * p.ahead, at[2] + p.hop];

  // 眼珠：乱看的时候每只各隔半拍多换一个方向，盯人的时候一只接一只转过来
  const local = new THREE.Vector3();
  if (gazeAt) {
    const model = new THREE.Matrix4().makeRotationZ(face).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI, 'ZYX'))).multiply(new THREE.Matrix4().makeRotationFromEuler(rig.turn));
    local.set(gazeAt[0] - place[0], gazeAt[1] - place[1], gazeAt[2] - place[2] - 0.5 * scale).normalize().transformDirection(model.invert());
  }
  const pupils = rig.eyes.map((eye, i) => {
    const t = beatsAt(film) * lerp(1.1, 1.9, hash2(i, seed, 61)) + hash2(i, seed, 62), k = Math.floor(t), ease = smoothstep(0, 0.16, t - k);
    const roam = (axis: number) => lerp(hash2(k - 1, i * 7 + axis, seed + 63), hash2(k, i * 7 + axis, seed + 63), ease) * 2 - 1;
    const locked = clamp01(p.stare * (1 + 0.45 * rig.eyes.length) - 0.45 * i);
    const [rx, ry] = [Math.max(0, eye.w / 2 - 1), Math.max(0, eye.h / 2 - 1)];
    const [x, y] = [lerp(roam(1), clamp(local.dot(eye.u) * 2, -1, 1), locked) * rx, lerp(roam(2), clamp(local.dot(eye.v) * 2, -1, 1), locked) * ry];
    const at3 = eye.center.clone().addScaledVector(eye.u, x).addScaledVector(eye.v, y).addScaledVector(eye.normal, 0.95).add(new THREE.Vector3(...eye.pivot));
    return <mesh key={i} geometry={irisBox} material={iris} position={at3} scale={[0, 1, 2].map((c) => 0.35 + 1.75 * (1 - Math.abs(eye.normal.getComponent(c)))) as V3} />;
  });
  return (
    <Ink id={ink} weight={1} reach={inkReach}>
      <group position={place} rotation={[0, 0, face]} scale={scale}>
        <group rotation={[Math.PI / 2, 0, Math.PI, 'ZYX']} scale={1 / 16}>
          <group matrixAutoUpdate={false} matrix={jelly}>
            <group rotation={rig.turn}>
              <mesh geometry={rig.body.geometry} material={paint.material} position={rig.body.pivot} castShadow receiveShadow />
              {rig.lumps.map((part, i) => (
                <mesh key={part.name} geometry={part.geometry} material={paint.material} position={part.pivot} scale={1 + 0.2 * own * beatPulse(film - delay - 0.025 * (i % 4), 5)} castShadow receiveShadow />
              ))}
              {pupils}
            </group>
          </group>
        </group>
      </group>
    </Ink>
  );
};

// ---------- 十米高的原始血肉块 ----------
const cell = 0.5;
/** 身子：圆角方块，一层层垂下来的肉褶，几个大瘤子，正面挖出喉咙、口子外面堆两圈唇肉 */
const giantBody = (): Voxels => {
  const v = makeVoxels();
  const bumpy = noise3(41), patch = noise3(77);
  const lumps: readonly (readonly [number, number, number, number, number, number])[] = [
    // 中心 x、y、z，半边长 x、y、z
    [-4.6, -3.2, 1.3, 1.6, 1.8, 1.5],
    [4.9, -2.4, 7.1, 1.3, 1.9, 1.4],
    [4.4, 1.6, 2.4, 1.7, 1.9, 1.7],
    [-4.8, 1.2, 6.6, 1.5, 2.1, 1.8],
    [1.9, -0.6, 9.7, 1.9, 2.0, 1.2],
    [-2.7, 0.9, 9.6, 1.4, 1.5, 1.0],
  ];
  for (let k = 0; k < 24; k++) for (let j = -13; j < 13; j++) for (let i = -15; i < 15; i++) {
    const [x, y, z] = [(i + 0.5) * cell, (j + 0.5) * cell, (k + 0.5) * cell];
    // 肉褶：每 2.4 米一道，往下坠，上缓下急
    const fold = ((z / 2.4 + 0.12 * bumpy(x / 6, y / 6, 0)) % 1 + 1) % 1;
    const sag = 0.42 * (1 - fold) ** 1.6 + 0.55 * Math.max(0, 1 - z / 1.4);
    const [hx, hy] = [4.75 + sag, 4.35 + sag];
    const shape = Math.abs(x / hx) ** 5 + Math.abs(y / hy) ** 5 + Math.abs((z - 4.3) / 5.35) ** 5;
    const inside = shape < 1 + 0.4 * bumpy(x / 3.1, y / 3.1, z / 3.1);
    const lump = lumps.some(([cx, cy, cz, rx, ry, rz]) => Math.abs((x - cx) / rx) ** 4 + Math.abs((y - cy) / ry) ** 4 + Math.abs((z - cz) / rz) ** 4 < 1);
    const r = Math.hypot(x, z - maw.z), angle = Math.atan2(z - maw.z, x);
    const into = y - front;
    // 口子外两圈唇肉，按牙的个数起伏
    const gum = r > maw.rim - 0.1 && r < 4.45 && into > -(0.6 + 0.5 * (0.5 + 0.5 * Math.cos(angle * 14))) && into < 0.6 && z > 0.4;
    const crease = r > 4.95 && r < 5.6 && into > -0.55 && into < 0.6 && Math.abs(x) < 5 && z > 0.4 && z < 9.6;
    if (!inside && !lump && !gum && !crease) continue;
    if (into > -1.2 && into < maw.depth && r < maw.rim - 0.32 * Math.max(0, into)) continue;
    const spot = patch(x / 1.9, y / 1.9, z / 1.9);
    let tile = tileOf.primal;
    if (into > 0.4 && into < maw.depth + 1 && r < 4.3) tile = into > 2.6 ? tileOf.deep : tileOf.throat;
    else if (gum) tile = tileOf.smooth;
    else if (lump) tile = spot > 0.1 ? tileOf.malignant : tileOf.porous;
    else if (fold < 0.2) tile = tileOf.throat;
    else if (spot > 0.34) tile = tileOf.malignant;
    else if (spot < -0.42) tile = tileOf.porous;
    v.set(i, j, k, tile);
  }
  return v;
};

/** 一瓣唇肉：从口子边往嘴里伸，u 往圆心、宽窄按扇形收，四分之一米一格 */
const lipCell = 0.25, lipLength = 10, petals = 14;
const lipPetal = (seed: number) => {
  const v = makeVoxels();
  for (let u = 0; u < lipLength; u++) {
    const r = maw.rim - (u + 0.5) * lipCell;
    const wide = Math.max(1, Math.round((r * Math.tan(Math.PI / petals) + 0.1) / lipCell));
    const thick = 2 + (u % 3 === 0 ? 1 : 0) + (u > lipLength - 3 ? 1 : 0);
    for (let s = -wide; s < wide; s++) for (let f = 0; f < thick; f++) {
      if (f === thick - 1 && (s === -wide || s === wide - 1)) continue;
      v.set(-u - 1, -f - 1, s, hash2(u + seed * 31, s + 9) > 0.72 ? tileOf.malignant : u % 3 === 1 ? tileOf.throat : tileOf.smooth);
    }
  }
  return v.tileGeometry(lipCell, [0, 0, 0], tileCount);
};

/** 牙：八分之一米一格，往里弯，根上发暗、尖上发白，蹭着血 */
const toothGeometry = (length: number, base: number, seed: number) => {
  const v = makeVoxels();
  for (let n = 0; n < length; n++) {
    const t = n / (length - 1);
    const w = Math.max(1, Math.round(base * (1 - t) ** 0.75));
    const bend = Math.round(1.6 * t * t * (length / 10));
    for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) {
      const k = hash2(i * 13 + n, j * 7 + seed, seed);
      const ivory = blendHex(0xb08d6f, 0xfff0d8, clamp01(t * 1.25 + 0.1));
      const blood = t < 0.34 - 0.2 * k ? 0.75 : k > 0.93 ? 0.35 : 0;
      v.set(i - Math.floor(w / 2), j - Math.floor(w / 2) - bend, n, blendHex(scaleHex(ivory, 0.9 + 0.14 * k), 0x7a1626, blood));
    }
  }
  return v.geometry(0.125);
};

/** 喉咙底：一块往外透红光的肉，中间最亮 */
const gullet = () => {
  const v = makeVoxels();
  for (let i = -9; i < 9; i++) for (let k = -9; k < 9; k++) {
    const r = Math.hypot(i + 0.5, k + 0.5);
    if (r > 9) continue;
    const n = hash2(i, k, 5), hot = clamp01(1.1 - r / 9 + 0.3 * (n - 0.5));
    v.set(i, Math.round(hot * -2), k, blendHex(blendHex(0x3a0510, 0xff3a2a, Math.min(1, hot * 1.25)), 0xffd2a0, clamp01((hot - 0.62) / 0.4)), 0.15 + 1.5 * hot ** 2);
  }
  return v.geometry(0.25);
};

const rings = [
  { teeth: 14, depth: -0.15, radius: 0, tilt: [14, 30], size: 0, phase: 0 },
  { teeth: 12, depth: 1.1, radius: -0.35, tilt: [6, 24], size: 1, phase: 0.5 },
  { teeth: 10, depth: 2.2, radius: -0.85, tilt: [0, 16], size: 1, phase: 0.2 },
  { teeth: 8, depth: 3.2, radius: -1.35, tilt: [-4, 16], size: 2, phase: 0.7 },
] as const;

const giantResources = () => {
  return {
    skin: fleshSkin(),
    body: giantBody().tileGeometry(cell, [0, 0, 0], tileCount),
    lips: [lipPetal(1), lipPetal(2), lipPetal(3)],
    teeth: [toothGeometry(12, 5, 1), toothGeometry(9, 4, 2), toothGeometry(7, 3, 3)],
    gum: (() => {
      const v = makeVoxels();
      for (let i = -2; i < 2; i++) for (let j = -2; j < 1; j++) for (let k = -1; k < 2; k++) v.set(i, j, k, hash2(i + 7, j * 5 + k) > 0.5 ? tileOf.throat : tileOf.smooth);
      return v.tileGeometry(0.25, [0, 0, 0], tileCount);
    })(),
    gullet: gullet(),
  };
};
let giant: ReturnType<typeof giantResources> | null = null;

export type GiantBlobProps = {
  /** 底面中心，z 就是地面高度。scale 1 时宽 11、深 10、高 11 米 */
  at: V3;
  yaw?: number;
  scale?: number;
  /** 全片秒 */
  film: number;
  /** 张嘴 0～1。0 时外圈的牙在当中咬合 */
  mouth?: number;
  groove?: number;
  flip?: boolean;
  /** 往前扑：每高 1 米往正面多探出几米，负的是往后仰 */
  lean?: number;
  /** 吸气鼓起来几成 */
  swell?: number;
  /** 喉咙里透出来的红光，1 = 平常 */
  throat?: number;
  ink?: number;
};

export const GiantFleshBlob: React.FC<GiantBlobProps> = ({ at, yaw = 0, scale = 1, film, mouth = 0, groove = 1, flip = false, lean = 0, swell = 0, throat = 1, ink = 14 }) => {
  const r = useMemo(() => (giant ??= giantResources()), []);
  const glow = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => glow.material.dispose(), [glow]);
  glow.glow.value = throat * (0.85 + 0.35 * beatPulse(film, 3));
  const s = sway(film, { flip, lead: 0.5, overshoot: 0.14 }) * groove;
  const q = 1 + beatSquash(film, 0.055 * groove) + 0.02 * (1 - Math.min(1, Math.abs(s)));
  const w = (1 + 0.17 * swell) / Math.sqrt(q);
  // 顶上比底下多走出去的距离：十米高晃 ±0.7 米
  const jelly = new THREE.Matrix4().set(w, 0, 0.07 * s, 0, 0, w, -lean, 0, 0, 0, q * (1 + 0.07 * swell), 0, 0, 0, 0, 1);
  const inner = lerp(maw.shut, maw.open, mouth);
  const stretch = (maw.rim - inner) / (lipLength * lipCell);
  const chew = sway(film, { delay: 0.05, flip: !flip }) * groove;
  return (
    <Ink id={ink} weight={1} reach={3}>
      <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
        <group matrixAutoUpdate={false} matrix={jelly}>
          <mesh geometry={r.body} material={r.skin} castShadow receiveShadow />
          <group position={[0, front, maw.z]}>
            <mesh geometry={r.gullet} material={glow.material} position={[0, maw.depth - 0.4, 0]} />
            {/* 唇肉和牙都按「绕嘴一圈」摆：组里 +x 是从嘴心往外，−y 是往外吐，z 是沿圆周 */}
            {/* 唇肉互相叠着，交界处深浅差一点点，描边会碎成黑点，所以不描；牙自己有线 */}
            <Ink id={ink} weight={0} reach={3}>
              {Array.from({ length: petals }, (_, i) => (
                <group key={i} rotation={[0, (-i / petals) * Math.PI * 2, 0]}>
                  <mesh geometry={r.lips[i % 3]} material={r.skin} position={[maw.rim, i % 2 ? 0.12 : 0.36, 0]} scale={[stretch, lerp(1, 1.5, mouth), 1]} castShadow receiveShadow />
                </group>
              ))}
            </Ink>
            {rings.map((ring, k) => {
              const radius = inner + ring.radius * lerp(0.35, 1, mouth);
              const tilt = lerp(ring.tilt[0], ring.tilt[1], mouth) + 5 * beatPulse(film, 5) * (k ? 1 : 0.4);
              return (
                <group key={k} rotation={[0, rad((k % 2 ? 1 : -1) * chew * 5), 0]}>
                  {Array.from({ length: ring.teeth }, (_, i) => {
                    const long = 0.86 + 0.3 * hash2(i, k, 3);
                    return (
                      <group key={i} rotation={[0, (-(i + ring.phase) / ring.teeth) * Math.PI * 2, 0]}>
                        {k > 0 && <mesh geometry={r.gum} material={r.skin} position={[radius + 0.3, ring.depth + 0.25, 0]} castShadow receiveShadow />}
                        {/* 牙的几何尖朝 +z：转成朝嘴心，再往外翻 tilt 度 */}
                        <mesh geometry={r.teeth[ring.size]} material={plainGlowMaterial()} position={[radius + 0.12, ring.depth, 0]} rotation={[0, -Math.PI / 2, rad(tilt), 'ZYX']} scale={long} castShadow receiveShadow />
                      </group>
                    );
                  })}
                </group>
              );
            })}
          </group>
        </group>
      </group>
    </Ink>
  );
};

