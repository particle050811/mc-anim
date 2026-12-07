// 活体血肉巨山 Boss 动态器官层（LivingFleshMountainBoss）：
// 始终保持「Biomancy 2 血肉上山」统一恐怖山体本体形象（绝不变形为粗糙方块人形！），
// 严密嵌合在 场景/血肉上山体素.ts 于 [863, -567] 构筑的真实 1×1×1 体素血肉三峰与面向西谷（-X）的「本源温床巨腔」中：
// 1. 山腹巨口与本源温床紫核（中心 ANCHORS.fleshCore = [842, -568, 102]）：10 瓣多节弯曲暗红肉瓣 + 惨白巨型骨齿护核笼（可随 mawDamage 逐瓣崩裂飞散）、
//    原生 Biomancy PrimordialCradle 肉爪碗 + 双层反向旋星紫核 + 36 条脉动能量流线；
// 2. 8 条崖壁撕裂伸出的 12 节有机弯曲血肉筋腱巨触臂（带外弧骨脊刺与肉鳍，随 awakeProgress 钻出、随 tentacleSweep 狂暴挥砸西谷）；
// 3. 3 条山崖暗腔探出的 12 节扭曲伸缩 Biomancy 巨舌 + 湿润黏液微光滴落；
// 4. 28 处崖壁脉动肉瘤囊肿与 160 条山崖汇流深紫再生脉络（GlowQuads）。
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type GlowItem, type Rgb } from '@库/特效/命中火花状态.ts';
import { vAdd, vCross, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { ANCHORS } from '../场景/雪原血肉坐标.ts';
import { beatGroove } from '../画面/手书节奏.ts';
import type { LivingFleshMountainProps } from '../画面/演出契约.ts';
import { getBlockMaterial, getPixelTexture, getSquareFrameTexture } from '../画面/贴图集.ts';
import { FleshTongue, PrimordialCradle } from './血肉生物.tsx';

export type { LivingFleshMountainProps } from '../画面/演出契约.ts';

// 复用临时对象，避免每帧分配大量 Three 矩阵与向量
const tmpObj = new THREE.Object3D();
const tmpMat = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const tmpAxisY = new THREE.Vector3(0, 1, 0);
const tmpDir = new THREE.Vector3();
const tmpSpinAxis = new THREE.Vector3();
const tmpRelVec = new THREE.Vector3();
const tmpColor = new THREE.Color();
const tmpColorB = new THREE.Color();

// Biomancy 2 原味色板常量（95% 深绛红/暗褐紫红，克制深紫核光，绝无刺眼荧光绿）
const CORE_PURPLE_RGB: Rgb = hexRgb('#b844ff');
const CORE_HOT_RGB: Rgb = hexRgb('#f2b8ff');
const VEIN_DEEP_RGB: Rgb = hexRgb('#7d1ecc');
const VEIN_BRIGHT_RGB: Rgb = hexRgb('#e05cff');
const BLOOD_SLIME_RGB: Rgb = hexRgb('#9e2444');
const FROST_TINT = new THREE.Color('#a8d8f0');

// 复用共享单元方盒几何（体素器官统一 1×1×1 缩放，不重复建 Geometry）
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

// =========================================================================
// 一、山腹巨口护核笼预计算数据（10 瓣弯曲肉瓣 + 惨白巨型骨齿，面向西谷 -X）
// =========================================================================
const PETAL_COUNT = 10;
const PETAL_FLESH_SEGS = 5;
const PETAL_TOOTH_SEGS = 5;
const PETAL_SIDE_BARBS = 2;

type MawPetalSpec = {
  angle: number;
  ry: number;
  rz: number;
  baseLen: number;
  width: number;
  phase: number;
  breakDelay: number;
  flyDir: V3;
  flySpeed: number;
  spinAxis: V3;
  spinRate: number;
  shade: number;
};

const MAW_PETALS: readonly MawPetalSpec[] = (() => {
  const rng = mulberry32(20260711);
  return Array.from({ length: PETAL_COUNT }, (_, i) => {
    const angle = (i / PETAL_COUNT) * Math.PI * 2 + (rng() - 0.5) * 0.14;
    const cy = Math.cos(angle);
    const cz = Math.sin(angle);
    return {
      angle,
      // 严密咬合山腹巨腔（Y 半宽 12、Z 半高 14）内缘
      ry: 10.6 + (rng() - 0.5) * 1.4,
      rz: 12.2 + (rng() - 0.5) * 1.5,
      baseLen: 12.5 + rng() * 3.2,
      width: 2.8 + rng() * 0.9,
      phase: rng() * Math.PI * 2,
      // 顶部与外侧瓣先被巨拳砸裂，底部紧随其后崩飞
      breakDelay: 0.04 * (i % 5) + rng() * 0.22,
      flyDir: vNorm([-0.92 - rng() * 0.45, cy * (0.65 + rng() * 0.5), cz * (0.55 + rng() * 0.5) + 0.25]),
      flySpeed: 22 + rng() * 20,
      spinAxis: vNorm([rng() - 0.5, rng() - 0.5, rng() - 0.5]),
      spinRate: 4.5 + rng() * 7.5,
      shade: 0.84 + rng() * 0.24,
    };
  });
})();

// 腔口内缘 14 块深腔肌肉衬环（让动态护核笼与静态 1×1×1 体素山崖严丝合缝）
type CavityLinerSpec = { pos: V3; size: V3; rotX: number; phase: number; shade: number };
const CAVITY_LINERS: readonly CavityLinerSpec[] = (() => {
  const rng = mulberry32(20260719);
  const cx = ANCHORS.fleshCore[0];
  const cy = ANCHORS.fleshCore[1];
  const cz = ANCHORS.fleshCore[2];
  return Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const ry = 11.4 + (rng() - 0.5) * 1.2;
    const rz = 13.0 + (rng() - 0.5) * 1.2;
    return {
      pos: [cx + 2.8 + (rng() - 0.5) * 2.4, cy + Math.cos(a) * ry, cz + Math.sin(a) * rz],
      size: [5.4 + rng() * 2.5, 4.2 + rng() * 1.8, 4.2 + rng() * 1.8],
      rotX: a,
      phase: rng() * Math.PI * 2,
      shade: 0.72 + rng() * 0.28,
    };
  });
})();

// 悬空于紫核周围的 16 块暗紫哭泣黑曜石碎晶护环
type CoreCrystalSpec = { orbitR: number; tilt: number; speed: number; phase: number; size: V3; zOff: number };
const CORE_CRYSTALS: readonly CoreCrystalSpec[] = (() => {
  const rng = mulberry32(20260729);
  return Array.from({ length: 16 }, (_, i) => ({
    orbitR: 5.2 + (i % 2) * 2.2 + rng() * 1.1,
    tilt: (rng() - 0.5) * 0.9,
    speed: (i % 2 === 0 ? 1 : -1) * (0.9 + rng() * 0.9),
    phase: (i / 16) * Math.PI * 2,
    size: [0.95 + rng() * 0.75, 0.95 + rng() * 0.75, 1.4 + rng() * 1.3],
    zOff: (rng() - 0.5) * 2.2,
  }));
})();

// =========================================================================
// 二、8 条崖壁巨型多节血肉筋腱触臂预计算（左右两翼深扎入真实血肉崖壁！）
// =========================================================================
const TENTACLE_COUNT = 8;
const TENTACLE_SEGS = 12;
const TENTACLE_SPINES_PER_ARM = 9;

type TentacleSpec = {
  /** 严密扎入山崖内部的锚点（场景坐标） */
  root: V3;
  /** 左右翼标识：+1 北翼(+Y)，-1 南翼(-Y) */
  side: 1 | -1;
  /** 初始探出总长度（格） */
  length: number;
  /** 根部粗细（格） */
  baseRadius: number;
  /** 弧形外展偏角（弧度） */
  flareY: number;
  /** 上下弓起高度（格） */
  archZ: number;
  /** 挥击目标偏置（向西谷压迫） */
  sweepTargetOff: V3;
  phase: number;
  freq: number;
  shade: number;
};

const TENTACLES: readonly TentacleSpec[] = [
  // 北翼 4 条（Y ∈ [-556, -544]，对应北翼肉峰与西北前峰崖壁）
  { root: [844, -555, 114], side: 1, length: 34, baseRadius: 3.4, flareY: 9.5, archZ: 12, sweepTargetOff: [-30, -8, -8], phase: 0.2, freq: 1.55, shade: 0.94 },
  { root: [845, -548, 102], side: 1, length: 38, baseRadius: 3.8, flareY: 13.5, archZ: 6, sweepTargetOff: [-36, -12, -10], phase: 1.4, freq: 1.72, shade: 0.88 },
  { root: [843, -553, 89], side: 1, length: 32, baseRadius: 3.3, flareY: 8.5, archZ: -2, sweepTargetOff: [-31, -9, -12], phase: 2.7, freq: 1.48, shade: 0.82 },
  { root: [850, -544, 80], side: 1, length: 28, baseRadius: 3.0, flareY: 11.0, archZ: -4, sweepTargetOff: [-28, -11, -6], phase: 3.9, freq: 1.64, shade: 0.9 },
  // 南翼 4 条（Y ∈ [-591, -579]，对应南翼肉峰与西南前峰崖壁）
  { root: [844, -581, 115], side: -1, length: 35, baseRadius: 3.5, flareY: -10.0, archZ: 13, sweepTargetOff: [-31, 8, -9], phase: 0.9, freq: 1.6, shade: 0.92 },
  { root: [846, -588, 103], side: -1, length: 39, baseRadius: 3.9, flareY: -14.0, archZ: 5, sweepTargetOff: [-37, 13, -10], phase: 2.1, freq: 1.78, shade: 0.85 },
  { root: [843, -582, 90], side: -1, length: 33, baseRadius: 3.4, flareY: -9.0, archZ: -2, sweepTargetOff: [-32, 10, -13], phase: 3.3, freq: 1.52, shade: 0.8 },
  { root: [851, -591, 81], side: -1, length: 29, baseRadius: 3.1, flareY: -11.5, archZ: -4, sweepTargetOff: [-29, 12, -5], phase: 4.6, freq: 1.68, shade: 0.89 },
];

// =========================================================================
// 三、3 条从山崖暗腔探出的巨型 Biomancy 血肉巨舌（12 节扭曲伸缩 + 滴落黏液）
// =========================================================================
const TONGUE_COUNT = 3;
const TONGUE_SEGS = 12;

type TongueSpec = {
  root: V3;
  length: number;
  baseWidth: number;
  yawBias: number;
  droopZ: number;
  phase: number;
};

const MOUNTAIN_TONGUES: readonly TongueSpec[] = [
  // 中央主巨舌：从巨口下颚深腔向下探吐而出
  { root: [842, -568, 91.5], length: 27, baseWidth: 2.7, yawBias: 0, droopZ: -9.5, phase: 0.4 },
  // 北侧副巨舌：从巨腔东北侧肉缝斜吐
  { root: [843, -559, 96.5], length: 22, baseWidth: 2.1, yawBias: 0.24, droopZ: -7.0, phase: 2.1 },
  // 南侧副巨舌：从巨腔东南侧肉缝斜吐
  { root: [843, -577, 96.0], length: 23, baseWidth: 2.2, yawBias: -0.26, droopZ: -7.5, phase: 3.8 },
];

// =========================================================================
// 四、山崖深处脉动肉瘤腔与 16 条深紫再生血管脉络路径（全部锚定在真实西坡山脊）
// =========================================================================
type CystSpec = { pos: V3; size: V3; rot: V3; phase: number; kind: 'flesh' | 'purple' | 'orifice'; shade: number };

const CLIFF_CYSTS: readonly CystSpec[] = (() => {
  const rng = mulberry32(20260803);
  const out: CystSpec[] = [];
  // 沿巨腔四周与南北翼峭壁分布 28 处脉动肉瘤囊肿，严格嵌在实心肉崖面上（绝不悬空凸出峰隙天空！）
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const pick = rng();
    const kind: CystSpec['kind'] = pick < 0.72 ? 'flesh' : pick < 0.9 ? 'purple' : 'orifice';
    // 深紫结晶囊肿紧贴巨腔内缘（ring 12.5~16），肉瘤紧贴峭壁（ring 14~21），彻底杜绝空中飘浮紫方块
    const ring = kind === 'purple' ? 12.5 + rng() * 3.6 : i < 14 ? 14.5 + rng() * 3.5 : 18.0 + rng() * 5.0;
    const py = ANCHORS.fleshCore[1] + Math.cos(a) * ring * 0.95;
    const pz = clamp(ANCHORS.fleshCore[2] + Math.sin(a) * ring * 0.78, 80, 117);
    const distFromCenter = Math.hypot(py - ANCHORS.fleshCore[1], (pz - ANCHORS.fleshCore[2]) * 0.9);
    const px = clamp(841 + distFromCenter * 0.45 + (rng() - 0.5) * 2.2, 839, 859);
    const s = kind === 'purple' ? 1.35 + rng() * 1.05 : 1.9 + rng() * 2.1;
    out.push({
      pos: [px, py, pz],
      size: [s * (0.75 + rng() * 0.35), s * (0.85 + rng() * 0.38), s * (0.85 + rng() * 0.38)],
      rot: [rng() * 0.6, rng() * 0.6, rng() * 0.6],
      phase: rng() * Math.PI * 2,
      kind,
      shade: 0.76 + rng() * 0.24,
    });
  }
  return out;
})();

// 16 条沿着血肉巨山山崖向中心紫核汇流的再生脉络样条（供 regenPulse 时 160+ 条深紫流光狂涌！）
type VeinPath = { pts: readonly V3[]; phase: number; speed: number };

const REGEN_VEIN_PATHS: readonly VeinPath[] = (() => {
  const rng = mulberry32(20260817);
  const core: V3 = [ANCHORS.fleshCore[0] - 2.2, ANCHORS.fleshCore[1], ANCHORS.fleshCore[2]];
  return Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + (rng() - 0.5) * 0.16;
    const farR = 26 + rng() * 14;
    const startY = core[1] + Math.cos(a) * farR * 1.05;
    const startZ = clamp(core[2] + Math.sin(a) * farR * 0.92, 74, 130);
    const startX = clamp(841 + farR * 0.42 + (rng() - 0.5) * 4, 836, 864);
    const start: V3 = [startX, startY, startZ];
    const mid1: V3 = [
      lerp(start[0], core[0], 0.35) - 2.8 + (rng() - 0.5) * 2.5,
      lerp(start[1], core[1], 0.35) + (rng() - 0.5) * 4.5,
      lerp(start[2], core[2], 0.35) + (rng() - 0.5) * 4.0,
    ];
    const mid2: V3 = [
      lerp(start[0], core[0], 0.72) - 3.6 + (rng() - 0.5) * 2.0,
      lerp(start[1], core[1], 0.72) + (rng() - 0.5) * 2.8,
      lerp(start[2], core[2], 0.72) + (rng() - 0.5) * 2.8,
    ];
    return { pts: [start, mid1, mid2, core], phase: rng(), speed: 0.42 + rng() * 0.36 };
  });
})();

/** 三次贝塞尔曲线采样 */
const sampleCubic = (p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 => {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return [
    p0[0] * b0 + p1[0] * b1 + p2[0] * b2 + p3[0] * b3,
    p0[1] * b0 + p1[1] * b1 + p2[1] * b2 + p3[1] * b3,
    p0[2] * b0 + p1[2] * b1 + p2[2] * b2 + p3[2] * b3,
  ];
};

/** 按两点连线写入体素段矩阵（体素长轴为本地 +Y，面向从 a 到 b） */
const setSegmentMatrix = (
  mesh: THREE.InstancedMesh,
  idx: number,
  a: V3,
  b: V3,
  sx: number,
  sz: number,
  lenMul = 1.08,
  rollAngle = 0,
) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) {
    tmpPos.set(0, 0, -9999);
    tmpScale.set(0.001, 0.001, 0.001);
    tmpQuat.identity();
  } else {
    tmpPos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
    tmpDir.set(dx / len, dy / len, dz / len);
    tmpQuat.setFromUnitVectors(tmpAxisY, tmpDir);
    if (Math.abs(rollAngle) > 1e-4) {
      tmpObj.quaternion.setFromAxisAngle(tmpDir, rollAngle);
      tmpQuat.premultiply(tmpObj.quaternion);
    }
    tmpScale.set(sx, len * lenMul, sz);
  }
  tmpMat.compose(tmpPos, tmpQuat, tmpScale);
  mesh.setMatrixAt(idx, tmpMat);
};

// 隐藏未使用实例的统一工具（同时初始化实例色，避免首帧全隐藏导致 Three 延迟创建 instanceColor 触发着色器重编译）
const hideInstance = (mesh: THREE.InstancedMesh, idx: number, initColor = true) => {
  tmpPos.set(0, 0, -9999);
  tmpQuat.identity();
  tmpScale.set(0.001, 0.001, 0.001);
  tmpMat.compose(tmpPos, tmpQuat, tmpScale);
  mesh.setMatrixAt(idx, tmpMat);
  if (initColor) {
    tmpColor.setRGB(1, 1, 1);
    mesh.setColorAt(idx, tmpColor);
  }
};

/** 活体血肉巨山 Boss 动态器官层（严密嵌合在真实 1×1×1 Biomancy 血肉巨山的崖壁与山腹巨腔中） */
export const LivingFleshMountainBoss: React.FC<LivingFleshMountainProps> = ({
  sec,
  awakeProgress,
  coreOverload,
  mawDamage = 0,
  tentacleSweep = 0,
  regenPulse = 0,
  burialProgress = 0,
  hurt = 0,
}) => {
  const uAwake = clamp01(awakeProgress);
  const uOverload = clamp(coreOverload, 0, 3.2);
  const uDamage = clamp01(mawDamage);
  const uSweep = clamp01(tentacleSweep);
  const uRegen = clamp01(regenPulse);
  const uBurial = clamp01(burialProgress);
  const uHurt = clamp01(hurt);

  // 终战雪山彻底活埋后隐藏全部动态器官，避免穿透外层 1×1×1 皑皑白雪壳
  const aliveScale = 1 - smoothstep(0.68, 0.96, uBurial);

  // 音乐踩拍律动 + 心跳与受击震颤（让整座血肉巨山、巨口、8 条巨触须与紫核始终跟随 BAIXO XEQUE 节拍摆动；4E 真空定格传入常值 sec 时自动纹丝不动）
  const groove = beatGroove(sec);
  const heartBeat = clamp01(groove.pulse * 0.85 + Math.pow(0.5 + 0.5 * Math.sin(sec * (2.6 + uOverload * 1.4)), 2.5) * 0.25);
  const hurtJitterX = uHurt > 0.01 ? Math.sin(sec * 58) * 0.45 * uHurt : 0;
  const hurtJitterY = uHurt > 0.01 ? Math.cos(sec * 47) * 0.55 * uHurt : 0;

  // 创建可原地更新的动态材质（绝不把动态浮点数传给 getBlockMaterial 避免缓存泄漏！）
  const mats = useMemo(() => {
    const primalTex = getPixelTexture('primalFlesh');
    const malignantTex = getPixelTexture('malignantFlesh');
    const fibrousTex = getPixelTexture('fibrousFlesh');
    const porousTex = getPixelTexture('porousPrimalFlesh');
    const fleshTex = getPixelTexture('flesh');
    const obsidianTex = getSquareFrameTexture('cryingObsidian', 0);
    const orificeTex = getPixelTexture('primalOrificeLeaking');

    const primalFlesh = new THREE.MeshStandardMaterial({
      map: primalTex,
      color: '#a82e48',
      emissive: new THREE.Color('#2d0512'),
      emissiveIntensity: 0.24,
      roughness: 0.72,
      metalness: 0.04,
    });
    const malignantFlesh = new THREE.MeshStandardMaterial({
      map: malignantTex,
      color: '#8f243c',
      emissive: new THREE.Color('#280410'),
      emissiveIntensity: 0.22,
      roughness: 0.78,
      metalness: 0.03,
    });
    const fibrousFlesh = new THREE.MeshStandardMaterial({
      map: fibrousTex,
      color: '#b0344d',
      emissive: new THREE.Color('#320616'),
      emissiveIntensity: 0.26,
      roughness: 0.68,
      metalness: 0.05,
    });
    const porousFlesh = new THREE.MeshStandardMaterial({
      map: porousTex,
      color: '#962842',
      emissive: new THREE.Color('#2c0716'),
      emissiveIntensity: 0.25,
      roughness: 0.76,
      metalness: 0.04,
    });
    const tongueFlesh = new THREE.MeshStandardMaterial({
      map: fleshTex,
      color: '#ba3b55',
      emissive: new THREE.Color('#3b0a18'),
      emissiveIntensity: 0.28,
      // 湿润黏膜光泽
      roughness: 0.42,
      metalness: 0.08,
    });
    const boneTooth = new THREE.MeshStandardMaterial({
      color: '#e8ddd0',
      emissive: new THREE.Color('#2a121b'),
      emissiveIntensity: 0.14,
      roughness: 0.62,
      metalness: 0.05,
    });
    const purpleCrystal = new THREE.MeshStandardMaterial({
      map: obsidianTex,
      color: '#5a1d82',
      emissive: new THREE.Color('#440d78'),
      emissiveIntensity: 0.48,
      roughness: 0.4,
      metalness: 0.14,
    });
    const orificeDark = new THREE.MeshStandardMaterial({
      map: orificeTex,
      color: '#6b4752',
      emissive: new THREE.Color('#1d2e12'),
      emissiveIntensity: 0.22,
      roughness: 0.65,
      metalness: 0.05,
    });
    const starInner = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f7c6ff'),
      toneMapped: false,
    });
    const starShell = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#b838ff'),
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
      depthWrite: false,
    });
    return {
      primalFlesh,
      malignantFlesh,
      fibrousFlesh,
      porousFlesh,
      tongueFlesh,
      boneTooth,
      purpleCrystal,
      orificeDark,
      starInner,
      starShell,
    };
  }, []);

  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose());
    },
    [mats],
  );

  // 静态材质留给不需要动态改色的小装饰
  const cradleRingMat = useMemo(
    () => getBlockMaterial('fibrousFlesh', { color: '#781d33', emissive: '#2e0618', emissiveIntensity: 0.35, roughness: 0.68 }),
    [],
  );

  // 原地更新动态材质颜色与自发光（响应 regenPulse / hurt / coreOverload / burialProgress）
  useLayoutEffect(() => {
    const frostK = smoothstep(0.32, 0.9, uBurial);
    const emissiveGain = (1 - frostK * 0.85) * (1 + uHurt * 1.4);

    // 再生脉冲或受击时，血肉自发光转为暗紫脉动或受创猩红
    const fleshEmissiveHex = uHurt > 0.12 ? '#961224' : uRegen > 0.15 ? '#6e149c' : '#2d0512';
    const fleshEmissiveVal = (0.22 + uRegen * 0.62 + uHurt * 0.75 + heartBeat * 0.08 * uAwake) * (1 - frostK * 0.85);
    mats.primalFlesh.emissive.set(fleshEmissiveHex);
    mats.primalFlesh.emissiveIntensity = fleshEmissiveVal;
    mats.malignantFlesh.emissive.set(fleshEmissiveHex);
    mats.malignantFlesh.emissiveIntensity = fleshEmissiveVal * 0.92;
    mats.fibrousFlesh.emissive.set(fleshEmissiveHex);
    mats.fibrousFlesh.emissiveIntensity = fleshEmissiveVal * 1.05;
    mats.porousFlesh.emissive.set(fleshEmissiveHex);
    mats.porousFlesh.emissiveIntensity = fleshEmissiveVal * 0.96;
    mats.tongueFlesh.emissive.set(uHurt > 0.12 ? '#a8182e' : '#3a0918');
    mats.tongueFlesh.emissiveIntensity = (0.26 + uHurt * 0.65) * (1 - frostK * 0.85);

    // 随雪山活埋逐渐覆霜发冷
    mats.boneTooth.color.set('#e8ddd0').lerp(FROST_TINT, frostK * 0.55);
    mats.boneTooth.emissiveIntensity = (0.14 + uHurt * 0.35) * (1 - frostK * 0.8);

    // 紫核能量强度
    const coreGlow = (0.55 + uOverload * 0.85 + uRegen * 0.75 + heartBeat * 0.25) * emissiveGain;
    mats.purpleCrystal.emissiveIntensity = clamp(coreGlow * 0.85, 0.15, 3.2);
    mats.starInner.color.set('#fae0ff').multiplyScalar(clamp(1.25 + uOverload * 0.8 + heartBeat * 0.35, 0.6, 4.0) * (1 - frostK * 0.75));
    mats.starShell.color.set('#b430ff').multiplyScalar(clamp(0.95 + uOverload * 0.65 + uRegen * 0.45, 0.4, 3.2) * (1 - frostK * 0.8));
    mats.starShell.opacity = clamp(0.45 + uOverload * 0.16, 0.2, 0.86) * (1 - frostK * 0.85);
  }, [mats, uOverload, uRegen, uHurt, uBurial, uAwake, heartBeat]);

  // InstancedMesh 引用集合
  const linerRef = useRef<THREE.InstancedMesh>(null);
  const mawFleshRef = useRef<THREE.InstancedMesh>(null);
  const mawToothRef = useRef<THREE.InstancedMesh>(null);
  const coreCrystalRef = useRef<THREE.InstancedMesh>(null);
  const tentacleMainRef = useRef<THREE.InstancedMesh>(null);
  const tentacleSpineRef = useRef<THREE.InstancedMesh>(null);
  const tentacleFinRef = useRef<THREE.InstancedMesh>(null);
  const tongueMainRef = useRef<THREE.InstancedMesh>(null);
  const cystFleshRef = useRef<THREE.InstancedMesh>(null);
  const cystPurpleRef = useRef<THREE.InstancedMesh>(null);
  const cystOrificeRef = useRef<THREE.InstancedMesh>(null);

  // 预计算三类囊肿的子数组，避免每帧过滤
  const cystGroups = useMemo(
    () => ({
      flesh: CLIFF_CYSTS.filter((c) => c.kind === 'flesh'),
      purple: CLIFF_CYSTS.filter((c) => c.kind === 'purple'),
      orifice: CLIFF_CYSTS.filter((c) => c.kind === 'orifice'),
    }),
    [],
  );

  const mawFleshTotal = PETAL_COUNT * PETAL_FLESH_SEGS;
  const mawToothTotal = PETAL_COUNT * (PETAL_TOOTH_SEGS + PETAL_SIDE_BARBS);
  const tentacleMainTotal = TENTACLE_COUNT * TENTACLE_SEGS;
  const tentacleSpineTotal = TENTACLE_COUNT * TENTACLE_SPINES_PER_ARM;
  const tentacleFinTotal = TENTACLE_COUNT * 6;
  const tongueTotal = TONGUE_COUNT * TONGUE_SEGS;

  // 每帧更新所有体素动态器官矩阵与实例色
  useLayoutEffect(() => {
    const corePos: V3 = [ANCHORS.fleshCore[0] + hurtJitterX, ANCHORS.fleshCore[1] + hurtJitterY, ANCHORS.fleshCore[2]];
    const frostK = smoothstep(0.35, 0.92, uBurial);

    // -----------------------------------------------------------------------
    // 1. 深腔肉膜衬环（紧贴静态体素山腹空腔）
    // -----------------------------------------------------------------------
    const linerMesh = linerRef.current;
    if (linerMesh) {
      for (let i = 0; i < CAVITY_LINERS.length; i++) {
        const l = CAVITY_LINERS[i]!;
        if (aliveScale <= 0.01) {
          hideInstance(linerMesh, i);
          continue;
        }
        const breath = 1 + groove.pulse * (0.09 + uAwake * 0.08) + Math.sin(sec * 2.4 + l.phase) * 0.03;
        tmpPos.set(l.pos[0] + hurtJitterX, l.pos[1] + hurtJitterY + groove.sway * 0.75 * (1 - frostK), l.pos[2] + groove.pulse * 0.45 * (1 - frostK));
        tmpObj.rotation.set(l.rotX + groove.sway * 0.14 * (1 - frostK), 0.12 * Math.sin(sec * 1.6 + l.phase), 0);
        tmpObj.updateMatrix();
        tmpQuat.setFromEuler(tmpObj.rotation);
        tmpScale.set(l.size[0] * breath * aliveScale, l.size[1] * breath * aliveScale, l.size[2] * breath * aliveScale);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        linerMesh.setMatrixAt(i, tmpMat);
        tmpColor.setRGB(l.shade, l.shade * 0.88, l.shade * 0.9).lerp(FROST_TINT, frostK * 0.45);
        linerMesh.setColorAt(i, tmpColor);
      }
      linerMesh.instanceMatrix.needsUpdate = true;
      if (linerMesh.instanceColor) linerMesh.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // 2. 山腹巨口 10 瓣弯曲交错暗红肉瓣 + 惨白巨型骨齿护核笼（可随 mawDamage 崩裂飞散！）
    // -----------------------------------------------------------------------
    const mfMesh = mawFleshRef.current;
    const mtMesh = mawToothRef.current;
    if (mfMesh && mtMesh) {
      let fIdx = 0;
      let tIdx = 0;
      for (let p = 0; p < PETAL_COUNT; p++) {
        const sp = MAW_PETALS[p]!;
        const radialY = Math.cos(sp.angle);
        const radialZ = Math.sin(sp.angle);
        const tangentY = -radialZ;
        const tangentZ = radialY;

        // 本瓣碎裂崩飞进度（0=完整护核，>0=从根部崩断向外西侧砸飞翻滚）
        const localBreak = clamp01((uDamage - sp.breakDelay) / Math.max(0.18, 1 - sp.breakDelay));
        const breakEase = easeOutCubic(localBreak);
        // 踩拍咀嚼张合与左右摆动：每记重鼓巨口猛张咬合，肉瓣随节拍左右晃荡！
        const breathOsc =
          (groove.pulse * (0.16 + uAwake * 0.14) + groove.sway * (0.07 + uAwake * 0.06) * Math.sin(sp.angle)) * (1 - frostK * 0.8) +
          Math.sin(sec * (2.2 + uAwake * 1.8) + sp.phase) * 0.03;
        const openAngle = lerp(0.18, 0.72, uAwake) + breathOsc + uOverload * 0.07;
        const petalSwayY = groove.sway * (1.8 + uAwake * 1.6) * (1 - frostK * 0.85);
        const petalHopZ = groove.pulse * (1.4 + uAwake * 1.2) * (1 - frostK * 0.85);

        // 根部起点严密扎在山腹巨腔口缘内侧
        const rootPos: V3 = [
          corePos[0] + 3.2,
          corePos[1] + radialY * sp.ry,
          corePos[2] + radialZ * sp.rz,
        ];

        // 弯曲肉瓣中轴：前段向西 -X 略外翻，中段向前拱起，末段弯钩扣向中心（张开时外翻！）
        const midPush = sp.baseLen * 0.56;
        const tipPush = sp.baseLen * (0.95 + uAwake * 0.2);
        const flareMid = lerp(-0.8, 3.8, openAngle);
        const hookTip = lerp(-6.6, 5.4, openAngle);

        const p1: V3 = [
          rootPos[0] - midPush * 0.52,
          rootPos[1] + radialY * (flareMid * 0.55) + petalSwayY * 0.35,
          rootPos[2] + radialZ * (flareMid * 0.55) + petalHopZ * 0.35,
        ];
        const p2: V3 = [
          rootPos[0] - midPush * 1.05,
          rootPos[1] + radialY * flareMid + petalSwayY * 0.75,
          rootPos[2] + radialZ * flareMid + petalHopZ * 0.75,
        ];
        const p3: V3 = [
          rootPos[0] - tipPush,
          rootPos[1] + radialY * hookTip + petalSwayY,
          rootPos[2] + radialZ * hookTip + petalHopZ,
        ];

        // 飞散位移与翻滚旋转（当 localBreak > 0，前 80% 崩断飞散，根部留残桩！）
        const shatterFade = 1 - smoothstep(0.72, 1.0, localBreak);
        const flyDist = breakEase * sp.flySpeed * 1.15;
        const gravityDrop = localBreak * localBreak * 14;
        const pivotBreak = sampleCubic(rootPos, p1, p2, p3, 0.25);

        const transformBrokenPoint = (pt: V3, segFrac: number): V3 => {
          if (localBreak <= 0.001 || segFrac < 0.22) return pt;
          // 绕断口翻滚并沿 flyDir 轰飞
          const rel = vSub(pt, pivotBreak);
          tmpSpinAxis.set(sp.spinAxis[0], sp.spinAxis[1], sp.spinAxis[2]);
          tmpObj.quaternion.setFromAxisAngle(tmpSpinAxis, localBreak * sp.spinRate * (0.8 + segFrac * 0.5));
          tmpRelVec.set(rel[0], rel[1], rel[2]).applyQuaternion(tmpObj.quaternion);
          return [
            pivotBreak[0] + tmpRelVec.x + sp.flyDir[0] * flyDist,
            pivotBreak[1] + tmpRelVec.y + sp.flyDir[1] * flyDist,
            pivotBreak[2] + tmpRelVec.z + sp.flyDir[2] * flyDist - gravityDrop,
          ];
        };

        // 2a. 外侧 5 节厚实暗红血肉护瓣
        for (let s = 0; s < PETAL_FLESH_SEGS; s++) {
          const u0 = s / PETAL_FLESH_SEGS;
          const u1 = (s + 1) / PETAL_FLESH_SEGS;
          const isStub = s === 0;
          const vis = aliveScale * (isStub ? 1 : shatterFade);
          if (vis <= 0.01) {
            hideInstance(mfMesh, fIdx);
          } else {
            const a = transformBrokenPoint(sampleCubic(rootPos, p1, p2, p3, u0), u0);
            const b = transformBrokenPoint(sampleCubic(rootPos, p1, p2, p3, u1), u1);
            const taper = lerp(1.0, 0.42, (u0 + u1) * 0.5);
            setSegmentMatrix(mfMesh, fIdx, a, b, sp.width * taper * vis, sp.width * 0.82 * taper * vis, 1.14, sp.angle);
            tmpColor
              .setRGB(sp.shade * lerp(0.85, 1.05, u0), sp.shade * 0.82, sp.shade * 0.86)
              .lerp(FROST_TINT, frostK * 0.5);
            mfMesh.setColorAt(fIdx, tmpColor);
          }
          fIdx++;
        }

        // 2b. 内侧 5 节弧形弯勾惨白巨型骨齿（比肉瓣更靠内缘、更尖锐并伸出肉瓣前端！）
        const toothOffset = -1.65;
        const tRoot: V3 = [rootPos[0] - 1.2, rootPos[1] + radialY * toothOffset, rootPos[2] + radialZ * toothOffset];
        const tP1: V3 = [p1[0] - 1.5, p1[1] + radialY * (toothOffset * 1.05), p1[2] + radialZ * (toothOffset * 1.05)];
        const tP2: V3 = [p2[0] - 2.2, p2[1] + radialY * (toothOffset * 1.15), p2[2] + radialZ * (toothOffset * 1.15)];
        const tP3: V3 = [p3[0] - 4.2, p3[1] + radialY * (toothOffset * 1.65), p3[2] + radialZ * (toothOffset * 1.65)];

        for (let s = 0; s < PETAL_TOOTH_SEGS; s++) {
          const u0 = s / PETAL_TOOTH_SEGS;
          const u1 = (s + 1) / PETAL_TOOTH_SEGS;
          const isStub = s === 0 && localBreak < 0.85;
          const vis = aliveScale * (isStub ? 1 : shatterFade);
          if (vis <= 0.01) {
            hideInstance(mtMesh, tIdx);
          } else {
            const a = transformBrokenPoint(sampleCubic(tRoot, tP1, tP2, tP3, u0), u0);
            const b = transformBrokenPoint(sampleCubic(tRoot, tP1, tP2, tP3, u1), u1);
            const taper = lerp(1.0, 0.22, (u0 + u1) * 0.5);
            const w = sp.width * 0.58 * taper * vis;
            setSegmentMatrix(mtMesh, tIdx, a, b, w, w * 0.86, 1.12, sp.angle);
            // 根部带血肉暗红染渍，齿尖惨白发冷
            tmpColor.set('#d4b4a8').lerp(tmpColorB.set('#f4eee4'), smoothstep(0.05, 0.65, u0)).lerp(FROST_TINT, frostK * 0.45);
            mtMesh.setColorAt(tIdx, tmpColor);
          }
          tIdx++;
        }

        // 2c. 每瓣两侧 2 颗副骨牙（增强 Biomancy 颌骨锯齿剪影）
        for (let sb = 0; sb < PETAL_SIDE_BARBS; sb++) {
          const sideSign = sb === 0 ? -1 : 1;
          const uMid = 0.44 + sb * 0.14;
          const vis = aliveScale * shatterFade;
          if (vis <= 0.01) {
            hideInstance(mtMesh, tIdx);
          } else {
            const basePt = sampleCubic(tRoot, tP1, tP2, tP3, uMid);
            const tipPt: V3 = [
              basePt[0] - 2.6,
              basePt[1] + tangentY * sideSign * 2.1 - radialY * 1.4,
              basePt[2] + tangentZ * sideSign * 2.1 - radialZ * 1.4,
            ];
            const a = transformBrokenPoint(basePt, uMid);
            const b = transformBrokenPoint(tipPt, uMid + 0.15);
            setSegmentMatrix(mtMesh, tIdx, a, b, 0.88 * vis, 0.78 * vis, 1.05, sp.angle);
            tmpColor.set('#eadfd2').lerp(FROST_TINT, frostK * 0.45);
            mtMesh.setColorAt(tIdx, tmpColor);
          }
          tIdx++;
        }
      }
      mfMesh.instanceMatrix.needsUpdate = true;
      if (mfMesh.instanceColor) mfMesh.instanceColor.needsUpdate = true;
      mtMesh.instanceMatrix.needsUpdate = true;
      if (mtMesh.instanceColor) mtMesh.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // 3. 紫核外环 16 块反向旋转哭泣黑曜石碎晶
    // -----------------------------------------------------------------------
    const ccMesh = coreCrystalRef.current;
    if (ccMesh) {
      const orbitGain = 1 + uOverload * 0.45 + uRegen * 0.3;
      const coreFrontX = corePos[0] - 3.6;
      for (let i = 0; i < CORE_CRYSTALS.length; i++) {
        const c = CORE_CRYSTALS[i]!;
        if (aliveScale <= 0.01) {
          hideInstance(ccMesh, i, false);
          continue;
        }
        const ang = c.phase + sec * c.speed * orbitGain;
        const r = c.orbitR * (0.82 + uAwake * 0.25 + uOverload * 0.12 + heartBeat * 0.06);
        const ly = Math.cos(ang) * r;
        const lz = Math.sin(ang) * r;
        const lx = Math.sin(ang * 2 + c.phase) * 1.6 + Math.cos(ang) * c.tilt * 2.4;
        tmpPos.set(coreFrontX + lx, corePos[1] + ly, corePos[2] + lz + c.zOff * 0.4);
        tmpObj.rotation.set(sec * 1.4 + i, sec * 1.9 * c.speed, ang);
        tmpQuat.setFromEuler(tmpObj.rotation);
        const sc = (0.7 + uAwake * 0.35 + uOverload * 0.12) * aliveScale;
        tmpScale.set(c.size[0] * sc, c.size[1] * sc, c.size[2] * sc);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        ccMesh.setMatrixAt(i, tmpMat);
      }
      ccMesh.instanceMatrix.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // 4. 8 条崖壁撕裂伸出的 12 节多段有机弯曲血肉筋腱巨触臂 + 骨脊刺 + 侧筋瓣
    // -----------------------------------------------------------------------
    const tMain = tentacleMainRef.current;
    const tSpine = tentacleSpineRef.current;
    const tFin = tentacleFinRef.current;
    if (tMain && tSpine && tFin) {
      let mIdx = 0;
      let spIdx = 0;
      let fnIdx = 0;

      // 触臂随 awakeProgress 从山崖钻出，随 burialProgress 僵硬收束
      const emerge = lerp(0.18, 1.0, smoothstep(0.0, 0.92, uAwake)) * (1 - smoothstep(0.35, 0.95, uBurial) * 0.72);

      for (let a = 0; a < TENTACLE_COUNT; a++) {
        const arm = TENTACLES[a]!;
        const armG = beatGroove(sec, (a % 4) * 0.14);
        const root: V3 = [arm.root[0] + hurtJitterX * 0.5, arm.root[1] + hurtJitterY * 0.5, arm.root[2]];
        // 挥击波相 + 强音乐踩拍摆动（8 条触臂始终随 BAIXO XEQUE 左右狂摆与拍点抽打，同时主要在山壁 Y/Z 平面摆动不乱挡镜头！）
        const whipPhase = sec * (arm.freq + uSweep * 1.85) + arm.phase;
        const slamWave = Math.sin(whipPhase);
        const slamCos = Math.cos(whipPhase * 0.78 + a);
        const beatSway = armG.sway * (1 - frostK * 0.85);
        const beatPump = armG.pulse * (1 - frostK * 0.85);
        const reach = arm.length * emerge * (1 + uSweep * 0.22 + beatPump * 0.08);

        // 构造 4 控制点平滑有机三次贝塞尔曲线：根部扎进山崖 → 外拱肉肘 → 前扑弯曲 → 鞭梢随拍挥砸
        const p1: V3 = [
          root[0] - reach * 0.34,
          root[1] + arm.flareY * (0.58 - uSweep * 0.22) + slamCos * (1.8 + uSweep * 3.5) + beatSway * 2.4,
          root[2] + arm.archZ * 0.65 + slamWave * (1.6 + uSweep * 3.2) + beatPump * 2.0,
        ];
        const p2: V3 = [
          root[0] - reach * 0.72 + uSweep * arm.sweepTargetOff[0] * 0.24,
          root[1] + arm.flareY * (0.85 - uSweep * 0.52) + uSweep * arm.sweepTargetOff[1] * 0.45 + slamWave * (2.2 + uSweep * 5.2) * arm.side + beatSway * (5.2 + uSweep * 3.8),
          root[2] + arm.archZ * 0.48 + uSweep * arm.sweepTargetOff[2] * 0.4 + slamCos * (2.2 + uSweep * 5.5) + beatPump * (4.2 + uSweep * 3.2),
        ];
        const p3: V3 = [
          root[0] - reach + uSweep * arm.sweepTargetOff[0] * 0.42,
          root[1] + arm.flareY * (0.35 - uSweep * 0.55) + uSweep * arm.sweepTargetOff[1] * 0.85 + Math.sin(whipPhase - 0.9) * (3.0 + uSweep * 7.5) + beatSway * (7.8 + uSweep * 5.5),
          root[2] + arm.archZ * 0.08 + uSweep * arm.sweepTargetOff[2] * 0.85 + Math.cos(whipPhase - 0.8) * (2.8 + uSweep * 6.8) + beatPump * (6.0 + uSweep * 4.2),
        ];

        // 预采样 13 个脊柱关节坐标（叠加上二阶行波扭动与鼓点波纹）
        const joints: V3[] = [];
        for (let k = 0; k <= TENTACLE_SEGS; k++) {
          const u = k / TENTACLE_SEGS;
          const basePt = sampleCubic(root, p1, p2, p3, u);
          const waveAmp = u * u * (1.4 + uSweep * 3.0) * (1 - frostK * 0.85);
          const waveY = Math.sin(whipPhase * 1.45 - u * 4.2) * waveAmp + beatSway * u * u * 2.8;
          const waveZ = Math.cos(whipPhase * 1.25 - u * 3.8) * waveAmp * 0.85 + beatPump * u * u * 2.2;
          joints.push([basePt[0], basePt[1] + waveY, basePt[2] + waveZ]);
        }

        // 4a. 写入 12 节主干血肉体素块（从粗壮肌腱平滑收细到锋利鞭尖）
        for (let s = 0; s < TENTACLE_SEGS; s++) {
          const uMid = (s + 0.5) / TENTACLE_SEGS;
          if (aliveScale <= 0.01) {
            hideInstance(tMain, mIdx);
          } else {
            const pA = joints[s]!;
            const pB = joints[s + 1]!;
            // 关节处略微膨大模拟血肉肌肉节感
            const muscleBulge = 1 + 0.14 * Math.sin(s * 2.4 + sec * 3.2 + arm.phase);
            const r = arm.baseRadius * lerp(1.05, 0.26, Math.pow(uMid, 0.82)) * muscleBulge * aliveScale;
            setSegmentMatrix(tMain, mIdx, pA, pB, r, r * 0.92, 1.15, uMid * 1.2 * arm.side);
            // 根部深暗紫褐 → 尖端鲜暗猩红
            tmpColor
              .setRGB(arm.shade * lerp(0.74, 1.14, uMid), arm.shade * lerp(0.68, 0.92, uMid), arm.shade * lerp(0.74, 0.88, uMid))
              .lerp(FROST_TINT, frostK * 0.55);
            tMain.setColorAt(mIdx, tmpColor);
          }
          mIdx++;
        }

        // 4b. 沿外弧脊背长出的 9 根惨白骨脊刺（每节背向朝外斜挑，极强恐怖剪影！）
        for (let k = 0; k < TENTACLE_SPINES_PER_ARM; k++) {
          const seg = k + 2; // 从第 2 节到第 10 节
          const u = seg / TENTACLE_SEGS;
          if (aliveScale <= 0.01 || emerge < 0.25) {
            hideInstance(tSpine, spIdx);
          } else {
            const pCur = joints[seg]!;
            const pPrev = joints[seg - 1]!;
            const tang = vNorm(vSub(pCur, pPrev));
            const outRef: V3 = [0.25, arm.side * 0.72, 0.65];
            const spineDir = vNorm(vAdd(vScale(outRef, 0.82), vScale(tang, -0.35)));
            const spineLen = (2.8 + (1 - u) * 2.4) * aliveScale * clamp01(emerge * 1.2);
            const spineW = lerp(1.05, 0.45, u) * aliveScale;
            setSegmentMatrix(tSpine, spIdx, pCur, vMad(pCur, spineDir, spineLen), spineW, spineW * 0.82, 1.0);
            tmpColor.set('#dfd0c4').lerp(tmpColorB.set('#f5efe7'), u * 0.6).lerp(FROST_TINT, frostK * 0.48);
            tSpine.setColorAt(spIdx, tmpColor);
          }
          spIdx++;
        }

        // 4c. 沿触臂中前段附着的 6 块厚重纤维筋腱侧瓣（打破机械管状感，呈现有机撕裂肉肌）
        for (let f = 0; f < 6; f++) {
          const seg = f * 2 + 1;
          const u = seg / TENTACLE_SEGS;
          if (aliveScale <= 0.01) {
            hideInstance(tFin, fnIdx);
          } else {
            const pCur = joints[seg]!;
            const pNext = joints[Math.min(TENTACLE_SEGS, seg + 1)]!;
            const tang = vNorm(vSub(pNext, pCur));
            const sideDir = vNorm(vCross(tang, [0, 0, 1]), [0, arm.side, 0]);
            const flip = f % 2 === 0 ? 1 : -1;
            const finStart = vMad(pCur, sideDir, flip * arm.baseRadius * (1 - u * 0.6) * 0.45);
            const finEnd = vAdd(vMad(finStart, tang, 2.6 * (1 - u * 0.35)), vScale(sideDir, flip * 1.8 * (1 - u * 0.4)));
            const fw = lerp(1.9, 0.75, u) * aliveScale;
            setSegmentMatrix(tFin, fnIdx, finStart, finEnd, fw, fw * 0.65, 1.05);
            tmpColor.setRGB(arm.shade * 0.82, arm.shade * 0.68, arm.shade * 0.76).lerp(FROST_TINT, frostK * 0.5);
            tFin.setColorAt(fnIdx, tmpColor);
          }
          fnIdx++;
        }
      }

      tMain.instanceMatrix.needsUpdate = true;
      if (tMain.instanceColor) tMain.instanceColor.needsUpdate = true;
      tSpine.instanceMatrix.needsUpdate = true;
      if (tSpine.instanceColor) tSpine.instanceColor.needsUpdate = true;
      tFin.instanceMatrix.needsUpdate = true;
      if (tFin.instanceColor) tFin.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // 5. 3 条山崖暗腔探出的 12 节扭曲伸缩 Biomancy 巨舌
    // -----------------------------------------------------------------------
    const tgMesh = tongueMainRef.current;
    if (tgMesh) {
      let idx = 0;
      const stretchBase = lerp(0.16, 1.0, smoothstep(0.05, 0.9, uAwake)) * (1 - smoothstep(0.35, 0.92, uBurial) * 0.8);
      for (let t = 0; t < TONGUE_COUNT; t++) {
        const tg = MOUNTAIN_TONGUES[t]!;
        const tgG = beatGroove(sec, t * 0.25);
        const lickOsc = 0.78 + 0.24 * Math.sin(sec * (2.3 + uSweep * 1.6) + tg.phase) + tgG.pulse * 0.24 * (1 - frostK * 0.8);
        const curLen = tg.length * stretchBase * lickOsc;
        const root: V3 = [tg.root[0] + hurtJitterX * 0.5, tg.root[1] + hurtJitterY * 0.5, tg.root[2]];
        const dirY = Math.sin(tg.yawBias);
        const dirX = -Math.cos(tg.yawBias);

        const p1: V3 = [root[0] + dirX * curLen * 0.35, root[1] + dirY * curLen * 0.35 + Math.sin(sec * 3.1 + tg.phase) * 2.2 + tgG.sway * 1.8, root[2] - 1.2 + tgG.pulse * 1.2];
        const p2: V3 = [root[0] + dirX * curLen * 0.72, root[1] + dirY * curLen * 0.72 + Math.cos(sec * 3.8 + tg.phase) * 3.4 + tgG.sway * 3.8, root[2] + tg.droopZ * 0.62 + tgG.pulse * 2.2];
        const p3: V3 = [
          root[0] + dirX * curLen,
          root[1] + dirY * curLen + Math.sin(sec * 4.6 + tg.phase) * (3.2 + uSweep * 4.0) + tgG.sway * 5.2,
          root[2] + tg.droopZ + Math.sin(sec * 3.5 + tg.phase) * 2.6 + tgG.pulse * 3.2,
        ];

        for (let s = 0; s < TONGUE_SEGS; s++) {
          const u0 = s / TONGUE_SEGS;
          const u1 = (s + 1) / TONGUE_SEGS;
          if (aliveScale <= 0.01 || curLen < 1.2) {
            hideInstance(tgMesh, idx);
          } else {
            const a = sampleCubic(root, p1, p2, p3, u0);
            const b = sampleCubic(root, p1, p2, p3, u1);
            const uMid = (u0 + u1) * 0.5;
            // 巨舌扁宽肉质感：横向宽、竖向略扁，尖端收尖微卷
            const w = tg.baseWidth * lerp(1.0, 0.28, Math.pow(uMid, 0.85)) * aliveScale;
            const h = w * 0.64;
            setSegmentMatrix(tgMesh, idx, a, b, w, h, 1.14, Math.sin(uMid * 4 + sec * 3 + tg.phase) * 0.35);
            tmpColor.setRGB(lerp(0.84, 1.15, uMid), lerp(0.72, 0.9, uMid), lerp(0.78, 0.92, uMid)).lerp(FROST_TINT, frostK * 0.5);
            tgMesh.setColorAt(idx, tmpColor);
          }
          idx++;
        }
      }
      tgMesh.instanceMatrix.needsUpdate = true;
      if (tgMesh.instanceColor) tgMesh.instanceColor.needsUpdate = true;
    }

    // -----------------------------------------------------------------------
    // 6. 山崖深处 28 处脉动肉瘤腔与深紫囊肿节点
    // -----------------------------------------------------------------------
    const fillCysts = (mesh: THREE.InstancedMesh | null, list: readonly CystSpec[], pulseGain: number) => {
      if (!mesh) return;
      for (let i = 0; i < list.length; i++) {
        const c = list[i]!;
        if (aliveScale <= 0.01) {
          hideInstance(mesh, i);
          continue;
        }
        const beat = 1 + groove.pulse * (pulseGain * 1.5) * (1 - frostK * 0.8) + Math.sin(sec * (2.8 + uRegen * 3.2) + c.phase) * (pulseGain * 0.5);
        tmpPos.set(c.pos[0], c.pos[1], c.pos[2]);
        tmpObj.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
        tmpQuat.setFromEuler(tmpObj.rotation);
        tmpScale.set(c.size[0] * beat * aliveScale, c.size[1] * beat * aliveScale, c.size[2] * beat * aliveScale);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        mesh.setMatrixAt(i, tmpMat);
        tmpColor.setRGB(c.shade, c.shade * 0.86, c.shade * 0.92).lerp(FROST_TINT, frostK * 0.55);
        mesh.setColorAt(i, tmpColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    fillCysts(cystFleshRef.current, cystGroups.flesh, 0.08 + uAwake * 0.08);
    fillCysts(cystPurpleRef.current, cystGroups.purple, 0.12 + uOverload * 0.08 + uRegen * 0.14);
    fillCysts(cystOrificeRef.current, cystGroups.orifice, 0.06 + uAwake * 0.06);
  }, [sec, uAwake, uOverload, uDamage, uSweep, uRegen, uBurial, aliveScale, hurtJitterX, hurtJitterY, cystGroups]);

  // =========================================================================
  // 七、GlowQuads 能量层：本源紫核脉络流线 + 骨齿崩裂裂丝 + 巨舌黏液微光 + 160 条再生血管汇流！
  // =========================================================================
  const glowItems = useMemo<GlowItem[]>(() => {
    if (aliveScale <= 0.01) return [];
    const out: GlowItem[] = [];
    const coreX = ANCHORS.fleshCore[0] - 3.6 + hurtJitterX;
    const coreY = ANCHORS.fleshCore[1] + hurtJitterY;
    const coreZ = ANCHORS.fleshCore[2];
    const coreCenter: V3 = [coreX, coreY, coreZ];
    const dimBurial = 1 - smoothstep(0.45, 0.95, uBurial);

    // 7a. 本源温床紫核主光晕 + 3 圈交错轨道脉动能量流线（36 条）
    const coreAlpha = clamp((0.35 + uOverload * 0.42 + uRegen * 0.35 + heartBeat * 0.25) * dimBurial, 0, 1.8);
    if (coreAlpha > 0.02) {
      out.push(new Glow(coreCenter, undefined, 3.8 + uOverload * 1.4 + heartBeat * 0.8, CORE_HOT_RGB, coreAlpha * 0.85, 0.9, 1.5));
      out.push(new Glow(coreCenter, undefined, 9.2 + uOverload * 2.6, CORE_PURPLE_RGB, coreAlpha * 0.32, 0.15, 1.2));
      out.push(new Glow(coreCenter, undefined, 6.2 + uOverload * 1.6 + heartBeat * 0.9, VEIN_BRIGHT_RGB, coreAlpha * 0.36, 0.4, 1.2, 'ring'));

      for (let ring = 0; ring < 3; ring++) {
        const segs = 12;
        const rOrbit = 4.6 + ring * 2.1 + uOverload * 0.85;
        const spin = sec * (1.2 + ring * 0.45) * (ring % 2 === 0 ? 1 : -1) * (1 + uOverload * 0.35);
        const tiltY = (ring - 1) * 0.48;
        for (let s = 0; s < segs; s++) {
          const a0 = spin + (s / segs) * Math.PI * 2;
          const a1 = a0 + 0.36;
          const pt = (ang: number): V3 => [
            coreX + Math.sin(ang + ring) * 1.4 - 0.6,
            coreY + Math.cos(ang) * rOrbit,
            coreZ + Math.sin(ang) * rOrbit * Math.cos(tiltY),
          ];
          const flick = 0.55 + 0.45 * Math.sin(sec * 8 + s * 1.3 + ring * 2.1);
          out.push(new Glow(pt(a0), pt(a1), 0.24 + uOverload * 0.09, ring === 0 ? CORE_HOT_RGB : CORE_PURPLE_RGB, coreAlpha * 0.48 * flick, 0.65, 0.8));
        }
      }
    }

    // 7b. 第四幕护核骨齿崩裂时，从断口飙出的 24 条紫红撕裂能量光丝
    if (uDamage > 0.04 && uDamage < 0.96) {
      const dmgPow = Math.sin(uDamage * Math.PI) * dimBurial;
      const rng = mulberry32(449911 + Math.floor(sec * 16));
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + rng() * 0.25;
        const r0 = 7.5 + rng() * 3.5;
        const r1 = r0 + 4.5 + rng() * 6.5;
        const pA: V3 = [coreX + 1.5, coreY + Math.cos(a) * r0, coreZ + Math.sin(a) * r0];
        const pB: V3 = [coreX - 4.5 - rng() * 5.5, coreY + Math.cos(a) * r1, coreZ + Math.sin(a) * r1];
        out.push(new Glow(pA, pB, 0.2 + rng() * 0.16, i % 3 === 0 ? CORE_HOT_RGB : VEIN_BRIGHT_RGB, dmgPow * (0.55 + rng() * 0.45), 0.75, 0.6));
      }
    }

    // 7c. 3 条巨舌尖与下腹垂落的湿润黏液微光丝与滴落液珠（24 片）
    const tongueStretch = lerp(0.16, 1.0, smoothstep(0.05, 0.9, uAwake)) * (1 - smoothstep(0.35, 0.9, uBurial) * 0.8);
    if (tongueStretch > 0.3 && dimBurial > 0.1) {
      for (let t = 0; t < TONGUE_COUNT; t++) {
        const tg = MOUNTAIN_TONGUES[t]!;
        const lickOsc = 0.78 + 0.32 * Math.sin(sec * (2.3 + uSweep * 1.6) + tg.phase);
        const curLen = tg.length * tongueStretch * lickOsc;
        const dirX = -Math.cos(tg.yawBias);
        const dirY = Math.sin(tg.yawBias);
        for (let d = 0; d < 8; d++) {
          const frac = 0.38 + (d / 8) * 0.6;
          const dropPhase = (sec * (0.85 + (d % 3) * 0.22) + d * 0.37 + tg.phase) % 1;
          const sx = tg.root[0] + dirX * curLen * frac;
          const sy = tg.root[1] + dirY * curLen * frac + Math.sin(sec * 3.8 + tg.phase + frac * 2) * 2.2;
          const szTop = tg.root[2] + tg.droopZ * frac * frac - 0.8;
          const dropZ = dropPhase * dropPhase * 9.5;
          const pHead: V3 = [sx, sy, szTop - dropZ];
          const pTail: V3 = [sx, sy, szTop - Math.max(0, dropZ - 1.35)];
          out.push(new Glow(pTail, pHead, 0.14, BLOOD_SLIME_RGB, (1 - dropPhase) * 0.38 * dimBurial, 0.2, 0.2));
        }
      }
    }

    // 7d. 16 条山崖血管路径 × 10 段 = 160 条深紫再生能量汇流光丝（regenPulse > 0 时疯狂向紫核倒灌！）
    const veinVis = (0.14 * uAwake + uRegen * 1.15) * dimBurial;
    if (veinVis > 0.03) {
      const segsPerVein = 10;
      for (let v = 0; v < REGEN_VEIN_PATHS.length; v++) {
        const vp = REGEN_VEIN_PATHS[v]!;
        const [q0, q1, q2, q3] = vp.pts;
        const flowSpeed = vp.speed * (0.65 + uRegen * 2.1);
        for (let k = 0; k < segsPerVein; k++) {
          const uHead = (sec * flowSpeed + vp.phase + k / segsPerVein) % 1;
          const tailLen = 0.075 + uRegen * 0.085;
          const uTail = Math.max(0, uHead - tailLen);
          const a = sampleCubic(q0!, q1!, q2!, q3!, uTail);
          const b = sampleCubic(q0!, q1!, q2!, q3!, uHead);
          // 越靠近中心紫核越亮越集中
          const edgeFade = Math.sin(uHead * Math.PI);
          const hot = uRegen * 0.65 * uHead;
          const col = uHead > 0.68 && uRegen > 0.25 ? VEIN_BRIGHT_RGB : VEIN_DEEP_RGB;
          out.push(new Glow(a, b, (0.16 + uRegen * 0.22) * (0.65 + 0.55 * uHead), col, veinVis * edgeFade * 0.72, hot, 0.6));
        }
      }
    }

    return out;
  }, [sec, uAwake, uOverload, uDamage, uSweep, uRegen, uBurial, aliveScale, heartBeat, hurtJitterX, hurtJitterY]);

  if (aliveScale <= 0.01) return null;

  const frostKNow = smoothstep(0.35, 0.92, uBurial);
  const corePos: V3 = [
    ANCHORS.fleshCore[0] + hurtJitterX,
    ANCHORS.fleshCore[1] + hurtJitterY + groove.sway * 1.15 * (1 - frostKNow),
    ANCHORS.fleshCore[2] + groove.pulse * 0.95 * (1 - frostKNow),
  ];
  const starPulse = 1 + groove.pulse * (0.28 + uOverload * 0.14) + heartBeat * 0.08;
  const cradleScale = 11.2 * aliveScale * (1 + groove.pulse * 0.075 * (1 - frostKNow));

  return (
    <group>
      {/* 一、山腹巨腔深层肉膜衬环 + 10 瓣弯曲交错护核肉瓣与惨白巨型骨齿笼 */}
      <instancedMesh ref={linerRef} args={[UNIT_BOX, mats.porousFlesh, CAVITY_LINERS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={mawFleshRef} args={[UNIT_BOX, mats.fibrousFlesh, mawFleshTotal]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={mawToothRef} args={[UNIT_BOX, mats.boneTooth, mawToothTotal]} castShadow receiveShadow frustumCulled={false} />

      {/* 二、本源温床紫核总成（嵌入山腹巨腔正中 [842, -568, 102]，朝向西谷 -X！） */}
      <group position={corePos}>
        {/* 原生 Biomancy 2 本源温床肉爪碗（绕 Y 转 -90° 使碗口正对西谷 -X） */}
        <group position={[2.8, 0, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[cradleScale, cradleScale, cradleScale]}>
          <PrimordialCradle pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * (1.1 + uOverload * 0.5)} hurt={uHurt} />
        </group>

        {/* 体素加强肉瓣底座环（在远景大镜头下加固本源温床轮廓辨识度） */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const ang = (i / 6) * Math.PI * 2 + sec * 0.12;
          return (
            <mesh
              key={`cradle-claw-${i}`}
              position={[0.6, Math.cos(ang) * 5.2, Math.sin(ang) * 5.2]}
              rotation={[ang, 0.42, 0]}
              scale={[aliveScale, aliveScale, aliveScale]}
              material={cradleRingMat}
              castShadow
            >
              <boxGeometry args={[4.4, 1.9, 1.9]} />
            </mesh>
          );
        })}

        {/* 悬停于碗口前方的双层反向旋转吞星下界之星紫核 */}
        <group position={[-3.6, 0, 0]} scale={[aliveScale, aliveScale, aliveScale]}>
          <mesh
            rotation={[sec * 1.65, sec * 2.15, sec * 1.05]}
            scale={[starPulse, starPulse, starPulse]}
            material={mats.starInner}
          >
            <octahedronGeometry args={[3.35, 0]} />
          </mesh>
          <mesh
            rotation={[-sec * 1.1, sec * 1.45, -sec * 1.85]}
            scale={[1.18 + uOverload * 0.12, 1.18 + uOverload * 0.12, 1.18 + uOverload * 0.12]}
            material={mats.starShell}
          >
            <octahedronGeometry args={[4.5, 0]} />
          </mesh>
        </group>
      </group>

      {/* 绕紫核反向公转的 16 块暗紫哭泣黑曜石碎晶 */}
      <instancedMesh ref={coreCrystalRef} args={[UNIT_BOX, mats.purpleCrystal, CORE_CRYSTALS.length]} frustumCulled={false} />

      {/* 三、8 条崖壁撕裂伸出的 12 节有机弯曲血肉筋腱巨触臂 + 惨白骨脊刺 + 纤维侧筋瓣 */}
      <instancedMesh ref={tentacleMainRef} args={[UNIT_BOX, mats.primalFlesh, tentacleMainTotal]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={tentacleSpineRef} args={[UNIT_BOX, mats.boneTooth, tentacleSpineTotal]} castShadow frustumCulled={false} />
      <instancedMesh ref={tentacleFinRef} args={[UNIT_BOX, mats.malignantFlesh, tentacleFinTotal]} castShadow frustumCulled={false} />

      {/* 四、3 条从山崖暗腔探出的 12 节扭曲伸缩 Biomancy 巨舌 + 根部原生巨舌模型咬合 */}
      <instancedMesh ref={tongueMainRef} args={[UNIT_BOX, mats.tongueFlesh, tongueTotal]} castShadow receiveShadow frustumCulled={false} />
      {uAwake > 0.25 && (
        <group
          position={[841.5 + hurtJitterX * 0.5, -568 + hurtJitterY * 0.5, 91.2]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[4.2 * aliveScale * uAwake, 4.2 * aliveScale * uAwake, 4.2 * aliveScale * uAwake]}
        >
          <FleshTongue pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.25} />
        </group>
      )}

      {/* 五、山崖深处 28 处脉动肉瘤囊肿与深紫恶脉节点 */}
      <instancedMesh ref={cystFleshRef} args={[UNIT_BOX, mats.porousFlesh, cystGroups.flesh.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={cystPurpleRef} args={[UNIT_BOX, mats.purpleCrystal, cystGroups.purple.length]} frustumCulled={false} />
      <instancedMesh ref={cystOrificeRef} args={[UNIT_BOX, mats.orificeDark, cystGroups.orifice.length]} frustumCulled={false} />

      {/* 六、本源紫核能量流线 + 骨齿崩裂裂丝 + 巨舌黏液微光 + 160 条再生深紫汇流脉络 */}
      <GlowQuads items={glowItems} />
    </group>
  );
};

// 保留旧名导出，统一指向活体血肉巨山本体（绝不再切回旧版粗糙方块人形）
export const PrimordialFleshTitan = LivingFleshMountainBoss;
