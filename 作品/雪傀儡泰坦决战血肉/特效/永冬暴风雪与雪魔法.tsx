// 永冬暴风雪领域 + 雪傀儡泰坦六大方块化雪冰魔法 + 动态光与冲击扭曲纯函数：
// 对标《古城重做》特效管线（GlowQuads / DustPuffs / WindConeFx / FxLightPool / ShockDistortion）
// 与 WinterElegy 建筑级宏观体素量级（上千精细体素雪冰块 + 贴合真实雪原起伏地形 groundSceneZ）。
// 严格确定性纯函数（纯种子与传入时间，零原生随机/系统时钟/帧号钩子），全量 InstancedMesh + 类构造 Glow/Puff 保 V8 稳定与 4K60 高速渲染。
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp, clamp01, easeOutCubic, easeOutQuad, lerp, mod, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { Glow } from '@库/特效/光片项.ts';
import { hexRgb, type Rgb } from '@库/特效/命中火花状态.ts';
import { DustPuffs, Puff, dustColumn, dustRing } from '@库/特效/烟尘团.tsx';
import { WindConeFx, type SpeedDashSpec } from '@库/特效/高速观感.tsx';
import type { FxLight } from '@库/特效/动态光.tsx';
import { START_EPS, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { vAdd, vBasis, vMad, vNorm, vScale, vSub } from '@库/特效/向量.ts';
import type {
  AvalancheTideProps,
  BlizzardDomainProps,
  BlizzardGolemLegionProps,
  BlizzardVortexProps,
  GlacialIceSpearHaloProps,
  ImpaledBossIceSpearsProps,
  PermafrostSlamSpikesProps,
  TitanSnowballBarrageProps,
} from '../画面/演出契约.ts';
import { groundSceneZ } from '../场景/雪原血肉坐标.ts';
import { getBlockMaterial } from '../画面/贴图集.ts';
import { ReinforcedSnowGolem } from '../实体/雪傀儡.tsx';

// 模块共享临时对象与单位体素盒（绝不 dispose 模块共享几何体）
const dummy = new THREE.Object3D();
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

// 极寒雪冰配色常量（sRGB 0~1）
const RGB_WHITE: Rgb = hexRgb('#f4fdff');
const RGB_ICE_BRIGHT: Rgb = hexRgb('#a8f2ff');
const RGB_ICE_CYAN: Rgb = hexRgb('#52d2ff');
const RGB_ICE_DEEP: Rgb = hexRgb('#2494f2');
const RGB_SNOW_MIST: Rgb = [0.87, 0.94, 1.0];
const RGB_SNOW_MIST_END: Rgb = [0.7, 0.84, 0.97];
const RGB_FROST_DUST: Rgb = [0.82, 0.92, 0.99];

/** 真实地形贴地查询：落入 雪原血肉-1207 高程网时返回精确地表 Z，越界时安全回落 fallbackZ */
const terrainZ = (sx: number, sy: number, fallbackZ: number): number => {
  const gz = -sy;
  if (sx >= 680 && sx <= 960 && gz >= 460 && gz <= 660) {
    return groundSceneZ(sx, sy);
  }
  return fallbackZ;
};

const hideInstance = (mesh: THREE.InstancedMesh, index: number) => {
  dummy.position.set(0, 0, -9999);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(0.0001, 0.0001, 0.0001);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
};

// =========================================================================
// 公共干雷脉冲解析（BlizzardDomain 画面渲染与 snowFxLights 照明共用，100% 位置与时序同步）
// =========================================================================
type LightningPulse = {
  id: number;
  age: number;
  flash: number;
  x: number;
  y: number;
  groundZ: number;
  topZ: number;
};

const LIGHTNING_DUR = 0.36;

const resolveLightningPulses = (
  sec: number,
  center: V3,
  stormSky: boolean,
  intensity: number,
  lightningTimes?: readonly number[],
): LightningPulse[] => {
  if (!stormSky && (!lightningTimes || lightningTimes.length === 0)) return [];
  const k = clamp(intensity, 0, 1.3);
  const triggers: { id: number; t0: number }[] = [];

  if (lightningTimes && lightningTimes.length > 0) {
    for (let i = 0; i < lightningTimes.length; i++) {
      const t0 = lightningTimes[i]!;
      if (sec >= t0 - START_EPS && sec < t0 + LIGHTNING_DUR) {
        triggers.push({ id: i + 1, t0 });
      }
    }
  } else if (stormSky && k > 0.68) {
    // 未显式指定时刻表时，在暴风雪高潮期以 2.35 秒确定性间隔劈下极寒干雷
    const period = 2.35;
    const slot = Math.floor(sec / period);
    const slotRng = mulberry32((slot * 4999 + 713) >>> 0);
    const t0 = slot * period + 0.15 + slotRng() * 0.55;
    if (sec >= t0 - START_EPS && sec < t0 + LIGHTNING_DUR) {
      triggers.push({ id: slot + 100, t0 });
    }
  }

  const out: LightningPulse[] = [];
  for (const tr of triggers) {
    const age = Math.max(0, sec - tr.t0);
    // 真实雷电双闪包络：首击 0.06s 极亮，0.12s 二次回闪，随后衰减为电弧余芒
    const primary = Math.exp(-age / 0.055);
    const restrike = age > 0.095 ? 0.78 * Math.exp(-Math.pow((age - 0.125) / 0.032, 2)) : 0;
    const tail = clamp01(1 - age / LIGHTNING_DUR);
    const flash = clamp01((primary * 0.95 + restrike) * tail * clamp(k, 0.45, 1.2));
    if (flash < 0.03) continue;

    const rng = mulberry32((tr.id * 9187 + 1207) >>> 0);
    const ang = rng() * Math.PI * 2;
    const dist = 16 + rng() * 38;
    const x = center[0] + Math.cos(ang) * dist;
    const y = center[1] + Math.sin(ang) * dist;
    const groundZ = terrainZ(x, y, center[2]);
    out.push({ id: tr.id, age, flash, x, y, groundZ, topZ: groundZ + 88 });
  }
  return out;
};

/** 构造一条多节锯齿干雷主干 + 3 条分叉电弧的 GlowQuads 光片（冰白炽芯 + 宽冰蓝电晕） */
const buildLightningGlows = (pulse: LightningPulse): Glow[] => {
  const out: Glow[] = [];
  const rng = mulberry32((pulse.id * 16381 + 409) >>> 0);
  const segs = 12;
  const pts: V3[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = 云底高空, 1 = 地面落点
    const envelope = Math.sin(u * Math.PI);
    const jitterX = (rng() - 0.5) * 14 * envelope;
    const jitterY = (rng() - 0.5) * 14 * envelope;
    pts.push([pulse.x + jitterX, pulse.y + jitterY, lerp(pulse.topZ, pulse.groundZ, u)]);
  }

  const f = pulse.flash;
  // 主干 12 节锯齿双层光片（粗冰蓝电晕 + 细炽白电芯）
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const taper = lerp(1.35, 0.72, i / segs);
    out.push(new Glow(a, b, 1.55 * taper, RGB_ICE_CYAN, 0.62 * f, 0.3, 0.4));
    out.push(new Glow(a, b, 0.46 * taper, RGB_WHITE, 1.45 * f, 1.0, 0.5));
  }

  // 3 条锯齿分叉电弧（从主干中高段斜向劈出）
  const branchStarts = [2, 5, 7];
  for (let bi = 0; bi < branchStarts.length; bi++) {
    const startIdx = branchStarts[bi]!;
    let cur = pts[startIdx]!;
    const bAng = rng() * Math.PI * 2;
    const subSegs = 4;
    for (let j = 0; j < subSegs; j++) {
      const stepR = 5.5 + rng() * 6.5;
      const next: V3 = [
        cur[0] + Math.cos(bAng + (rng() - 0.5) * 0.9) * stepR,
        cur[1] + Math.sin(bAng + (rng() - 0.5) * 0.9) * stepR,
        cur[2] - (7 + rng() * 6.5),
      ];
      const decay = 1 - j / (subSegs + 1);
      out.push(new Glow(cur, next, 0.85 * decay, RGB_ICE_DEEP, 0.48 * f * decay, 0.25, 0.3));
      out.push(new Glow(cur, next, 0.24 * decay, RGB_ICE_BRIGHT, 1.05 * f * decay, 0.9, 0.4));
      cur = next;
    }
  }

  // 落点白热雷击星芒爆闪
  const hit: V3 = [pulse.x, pulse.y, pulse.groundZ + 1.2];
  out.push(new Glow(hit, undefined, 4.8 * f, RGB_ICE_CYAN, 0.65 * f, 0.45, 0.8));
  out.push(new Glow(hit, undefined, 1.9 * f, RGB_WHITE, 1.4 * f, 1.0, 0.9));
  for (let r = 0; r < 6; r++) {
    const ra = (r / 6) * Math.PI * 2 + pulse.id;
    const len = (5 + (r % 2) * 4.5) * f;
    out.push(new Glow(hit, [hit[0] + Math.cos(ra) * len, hit[1] + Math.sin(ra) * len, hit[2] + (1.5 + (r % 3)) * f], 0.28, RGB_WHITE, 0.95 * f, 0.95, 0.6));
  }
  return out;
};

// =========================================================================
// 一、领域被动：永冬暴风雪天气锁定（BlizzardDomain）
// =========================================================================
type BlizzardFlakeSeed = {
  layer: 0 | 1 | 2; // 0=前景虚掠, 1=中景旋转雪粒, 2=远景狂啸雪幕
  x0: number;
  y0: number;
  z0: number;
  spanXY: number;
  spanZ: number;
  zBase: number;
  speed: number;
  size: number;
  streak: number;
  phase: number;
  spin: number;
};

const buildFlakePool = (count: number, seedBase: number): BlizzardFlakeSeed[] => {
  const rng = mulberry32(seedBase);
  const out: BlizzardFlakeSeed[] = [];
  for (let i = 0; i < count; i++) {
    const f = i / count;
    // 更紧凑密集的三层雪暴幕（前景 22% 高速斜掠细雪 + 中景 56% 密实狂雪 + 远景 22% 遮天雪幕）
    const layer: 0 | 1 | 2 = f < 0.22 ? 0 : f < 0.78 ? 1 : 2;
    const spanXY = layer === 0 ? 58 : layer === 1 ? 116 : 184;
    const spanZ = layer === 0 ? 32 : layer === 1 ? 76 : 112;
    const zBase = layer === 0 ? -4 : layer === 1 ? -10 : -14;
    out.push({
      layer,
      x0: (rng() - 0.5) * spanXY,
      y0: (rng() - 0.5) * spanXY,
      z0: rng() * spanZ,
      spanXY,
      spanZ,
      zBase,
      // 人眼 60fps 顺滑可追踪的狂风雪速（10–22 格/秒，每帧只移动十几到几十像素，彻底杜绝每帧瞬移几百像素造成的电视雪花频闪！）
      speed: layer === 0 ? 15 + rng() * 7 : layer === 1 ? 12 + rng() * 7 : 10 + rng() * 6,
      // 柔和饱满的暴雪微粒尺寸，配合 depthWrite: false 绝不触发漫画黑描边，也不拉成高频刺眼白针
      size: layer === 0 ? 0.068 + rng() * 0.05 : layer === 1 ? 0.1 + rng() * 0.1 : 0.18 + rng() * 0.18,
      streak: layer === 0 ? 1.8 + rng() * 1.2 : layer === 1 ? 1.2 + rng() * 0.9 : 1.1 + rng() * 0.7,
      phase: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 3.2,
    });
  }
  return out;
};

// 三层景深共 8000 颗高密度狂啸雪暴（6400 纯白雪粒 + 1600 冰蓝晶雪，彻底做出低能见度暴风雪压迫感！）
const WHITE_FLAKES = buildFlakePool(6400, 88001207);
const BLUE_FLAKES = buildFlakePool(1600, 88009913);

type CloudRingSeed = {
  ring: 0 | 1 | 2;
  ang: number;
  r: number;
  zOff: number;
  sx: number;
  sy: number;
  sz: number;
  speed: number;
  wobble: number;
};

// 苍穹 3 层巨型旋转暗蓝风暴云涡（360 块阶梯体素风暴云）
const STORM_CLOUDS: readonly CloudRingSeed[] = (() => {
  const rng = mulberry32(6100421);
  return Array.from({ length: 360 }, (_, i) => {
    const ring: 0 | 1 | 2 = i < 100 ? 0 : i < 230 ? 1 : 2;
    const r = ring === 0 ? 12 + rng() * 24 : ring === 1 ? 32 + rng() * 38 : 66 + rng() * 54;
    const zOff = ring === 0 ? 58 + rng() * 14 : ring === 1 ? 68 + rng() * 18 : 78 + rng() * 22;
    return {
      ring,
      ang: rng() * Math.PI * 2,
      r,
      zOff,
      sx: (ring === 0 ? 6 : ring === 1 ? 10 : 14) + rng() * 9,
      sy: (ring === 0 ? 6 : ring === 1 ? 10 : 14) + rng() * 9,
      sz: 3.0 + rng() * 4.8,
      speed: (ring === 0 ? 0.85 : ring === 1 ? 0.5 : 0.28) + rng() * 0.28,
      wobble: rng() * Math.PI * 2,
    };
  });
})();

type CollapseChunkSeed = {
  ang: number;
  r: number;
  zStart: number;
  delay: number;
  size: number;
  rotSpeed: number;
  matKind: 0 | 1 | 2; // 0=snow, 1=packedIce, 2=blueIce
};

// 终战天穹坍塌倾泻而下的 420 块巨型体素雪块洪流
const COLLAPSE_CHUNKS: readonly CollapseChunkSeed[] = (() => {
  const rng = mulberry32(9900771);
  return Array.from({ length: 420 }, (_, i) => ({
    ang: rng() * Math.PI * 2,
    r: Math.sqrt(rng()) * 68,
    zStart: 62 + rng() * 58,
    delay: rng() * 0.42,
    size: 2.0 + rng() * 3.8,
    rotSpeed: (rng() - 0.5) * 6,
    matKind: (i % 10 < 6 ? 0 : i % 10 < 8 ? 1 : 2) as 0 | 1 | 2,
  }));
})();

type GroundMistSlot = {
  period: number;
  phase: number;
  wxBase: number;
  wyBase: number;
  r0: number;
  r1: number;
  speed: number;
  alpha: number;
  tex: number;
};

// 140 团高密度贴地与中空席卷白毛风雪雾循环槽（稳步翻涌的厚实暴雪雾幕，靠连续体积雾而非高频刺眼白线撑起低能见度！）
const GROUND_MIST_SLOTS: readonly (GroundMistSlot & { zLift: number })[] = (() => {
  const rng = mulberry32(310077);
  return Array.from({ length: 140 }, (_, i) => ({
    period: 3.4 + rng() * 2.0,
    phase: rng() * 5.2,
    wxBase: rng() * 1200,
    wyBase: rng() * 1200,
    r0: 4.0 + rng() * 3.6,
    r1: 11.2 + rng() * 7.8,
    speed: 9 + rng() * 7,
    alpha: i < 75 ? 0.36 + rng() * 0.18 : 0.28 + rng() * 0.16,
    tex: i % 4,
    // 前 75 团贴地狂卷白毛风，后 65 团横扫中空（+8~+42 格），在泰坦、巨山与镜头之间拉开厚重雪雾层次！
    zLift: i < 75 ? 1.0 + rng() * 4.5 : 8.0 + rng() * 34.0,
  }));
})();

export const BlizzardDomain: React.FC<BlizzardDomainProps> = ({
  simSec,
  intensity,
  center,
  stormSky = false,
  skyCollapse = 0,
  avoidCam,
  lightningTimes,
}) => {
  const k = clamp(intensity, 0, 1.35);
  const collapse = clamp01(skyCollapse);
  const whiteRef = useRef<THREE.InstancedMesh>(null);
  const blueRef = useRef<THREE.InstancedMesh>(null);
  const cloudOuterRef = useRef<THREE.InstancedMesh>(null);
  const cloudInnerRef = useRef<THREE.InstancedMesh>(null);
  const collapseSnowRef = useRef<THREE.InstancedMesh>(null);
  const collapsePackedRef = useRef<THREE.InstancedMesh>(null);
  const collapseBlueRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(() => {
    // depthWrite: false 是核心！确保 8000 颗暴雪微粒绝不写入深度图、绝不被漫画黑描边框成黑边白纸片，
    // 呈现真正漫天飞舞、半透明柔纱般的极寒暴风雪！
    const whiteFlake = new THREE.MeshBasicMaterial({
      color: '#f5fcff',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      toneMapped: false,
    });
    const blueFlake = new THREE.MeshBasicMaterial({
      color: '#9cecff',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      toneMapped: false,
    });
    return {
      whiteFlake,
      blueFlake,
      cloudOuter: getBlockMaterial('powderSnow', { color: '#587da6', emissive: '#1c3b61', emissiveIntensity: 0.36, roughness: 0.92 }),
      cloudInner: getBlockMaterial('packedIce', { color: '#9cd6f8', emissive: '#357ab5', emissiveIntensity: 0.45, roughness: 0.6 }),
      collapseSnow: getBlockMaterial('snow', { color: '#f6fcff', emissive: '#b8e8ff', emissiveIntensity: 0.32 }),
      collapsePacked: getBlockMaterial('packedIce', { color: '#c4ecff', emissive: '#42b8ff', emissiveIntensity: 0.42 }),
      collapseBlue: getBlockMaterial('blueIce', { color: '#90e4ff', emissive: '#2caeff', emissiveIntensity: 0.72 }),
    };
  }, []);

  useEffect(
    () => () => {
      mats.whiteFlake.dispose();
      mats.blueFlake.dispose();
    },
    [mats],
  );

  // 更新 2560 颗三层景深斜飞雪暴（严格 3.8 格球面避让镜头！）
  useLayoutEffect(() => {
    const updatePool = (mesh: THREE.InstancedMesh | null, pool: readonly BlizzardFlakeSeed[]) => {
      if (!mesh) return;
      const activeCount = Math.floor(pool.length * clamp01(k));
      const windSpeedMult = lerp(0.16, 1.15, clamp01(k));
      const stretchMult = lerp(0.25, 1.0, clamp01(k));
      const camX = avoidCam ? avoidCam[0] : 1e9;
      const camY = avoidCam ? avoidCam[1] : 1e9;
      const camZ = avoidCam ? avoidCam[2] : 1e9;

      for (let i = 0; i < pool.length; i++) {
        if (i >= activeCount) {
          hideInstance(mesh, i);
          continue;
        }
        const f = pool[i]!;
        const sp = f.speed * windSpeedMult;
        // 主风向朝东 +X（吹向血肉巨山），略偏 -Y 并急斜下坠，辅以正弦湍流扰动
        const swayY = Math.sin(simSec * 2.1 + f.phase) * (f.layer === 0 ? 1.2 : 2.8) * stretchMult;
        const x = mod(f.x0 + simSec * sp * 1.18, f.spanXY) - f.spanXY * 0.5 + center[0];
        const y = mod(f.y0 - simSec * sp * 0.34 + swayY, f.spanXY) - f.spanXY * 0.5 + center[1];
        const z = mod(f.z0 - simSec * sp * 0.62, f.spanZ) + f.zBase + center[2];

        const camDist = avoidCam ? Math.hypot(x - camX, y - camY, z - camZ) : 999;
        if (camDist < 8.5) {
          hideInstance(mesh, i);
          continue;
        }
        const nearScale = avoidCam ? smoothstep(8.5, 16.5, camDist) : 1;
        const sc = f.size * nearScale;
        dummy.position.set(x, y, z);
        if (f.layer === 1) {
          // 中景旋转像素雪粒
          dummy.rotation.set(simSec * f.spin + f.phase, -0.48 * stretchMult + simSec * f.spin * 0.5, 0.24);
          dummy.scale.set(sc * (1 + f.streak * 0.55 * stretchMult), sc, sc);
        } else {
          // 前景高速虚掠雪片 & 远景斜飞雪幕
          dummy.rotation.set(0.18, -0.52 * stretchMult, -0.26);
          dummy.scale.set(sc * (1 + f.streak * stretchMult), sc, sc * 0.9);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    updatePool(whiteRef.current, WHITE_FLAKES);
    updatePool(blueRef.current, BLUE_FLAKES);
  }, [simSec, k, center[0], center[1], center[2], avoidCam?.[0], avoidCam?.[1], avoidCam?.[2]]);

  // 更新苍穹 3 层巨型旋转风暴云涡（外/中层暗蓝风暴云 + 内环高速冰白云眼）
  useLayoutEffect(() => {
    const outer = cloudOuterRef.current;
    const inner = cloudInnerRef.current;
    if (!outer || !inner) return;
    const showCloud = stormSky ? clamp01(k) : 0;

    for (let i = 0; i < STORM_CLOUDS.length; i++) {
      const c = STORM_CLOUDS[i]!;
      if (showCloud <= 0.01) {
        hideInstance(outer, i);
        hideInstance(inner, i);
        continue;
      }
      const ang = c.ang + simSec * c.speed * (1 + collapse * 1.4);
      const r = c.r * lerp(1, 0.52, easeOutQuad(collapse));
      // 保持风暴云涡高悬天穹，绝不砸落到前景镜头前遮挡被雪活埋的三峰巨山，并在坍塌中后段平滑消散
      const z = center[2] + c.zOff - collapse * (16 + c.ring * 4) + Math.sin(simSec * 1.6 + c.wobble) * 1.8;
      dummy.position.set(center[0] + Math.cos(ang) * r, center[1] + Math.sin(ang) * r, z);
      dummy.rotation.set(collapse * 0.4, collapse * 0.3, ang);
      const fadeOut = clamp01(1 - smoothstep(0.45, 0.88, collapse));
      dummy.scale.set(c.sx * showCloud * fadeOut, c.sy * showCloud * fadeOut, c.sz * showCloud * fadeOut);
      dummy.updateMatrix();
      if (c.ring === 0) {
        inner.setMatrixAt(i, dummy.matrix);
        hideInstance(outer, i);
      } else {
        outer.setMatrixAt(i, dummy.matrix);
        hideInstance(inner, i);
      }
    }
    outer.instanceMatrix.needsUpdate = true;
    inner.instanceMatrix.needsUpdate = true;
  }, [simSec, k, stormSky, collapse, center[0], center[1], center[2]]);

  // 更新 skyCollapse 0→1 时铺天盖地倾泻坍塌的 420 块巨型体素雪块洪流
  useLayoutEffect(() => {
    const mSnow = collapseSnowRef.current;
    const mPacked = collapsePackedRef.current;
    const mBlue = collapseBlueRef.current;
    if (!mSnow || !mPacked || !mBlue) return;
    const camX = avoidCam ? avoidCam[0] : 1e9;
    const camY = avoidCam ? avoidCam[1] : 1e9;
    const camZ = avoidCam ? avoidCam[2] : 1e9;

    for (let i = 0; i < COLLAPSE_CHUNKS.length; i++) {
      const c = COLLAPSE_CHUNKS[i]!;
      const u = clamp01((collapse - c.delay) / Math.max(0.18, 1 - c.delay));
      if (collapse <= 0.01 || collapse >= 0.96 || u <= 0.005) {
        hideInstance(mSnow, i);
        hideInstance(mPacked, i);
        hideInstance(mBlue, i);
        continue;
      }
      const fallU = u * u;
      const swirlAng = c.ang + (1 - u) * 1.8 + simSec * 0.7;
      const r = c.r * lerp(1.05, 0.5, fallU);
      const x = center[0] + Math.cos(swirlAng) * r;
      const y = center[1] + Math.sin(swirlAng) * r;
      const gZ = terrainZ(x, y, center[2]);
      const z = lerp(center[2] + c.zStart, gZ + 1.5, fallU);
      const camDist = avoidCam ? Math.hypot(x - camX, y - camY, z - camZ) : 999;
      if (camDist < 22) {
        hideInstance(mSnow, i);
        hideInstance(mPacked, i);
        hideInstance(mBlue, i);
        continue;
      }
      const sc = c.size * smoothstep(0, 0.14, u) * (1 - smoothstep(0.75, 0.96, collapse)) * smoothstep(22, 34, camDist);

      dummy.position.set(x, y, z);
      dummy.rotation.set(simSec * c.rotSpeed + i, simSec * c.rotSpeed * 0.7, swirlAng);
      dummy.scale.set(sc, sc * (c.matKind === 2 ? 0.85 : 1), sc * (c.matKind === 2 ? 1.55 : 1.05));
      dummy.updateMatrix();

      if (c.matKind === 0) {
        mSnow.setMatrixAt(i, dummy.matrix);
        hideInstance(mPacked, i);
        hideInstance(mBlue, i);
      } else if (c.matKind === 1) {
        mPacked.setMatrixAt(i, dummy.matrix);
        hideInstance(mSnow, i);
        hideInstance(mBlue, i);
      } else {
        mBlue.setMatrixAt(i, dummy.matrix);
        hideInstance(mSnow, i);
        hideInstance(mPacked, i);
      }
    }
    mSnow.instanceMatrix.needsUpdate = true;
    mPacked.instanceMatrix.needsUpdate = true;
    mBlue.instanceMatrix.needsUpdate = true;
  }, [collapse, simSec, center[0], center[1], center[2]]);

  // 贴地翻滚白毛风雪雾（古城级 DustPuffs，64 团周期确定性紧贴真实地形；锚定 32 格世界网格确保生命周期内零瞬移）
  const mistStrength = smoothstep(0.35, 0.85, k);
  const mistAnchorX = Math.round(center[0] / 32) * 32;
  const mistAnchorY = Math.round(center[1] / 32) * 32;
  const mistAnchorZ = Math.round(center[2] / 8) * 8;
  const groundMistPuffs = useMemo(() => {
    if (mistStrength <= 0.01) return [];
    const span = 144;
    const out: Puff[] = [];
    for (let i = 0; i < GROUND_MIST_SLOTS.length; i++) {
      const sl = GROUND_MIST_SLOTS[i]!;
      const cycle = Math.floor((simSec + sl.phase) / sl.period);
      const birthSec = cycle * sl.period - sl.phase;
      const rng = mulberry32(((i * 977 + cycle * 131 + 5501) >>> 0) + 1);
      // 相对量化世界锚点包裹，保证任意连续帧与跳帧均 100% 连续无跳变，且随 simSec 精确冻结
      const wx = sl.wxBase + rng() * span;
      const wy = sl.wyBase + rng() * span;
      const px = mistAnchorX + mod(wx - mistAnchorX + span * 0.5, span) - span * 0.5 - sl.speed * 0.65;
      const py = mistAnchorY + mod(wy - mistAnchorY + span * 0.5, span) - span * 0.5 + sl.speed * 0.18;
      const gz = terrainZ(px, py, mistAnchorZ);
      out.push(
        new Puff({
          sec: birthSec,
          p: [px, py, gz + sl.zLift],
          v: [sl.speed * 1.24, -sl.speed * 0.34, 1.0 + rng() * 1.6],
          drag: 0.26,
          rise: 0.25,
          r0: sl.r0 * (0.75 + 0.45 * mistStrength),
          r1: sl.r1 * (0.8 + 0.5 * mistStrength),
          grow: sl.period * 0.45,
          life: sl.period * 0.96,
          alpha: sl.alpha * mistStrength,
          fadeIn: 0.38,
          fadeOut: 0.42,
          color: RGB_SNOW_MIST,
          colorEnd: RGB_SNOW_MIST_END,
          angle: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 1.1,
          tex: sl.tex,
          floor: gz - 0.5,
          stretch: 0.22,
        }),
      );
    }
    return out;
  }, [mistStrength, simSec, mistAnchorX, mistAnchorY, mistAnchorZ]);

  // 冰蓝狂风气流流线 + 天穹坍塌俯冲光丝 + 真实分支锯齿干雷闪电（统一走 GlowQuads 一次批画）
  const domainGlows = useMemo(() => {
    const out: Glow[] = [];
    const gustStrength = smoothstep(0.28, 0.92, k);
    if (gustStrength > 0.01) {
      // 64 道柔和低速斜飘雪风气流丝（16–28 格/秒，丝滑掠过绝不造成 60fps 激光条狂闪）
      const gustCount = 64;
      const rng = mulberry32(441122);
      for (let i = 0; i < gustCount; i++) {
        const span = i < 36 ? 96 : 155;
        const speed = (i < 36 ? 16 : 20) + rng() * 8;
        const x0 = (rng() - 0.5) * span;
        const y0 = (rng() - 0.5) * span;
        const zOff = i < 36 ? 2.5 + rng() * 22 : 20 + rng() * 56;
        const len = (6.0 + rng() * 8.5) * (0.7 + 0.45 * gustStrength);
        const phase = rng() * Math.PI * 2;

        const hx = mod(x0 + simSec * speed * 1.15, span) - span * 0.5 + center[0];
        const hy = mod(y0 - simSec * speed * 0.32 + Math.sin(simSec * 1.5 + phase) * 2.0, span) - span * 0.5 + center[1];
        const gz = terrainZ(hx, hy, center[2]);
        const hz = i < 36 ? gz + zOff : center[2] + zOff;
        const a: V3 = [hx - len * 0.92, hy + len * 0.28, hz + len * 0.34];
        const b: V3 = [hx, hy, hz];
        const col = i % 3 === 0 ? RGB_WHITE : i % 2 === 0 ? RGB_ICE_BRIGHT : RGB_ICE_CYAN;
        out.push(new Glow(a, b, (i < 36 ? 0.16 : 0.24) * gustStrength, col, (0.13 + 0.09 * (i % 2)) * gustStrength, 0.18, 0.2));
      }
    }

    // 天穹坍塌俯冲雪暴光束（仅坍塌进行中可见，平息后彻底归零绝不残留竖直光柱）
    if (collapse > 0.04 && collapse < 0.96) {
      const rng = mulberry32(776611);
      const streakCount = 72;
      const collapseEnv = smoothstep(0.04, 0.22, collapse) * (1 - smoothstep(0.76, 0.96, collapse));
      for (let i = 0; i < streakCount; i++) {
        const ang = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * 62 * lerp(1.05, 0.52, collapse);
        const phase = rng();
        const u = mod(collapse * 2.4 + phase, 1);
        const x = center[0] + Math.cos(ang) * r;
        const y = center[1] + Math.sin(ang) * r;
        const gz = terrainZ(x, y, center[2]);
        const zHead = lerp(center[2] + 95, gz, u);
        const zTail = zHead + 10 + rng() * 14;
        const alpha = Math.sin(u * Math.PI) * 0.62 * collapseEnv;
        if (alpha > 0.02) {
          out.push(new Glow([x, y, zTail], [x, y, zHead], 0.3, i % 2 === 0 ? RGB_WHITE : RGB_ICE_BRIGHT, alpha, 0.65, 0.3));
        }
      }
    }

    // 真实多节锯齿分支干雷闪电
    const pulses = resolveLightningPulses(simSec, center, stormSky, k, lightningTimes);
    for (const p of pulses) {
      out.push(...buildLightningGlows(p));
    }
    return out;
  }, [simSec, k, stormSky, collapse, center[0], center[1], center[2], lightningTimes]);

  return (
    <group>
      <instancedMesh ref={whiteRef} args={[UNIT_BOX, mats.whiteFlake, WHITE_FLAKES.length]} frustumCulled={false} />
      <instancedMesh ref={blueRef} args={[UNIT_BOX, mats.blueFlake, BLUE_FLAKES.length]} frustumCulled={false} />
      <instancedMesh ref={cloudOuterRef} args={[UNIT_BOX, mats.cloudOuter, STORM_CLOUDS.length]} frustumCulled={false} />
      <instancedMesh ref={cloudInnerRef} args={[UNIT_BOX, mats.cloudInner, STORM_CLOUDS.length]} frustumCulled={false} />
      <instancedMesh ref={collapseSnowRef} args={[UNIT_BOX, mats.collapseSnow, COLLAPSE_CHUNKS.length]} frustumCulled={false} />
      <instancedMesh ref={collapsePackedRef} args={[UNIT_BOX, mats.collapsePacked, COLLAPSE_CHUNKS.length]} frustumCulled={false} />
      <instancedMesh ref={collapseBlueRef} args={[UNIT_BOX, mats.collapseBlue, COLLAPSE_CHUNKS.length]} frustumCulled={false} />
      {groundMistPuffs.length > 0 && <DustPuffs puffs={groundMistPuffs} sec={simSec} renderOrder={18} />}
      {domainGlows.length > 0 && <GlowQuads items={domainGlows} nearFade={[9.5, 19.0]} renderOrder={32} />}
    </group>
  );
};

// =========================================================================
// 二、技能 1：暴雪塑军 · 14 只强化雪傀儡冲锋阵列（BlizzardGolemLegion）
// =========================================================================
type LegionUnit = {
  x0: number;
  y0: number;
  delay: number;
  speed: number;
  phase: number;
  fireOffset: number;
};

const LEGION_COUNT = 14;
const VOLLEY_SLOTS_PER_UNIT = 4;
const SWIRL_PER_UNIT = 10;

export const BlizzardGolemLegion: React.FC<BlizzardGolemLegionProps> = ({
  originX,
  centerY,
  localSec,
  facingYaw = -90,
}) => {
  const snowballRef = useRef<THREE.InstancedMesh>(null);
  const swirlRef = useRef<THREE.InstancedMesh>(null);

  // 14 只强化雪傀儡三排楔形突击阵（面向 +X 冲锋，横向展开 ±24 格）
  const units: readonly LegionUnit[] = useMemo(() => {
    const rng = mulberry32(66118821);
    const out: LegionUnit[] = [];
    // 3 排布局：前排 5 只、中排 5 只、后排 4 只，呈前凸弧形突击锋线
    const rows = [
      { count: 5, xOff: 4.5, ySpread: 20 },
      { count: 5, xOff: -1.5, ySpread: 24 },
      { count: 4, xOff: -7.5, ySpread: 18 },
    ];
    let idx = 0;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r]!;
      for (let c = 0; c < row.count; c++) {
        const frac = row.count > 1 ? c / (row.count - 1) - 0.5 : 0;
        const arcForward = (0.25 - frac * frac) * 7.5;
        out.push({
          x0: originX + row.xOff + arcForward + (rng() - 0.5) * 1.8,
          y0: centerY + frac * row.ySpread * 2 + (rng() - 0.5) * 1.6,
          delay: r * 0.14 + Math.abs(frac) * 0.24 + (idx % 3) * 0.04,
          speed: 5.4 + rng() * 2.4,
          phase: rng() * Math.PI * 2,
          fireOffset: rng() * 0.55,
        });
        idx++;
      }
    }
    return out;
  }, [originX, centerY]);

  const mats = useMemo(
    () => ({
      snowball: getBlockMaterial('snow', { color: '#ffffff', emissive: '#a4eeff', emissiveIntensity: 0.65 }),
      swirlIce: getBlockMaterial('blueIce', { color: '#b4f2ff', emissive: '#48caff', emissiveIntensity: 0.85 }),
    }),
    [],
  );

  // 降临瞬间脚底寒霜尘浪出生表（整段只算一次，DustPuffs 自动按 localSec 采样）
  const spawnPuffs = useMemo(() => {
    const pOut: Puff[] = [];
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      const gz0 = terrainZ(u.x0, u.y0, 62);
      pOut.push(
        ...dustRing({
          sec: u.delay + 0.06,
          at: [u.x0, u.y0, gz0 + 0.2],
          radius: 3.6,
          height: 1.4,
          count: 8,
          color: RGB_FROST_DUST,
          floor: gz0,
          seed: 7100 + i * 37,
        }),
      );
    }
    return pOut;
  }, [units]);

  // 降临霜阵光柱、滚动连射雪球冰白尾迹与命中微火花（单批 GlowQuads）
  const glows = useMemo(() => {
    const gOut: Glow[] = [];
    if (localSec < 0) return gOut;

    const volleyPeriod = 0.55;
    const flight = 0.72;
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      const t = localSec - u.delay;
      if (t < 0) continue;

      const gz0 = terrainZ(u.x0, u.y0, 62);
      // 1. 降临霜阵光柱 + 脚底六角冰环（0 ~ 0.65s）
      if (t < 0.65) {
        const pillarK = Math.sin((t / 0.65) * Math.PI);
        const ringR = lerp(0.8, 2.6, easeOutCubic(clamp01(t / 0.45)));
        const segs = 6;
        for (let s = 0; s < segs; s++) {
          const a0 = (s / segs) * Math.PI * 2 + t * 2.4;
          const a1 = ((s + 1) / segs) * Math.PI * 2 + t * 2.4;
          gOut.push(
            new Glow(
              [u.x0 + Math.cos(a0) * ringR, u.y0 + Math.sin(a0) * ringR, gz0 + 0.25],
              [u.x0 + Math.cos(a1) * ringR, u.y0 + Math.sin(a1) * ringR, gz0 + 0.25],
              0.16,
              RGB_ICE_CYAN,
              0.9 * pillarK,
              0.7,
              0.15,
            ),
          );
        }
        // 冲天塑形冰蓝光柱
        const pillarH = lerp(2, 13, easeOutCubic(clamp01(t / 0.35)));
        gOut.push(new Glow([u.x0, u.y0, gz0 + 0.2], [u.x0, u.y0, gz0 + pillarH], 0.72 * pillarK, RGB_ICE_BRIGHT, 0.75 * pillarK, 0.75, 0.2));
        gOut.push(new Glow([u.x0, u.y0, gz0 + 0.2], [u.x0, u.y0, gz0 + pillarH * 1.25], 0.26 * pillarK, RGB_WHITE, 1.15 * pillarK, 1.0, 0.25));
      }

      // 2. 成型后冲锋滚动连射密集雪球尾迹（任意长镜头均持续齐射不哑火）
      const moveT = t - 0.56;
      if (moveT > 0.05) {
        const latestSlot = Math.floor((moveT - u.fireOffset) / volleyPeriod);
        const startSlot = Math.max(0, latestSlot - VOLLEY_SLOTS_PER_UNIT + 1);
        for (let sIdx = 0; sIdx < VOLLEY_SLOTS_PER_UNIT; sIdx++) {
          const slot = startSlot + sIdx;
          const shotT = moveT - u.fireOffset - slot * volleyPeriod;
          if (shotT < 0 || shotT > flight + 0.16) continue;
          const launchX = u.x0 + Math.max(0, u.fireOffset + slot * volleyPeriod) * u.speed + 1.2;
          const launchZ = terrainZ(launchX, u.y0, 62) + 2.1;
          const reachX = 36 + (slot % 3) * 5;
          const spreadY = ((i % 3) - 1) * 2.2 + Math.sin(slot * 2.1 + i) * 1.4;

          if (shotT <= flight) {
            const fu = shotT / flight;
            const prevU = Math.max(0, (shotT - 0.09) / flight);
            const posAtU = (v: number): V3 => {
              const px = launchX + reachX * v;
              const py = u.y0 + spreadY * v;
              const gz = terrainZ(px, py, launchZ - 2);
              const pz = lerp(launchZ, gz + 4.5, v) + Math.sin(v * Math.PI) * 4.2;
              return [px, py, pz];
            };
            const head = posAtU(fu);
            const tail = posAtU(prevU);
            gOut.push(new Glow(tail, head, 0.22, RGB_ICE_BRIGHT, 0.85, 0.65, 0.15));
            gOut.push(new Glow(tail, head, 0.09, RGB_WHITE, 1.15, 1.0, 0.2));
          } else {
            // 微型雪球撞击炸出冰蓝闪点
            const bt = (shotT - flight) / 0.16;
            const hx = launchX + reachX;
            const hy = u.y0 + spreadY;
            const hz = terrainZ(hx, hy, launchZ) + 4.5;
            gOut.push(new Glow([hx, hy, hz], undefined, 1.3 * (1 - bt), RGB_ICE_BRIGHT, 0.9 * (1 - bt), 0.85, 0.3));
          }
        }
      }
    }
    return gOut;
  }, [units, localSec]);

  // 批量更新 56 发飞行微型雪球与 140 颗塑形螺旋雪屑
  useLayoutEffect(() => {
    const sbMesh = snowballRef.current;
    const swMesh = swirlRef.current;
    if (!sbMesh || !swMesh) return;

    let sbIdx = 0;
    let swIdx = 0;

    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      const t = localSec - u.delay;
      const gz0 = terrainZ(u.x0, u.y0, 62);

      // 塑形阶段（0 ~ 0.65s）螺旋上升的微型雪屑
      for (let k = 0; k < SWIRL_PER_UNIT; k++) {
        if (t >= 0 && t < 0.68) {
          const su = clamp01(t / 0.68);
          const ang = (k / SWIRL_PER_UNIT) * Math.PI * 2 + su * 8.5 + u.phase;
          const r = lerp(2.6, 0.55, su) + (k % 3) * 0.25;
          const z = gz0 + 0.3 + su * 3.8 + (k % 4) * 0.4;
          const sc = (0.28 + (k % 3) * 0.12) * Math.sin(su * Math.PI);
          dummy.position.set(u.x0 + Math.cos(ang) * r, u.y0 + Math.sin(ang) * r, z);
          dummy.rotation.set(ang, su * 6, k);
          dummy.scale.set(sc, sc, sc * 1.4);
          dummy.updateMatrix();
          swMesh.setMatrixAt(swIdx, dummy.matrix);
        } else {
          hideInstance(swMesh, swIdx);
        }
        swIdx++;
      }

      // 冲锋滚动齐射雪球弹幕（向 +X 持续倾泻）
      const moveT = t - 0.56;
      const volleyPeriod = 0.55;
      const latestSlot = Math.floor((moveT - u.fireOffset) / volleyPeriod);
      const startSlot = Math.max(0, latestSlot - VOLLEY_SLOTS_PER_UNIT + 1);
      for (let sIdx = 0; sIdx < VOLLEY_SLOTS_PER_UNIT; sIdx++) {
        const slot = startSlot + sIdx;
        const shotT = moveT - u.fireOffset - slot * volleyPeriod;
        const flight = 0.72;
        if (moveT > 0.05 && shotT >= 0 && shotT <= flight) {
          const fu = shotT / flight;
          const launchX = u.x0 + Math.max(0, u.fireOffset + slot * volleyPeriod) * u.speed + 1.2;
          const launchZ = terrainZ(launchX, u.y0, 62) + 2.1;
          const reachX = 36 + (slot % 3) * 5;
          const spreadY = ((i % 3) - 1) * 2.2 + Math.sin(slot * 2.1 + i) * 1.4;
          const px = launchX + reachX * fu;
          const py = u.y0 + spreadY * fu;
          const gz = terrainZ(px, py, launchZ - 2);
          const pz = lerp(launchZ, gz + 4.5, fu) + Math.sin(fu * Math.PI) * 4.2;

          dummy.position.set(px, py, pz);
          dummy.rotation.set(shotT * 10 + i, shotT * 8, slot);
          dummy.scale.set(0.75, 0.75, 0.75);
          dummy.updateMatrix();
          sbMesh.setMatrixAt(sbIdx, dummy.matrix);
        } else {
          hideInstance(sbMesh, sbIdx);
        }
        sbIdx++;
      }
    }

    sbMesh.instanceMatrix.needsUpdate = true;
    swMesh.instanceMatrix.needsUpdate = true;
  }, [units, localSec]);

  if (localSec < 0) return null;

  return (
    <group>
      {units.map((u, idx) => {
        const t = localSec - u.delay;
        if (t <= 0.08) return null;
        const buildP = clamp01((t - 0.08) / 0.52);
        const moveT = Math.max(0, t - 0.56);
        const curX = u.x0 + moveT * u.speed;
        const curZ = terrainZ(curX, u.y0, 62);
        const waddle = Math.sin(moveT * 10 + u.phase) * 9.5;
        const armRaise = 62 + Math.sin(moveT * 13 + u.phase) * 26;
        return (
          <ReinforcedSnowGolem
            key={`legion-${idx}`}
            loc={[curX, u.y0, curZ]}
            yaw={facingYaw}
            buildProgress={buildP}
            waddleRoll={waddle}
            armRaise={armRaise}
            sec={localSec}
          />
        );
      })}
      <instancedMesh ref={snowballRef} args={[UNIT_BOX, mats.snowball, LEGION_COUNT * VOLLEY_SLOTS_PER_UNIT]} frustumCulled={false} />
      <instancedMesh ref={swirlRef} args={[UNIT_BOX, mats.swirlIce, LEGION_COUNT * SWIRL_PER_UNIT]} frustumCulled={false} />
      {spawnPuffs.length > 0 && <DustPuffs puffs={spawnPuffs} sec={localSec} renderOrder={21} />}
      {glows.length > 0 && <GlowQuads items={glows} nearFade={[2.5, 5.5]} renderOrder={31} />}
    </group>
  );
};

// =========================================================================
// 三、技能 2：巨型体素雪球连珠炮（TitanSnowballBarrage）
// =========================================================================
type BarrageShot = {
  start: number;
  flight: number;
  startPos: V3;
  endPos: V3;
  arcH: number;
  radius: number;
  spinSeed: number;
};

const TRAIL_BITS_PER_SHOT = 16;
const BOOM_FRAGS_PER_SHOT = 24;

const shotPosAt = (s: BarrageShot, t: number): V3 => {
  const u = clamp01((t - s.start) / s.flight);
  return [
    lerp(s.startPos[0], s.endPos[0], u),
    lerp(s.startPos[1], s.endPos[1], u),
    lerp(s.startPos[2], s.endPos[2], u) + Math.sin(u * Math.PI) * s.arcH,
  ];
};

export const TitanSnowballBarrage: React.FC<TitanSnowballBarrageProps> = ({
  from,
  to,
  localSec,
  count = 12,
}) => {
  const safeCount = clamp(Math.round(count), 1, 16);
  const trailRef = useRef<THREE.InstancedMesh>(null);
  const fragSnowRef = useRef<THREE.InstancedMesh>(null);
  const fragIceRef = useRef<THREE.InstancedMesh>(null);

  const snowMat = getBlockMaterial('snow', { color: '#ffffff', emissive: '#c8f2ff', emissiveIntensity: 0.36 });
  const packedMat = getBlockMaterial('packedIce', { color: '#cef2ff', emissive: '#4cc8ff', emissiveIntensity: 0.52, roughness: 0.34 });
  const iceMat = getBlockMaterial('blueIce', { color: '#9ee8ff', emissive: '#34b8ff', emissiveIntensity: 0.85, roughness: 0.25 });

  const shots: readonly BarrageShot[] = useMemo(() => {
    const rng = mulberry32(44001207);
    const dir = vNorm(vSub(to, from));
    const [side, up] = vBasis(dir);
    return Array.from({ length: safeCount }, (_, i) => {
      const sideStart = (rng() - 0.5) * 14;
      const upStart = (rng() - 0.5) * 10;
      const sideEnd = (rng() - 0.5) * 26;
      const upEnd = (rng() - 0.5) * 20;
      const startPos = vAdd(from, vAdd(vScale(side, sideStart), vScale(up, upStart)));
      const endPos = vAdd(to, vAdd(vScale(side, sideEnd), vScale(up, upEnd)));
      return {
        start: i * 0.22,
        flight: 0.54 + rng() * 0.16,
        startPos,
        endPos,
        arcH: 4.5 + rng() * 5.0,
        radius: 2.3 + rng() * 1.25,
        spinSeed: rng() * 100,
      };
    });
  }, [from[0], from[1], from[2], to[0], to[1], to[2], safeCount]);

  // 为全部巨雪球一次性构造稳定索引的古城级 WindConeFx 破风雪锥（零 Shader 重建）
  const windSpecs: readonly SpeedDashSpec[] = useMemo(
    () =>
      shots.map((s, i) => ({
        t0: s.start,
        t1: s.start + s.flight,
        posAt: (t: number) => shotPosAt(s, t),
        minSpeed: 12,
        fullSpeed: 48,
        style: 'wind' as const,
        cone: { radius: s.radius * 1.28, length: s.radius * 4.2, lead: s.radius * 1.15, rings: 2, opacity: 0.92 },
        streaks: false as const,
        ribbon: { lengthSec: 0.17, width: s.radius * 0.58, opacity: 0.85 },
        intensity: 1.05,
        seed: 5100 + i * 31,
      })),
    [shots],
  );

  // 全部巨雪球命中雪雾尘爆出生表（整段只构建一次，DustPuffs 自动按 localSec 采样）
  const impactPuffs = useMemo(() => {
    const pOut: Puff[] = [];
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]!;
      const hitSec = s.start + s.flight;
      const gz = terrainZ(s.endPos[0], s.endPos[1], s.endPos[2] - 8);
      pOut.push(
        ...dustRing({
          sec: hitSec,
          at: s.endPos,
          radius: s.radius * 4.4,
          height: s.radius * 1.6,
          count: 14,
          color: RGB_SNOW_MIST,
          floor: gz,
          seed: 9300 + i * 53,
        }),
        ...dustColumn({
          sec: hitSec,
          at: s.endPos,
          height: s.radius * 4.8,
          radius: s.radius * 1.8,
          count: 12,
          color: RGB_FROST_DUST,
          floor: gz,
          seed: 9500 + i * 71,
          spreadSec: 0.12,
        }),
      );
    }
    return pOut;
  }, [shots]);

  // 飞行 12 条寒气流线 + 命中白热星芒冲击环（GlowQuads）
  const glows = useMemo(() => {
    const gOut: Glow[] = [];
    if (localSec < 0 || localSec > 6.8) return gOut;

    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]!;
      const dt = localSec - s.start;
      if (dt < 0 || dt > s.flight + 0.85) continue;

      if (dt <= s.flight) {
        // 每颗飞行巨雪球拖出 12 条螺旋交织的冰蓝寒气流线
        const head = shotPosAt(s, localSec);
        const back = shotPosAt(s, Math.max(s.start, localSec - 0.14));
        const flyDir = vNorm(vSub(head, back), [1, 0, 0]);
        const [e1, e2] = vBasis(flyDir);
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2 + dt * 9.5 + s.spinSeed;
          const rHead = s.radius * (0.55 + (k % 3) * 0.26);
          const rTail = rHead * 1.48;
          const lag = 0.09 + (k % 4) * 0.035;
          const tailCenter = shotPosAt(s, Math.max(s.start, localSec - lag));
          const pA = vAdd(tailCenter, vAdd(vScale(e1, Math.cos(ang - 0.65) * rTail), vScale(e2, Math.sin(ang - 0.65) * rTail)));
          const pB = vAdd(head, vAdd(vScale(e1, Math.cos(ang) * rHead), vScale(e2, Math.sin(ang) * rHead)));
          const col = k % 3 === 0 ? RGB_WHITE : k % 2 === 0 ? RGB_ICE_BRIGHT : RGB_ICE_CYAN;
          gOut.push(new Glow(pA, pB, 0.18 + (k % 2) * 0.1, col, 0.78, k % 3 === 0 ? 0.85 : 0.35, 0.25));
        }
      } else {
        // 砸中血肉山体瞬间：白热冰蓝爆闪 + 10 道放射星芒 + 扩张冰环
        const bt = (dt - s.flight) / 0.85;
        const flashK = clamp01(1 - bt * 3.2);
        if (flashK > 0.01) {
          gOut.push(new Glow(s.endPos, undefined, s.radius * 2.2 * (0.7 + 0.5 * (1 - flashK)), RGB_WHITE, 1.55 * flashK, 1.0, 0.9));
          gOut.push(new Glow(s.endPos, undefined, s.radius * 4.4 * (0.8 + 0.4 * bt), RGB_ICE_CYAN, 0.65 * flashK, 0.4, 0.8));
        }
        const rayK = clamp01(1 - bt * 2.1);
        if (rayK > 0.01) {
          const rng = mulberry32(8120 + i * 67);
          const dir = vNorm(vSub(s.startPos, s.endPos), [-1, 0, 0]);
          const [e1, e2] = vBasis(dir);
          for (let r = 0; r < 10; r++) {
            const a = (r / 10) * Math.PI * 2 + rng() * 0.25;
            const reach = s.radius * (3.2 + rng() * 3.4) * easeOutCubic(clamp01(bt * 2.2));
            const outDir = vNorm(vAdd(vScale(dir, 0.35), vAdd(vScale(e1, Math.cos(a)), vScale(e2, Math.sin(a)))));
            gOut.push(
              new Glow(
                vMad(s.endPos, outDir, reach * 0.18),
                vMad(s.endPos, outDir, reach),
                0.28 * rayK,
                r % 2 === 0 ? RGB_WHITE : RGB_ICE_BRIGHT,
                1.15 * rayK,
                0.9,
                0.5,
              ),
            );
          }
        }
        // 冰蓝扩张冲击环
        const ringK = clamp01(1 - bt * 1.45);
        if (ringK > 0.01) {
          gOut.push(new Glow(s.endPos, undefined, s.radius * lerp(1.2, 5.4, easeOutCubic(bt)), RGB_ICE_BRIGHT, 0.75 * ringK, 0.5, 0.6, 'ring'));
        }
      }
    }
    return gOut;
  }, [shots, localSec]);

  // 批量更新尾流旋转雪屑 & 爆炸放射飞溅雪块/蓝冰碎渣
  useLayoutEffect(() => {
    const tMesh = trailRef.current;
    const fsMesh = fragSnowRef.current;
    const fiMesh = fragIceRef.current;
    if (!tMesh || !fsMesh || !fiMesh) return;

    let tIdx = 0;
    let fIdx = 0;

    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]!;
      const dt = localSec - s.start;

      // 飞行尾流雪屑（每颗 16 块）
      for (let k = 0; k < TRAIL_BITS_PER_SHOT; k++) {
        if (dt > 0.02 && dt <= s.flight + 0.15) {
          const lag = (k + 0.5) * 0.018;
          const sampleT = localSec - lag;
          if (sampleT >= s.start && sampleT <= s.start + s.flight) {
            const p = shotPosAt(s, sampleT);
            const ang = k * 1.7 + localSec * 8 + s.spinSeed;
            const spread = s.radius * (0.45 + (k / TRAIL_BITS_PER_SHOT) * 0.85);
            const sc = (0.35 + (k % 3) * 0.22) * (1 - k / TRAIL_BITS_PER_SHOT);
            dummy.position.set(p[0] + Math.cos(ang) * spread * 0.5, p[1] + Math.sin(ang) * spread, p[2] + Math.cos(ang * 1.3) * spread);
            dummy.rotation.set(ang, localSec * 6 + k, k);
            dummy.scale.set(sc, sc, sc);
            dummy.updateMatrix();
            tMesh.setMatrixAt(tIdx, dummy.matrix);
          } else {
            hideInstance(tMesh, tIdx);
          }
        } else {
          hideInstance(tMesh, tIdx);
        }
        tIdx++;
      }

      // 命中爆炸放射雪块 + 蓝冰碎渣（每颗 24 块）
      const rng = mulberry32(9100 + i * 53);
      for (let k = 0; k < BOOM_FRAGS_PER_SHOT; k++) {
        const theta = rng() * Math.PI * 2;
        const elev = (rng() - 0.15) * Math.PI * 0.85;
        const spd = (12 + rng() * 24) * (s.radius / 2.6);
        const baseSz = 0.85 + rng() * 1.55;
        const isIce = k % 3 === 0;
        const spin = 5 + rng() * 8;

        if (dt > s.flight && dt <= s.flight + 0.85) {
          const bt = dt - s.flight;
          const fade = clamp01(1 - bt / 0.85);
          const vx = Math.cos(theta) * Math.cos(elev) * spd;
          const vy = Math.sin(theta) * Math.cos(elev) * spd;
          const vz = Math.sin(elev) * spd + 8;
          // 略往反向（-X 弹回雪原方向）偏出，避免全部钻进山体背面看不见
          const px = s.endPos[0] + vx * bt - 7.5 * bt;
          const py = s.endPos[1] + vy * bt;
          const pz = s.endPos[2] + vz * bt - 18 * bt * bt;
          const sc = baseSz * (0.25 + 0.75 * fade);

          dummy.position.set(px, py, pz);
          dummy.rotation.set(bt * spin + k, bt * spin * 0.7, theta);
          dummy.scale.set(sc, sc * (isIce ? 0.65 : 1), sc * (isIce ? 1.85 : 1));
          dummy.updateMatrix();
          if (isIce) {
            fiMesh.setMatrixAt(fIdx, dummy.matrix);
            hideInstance(fsMesh, fIdx);
          } else {
            fsMesh.setMatrixAt(fIdx, dummy.matrix);
            hideInstance(fiMesh, fIdx);
          }
        } else {
          hideInstance(fsMesh, fIdx);
          hideInstance(fiMesh, fIdx);
        }
        fIdx++;
      }
    }

    tMesh.instanceMatrix.needsUpdate = true;
    fsMesh.instanceMatrix.needsUpdate = true;
    fiMesh.instanceMatrix.needsUpdate = true;
  }, [shots, localSec]);

  if (localSec < 0 || localSec > 6.8) return null;

  return (
    <group>
      {/* 飞行中的巨型多面体素冰棘雪球（每颗核心大雪块 + 三轴阶梯雪壳 + 6 面外凸锐利蓝冰/浮冰尖刺！） */}
      {shots.map((s, idx) => {
        const dt = localSec - s.start;
        if (dt < 0 || dt > s.flight) return null;
        const p = shotPosAt(s, localSec);
        const r = s.radius;
        return (
          <group key={`tsb-${idx}`} position={p} rotation={[dt * 6.8 + s.spinSeed, dt * 5.2, dt * 3.8 + idx]}>
            {/* 多层体素雪球主体 */}
            <mesh material={snowMat} castShadow>
              <boxGeometry args={[r * 1.85, r * 1.85, r * 1.85]} />
            </mesh>
            <mesh material={snowMat}>
              <boxGeometry args={[r * 2.25, r * 1.32, r * 1.32]} />
            </mesh>
            <mesh material={snowMat}>
              <boxGeometry args={[r * 1.32, r * 2.25, r * 1.32]} />
            </mesh>
            <mesh material={snowMat}>
              <boxGeometry args={[r * 1.32, r * 1.32, r * 2.25]} />
            </mesh>
            {/* 6 面外凸双层锐利浮冰/蓝冰棘刺 */}
            <mesh material={packedMat}>
              <boxGeometry args={[r * 3.2, r * 0.92, r * 0.92]} />
            </mesh>
            <mesh material={iceMat}>
              <boxGeometry args={[r * 4.1, r * 0.46, r * 0.46]} />
            </mesh>
            <mesh material={packedMat}>
              <boxGeometry args={[r * 0.92, r * 3.2, r * 0.92]} />
            </mesh>
            <mesh material={iceMat}>
              <boxGeometry args={[r * 0.46, r * 4.1, r * 0.46]} />
            </mesh>
            <mesh material={packedMat}>
              <boxGeometry args={[r * 0.92, r * 0.92, r * 3.2]} />
            </mesh>
            <mesh material={iceMat}>
              <boxGeometry args={[r * 0.46, r * 0.46, r * 4.1]} />
            </mesh>
            {/* 45° 斜交冰棱副刺，增加多面锯齿轮廓 */}
            <mesh rotation={[Math.PI / 4, 0, Math.PI / 4]} material={iceMat}>
              <boxGeometry args={[r * 3.3, r * 0.54, r * 0.54]} />
            </mesh>
            <mesh rotation={[-Math.PI / 4, Math.PI / 4, 0]} material={iceMat}>
              <boxGeometry args={[r * 0.54, r * 3.3, r * 0.54]} />
            </mesh>
          </group>
        );
      })}

      {/* 古城级 3D 破风雪锥 + 双十字动能流光带 */}
      {windSpecs.length > 0 && <WindConeFx specs={windSpecs} sec={localSec} nearFade={[3.0, 6.5]} />}

      <instancedMesh ref={trailRef} args={[UNIT_BOX, snowMat, safeCount * TRAIL_BITS_PER_SHOT]} frustumCulled={false} />
      <instancedMesh ref={fragSnowRef} args={[UNIT_BOX, snowMat, safeCount * BOOM_FRAGS_PER_SHOT]} frustumCulled={false} />
      <instancedMesh ref={fragIceRef} args={[UNIT_BOX, iceMat, safeCount * BOOM_FRAGS_PER_SHOT]} frustumCulled={false} />
      {impactPuffs.length > 0 && <DustPuffs puffs={impactPuffs} sec={localSec} renderOrder={22} />}
      {glows.length > 0 && <GlowQuads items={glows} nearFade={[2.8, 6.0]} renderOrder={32} />}
    </group>
  );
};

// =========================================================================
// 四、技能 3：覆世雪崩巨浪（AvalancheTide，Drop 2 880+ 精细阶梯体素巨浪撞碎血肉墙！）
// =========================================================================
type TideBlockSeed = {
  u: number; // 0=浪尾铺雪, 0.7=陡峭浪壁, 1.0=前倾卷曲弧形雪冠
  v: number; // -0.5 ~ +0.5 横向分布
  layerFrac: number; // 0=贴地底壳, 1=表层浪脊
  sx: number;
  sy: number;
  sz: number;
  jitterX: number;
  jitterZ: number;
  burstDir: V3;
  burstSpd: number;
  matKind: 0 | 1 | 2; // 0=snow, 1=packedIce, 2=blueIce
  phase: number;
};

// 880 块精细阶梯 1×1 ~ 2.5×2.5 体素雪崩巨浪种子
const TIDE_BLOCKS: readonly TideBlockSeed[] = (() => {
  const rng = mulberry32(55221199);
  const out: TideBlockSeed[] = [];
  for (let i = 0; i < 880; i++) {
    // 加权分布：浪壁与前卷浪冠更密实壮观
    const raw = rng();
    const u = Math.pow(raw, 0.76);
    const v = rng() - 0.5;
    const layerFrac = rng();
    const isCrest = u > 0.74;
    const matKind: 0 | 1 | 2 = isCrest
      ? rng() < 0.48
        ? 2
        : rng() < 0.78
          ? 1
          : 0
      : u > 0.45 && rng() < 0.34
        ? 1
        : rng() < 0.1
          ? 2
          : 0;
    const sizeBase = isCrest ? 1.05 + rng() * 1.35 : 1.2 + rng() * 1.45;
    const bAng = (rng() - 0.5) * Math.PI * 1.4;
    const bUp = 0.45 + rng() * 0.95;
    out.push({
      u,
      v,
      layerFrac,
      sx: sizeBase * (matKind === 2 ? 1.35 : 1.0),
      sy: sizeBase * (0.9 + rng() * 0.35),
      sz: sizeBase * (matKind === 2 ? 1.25 : 0.95 + rng() * 0.3),
      jitterX: (rng() - 0.5) * 2.2,
      jitterZ: (rng() - 0.5) * 1.8,
      burstDir: vNorm([Math.cos(bAng) * 0.65, Math.sin(bAng) * 1.15, bUp]),
      burstSpd: 18 + rng() * 34,
      matKind,
      phase: rng() * Math.PI * 2,
    });
  }
  return out;
})();

export const AvalancheTide: React.FC<AvalancheTideProps> = ({
  startX,
  endX,
  centerY,
  progress,
  sec,
  width = 62,
  height = 30,
}) => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const packedRef = useRef<THREE.InstancedMesh>(null);
  const blueRef = useRef<THREE.InstancedMesh>(null);

  const snowMat = getBlockMaterial('snow', { color: '#ffffff', emissive: '#c8eeff', emissiveIntensity: 0.32 });
  const packedMat = getBlockMaterial('packedIce', { color: '#ccefff', emissive: '#48c4ff', emissiveIntensity: 0.48, roughness: 0.34 });
  const blueMat = getBlockMaterial('blueIce', { color: '#9ee8ff', emissive: '#34b8ff', emissiveIntensity: 0.78, roughness: 0.24 });

  const advance = clamp01(progress);
  const burst = Math.max(0, progress - 1);
  const rise = smoothstep(0, 0.22, progress);
  const dirX = Math.sign(endX - startX) || 1;
  const frontX = lerp(startX, endX, advance);

  // 更新 880 块分层雪/浮冰/蓝冰体素雪崩巨浪
  useLayoutEffect(() => {
    const sm = snowRef.current;
    const pm = packedRef.current;
    const bm = blueRef.current;
    if (!sm || !pm || !bm) return;

    const visible = progress > 0.01 && burst < 1.35;
    const fade = clamp01(1 - Math.max(0, burst - 0.25) / 1.1);

    for (let i = 0; i < TIDE_BLOCKS.length; i++) {
      const b = TIDE_BLOCKS[i]!;
      if (!visible) {
        hideInstance(sm, i);
        hideInstance(pm, i);
        hideInstance(bm, i);
        continue;
      }

      // 横向弧形包抄波前（中央凸出、两翼紧卷）
      const py = centerY + b.v * width * (1 + burst * 0.42);
      const wingArch = Math.cos(b.v * Math.PI * 0.92);
      const localH = height * (0.62 + 0.46 * wingArch) * rise;

      // 经典管浪翻卷剖面：u ∈ [0, 0.72] 阶梯爬升，u ∈ [0.72, 1.0] 浪顶大幅向前上方卷曲俯冲！
      const curlU = Math.max(0, (b.u - 0.72) / 0.28);
      const curlForward = Math.sin(curlU * Math.PI * 0.72) * 11.5 * rise;
      const curlDrop = Math.pow(curlU, 1.85) * localH * 0.36;
      const alongOffset = (lerp(-24, 3.5, b.u) + curlForward + wingArch * 4.5 + b.jitterX) * dirX;

      let px = frontX + alongOffset;
      const groundZ = terrainZ(px, py, 64);
      const bodyZ = Math.pow(b.u, 0.72) * localH * (0.45 + 0.55 * b.layerFrac) - curlDrop + b.jitterZ;
      let pz = groundZ + Math.max(0.6, bodyZ) + Math.sin(sec * 9 + b.phase) * 0.55;

      // 撞击血肉墙时海量雪块冰片轰然冲天飞溅！
      let rotX = 0;
      let rotY = curlU * 0.85 * dirX;
      let rotZ = b.v * 0.25;
      if (burst > 0) {
        const bt = burst;
        px += (b.burstDir[0] * b.burstSpd * bt + dirX * bt * 6);
        pz += b.burstDir[2] * b.burstSpd * bt - 18 * bt * bt;
        rotX += bt * 4.5 + b.phase;
        rotY += bt * 3.8 * dirX;
      }

      // 阶梯体素感：未炸散时保留锐利 MC 方块步进微感
      const scaleK = rise * fade;
      dummy.position.set(px, py, Math.max(groundZ - 0.5, pz));
      dummy.rotation.set(rotX, rotY, rotZ);
      dummy.scale.set(b.sx * scaleK, b.sy * scaleK, b.sz * scaleK);
      dummy.updateMatrix();

      if (b.matKind === 0) {
        sm.setMatrixAt(i, dummy.matrix);
        hideInstance(pm, i);
        hideInstance(bm, i);
      } else if (b.matKind === 1) {
        pm.setMatrixAt(i, dummy.matrix);
        hideInstance(sm, i);
        hideInstance(bm, i);
      } else {
        bm.setMatrixAt(i, dummy.matrix);
        hideInstance(sm, i);
        hideInstance(pm, i);
      }
    }

    sm.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
    bm.instanceMatrix.needsUpdate = true;
  }, [progress, frontX, centerY, width, height, dirX, rise, burst, sec]);

  // 浪尖 210+ 条高速寒气光丝 & 撞墙爆闪射线（GlowQuads）
  const tideGlows = useMemo(() => {
    const out: Glow[] = [];
    if (progress <= 0.02 || burst >= 1.35) return out;
    const rng = mulberry32(33881207);
    const fade = clamp01(1 - Math.max(0, burst - 0.25) / 1.05);
    const streakCount = 216;
    for (let i = 0; i < streakCount; i++) {
      const v = rng() - 0.5;
      const py = centerY + v * width * (1.02 + burst * 0.35);
      const wingArch = Math.cos(v * Math.PI * 0.9);
      const crestH = height * (0.68 + 0.4 * wingArch) * rise;
      const phase = mod(sec * (2.6 + rng() * 1.8) + rng(), 1);
      const baseX = frontX + (wingArch * 4.5 + lerp(-4, 11.5, phase)) * dirX;
      const gz = terrainZ(baseX, py, 64);
      const zHead = gz + crestH * lerp(0.95, 0.52, phase * phase) + (rng() - 0.5) * 4.5 + burst * (10 + rng() * 18);
      const len = (4.5 + rng() * 7.5) * rise;
      const head: V3 = [baseX + burst * (rng() - 0.2) * 14 * dirX, py + (rng() - 0.5) * burst * 16, zHead];
      const tail: V3 = [head[0] - len * 0.9 * dirX, head[1] - v * len * 0.25, head[2] + len * 0.35];
      const col = i % 3 === 0 ? RGB_WHITE : i % 2 === 0 ? RGB_ICE_BRIGHT : RGB_ICE_CYAN;
      const alpha = Math.sin(phase * Math.PI) * (0.55 + 0.35 * (i % 2)) * rise * fade;
      if (alpha > 0.02) {
        out.push(new Glow(tail, head, 0.16 + (i % 3) * 0.08, col, alpha, i % 3 === 0 ? 0.85 : 0.4, 0.3));
      }
    }

    // 撞击血肉墙瞬间（burst ∈ [0, 0.55]）：冲天放射冰白爆光射线
    if (burst > 0.01 && burst < 0.65) {
      const bk = clamp01(1 - burst / 0.65);
      const bRng = mulberry32(771299);
      for (let j = 0; j < 44; j++) {
        const yOff = (bRng() - 0.5) * width * 0.95;
        const gz = terrainZ(endX, centerY + yOff, 64);
        const orig: V3 = [endX, centerY + yOff, gz + 6 + bRng() * 14];
        const reach = (10 + bRng() * 22) * easeOutCubic(clamp01(burst * 2.2));
        const d = vNorm([(bRng() - 0.65) * dirX, (bRng() - 0.5) * 1.1, 0.65 + bRng() * 0.9]);
        out.push(new Glow(vMad(orig, d, reach * 0.15), vMad(orig, d, reach), 0.35 * bk, j % 2 === 0 ? RGB_WHITE : RGB_ICE_BRIGHT, 1.1 * bk, 0.9, 0.5));
      }
    }
    return out;
  }, [progress, frontX, endX, centerY, width, height, dirX, rise, burst, sec]);

  // 浪底滚滚贴地白雪雾 + 撞墙冲天雪雾爆柱（空间锚定纯出生表，整段只建一次，按 progress * 1.6 连续推进零跳变）
  const tidePuffs = useMemo(() => {
    const out: Puff[] = [];
    const rng = mulberry32(883322);
    const travelSec = 1.6;
    const rows = 12;
    const cols = 6;
    for (let r = 0; r < rows; r++) {
      const uBirth = r / (rows - 1);
      const birthSec = uBirth * travelSec;
      for (let c = 0; c < cols; c++) {
        const v = c / (cols - 1) - 0.5 + (rng() - 0.5) * 0.08;
        const py = centerY + v * width * 0.98;
        const wingArch = Math.cos(v * Math.PI * 0.9);
        const px = lerp(startX, endX, uBirth) + wingArch * 3.8 * dirX;
        const gz = terrainZ(px, py, 64);
        out.push(
          new Puff({
            sec: birthSec,
            p: [px, py, gz + 1.0 + rng() * 3.2],
            v: [dirX * (10 + rng() * 10), v * 7, 5.2 + rng() * 6.8],
            drag: 1.5,
            rise: 1.3,
            r0: 3.4 + rng() * 2.2,
            r1: 8.6 + rng() * 5.2,
            grow: 0.42,
            life: 0.92 + rng() * 0.45,
            alpha: 0.44 + rng() * 0.16,
            fadeIn: 0.08,
            fadeOut: 0.6,
            color: RGB_SNOW_MIST,
            colorEnd: RGB_SNOW_MIST_END,
            angle: rng() * Math.PI * 2,
            spin: (rng() - 0.5) * 2.2,
            tex: (r * cols + c) % 4,
            floor: gz - 0.6,
            stretch: 0.11,
          }),
        );
      }
    }
    // progress === 1（即 travelSec = 1.6）撞击血肉墙时沿肉墙线炸起 32 团冲天雪雾爆柱
    for (let j = 0; j < 4; j++) {
      const yPos = centerY + (j / 3 - 0.5) * width * 0.78;
      const gz = terrainZ(endX, yPos, 64);
      out.push(
        ...dustColumn({
          sec: travelSec,
          at: [endX, yPos, gz + 1],
          height: height * 1.35,
          radius: 9,
          count: 8,
          color: RGB_SNOW_MIST,
          floor: gz,
          seed: 4480 + j * 97,
          spreadSec: 0.18,
        }),
      );
    }
    return out;
  }, [startX, endX, centerY, width, height, dirX]);

  if (progress <= 0.01 || burst >= 1.35) return null;

  return (
    <group>
      <instancedMesh ref={snowRef} args={[UNIT_BOX, snowMat, TIDE_BLOCKS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={packedRef} args={[UNIT_BOX, packedMat, TIDE_BLOCKS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={blueRef} args={[UNIT_BOX, blueMat, TIDE_BLOCKS.length]} castShadow frustumCulled={false} />
      {tidePuffs.length > 0 && <DustPuffs puffs={tidePuffs} sec={progress * 1.6} renderOrder={21} />}
      {tideGlows.length > 0 && <GlowQuads items={tideGlows} nearFade={[3.0, 6.5]} renderOrder={32} />}
    </group>
  );
};

// =========================================================================
// 五、技能 4：百格体素雪龙卷（BlizzardVortex，对标 WinterElegy 1260+ 块三层螺旋气旋！）
// =========================================================================
type VortexSeed = {
  tier: 0 | 1 | 2; // 0=内圈高速锐利蓝冰晶刃(320), 1=中圈密集旋转雪块(620), 2=外圈盘旋冰碎屑(320)
  hNorm: number;
  arm: number;
  angJitter: number;
  rScale: number;
  rJitter: number;
  size: number;
  speed: number;
  climb: number;
  phase: number;
};

// 1260 块三层螺旋升腾体素雪龙卷种子
const VORTEX_SEEDS: readonly VortexSeed[] = (() => {
  const rng = mulberry32(77339912);
  const out: VortexSeed[] = [];
  for (let i = 0; i < 1260; i++) {
    const tier: 0 | 1 | 2 = i < 320 ? 0 : i < 940 ? 1 : 2;
    const arm = i % 4;
    out.push({
      tier,
      hNorm: rng(),
      arm,
      angJitter: tier === 0 ? (rng() - 0.5) * 0.45 : tier === 1 ? (rng() - 0.5) * 1.15 : rng() * Math.PI * 2,
      rScale: tier === 0 ? 0.72 + rng() * 0.24 : tier === 1 ? 0.94 + rng() * 0.22 : 1.18 + rng() * 0.56,
      rJitter: (rng() - 0.5) * (tier === 0 ? 2.2 : tier === 1 ? 4.4 : 7.5),
      size: tier === 0 ? 1.2 + rng() * 1.9 : tier === 1 ? 1.65 + rng() * 2.6 : 1.05 + rng() * 2.1,
      speed: (tier === 0 ? 4.4 : tier === 1 ? 3.0 : 2.1) + rng() * 1.8,
      climb: (tier === 0 ? 0.36 : tier === 1 ? 0.26 : 0.21) + rng() * 0.1,
      phase: rng() * Math.PI * 2,
    });
  }
  return out;
})();

export const BlizzardVortex: React.FC<BlizzardVortexProps> = ({
  center,
  sec,
  strength,
  radius = 16,
  height = 96,
  avoidCam,
}) => {
  const blueRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const packedRef = useRef<THREE.InstancedMesh>(null);

  const snowMat = getBlockMaterial('snow', { color: '#f6fcff', emissive: '#bcecff', emissiveIntensity: 0.38 });
  const packedMat = getBlockMaterial('packedIce', { color: '#c4ecff', emissive: '#44c2ff', emissiveIntensity: 0.54, roughness: 0.34 });
  const blueMat = getBlockMaterial('blueIce', { color: '#96e8ff', emissive: '#2cb8ff', emissiveIntensity: 0.88, roughness: 0.24 });

  const s = clamp01(strength);

  // 更新 1260 块三层逆时针螺旋体素雪龙卷（收紧漏斗外扩并避让镜头 20 格，绝不贴脸遮挡视角！）
  useLayoutEffect(() => {
    const bm = blueRef.current;
    const sm = snowRef.current;
    const pm = packedRef.current;
    if (!bm || !sm || !pm) return;

    const topR = radius * 1.85;
    const camX = avoidCam ? avoidCam[0] : 1e9;
    const camY = avoidCam ? avoidCam[1] : 1e9;
    const camZ = avoidCam ? avoidCam[2] : 1e9;
    for (let i = 0; i < VORTEX_SEEDS.length; i++) {
      const v = VORTEX_SEEDS[i]!;
      if (s <= 0.02) {
        hideInstance(bm, i);
        hideInstance(sm, i);
        hideInstance(pm, i);
        continue;
      }

      const hRatio = mod(v.hNorm + sec * v.climb, 1);
      const h = hRatio * height * s;
      // 漏斗壁：下紧收、中段蓄势、上空收束成挺拔巨柱，避免外圈飘到镜头脸上
      const swayX = Math.sin(sec * 2.2 + hRatio * 3.8) * (2.2 * hRatio);
      const swayY = Math.cos(sec * 1.9 + hRatio * 3.2) * (2.2 * hRatio);
      const rScaleCompact = v.tier === 2 ? Math.min(1.26, v.rScale) : v.rScale;
      const funnelR = (lerp(radius, topR, Math.pow(hRatio, 0.85)) * rScaleCompact + v.rJitter * 0.72) * (0.45 + 0.55 * s);
      // 逆时针高速旋升（+角度）：底层角速度更快
      const ang = (v.arm / 4) * Math.PI * 2 + v.angJitter + sec * v.speed * (1.42 - hRatio * 0.5) + hRatio * 6.4;

      const x = center[0] + swayX + Math.cos(ang) * funnelR;
      const y = center[1] + swayY + Math.sin(ang) * funnelR;
      // 底层自然咬进起伏山坡，高空平滑过渡回主漏斗坐标
      const groundDelta = (terrainZ(x, y, center[2]) - center[2]) * (1 - smoothstep(0, 0.28, hRatio));
      const z = center[2] + groundDelta + h;

      const camDist = avoidCam ? Math.hypot(x - camX, y - camY, z - camZ) : 999;
      if (camDist < 20) {
        hideInstance(bm, i);
        hideInstance(sm, i);
        hideInstance(pm, i);
        continue;
      }

      const env = smoothstep(0, 0.08, hRatio) * (1 - smoothstep(0.9, 1.0, hRatio) * 0.35) * smoothstep(20, 32, camDist);
      const sc = v.size * s * (0.58 + 0.42 * hRatio) * env;

      dummy.position.set(x, y, z);
      if (v.tier === 0) {
        // 内圈锐利斜刺蓝冰晶刃：顺切线方向拉伸成寒冰刃片
        dummy.rotation.set(0.32, 0.58, ang + Math.PI * 0.5);
        dummy.scale.set(sc * 0.58, sc * 2.15, sc * 0.72);
        dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
        hideInstance(sm, i);
        hideInstance(pm, i);
      } else if (v.tier === 1) {
        // 中圈厚重阶梯雪块主漏斗
        dummy.rotation.set(ang * 0.35, sec * 2.6 + v.phase, ang);
        dummy.scale.set(sc * 1.08, sc * 1.08, sc * 0.96);
        dummy.updateMatrix();
        sm.setMatrixAt(i, dummy.matrix);
        hideInstance(bm, i);
        hideInstance(pm, i);
      } else {
        // 外圈高速盘旋浮冰碎块
        dummy.rotation.set(sec * 3.8 + v.phase, ang * 0.6, sec * 2.9 + i);
        dummy.scale.set(sc * 0.82, sc * 1.35, sc * 0.88);
        dummy.updateMatrix();
        pm.setMatrixAt(i, dummy.matrix);
        hideInstance(bm, i);
        hideInstance(sm, i);
      }
    }

    bm.instanceMatrix.needsUpdate = true;
    sm.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
  }, [center[0], center[1], center[2], sec, s, radius, height, avoidCam?.[0], avoidCam?.[1], avoidCam?.[2]]);

  // 120 条逆时针螺旋上升冰蓝风带（每条 2 段切线光丝 = 240 片 GlowQuads）
  const vortexGlows = useMemo(() => {
    const out: Glow[] = [];
    if (s <= 0.02) return out;
    const rng = mulberry32(667788);
    const ribbonCount = 120;
    const topR = radius * 2.92;

    const pointOnSpiral = (u: number, ang0: number, rMul: number, speed: number): V3 => {
      const h = u * height * s;
      const swayX = Math.sin(sec * 2.2 + u * 3.8) * (2.6 * u);
      const swayY = Math.cos(sec * 1.9 + u * 3.2) * (2.6 * u);
      const r = lerp(radius, topR, Math.pow(u, 0.8)) * rMul * (0.5 + 0.5 * s);
      const ang = ang0 + sec * speed + u * 7.2;
      const x = center[0] + swayX + Math.cos(ang) * r;
      const y = center[1] + swayY + Math.sin(ang) * r;
      const gd = (terrainZ(x, y, center[2]) - center[2]) * (1 - smoothstep(0, 0.25, u));
      return [x, y, center[2] + gd + h];
    };

    for (let i = 0; i < ribbonCount; i++) {
      const ang0 = rng() * Math.PI * 2;
      const rMul = 0.88 + rng() * 0.42;
      const speed = 2.8 + rng() * 2.2;
      const hPhase = rng();
      const segSpan = 0.055 + rng() * 0.05;
      const uMid = mod(hPhase + sec * (0.28 + rng() * 0.14), 1);
      const u0 = Math.max(0.01, uMid - segSpan);
      const u1 = Math.min(0.99, uMid + segSpan);
      const p0 = pointOnSpiral(u0, ang0, rMul, speed);
      const p1 = pointOnSpiral(uMid, ang0, rMul, speed);
      const p2 = pointOnSpiral(u1, ang0, rMul, speed);
      const env = Math.sin(uMid * Math.PI) * s;
      const w = (0.22 + (i % 3) * 0.12) * s;
      const col = i % 3 === 0 ? RGB_WHITE : i % 2 === 0 ? RGB_ICE_BRIGHT : RGB_ICE_CYAN;
      const hot = i % 3 === 0 ? 0.85 : 0.4;
      out.push(new Glow(p0, p1, w, col, 0.65 * env, hot, 0.35));
      out.push(new Glow(p1, p2, w * 0.85, col, 0.72 * env, hot, 0.35));
    }
    return out;
  }, [center[0], center[1], center[2], sec, s, radius, height]);

  // 底部滚滚席卷地表的巨型暴雪尘涡（60 团循环逆时针旋转贴地 DustPuffs）
  const vortexDustPuffs = useMemo(() => {
    const out: Puff[] = [];
    if (s <= 0.02) return out;
    const rng = mulberry32(429911);
    const count = 60;
    for (let i = 0; i < count; i++) {
      const period = 1.65 + rng() * 1.1;
      const phase = rng() * period;
      const cycle = Math.floor((sec + phase) / period);
      const birth = cycle * period - phase;
      const cRng = mulberry32(((i * 733 + cycle * 197 + 901) >>> 0) + 1);
      const ang = cRng() * Math.PI * 2 + birth * 1.6;
      const r = radius * (0.65 + cRng() * 1.25);
      const px = center[0] + Math.cos(ang) * r;
      const py = center[1] + Math.sin(ang) * r;
      const gz = terrainZ(px, py, center[2]);
      // 逆时针切向速度 + 轻微外卷抬升
      const tangSpd = 14 + cRng() * 14;
      const vx = -Math.sin(ang) * tangSpd + Math.cos(ang) * 4;
      const vy = Math.cos(ang) * tangSpd + Math.sin(ang) * 4;
      out.push(
        new Puff({
          sec: birth,
          p: [px, py, gz + 1.0 + cRng() * 3.5],
          v: [vx, vy, 5.5 + cRng() * 7.5],
          drag: 1.25,
          rise: 1.8,
          r0: 3.4 + cRng() * 2.8,
          r1: 9.2 + cRng() * 6.2,
          grow: period * 0.45,
          life: period * 0.96,
          alpha: (0.4 + cRng() * 0.16) * s,
          fadeIn: 0.18,
          fadeOut: 0.55,
          color: RGB_SNOW_MIST,
          colorEnd: RGB_SNOW_MIST_END,
          angle: cRng() * Math.PI * 2,
          spin: 2.5 + cRng() * 2.5,
          tex: i % 4,
          floor: gz - 0.5,
          stretch: 0.11,
        }),
      );
    }
    return out;
  }, [center[0], center[1], center[2], sec, s, radius]);

  if (s <= 0.02) return null;

  return (
    <group>
      <instancedMesh ref={blueRef} args={[UNIT_BOX, blueMat, VORTEX_SEEDS.length]} frustumCulled={false} />
      <instancedMesh ref={snowRef} args={[UNIT_BOX, snowMat, VORTEX_SEEDS.length]} frustumCulled={false} />
      <instancedMesh ref={packedRef} args={[UNIT_BOX, packedMat, VORTEX_SEEDS.length]} frustumCulled={false} />
      {vortexDustPuffs.length > 0 && <DustPuffs puffs={vortexDustPuffs} sec={sec} renderOrder={20} />}
      {vortexGlows.length > 0 && <GlowQuads items={vortexGlows} nearFade={[3.0, 6.5]} renderOrder={32} />}
    </group>
  );
};

// =========================================================================
// 六、技能 5：凝雪巨拳·霜脊钉岳（PermafrostSlamSpikes，12 道 360° 放射锯齿冰峰！）
// =========================================================================
type SpikePartSeed = {
  rayIdx: number;
  tierIdx: number; // 0..8 由近及远 9 级递升冰峰
  ang: number;
  dist: number;
  delay: number;
  baseW: number;
  baseH: number;
  tilt: number;
  partRole: 'base' | 'mid' | 'tip' | 'sideTooth' | 'runeTile';
  lateralOff: number;
  matKind: 0 | 1 | 2; // 0=snow, 1=packedIce, 2=blueIce
};

// 构建 12 道 360° 放射锯齿体素冰脊（每道 9 级尖塔 × 4 阶梯组件 + 6 芒星贴地冰霜裂纹阵 ≈ 564 块精细体素！）
const SLAM_SPIKE_PARTS: readonly SpikePartSeed[] = (() => {
  const rng = mulberry32(90011207);
  const out: SpikePartSeed[] = [];
  const rayCount = 12;
  const tiersPerRay = 9;

  for (let r = 0; r < rayCount; r++) {
    const baseAng = (r / rayCount) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const isMajor = r % 2 === 0; // 6 道主大冰脊 + 6 道副穿插冰脊（对标 WinterElegy 几何雪花对称美感！）
    const rayScale = isMajor ? 1.16 : 0.86;
    for (let t = 0; t < tiersPerRay; t++) {
      const f = t / (tiersPerRay - 1); // 0=近拳心, 1=外围巨峰
      const dist = lerp(6.5, isMajor ? 48 : 39, Math.pow(f, 0.92)) + (rng() - 0.5) * 1.4;
      const delay = f * 0.42 + (isMajor ? 0 : 0.03);
      // 由近及远逐渐抬升、到最外两级略收尖，构成震撼放射冰冠轮廓
      const archH = lerp(6.5, 34, Math.pow(f, 0.85)) * (f > 0.85 ? lerp(1, 0.78, (f - 0.85) / 0.15) : 1) * rayScale;
      const baseW = lerp(2.6, 5.2, f) * rayScale * (0.88 + rng() * 0.24);
      const tilt = lerp(0.18, 0.62, f) + (rng() - 0.5) * 0.06;

      // 1. 底座厚雪冰墩
      out.push({ rayIdx: r, tierIdx: t, ang: baseAng, dist, delay, baseW, baseH: archH, tilt, partRole: 'base', lateralOff: 0, matKind: 0 });
      // 2. 中段阶梯浮冰塔身
      out.push({ rayIdx: r, tierIdx: t, ang: baseAng, dist, delay, baseW, baseH: archH, tilt, partRole: 'mid', lateralOff: 0, matKind: 1 });
      // 3. 顶部斜切蓝冰尖刃
      out.push({ rayIdx: r, tierIdx: t, ang: baseAng, dist, delay, baseW, baseH: archH, tilt, partRole: 'tip', lateralOff: 0, matKind: 2 });
      // 4. 侧旁辅生小锯齿冰牙
      out.push({
        rayIdx: r,
        tierIdx: t,
        ang: baseAng,
        dist: dist - 1.2,
        delay: delay + 0.02,
        baseW: baseW * 0.58,
        baseH: archH * 0.56,
        tilt: tilt + 0.16,
        partRole: 'sideTooth',
        lateralOff: (t % 2 === 0 ? 1 : -1) * baseW * 0.58,
        matKind: t % 2 === 0 ? 2 : 1,
      });
    }
  }

  // WinterElegy 标志性 6 芒星贴地几何冰霜法阵体素（132 块放射与环形蓝冰/浮冰地砖）
  for (let s = 0; s < 6; s++) {
    const a0 = (s / 6) * Math.PI * 2;
    const a1 = ((s + 1) / 6) * Math.PI * 2;
    for (let k = 0; k < 12; k++) {
      const kf = k / 11;
      const dist = lerp(5.5, 29, kf);
      out.push({
        rayIdx: s * 2,
        tierIdx: k,
        ang: a0,
        dist,
        delay: kf * 0.28,
        baseW: 2.3,
        baseH: 1.1,
        tilt: 0,
        partRole: 'runeTile',
        lateralOff: 0,
        matKind: k % 2 === 0 ? 2 : 1,
      });
    }
    // 六边形连接霜环边（两圈）
    for (const ringR of [14, 24]) {
      for (let e = 1; e <= 5; e++) {
        const ef = e / 6;
        const x = lerp(Math.cos(a0), Math.cos(a1), ef) * ringR;
        const y = lerp(Math.sin(a0), Math.sin(a1), ef) * ringR;
        const dist = Math.hypot(x, y);
        const ang = Math.atan2(y, x);
        out.push({
          rayIdx: s,
          tierIdx: e,
          ang,
          dist,
          delay: (dist / 42) * 0.34,
          baseW: 2.0,
          baseH: 0.9,
          tilt: 0,
          partRole: 'runeTile',
          lateralOff: 0,
          matKind: ringR === 14 ? 2 : 1,
        });
      }
    }
  }

  return out;
})();

type SlamShardSeed = {
  ang: number;
  spd: number;
  vz: number;
  size: number;
  spin: number;
  isIce: boolean;
  delay: number;
};

// 144 块四散抛射飞溅的冰晶碎块
const SLAM_SHARDS: readonly SlamShardSeed[] = (() => {
  const rng = mulberry32(9088441);
  return Array.from({ length: 144 }, (_, i) => ({
    ang: rng() * Math.PI * 2,
    spd: 14 + rng() * 34,
    vz: 14 + rng() * 26,
    size: 0.8 + rng() * 1.8,
    spin: 4 + rng() * 9,
    isIce: i % 3 !== 0,
    delay: rng() * 0.14,
  }));
})();

export const PermafrostSlamSpikes: React.FC<PermafrostSlamSpikesProps> = ({
  center,
  progress,
  sec,
  scale = 1,
}) => {
  const p = clamp01(progress);
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const packedRef = useRef<THREE.InstancedMesh>(null);
  const blueRef = useRef<THREE.InstancedMesh>(null);
  const shardSnowRef = useRef<THREE.InstancedMesh>(null);
  const shardIceRef = useRef<THREE.InstancedMesh>(null);

  const snowMat = getBlockMaterial('snow', { color: '#ffffff', emissive: '#c8f0ff', emissiveIntensity: 0.42 });
  const packedMat = getBlockMaterial('packedIce', { color: '#c6eeff', emissive: '#48c4ff', emissiveIntensity: 0.56, roughness: 0.32 });
  const blueMat = getBlockMaterial('blueIce', { color: '#94e6ff', emissive: '#30b8ff', emissiveIntensity: 0.9, roughness: 0.24 });

  // 更新 12 道 360° 放射锯齿体素冰峰 + 6 芒星体素法阵
  useLayoutEffect(() => {
    const sm = snowRef.current;
    const pm = packedRef.current;
    const bm = blueRef.current;
    if (!sm || !pm || !bm) return;

    for (let i = 0; i < SLAM_SPIKE_PARTS.length; i++) {
      const sp = SLAM_SPIKE_PARTS[i]!;
      const grow = easeOutCubic(clamp01((p - sp.delay) / 0.24));
      if (p <= 0.005 || grow <= 0.005) {
        hideInstance(sm, i);
        hideInstance(pm, i);
        hideInstance(bm, i);
        continue;
      }

      const ca = Math.cos(sp.ang);
      const sa = Math.sin(sp.ang);
      // 垂直切向用于辅生冰牙偏移
      const px = center[0] + (ca * sp.dist - sa * sp.lateralOff) * scale;
      const py = center[1] + (sa * sp.dist + ca * sp.lateralOff) * scale;
      const gz = terrainZ(px, py, center[2]);

      if (sp.partRole === 'runeTile') {
        const w = sp.baseW * scale * grow;
        dummy.position.set(px, py, gz + 0.35 * scale);
        dummy.rotation.set(0, 0, sp.ang);
        dummy.scale.set(w * 1.4, w * 0.9, sp.baseH * scale * grow);
      } else {
        const h = sp.baseH * scale * grow;
        const w = sp.baseW * scale;
        // 沿径向外倾的局部方向向量：dir = [ca * sin(tilt), sa * sin(tilt), cos(tilt)]
        const sinT = Math.sin(sp.tilt);
        const cosT = Math.cos(sp.tilt);
        let alongFrac = 0.25;
        let lenFrac = 0.52;
        let wFrac = 1.0;
        if (sp.partRole === 'mid') {
          alongFrac = 0.58;
          lenFrac = 0.44;
          wFrac = 0.72;
        } else if (sp.partRole === 'tip') {
          alongFrac = 0.88;
          lenFrac = 0.34;
          wFrac = 0.42;
        } else if (sp.partRole === 'sideTooth') {
          alongFrac = 0.44;
          lenFrac = 0.88;
          wFrac = 0.85;
        }
        const offsetAlong = h * alongFrac;
        dummy.position.set(px + ca * sinT * offsetAlong, py + sa * sinT * offsetAlong, gz - 1.2 * scale + cosT * offsetAlong);
        // 绕 Z 转至径向，再绕局部 Y 轴向外倾斜 tilt
        dummy.rotation.set(0, 0, sp.ang);
        dummy.rotateY(sp.tilt);
        dummy.scale.set(w * wFrac, w * wFrac, Math.max(0.2, h * lenFrac));
      }

      dummy.updateMatrix();
      if (sp.matKind === 0) {
        sm.setMatrixAt(i, dummy.matrix);
        hideInstance(pm, i);
        hideInstance(bm, i);
      } else if (sp.matKind === 1) {
        pm.setMatrixAt(i, dummy.matrix);
        hideInstance(sm, i);
        hideInstance(bm, i);
      } else {
        bm.setMatrixAt(i, dummy.matrix);
        hideInstance(sm, i);
        hideInstance(pm, i);
      }
    }

    sm.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
    bm.instanceMatrix.needsUpdate = true;
  }, [center[0], center[1], center[2], p, scale]);

  // 更新 144 块四散抛射飞溅的冰晶碎块
  useLayoutEffect(() => {
    const ss = shardSnowRef.current;
    const si = shardIceRef.current;
    if (!ss || !si) return;

    const flightDur = 0.95;
    for (let i = 0; i < SLAM_SHARDS.length; i++) {
      const sh = SLAM_SHARDS[i]!;
      const u = (p - sh.delay) / flightDur;
      if (p <= 0.005 || u <= 0 || u >= 1) {
        hideInstance(ss, i);
        hideInstance(si, i);
        continue;
      }
      const bt = u * 1.85;
      const dist = sh.spd * scale * bt * (1 - 0.25 * u);
      const px = center[0] + Math.cos(sh.ang) * dist;
      const py = center[1] + Math.sin(sh.ang) * dist;
      const gz = terrainZ(px, py, center[2]);
      const pz = Math.max(gz + 0.3, center[2] + 2 + sh.vz * scale * bt - 20 * bt * bt);
      const fade = clamp01(1 - Math.max(0, u - 0.6) / 0.4);
      const sc = sh.size * scale * fade;

      dummy.position.set(px, py, pz);
      dummy.rotation.set(sec * sh.spin + i, sec * sh.spin * 0.8, sh.ang);
      dummy.scale.set(sc, sc * (sh.isIce ? 0.6 : 1), sc * (sh.isIce ? 1.8 : 1));
      dummy.updateMatrix();

      if (sh.isIce) {
        si.setMatrixAt(i, dummy.matrix);
        hideInstance(ss, i);
      } else {
        ss.setMatrixAt(i, dummy.matrix);
        hideInstance(si, i);
      }
    }
    ss.instanceMatrix.needsUpdate = true;
    si.instanceMatrix.needsUpdate = true;
  }, [center[0], center[1], center[2], p, sec, scale]);

  // 3 层同心冰霜震波光环（3D 贴地多边形光带）+ 拳心爆发 16 道白热放射星芒（GlowQuads）
  const slamGlows = useMemo(() => {
    const out: Glow[] = [];
    if (p <= 0.005) return out;

    // 3 道先后扩散的同心 3D 震波光环
    const ringConfigs = [
      { delay: 0, dur: 0.62, maxR: 54 * scale, w: 0.85 * scale, col: RGB_WHITE, hot: 0.95 },
      { delay: 0.06, dur: 0.78, maxR: 44 * scale, w: 0.62 * scale, col: RGB_ICE_BRIGHT, hot: 0.65 },
      { delay: 0.13, dur: 0.9, maxR: 34 * scale, w: 0.48 * scale, col: RGB_ICE_CYAN, hot: 0.4 },
    ];
    const segs = 36;
    for (const rc of ringConfigs) {
      const ru = (p - rc.delay) / rc.dur;
      if (ru <= 0 || ru >= 1) continue;
      const r = lerp(3.5 * scale, rc.maxR, easeOutCubic(ru));
      const alpha = Math.pow(1 - ru, 1.35) * 1.15;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const x0 = center[0] + Math.cos(a0) * r;
        const y0 = center[1] + Math.sin(a0) * r;
        const x1 = center[0] + Math.cos(a1) * r;
        const y1 = center[1] + Math.sin(a1) * r;
        const z0 = terrainZ(x0, y0, center[2]) + 1.4 * scale;
        const z1 = terrainZ(x1, y1, center[2]) + 1.4 * scale;
        out.push(new Glow([x0, y0, z0], [x1, y1, z1], rc.w * (1 - ru * 0.45), rc.col, alpha, rc.hot, 0.5));
      }
    }

    // 拳心瞬间爆发白热闪光 + 16 道放射星芒
    const coreK = clamp01(1 - p / 0.28);
    if (coreK > 0.01) {
      const cPos: V3 = [center[0], center[1], terrainZ(center[0], center[1], center[2]) + 2.5 * scale];
      out.push(new Glow(cPos, undefined, 7.5 * scale * (0.7 + 0.5 * (1 - coreK)), RGB_WHITE, 1.65 * coreK, 1.0, 1.0));
      out.push(new Glow(cPos, undefined, 16 * scale * (0.8 + 0.4 * p), RGB_ICE_CYAN, 0.72 * coreK, 0.45, 0.9));
      for (let r = 0; r < 16; r++) {
        const ang = (r / 16) * Math.PI * 2 + p * 0.4;
        const len = (r % 2 === 0 ? 28 : 17) * scale * easeOutCubic(clamp01(p * 4.5));
        const endPos: V3 = [cPos[0] + Math.cos(ang) * len, cPos[1] + Math.sin(ang) * len, cPos[2] + (r % 2 === 0 ? 12 : 6) * scale];
        out.push(new Glow(cPos, endPos, 0.42 * scale * coreK, r % 2 === 0 ? RGB_WHITE : RGB_ICE_BRIGHT, 1.25 * coreK, 0.95, 0.6));
      }
    }
    return out;
  }, [center[0], center[1], center[2], p, scale]);

  // 冲击白尘浪 + 冲天雪尘柱（古城级 DustPuffs）
  const slamPuffs = useMemo(() => {
    if (p <= 0.005) return [];
    const gz = terrainZ(center[0], center[1], center[2]);
    // 用 progress 映射相对冲击时间（典型 progress 0→1 历时 2.2s），纯函数无外部时钟错位
    const burstAt: V3 = [center[0], center[1], gz + 0.6];
    return [
      ...dustRing({
        sec: 0,
        at: burstAt,
        radius: 46 * scale,
        height: 11 * scale,
        count: 42,
        color: RGB_SNOW_MIST,
        floor: gz,
        seed: 551107,
        speed: 2.2,
      }),
      ...dustColumn({
        sec: 0,
        at: burstAt,
        height: 36 * scale,
        radius: 13 * scale,
        count: 34,
        color: RGB_FROST_DUST,
        floor: gz,
        seed: 551199,
        spreadSec: 0.22,
      }),
    ];
  }, [center[0], center[1], center[2], scale, p > 0.005]);

  if (p <= 0.005) return null;

  return (
    <group>
      <instancedMesh ref={snowRef} args={[UNIT_BOX, snowMat, SLAM_SPIKE_PARTS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={packedRef} args={[UNIT_BOX, packedMat, SLAM_SPIKE_PARTS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={blueRef} args={[UNIT_BOX, blueMat, SLAM_SPIKE_PARTS.length]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={shardSnowRef} args={[UNIT_BOX, snowMat, SLAM_SHARDS.length]} frustumCulled={false} />
      <instancedMesh ref={shardIceRef} args={[UNIT_BOX, blueMat, SLAM_SHARDS.length]} frustumCulled={false} />
      {slamPuffs.length > 0 && <DustPuffs puffs={slamPuffs} sec={p * 2.2} renderOrder={21} />}
      {slamGlows.length > 0 && <GlowQuads items={slamGlows} nearFade={[3.0, 6.5]} renderOrder={32} />}
    </group>
  );
};

// =========================================================================
// 七、纯函数辅助导出：古城级动态点光池（snowFxLights）与屏幕空间折射冲击扭曲（snowFxShocks）
// =========================================================================
export const snowFxLights = (opts: {
  sec: number;
  titanPos?: V3;
  blizzardIntensity?: number;
  lightningTimes?: readonly number[];
  vortexCenter?: V3;
  vortexStrength?: number;
  slamSec?: number;
  slamAt?: V3;
}): FxLight[] => {
  const out: FxLight[] = [];
  const k = clamp(opts.blizzardIntensity ?? 0, 0, 1.35);

  // 1. 雪傀儡泰坦周身冰蓝寒辉主光（照亮脚下真实雪坡与迎面血肉壁）
  if (opts.titanPos) {
    const pulse = 0.92 + 0.08 * Math.sin(opts.sec * 4.6);
    out.push({
      at: [opts.titanPos[0], opts.titanPos[1], opts.titanPos[2] + 19],
      color: '#6ce2ff',
      intensity: (46 + 38 * clamp01(k)) * pulse,
      distance: 115,
      decay: 1.5,
    });
  }

  // 2. 极寒干雷瞬时爆闪强光（与 BlizzardDomain 干雷落点与双闪时序 100% 同步）
  const refCenter: V3 = opts.vortexCenter ?? opts.titanPos ?? [824, -571, 66];
  const pulses = resolveLightningPulses(opts.sec, refCenter, k > 0.68, k, opts.lightningTimes);
  for (const p of pulses) {
    out.push({
      at: [p.x, p.y, p.groundZ + 28],
      color: '#ccf4ff',
      intensity: 340 * p.flash,
      distance: 190,
      decay: 1.35,
    });
  }

  // 3. 百格体素雪龙卷中心旋辉双灯（中段高空 + 贴地底座）
  const vs = clamp01(opts.vortexStrength ?? 0);
  if (opts.vortexCenter && vs > 0.02) {
    const vc = opts.vortexCenter;
    const orbitAng = opts.sec * 3.8;
    out.push({
      at: [vc[0] + Math.cos(orbitAng) * 8, vc[1] + Math.sin(orbitAng) * 8, vc[2] + 34],
      color: '#72e4ff',
      intensity: 125 * vs,
      distance: 155,
      decay: 1.45,
    });
    out.push({
      at: [vc[0], vc[1], vc[2] + 7],
      color: '#a8f2ff',
      intensity: 75 * vs,
      distance: 105,
      decay: 1.6,
    });
  }

  // 4. 凝雪巨拳·霜脊钉岳砸地爆发冷白瞬光 + 寒冰余辉
  if (opts.slamSec !== undefined && opts.slamAt) {
    const tau = opts.sec - opts.slamSec;
    if (tau >= -START_EPS && tau < 1.6) {
      const t = Math.max(0, tau);
      const peak = 290 * Math.exp(-t / 0.075) + 95 * Math.exp(-t / 0.42);
      if (peak > 2) {
        out.push({
          at: [opts.slamAt[0], opts.slamAt[1], opts.slamAt[2] + 8],
          color: t < 0.12 ? '#effdff' : '#64dcff',
          intensity: peak,
          distance: 165,
          decay: 1.4,
        });
      }
    }
  }

  return out;
};

export const snowFxShocks = (opts: {
  awakenSec?: number;
  awakenAt?: V3;
  clashSec?: number;
  clashAt?: V3;
  slamSec?: number;
  slamAt?: V3;
  burialSec?: number;
  burialAt?: V3;
}): Shock[] => {
  const out: Shock[] = [];

  // 1. 泰坦破雪降世觉醒冲击环
  if (opts.awakenSec !== undefined && opts.awakenAt) {
    out.push(
      {
        at: opts.awakenAt,
        sec: opts.awakenSec,
        radius: 36,
        strength: 1.35,
        sphereSec: 3 / 60,
        ringSec: 0.36,
        sphereFrac: 0.32,
        ringFrac: 0.2,
        chroma: 0.16,
        blur: 0.055,
        rim: 0.42,
        rimColor: RGB_ICE_BRIGHT,
        maxScreen: 0.58,
      },
      {
        at: opts.awakenAt,
        sec: opts.awakenSec + 0.08,
        radius: 54,
        strength: 0.8,
        ringSec: 0.44,
        chroma: 0.12,
        rim: 0.24,
        rimColor: RGB_ICE_CYAN,
        maxScreen: 0.72,
      },
    );
  }

  // 2. Drop 2 覆世雪崩巨浪轰碎血肉墙对撞冲击波
  if (opts.clashSec !== undefined && opts.clashAt) {
    out.push(
      {
        at: opts.clashAt,
        sec: opts.clashSec,
        radius: 44,
        strength: 1.5,
        sphereSec: 3 / 60,
        ringSec: 0.38,
        sphereFrac: 0.36,
        ringFrac: 0.2,
        chroma: 0.19,
        blur: 0.075,
        rim: 0.46,
        rimColor: RGB_WHITE,
        maxScreen: 0.64,
      },
      {
        at: opts.clashAt,
        sec: opts.clashSec + 0.06,
        radius: 66,
        strength: 0.88,
        ringSec: 0.46,
        chroma: 0.14,
        rim: 0.26,
        rimColor: RGB_ICE_CYAN,
        maxScreen: 0.78,
      },
    );
  }

  // 3. 凝雪巨拳·霜脊钉岳砸碎护核骨齿终结级重击冲击波
  if (opts.slamSec !== undefined && opts.slamAt) {
    out.push(
      {
        at: opts.slamAt,
        sec: opts.slamSec,
        radius: 48,
        strength: 1.65,
        sphereSec: 4 / 60,
        ringSec: 0.4,
        sphereFrac: 0.38,
        ringFrac: 0.22,
        chroma: 0.21,
        blur: 0.085,
        rim: 0.52,
        rimColor: RGB_ICE_BRIGHT,
        maxScreen: 0.68,
      },
      {
        at: opts.slamAt,
        sec: opts.slamSec + 0.06,
        radius: 72,
        strength: 0.92,
        ringSec: 0.48,
        chroma: 0.15,
        rim: 0.28,
        rimColor: RGB_ICE_CYAN,
        maxScreen: 0.82,
      },
    );
  }

  // 4. 终战永冬埋葬：先在骤停期放一道向内抽吸真空环（implode），随后轰出天崩地裂双层大冲击环！
  if (opts.burialSec !== undefined && opts.burialAt) {
    out.push(
      {
        at: opts.burialAt,
        sec: opts.burialSec - 0.36,
        radius: 56,
        strength: 1.25,
        ringSec: 0.34,
        sphereFrac: 0.22,
        implode: true,
        chroma: 0.14,
        rim: 0.32,
        rimColor: RGB_ICE_BRIGHT,
        maxScreen: 0.72,
      },
      {
        at: opts.burialAt,
        sec: opts.burialSec,
        radius: 82,
        strength: 1.75,
        sphereSec: 4 / 60,
        ringSec: 0.46,
        sphereFrac: 0.4,
        ringFrac: 0.22,
        chroma: 0.22,
        blur: 0.095,
        rim: 0.58,
        rimColor: RGB_WHITE,
        maxScreen: 0.85,
      },
      {
        at: opts.burialAt,
        sec: opts.burialSec + 0.09,
        radius: 108,
        strength: 0.95,
        ringSec: 0.54,
        chroma: 0.16,
        rim: 0.3,
        rimColor: RGB_ICE_CYAN,
        maxScreen: 0.95,
      },
    );
  }

  return out;
};

// =========================================================================
// 九、漫画留白双镜核心雪冰魔法：巨型体素冰锥环绕阵列（GlacialIceSpearHalo）
//     & Boss 血肉巨山浑身扎满巨型冰锥（ImpaledBossIceSpears）
//     按用户漫画硬切节奏设计：镜 A 泰坦周身万锥蓄势 → 下一瞬直接硬切镜 B 血肉巨山满身贯冰！
// =========================================================================
const SPEAR_AXIS_Y = new THREE.Vector3(0, 1, 0);
const spearQuat = new THREE.Quaternion();
const spearDirVec = new THREE.Vector3();
const spearPosVec = new THREE.Vector3();
const spearScaleVec = new THREE.Vector3();
const spearMat4 = new THREE.Matrix4();
const spearRollQ = new THREE.Quaternion();

const writeSpearBox = (
  mesh: THREE.InstancedMesh,
  idx: number,
  a: V3,
  b: V3,
  wx: number,
  wz: number,
  roll = 0,
) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) {
    hideInstance(mesh, idx);
    return;
  }
  spearPosVec.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
  spearDirVec.set(dx / len, dy / len, dz / len);
  spearQuat.setFromUnitVectors(SPEAR_AXIS_Y, spearDirVec);
  if (Math.abs(roll) > 1e-4) {
    spearRollQ.setFromAxisAngle(spearDirVec, roll);
    spearQuat.premultiply(spearRollQ);
  }
  spearScaleVec.set(wx, len, wz);
  spearMat4.compose(spearPosVec, spearQuat, spearScaleVec);
  mesh.setMatrixAt(idx, spearMat4);
};

// 16 根环绕雪傀儡泰坦的巨型多节冰锥排布（双层扇弧圣环：内圈 8 根 + 外圈 8 根，全数指向东方血肉巨山！）
type HaloSpearSpec = {
  ang: number;
  ringR: number;
  xBack: number;
  len: number;
  width: number;
  phase: number;
  roll: number;
};

const HALO_SPEARS: readonly HaloSpearSpec[] = (() => {
  const rng = mulberry32(20261209);
  const out: HaloSpearSpec[] = [];
  // 内环 8 根：从左下方到头顶上方再到右下方排成极具漫画威压的扇弧
  for (let i = 0; i < 8; i++) {
    const frac = i / 7;
    const ang = lerp(-Math.PI * 0.62, Math.PI * 0.62, frac);
    out.push({
      ang,
      ringR: 15.5 + (i % 2) * 2.4 + rng() * 1.6,
      xBack: -3.5 - (i % 2) * 2.8,
      len: 14.5 + rng() * 4.5,
      width: 1.9 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
      roll: (rng() - 0.5) * 0.8,
    });
  }
  // 外环 8 根：更宏伟的 18~23 格巨型冰枪高悬后侧天穹！
  for (let i = 0; i < 8; i++) {
    const frac = (i + 0.5) / 8;
    const ang = lerp(-Math.PI * 0.7, Math.PI * 0.7, frac);
    out.push({
      ang,
      ringR: 23.5 + (i % 2) * 3.2 + rng() * 2.2,
      xBack: -9.5 - rng() * 4.5,
      len: 18.5 + rng() * 5.2,
      width: 2.35 + rng() * 0.65,
      phase: rng() * Math.PI * 2,
      roll: (rng() - 0.5) * 0.9,
    });
  }
  return out;
})();

/** 漫画分镜 A：雪傀儡泰坦周身环绕 16 根巨型多节冰锥（阶梯蓝冰核心 + 浮冰棱刃 + 雪霜护柄 + 冰蓝魔法阵光环） */
export const GlacialIceSpearHalo: React.FC<GlacialIceSpearHaloProps> = ({
  center,
  aimAt,
  sec,
  strength = 1,
}) => {
  const s = clamp01(strength);
  const blueRef = useRef<THREE.InstancedMesh>(null);
  const packedRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(
    () => ({
      blue: getBlockMaterial('blueIce', { color: '#9ceeff', emissive: '#2cb8ff', emissiveIntensity: 0.78, roughness: 0.22 }),
      packed: getBlockMaterial('packedIce', { color: '#d4f3ff', emissive: '#4cc4ff', emissiveIntensity: 0.42, roughness: 0.32 }),
      snow: getBlockMaterial('snow', { color: '#f4fcff', emissive: '#a8e2ff', emissiveIntensity: 0.34, roughness: 0.78 }),
    }),
    [],
  );

  // 每根冰锥包含：blue 4 块（主刃 + 尖锋 + 双倒刺翼）、packed 2 块（中段 + 上锥）、snow 1 块（尾柄霜簇）
  const blueCount = HALO_SPEARS.length * 4;
  const packedCount = HALO_SPEARS.length * 2;
  const snowCount = HALO_SPEARS.length;

  useLayoutEffect(() => {
    const bm = blueRef.current;
    const pm = packedRef.current;
    const sm = snowRef.current;
    if (!bm || !pm || !sm) return;

    let bIdx = 0;
    let pIdx = 0;
    let sIdx = 0;

    for (let i = 0; i < HALO_SPEARS.length; i++) {
      const sp = HALO_SPEARS[i]!;
      if (s <= 0.01) {
        for (let k = 0; k < 4; k++) hideInstance(bm, bIdx++);
        for (let k = 0; k < 2; k++) hideInstance(pm, pIdx++);
        hideInstance(sm, sIdx++);
        continue;
      }

      const hover = Math.sin(sec * 5.2 + sp.phase) * 0.75;
      const jitter = Math.sin(sec * 22 + sp.phase * 2) * 0.14;
      const bx = center[0] + sp.xBack + jitter;
      const by = center[1] + Math.sin(sp.ang) * sp.ringR;
      const bz = center[2] + Math.cos(sp.ang) * sp.ringR * 0.88 + 5.5 + hover;
      const tail: V3 = [bx, by, bz];
      // 全部直指东方血肉巨山核心，并略带汇聚威压
      const dir = vNorm(vSub(aimAt, tail));
      const [right, up] = vBasis(dir);

      const L = sp.len * s;
      const W = sp.width * s;
      const p0 = tail;
      const p1 = vMad(p0, dir, L * 0.18);
      const p2 = vMad(p0, dir, L * 0.42);
      const p3 = vMad(p0, dir, L * 0.7);
      const p4 = vMad(p0, dir, L * 0.88);
      const p5 = vMad(p0, dir, L);

      // 1. 尾柄白雪霜晶簇
      writeSpearBox(sm, sIdx++, p0, p1, W * 0.62, W * 0.62, sp.roll + sec * 0.8);
      // 2. 下段与上锥浮冰棱
      writeSpearBox(pm, pIdx++, p1, p2, W * 1.02, W * 1.02, sp.roll);
      writeSpearBox(pm, pIdx++, p3, p4, W * 0.56, W * 0.56, sp.roll + Math.PI * 0.25);
      // 3. 中段蓝冰巨刃 + 针尖锋刃 + 两侧后掠锯齿晶翼
      writeSpearBox(bm, bIdx++, p2, p3, W * 0.86, W * 0.86, sp.roll + Math.PI * 0.25);
      writeSpearBox(bm, bIdx++, p4, p5, W * 0.28, W * 0.28, sp.roll);

      const wingRoot = vMad(p0, dir, L * 0.34);
      const wingL = vAdd(vMad(wingRoot, dir, -L * 0.18), vScale(right, W * 1.45));
      const wingR = vAdd(vMad(wingRoot, dir, -L * 0.18), vScale(right, -W * 1.45));
      writeSpearBox(bm, bIdx++, wingRoot, wingL, W * 0.42, W * 0.34, sp.roll);
      writeSpearBox(bm, bIdx++, wingRoot, wingR, W * 0.42, W * 0.34, sp.roll);
      void up;
    }

    bm.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
    sm.instanceMatrix.needsUpdate = true;
  }, [center[0], center[1], center[2], aimAt[0], aimAt[1], aimAt[2], sec, s]);

  // 冰锥尾部六角魔法霜环 + 尖端流出的凛冽寒气光丝（GlowQuads）
  const glows = useMemo(() => {
    const out: Glow[] = [];
    if (s <= 0.02) return out;
    for (let i = 0; i < HALO_SPEARS.length; i++) {
      const sp = HALO_SPEARS[i]!;
      const hover = Math.sin(sec * 5.2 + sp.phase) * 0.75;
      const tail: V3 = [
        center[0] + sp.xBack,
        center[1] + Math.sin(sp.ang) * sp.ringR,
        center[2] + Math.cos(sp.ang) * sp.ringR * 0.88 + 5.5 + hover,
      ];
      const dir = vNorm(vSub(aimAt, tail));
      const [right, up] = vBasis(dir);
      const ringCenter = vMad(tail, dir, sp.len * 0.22 * s);
      const ringR = sp.width * 1.45 * s;
      // 六角冰霜法阵环
      for (let k = 0; k < 6; k++) {
        const a0 = (k / 6) * Math.PI * 2 + sec * 1.8 + sp.phase;
        const a1 = ((k + 1) / 6) * Math.PI * 2 + sec * 1.8 + sp.phase;
        const q0 = vAdd(ringCenter, vAdd(vScale(right, Math.cos(a0) * ringR), vScale(up, Math.sin(a0) * ringR)));
        const q1 = vAdd(ringCenter, vAdd(vScale(right, Math.cos(a1) * ringR), vScale(up, Math.sin(a1) * ringR)));
        out.push(new Glow(q0, q1, 0.24 * s, RGB_ICE_CYAN, 0.78 * s, 0.7, 0.25));
      }
      // 锥尖炽亮寒光星芒 + 沿锥身拉出的冰蓝流线
      const tip = vMad(tail, dir, sp.len * s);
      const back = vMad(tail, dir, sp.len * 0.35 * s);
      out.push(new Glow(back, tip, 0.26 * s, RGB_WHITE, 0.92 * s, 0.95, 0.35));
      out.push(new Glow(tip, undefined, 1.9 * s, RGB_ICE_BRIGHT, 0.88 * s, 0.9, 0.5));
    }
    return out;
  }, [center[0], center[1], center[2], aimAt[0], aimAt[1], aimAt[2], sec, s]);

  if (s <= 0.01) return null;

  return (
    <group>
      <instancedMesh ref={blueRef} args={[UNIT_BOX, mats.blue, blueCount]} castShadow frustumCulled={false} />
      <instancedMesh ref={packedRef} args={[UNIT_BOX, mats.packed, packedCount]} castShadow frustumCulled={false} />
      <instancedMesh ref={snowRef} args={[UNIT_BOX, mats.snow, snowCount]} castShadow frustumCulled={false} />
      {glows.length > 0 && <GlowQuads items={glows} nearFade={[3.5, 7.0]} renderOrder={34} />}
    </group>
  );
};

// 24 根直接扎入血肉巨山 Boss 三峰与巨口崖壁的巨型冰锥位置表（精准咬合 场景/血肉上山体素.ts 山崖轮廓！）
type ImpaledSpearSpec = {
  /** 冰锥扎入血肉山崖的创口锚点（场景坐标） */
  hit: V3;
  /** 入射方向（由西向东斜插进山体） */
  dir: V3;
  len: number;
  width: number;
  roll: number;
  phase: number;
};

const IMPALED_SPEARS: readonly ImpaledSpearSpec[] = [
  // 中央主峰与巨口上缘（8 根超巨型贯岳冰锥，外露 22+ 格直刺天空与西谷，一眼读出「Boss 浑身扎满冰锥」！）
  { hit: [844, -567, 118], dir: vNorm([0.84, 0.04, -0.38]), len: 34, width: 3.1, roll: 0.2, phase: 0.1 },
  { hit: [847, -561, 125], dir: vNorm([0.82, 0.2, -0.42]), len: 32, width: 2.9, roll: 0.7, phase: 0.4 },
  { hit: [846, -574, 123], dir: vNorm([0.82, -0.18, -0.4]), len: 33, width: 3.0, roll: 1.1, phase: 0.8 },
  { hit: [840, -557, 108], dir: vNorm([0.86, 0.24, -0.26]), len: 30, width: 2.8, roll: 0.4, phase: 1.2 },
  { hit: [840, -579, 107], dir: vNorm([0.86, -0.26, -0.28]), len: 30, width: 2.8, roll: 0.9, phase: 1.6 },
  { hit: [843, -563, 113], dir: vNorm([0.88, 0.12, -0.3]), len: 28, width: 2.6, roll: 1.4, phase: 2.0 },
  { hit: [843, -573, 112], dir: vNorm([0.88, -0.14, -0.28]), len: 28, width: 2.65, roll: 0.3, phase: 2.4 },
  { hit: [850, -567, 131], dir: vNorm([0.8, 0.02, -0.48]), len: 30, width: 2.8, roll: 0.8, phase: 2.8 },
  // 巨口下颚与西墙宽阔肉壁（6 根横斜穿刺，鲜明蓝冰衬在深绛红血肉墙上！）
  { hit: [837, -568, 86], dir: vNorm([0.92, 0.02, -0.2]), len: 31, width: 3.0, roll: 0.5, phase: 3.1 },
  { hit: [838, -560, 93], dir: vNorm([0.9, 0.18, -0.24]), len: 29, width: 2.75, roll: 1.2, phase: 3.5 },
  { hit: [838, -576, 92], dir: vNorm([0.9, -0.2, -0.22]), len: 29, width: 2.75, roll: 0.6, phase: 3.9 },
  { hit: [835, -564, 77], dir: vNorm([0.93, 0.1, -0.18]), len: 27, width: 2.6, roll: 1.0, phase: 4.2 },
  { hit: [835, -574, 76], dir: vNorm([0.93, -0.12, -0.18]), len: 27, width: 2.6, roll: 0.15, phase: 4.6 },
  { hit: [839, -552, 85], dir: vNorm([0.88, 0.28, -0.2]), len: 28, width: 2.65, roll: 0.85, phase: 5.0 },
  // 北翼高塔肉峰（5 根贯峰！）
  { hit: [848, -545, 112], dir: vNorm([0.8, 0.36, -0.34]), len: 31, width: 2.85, roll: 0.35, phase: 5.3 },
  { hit: [844, -548, 99], dir: vNorm([0.84, 0.32, -0.26]), len: 29, width: 2.7, roll: 1.15, phase: 5.7 },
  { hit: [851, -541, 120], dir: vNorm([0.78, 0.38, -0.4]), len: 28, width: 2.6, roll: 0.65, phase: 6.0 },
  { hit: [841, -550, 88], dir: vNorm([0.86, 0.3, -0.2]), len: 27, width: 2.55, roll: 0.25, phase: 0.5 },
  { hit: [849, -552, 122], dir: vNorm([0.82, 0.26, -0.38]), len: 28, width: 2.65, roll: 0.95, phase: 1.1 },
  // 南翼高塔肉峰（5 根贯峰！）
  { hit: [849, -591, 111], dir: vNorm([0.8, -0.37, -0.34]), len: 31, width: 2.85, roll: 0.55, phase: 1.7 },
  { hit: [844, -588, 98], dir: vNorm([0.84, -0.34, -0.26]), len: 29, width: 2.7, roll: 1.35, phase: 2.3 },
  { hit: [852, -595, 119], dir: vNorm([0.78, -0.4, -0.4]), len: 28, width: 2.6, roll: 0.75, phase: 2.9 },
  { hit: [841, -586, 87], dir: vNorm([0.86, -0.3, -0.2]), len: 27, width: 2.55, roll: 0.45, phase: 3.4 },
  { hit: [850, -583, 121], dir: vNorm([0.82, -0.27, -0.38]), len: 28, width: 2.65, roll: 1.05, phase: 4.1 },
];

const RGB_GORE_SPARK: Rgb = hexRgb('#ff3462');

/** 漫画分镜 B：血肉巨山 Boss 浑身扎满 24 根巨型冰锥 + 创口冻霜晶簇 + 寒血飞溅火花与雾气！ */
export const ImpaledBossIceSpears: React.FC<ImpaledBossIceSpearsProps> = ({
  sec,
  impactAgeSec,
  strength = 1,
}) => {
  const s = clamp01(strength);
  const age = Math.max(0, impactAgeSec);
  const blueRef = useRef<THREE.InstancedMesh>(null);
  const packedRef = useRef<THREE.InstancedMesh>(null);
  const snowRef = useRef<THREE.InstancedMesh>(null);

  const mats = useMemo(
    () => ({
      blue: getBlockMaterial('blueIce', { color: '#9eefff', emissive: '#2cb8ff', emissiveIntensity: 0.76, roughness: 0.22 }),
      packed: getBlockMaterial('packedIce', { color: '#d4f3ff', emissive: '#4cc4ff', emissiveIntensity: 0.44, roughness: 0.34 }),
      snow: getBlockMaterial('snow', { color: '#f5fcff', emissive: '#b4e6ff', emissiveIntensity: 0.36, roughness: 0.8 }),
    }),
    [],
  );

  // 每根扎入冰锥：blue 4 块（主刃 + 倒刺双翼 + 创口炸冰刺）、packed 2 块（中段 + 创口冻结冰冠）、snow 2 块（尾柄 + 创口冻雪环）
  const blueCount = IMPALED_SPEARS.length * 4;
  const packedCount = IMPALED_SPEARS.length * 2;
  const snowCount = IMPALED_SPEARS.length * 2;

  useLayoutEffect(() => {
    const bm = blueRef.current;
    const pm = packedRef.current;
    const sm = snowRef.current;
    if (!bm || !pm || !sm) return;

    let bIdx = 0;
    let pIdx = 0;
    let sIdx = 0;

    // 切入前 0.22 秒带极强刚体钉入余震颤动！
    const vibAmp = Math.exp(-age * 11) * 0.42;

    for (let i = 0; i < IMPALED_SPEARS.length; i++) {
      const sp = IMPALED_SPEARS[i]!;
      if (s <= 0.01) {
        for (let k = 0; k < 4; k++) hideInstance(bm, bIdx++);
        for (let k = 0; k < 2; k++) hideInstance(pm, pIdx++);
        for (let k = 0; k < 2; k++) hideInstance(sm, sIdx++);
        continue;
      }

      const [right, up] = vBasis(sp.dir);
      const vib = Math.sin(sec * 72 + sp.phase) * vibAmp;
      const hit: V3 = [
        sp.hit[0] + right[0] * vib * 0.25,
        sp.hit[1] + right[1] * vib * 0.25,
        sp.hit[2] + up[2] * vib * 0.25,
      ];
      // 35% 锥尖已深扎进血肉山体内部，65% 雄壮锥身与锯齿冰翼斜刺裸露在山崖外！
      const L = sp.len * s;
      const W = sp.width * s;
      const tail = vMad(hit, sp.dir, -L * 0.68);
      const tip = vMad(hit, sp.dir, L * 0.32);
      const p1 = vMad(tail, sp.dir, L * 0.2);
      const p2 = vMad(tail, sp.dir, L * 0.48);
      const p3 = vMad(tail, sp.dir, L * 0.78);

      // 尾柄冻雪 + 创口冻雪霜圈
      writeSpearBox(sm, sIdx++, tail, p1, W * 0.68, W * 0.68, sp.roll);
      writeSpearBox(sm, sIdx++, vMad(hit, sp.dir, -1.6), vMad(hit, sp.dir, 0.8), W * 2.15, W * 2.15, sp.roll + 0.5);
      // 下段浮冰 + 创口放射冰冠
      writeSpearBox(pm, pIdx++, p1, p2, W * 1.08, W * 1.08, sp.roll);
      writeSpearBox(pm, pIdx++, vMad(hit, sp.dir, -2.4), vMad(hit, sp.dir, 0.4), W * 1.68, W * 1.68, sp.roll + Math.PI * 0.25);
      // 主蓝冰刃 + 两侧后掠晶翼 + 创口崩裂冰棱
      writeSpearBox(bm, bIdx++, p2, tip, W * 0.88, W * 0.88, sp.roll + Math.PI * 0.25);
      const wingRoot = vMad(tail, sp.dir, L * 0.34);
      writeSpearBox(bm, bIdx++, wingRoot, vAdd(vMad(wingRoot, sp.dir, -L * 0.16), vScale(right, W * 1.45)), W * 0.44, W * 0.34, sp.roll);
      writeSpearBox(bm, bIdx++, wingRoot, vAdd(vMad(wingRoot, sp.dir, -L * 0.16), vScale(right, -W * 1.45)), W * 0.44, W * 0.34, sp.roll);
      writeSpearBox(bm, bIdx++, vMad(hit, sp.dir, -1.2), vAdd(vMad(hit, sp.dir, -4.6), vScale(up, W * 1.55)), W * 0.5, W * 0.42, sp.roll + 0.4);
      void p3;
    }

    bm.instanceMatrix.needsUpdate = true;
    pm.instanceMatrix.needsUpdate = true;
    sm.instanceMatrix.needsUpdate = true;
  }, [sec, age, s]);

  // 24 处穿刺创口的爆裂冰蓝环光 + 溅射暗红血花与寒霜流线（GlowQuads）
  const glows = useMemo(() => {
    const out: Glow[] = [];
    if (s <= 0.02) return out;
    const burst = Math.exp(-age * 2.2);
    const rng = mulberry32(20269914);

    for (let i = 0; i < IMPALED_SPEARS.length; i++) {
      const sp = IMPALED_SPEARS[i]!;
      const wound = vMad(sp.hit, sp.dir, -1.2);
      const [right, up] = vBasis(sp.dir);

      // 创口冰冻炽光（刚切入最爆裂，随后保留寒冰辉芒）
      out.push(new Glow(wound, undefined, (2.4 + burst * 3.8) * s, RGB_ICE_BRIGHT, (0.35 + burst * 0.95) * s, 0.85, 0.7));
      if (burst > 0.08) {
        out.push(new Glow(wound, undefined, lerp(2.2, 8.2, clamp01(age * 2.5)) * s, RGB_ICE_CYAN, burst * 0.72 * s, 0.5, 0.5, 'ring'));
      }

      // 每处创口向外飙射 4 条冰蓝冻晶 & 猩红血光飞沫
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + rng() * 0.8 + sp.phase;
        const radDir = vAdd(vScale(right, Math.cos(ang)), vScale(up, Math.sin(ang)));
        const sprayDir = vNorm(vAdd(vScale(radDir, 0.85), vScale(sp.dir, -0.65)));
        const travel = (1.6 + age * (14 + rng() * 12)) * s;
        const pHead = vMad(wound, sprayDir, travel);
        const pTail = vMad(wound, sprayDir, Math.max(0.2, travel - (2.4 + burst * 3.2)));
        const isBlood = k % 2 === 1;
        const alpha = (isBlood ? 0.88 * burst : 0.32 + 0.68 * burst) * s;
        if (alpha > 0.03) {
          out.push(new Glow(pTail, pHead, (isBlood ? 0.2 : 0.24) * s, isBlood ? RGB_GORE_SPARK : RGB_WHITE, alpha, isBlood ? 0.45 : 0.9, 0.4));
        }
      }
    }
    return out;
  }, [age, s]);

  // 穿刺创口翻涌的冰雾与暗红血雾（DustPuffs，出生在 localSec=0）
  const woundPuffs = useMemo(() => {
    const out: Puff[] = [];
    const rng = mulberry32(20265541);
    for (let i = 0; i < IMPALED_SPEARS.length; i++) {
      const sp = IMPALED_SPEARS[i]!;
      const wound = vMad(sp.hit, sp.dir, -1.6);
      for (let k = 0; k < 2; k++) {
        out.push(
          new Puff({
            sec: rng() * 0.14,
            p: [wound[0] + (rng() - 0.5) * 2.4, wound[1] + (rng() - 0.5) * 2.4, wound[2] + (rng() - 0.5) * 2.4],
            v: [-sp.dir[0] * (5 + rng() * 8), -sp.dir[1] * (5 + rng() * 8) + (rng() - 0.5) * 4, 3.5 + rng() * 5.5],
            drag: 1.8,
            rise: 1.2,
            r0: 1.8 + rng() * 1.4,
            r1: 5.8 + rng() * 3.8,
            grow: 0.45,
            life: 1.8 + rng() * 0.9,
            alpha: 0.42,
            fadeIn: 0.05,
            fadeOut: 0.65,
            color: k === 0 ? RGB_SNOW_MIST : [0.55, 0.2, 0.3],
            colorEnd: RGB_SNOW_MIST_END,
            angle: rng() * Math.PI * 2,
            spin: (rng() - 0.5) * 1.8,
            tex: (i + k) % 4,
            floor: wound[2] - 24,
            stretch: 0.1,
          }),
        );
      }
    }
    return out;
  }, []);

  if (s <= 0.01) return null;

  return (
    <group>
      <instancedMesh ref={blueRef} args={[UNIT_BOX, mats.blue, blueCount]} castShadow frustumCulled={false} />
      <instancedMesh ref={packedRef} args={[UNIT_BOX, mats.packed, packedCount]} castShadow frustumCulled={false} />
      <instancedMesh ref={snowRef} args={[UNIT_BOX, mats.snow, snowCount]} castShadow frustumCulled={false} />
      {woundPuffs.length > 0 && <DustPuffs puffs={woundPuffs} sec={age} renderOrder={22} />}
      {glows.length > 0 && <GlowQuads items={glows} nearFade={[3.5, 7.0]} renderOrder={34} />}
    </group>
  );
};
