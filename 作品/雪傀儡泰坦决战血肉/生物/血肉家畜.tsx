// 血肉牛、猪、羊、鸡：Biomancy 原模型、原贴图，动作自己摆（原动画只有走路）。
// 脚掌钉死在 at 给的地面上，只有腿跟着身子斜、跟着身子压短，所以怎么晃都不会离地（用户骂过旧版浮空）。
// 朝向同角色/雪傀儡.tsx：yaw 0 = 朝 −y（迎着镜头），90 = 朝 +x。骨架在模型的像素空间里摆：Y 朝上、正面朝 −Z、自己的右手是 +X。
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, deg, lerp, rad } from '@engine/core/数学.ts';
import { hash2 } from '@engine/core/噪声.ts';
import { boneGeometry, type BedrockBone } from '@engine/model/基岩骨骼.ts';
import { png, type Png } from '@engine/model/贴图.ts';
import { pixelTexture } from '../角色/像素箱.ts';
import { beatPulse } from '../手书/节拍.ts';
import { beatSquash, sway } from '../手书/摆动.ts';
import { Ink } from '../手书/画布.tsx';
import { eyeRed, fleshPalette, makeSkinMaterial, reliefGeometry, type Relief } from './浮雕.ts';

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
type Rig = { map: THREE.Texture; hip: number; middle: number; neck: V3; trunk: Part[]; lumps: Part[]; head: Part[]; headLumps: Part[]; legs: Part[]; wings: Part[] };
type ModelFile = { texW: number; texH: number; bones: BedrockBone[] };

/** 五官：眼珠鼓出来、牙凸出来、嘴凹进去。猪的嘴才凹（别的模型同样的深色是血管） */
const faceRelief = (kind: LivestockKind) => (color: number): Relief | null => {
  if (fleshPalette.eyeWhite.has(color)) return { rise: 0.45, glow: 1 };
  if (fleshPalette.pupil.has(color)) return { rise: 0.45, glow: 0.05 };
  if (kind === 'pig' && fleshPalette.maw.has(color)) return { rise: -1.6 };
  if (kind === 'pig' && fleshPalette.bone.has(color)) return { rise: 0.9 };
  return null;
};

const buildRig = (kind: LivestockKind, file: unknown, image: Png, hip: number, middle: number): Rig => {
  const model = file as ModelFile;
  const parentOf = new Map(model.bones.map((bone) => [bone.name, bone.parent]));
  const under = (name: string, root: string) => {
    for (let n: string | undefined = name; n; n = parentOf.get(n)) if (n === root) return true;
    return false;
  };
  const rig: Rig = { map: pixelTexture(image), hip, middle, neck: [0, 0, 0], trunk: [], lumps: [], head: [], headLumps: [], legs: [], wings: [] };
  for (const bone of model.bones) {
    const pivot: V3 = [-bone.pivot[0], bone.pivot[1], bone.pivot[2]];
    if (bone.name === 'head') rig.neck = pivot;
    const flat = boneGeometry(bone, model.texW, model.texH);
    if (!flat) continue;
    const onHead = under(bone.name, 'head');
    const lump = /^tumor\d*$/.test(bone.name);
    const part: Part = { name: bone.name, geometry: onHead && !lump && bone.name !== 'beak' && bone.name !== 'comb' ? reliefGeometry(flat, image, 1, faceRelief(kind)) : flat, pivot };
    if (bone.name.startsWith('leg')) rig.legs.push(part);
    else if (bone.name.startsWith('wing')) rig.wings.push(part);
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
};

const euler = new THREE.Euler(), quaternion = new THREE.Quaternion();
const eyeTint = eyeRed;

export const Livestock: React.FC<LivestockProps> = ({ kind, at, yaw = 0, scale = 1, film, seed = 0, groove = 1, flip = false, lookAt, look = 1, eyes = 0, ink = 6, inkReach = 2 }) => {
  const rig = useMemo(() => rigOf(kind), [kind]);
  const skin = useMemo(() => makeSkinMaterial(rig.map), [rig]);
  useEffect(() => () => skin.material.dispose(), [skin]);
  skin.glow.value = eyes;
  skin.tint.value.copy(eyeTint);

  // 一群里各差一点：幅度 ±18%，到位先后差不超过 45 毫秒，重音还是一起落
  const own = groove * lerp(0.86, 1.2, hash2(seed, 1));
  const delay = 0.045 * hash2(seed, 2);
  const lead = lerp(0.36, 0.5, hash2(seed, 3));
  const small = kind === 'chicken' ? 1.5 : kind === 'pig' ? 1.15 : 1;
  const s = sway(film, { delay, lead, flip, overshoot: 0.2 }) * own * small;
  const h = sway(film, { delay: delay + 0.075, lead: lead + 0.04, flip, overshoot: 0.3 }) * own * small;
  const squash = beatSquash(film, 0.1 * own, delay);
  const pulse = beatPulse(film - delay, 4.2);

  // 身子：整个往一边送，再绕髋部歪，拍上往下一顿
  const body = 1 + squash * 0.7, wide = 1 / Math.sqrt(body);
  const height = rig.hip * (1 + squash);
  const trunk = new THREE.Matrix4()
    .compose(
      new THREE.Vector3(-s * rig.hip * 0.2, height, rig.middle),
      quaternion.setFromEuler(euler.set(rad(-1.5 * pulse * own), rad(s * 3.5), rad(s * 6.5), 'YXZ')),
      new THREE.Vector3(wide, body, wide),
    )
    .multiply(new THREE.Matrix4().makeTranslation(0, -rig.hip, -rig.middle));

  // 头：比身子晚一点到，拍上点一下；要看谁就转过去，脖子最多拧 78 度
  let turn = 0, tilt = 0;
  if (lookAt) {
    const [dx, dy] = [lookAt[0] - at[0], lookAt[1] - at[1]];
    const aim = deg(Math.atan2(dx, -dy)) - yaw;
    turn = clamp(((((aim + 180) % 360) + 360) % 360) - 180, -78, 78) * look;
    tilt = clamp(deg(Math.atan2(lookAt[2] - at[2] - (rig.neck[1] / 16) * scale, Math.hypot(dx, dy))), -25, 30) * look;
  }
  const habit = (hash2(seed, 4) - 0.5) * 10;
  const headPose = euler.clone().set(rad(tilt + (kind === 'chicken' ? 4 - 17 * pulse : 3 - 10 * pulse) * own), rad(turn + h * 6), rad(h * 11 + habit), 'YXZ');

  const lumpScale = (i: number) => 1 + 0.16 * own * beatPulse(film - delay - 0.022 * (i % 4), 5.5);
  const drawLump = (part: Part, i: number) => <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} scale={lumpScale(i)} castShadow receiveShadow />;
  const flare = 9 + 40 * pulse * own;
  return (
    <Ink id={ink} weight={1} reach={inkReach}>
      <group position={at} rotation={[0, 0, rad(yaw)]} scale={scale}>
        <group rotation={[Math.PI / 2, 0, Math.PI, 'ZYX']} scale={1 / 16}>
          <group matrixAutoUpdate={false} matrix={trunk}>
            {rig.trunk.map((part) => (
              <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} castShadow receiveShadow />
            ))}
            {rig.lumps.map(drawLump)}
            {rig.wings.map((part) => (
              <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} rotation={[0, 0, rad(Math.sign(part.pivot[0]) * flare)]} castShadow receiveShadow />
            ))}
            <group position={rig.neck} rotation={headPose}>
              <group position={[-rig.neck[0], -rig.neck[1], -rig.neck[2]]}>
                {rig.head.map((part) => (
                  <mesh key={part.name} geometry={part.geometry} material={skin.material} position={part.pivot} castShadow receiveShadow />
                ))}
                {rig.headLumps.map(drawLump)}
              </group>
            </group>
          </group>
          {rig.legs.map((part) => {
            // 腿：下端是地上那块不动的脚掌，上端跟着髋部走，中间斜过去；往身子里多伸一点，歪的时候不露缝
            const hip = new THREE.Vector3(...part.pivot).applyMatrix4(trunk);
            const foot = new THREE.Vector3(part.pivot[0], 0, part.pivot[2]);
            const up = hip.sub(foot).multiplyScalar(1 + 1.1 / rig.hip);
            const top = foot.add(up);
            const leg = new THREE.Matrix4().set(1, up.x / rig.hip, 0, top.x, 0, up.y / rig.hip, 0, top.y, 0, up.z / rig.hip, 1, top.z, 0, 0, 0, 1);
            return <mesh key={part.name} geometry={part.geometry} material={skin.material} matrixAutoUpdate={false} matrix={leg} castShadow receiveShadow />;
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
