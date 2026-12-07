// 活体血肉巨山 Boss 古城重做级技能特效库（严守 画面/演出契约.ts 全部 Props 与纯函数辅助签名）：
// 直接复用 @库/特效/ 的 GlowQuads、DustPuffs、ExplosionFx、explosionFx、HitBursts、planHitBurst、FxLight、Shock：
// 1. LivingFleshWall：780 块真实 Biomancy 贴图体素巨浪（贴合真实雪坡 groundSceneZ、浪头前倾翻卷、120 根惨白骨刺尖牙、暗红血尘 DustPuffs + 飞溅血光 GlowQuads + 撞碎 HitBursts）；
// 2. MountainTongueAndSpikes：沿真实地表连续破土的 36 根阶梯骨刺阵 + 3 条 16 节多段曲线巨舌 + 破土尘雾 DustPuffs + 飙飞血光 GlowQuads；
// 3. GastricAcidDeluge：260 团沉暗橄榄绿 Biomancy 酸液高压洪流 + 酸蚀气泡飞沫 GlowQuads + 贴地腐蚀烟雾 DustPuffs + 随 frozenRatio 实时冻结炸裂为冰青体素冰晶；
// 4. NetherStarBeam：84 条坍缩聚能光丝（chargeU）+ 吸尘 DustPuffs + 白热核心与双层深紫螺旋外鞘 + 72 块螺旋紫晶 + 64 条高频紫红折线电弧 + 飞散火星；
// 5. MalignantCounterExplosion：18 条 10 节弯曲筋腱巨触手（带骨刃倒刺）+ ExplosionFx 深紫星爆冲击波 + HitBursts 重击 + 120 块高速崩飞血肉/黑曜骨片 + 210 条紫红撕裂光片；
// 6. fleshFxLights & fleshFxShocks：供画布直连古城重做同款动态光池 FxLightPool 与屏幕空间折射冲击扭曲 ShockDistortion。
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeOutCubic, easeOutQuad, lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type GlowItem, type Rgb } from '@库/特效/命中火花状态.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Shock } from '@库/特效/冲击扭曲状态.ts';
import { HitBursts } from '@库/特效/打中.tsx';
import { planHitBurst } from '@库/特效/打中计划.ts';
import { DustPuffs, Puff } from '@库/特效/烟尘团.tsx';
import { ExplosionFx } from '@库/特效/爆炸.tsx';
import { explosionFx } from '@库/特效/爆炸计划.ts';
import { vAdd, vBasis, vCross, vLen, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import { groundSceneZ } from '../场景/雪原血肉坐标.ts';
import type {
  GastricAcidDelugeProps,
  LivingFleshWallProps,
  MalignantCounterProps,
  MountainTongueAndSpikesProps,
  NetherStarBeamProps,
} from '../画面/演出契约.ts';
import { getBlockMaterial, getPixelTexture, getSquareFrameTexture } from '../画面/贴图集.ts';

// 复用临时几何与变换对象，避免逐帧 GC 抖动
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const tmpObj = new THREE.Object3D();
const tmpMat = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const tmpAxisY = new THREE.Vector3(0, 1, 0);
const tmpDir = new THREE.Vector3();
const tmpColor = new THREE.Color();
const tmpColorB = new THREE.Color();

// Biomancy 2 高级克苏鲁色板（95% 深绛红/暗褐紫红，酸液沉稳暗橄榄绿，吞星深紫白热核心）
const BLOOD_RGB: Rgb = hexRgb('#c42446');
const BLOOD_HOT_RGB: Rgb = hexRgb('#ff5e7e');
const BLOOD_MIST_RGB: Rgb = [0.36, 0.08, 0.14];
const BLOOD_MIST_END_RGB: Rgb = [0.24, 0.07, 0.12];
const SNOW_BLOOD_DUST_RGB: Rgb = [0.58, 0.34, 0.38];
const ACID_DARK_RGB: Rgb = hexRgb('#4c8c26');
const ACID_BRIGHT_RGB: Rgb = hexRgb('#7ec942');
const ACID_MIST_RGB: Rgb = [0.22, 0.42, 0.12];
const FROST_CYAN_RGB: Rgb = hexRgb('#7eeeff');
const FROST_WHITE_RGB: Rgb = hexRgb('#e2fbff');
const FROST_MIST_RGB: Rgb = [0.68, 0.88, 0.96];
const PURPLE_DEEP_RGB: Rgb = hexRgb('#8a1eff');
const PURPLE_MID_RGB: Rgb = hexRgb('#d04cff');
const PURPLE_HOT_RGB: Rgb = hexRgb('#fae2ff');
const PURPLE_MIST_RGB: Rgb = [0.3, 0.1, 0.36];

/** 三次贝塞尔采样 */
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

const setSegmentMatrix = (
  mesh: THREE.InstancedMesh,
  idx: number,
  a: V3,
  b: V3,
  sx: number,
  sz: number,
  lenMul = 1.1,
  rollAngle = 0,
) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) {
    hideInstance(mesh, idx);
    return;
  }
  tmpPos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
  tmpDir.set(dx / len, dy / len, dz / len);
  tmpQuat.setFromUnitVectors(tmpAxisY, tmpDir);
  if (Math.abs(rollAngle) > 1e-4) {
    tmpObj.quaternion.setFromAxisAngle(tmpDir, rollAngle);
    tmpQuat.premultiply(tmpObj.quaternion);
  }
  tmpScale.set(sx, len * lenMul, sz);
  tmpMat.compose(tmpPos, tmpQuat, tmpScale);
  mesh.setMatrixAt(idx, tmpMat);
};

// =========================================================================
// 1. 活体血肉巨墙 / 翻卷血肉巨浪（LivingFleshWall）
//    780 块 1×1~2×2 真实贴图体素 + 120 根惨白骨刺尖牙 + 贴地暗红血雾 + 飞溅火星 + 撞碎 HitBursts
// =========================================================================
type WallVoxelBatch = 0 | 1 | 2 | 3; // 0 malignant, 1 primal, 2 porous, 3 fibrous(翻卷浪头)

type WallVoxelSpec = {
  /** 沿墙宽归一化 [-0.5, 0.5] */
  uY: number;
  /** 沿浪高归一化 [0, 1] */
  uZ: number;
  /** 沿浪厚局部偏移（格，正值为推进方向） */
  depthOff: number;
  sx: number;
  sy: number;
  sz: number;
  batch: WallVoxelBatch;
  shade: number;
  phase: number;
  flyDir: V3;
  flySpeed: number;
  spin: V3;
};

type WallToothSpec = {
  uY: number;
  uZ: number;
  len: number;
  thickness: number;
  pitchBias: number;
  yawBias: number;
  flyDir: V3;
  flySpeed: number;
};

const WALL_DATA = (() => {
  const rng = mulberry32(3311997);
  const batches: [WallVoxelSpec[], WallVoxelSpec[], WallVoxelSpec[], WallVoxelSpec[]] = [[], [], [], []];
  const counts: readonly [WallVoxelBatch, number][] = [
    [0, 320],
    [1, 200],
    [2, 140],
    [3, 120],
  ];

  for (const [batch, count] of counts) {
    for (let i = 0; i < count; i++) {
      const uY = rng() - 0.5;
      // fibrous 批次集中构成顶部前倾翻卷的恐怖血肉浪头（uZ ∈ [0.62, 1.04]）
      const uZ = batch === 3 ? 0.6 + rng() * 0.44 : Math.pow(rng(), 0.88);
      // 底部宽厚，顶部向前压弯翻卷
      const baseThickness = lerp(9.5, 4.5, uZ);
      const depthOff = (rng() - 0.5) * baseThickness;
      const sz = batch === 3 ? 1.2 + rng() * 1.1 : 1.15 + rng() * 1.25;
      batches[batch].push({
        uY,
        uZ,
        depthOff,
        sx: 1.15 + rng() * 1.15,
        sy: 1.15 + rng() * 1.25,
        sz,
        batch,
        shade: 0.72 + rng() * 0.34,
        phase: rng() * Math.PI * 2,
        flyDir: vNorm([(rng() - 0.2) * 0.9, uY * 1.4 + (rng() - 0.5) * 0.6, 0.45 + rng() * 0.9]),
        flySpeed: 16 + rng() * 24,
        spin: [(rng() - 0.5) * 8, (rng() - 0.5) * 8, (rng() - 0.5) * 8],
      });
    }
  }

  // 前缘 120 根惨白骨刺与血肉尖牙（浪底掘地骨齿 + 浪腹突刺 + 翻卷浪尖獠牙！）
  const teeth: WallToothSpec[] = Array.from({ length: 120 }, (_, i) => {
    const uY = (i / 120 - 0.5) + (rng() - 0.5) * 0.015;
    const band = i % 3;
    const uZ = band === 0 ? 0.08 + rng() * 0.22 : band === 1 ? 0.38 + rng() * 0.28 : 0.72 + rng() * 0.26;
    return {
      uY,
      uZ,
      len: band === 2 ? 4.2 + rng() * 3.4 : 2.6 + rng() * 2.8,
      // 适当加粗骨齿宽度，配合 5-tap 抗锯齿描边消除远中景细尖刺 1px 边缘闪烁
      thickness: band === 2 ? 0.96 + rng() * 0.44 : 0.84 + rng() * 0.42,
      pitchBias: band === 2 ? -0.38 - rng() * 0.35 : 0.08 + (rng() - 0.5) * 0.3,
      yawBias: (rng() - 0.5) * 0.45,
      flyDir: vNorm([0.55 + rng() * 0.6, uY * 1.5 + (rng() - 0.5) * 0.5, 0.5 + rng() * 0.85]),
      flySpeed: 20 + rng() * 26,
    };
  });

  return { batches, teeth };
})();

export const LivingFleshWall: React.FC<LivingFleshWallProps> = ({
  startX,
  endX,
  centerY,
  progress,
  sec,
  width = 56,
  height = 22,
}) => {
  const b0Ref = useRef<THREE.InstancedMesh>(null);
  const b1Ref = useRef<THREE.InstancedMesh>(null);
  const b2Ref = useRef<THREE.InstancedMesh>(null);
  const b3Ref = useRef<THREE.InstancedMesh>(null);
  const teethRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(
    () => ({
      malignant: getBlockMaterial('malignantFlesh', { color: '#9c233d', emissive: '#300512', emissiveIntensity: 0.28, roughness: 0.78 }),
      primal: getBlockMaterial('primalFlesh', { color: '#b5304b', emissive: '#380716', emissiveIntensity: 0.3, roughness: 0.7 }),
      porous: getBlockMaterial('porousPrimalFlesh', { color: '#8f2640', emissive: '#2c0615', emissiveIntensity: 0.26, roughness: 0.76 }),
      fibrous: getBlockMaterial('fibrousFlesh', { color: '#bd3853', emissive: '#42091b', emissiveIntensity: 0.32, roughness: 0.65 }),
      bone: new THREE.MeshStandardMaterial({ color: '#d8c7b4', emissive: '#220b12', emissiveIntensity: 0.12, roughness: 0.66 }),
    }),
    [],
  );

  useEffect(() => () => mats.bone.dispose(), [mats]);

  const moveDir = Math.sign(endX - startX) || -1;
  const rise = smoothstep(0, 0.2, progress);
  const advance = clamp01(progress);
  const shatter = Math.max(0, progress - 1);
  const visible = progress > 0.008 && shatter < 1.35;
  const curX = lerp(startX, endX, advance);

  // 底部滚滚暗红血雾 DustPuffs（按 progress 本地时间规划，沿真实雪坡 groundSceneZ 推进！）
  const wallLocalDur = 2.4;
  const wallLocalSec = progress * wallLocalDur;
  const dustPuffs = useMemo<Puff[]>(() => {
    const rng = mulberry32(771123);
    const puffs: Puff[] = [];
    const total = 72;
    for (let i = 0; i < total; i++) {
      const birthU = (i / total) * 1.15;
      const birthSec = birthU * wallLocalDur;
      const uY = (rng() - 0.5) * 1.05;
      const px = lerp(startX, endX, clamp01(birthU)) + moveDir * (2.5 + rng() * 3.0);
      const py = centerY + uY * width;
      const gz = groundSceneZ(px, py);
      const isShatter = birthU > 0.96;
      puffs.push(
        new Puff({
          sec: birthSec,
          p: [px, py, gz + (isShatter ? 2 + rng() * height * 0.65 : 0.8 + rng() * 2.4)],
          v: [
            moveDir * (isShatter ? -(4 + rng() * 12) : 6 + rng() * 8),
            uY * (isShatter ? 14 : 4) + (rng() - 0.5) * 5,
            isShatter ? 6 + rng() * 12 : 2.5 + rng() * 4.5,
          ],
          drag: isShatter ? 1.5 : 2.1,
          rise: 1.4 + rng() * 1.2,
          r0: isShatter ? 3.2 + rng() * 2.2 : 2.2 + rng() * 1.6,
          r1: isShatter ? 9.5 + rng() * 5.0 : 6.4 + rng() * 3.8,
          grow: 0.45 + rng() * 0.35,
          life: isShatter ? 1.45 + rng() * 0.7 : 1.05 + rng() * 0.65,
          alpha: isShatter ? 0.52 : 0.44,
          fadeIn: 0.06,
          fadeOut: 0.62,
          color: i % 3 === 0 ? SNOW_BLOOD_DUST_RGB : BLOOD_MIST_RGB,
          colorEnd: BLOOD_MIST_END_RGB,
          angle: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 1.4,
          tex: i % 4,
          floor: gz,
          stretch: 0.08,
        }),
      );
    }
    return puffs;
  }, [startX, endX, centerY, width, height, moveDir]);

  // 雪崩正面撞碎瞬间的古城重做级 HitBursts（在撞击面排布 3 处重击爆点，炸出暗红血肉碎块与火星！）
  const impactPlans = useMemo(() => {
    const offsets = [-width * 0.28, 0, width * 0.28];
    return offsets.map((dy, idx) => {
      const py = centerY + dy;
      const gz = groundSceneZ(endX, py);
      return planHitBurst({
        kind: 'blade',
        at: [endX, py, gz + height * 0.45],
        sec: wallLocalDur + idx * 0.03,
        strength: 2.55,
        dir: [-moveDir, dy * 0.015, 0.35],
        normal: [moveDir, 0, 0.25],
        ground: gz,
        seed: 9103 + idx * 37,
        invert: false,
        cracks: false,
        sparkScale: 0.55,
        flash: 1.5,
      });
    });
  }, [endX, centerY, width, height, moveDir]);

  // 飞溅暗红肉屑与火星 GlowQuads
  const glowItems = useMemo<GlowItem[]>(() => {
    if (!visible) return [];
    const out: GlowItem[] = [];
    const fade = clamp01(1 - shatter * 0.78);
    const rng = mulberry32(448821);
    const sparkCount = shatter > 0.01 ? 150 : 88;
    for (let i = 0; i < sparkCount; i++) {
      const uY = rng() - 0.5;
      const py = centerY + uY * width * (1 + shatter * 0.45);
      const waveProfile = 0.74 + 0.26 * Math.cos(uY * Math.PI * 1.5);
      const localH = height * waveProfile * rise;
      const gz = groundSceneZ(curX, py);

      if (shatter > 0.01) {
        // 撞碎爆射的暗红与紫红血肉光丝
        const dt = shatter * 1.15;
        const speed = 18 + rng() * 34;
        const vx = -moveDir * (6 + rng() * 24) + (rng() - 0.5) * 14;
        const vy = uY * 28 + (rng() - 0.5) * 16;
        const vz = 8 + rng() * 22;
        const z0 = gz + rng() * Math.max(2, localH);
        const pAt = (t: number): V3 => [
          curX + vx * t,
          py + vy * t,
          Math.max(gz + 0.2, z0 + vz * t - 14 * t * t),
        ];
        const head = pAt(dt);
        const tail = pAt(Math.max(0, dt - 0.055));
        const col = i % 5 === 0 ? PURPLE_MID_RGB : i % 2 === 0 ? BLOOD_HOT_RGB : BLOOD_RGB;
        out.push(new Glow(tail, head, (0.14 + rng() * 0.16) * (speed / 30), col, fade * (0.65 + rng() * 0.45), 0.55, 0.5));
      } else {
        // 推进浪头翻卷处高频飞溅的湿润血沫与恶脉微火
        const phase = (sec * (1.4 + rng() * 1.1) + rng()) % 1;
        const curlForward = moveDir * (3.2 + phase * 6.5);
        const zBase = gz + localH * (0.45 + rng() * 0.58);
        const pHead: V3 = [
          curX + curlForward,
          py + Math.sin(sec * 5 + i) * 1.2,
          Math.max(gz + 0.3, zBase + Math.sin(phase * Math.PI) * 3.8 - phase * phase * 5.2),
        ];
        const pTail: V3 = [
          pHead[0] - moveDir * 1.6,
          pHead[1],
          pHead[2] + 0.65,
        ];
        const col = i % 6 === 0 ? PURPLE_MID_RGB : BLOOD_HOT_RGB;
        out.push(new Glow(pTail, pHead, 0.12 + rng() * 0.12, col, (1 - phase) * rise * 0.72, 0.4, 0.4));
      }
    }
    return out;
  }, [visible, shatter, rise, curX, centerY, width, height, moveDir, sec]);

  // 写入 780 块血肉体素与 120 根惨白骨刺矩阵
  useLayoutEffect(() => {
    const refs = [b0Ref.current, b1Ref.current, b2Ref.current, b3Ref.current];
    const shatterFade = clamp01(1 - shatter * 0.76);

    for (let bi = 0; bi < 4; bi++) {
      const mesh = refs[bi];
      if (!mesh) continue;
      const list = WALL_DATA.batches[bi]!;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (!visible || rise <= 0.005 || shatterFade <= 0.005) {
          hideInstance(mesh, i);
          continue;
        }
        const edgeArch = 0.72 + 0.28 * Math.cos(b.uY * Math.PI * 1.45);
        const localH = height * edgeArch * rise;
        const wyBase = centerY + b.uY * width;
        // 浪头前倾翻卷曲线：越靠近顶部，越向推进方向 moveDir 猛然俯冲压顶！
        const curlX = moveDir * (Math.pow(b.uZ, 2.1) * 7.8 + Math.sin(b.uZ * Math.PI) * 2.2);
        const wxBase = curX + b.depthOff + curlX;
        const gz = groundSceneZ(wxBase, wyBase);
        // 浪头翻卷导致最顶层略微向下压钩
        const curlDropZ = b.uZ > 0.8 ? -(b.uZ - 0.8) * 6.5 * rise : 0;
        const wzBase = gz + b.uZ * localH + curlDropZ + Math.sin(sec * 5.2 + b.phase) * 0.35;

        if (shatter > 0.001) {
          // 撞碎崩飞物理抛物线（向后炸散 + 向上掀飞 + 翻滚）
          const t = shatter * 1.2;
          const px = wxBase - moveDir * b.flySpeed * t * 0.65 + b.flyDir[0] * b.flySpeed * t * 0.45;
          const py = wyBase + b.flyDir[1] * b.flySpeed * t * 0.8;
          const pz = Math.max(gz + 0.3, wzBase + b.flyDir[2] * b.flySpeed * t - 16 * t * t);
          tmpPos.set(px, py, pz);
          tmpObj.rotation.set(b.spin[0] * t, b.spin[1] * t, b.spin[2] * t);
          tmpQuat.setFromEuler(tmpObj.rotation);
        } else {
          tmpPos.set(wxBase, wyBase, wzBase);
          const curlPitch = moveDir * Math.pow(b.uZ, 1.8) * 0.48;
          tmpObj.rotation.set(Math.sin(b.phase) * 0.14, curlPitch, Math.cos(b.phase) * 0.12);
          tmpQuat.setFromEuler(tmpObj.rotation);
        }

        const sc = rise * shatterFade;
        tmpScale.set(b.sx * sc, b.sy * sc, b.sz * sc);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        mesh.setMatrixAt(i, tmpMat);

        // 浪底沉暗紫褐，浪头湿润鲜暗猩红
        const tint = b.shade * lerp(0.76, 1.15, b.uZ);
        tmpColor.setRGB(tint, tint * lerp(0.72, 0.9, b.uZ), tint * lerp(0.78, 0.88, b.uZ));
        mesh.setColorAt(i, tmpColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // 前缘 120 根惨白骨刺尖牙
    const tm = teethRef.current;
    if (tm) {
      for (let i = 0; i < WALL_DATA.teeth.length; i++) {
        const th = WALL_DATA.teeth[i]!;
        if (!visible || rise <= 0.05 || shatterFade <= 0.01) {
          hideInstance(tm, i);
          continue;
        }
        const edgeArch = 0.72 + 0.28 * Math.cos(th.uY * Math.PI * 1.45);
        const localH = height * edgeArch * rise;
        const wy = centerY + th.uY * width;
        const curlX = moveDir * (Math.pow(th.uZ, 2.1) * 7.8 + 4.0);
        const wx = curX + curlX;
        const gz = groundSceneZ(wx, wy);
        const wz = gz + th.uZ * localH;

        let pA: V3 = [wx, wy, wz];
        const dir: V3 = vNorm([moveDir, Math.sin(th.yawBias) * 0.35, th.pitchBias]);
        let pB: V3 = vMad(pA, dir, th.len * rise);

        if (shatter > 0.001) {
          const t = shatter * 1.25;
          const offX = -moveDir * th.flySpeed * t * 0.65;
          const offY = th.flyDir[1] * th.flySpeed * t * 0.85;
          const offZ = th.flyDir[2] * th.flySpeed * t - 16 * t * t;
          pA = [pA[0] + offX, pA[1] + offY, Math.max(gz + 0.2, pA[2] + offZ)];
          pB = [pB[0] + offX + Math.sin(t * 9 + i) * 1.8, pB[1] + offY + Math.cos(t * 8 + i) * 1.8, Math.max(gz + 0.2, pB[2] + offZ)];
        }
        const w = th.thickness * 0.58 * shatterFade;
        setSegmentMatrix(tm, i, pA, pB, w, w * 0.72, 1.0);
        tmpColor.set('#c4a998').lerp(tmpColorB.set('#eadfd2'), th.uZ);
        tm.setColorAt(i, tmpColor);
      }
      tm.instanceMatrix.needsUpdate = true;
      if (tm.instanceColor) tm.instanceColor.needsUpdate = true;
    }
  }, [visible, progress, rise, shatter, curX, centerY, width, height, moveDir, sec]);

  if (!visible) return null;

  return (
    <group>
      <instancedMesh ref={b0Ref} args={[UNIT_BOX, mats.malignant, WALL_DATA.batches[0].length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={b1Ref} args={[UNIT_BOX, mats.primal, WALL_DATA.batches[1].length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={b2Ref} args={[UNIT_BOX, mats.porous, WALL_DATA.batches[2].length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={b3Ref} args={[UNIT_BOX, mats.fibrous, WALL_DATA.batches[3].length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={teethRef} args={[UNIT_BOX, mats.bone, WALL_DATA.teeth.length]} castShadow frustumCulled={false} />
      <DustPuffs puffs={dustPuffs} sec={wallLocalSec} />
      <GlowQuads items={glowItems} />
      {shatter > 0.001 && <HitBursts plans={impactPlans} sec={wallLocalSec} bloom={false} smoke={false} />}
    </group>
  );
};

// =========================================================================
// 2. 山崖裂隙喷出的多节 Biomancy 血肉巨舌与 36 根连锁破土骨刺阵（MountainTongueAndSpikes）
// =========================================================================
const SPIKE_COUNT = 36;
const SKILL_TONGUE_COUNT = 3;
const SKILL_TONGUE_SEGS = 16;

type GroundSpikeSpec = {
  /** 沿 origin → target 归一化距离 [0.06, 1.0] */
  along: number;
  /** 左右横向散布（格） */
  lateral: number;
  height: number;
  baseWidth: number;
  leanForward: number;
  leanSide: number;
  shade: number;
  phase: number;
};

const GROUND_SPIKES: readonly GroundSpikeSpec[] = (() => {
  const rng = mulberry32(414189);
  return Array.from({ length: SPIKE_COUNT }, (_, i) => {
    const along = 0.06 + (i / (SPIKE_COUNT - 1)) * 0.94 + (rng() - 0.5) * 0.025;
    // 越靠近目标区域扇形略放宽，中间脊线最高最猛
    const spreadWidth = lerp(7.5, 16.5, along);
    const lateral = (rng() - 0.5) * 2 * spreadWidth;
    const centerBias = 1 - clamp01(Math.abs(lateral) / (spreadWidth + 1)) * 0.35;
    return {
      along: clamp(along, 0.04, 1.02),
      lateral,
      height: (8.5 + rng() * 9.5) * centerBias * lerp(0.8, 1.2, along),
      baseWidth: (2.1 + rng() * 1.1) * centerBias,
      leanForward: 0.24 + rng() * 0.34,
      leanSide: (lateral / Math.max(1, spreadWidth)) * 0.28 + (rng() - 0.5) * 0.16,
      shade: 0.78 + rng() * 0.28,
      phase: rng() * Math.PI * 2,
    };
  });
})();

export const MountainTongueAndSpikes: React.FC<MountainTongueAndSpikesProps> = ({
  origin,
  target,
  progress,
  sec,
}) => {
  const p = clamp01(progress);
  const baseFleshRef = useRef<THREE.InstancedMesh>(null);
  const midSheathRef = useRef<THREE.InstancedMesh>(null);
  const boneTipRef = useRef<THREE.InstancedMesh>(null);
  const tongueRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(
    () => ({
      malignant: getBlockMaterial('malignantFlesh', { color: '#94213b', emissive: '#300512', emissiveIntensity: 0.26, roughness: 0.78 }),
      fibrous: getBlockMaterial('fibrousFlesh', { color: '#b83550', emissive: '#3b0818', emissiveIntensity: 0.3, roughness: 0.65 }),
      tongue: getBlockMaterial('flesh', { color: '#c43e59', emissive: '#420a1b', emissiveIntensity: 0.32, roughness: 0.42 }),
      bone: new THREE.MeshStandardMaterial({ color: '#efe3d6', emissive: '#32141e', emissiveIntensity: 0.16, roughness: 0.58 }),
    }),
    [],
  );

  useEffect(() => () => mats.bone.dispose(), [mats]);

  // 水平推进轴与横向右轴
  const horiz = useMemo(() => {
    const dx = target[0] - origin[0];
    const dy = target[1] - origin[1];
    const dist = Math.max(1, Math.hypot(dx, dy));
    const fwd: V3 = [dx / dist, dy / dist, 0];
    const right: V3 = [-fwd[1], fwd[0], 0];
    return { dist, fwd, right };
  }, [origin[0], origin[1], target[0], target[1]]);

  // 36 根骨刺破土点的连锁尘雾 DustPuffs（贴合真实地表 groundSceneZ！）
  const localDur = 2.4;
  const localSec = p * localDur;
  const dustPuffs = useMemo<Puff[]>(() => {
    const rng = mulberry32(616143);
    const out: Puff[] = [];
    for (let i = 0; i < SPIKE_COUNT; i++) {
      const sp = GROUND_SPIKES[i]!;
      const wx = origin[0] + horiz.fwd[0] * (sp.along * horiz.dist) + horiz.right[0] * sp.lateral;
      const wy = origin[1] + horiz.fwd[1] * (sp.along * horiz.dist) + horiz.right[1] * sp.lateral;
      const gz = groundSceneZ(wx, wy);
      const eruptSec = sp.along * 0.58 * localDur;
      // 每根骨刺破土扬起 2 团暗红血土+雪尘
      for (let k = 0; k < 2; k++) {
        const ang = rng() * Math.PI * 2;
        out.push(
          new Puff({
            sec: eruptSec + k * 0.04,
            p: [wx + Math.cos(ang) * 0.8, wy + Math.sin(ang) * 0.8, gz + 0.4],
            v: [Math.cos(ang) * (3 + rng() * 4) + horiz.fwd[0] * 3, Math.sin(ang) * (3 + rng() * 4) + horiz.fwd[1] * 3, 5 + rng() * 6],
            drag: 2.2,
            rise: 0.9,
            r0: 1.2 + rng() * 0.8,
            r1: 3.8 + rng() * 2.4,
            grow: 0.35 + rng() * 0.25,
            life: 1.05 + rng() * 0.55,
            alpha: 0.46,
            fadeIn: 0.04,
            fadeOut: 0.65,
            color: k === 0 ? BLOOD_MIST_RGB : SNOW_BLOOD_DUST_RGB,
            colorEnd: BLOOD_MIST_END_RGB,
            angle: rng() * Math.PI * 2,
            spin: (rng() - 0.5) * 1.8,
            tex: (i + k) % 4,
            floor: gz,
            stretch: 0.09,
          }),
        );
      }
    }
    return out;
  }, [origin[0], origin[1], horiz]);

  // 飙飞血光与舌尖甩血 GlowQuads（140+ 片）
  const glowItems = useMemo<GlowItem[]>(() => {
    if (p <= 0.01) return [];
    const out: GlowItem[] = [];
    const rng = mulberry32(414199);

    // 骨刺破土瞬间飙出的猩红血光丝（每根骨刺 3 条 = 108 条）
    for (let i = 0; i < SPIKE_COUNT; i++) {
      const sp = GROUND_SPIKES[i]!;
      const eruptU = clamp01((p - sp.along * 0.58) / 0.28);
      if (eruptU <= 0.01 || eruptU >= 0.99) continue;
      const wx = origin[0] + horiz.fwd[0] * (sp.along * horiz.dist) + horiz.right[0] * sp.lateral;
      const wy = origin[1] + horiz.fwd[1] * (sp.along * horiz.dist) + horiz.right[1] * sp.lateral;
      const gz = groundSceneZ(wx, wy);
      for (let k = 0; k < 3; k++) {
        const ang = rng() * Math.PI * 2;
        const speed = 10 + rng() * 14;
        const t = eruptU * 0.42;
        const vx = Math.cos(ang) * speed * 0.55 + horiz.fwd[0] * 6;
        const vy = Math.sin(ang) * speed * 0.55 + horiz.fwd[1] * 6;
        const vz = speed * (0.85 + rng() * 0.5);
        const pAt = (tau: number): V3 => [wx + vx * tau, wy + vy * tau, Math.max(gz + 0.1, gz + 0.8 + vz * tau - 18 * tau * tau)];
        out.push(
          new Glow(
            pAt(Math.max(0, t - 0.05)),
            pAt(t),
            0.13 + rng() * 0.1,
            k === 0 ? BLOOD_HOT_RGB : BLOOD_RGB,
            (1 - eruptU) * 0.9,
            0.55,
            0.4,
          ),
        );
      }
    }

    // 3 条高速甩出巨舌的鞭梢飙血光弧（36 条）
    const tongueOut = easeOutCubic(clamp01(p * 1.45)) * (1 - smoothstep(0.84, 1.0, p) * 0.5);
    for (let t = 0; t < SKILL_TONGUE_COUNT; t++) {
      const sideSign = t === 0 ? 0 : t === 1 ? -1 : 1;
      for (let k = 0; k < 12; k++) {
        const frac = 0.25 + (k / 12) * 0.75;
        const alongD = frac * horiz.dist * tongueOut;
        const arcLat = sideSign * Math.sin(frac * Math.PI) * 9.5 + Math.sin(sec * 11 + t * 2.1 - frac * 6.5) * (1.8 + frac * 3.4);
        const wx = origin[0] + horiz.fwd[0] * alongD + horiz.right[0] * arcLat;
        const wy = origin[1] + horiz.fwd[1] * alongD + horiz.right[1] * arcLat;
        const gz = groundSceneZ(wx, wy);
        const wz = Math.max(gz + 1.2, lerp(origin[2], target[2], frac) + Math.sin(frac * Math.PI) * (5.5 + t * 1.8));
        const pHead: V3 = [wx, wy, wz];
        const pTail: V3 = [wx - horiz.fwd[0] * 2.1, wy - horiz.fwd[1] * 2.1, wz + 0.4];
        out.push(new Glow(pTail, pHead, 0.16, k % 3 === 0 ? PURPLE_MID_RGB : BLOOD_HOT_RGB, 0.65 * (1 - smoothstep(0.85, 1, p)), 0.45, 0.3));
      }
    }
    return out;
  }, [p, sec, origin, target, horiz]);

  // 写入 36 根阶梯骨刺（基座 + 中段肉鞘 + 尖锐骨刺）和 3 条 16 节多段曲线巨舌
  useLayoutEffect(() => {
    const baseM = baseFleshRef.current;
    const midM = midSheathRef.current;
    const tipM = boneTipRef.current;
    const tgM = tongueRef.current;
    const retractFade = 1 - smoothstep(0.86, 1.0, p);

    // 1. 36 根阶梯状暗红/惨白巨型骨刺阵
    if (baseM && midM && tipM) {
      for (let i = 0; i < SPIKE_COUNT; i++) {
        const sp = GROUND_SPIKES[i]!;
        const startU = sp.along * 0.58;
        const erupt = easeOutCubic(clamp01((p - startU) / 0.18)) * retractFade;
        if (erupt <= 0.01) {
          hideInstance(baseM, i);
          hideInstance(midM, i);
          hideInstance(tipM, i);
          continue;
        }
        const wx = origin[0] + horiz.fwd[0] * (sp.along * horiz.dist) + horiz.right[0] * sp.lateral;
        const wy = origin[1] + horiz.fwd[1] * (sp.along * horiz.dist) + horiz.right[1] * sp.lateral;
        const gz = groundSceneZ(wx, wy) - 0.6;
        const dir = vNorm([
          horiz.fwd[0] * sp.leanForward + horiz.right[0] * sp.leanSide,
          horiz.fwd[1] * sp.leanForward + horiz.right[1] * sp.leanSide,
          1.0,
        ]);
        const hTotal = sp.height * erupt;
        const p0: V3 = [wx, wy, gz];
        const p1 = vMad(p0, dir, hTotal * 0.36);
        const p2 = vMad(p0, dir, hTotal * 0.68);
        // 顶段骨尖额外微弯向 target，像凶狠的獠牙地刺！
        const tipDir = vNorm(vAdd(dir, vScale(horiz.fwd, 0.28)));
        const p3 = vMad(p2, tipDir, hTotal * 0.42);

        setSegmentMatrix(baseM, i, p0, p1, sp.baseWidth * erupt, sp.baseWidth * erupt, 1.06, sp.phase);
        setSegmentMatrix(midM, i, p1, p2, sp.baseWidth * 0.66 * erupt, sp.baseWidth * 0.66 * erupt, 1.08, sp.phase + 0.3);
        setSegmentMatrix(tipM, i, p2, p3, sp.baseWidth * 0.38 * erupt, sp.baseWidth * 0.34 * erupt, 1.05, sp.phase + 0.5);

        tmpColor.setRGB(sp.shade * 0.86, sp.shade * 0.72, sp.shade * 0.78);
        baseM.setColorAt(i, tmpColor);
        tmpColor.setRGB(sp.shade * 1.05, sp.shade * 0.85, sp.shade * 0.88);
        midM.setColorAt(i, tmpColor);
        tmpColor.set('#ece0d3');
        tipM.setColorAt(i, tmpColor);
      }
      baseM.instanceMatrix.needsUpdate = true;
      midM.instanceMatrix.needsUpdate = true;
      tipM.instanceMatrix.needsUpdate = true;
      if (baseM.instanceColor) baseM.instanceColor.needsUpdate = true;
      if (midM.instanceColor) midM.instanceColor.needsUpdate = true;
      if (tipM.instanceColor) tipM.instanceColor.needsUpdate = true;
    }

    // 2. 3 条高速甩出的 16 节多段曲线 Biomancy 巨舌
    if (tgM) {
      let idx = 0;
      const whipReach = easeOutCubic(clamp01(p * 1.5)) * (1 - smoothstep(0.78, 1.0, p) * 0.72);
      for (let t = 0; t < SKILL_TONGUE_COUNT; t++) {
        const sideSign = t === 0 ? 0 : t === 1 ? -1 : 1;
        const startPt: V3 = [
          origin[0] + horiz.right[0] * sideSign * 3.5,
          origin[1] + horiz.right[1] * sideSign * 3.5,
          origin[2] + (t === 0 ? 1.5 : 3.2),
        ];
        const endPt: V3 = [
          lerp(startPt[0], target[0] + horiz.right[0] * sideSign * 2.5, whipReach),
          lerp(startPt[1], target[1] + horiz.right[1] * sideSign * 2.5, whipReach),
          lerp(startPt[2], target[2] + (t === 0 ? 1.5 : 3.5), whipReach),
        ];
        const ctrl1: V3 = [
          lerp(startPt[0], endPt[0], 0.34) + horiz.right[0] * sideSign * 9.5,
          lerp(startPt[1], endPt[1], 0.34) + horiz.right[1] * sideSign * 9.5,
          lerp(startPt[2], endPt[2], 0.34) + 6.5 + Math.sin(sec * 8 + t) * 2.4,
        ];
        const ctrl2: V3 = [
          lerp(startPt[0], endPt[0], 0.72) + horiz.right[0] * sideSign * 6.5,
          lerp(startPt[1], endPt[1], 0.72) + horiz.right[1] * sideSign * 6.5,
          lerp(startPt[2], endPt[2], 0.72) + 4.8 + Math.cos(sec * 9.5 + t * 1.7) * 3.0,
        ];

        const joints: V3[] = [];
        for (let s = 0; s <= SKILL_TONGUE_SEGS; s++) {
          const u = s / SKILL_TONGUE_SEGS;
          const pt = sampleCubic(startPt, ctrl1, ctrl2, endPt, u);
          // 鞭梢高频蛇行甩动
          const whipWave = u * u * (2.6 + Math.sin(p * Math.PI) * 2.8);
          const latW = Math.sin(sec * 13 - u * 7.2 + t * 2.1) * whipWave;
          const zW = Math.cos(sec * 11 - u * 6.0 + t * 1.4) * whipWave * 0.65;
          const wx = pt[0] + horiz.right[0] * latW;
          const wy = pt[1] + horiz.right[1] * latW;
          const gz = groundSceneZ(wx, wy);
          joints.push([wx, wy, Math.max(gz + 0.9, pt[2] + zW)]);
        }

        for (let s = 0; s < SKILL_TONGUE_SEGS; s++) {
          if (whipReach <= 0.02 || retractFade <= 0.01) {
            hideInstance(tgM, idx);
          } else {
            const uMid = (s + 0.5) / SKILL_TONGUE_SEGS;
            const w = lerp(2.2, 0.52, Math.pow(uMid, 0.8)) * retractFade;
            setSegmentMatrix(tgM, idx, joints[s]!, joints[s + 1]!, w, w * 0.62, 1.15, uMid * 1.4);
            tmpColor.setRGB(lerp(0.84, 1.18, uMid), lerp(0.7, 0.88, uMid), lerp(0.75, 0.9, uMid));
            tgM.setColorAt(idx, tmpColor);
          }
          idx++;
        }
      }
      tgM.instanceMatrix.needsUpdate = true;
      if (tgM.instanceColor) tgM.instanceColor.needsUpdate = true;
    }
  }, [p, sec, origin, target, horiz]);

  if (p <= 0.008) return null;

  return (
    <group>
      <instancedMesh ref={baseFleshRef} args={[UNIT_BOX, mats.malignant, SPIKE_COUNT]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={midSheathRef} args={[UNIT_BOX, mats.fibrous, SPIKE_COUNT]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={boneTipRef} args={[UNIT_BOX, mats.bone, SPIKE_COUNT]} castShadow frustumCulled={false} />
      <instancedMesh ref={tongueRef} args={[UNIT_BOX, mats.tongue, SKILL_TONGUE_COUNT * SKILL_TONGUE_SEGS]} castShadow frustumCulled={false} />
      <DustPuffs puffs={dustPuffs} sec={localSec} />
      <GlowQuads items={glowItems} />
    </group>
  );
};

// =========================================================================
// 3. 高压 Biomancy 暗橄榄绿强酸胃液洪流（GastricAcidDeluge）
//    260 团液柱粒子束 + 酸蚀气泡飞沫 GlowQuads + 贴地腐蚀烟雾 DustPuffs + 随 frozenRatio 实时冻碎甩飞！
// =========================================================================
const ACID_COUNT = 260;

type AcidParticleSpec = {
  offset: number;
  speedMul: number;
  radialAngle: number;
  radialSpread: number;
  size: number;
  arch: number;
  swirlDir: number;
  ejectSpeed: number;
  shade: number;
};

const ACID_PARTICLES: readonly AcidParticleSpec[] = (() => {
  const rng = mulberry32(812349);
  return Array.from({ length: ACID_COUNT }, (_, i) => ({
    offset: i / ACID_COUNT + (rng() - 0.5) * 0.004,
    speedMul: 0.88 + rng() * 0.34,
    radialAngle: rng() * Math.PI * 2,
    // 越靠近液柱芯部越密，外围有飞溅液团
    radialSpread: Math.pow(rng(), 1.45),
    size: 0.72 + rng() * 1.45,
    arch: 3.5 + rng() * 7.5,
    swirlDir: rng() < 0.5 ? -1 : 1,
    ejectSpeed: 14 + rng() * 26,
    shade: 0.78 + rng() * 0.32,
  }));
})();

const ACID_GREEN_DEEP = new THREE.Color('#3b731c');
const ACID_GREEN_BRIGHT = new THREE.Color('#6eb835');
const ACID_FROST_MID = new THREE.Color('#56d6cf');
const ACID_FROST_ICE = new THREE.Color('#c8f6ff');

export const GastricAcidDeluge: React.FC<GastricAcidDelugeProps> = ({
  from,
  to,
  sec,
  strength,
  frozenRatio,
}) => {
  const s = clamp01(strength);
  const fz = clamp01(frozenRatio);
  const liquidRef = useRef<THREE.InstancedMesh>(null);
  const iceRef = useRef<THREE.InstancedMesh>(null);

  // 原地动态材质（不污染 getBlockMaterial 缓存；酸液帧每 1/6 秒推进，色泽压沉为高级暗橄榄绿！）
  const mats = useMemo(() => {
    const acidFrames = [0, 1, 2, 3].map((f) => getSquareFrameTexture('acidFlat', f));
    const liquid = new THREE.MeshStandardMaterial({
      map: acidFrames[0],
      color: '#5ca62b',
      emissive: new THREE.Color('#275410'),
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92,
    });
    const frozen = new THREE.MeshStandardMaterial({
      map: getPixelTexture('packedIce'),
      color: '#9ef2ff',
      emissive: new THREE.Color('#2b8fa8'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.12,
      transparent: true,
      opacity: 0.92,
    });
    return { acidFrames, liquid, frozen };
  }, []);

  useEffect(
    () => () => {
      mats.liquid.dispose();
      mats.frozen.dispose();
    },
    [mats],
  );

  // 喷流轴与正交横截面基矢
  const streamAxes = useMemo(() => {
    const delta = vSub(to, from);
    const dir = vNorm(delta, [-1, 0, 0]);
    const [uAxis, vAxis] = vBasis(dir);
    return { dir, uAxis, vAxis };
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]);

  // 贴地腐蚀烟雾 DustPuffs（离散时间槽循环，连续无跳变，随 frozenRatio 混入寒白冻雾！）
  const dustPuffs = useMemo<Puff[]>(() => {
    if (s <= 0.02) return [];
    const out: Puff[] = [];
    const count = 68;
    const period = 1.65;
    for (let i = 0; i < count; i++) {
      const rng = mulberry32(812900 + i * 71);
      const phaseOff = rng() * period;
      const slot = Math.floor((sec + phaseOff) / period);
      const bornSec = slot * period - phaseOff;
      const slotRng = mulberry32(slot * 9973 + i * 131 + 17);
      const frac = 0.25 + slotRng() * 0.8;
      const spread = (slotRng() - 0.5) * 14;
      const wx = lerp(from[0], to[0], frac) + streamAxes.uAxis[0] * spread;
      const wy = lerp(from[1], to[1], frac) + streamAxes.uAxis[1] * spread;
      const gz = groundSceneZ(wx, wy);
      const freezeFront = 1 - fz * 1.05;
      const icyMix = fz > 0.06 ? smoothstep(freezeFront - 0.14, freezeFront + 0.08, frac) : 0;
      const puffCol: Rgb = [
        lerp(ACID_MIST_RGB[0], FROST_MIST_RGB[0], icyMix),
        lerp(ACID_MIST_RGB[1], FROST_MIST_RGB[1], icyMix),
        lerp(ACID_MIST_RGB[2], FROST_MIST_RGB[2], icyMix),
      ];
      const puffColEnd: Rgb = [
        lerp(0.22, 0.76, icyMix),
        lerp(0.28, 0.9, icyMix),
        lerp(0.18, 0.96, icyMix),
      ];
      out.push(
        new Puff({
          sec: bornSec,
          p: [wx, wy, gz + 0.6 + slotRng() * 1.8],
          v: [
            (slotRng() - 0.5) * 5 + lerp(streamAxes.dir[0] * 3, streamAxes.uAxis[0] * 10, icyMix),
            (slotRng() - 0.5) * 5 + lerp(streamAxes.dir[1] * 3, streamAxes.uAxis[1] * 10, icyMix),
            2.6 + slotRng() * 4.2,
          ],
          drag: 1.7,
          rise: 1.5,
          r0: 1.8 + slotRng() * 1.4,
          r1: 5.6 + slotRng() * 3.6,
          grow: 0.48,
          life: period * 0.96,
          alpha: (0.34 + slotRng() * 0.14) * s,
          fadeIn: 0.1,
          fadeOut: 0.58,
          color: puffCol,
          colorEnd: puffColEnd,
          angle: slotRng() * Math.PI * 2,
          spin: (slotRng() - 0.5) * 1.6,
          tex: i % 4,
          floor: gz,
          stretch: 0.06,
        }),
      );
    }
    return out;
  }, [s, fz, Math.floor(sec * 20), from[0], from[1], from[2], to[0], to[1], to[2], streamAxes]);

  // 酸蚀气泡圆环、喷流飞沫与冻结锋面霜裂闪光 GlowQuads（140+ 片）
  const glowItems = useMemo<GlowItem[]>(() => {
    if (s <= 0.02) return [];
    const out: GlowItem[] = [];
    const freezeLine = 1 - fz * 0.88;
    const rng = mulberry32(812551);

    for (let i = 0; i < 144; i++) {
      const off = rng();
      const u = mod(sec * (1.25 + rng() * 0.45) + off, 1);
      const arch = 3.5 + rng() * 7.5;
      const radSpread = (0.8 + u * 5.2) * (0.3 + rng() * 0.9);
      const ang = rng() * Math.PI * 2 + sec * 3.2;
      const basePt: V3 = [
        lerp(from[0], to[0], u) + (streamAxes.uAxis[0] * Math.cos(ang) + streamAxes.vAxis[0] * Math.sin(ang)) * radSpread,
        lerp(from[1], to[1], u) + (streamAxes.uAxis[1] * Math.cos(ang) + streamAxes.vAxis[1] * Math.sin(ang)) * radSpread,
        lerp(from[2], to[2], u) + Math.sin(u * Math.PI) * arch + (streamAxes.uAxis[2] * Math.cos(ang) + streamAxes.vAxis[2] * Math.sin(ang)) * radSpread,
      ];

      const isFrozen = fz > 0.08 && u >= freezeLine;
      if (isFrozen) {
        // 被雪龙卷冻结后离心甩出的冰青霜裂亮丝
        const fu = clamp01((u - freezeLine) / Math.max(0.08, 1 - freezeLine));
        const swirlAng = ang + fu * 7.5;
        const flingR = fu * 24 * (0.5 + rng() * 0.7);
        const px = basePt[0] + Math.cos(swirlAng) * flingR;
        const py = basePt[1] + Math.sin(swirlAng) * flingR;
        const pz = basePt[2] + fu * 13;
        const tail: V3 = [px - Math.cos(swirlAng - 0.25) * 2.2, py - Math.sin(swirlAng - 0.25) * 2.2, pz - 0.8];
        out.push(new Glow(tail, [px, py, pz], 0.16 + rng() * 0.12, i % 3 === 0 ? FROST_WHITE_RGB : FROST_CYAN_RGB, s * (1 - fu * 0.55) * 0.85, 0.7, 0.5));
      } else if (i % 4 === 0) {
        // 酸蚀沸腾气泡圆环（shape: 'ring'）
        const rBubble = (0.35 + rng() * 0.65) * s;
        out.push(new Glow(basePt, undefined, rBubble, ACID_BRIGHT_RGB, s * 0.58, 0.25, 0.4, 'ring'));
      } else {
        // 沉暗橄榄绿酸液飞沫拉丝
        const tail: V3 = vMad(basePt, streamAxes.dir, -1.6 - rng() * 1.4);
        out.push(new Glow(tail, basePt, 0.14 + rng() * 0.1, i % 3 === 0 ? ACID_BRIGHT_RGB : ACID_DARK_RGB, s * 0.62, 0.22, 0.3));
      }
    }

    // 冻结锋面爆发一圈冰青冻裂星芒
    if (fz > 0.12) {
      const fPt: V3 = [lerp(from[0], to[0], freezeLine), lerp(from[1], to[1], freezeLine), lerp(from[2], to[2], freezeLine) + Math.sin(freezeLine * Math.PI) * 5.2];
      out.push(new Glow(fPt, undefined, 4.2 * s * fz, FROST_CYAN_RGB, 0.75 * s, 0.65, 1.0, 'ring'));
      out.push(new Glow(fPt, undefined, 2.4 * s * fz, FROST_WHITE_RGB, 0.85 * s, 0.9, 1.0));
    }

    return out;
  }, [s, fz, sec, from, to, streamAxes]);

  // 每帧更新 260 团高压酸液柱与冻结甩飞冰青冰晶块
  useLayoutEffect(() => {
    const frameIdx = Math.floor(sec * 6) % 4;
    mats.liquid.map = mats.acidFrames[frameIdx]!;
    mats.liquid.opacity = 0.9 * s;
    mats.frozen.opacity = 0.92 * s;

    const lm = liquidRef.current;
    const im = iceRef.current;
    if (!lm || !im) return;

    const freezeLine = 1 - fz * 0.88;
    for (let i = 0; i < ACID_COUNT; i++) {
      const g = ACID_PARTICLES[i]!;
      if (s <= 0.02) {
        hideInstance(lm, i);
        hideInstance(im, i);
        continue;
      }

      const u = mod(sec * 1.38 * g.speedMul + g.offset, 1);
      // 液柱带脉动波纹与喷射扩散锥度
      const pulseR = 1 + 0.28 * Math.sin(u * 14 - sec * 11);
      const tubeRadius = lerp(1.6, 5.8, u) * g.radialSpread * pulseR;
      const swirlA = g.radialAngle + u * 6.5 * g.swirlDir + sec * 3.4 * g.swirlDir;
      const offU = Math.cos(swirlA) * tubeRadius;
      const offV = Math.sin(swirlA) * tubeRadius;

      let px = lerp(from[0], to[0], u) + streamAxes.uAxis[0] * offU + streamAxes.vAxis[0] * offV;
      let py = lerp(from[1], to[1], u) + streamAxes.uAxis[1] * offU + streamAxes.vAxis[1] * offV;
      let pz = lerp(from[2], to[2], u) + Math.sin(u * Math.PI) * g.arch + streamAxes.uAxis[2] * offU + streamAxes.vAxis[2] * offV;
      const gz = groundSceneZ(px, py);
      pz = Math.max(gz + 0.5, pz);

      const isFrozen = fz > 0.08 && u >= freezeLine;
      if (isFrozen) {
        // 越过冻结锋面：受雪龙卷离心力旋飞崩碎为翻滚冰青体素块！
        const fu = clamp01((u - freezeLine) / Math.max(0.08, 1 - freezeLine));
        const vortexAng = sec * 8.5 + i * 0.43 + fu * 6.0;
        const flingR = easeOutQuad(fu) * g.ejectSpeed;
        px += Math.cos(vortexAng) * flingR;
        py += Math.sin(vortexAng) * flingR;
        pz = Math.max(gz + 0.6, pz + fu * 16 - fu * fu * 6);

        const shardScale = g.size * s * lerp(1.15, 0.45, fu);
        tmpPos.set(px, py, pz);
        tmpObj.rotation.set(sec * 7 + i, sec * 5.5 + i * 0.7, sec * 6);
        tmpQuat.setFromEuler(tmpObj.rotation);
        // 炸裂成棱角分明的扁长体素冰碴
        tmpScale.set(shardScale * 1.1, shardScale * 0.75, shardScale * 1.25);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        im.setMatrixAt(i, tmpMat);
        // 刚冻住时泛青碧过渡色，甩飞后转为晶莹青白冰晶
        tmpColor.copy(ACID_FROST_MID).lerp(ACID_FROST_ICE, smoothstep(0.0, 0.45, fu));
        im.setColorAt(i, tmpColor);
        hideInstance(lm, i);
      } else {
        // 液态高压暗橄榄绿酸液柱块（沿喷射方向拉长形成翻涌流体束）
        const nextU = Math.min(1, u + 0.02);
        const tangent = vNorm([
          to[0] - from[0],
          to[1] - from[1],
          to[2] - from[2] + Math.cos(u * Math.PI) * Math.PI * g.arch,
        ]);
        const dropSc = g.size * s * (0.75 + 0.45 * Math.sin(u * Math.PI));
        tmpPos.set(px, py, pz);
        tmpDir.set(tangent[0], tangent[1], tangent[2]);
        tmpQuat.setFromUnitVectors(tmpAxisY, tmpDir);
        tmpScale.set(dropSc * 0.85, dropSc * (1.4 + (1 - nextU) * 0.6), dropSc * 0.85);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        lm.setMatrixAt(i, tmpMat);
        // 接近冻结锋面时开始由暗橄榄绿泛青白预冻！
        const preFreeze = fz > 0.08 ? smoothstep(freezeLine - 0.16, freezeLine, u) : 0;
        tmpColor
          .copy(ACID_GREEN_DEEP)
          .lerp(ACID_GREEN_BRIGHT, clamp01(g.shade - 0.25))
          .lerp(ACID_FROST_MID, preFreeze * 0.8);
        lm.setColorAt(i, tmpColor);
        hideInstance(im, i);
      }
    }

    lm.instanceMatrix.needsUpdate = true;
    if (lm.instanceColor) lm.instanceColor.needsUpdate = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [sec, s, fz, from, to, streamAxes, mats]);

  if (s <= 0.02) return null;

  return (
    <group>
      <instancedMesh ref={liquidRef} args={[UNIT_BOX, mats.liquid, ACID_COUNT]} frustumCulled={false} />
      <instancedMesh ref={iceRef} args={[UNIT_BOX, mats.frozen, ACID_COUNT]} castShadow frustumCulled={false} />
      <DustPuffs puffs={dustPuffs} sec={sec} />
      <GlowQuads items={glowItems} />
    </group>
  );
};

// =========================================================================
// 4. 吞星超载·深紫等离子螺旋吐息（NetherStarBeam）
//    84 条坍缩抽吸聚能光丝（chargeU）+ 白热核心光束 + 双层深紫等离子螺旋外鞘
//    + 72 块 3 股体素紫晶螺旋流 + 64 条高频折线紫红电弧 + 飞散火星与冲击尘雾！
// =========================================================================
const HELIX_CRYSTAL_COUNT = 72;

export const NetherStarBeam: React.FC<NetherStarBeamProps> = ({
  from,
  to,
  sec,
  intensity,
  chargeU = 0,
}) => {
  const k = clamp(intensity, 0, 2.0);
  const cU = clamp01(chargeU);
  const active = k > 0.02 || cU > 0.02;

  const helixRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(() => {
    const core = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff2ff').multiplyScalar(2.8),
      toneMapped: false,
    });
    const innerSheath = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#cc44ff').multiplyScalar(1.6),
      transparent: true,
      opacity: 0.56,
      toneMapped: false,
      depthWrite: false,
    });
    const outerSheath = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7716db').multiplyScalar(1.25),
      transparent: true,
      opacity: 0.34,
      toneMapped: false,
      depthWrite: false,
      wireframe: false,
    });
    const ring = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e878ff').multiplyScalar(1.75),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const helixCrystal = new THREE.MeshStandardMaterial({
      map: getSquareFrameTexture('cryingObsidian', 0),
      color: '#d46bff',
      emissive: new THREE.Color('#9c1cff'),
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.15,
    });
    return { core, innerSheath, outerSheath, ring, helixCrystal };
  }, []);

  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose());
    },
    [mats],
  );

  const beamGeom = useMemo(() => {
    const delta = vSub(to, from);
    const len = Math.max(0.2, vLen(delta));
    const dir = vNorm(delta, [-1, 0, 0]);
    const [e1, e2] = vBasis(dir);
    const mid: V3 = [(from[0] + to[0]) * 0.5, (from[1] + to[1]) * 0.5, (from[2] + to[2]) * 0.5];
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dir[0], dir[1], dir[2]));
    return { len, dir, e1, e2, mid, quat };
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]);

  // 72 块沿着 3 条 3D 螺旋轨道围绕光束狂飙的深紫等离子体素晶块
  useLayoutEffect(() => {
    const hm = helixRef.current;
    if (!hm) return;
    if (k <= 0.02) {
      for (let i = 0; i < HELIX_CRYSTAL_COUNT; i++) hideInstance(hm, i);
      hm.instanceMatrix.needsUpdate = true;
      if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
      return;
    }
    const strands = 3;
    const perStrand = HELIX_CRYSTAL_COUNT / strands;
    for (let i = 0; i < HELIX_CRYSTAL_COUNT; i++) {
      const strand = i % strands;
      const idxInStrand = Math.floor(i / strands);
      const u = mod(idxInStrand / perStrand + sec * 1.45, 1);
      const theta = u * Math.PI * 10 - sec * 11 + (strand / strands) * Math.PI * 2;
      const orbitR = (2.6 + Math.sin(u * Math.PI) * 1.8) * Math.min(1.4, k);
      const center = vMad(from, beamGeom.dir, u * beamGeom.len);
      const px = center[0] + (beamGeom.e1[0] * Math.cos(theta) + beamGeom.e2[0] * Math.sin(theta)) * orbitR;
      const py = center[1] + (beamGeom.e1[1] * Math.cos(theta) + beamGeom.e2[1] * Math.sin(theta)) * orbitR;
      const pz = center[2] + (beamGeom.e1[2] * Math.cos(theta) + beamGeom.e2[2] * Math.sin(theta)) * orbitR;

      const sc = (0.65 + 0.5 * Math.sin(u * Math.PI)) * Math.min(1.35, k);
      tmpPos.set(px, py, pz);
      tmpObj.rotation.set(sec * 5 + i, theta, sec * 4);
      tmpQuat.setFromEuler(tmpObj.rotation);
      tmpScale.set(sc * 0.9, sc * 1.65, sc * 0.9);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      hm.setMatrixAt(i, tmpMat);
      tmpColor.set(strand === 0 ? '#f0a6ff' : strand === 1 ? '#b83eff' : '#8e1ee6');
      hm.setColorAt(i, tmpColor);
    }
    hm.instanceMatrix.needsUpdate = true;
    if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
  }, [sec, k, from, beamGeom]);

  // 坍缩吸能尘雾（蓄力时向 from 螺旋抽吸）+ 命中端爆裂紫红烟尘 DustPuffs
  const dustPuffs = useMemo<Puff[]>(() => {
    if (!active) return [];
    const out: Puff[] = [];
    // 蓄力/发射源向内抽吸的 36 团深紫虚空尘雾
    const suctionGain = Math.max(cU, k * 0.55);
    if (suctionGain > 0.04) {
      const period = 0.85;
      for (let i = 0; i < 36; i++) {
        const rng = mulberry32(99100 + i * 53);
        const phaseOff = rng() * period;
        const slot = Math.floor((sec + phaseOff) / period);
        const bornSec = slot * period - phaseOff;
        const sr = mulberry32(slot * 3571 + i * 97);
        const a = sr() * Math.PI * 2;
        const el = (sr() - 0.5) * Math.PI * 0.85;
        const r = 16 + sr() * 14;
        const startP: V3 = [
          from[0] + Math.cos(a) * Math.cos(el) * r,
          from[1] + Math.sin(a) * Math.cos(el) * r,
          from[2] + Math.sin(el) * r,
        ];
        out.push(
          new Puff({
            sec: bornSec,
            p: startP,
            to: from,
            arrive: period * 0.92,
            swirl: (i % 2 === 0 ? 1 : -1) * (0.28 + sr() * 0.25),
            r0: 2.2 + sr() * 1.6,
            r1: 0.45,
            grow: period * 0.7,
            life: period * 0.92,
            alpha: 0.36 * suctionGain,
            fadeIn: 0.12,
            fadeOut: 0.2,
            color: PURPLE_MIST_RGB,
            colorEnd: [0.65, 0.22, 0.85],
            angle: sr() * Math.PI * 2,
            spin: (sr() - 0.5) * 4,
            tex: i % 4,
            stretch: 0.14,
          }),
        );
      }
    }
    // 命中点 to 周围翻涌的 40 团炙热紫烟与崩雪雾
    if (k > 0.05) {
      const period = 1.15;
      const gz = groundSceneZ(to[0], to[1]);
      for (let i = 0; i < 40; i++) {
        const rng = mulberry32(99400 + i * 67);
        const phaseOff = rng() * period;
        const slot = Math.floor((sec + phaseOff) / period);
        const bornSec = slot * period - phaseOff;
        const sr = mulberry32(slot * 4211 + i * 109);
        const ang = sr() * Math.PI * 2;
        const sp = 7 + sr() * 13;
        out.push(
          new Puff({
            sec: bornSec,
            p: [to[0] + Math.cos(ang) * 1.5, to[1] + Math.sin(ang) * 1.5, Math.max(gz + 0.6, to[2] + (sr() - 0.5) * 3)],
            v: [Math.cos(ang) * sp - beamGeom.dir[0] * 5, Math.sin(ang) * sp - beamGeom.dir[1] * 5, 3 + sr() * 7],
            drag: 2.0,
            rise: 1.8,
            r0: 2.0 + sr() * 1.5,
            r1: 7.2 + sr() * 4.0,
            grow: 0.4,
            life: period * 0.94,
            alpha: 0.42 * Math.min(1.2, k),
            fadeIn: 0.05,
            fadeOut: 0.62,
            color: i % 3 === 0 ? [0.55, 0.32, 0.62] : PURPLE_MIST_RGB,
            colorEnd: [0.22, 0.14, 0.28],
            angle: sr() * Math.PI * 2,
            spin: (sr() - 0.5) * 2.4,
            tex: i % 4,
            floor: gz,
            stretch: 0.1,
          }),
        );
      }
    }
    return out;
  }, [active, cU, k, Math.floor(sec * 24), from[0], from[1], from[2], to[0], to[1], to[2], beamGeom.dir]);

  // 光片全集：84 条坍缩聚能光丝 + 贯通白热芯 + 64 条高频紫红折线电弧 + 90 条沿射线飞散能量火星！
  const glowItems = useMemo<GlowItem[]>(() => {
    if (!active) return [];
    const out: GlowItem[] = [];

    // A. 84 条向 from 坍缩抽吸的紫色聚能光丝（蓄力 chargeU 主导，发射期仍保留强烈抽吸感！）
    const chargePow = Math.max(cU, k * 0.45);
    if (chargePow > 0.02) {
      const rng = mulberry32(551023);
      for (let i = 0; i < 84; i++) {
        const phi = rng() * Math.PI * 2;
        const cosT = rng() * 2 - 1;
        const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
        const maxR = 16 + rng() * 18;
        const speed = 1.15 + rng() * 0.95;
        const phase = mod(sec * speed + rng(), 1);
        // 加速向内坍缩：r 随 (1 - phase^2) 收束到 from！
        const rHead = maxR * Math.pow(1 - phase, 1.55);
        const rTail = Math.min(maxR, rHead + 3.2 + phase * 4.5);
        const swirl = phase * (1.2 + rng() * 1.4) * (i % 2 === 0 ? 1 : -1);
        const pt = (r: number, sw: number): V3 => [
          from[0] + Math.cos(phi + sw) * sinT * r,
          from[1] + Math.sin(phi + sw) * sinT * r,
          from[2] + cosT * r,
        ];
        const col = phase > 0.65 ? PURPLE_HOT_RGB : i % 3 === 0 ? PURPLE_MID_RGB : PURPLE_DEEP_RGB;
        out.push(
          new Glow(
            pt(rTail, swirl * 0.8),
            pt(rHead, swirl),
            (0.12 + rng() * 0.14) * (0.6 + 0.6 * chargePow),
            col,
            chargePow * Math.sin(phase * Math.PI) * 1.15,
            0.35 + phase * 0.55,
            1.0,
          ),
        );
      }
      // from 处收缩聚能环与白紫核心闪光
      const shrinkRingR = lerp(11.5, 2.2, mod(sec * 2.4, 1));
      out.push(new Glow(from, undefined, shrinkRingR * (0.5 + 0.5 * chargePow), PURPLE_MID_RGB, 0.65 * chargePow, 0.5, 1.2, 'ring'));
      out.push(new Glow(from, undefined, 2.8 + chargePow * 2.6, PURPLE_HOT_RGB, 1.1 * chargePow, 0.95, 1.5));
    }

    if (k > 0.02) {
      // B. 贯通白热光束芯与两端强爆闪
      out.push(new Glow(from, to, 1.45 * k, PURPLE_HOT_RGB, 1.35 * k, 1.0, 1.4));
      out.push(new Glow(from, to, 4.2 * k, PURPLE_MID_RGB, 0.42 * k, 0.25, 1.0));
      out.push(new Glow(to, undefined, 5.2 * k, PURPLE_HOT_RGB, 1.3 * k, 0.95, 1.8));
      out.push(new Glow(to, undefined, 11.5 * k, PURPLE_DEEP_RGB, 0.42 * k, 0.2, 1.2));
      out.push(new Glow(to, undefined, (5.5 + mod(sec * 4.5, 1) * 9.5) * k, PURPLE_MID_RGB, (1 - mod(sec * 4.5, 1)) * 0.72 * k, 0.5, 1.4, 'ring'));

      // C. 64 条高频闪烁紫红折线电弧（16 道闪电 × 4 段折线，18Hz 确定性跳变！）
      const arcTick = Math.floor(sec * 18);
      const arcRng = mulberry32(773311 + arcTick * 919);
      const arcCount = 16;
      const arcSegs = 4;
      for (let a = 0; a < arcCount; a++) {
        const uStart = arcRng() * 0.76;
        const uSpan = 0.14 + arcRng() * 0.24;
        const baseAng = arcRng() * Math.PI * 2;
        const pts: V3[] = [];
        for (let s = 0; s <= arcSegs; s++) {
          const frac = s / arcSegs;
          const u = Math.min(1, uStart + uSpan * frac);
          const ang = baseAng + frac * (1.2 + arcRng() * 1.4) + (arcRng() - 0.5) * 0.85;
          const radOff = (1.6 + Math.sin(frac * Math.PI) * (3.8 + arcRng() * 3.2)) * Math.min(1.4, k);
          const base = vMad(from, beamGeom.dir, u * beamGeom.len);
          pts.push([
            base[0] + (beamGeom.e1[0] * Math.cos(ang) + beamGeom.e2[0] * Math.sin(ang)) * radOff,
            base[1] + (beamGeom.e1[1] * Math.cos(ang) + beamGeom.e2[1] * Math.sin(ang)) * radOff,
            base[2] + (beamGeom.e1[2] * Math.cos(ang) + beamGeom.e2[2] * Math.sin(ang)) * radOff,
          ]);
        }
        const isBright = a % 3 === 0;
        for (let s = 0; s < arcSegs; s++) {
          out.push(
            new Glow(
              pts[s]!,
              pts[s + 1]!,
              (isBright ? 0.24 : 0.16) * Math.min(1.3, k),
              isBright ? PURPLE_HOT_RGB : PURPLE_MID_RGB,
              (0.75 + arcRng() * 0.55) * Math.min(1.3, k),
              isBright ? 0.92 : 0.6,
              1.1,
            ),
          );
        }
      }

      // D. 90 条沿射线高速飞散的紫红能量火星
      const spRng = mulberry32(552901);
      for (let i = 0; i < 90; i++) {
        const uLine = spRng();
        const age = mod(sec * (1.6 + spRng() * 1.2) + spRng(), 1);
        const ang = spRng() * Math.PI * 2;
        const outSpeed = 4.5 + spRng() * 11;
        const originPt = vMad(from, beamGeom.dir, uLine * beamGeom.len);
        const radDir: V3 = [
          beamGeom.e1[0] * Math.cos(ang) + beamGeom.e2[0] * Math.sin(ang),
          beamGeom.e1[1] * Math.cos(ang) + beamGeom.e2[1] * Math.sin(ang),
          beamGeom.e1[2] * Math.cos(ang) + beamGeom.e2[2] * Math.sin(ang),
        ];
        const pAt = (t: number): V3 => [
          originPt[0] + radDir[0] * (1.6 + outSpeed * t) + beamGeom.dir[0] * (t * 8),
          originPt[1] + radDir[1] * (1.6 + outSpeed * t) + beamGeom.dir[1] * (t * 8),
          originPt[2] + radDir[2] * (1.6 + outSpeed * t) + beamGeom.dir[2] * (t * 8) - 4 * t * t,
        ];
        const head = pAt(age * 0.65);
        const tail = pAt(Math.max(0, age * 0.65 - 0.065));
        out.push(
          new Glow(
            tail,
            head,
            0.12 + spRng() * 0.12,
            i % 4 === 0 ? PURPLE_HOT_RGB : i % 2 === 0 ? PURPLE_MID_RGB : BLOOD_HOT_RGB,
            (1 - age) * 0.92 * Math.min(1.3, k),
            0.65 * (1 - age),
            0.8,
          ),
        );
      }
    }

    return out;
  }, [active, cU, k, sec, from, to, beamGeom]);

  if (!active) return null;

  const pulse = 1 + Math.sin(sec * 36) * 0.14 + Math.cos(sec * 19) * 0.08;

  return (
    <group>
      {k > 0.02 && (
        <group position={beamGeom.mid} quaternion={beamGeom.quat}>
          {/* 白热高能核心圆柱（8 棱保持体素锐利高光） */}
          <mesh material={mats.core}>
            <cylinderGeometry args={[1.15 * k * pulse, 1.55 * k * pulse, beamGeom.len, 8, 1, true]} />
          </mesh>
          {/* 内层高速正向旋扭深紫等离子鞘 */}
          <mesh rotation={[0, sec * 9.5, 0]} material={mats.innerSheath}>
            <cylinderGeometry args={[2.55 * k * pulse, 3.25 * k * pulse, beamGeom.len, 8, 1, true]} />
          </mesh>
          {/* 外层反向旋扭暗紫能量鞘 */}
          <mesh rotation={[0, -sec * 5.8, 0]} material={mats.outerSheath}>
            <cylinderGeometry args={[4.1 * k * (2 - pulse * 0.5), 5.0 * k * (2 - pulse * 0.5), beamGeom.len, 6, 1, true]} />
          </mesh>
          {/* 8 道沿射线狂飙推进的能量冲击环 */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const u = mod(sec * 2.4 + i / 8, 1);
            const yOff = (u - 0.5) * beamGeom.len;
            const ringScale = (0.85 + Math.sin(u * Math.PI) * 0.55) * k;
            return (
              <mesh
                key={`beam-ring-${i}`}
                position={[0, yOff, 0]}
                rotation={[Math.PI / 2 + Math.sin(i * 1.7) * 0.18, Math.cos(i * 1.3) * 0.15, sec * 6 + i]}
                scale={[ringScale, ringScale, ringScale]}
                material={mats.ring}
              >
                <ringGeometry args={[2.9, 4.4, 8]} />
              </mesh>
            );
          })}
        </group>
      )}
      {/* 72 块 3 股螺旋紫晶体素流 */}
      <instancedMesh ref={helixRef} args={[UNIT_BOX, mats.helixCrystal, HELIX_CRYSTAL_COUNT]} frustumCulled={false} />
      <DustPuffs puffs={dustPuffs} sec={sec} />
      <GlowQuads items={glowItems} />
    </group>
  );
};

// =========================================================================
// 5. 第四幕终极反扑：血肉过载吞噬（MalignantCounterExplosion）
//    18 条 10 节弯曲暗红血肉筋腱巨触手（带惨白骨刃尖刺与外弧倒刺）
//    + 古城同款 ExplosionFx 深紫星爆冲击波 + HitBursts 命中爆碎
//    + 120 块高速崩飞暗红血肉与黑曜骨片 + 210 条紫红等离子撕裂光片！
// =========================================================================
const COUNTER_TENDRIL_COUNT = 18;
const COUNTER_TENDRIL_SEGS = 10;
const COUNTER_BARBS_PER_TENDRIL = 6;
const COUNTER_DUR_SEC = 1.9;

type CounterTendrilSpec = {
  ang: number;
  bloomRadius: number;
  targetSpread: number;
  targetZOff: number;
  thickness: number;
  delay: number;
  phase: number;
  shade: number;
};

const COUNTER_TENDRILS: readonly CounterTendrilSpec[] = (() => {
  const rng = mulberry32(9966553);
  return Array.from({ length: COUNTER_TENDRIL_COUNT }, (_, i) => ({
    ang: (i / COUNTER_TENDRIL_COUNT) * Math.PI * 2 + (rng() - 0.5) * 0.18,
    bloomRadius: 11 + rng() * 11,
    targetSpread: 3.5 + rng() * 11.5,
    targetZOff: (rng() - 0.42) * 14,
    thickness: 1.55 + rng() * 1.15,
    delay: (i % 6) * 0.025 + rng() * 0.04,
    phase: rng() * Math.PI * 2,
    shade: 0.78 + rng() * 0.3,
  }));
})();

type DebrisBatchKind = 0 | 1 | 2; // 0 暗红血肉(70), 1 哭泣黑曜石碎晶(30), 2 惨白骨片(20) → 合计 120 块！

type CounterDebrisSpec = {
  kind: DebrisBatchKind;
  dir: V3;
  speed: number;
  drag: number;
  size: V3;
  spin: V3;
  delay: number;
  shade: number;
};

const COUNTER_DEBRIS = (() => {
  const rng = mulberry32(9966779);
  const batches: [CounterDebrisSpec[], CounterDebrisSpec[], CounterDebrisSpec[]] = [[], [], []];
  const counts: readonly [DebrisBatchKind, number][] = [
    [0, 70],
    [1, 30],
    [2, 20],
  ];
  for (const [kind, count] of counts) {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const z = rng() * 1.6 - 0.55;
      const r = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, z * z * 0.45)));
      batches[kind].push({
        kind,
        dir: vNorm([Math.cos(a) * r, Math.sin(a) * r, z]),
        speed: 24 + rng() * 44,
        drag: 0.75 + rng() * 0.85,
        size:
          kind === 2
            ? [0.65 + rng() * 0.5, 0.55 + rng() * 0.45, 2.2 + rng() * 2.2]
            : [1.0 + rng() * 1.4, 1.0 + rng() * 1.4, 1.0 + rng() * 1.5],
        spin: [(rng() - 0.5) * 14, (rng() - 0.5) * 14, (rng() - 0.5) * 14],
        delay: rng() * 0.08,
        shade: 0.76 + rng() * 0.32,
      });
    }
  }
  return batches;
})();

export const MalignantCounterExplosion: React.FC<MalignantCounterProps> = ({
  center,
  target,
  progress,
  sec,
}) => {
  const p = clamp01(progress);
  const localSec = p * COUNTER_DUR_SEC;

  const tendrilFleshRef = useRef<THREE.InstancedMesh>(null);
  const tendrilTipRef = useRef<THREE.InstancedMesh>(null);
  const tendrilBarbRef = useRef<THREE.InstancedMesh>(null);
  const debrisFleshRef = useRef<THREE.InstancedMesh>(null);
  const debrisObsidianRef = useRef<THREE.InstancedMesh>(null);
  const debrisBoneRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(() => {
    const flesh = getBlockMaterial('fibrousFlesh', { color: '#ba2d4e', emissive: '#5c0c2c', emissiveIntensity: 0.55, roughness: 0.62 });
    const debrisFlesh = getBlockMaterial('malignantFlesh', { color: '#a82644', emissive: '#450920', emissiveIntensity: 0.38, roughness: 0.72 });
    const obsidian = getBlockMaterial('cryingObsidian', { color: '#9a3ad6', emissive: '#6e14b8', emissiveIntensity: 1.05, squareFrame: 0, roughness: 0.38 });
    const bone = new THREE.MeshStandardMaterial({ color: '#eee0d4', emissive: '#3a1228', emissiveIntensity: 0.24, roughness: 0.58 });
    const starCore = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f7c0ff').multiplyScalar(2.4),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
      depthWrite: false,
    });
    const starWave = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ad2bff').multiplyScalar(1.65),
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    return { flesh, debrisFlesh, obsidian, bone, starCore, starWave };
  }, []);

  useEffect(
    () => () => {
      mats.bone.dispose();
      mats.starCore.dispose();
      mats.starWave.dispose();
    },
    [mats],
  );

  // 动态更新星爆核心壳不透明度
  useLayoutEffect(() => {
    mats.starCore.opacity = clamp01((1 - p * 1.35) * 0.92);
    mats.starWave.opacity = clamp01((1 - p * 0.92) * 0.55);
  }, [mats, p]);

  const attackAxes = useMemo(() => {
    const delta = vSub(target, center);
    const dir = vNorm(delta, [-1, 0, 0]);
    const [e1, e2] = vBasis(dir);
    return { dir, e1, e2, dist: Math.max(1, vLen(delta)) };
  }, [center[0], center[1], center[2], target[0], target[1], target[2]]);

  // 复用古城重做同款 ExplosionFx（crater: 0 不破坏体素地形，聚焦于深紫星爆+黑烟尘浪+火星余烬！）
  const explosionPlan = useMemo(() => {
    const gz = groundSceneZ(center[0], center[1]);
    return explosionFx({
      at: center,
      sec: 0,
      size: 6.2,
      ground: gz,
      crater: 0,
      tier: 'mountain',
      dustColor: [0.34, 0.12, 0.26],
      embers: 0.65,
      seed: 996611,
    });
  }, [center[0], center[1], center[2]]);

  // 触手轰穿目标泰坦瞬间的古城级 finisher HitBursts（不启用反色帧和屏幕裂纹，把大节奏留给画布！）
  const targetHitPlans = useMemo(() => {
    const gz = groundSceneZ(target[0], target[1]);
    return [
      planHitBurst({
        kind: 'blade',
        at: target,
        sec: 0.28 * COUNTER_DUR_SEC,
        strength: 2.8,
        dir: attackAxes.dir,
        normal: vScale(attackAxes.dir, -1),
        ground: gz,
        seed: 996644,
        invert: false,
        cracks: false,
        sparkScale: 0.85,
        flash: 2.2,
      }),
    ];
  }, [target[0], target[1], target[2], attackAxes.dir]);

  // 写入 18 条 10 节弯曲筋腱巨触手（8 节肉干 + 2 节惨白骨刃尖刺 + 6 根外弧倒刺）与 120 块高速崩飞血肉/黑曜骨片！
  useLayoutEffect(() => {
    const tfM = tendrilFleshRef.current;
    const ttM = tendrilTipRef.current;
    const tbM = tendrilBarbRef.current;

    const fleshSegs = COUNTER_TENDRIL_SEGS - 2; // 8 节血肉筋腱
    const tipSegs = 2; // 前端 2 节惨白骨刃尖刺
    const retractFade = 1 - smoothstep(0.84, 1.0, p);

    if (tfM && ttM && tbM) {
      let fIdx = 0;
      let tIdx = 0;
      let bIdx = 0;

      for (let i = 0; i < COUNTER_TENDRIL_COUNT; i++) {
        const td = COUNTER_TENDRILS[i]!;
        const localU = clamp01((p - td.delay) / 0.42);
        const reach = easeOutCubic(localU);

        // 围绕攻击轴呈 360° 狂乱花瓣绽放后再收束穿刺向 target！
        const radDir: V3 = [
          attackAxes.e1[0] * Math.cos(td.ang) + attackAxes.e2[0] * Math.sin(td.ang),
          attackAxes.e1[1] * Math.cos(td.ang) + attackAxes.e2[1] * Math.sin(td.ang),
          attackAxes.e1[2] * Math.cos(td.ang) + attackAxes.e2[2] * Math.sin(td.ang),
        ];
        const sideDir = vNorm(vCross(attackAxes.dir, radDir), [0, 1, 0]);

        const aimPt: V3 = [
          target[0] + radDir[0] * td.targetSpread + attackAxes.dir[0] * 5.5,
          target[1] + radDir[1] * td.targetSpread + attackAxes.dir[1] * 5.5,
          target[2] + td.targetZOff * 0.55 + radDir[2] * td.targetSpread * 0.6,
        ];
        const endPt: V3 = [
          lerp(center[0], aimPt[0], reach),
          lerp(center[1], aimPt[1], reach),
          lerp(center[2], aimPt[2], reach),
        ];
        const ctrl1: V3 = vAdd(
          vMad(center, attackAxes.dir, attackAxes.dist * 0.25 * reach),
          vScale(radDir, td.bloomRadius * reach * (1.15 - p * 0.25)),
        );
        const ctrl2: V3 = vAdd(
          vMad(center, attackAxes.dir, attackAxes.dist * 0.68 * reach),
          vAdd(vScale(radDir, td.bloomRadius * 0.72 * reach), vScale(sideDir, Math.sin(sec * 12 + td.phase) * 3.8 * reach)),
        );

        const joints: V3[] = [];
        for (let s = 0; s <= COUNTER_TENDRIL_SEGS; s++) {
          const u = s / COUNTER_TENDRIL_SEGS;
          const pt = sampleCubic(center, ctrl1, ctrl2, endPt, u);
          const writhe = u * u * (2.2 + Math.sin(p * Math.PI) * 2.4);
          const w1 = Math.sin(sec * 16 - u * 6.5 + td.phase) * writhe;
          const w2 = Math.cos(sec * 13 - u * 5.2 + td.phase) * writhe;
          joints.push([
            pt[0] + radDir[0] * w1 + sideDir[0] * w2,
            pt[1] + radDir[1] * w1 + sideDir[1] * w2,
            pt[2] + radDir[2] * w1 + sideDir[2] * w2,
          ]);
        }

        // 前 8 节暗红筋腱肉节
        for (let s = 0; s < fleshSegs; s++) {
          if (reach <= 0.02 || retractFade <= 0.01) {
            hideInstance(tfM, fIdx);
          } else {
            const uMid = (s + 0.5) / COUNTER_TENDRIL_SEGS;
            const w = td.thickness * lerp(1.18, 0.48, uMid) * retractFade;
            setSegmentMatrix(tfM, fIdx, joints[s]!, joints[s + 1]!, w, w * 0.9, 1.15, uMid * 1.6);
            tmpColor.setRGB(td.shade * lerp(0.8, 1.2, uMid), td.shade * 0.72, td.shade * 0.85);
            tfM.setColorAt(fIdx, tmpColor);
          }
          fIdx++;
        }

        // 后 2 节惨白锐利骨刃尖刺
        for (let s = 0; s < tipSegs; s++) {
          const j = fleshSegs + s;
          if (reach <= 0.08 || retractFade <= 0.01) {
            hideInstance(ttM, tIdx);
          } else {
            const w = td.thickness * (s === 0 ? 0.52 : 0.24) * retractFade;
            setSegmentMatrix(ttM, tIdx, joints[j]!, joints[j + 1]!, w, w * 0.75, 1.12);
            tmpColor.set(s === 0 ? '#e6d3c8' : '#faf2eb');
            ttM.setColorAt(tIdx, tmpColor);
          }
          tIdx++;
        }

        // 每条触手外弧 6 根惨白倒刺
        for (let b = 0; b < COUNTER_BARBS_PER_TENDRIL; b++) {
          const seg = b + 2;
          if (reach <= 0.14 || retractFade <= 0.01) {
            hideInstance(tbM, bIdx);
          } else {
            const cur = joints[seg]!;
            const prev = joints[seg - 1]!;
            const tang = vNorm(vSub(cur, prev));
            const barbDir = vNorm(vAdd(vScale(radDir, 0.75), vScale(tang, -0.5)));
            const barbLen = lerp(2.8, 1.4, b / COUNTER_BARBS_PER_TENDRIL) * retractFade;
            const bw = lerp(0.68, 0.34, b / COUNTER_BARBS_PER_TENDRIL) * retractFade;
            setSegmentMatrix(tbM, bIdx, cur, vMad(cur, barbDir, barbLen), bw, bw * 0.8, 1.0);
            tmpColor.set('#eadcd0');
            tbM.setColorAt(bIdx, tmpColor);
          }
          bIdx++;
        }
      }

      tfM.instanceMatrix.needsUpdate = true;
      ttM.instanceMatrix.needsUpdate = true;
      tbM.instanceMatrix.needsUpdate = true;
      if (tfM.instanceColor) tfM.instanceColor.needsUpdate = true;
      if (ttM.instanceColor) ttM.instanceColor.needsUpdate = true;
      if (tbM.instanceColor) tbM.instanceColor.needsUpdate = true;
    }

    // 120 块高速崩飞的暗红血肉、哭泣黑曜石碎晶与惨白碎骨片（线性阻力 + 重力解析轨迹！）
    const dRefs = [debrisFleshRef.current, debrisObsidianRef.current, debrisBoneRef.current];
    for (let bi = 0; bi < 3; bi++) {
      const mesh = dRefs[bi];
      if (!mesh) continue;
      const list = COUNTER_DEBRIS[bi]!;
      for (let i = 0; i < list.length; i++) {
        const d = list[i]!;
        const t = localSec - d.delay;
        const fade = clamp01(1 - smoothstep(0.68, 1.0, p));
        if (t <= 0 || fade <= 0.01) {
          hideInstance(mesh, i);
          continue;
        }
        // 偏重向 target 方向轰飞的爆炸速度合成
        const vx = (d.dir[0] * 0.68 + attackAxes.dir[0] * 0.62) * d.speed;
        const vy = (d.dir[1] * 0.68 + attackAxes.dir[1] * 0.62) * d.speed;
        const vz = (d.dir[2] * 0.72 + attackAxes.dir[2] * 0.35 + 0.32) * d.speed;
        const ek = Math.exp(-d.drag * t);
        const g = (1 - ek) / d.drag;
        const fall = (15 / d.drag) * (t - g);
        const px = center[0] + vx * g;
        const py = center[1] + vy * g;
        const gz = groundSceneZ(px, py);
        const pz = Math.max(gz + 0.3, center[2] + vz * g - fall);

        tmpPos.set(px, py, pz);
        tmpObj.rotation.set(d.spin[0] * t, d.spin[1] * t, d.spin[2] * t);
        tmpQuat.setFromEuler(tmpObj.rotation);
        tmpScale.set(d.size[0] * fade, d.size[1] * fade, d.size[2] * fade);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        mesh.setMatrixAt(i, tmpMat);
        tmpColor.setRGB(d.shade, d.shade * 0.88, d.shade * 0.94);
        mesh.setColorAt(i, tmpColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [p, localSec, sec, center, target, attackAxes]);

  // 210 条紫红等离子撕裂光片 GlowQuads（星爆核芒 + 高速飞散等离子长丝 + 目标轰穿裂弧）
  const glowItems = useMemo<GlowItem[]>(() => {
    if (p <= 0.008) return [];
    const out: GlowItem[] = [];
    const rng = mulberry32(9966881);
    const fade = clamp01(1 - smoothstep(0.65, 1.0, p));

    // A. 核心白紫星爆冲击闪光 + 32 条放射星芒
    const coreFlash = clamp01(1 - p * 2.2);
    if (coreFlash > 0.01) {
      out.push(new Glow(center, undefined, 6.5 + p * 14, PURPLE_HOT_RGB, 1.8 * coreFlash, 1.0, 2.2));
      out.push(new Glow(center, undefined, 14 + p * 28, PURPLE_DEEP_RGB, 0.55 * coreFlash, 0.25, 1.6));
    }
    const waveRingR = 5 + easeOutCubic(p) * 38;
    out.push(new Glow(center, undefined, waveRingR, PURPLE_MID_RGB, (1 - p) * 0.95, 0.55, 1.8, 'ring'));
    out.push(new Glow(center, undefined, waveRingR * 0.68, BLOOD_HOT_RGB, (1 - p) * 0.68, 0.4, 1.5, 'ring'));

    for (let i = 0; i < 32; i++) {
      const a = rng() * Math.PI * 2;
      const z = rng() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      const d: V3 = [Math.cos(a) * r, Math.sin(a) * r, z];
      const len = (10 + rng() * 26) * easeOutCubic(clamp01(p * 2.6));
      const tailLen = len * (0.12 + p * 0.55);
      const pA = vMad(center, d, tailLen);
      const pB = vMad(center, d, len);
      out.push(
        new Glow(
          pA,
          pB,
          (0.28 + rng() * 0.28) * (1 - p * 0.6),
          i % 3 === 0 ? PURPLE_HOT_RGB : PURPLE_MID_RGB,
          clamp01(1 - p * 1.45) * 1.25,
          0.85,
          1.4,
        ),
      );
    }

    // B. 120 条高速向外并扑向 target 的紫红/猩红等离子撕裂长丝
    for (let i = 0; i < 120; i++) {
      const a = rng() * Math.PI * 2;
      const z = rng() * 2 - 1;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      const d = vNorm([Math.cos(a) * r * 0.72 + attackAxes.dir[0] * 0.55, Math.sin(a) * r * 0.72 + attackAxes.dir[1] * 0.55, z * 0.72 + attackAxes.dir[2] * 0.4 + 0.15]);
      const speed = 26 + rng() * 48;
      const drag = 1.4 + rng() * 1.6;
      const life = 0.55 + rng() * 0.95;
      const t = localSec;
      if (t >= life) continue;
      const u = t / life;
      const pAt = (tau: number): V3 => {
        const g = (1 - Math.exp(-drag * tau)) / drag;
        return [center[0] + d[0] * speed * g, center[1] + d[1] * speed * g, center[2] + d[2] * speed * g - 7 * tau * tau];
      };
      const head = pAt(t);
      const tail = pAt(Math.max(0, t - 0.065 * (1 - 0.5 * u)));
      const col = i % 5 === 0 ? PURPLE_HOT_RGB : i % 2 === 0 ? PURPLE_MID_RGB : BLOOD_HOT_RGB;
      out.push(new Glow(tail, head, (0.16 + rng() * 0.16) * (1 - 0.4 * u), col, (1 - u) * 1.05 * fade, 0.7 * (1 - u), 1.0));
    }

    // C. 58 条在 target 轰碎泰坦半身处炸裂的紫红撕裂电弧与余烬
    const hitU = clamp01((p - 0.24) / 0.72);
    if (hitU > 0.01) {
      const hitFade = clamp01(1 - hitU * 0.9);
      out.push(new Glow(target, undefined, 4.5 + hitU * 18, BLOOD_HOT_RGB, hitFade * 0.85, 0.5, 1.5, 'ring'));
      for (let i = 0; i < 58; i++) {
        const a = rng() * Math.PI * 2;
        const el = (rng() - 0.5) * Math.PI;
        const d: V3 = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)];
        const dist = (4 + rng() * 22) * easeOutCubic(hitU);
        const pHead = vMad(target, d, dist);
        const pTail = vMad(target, d, Math.max(0.4, dist - (2.4 + rng() * 3.2) * (1 - hitU * 0.5)));
        const col = i % 3 === 0 ? PURPLE_HOT_RGB : i % 2 === 0 ? BLOOD_HOT_RGB : PURPLE_MID_RGB;
        out.push(new Glow(pTail, pHead, 0.14 + rng() * 0.14, col, hitFade * (0.65 + rng() * 0.45), 0.75 * hitFade, 1.2));
      }
    }

    return out;
  }, [p, localSec, center, target, attackAxes.dir]);

  if (p <= 0.008) return null;

  const coreScale = 3.5 + easeOutCubic(p) * 26;
  const waveScale = 6 + easeOutCubic(p) * 42;

  return (
    <group>
      {/* 古城重做同款多层爆炸（白热核、放射芒、火焰、黑烟、尘柱、尘浪、火星、余烬） */}
      <ExplosionFx plan={explosionPlan} sec={localSec} seed={996611} />
      {/* 触手轰中目标瞬间的古城重做级 finisher HitBursts */}
      <HitBursts plans={targetHitPlans} sec={localSec} bloom={false} smoke={false} />

      {/* 吞星深紫过载星爆核心与倾斜脉冲冲击波环（把爆炸主调牢牢拉向深紫血肉色系！） */}
      {p < 0.78 && (
        <mesh position={center} rotation={[sec * 3, sec * 4.2, sec * 2.1]} scale={[coreScale, coreScale, coreScale]} material={mats.starCore}>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
      )}
      <mesh position={center} rotation={[Math.PI / 2.2, 0.25, sec * 2]} scale={[waveScale, waveScale, 1]} material={mats.starWave}>
        <ringGeometry args={[0.78, 1.0, 16]} />
      </mesh>
      <mesh position={center} rotation={[0.4, Math.PI / 2.4, -sec * 2.5]} scale={[waveScale * 0.85, waveScale * 0.85, 1]} material={mats.starWave}>
        <ringGeometry args={[0.8, 1.0, 16]} />
      </mesh>

      {/* 18 条多节弯曲血肉筋腱巨触手（8 节肉干 + 2 节惨白骨刃尖刺 + 6 根外弧骨倒刺） */}
      <instancedMesh ref={tendrilFleshRef} args={[UNIT_BOX, mats.flesh, COUNTER_TENDRIL_COUNT * (COUNTER_TENDRIL_SEGS - 2)]} castShadow frustumCulled={false} />
      <instancedMesh ref={tendrilTipRef} args={[UNIT_BOX, mats.bone, COUNTER_TENDRIL_COUNT * 2]} castShadow frustumCulled={false} />
      <instancedMesh ref={tendrilBarbRef} args={[UNIT_BOX, mats.bone, COUNTER_TENDRIL_COUNT * COUNTER_BARBS_PER_TENDRIL]} castShadow frustumCulled={false} />

      {/* 120 块高速崩飞的暗红血肉、哭泣黑曜石碎晶与惨白碎骨片 */}
      <instancedMesh ref={debrisFleshRef} args={[UNIT_BOX, mats.debrisFlesh, COUNTER_DEBRIS[0].length]} castShadow frustumCulled={false} />
      <instancedMesh ref={debrisObsidianRef} args={[UNIT_BOX, mats.obsidian, COUNTER_DEBRIS[1].length]} frustumCulled={false} />
      <instancedMesh ref={debrisBoneRef} args={[UNIT_BOX, mats.bone, COUNTER_DEBRIS[2].length]} castShadow frustumCulled={false} />

      {/* 210 条紫红等离子撕裂光片 */}
      <GlowQuads items={glowItems} />
    </group>
  );
};

// =========================================================================
// 6. 古城重做同款动态点光纯函数（供画布直连 FxLightPool 点亮真实雪山与角色！）
// =========================================================================
export const fleshFxLights = (opts: {
  sec: number;
  corePos?: V3;
  coreIntensity?: number;
  beam?: { from: V3; to: V3; intensity: number } | null;
  counter?: { center: V3; target: V3; progress: number } | null;
}): FxLight[] => {
  const out: FxLight[] = [];
  const { sec, corePos, coreIntensity = 0, beam, counter } = opts;

  // 1. 山腹本源温床紫核脉动点光（带生物心跳搏动，照亮真实血肉山崖与巨腔！）
  if (corePos && coreIntensity > 0.01) {
    const pulse = 0.85 + 0.25 * Math.pow(0.5 + 0.5 * Math.sin(sec * 3.8), 2) + 0.08 * Math.sin(sec * 17);
    const hot = coreIntensity > 1.8;
    out.push({
      at: [corePos[0] - 5.5, corePos[1], corePos[2]],
      color: hot ? '#ec6bff' : '#c638ff',
      intensity: 68 * coreIntensity * pulse,
      distance: 115 + coreIntensity * 18,
      decay: 1.5,
    });
  }

  // 2. 吞星超载深紫等离子光束：源点、中段、命中点三段接力照明！
  if (beam && beam.intensity > 0.02) {
    const k = clamp(beam.intensity, 0, 2);
    const flick = 0.88 + 0.12 * Math.sin(sec * 42) * Math.cos(sec * 23);
    const mid: V3 = [
      (beam.from[0] + beam.to[0]) * 0.5,
      (beam.from[1] + beam.to[1]) * 0.5,
      (beam.from[2] + beam.to[2]) * 0.5,
    ];
    out.push(
      { at: beam.from, color: '#d855ff', intensity: 110 * k * flick, distance: 95, decay: 1.5 },
      { at: mid, color: '#b42cff', intensity: 85 * k * flick, distance: 85, decay: 1.6 },
      { at: beam.to, color: '#f7b8ff', intensity: 155 * k * flick, distance: 120, decay: 1.4 },
    );
  }

  // 3. 第四幕终极反扑星爆：起爆白紫双指数快慢衰减主光 + 触手轰中泰坦猩红洋紫爆光！
  if (counter && counter.progress > 0.005 && counter.progress < 1) {
    const p = clamp01(counter.progress);
    const t = p * COUNTER_DUR_SEC;
    const burstEnv = 0.65 * Math.exp(-t / 0.14) + 0.35 * Math.exp(-t / 0.72);
    if (burstEnv > 0.02) {
      out.push({
        at: counter.center,
        color: t < 0.12 ? '#fce0ff' : '#d238ff',
        intensity: 260 * burstEnv,
        distance: 160,
        decay: 1.35,
      });
    }
    const hitT = t - 0.25 * COUNTER_DUR_SEC;
    if (hitT >= 0) {
      const hitEnv = Math.exp(-hitT / 0.45);
      if (hitEnv > 0.02) {
        out.push({
          at: counter.target,
          color: hitT < 0.08 ? '#ffb8df' : '#e62e7a',
          intensity: 195 * hitEnv,
          distance: 130,
          decay: 1.4,
        });
      }
    }
  }

  return out;
};

// =========================================================================
// 7. 古城重做同款空间折射冲击扭曲纯函数（供画布直连 ShockDistortion！）
// =========================================================================
export const fleshFxShocks = (opts: {
  wallImpactSec?: number;
  wallImpactAt?: V3;
  counterSec?: number;
  counterAt?: V3;
}): Shock[] => {
  const out: Shock[] = [];

  // 1. 第三幕 Drop 2：20 格活体血肉墙与覆世雪崩巨浪正面撞碎的双重折射冲击环
  if (opts.wallImpactSec !== undefined && opts.wallImpactAt) {
    out.push(
      {
        at: opts.wallImpactAt,
        sec: opts.wallImpactSec,
        radius: 26,
        strength: 1.35,
        sphereSec: 3 / 60,
        ringSec: 0.36,
        sphereFrac: 0.32,
        ringFrac: 0.18,
        chroma: 0.18,
        blur: 0.055,
        rim: 0.28,
        rimColor: [0.95, 0.62, 0.78],
        maxScreen: 0.72,
      },
      {
        at: opts.wallImpactAt,
        sec: opts.wallImpactSec + 0.06,
        radius: 38,
        strength: 0.72,
        ringSec: 0.48,
        chroma: 0.12,
        rim: 0.14,
        rimColor: [0.76, 0.88, 1.0],
        maxScreen: 0.9,
      },
    );
  }

  // 2. 第四幕终极反扑：先 0.14 秒向紫核内吸坍缩环，再爆发双重深紫星爆毁灭冲击环！
  if (opts.counterSec !== undefined && opts.counterAt) {
    out.push(
      {
        at: opts.counterAt,
        sec: Math.max(0, opts.counterSec - 0.14),
        radius: 22,
        ringSec: 0.14,
        strength: 1.1,
        sphereFrac: 0.24,
        chroma: 0.14,
        implode: true,
        rim: 0.22,
        rimColor: [0.85, 0.38, 1.0],
      },
      {
        at: opts.counterAt,
        sec: opts.counterSec,
        radius: 30,
        strength: 1.55,
        sphereSec: 4 / 60,
        ringSec: 0.38,
        sphereFrac: 0.35,
        ringFrac: 0.2,
        chroma: 0.22,
        blur: 0.075,
        rim: 0.42,
        rimColor: [0.92, 0.45, 1.0],
        maxScreen: 0.78,
      },
      {
        at: opts.counterAt,
        sec: opts.counterSec + 0.07,
        radius: 46,
        strength: 0.85,
        ringSec: 0.52,
        chroma: 0.16,
        rim: 0.2,
        rimColor: [0.95, 0.26, 0.62],
        maxScreen: 0.95,
      },
    );
  }

  return out;
};
