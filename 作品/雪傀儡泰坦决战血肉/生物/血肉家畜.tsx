// 血肉牛、猪、羊、鸡：Biomancy 原模型、原贴图，动作自己摆（原动画只有走路）。每只的戏写在各镜的表里（戏.ts），pose、gait 传进来；不传就只跟着拍子晃。
// 脚掌踩在地上不动，腿跟着身子斜、压短，轮到它迈步、抬蹄才离地（用户骂过旧版浮空）。原模型的嘴张不开：头横着切一刀，下半块当下巴，切口里补上牙和舌头。
// 朝向同角色/雪傀儡.tsx：yaw 0 = 朝 −y（迎着镜头），90 = 朝 +x。骨架在模型的像素空间里摆：Y 朝上、正面朝 −Z、自己的右手是 +X。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, deg, lerp, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { boneGeometry, type BedrockBone, type BedrockCube } from '@engine/model/基岩骨骼.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { pixelTexture } from '../角色/像素箱.ts';
import { beatPulse } from '../手书/节拍.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { eyeRed, fleshPalette, makeSkinMaterial, reliefGeometry, type Relief } from './浮雕.ts';
import { makeGlowMaterial, plainGlowMaterial, pushColorBox, solidBuffer, solidGeometry } from './像素体.ts';
import { stride, type Gait } from './戏.ts';

import cowModel from 'asset:模型/血肉重铸/血肉牛';
import cowTexture from 'asset:贴图/血肉重铸/血肉牛';
import pigModel from 'asset:模型/血肉重铸/血肉猪';
import pigTexture from 'asset:贴图/血肉重铸/血肉猪';
import sheepModel from 'asset:模型/血肉重铸/血肉羊';
import sheepTexture from 'asset:贴图/血肉重铸/血肉羊';
import chickenModel from 'asset:模型/血肉重铸/血肉鸡';
import chickenTexture from 'asset:贴图/血肉重铸/血肉鸡';

export type LivestockKind = 'cow' | 'pig' | 'sheep' | 'chicken';

type Part = { name: string; geometry: THREE.BufferGeometry; pivot: V3 };
type Rig = {
  map: THREE.Texture; hip: number; middle: number; neck: V3; trunk: Part[]; lumps: Part[]; head: Part[]; headLumps: Part[]; wings: Part[];
  /** pair：迈步时跟哪一组走，四条腿斜对角的两条一组 */
  legs: (Part & { pair: 0 | 1 })[];
  jaw: Part[]; hinge: V3; palate: THREE.BufferGeometry; gum: THREE.BufferGeometry; throat: THREE.BufferGeometry;
};
type ModelFile = { texW: number; texH: number; bones: BedrockBone[] };

/** 五官：眼珠鼓出来、牙凸出来、嘴凹进去。猪的嘴才凹（别的模型同样的深色是血管） */
const faceRelief = (kind: LivestockKind) => (color: number): Relief | null => {
  if (fleshPalette.eyeWhite.has(color)) return { rise: 0.45, glow: 1 };
  if (fleshPalette.pupil.has(color)) return { rise: 0.45, glow: 0.05 };
  if (kind === 'pig' && fleshPalette.maw.has(color)) return { rise: -1.6 };
  if (kind === 'pig' && fleshPalette.bone.has(color)) return { rise: 0.9 };
  return null;
};

// ---------- 嘴 ----------
type Mouth = { /** 哪根骨头的第一个盒子 */ bone: string; /** 从多高切开（像素） */ cut: number; /** 切口：左右、前后（像素） */ box: readonly [number, number, number, number]; tooth: number };
const mouths: Record<LivestockKind, Mouth> = {
  cow: { bone: 'head', cut: 19, box: [-4, 4, -14, -8], tooth: 1.8 },
  // 猪贴图上本来就有一张嘴，从上下牙中间切开
  pig: { bone: 'head', cut: 11, box: [-4, 4, -14, -6], tooth: 1.9 },
  sheep: { bone: 'head_transform', cut: 18, box: [-3, 3, -14, -6], tooth: 1.2 },
  chicken: { bone: 'beak', cut: 14, box: [-2, 2, -8, -5], tooth: 0 },
};
/** 一个盒子从 y 处横切成上下两块，侧面的贴图跟着分 */
const cutCube = (cube: BedrockCube, y: number): [BedrockCube, BedrockCube] => {
  const [x0, y0, z0] = cube.origin, [w, h, d] = cube.size, above = (y0 + h - y) / h;
  const half = (upper: boolean) =>
    Object.fromEntries(
      Object.entries(cube.uv as Exclude<BedrockCube['uv'], [number, number]>).flatMap(([name, face]) => {
        if (name === 'up' || name === 'down') return (name === 'up') === upper ? [[name, face]] : [];
        const [u, v] = face!.uv, [du, dv] = face!.uv_size;
        return [[name, { uv: [u, upper ? v : v + dv * above], uv_size: [du, dv * (upper ? above : 1 - above)] }]];
      }),
    ) as BedrockCube['uv'];
  return [{ ...cube, origin: [x0, y, z0], size: [w, y0 + h - y, d], uv: half(true) }, { ...cube, size: [w, y - y0, d], uv: half(false) }];
};
/** 上颚、下颚、喉咙。牙比切口缩进来一点，合上嘴就收在头里看不见 */
const mouthParts = ({ cut, box: [x0, x1, z0, z1], tooth }: Mouth) => {
  const upper = solidBuffer(), lower = solidBuffer(), deep = solidBuffer();
  const [w, d, x, z] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
  pushColorBox(upper, [x, cut + 0.15, z], [w - 0.06, 0.3, d - 0.06], 0x4a1024);
  pushColorBox(lower, [x, cut - 0.15, z], [w - 0.06, 0.3, d - 0.06], 0x5a1530);
  pushColorBox(lower, [x, cut + 0.3, z0 + d * 0.55], [w * 0.4, 0.7, d * 0.72], 0xc4506a);
  pushColorBox(deep, [x, cut + 0.02, z + d * 0.18], [w * 0.8, 0.34, d * 0.6], 0xff3a24, 1);
  if (tooth > 0) {
    const spike = (out: typeof upper, px: number, pz: number, up: 1 | -1, long: number) => {
      pushColorBox(out, [px, cut + up * long * 0.3, pz], [1, long * 0.6, 1], 0xd6b193);
      pushColorBox(out, [px, cut + up * long * 0.8, pz], [0.55, long * 0.4, 0.55], 0xfff0d8);
    };
    for (let k = 0; k < 4; k++) {
      const px = lerp(x0 + 0.8, x1 - 0.8, k / 3);
      spike(upper, px, z0 + 0.7, -1, tooth * (k % 3 ? 0.8 : 1.25));
      if (k < 3) spike(lower, px + (w - 1.6) / 6, z0 + 0.8, 1, tooth * (k === 1 ? 0.75 : 1.05));
    }
    for (const side of [x0 + 0.65, x1 - 0.65]) for (const [k, t] of [0.38, 0.62].entries()) {
      spike(upper, side, lerp(z0, z1, t), -1, tooth * 0.8);
      spike(lower, side, lerp(z0, z1, t - 0.1), 1, tooth * (0.7 + 0.1 * k));
    }
  }
  return { palate: solidGeometry(upper), gum: solidGeometry(lower), throat: solidGeometry(deep) };
};
/** 头往前伸时露出来的脖子，平时缩在身子里 */
const neckPlug = (() => {
  let g: THREE.BufferGeometry | null = null;
  return () => {
    if (!g) {
      const out = solidBuffer();
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 9; k++) pushColorBox(out, [i - 1.5, j - 2, k - 1], [1, 1, 1], [0xbf5b64, 0xb34963, 0xa64159, 0xd16972][Math.floor(hash2(i * 5 + k, j, 3) * 4)]!);
      g = solidGeometry(out);
    }
    return g;
  };
})();

const buildRig = (kind: LivestockKind, file: unknown, image: Png, hip: number, middle: number): Rig => {
  const model = file as ModelFile, mouth = mouths[kind];
  const parentOf = new Map(model.bones.map((bone) => [bone.name, bone.parent]));
  const under = (name: string, root: string) => {
    for (let n: string | undefined = name; n; n = parentOf.get(n)) if (n === root) return true;
    return false;
  };
  const rig: Rig = { map: pixelTexture(image), hip, middle, neck: [0, 0, 0], trunk: [], lumps: [], head: [], headLumps: [], legs: [], wings: [], jaw: [], hinge: [0, mouth.cut, mouth.box[3] - 0.4], ...mouthParts(mouth) };
  const shape = (bone: BedrockBone, relief: boolean) => {
    const flat = boneGeometry(bone, model.texW, model.texH);
    return flat && relief ? reliefGeometry(flat, image, 1, faceRelief(kind)) : flat;
  };
  for (const bone of model.bones) {
    const pivot: V3 = [-bone.pivot[0], bone.pivot[1], bone.pivot[2]];
    if (bone.name === 'head') rig.neck = pivot;
    const onHead = under(bone.name, 'head'), lump = /^tumor\d*$/.test(bone.name);
    const relief = onHead && !lump && bone.name !== 'beak' && bone.name !== 'comb';
    let cubes = bone.cubes ?? [];
    if (bone.name === mouth.bone) {
      const [upper, lower] = cutCube(cubes[0]!, mouth.cut);
      cubes = [upper, ...cubes.slice(1)];
      rig.jaw.push({ name: 'jaw', geometry: shape({ ...bone, cubes: [lower] }, relief)!, pivot });
    }
    const geometry = shape({ ...bone, cubes }, relief);
    if (!geometry) continue;
    const part: Part = { name: bone.name, geometry, pivot };
    if (bone.name.startsWith('leg')) {
      const k = Number(bone.name.slice(3));
      rig.legs.push({ ...part, pair: kind === 'chicken' ? (k as 0 | 1) : k === 0 || k === 3 ? 0 : 1 });
    } else if (bone.name.startsWith('wing')) rig.wings.push(part);
    else if (onHead) (lump ? rig.headLumps : rig.head).push(part);
    else (lump ? rig.lumps : rig.trunk).push(part);
  }
  return rig;
};
const sources: Record<LivestockKind, () => Rig> = {
  cow: () => buildRig('cow', cowModel, png(cowTexture), 12, 1),
  pig: () => buildRig('pig', pigModel, png(pigTexture), 6, 0),
  sheep: () => buildRig('sheep', sheepModel, png(sheepTexture), 12, 1),
  chicken: () => buildRig('chicken', chickenModel, png(chickenTexture), 5, 0),
};
const rigs = new Map<LivestockKind, Rig>();
const rigOf = (kind: LivestockKind) => {
  let rig = rigs.get(kind);
  if (!rig) rigs.set(kind, (rig = sources[kind]()));
  return rig;
};
/** 每种多高（米），摆构图、算眼睛高度用 */
export const livestockHeight: Record<LivestockKind, number> = { cow: 1.6, pig: 1.05, sheep: 1.45, chicken: 1.1 };

/** 一只的姿势。角度都是度，像素是它自己贴图的像素（1 米 = 16 像素 × scale） */
export type BeastPose = {
  /** 摆动剩几成：演戏的时候 0.4 上下 */
  groove: number;
  /** 身子：绕后胯把前半身抬起来几度、往左歪、往左拧、往下蹲几像素、往前探几像素、竖向压扁（负） */
  rear: number;
  roll: number;
  twist: number;
  crouch: number;
  lunge: number;
  squash: number;
  /** 头：仰（正）、往自己左边转、往左歪、往前伸几像素；stare 是 lookAt 管几成 */
  neck: number;
  turn: number;
  tilt: number;
  reach: number;
  stare: number;
  /** 下巴张几度 */
  jaw: number;
  /** 前腿离地几成（0 = 踩着）、离地时往前甩几度、踩着时往前挪几像素（刨地） */
  pawL: number;
  pawR: number;
  swingL: number;
  swingR: number;
  slideL: number;
  slideR: number;
  /** 瘤子多鼓几倍 */
  swell: number;
  /** 翅膀多抬几度 */
  wings: number;
  /** 整只离地几米 */
  hop: number;
  /** 甩水那样来回甩，0～1；和打颤（度） */
  shake: number;
  tremble: number;
};
export const beastRest: BeastPose = { groove: 1, rear: 0, roll: 0, twist: 0, crouch: 0, lunge: 0, squash: 0, neck: 0, turn: 0, tilt: 0, reach: 0, stare: 1, jaw: 0, pawL: 0, pawR: 0, swingL: 0, swingR: 0, slideL: 0, slideR: 0, swell: 0, wings: 0, hop: 0, shake: 0, tremble: 0 };
const standing: Gait = stride([], 0);

export type LivestockProps = {
  kind: LivestockKind;
  /** 脚底中心，z 就是地面高度 */
  at: V3;
  yaw?: number;
  scale?: number;
  /** 全片秒 */
  film: number;
  /** 这一只的脾气：幅度、先后、头的歪法各差一点。同一个数永远一样 */
  seed?: number;
  /** 摆动幅度倍数 */
  groove?: number;
  /** 先往另一边摆 */
  flip?: boolean;
  /** 头转向场景里的哪一点，look 0～1 是转过去多少 */
  lookAt?: V3;
  look?: number;
  /** 眼睛的红光：0 = 原来的白眼珠，1 = 白天也看得出在发红，2.5 = 黑暗里最先看见的就是它 */
  eyes?: number;
  /** 描边分组号，一群里挨着的给不同的号 */
  ink?: number;
  /** 描边远近的倍数（见 手书/受光.ts）。站在虚焦里的给 0.3～0.4，就不描边 */
  inkReach?: number;
  /** 演到哪个姿势、走到哪一步：见 戏.ts 的 perform、stride */
  pose?: Partial<BeastPose>;
  gait?: Gait;
};

const euler = new THREE.Euler(), quaternion = new THREE.Quaternion();
const eyeTint = eyeRed;

const shin = new THREE.Vector3(), across = new THREE.Vector3(), ahead3 = new THREE.Vector3();
/** 腿：胯在 hip、脚掌在 tip。踩着的时候斜着错开，脚掌一直平贴着地；抬起来以后整根转过去。free 0～1 是离地几成 */
const legMatrix = (hip: THREE.Vector3, tip: THREE.Vector3, long: number, free: number) => {
  // 往身子里多伸一点，歪的时候不露缝
  shin.subVectors(hip, tip).multiplyScalar((1 + 1.1 / long) / long);
  const y = shin.clone().normalize();
  across.set(1, 0, 0).addScaledVector(y, -y.x).normalize().lerp(new THREE.Vector3(1, 0, 0), 1 - free);
  ahead3.crossVectors(new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize(), y).lerp(new THREE.Vector3(0, 0, 1), 1 - free);
  return new THREE.Matrix4().makeBasis(across, shin, ahead3).setPosition(tip.x + shin.x * long, tip.y + shin.y * long, tip.z + shin.z * long);
};

export const Livestock: React.FC<LivestockProps> = ({ kind, at, yaw = 0, scale = 1, film, seed = 0, groove = 1, flip = false, lookAt, look = 1, eyes = 0, ink = 6, inkReach = 2, pose, gait = standing }) => {
  const rig = useMemo(() => rigOf(kind), [kind]);
  const skin = useMemo(() => makeSkinMaterial(rig.map), [rig]);
  const maw = useMemo(() => makeGlowMaterial(), []);
  useEffect(() => () => [skin, maw].forEach((x) => x.material.dispose()), [skin, maw]);
  skin.glow.value = eyes;
  skin.tint.value.copy(eyeTint);
  const p: BeastPose = { ...beastRest, ...pose };
  maw.glow.value = 0.25 + 1.5 * clamp01(p.jaw / 40) * Math.max(0.5, eyes);

  // 一群里各差一点：幅度 ±18%，到位先后差不超过 45 毫秒，重音还是一起落
  const own = groove * p.groove * lerp(0.86, 1.2, hash2(seed, 1));
  const delay = 0.045 * hash2(seed, 2);
  const lead = lerp(0.36, 0.5, hash2(seed, 3));
  const small = kind === 'chicken' ? 1.5 : kind === 'pig' ? 1.15 : 1;
  const s = sway(film, { delay, lead, flip, overshoot: 0.2 }) * own * small;
  const h = sway(film, { delay: delay + 0.075, lead: lead + 0.04, flip, overshoot: 0.3 }) * own * small;
  const squash = beatSquash(film, 0.1 * own, delay) + p.squash;
  const pulse = beatPulse(film - delay, 4.2);
  // 甩水：一秒六个半来回，头先走，身子跟着反过来拧
  const spin = (lag: number) => p.shake * Math.sin(film * 41 - lag);

  // 身子：整个往一边送，再绕髋部歪，拍上往下一顿；要立起来再绕后胯抬
  const body = 1 + squash * 0.7, wide = 1 / Math.sqrt(body);
  const height = rig.hip * (1 + squash) - p.crouch, back = Math.max(...rig.legs.map((part) => part.pivot[2]));
  const trunk = new THREE.Matrix4()
    .makeTranslation(0, height, back)
    .multiply(new THREE.Matrix4().makeRotationX(rad(p.rear)))
    .multiply(new THREE.Matrix4().makeTranslation(0, -height, -back))
    .multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(-s * rig.hip * 0.2, height, rig.middle - p.lunge),
        quaternion.setFromEuler(euler.set(rad(-1.5 * pulse * own), rad(s * 3.5 + p.twist + 7 * spin(1.9)), rad(s * 6.5 + p.roll + 10 * spin(1.3)), 'YXZ')),
        new THREE.Vector3(wide, body, wide),
      ),
    )
    .multiply(new THREE.Matrix4().makeTranslation(0, -rig.hip, -rig.middle));

  const step = [Math.sin(rad(yaw)) * gait.ahead, -Math.cos(rad(yaw)) * gait.ahead] as const;
  // 头：比身子晚一点到，拍上点一下；要看谁就转过去，脖子最多拧 78 度
  let turn = p.turn, tilt = p.neck - p.rear * p.stare;
  if (lookAt) {
    const [dx, dy] = [lookAt[0] - at[0] - step[0], lookAt[1] - at[1] - step[1]];
    const aim = deg(Math.atan2(dx, -dy)) - yaw - p.twist;
    turn += clamp(((((aim + 180) % 360) + 360) % 360) - 180, -78, 78) * look * p.stare;
    tilt += clamp(deg(Math.atan2(lookAt[2] - at[2] - (rig.neck[1] / 16) * scale, Math.hypot(dx, dy))), -25, 30) * look * p.stare;
  }
  const habit = (hash2(seed, 4) - 0.5) * 10 * p.groove, quiver = p.tremble * Math.sin(film * 95);
  const headPose = euler.clone().set(rad(tilt + quiver + (kind === 'chicken' ? 4 - 17 * pulse : 3 - 10 * pulse) * own), rad(turn + h * 6 + 16 * spin(0.8)), rad(h * 11 + habit + p.tilt + 44 * spin(0)), 'YXZ');

  const lumpScale = (i: number) => 1 + 0.16 * own * beatPulse(film - delay - 0.022 * (i % 4), 5.5) + p.swell * (0.7 + 0.6 * hash2(i, seed, 9)) * (1 + 0.05 * quiver);
  const draw = (part: Part) => <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} castShadow receiveShadow />;
  const drawLump = (part: Part, i: number) => <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} scale={lumpScale(i)} castShadow receiveShadow />;
  const flare = 9 + 40 * pulse * own + p.wings;
  const mouth = plainGlowMaterial();
  return (
    <Ink id={ink} weight={1} reach={inkReach}>
      <group position={[at[0] + step[0], at[1] + step[1], at[2] + p.hop]} rotation={[0, 0, rad(yaw)]} scale={scale}>
        <group rotation={[Math.PI / 2, 0, Math.PI, 'ZYX']} scale={1 / 16}>
          <group matrixAutoUpdate={false} matrix={trunk}>
            {rig.trunk.map(draw)}
            {rig.lumps.map(drawLump)}
            {rig.wings.map((part) => (
              <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} rotation={[0, 0, rad(Math.sign(part.pivot[0]) * flare)]} castShadow receiveShadow />
            ))}
            <group position={[rig.neck[0], rig.neck[1], rig.neck[2] - p.reach]} rotation={headPose}>
              {kind !== 'chicken' && <mesh geometry={neckPlug()} material={mouth} castShadow receiveShadow />}
              <group position={[-rig.neck[0], -rig.neck[1], -rig.neck[2]]}>
                {rig.head.map(draw)}
                {rig.headLumps.map(drawLump)}
                <mesh geometry={rig.palate} material={mouth} receiveShadow />
                <group position={rig.hinge} rotation={[rad(-p.jaw), 0, 0]}>
                  <group position={[-rig.hinge[0], -rig.hinge[1], -rig.hinge[2]]}>
                    {rig.jaw.map(draw)}
                    <mesh geometry={rig.gum} material={mouth} receiveShadow />
                    {p.jaw > 4 && <mesh geometry={rig.throat} material={maw.material} />}
                  </group>
                </group>
              </group>
            </group>
          </group>
          {rig.legs.map((part) => {
            const hip = new THREE.Vector3(...part.pivot).applyMatrix4(trunk), foot = gait.feet[part.pair];
            // 自己的右手边是 +X
            const front = rig.legs.length > 2 && part.pivot[2] < 0, right = part.pivot[0] > 0;
            const [paw, swing, slide] = front ? (right ? [p.pawR, p.swingR, p.slideR] : [p.pawL, p.swingL, p.slideL]) : [0, 0, 0];
            const tip = new THREE.Vector3(part.pivot[0], foot.lift * rig.hip * 0.34, part.pivot[2] - ((foot.at - gait.ahead) * 16) / scale - slide);
            const long = rig.hip * (1 + p.squash);
            if (paw > 0) tip.lerp(new THREE.Vector3(hip.x, hip.y - Math.cos(rad(swing)) * long, hip.z - Math.sin(rad(swing)) * long), clamp01(paw));
            return <mesh key={part.name} geometry={part.geometry} material={skin.material} matrixAutoUpdate={false} matrix={legMatrix(hip, tip, rig.hip, clamp01(Math.max(paw, foot.lift)))} castShadow receiveShadow />;
          })}
        </group>
      </group>
    </Ink>
  );
};

export type HerdMember = Omit<LivestockProps, 'film' | 'ink'>;
/** 一群：每只按次序给脾气和描边号。inkFrom 起连着用 8 个号 */
export const Herd: React.FC<{ members: readonly HerdMember[]; film: number; eyes?: number; inkFrom?: number; lookAt?: V3; look?: number }> = ({ members, film, eyes, inkFrom = 6, lookAt, look }) => (
  <>
    {members.map((member, i) => (
      <Livestock key={i} seed={i * 7 + 3} {...(eyes === undefined ? {} : { eyes })} {...(lookAt ? { lookAt, look } : {})} {...member} film={film} ink={inkFrom + (i % 8)} />
    ))}
  </>
);
