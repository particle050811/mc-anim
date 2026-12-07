// 血肉重铸 2 原生血肉污染生物（直接读取从 biomancy-forge-1.20.1-2.8.19.0.jar 提取的 GeckoLib 基岩模型、贴图与动画）、
// 自制血肉寄生红眼僵尸，以及《泰坦生物》怡人花与阴郁果立体像素植物。
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { rad } from '@engine/core/数学.ts';
import { defineCreature } from '@库/生物/定义生物.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';
import { beatGroove } from '../画面/手书节奏.ts';

import fleshBlobModel from 'asset:模型/血肉重铸/肉块';
import fleshBlobTex from 'asset:贴图/血肉重铸/肉块';
import fleshBlobHostileTex from 'asset:贴图/血肉方块/flesh_blob_hostile';
import fleshBlobWatcherTex from 'asset:贴图/血肉方块/flesh_blob_watcher';
import fleshBlobAnim from 'asset:动画/血肉重铸/肉块';

import fleshCowModel from 'asset:模型/血肉重铸/血肉牛';
import fleshCowTex from 'asset:贴图/血肉重铸/血肉牛';
import fleshCowAnim from 'asset:动画/血肉重铸/血肉牛';

import fleshPigModel from 'asset:模型/血肉重铸/血肉猪';
import fleshPigTex from 'asset:贴图/血肉重铸/血肉猪';
import fleshPigAnim from 'asset:动画/血肉重铸/血肉猪';

import fleshSheepModel from 'asset:模型/血肉重铸/血肉羊';
import fleshSheepTex from 'asset:贴图/血肉重铸/血肉羊';
import fleshSheepAnim from 'asset:动画/血肉重铸/血肉羊';

import fleshChickenModel from 'asset:模型/血肉重铸/血肉鸡';
import fleshChickenTex from 'asset:贴图/血肉重铸/血肉鸡';
import fleshChickenAnim from 'asset:动画/血肉重铸/血肉鸡';

import cradleModel from 'asset:模型/血肉重铸/本源温床';
import cradleTex from 'asset:贴图/血肉重铸/本源温床';
import cradleAnim from 'asset:动画/血肉重铸/本源温床';

import tongueModel from 'asset:模型/血肉重铸/巨舌';
import tongueTex from 'asset:贴图/血肉重铸/巨舌';
import tongueAnim from 'asset:动画/血肉重铸/巨舌';

import acidBlobModel from 'asset:模型/血肉重铸/酸液球';
import acidBlobTex from 'asset:贴图/血肉重铸/酸液球';

/** 原生饥饿/敌对/监视者血肉块（Biomancy 2 原模型与弹跳动画） */
export const FleshBlob = defineCreature({
  name: '血肉块',
  model: fleshBlobModel,
  variant: { skin: ['primordial', 'hostile', 'watcher'] as const },
  贴图: ({ skin }) => [skin === 'hostile' ? fleshBlobHostileTex : skin === 'watcher' ? fleshBlobWatcherTex : fleshBlobTex],
  animation: {
    file: fleshBlobAnim,
    defaultLayers: [{ name: 'ground.loop' }],
    口径: '通用',
  },
});

export const FleshCow = defineCreature({
  name: '血肉牛',
  model: fleshCowModel,
  贴图: fleshCowTex,
  animation: {
    file: fleshCowAnim,
    defaultLayers: [{ name: 'walk' }],
    口径: '通用',
  },
});

export const FleshPig = defineCreature({
  name: '血肉猪',
  model: fleshPigModel,
  贴图: fleshPigTex,
  animation: {
    file: fleshPigAnim,
    defaultLayers: [{ name: 'walk' }],
    口径: '通用',
  },
});

export const FleshSheep = defineCreature({
  name: '血肉羊',
  model: fleshSheepModel,
  贴图: fleshSheepTex,
  animation: {
    file: fleshSheepAnim,
    defaultLayers: [{ name: 'walk' }],
    口径: '通用',
  },
});

export const FleshChicken = defineCreature({
  name: '血肉鸡',
  model: fleshChickenModel,
  贴图: fleshChickenTex,
  animation: {
    file: fleshChickenAnim,
    defaultLayers: [{ name: 'walk' }],
    口径: '通用',
  },
});

export const PrimordialCradle = defineCreature({
  name: '本源温床',
  model: cradleModel,
  贴图: cradleTex,
  animation: {
    file: cradleAnim,
    defaultLayers: [{ name: 'cradle.work' }],
    口径: '通用',
  },
});

export const FleshTongue = defineCreature({
  name: '血肉巨舌',
  model: tongueModel,
  贴图: tongueTex,
  animation: {
    file: tongueAnim,
    defaultLayers: [{ name: 'tongue.stretch' }],
    口径: '通用',
  },
});

export const AcidBlobEntity = defineCreature({
  name: '酸液球',
  model: acidBlobModel,
  贴图: acidBlobTex,
});

/** 包装原生 Biomancy 血肉动物/肉块，让其脚底精准踩地并严格随 BAIXO XEQUE 鼓点左右摇摆 + 弹性弹跳 + 挤压律动！ */
export const BeatGrooveCreature: React.FC<{
  loc: [number, number, number];
  yaw: number;
  globalSec: number;
  phaseBeats?: number;
  hopAmp?: number;
  rockDeg?: number;
  children: React.ReactNode;
}> = ({ loc, yaw, globalSec, phaseBeats = 0, hopAmp = 0.14, rockDeg = 11, children }) => {
  const g = beatGroove(globalSec, phaseBeats);
  return (
    <group
      position={[loc[0], loc[1], loc[2] + g.hop * hopAmp]}
      rotation={[rad(g.pulse * 5.5), rad(g.sway * rockDeg), rad(yaw)]}
      scale={[g.stretchXY, g.stretchXY, g.squashZ]}
    >
      {children}
    </group>
  );
};

const PX = 1 / 16;
const boneSpikeMat = new THREE.MeshStandardMaterial({ color: '#e6d8cc', emissive: '#3a1a22', emissiveIntensity: 0.15, roughness: 0.7 });

/** 被血肉寄生的红眼畸变僵尸（双脚 100% 踩实地面原点 z=0，全身随 BAIXO XEQUE 鼓点整齐摇摆、踩拍弹跳、双臂高举律动、猩红双眼随拍闪烁！） */
export const FleshParasiteZombie: React.FC<{
  loc: [number, number, number];
  yaw: number;
  sec: number;
  phase?: number;
  scale?: number;
}> = ({ loc, yaw, sec, phase = 0, scale = 1 }) => {
  // 严格跟随 BAIXO XEQUE 拍点律动（phase 为轻拍微偏，保持军团整齐压迫感又有鲜活个体差）
  const g = beatGroove(sec, phase * 0.12);
  const legSwing = g.sway * 26;
  const armPump = g.pulse * 22 + g.sway * 10;
  const rockRoll = g.sway * 11.0;
  const headNod = 6 + g.pulse * 12;
  // 贴实地面轻微踏拍弹跳（0.06 格），视觉脚底牢牢踩实绝不浮空！
  const hopZ = g.hop * 0.06;
  const fleshMat = getBlockMaterial('malignantFlesh', { emissive: '#4d081c', emissiveIntensity: 0.28 });
  const cystMat = getBlockMaterial('cryingObsidian', { color: '#cc55ff', emissive: '#9922dd', emissiveIntensity: 0.7 + g.pulse * 0.45, squareFrame: 0 });
  const skinMat = getBlockMaterial('flesh', { color: '#6b7e5e', emissive: '#22080e', emissiveIntensity: 0.18 });
  const shirtMat = getBlockMaterial('porousPrimalFlesh', { color: '#4c5f68', emissive: '#2b0912', emissiveIntensity: 0.2 });
  const eyeIntensity = 1.65 + g.pulse * 1.15;
  const eyeColor = useMemo(() => new THREE.Color('#ff2233'), []);
  eyeColor.set('#ff2233').multiplyScalar(eyeIntensity);

  return (
    <group
      position={[loc[0], loc[1], loc[2] + hopZ]}
      rotation={[rad(g.pulse * 5), rad(rockRoll), rad(yaw)]}
      scale={[scale * g.stretchXY, scale * g.stretchXY, scale * g.squashZ]}
    >
      {/* 双腿（铰链严格置于髋部 z=12*PX，保证站立时脚底 100% 踩实 z=0 零浮空！） */}
      <group position={[-2 * PX, 0, 12 * PX]} rotation={[rad(legSwing), 0, 0]}>
        <mesh position={[0, 0, -6 * PX]} material={fleshMat} castShadow>
          <boxGeometry args={[4 * PX, 4 * PX, 12 * PX]} />
        </mesh>
      </group>
      <group position={[2 * PX, 0, 12 * PX]} rotation={[rad(-legSwing), 0, 0]}>
        <mesh position={[0, 0, -6 * PX]} material={fleshMat} castShadow>
          <boxGeometry args={[4 * PX, 4 * PX, 12 * PX]} />
        </mesh>
      </group>
      {/* 躯干 + 血肉寄生肿瘤与骨刺 */}
      <mesh position={[0, 0, 18 * PX]} material={shirtMat} castShadow>
        <boxGeometry args={[8 * PX, 4 * PX, 12 * PX]} />
      </mesh>
      <mesh position={[3.2 * PX, -1.5 * PX, 20 * PX]} rotation={[0.2, 0.3, 0.1]} material={fleshMat} castShadow>
        <boxGeometry args={[4.5 * PX, 4.5 * PX, 5.5 * PX]} />
      </mesh>
      <mesh position={[4.5 * PX, -2 * PX, 22 * PX]} material={cystMat}>
        <boxGeometry args={[2.2 * PX, 2.2 * PX, 2.2 * PX]} />
      </mesh>
      <mesh position={[-3.2 * PX, -2.5 * PX, 23 * PX]} rotation={[-0.45, -0.35, 0]} material={boneSpikeMat}>
        <boxGeometry args={[1.5 * PX, 1.5 * PX, 7 * PX]} />
      </mesh>
      {/* 肩部铰链前伸双臂：随鼓点上下挥舞压迫！ */}
      <group position={[-6 * PX, 0, 22 * PX]} rotation={[rad(78 + armPump), rad(g.sway * 8), 0]}>
        <mesh position={[0, 0, -5 * PX]} material={skinMat} castShadow>
          <boxGeometry args={[4 * PX, 4 * PX, 12 * PX]} />
        </mesh>
      </group>
      <group position={[6 * PX, 0, 22 * PX]} rotation={[rad(82 + armPump * 0.85), rad(-g.sway * 8), 0]}>
        <mesh position={[0, 0, -5 * PX]} material={fleshMat} castShadow>
          <boxGeometry args={[4 * PX, 4 * PX, 12 * PX]} />
        </mesh>
      </group>
      {/* 头部 + 随鼓点脉动爆亮的猩红双眼 */}
      <group position={[0, 0, 28 * PX]} rotation={[rad(headNod), rad(rockRoll * 0.85), 0]}>
        <mesh material={skinMat} castShadow>
          <boxGeometry args={[8 * PX, 8 * PX, 8 * PX]} />
        </mesh>
        <mesh position={[-1.9 * PX, 4.08 * PX, 0.5 * PX]}>
          <boxGeometry args={[1.7 * PX, 0.15 * PX, 1.1 * PX]} />
          <meshBasicMaterial color={eyeColor} toneMapped={false} />
        </mesh>
        <mesh position={[1.9 * PX, 4.08 * PX, 0.5 * PX]}>
          <boxGeometry args={[1.7 * PX, 0.15 * PX, 1.1 * PX]} />
          <meshBasicMaterial color={eyeColor} toneMapped={false} />
        </mesh>
        {/* 头顶寄生肉块 */}
        <mesh position={[2.2 * PX, -1 * PX, 4.5 * PX]} material={fleshMat}>
          <boxGeometry args={[4 * PX, 4 * PX, 3 * PX]} />
        </mesh>
      </group>
    </group>
  );
};

/** 《泰坦生物》怡人花与阴郁果立体像素植物（交叉双面片植株 + 悬浮发光果实 + 神圣光环） */
export const TitanMiraclePlant: React.FC<{
  kind: 'pleasant' | 'malgrum';
  loc: [number, number, number];
  sec: number;
  eatenProgress?: number;
  scale?: number;
}> = ({ kind, loc, sec, eatenProgress = 0, scale = 1 }) => {
  const remain = Math.max(0, 1 - eatenProgress);
  if (remain <= 0.01) return null;

  const isPleasant = kind === 'pleasant';
  const cropMat = useMemo(
    () =>
      getBlockMaterial(isPleasant ? 'pleasantCrop' : 'malgrumCrop', {
        emissive: isPleasant ? '#5cff9e' : '#b84dff',
        emissiveIntensity: isPleasant ? 0.55 : 0.72,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
      }),
    [isPleasant],
  );
  const itemMat = useMemo(
    () =>
      getBlockMaterial(isPleasant ? 'pleasantFlower' : 'malgrumFruit', {
        emissive: isPleasant ? '#8affb8' : '#e08aff',
        emissiveIntensity: isPleasant ? 0.85 : 1.05,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
      }),
    [isPleasant],
  );
  const pulse = 1 + Math.sin(sec * 5.0 + (isPleasant ? 0 : 1.8)) * 0.08;

  return (
    <group position={loc} scale={[scale * remain, scale * remain, scale * remain]}>
      {/* 交叉立体植株 */}
      <mesh position={[0, 0, 0.5]} rotation={[Math.PI / 2, Math.PI / 4, 0]} material={cropMat}>
        <planeGeometry args={[1.05, 1.05]} />
      </mesh>
      <mesh position={[0, 0, 0.5]} rotation={[Math.PI / 2, -Math.PI / 4, 0]} material={cropMat}>
        <planeGeometry args={[1.05, 1.05]} />
      </mesh>
      {/* 上方微旋悬浮的怡人花 / 阴郁果精华图标 */}
      <mesh
        position={[0, 0, 1.25 + Math.sin(sec * 3.5 + (isPleasant ? 0 : 2)) * 0.1]}
        rotation={[Math.PI / 2, sec * 1.4, 0]}
        scale={[0.72 * pulse, 0.72 * pulse, 0.72 * pulse]}
        material={itemMat}
      >
        <planeGeometry args={[0.9, 0.9]} />
      </mesh>
      <pointLight
        position={[0, 0, 1.1]}
        color={isPleasant ? '#66ffaa' : '#cc66ff'}
        intensity={isPleasant ? 2.4 * remain : 3.6 * remain}
        distance={8}
      />
    </group>
  );
};
