// 第三幕：暴雪破墙（全局 31.50 – 48.00s，段内 0.00 – 16.50s，原生 60fps 对标古城重做打击感！）
// - 0.0–4.1s：零字幕零血条，仅 0–1.8s 淡出残余红黄心；雪傀儡泰坦在真实雪谷 [796, -574] 破雪暴涨落地，触发气爆环 + 干雷 + 永冬暴风雪锁天气 + 踏雪净土推至 45 格；
// - 4.1–6.5s：反打三峰 Biomancy 血肉巨山活化咆哮（LivingFleshMountainBoss，绝不变形机器人），巨口张开、8 条崖壁巨触臂狂舞、14 只原生 FleshBlob 沿真坡倾巢而出；
// - 6.5–9.5s：攻防同步不站桩！强化雪傀儡军团踩雪坡冲锋对撞肉块潮，泰坦轮臂轰出 12 颗冰棘巨球，每发砸崖触发古城级 HitBursts 火花碎屑与动态光闪；
// - 9.5–16.5s（Drop 2）：20 格活体血肉墙 + 骨刺巨舌 vs 26 格覆世雪崩巨浪，11.7s 轰然撞碎触发 8 帧打击停顿 + 多层 HitBursts + 全屏折射波 + 踏雪冲破 60 格！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeInOutQuad, easeOutCubic, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstLights, hitBurstShocks, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { BoostShockRingFx, WindConeFx, boostRingLights, boostRingShocks, type BoostShockRingSpec, type SpeedDashSpec } from '@库/特效/高速观感.tsx';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob } from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { ANCHORS, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import {
  AvalancheTide,
  BlizzardDomain,
  BlizzardGolemLegion,
  TitanSnowballBarrage,
  snowFxLights,
  snowFxShocks,
} from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  LivingFleshWall,
  MountainTongueAndSpikes,
  fleshFxLights,
  fleshFxShocks,
} from '../../特效/血肉技能特效.tsx';
import { act3ActionTime, act3CamAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const FLESH_CORE: V3 = [...ANCHORS.fleshCore];
const TITAN_BASE_X = ANCHORS.titanBase[0];
const TITAN_BASE_Y = ANCHORS.titanBase[1];
const TITAN_AWAKEN_AT: V3 = onGround(TITAN_BASE_X, TITAN_BASE_Y, 4);
const WALL_CLASH_AT: V3 = [817, -572, groundSceneZ(817, -572) + 12];
const ACT3_LIGHTNING_TIMES: readonly number[] = [1.72, 2.35, 5.1, 8.2, 11.72, 13.8];

// 14 只沿真实山坡倾巢而出的原生 Biomancy 血肉块（确定性排布，严禁 Math.random）
const BLOB_SWARM = (() => {
  const rng = mulberry32(20260314);
  const skins = ['primordial', 'hostile', 'watcher'] as const;
  return Array.from({ length: 14 }, (_, i) => ({
    startX: 834 + (rng() - 0.5) * 6,
    endX: 804 + (rng() - 0.5) * 6,
    y: -592 + (i / 13) * 38 + (rng() - 0.5) * 3.5,
    delay: i * 0.14,
    dur: 3.6 + rng() * 1.1,
    scale: 1.85 + rng() * 0.95,
    hopFreq: 4.5 + rng() * 2.5,
    yawJitter: (rng() - 0.5) * 18,
    skin: skins[i % 3]!,
  }));
})();

// 8 发巨型雪球砸中血肉山崖的精准爆点与时刻（对齐时间线 7.0s / 7.6s / 8.2s 爆炸碎冰音效）
const BARRAGE_HITS: readonly { sec: number; at: V3; seed: number }[] = [
  { sec: 7.0, at: [838, -568, 100], seed: 301 },
  { sec: 7.35, at: [841, -576, 94], seed: 302 },
  { sec: 7.6, at: [840, -560, 106], seed: 303 },
  { sec: 7.95, at: [843, -572, 111], seed: 304 },
  { sec: 8.2, at: [839, -565, 97], seed: 305 },
  { sec: 8.55, at: [842, -578, 102], seed: 306 },
  { sec: 8.85, at: [840, -562, 108], seed: 307 },
  { sec: 9.15, at: [841, -570, 95], seed: 308 },
];

// 古城重做同款多层次 HitBurstPlan：主爆（含空间折射冲击环）与次级碎屑/伴随火花分开建表，防止超过 ShockDistortion 8 槽上限
const ACT3_PRIMARY_BURSTS: readonly HitBurstPlan[] = [
  planHitBurst({
    kind: 'shield',
    at: TITAN_AWAKEN_AT,
    sec: 1.7,
    strength: 2.3,
    dir: [0, 0, -1],
    normal: [0, 0, 1],
    ground: groundSceneZ(TITAN_BASE_X, TITAN_BASE_Y),
    seed: 300,
    invert: false,
    cracks: false,
    flash: 5.5,
    sparkScale: 1.35,
    light: { scale: 6.5, distance: 85, decaySec: 0.24 },
  }),
  ...BARRAGE_HITS.map((h, i) =>
    planHitBurst({
      kind: 'shield',
      at: h.at,
      sec: h.sec,
      strength: i % 2 === 0 ? 1.85 : 1.45,
      dir: [1, 0, -0.1],
      normal: [-1, 0, 0.25],
      ground: groundSceneZ(h.at[0], h.at[1]),
      seed: h.seed,
      invert: false,
      cracks: false,
      flash: 4.2,
      sparkScale: 0.9,
      light: { scale: 5.0, distance: 62, decaySec: 0.18 },
    }),
  ),
  // 11.70s Drop 2 核爆对撞主爆：冰蓝电弧终结闪光 + 空间折射波
  planHitBurst({
    kind: 'shield',
    at: WALL_CLASH_AT,
    sec: 11.7,
    strength: 2.9,
    dir: [1, 0, 0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(817, -572),
    seed: 390,
    invert: false,
    cracks: false,
    flash: 7.0,
    sparkScale: 1.45,
    light: { scale: 9.0, distance: 110, decaySec: 0.3 },
  }),
];

const ACT3_EXTRA_BURSTS: readonly HitBurstPlan[] = [
  ...BARRAGE_HITS.map((h) =>
    planHitBurst({
      kind: 'strike',
      at: h.at,
      sec: h.sec + 0.02,
      strength: 1.4,
      dir: [-1, 0, 0.3],
      normal: [-1, 0, 0.2],
      ground: groundSceneZ(h.at[0], h.at[1]),
      seed: h.seed + 50,
      invert: false,
      cracks: false,
      flash: 1.8,
      sparkScale: 0.35,
      debris: true,
      light: { scale: 0, distance: 1, decaySec: 0.05 },
    }),
  ),
  // 11.70s Drop 2 伴随暗红血肉崩碎屑 + 金白动能对撞火花
  planHitBurst({
    kind: 'strike',
    at: [819, -572, WALL_CLASH_AT[2] + 2],
    sec: 11.71,
    strength: 2.4,
    dir: [1, 0, 0.35],
    normal: [-0.8, 0, 0.5],
    ground: groundSceneZ(819, -572),
    seed: 391,
    invert: false,
    cracks: false,
    flash: 2.4,
    sparkScale: 0.45,
    debris: true,
    light: { scale: 0, distance: 1, decaySec: 0.05 },
  }),
  planHitBurst({
    kind: 'clash',
    at: [817, -572, WALL_CLASH_AT[2] - 2],
    sec: 11.7,
    strength: 2.2,
    dir: [0, 0, 1],
    normal: [0, 0, 1],
    ground: groundSceneZ(817, -572),
    seed: 392,
    invert: false,
    cracks: false,
    flash: 4.5,
    sparkScale: 0.9,
    light: { scale: 4.0, distance: 70, decaySec: 0.2 },
  }),
];

const ACT3_HIT_BURSTS: readonly HitBurstPlan[] = [...ACT3_PRIMARY_BURSTS, ...ACT3_EXTRA_BURSTS];

// 古城重做同款定向气爆推冲环：1.70s 泰坦破雪降世冲天环 + 11.70s 雪崩轰穿血肉墙冲击环
const ACT3_BOOST_RINGS: readonly BoostShockRingSpec[] = [
  {
    sec: 1.7,
    at: onGround(TITAN_BASE_X, TITAN_BASE_Y, 2),
    dir: [0, 0, 1],
    radius: 26,
    durationSec: 0.65,
    rings: 4,
    style: 'wind',
    intensity: 1.15,
    seed: 311,
  },
  {
    sec: 11.7,
    at: WALL_CLASH_AT,
    dir: [1, 0, 0.22],
    radius: 30,
    durationSec: 0.72,
    rings: 4,
    style: 'wind',
    intensity: 1.25,
    seed: 312,
  },
];

// 雪崩巨浪前锋破风气罩（10.2–11.72s 伴随 26 格覆世白潮滚滚压境！）
const ACT3_WIND_CONES: readonly SpeedDashSpec[] = [
  {
    t0: 10.2,
    t1: 11.74,
    posAt: (t) => {
      const u = clamp01((t - 10.2) / 1.5);
      const x = lerp(800, 818, u);
      return [x, -572, groundSceneZ(x, -572) + 12];
    },
    minSpeed: 6,
    fullSpeed: 13,
    style: 'wind',
    cone: { radius: 13.5, length: 22, lead: 4.5, rings: 3, opacity: 0.85 },
    streaks: { count: 40, radiusRange: [8, 22], length: 1.9, width: 0.15, alpha: 0.95 },
    ribbon: { lengthSec: 0.2, width: 4.2, opacity: 0.75 },
    intensity: 1.0,
    seed: 320,
  },
];

// Drop 2 对撞瞬间向前轰穿空气的折射管波
const ACT3_SHOCK_TUBES: readonly ShockTube[] = [
  {
    from: [802, -572, groundSceneZ(802, -572) + 14],
    to: [844, -568, 98],
    startSec: 11.7,
    speed: 96,
    halfWidth: 4.5,
    strength: 1.25,
    chroma: 0.16,
    decaySec: 0.42,
  },
];

const ACT3_BASE_SHOCKS: readonly Shock[] = [
  ...snowFxShocks({ awakenSec: 1.7, awakenAt: TITAN_AWAKEN_AT, clashSec: 11.7, clashAt: WALL_CLASH_AT }),
  ...fleshFxShocks({ wallImpactSec: 11.7, wallImpactAt: WALL_CLASH_AT }),
  ...hitBurstShocks(ACT3_PRIMARY_BURSTS),
  ...boostRingShocks(ACT3_BOOST_RINGS),
];

const blendHex = (a: string, b: string, t: number): string =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp01(t)).getHexString()}`;

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const actionSec = act3ActionTime(sec);
  const cam = act3CamAt(sec);

  // 1.7s 泰坦轰然落地，强制锁定永冬暴风雪 + 踏雪净土瞬间推开至 45 格，11.7s 破墙再推过 60 格！
  const awakenU = easeOutCubic(clamp01((actionSec - 0.45) / 1.25));
  const blizzardPower = smoothstep(1.35, 2.35, sec);
  const snowPurifyRadius = lerp(0, 45, smoothstep(1.62, 3.3, sec)) + lerp(0, 19, smoothstep(11.68, 13.8, sec));

  // 4.1–6.5s 血肉巨山活化咆哮（全程真实 Biomancy 山体 + LivingFleshMountainBoss 动态器官层）
  const awakeProgress = lerp(0.25, 1.0, smoothstep(4.1, 6.2, actionSec));
  const coreOverload = 1.15 + smoothstep(4.1, 6.2, actionSec) * 0.45 + smoothstep(9.3, 11.7, actionSec) * 0.75;
  const tentacleSweep = smoothstep(4.2, 6.0, actionSec) * (0.45 + 0.55 * smoothstep(9.2, 11.6, actionSec));
  const regenPulse = sec > 12.0 ? (Math.sin((sec - 12.0) * 5.5) * 0.5 + 0.5) * 0.65 : 0;

  // Boss 受击红闪（每次巨型雪球砸崖 + Drop 2 破墙瞬闪）
  let bossHurt = sec > 11.68 && sec < 12.45 ? 1 - (sec - 11.68) / 0.77 : 0;
  for (const h of BARRAGE_HITS) {
    if (sec >= h.sec && sec < h.sec + 0.24) {
      bossHurt = Math.max(bossHurt, (1 - (sec - h.sec) / 0.24) * 0.68);
    }
  }

  // 雪傀儡泰坦动作编排（落脚真实雪谷 onGround，面朝正东 yaw = -90 直面百格血肉巨山！）
  const titanScale = lerp(1.6, 15.5, awakenU);
  let titanX: number = TITAN_BASE_X;
  const titanY: number = TITAN_BASE_Y;
  let titanDz = 0;
  let titanPitch = 0;
  let torsoYaw = 0;
  let waddleRoll = Math.sin(actionSec * 3.4) * 1.8;
  let laPitch = 18;
  let raPitch = 18;
  let laRoll = 22;
  let raRoll = -22;

  if (actionSec < 4.1) {
    // 0.0–1.7s 破雪暴涨跃起 → 1.7s 重踏落地震波 + 双臂张开召唤永冬暴风雪！
    const leapArc = Math.sin(clamp01((actionSec - 0.55) / 1.15) * Math.PI) * 7.5;
    const landSquash = actionSec > 1.7 && actionSec < 2.15 ? -Math.sin(((actionSec - 1.7) / 0.45) * Math.PI) * 1.8 : 0;
    titanDz = leapArc + landSquash;
    const spreadU = smoothstep(1.65, 2.35, actionSec);
    laPitch = lerp(45, 78, spreadU);
    raPitch = lerp(45, 78, spreadU);
    laRoll = lerp(18, 42, spreadU);
    raRoll = lerp(-18, -42, spreadU);
    titanPitch = lerp(10, -6, spreadU);
  } else if (actionSec < 6.2) {
    // 4.1–6.2s 凝神迎战苏醒血肉巨山，双拳蓄势微沉呼吸，绝不站桩发呆
    const guardU = smoothstep(4.1, 4.9, actionSec);
    laPitch = lerp(78, 56, guardU) + Math.sin(actionSec * 4.2) * 5;
    raPitch = lerp(78, 62, guardU) - Math.sin(actionSec * 4.2) * 5;
    laRoll = 20;
    raRoll = -20;
    titanPitch = 6 + Math.sin(actionSec * 3.2) * 2;
  } else if (actionSec < 9.5) {
    // 6.2–9.5s 高速轮臂轰出 12 颗冰棘巨球（带肩腰联动扭转，发力干脆利落！）
    const rapid = actionSec - 6.2;
    const punchWave = Math.sin(rapid * 15.5);
    laPitch = 82 + punchWave * 44;
    raPitch = 82 - punchWave * 44;
    torsoYaw = punchWave * 16;
    titanPitch = 10 + Math.abs(punchWave) * 4;
    waddleRoll = punchWave * 4.5;
  } else if (actionSec < 12.05) {
    // 9.5–10.2s 深蹲插手雪地蓄力 → 10.2–10.75s 爆发双臂狂掀 26 格雪崩巨浪 → 11.7s 停顿定格巅峰张力！
    const squatU = smoothstep(9.5, 10.15, actionSec);
    const heaveU = easeOutCubic(clamp01((actionSec - 10.2) / 0.58));
    titanDz = lerp(0, -2.4, squatU) + lerp(0, 3.6, heaveU) - smoothstep(10.9, 11.5, actionSec) * 1.2;
    laPitch = lerp(58, -32, squatU) + lerp(0, 180, heaveU);
    raPitch = laPitch;
    laRoll = lerp(20, 30, heaveU);
    raRoll = lerp(-20, -30, heaveU);
    titanPitch = lerp(8, 24, squatU) - lerp(0, 38, heaveU);
  } else {
    // 12.2–16.5s 暴雪破墙后迈出沉重有力的步伐踏雪东进（796 → 804），无缝衔接到第四幕！
    const marchU = easeInOutQuad(clamp01((actionSec - 12.05) / 4.2));
    titanX = lerp(TITAN_BASE_X, 804, marchU);
    const stride = (actionSec - 12.05) * 4.8;
    titanDz = Math.abs(Math.sin(stride)) * 1.05;
    waddleRoll = Math.sin(stride) * 4.2;
    laPitch = 64 + Math.sin(stride) * 26;
    raPitch = 64 - Math.sin(stride) * 26;
    torsoYaw = Math.sin(stride) * 7;
    titanPitch = 8;
  }

  const titanPos: V3 = onGround(titanX, titanY, titanDz);
  const titanZ = titanPos[2];

  // 20 格血肉墙 vs 26 格覆世雪崩巨浪（沿 X 轴贴合真实地形起伏推进，11.70s 精确碰撞并停顿 8 帧！）
  const wallProgress = actionSec < 9.5 ? 0 : (actionSec - 9.5) / 2.2;
  const avalancheProgress = actionSec < 10.2 ? 0 : (actionSec - 10.2) / 1.5;
  const tongueProgress = clamp01((actionSec - 9.65) / 2.2);

  // 合并古城重做全链路动态点光池（雪魔法灯 + 血肉核心灯 + HitBursts 瞬爆灯 + BoostShockRing 灯）
  const fxLights: FxLight[] = [
    ...snowFxLights({
      sec,
      titanPos: [titanX, titanY, titanZ + 18],
      blizzardIntensity: blizzardPower * 1.05,
      lightningTimes: ACT3_LIGHTNING_TIMES,
    }),
    ...fleshFxLights({
      sec,
      corePos: FLESH_CORE,
      coreIntensity: coreOverload,
    }),
    ...ACT3_HIT_BURSTS.flatMap((p) => hitBurstLights(p, sec)),
    ...boostRingLights(ACT3_BOOST_RINGS, sec),
  ];

  // 天色在泰坦落地瞬间骤转为狂啸永冬暴风雪冰青暗天
  const skyColor = blendHex('#1a0712', '#17304b', blizzardPower);
  const fogColor = blendHex('#2d0b1a', '#5383b0', blizzardPower);
  const impactFlash =
    (sec > 1.67 && sec < 1.98 ? (1 - Math.abs(sec - 1.75) / 0.23) * 0.48 : 0) +
    (sec > 11.68 && sec < 12.02 ? (1 - Math.abs(sec - 11.74) / 0.28) * 0.34 : 0);

  const post: ToonPostConfig = {
    focusDist: sec < 4.1 ? 38 : sec < 6.5 ? 86 : 62,
    focusRange: 64,
    dofBlur: 1.15,
    outlinePx: 1.95,
    outlineMaxDist: 230,
    outlineColor: '#0c101c',
    bloomThreshold: 0.72,
    bloomIntensity: 0.8,
    vignette: 0.42,
    frostVignette: blizzardPower * 0.68,
    colorGrade: [lerp(1.06, 0.94, blizzardPower), lerp(0.92, 1.03, blizzardPower), lerp(0.96, 1.14, blizzardPower)],
    exposure: 1.05,
    flash: clamp(impactFlash, 0, 0.85),
  };

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={34}
        fogFar={310}
        post={post}
        shocks={ACT3_BASE_SHOCKS}
        shockTubes={ACT3_SHOCK_TUBES}
        fxLights={fxLights}
      >
        <ambientLight intensity={0.6} color={blizzardPower > 0.45 ? '#96cbf5' : '#7a2f4d'} />
        <directionalLight position={[730, -640, 215]} intensity={1.55} color="#d8f0ff" castShadow />

        {/* 真实 Minecraft 1.20.1 雪山地形 + Biomancy 2 血肉上山体素 + 踏雪净土实时推进 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={snowPurifyRadius}
          terrainGain={lerp(0.88, 1.04, blizzardPower)}
        />

        {/* 领域被动：永冬暴风雪锁天气 */}
        <BlizzardDomain
          simSec={sec}
          intensity={blizzardPower * 1.05}
          center={[816, -572, groundSceneZ(816, -572)]}
          stormSky={blizzardPower > 0.25}
          avoidCam={cam.pos}
          lightningTimes={ACT3_LIGHTNING_TIMES}
        />

        {/* 主角：30 格雪傀儡泰坦（立足真实雪谷，yaw = -90 正东直面百格血肉巨山！） */}
        <SnowGolem
          pose={{
            loc: titanPos,
            yaw: -90,
            pitch: titanPitch,
            waddleRoll,
            torsoYaw,
            headRot: [-6, 0, 0],
            leftArm: [laPitch, laRoll],
            rightArm: [raPitch, raRoll],
            scale: titanScale,
          }}
          titan
          holyGlow={0.44}
          eyeFlame={1.55}
        />

        {/* 统一 Boss 形象：真实 Biomancy 血肉巨山动态器官层（绝不变形机器人！） */}
        <LivingFleshMountainBoss
          sec={actionSec}
          awakeProgress={awakeProgress}
          coreOverload={coreOverload}
          mawDamage={0}
          tentacleSweep={tentacleSweep}
          regenPulse={regenPulse}
          burialProgress={0}
          hurt={bossHurt}
        />

        {/* 原生 Biomancy 血肉块潮沿真实雪坡倾巢冲锋，与强化雪傀儡军团正面绞杀！ */}
        {actionSec > 5.0 && actionSec < 11.75 && (
          <group>
            {BLOB_SWARM.map((b, i) => {
              const u = clamp01((actionSec - 5.0 - b.delay) / b.dur);
              if (u <= 0.001) return null;
              const bx = lerp(b.startX, b.endX, u);
              const hopZ = Math.abs(Math.sin(actionSec * b.hopFreq + i * 1.7)) * 1.85;
              return (
                <group key={`blob-${i}`} position={onGround(bx, b.y, hopZ)} scale={[b.scale, b.scale, b.scale]}>
                  <FleshBlob
                    pose={{ loc: [0, 0, 0], yaw: 90 + b.yawJitter }}
                    variant={{ skin: b.skin }}
                    sec={actionSec + i * 0.23}
                  />
                </group>
              );
            })}
          </group>
        )}

        {/* 暴雪塑军强化雪傀儡团（沿真雪坡向东冲锋）+ 12 颗冰棘巨型雪球连珠炮 */}
        {actionSec > 6.0 && (
          <BlizzardGolemLegion originX={806} centerY={-574} localSec={actionSec - 6.0} facingYaw={-90} />
        )}
        {actionSec > 6.2 && (
          <TitanSnowballBarrage
            from={[titanX + 7, titanY, titanZ + 17]}
            to={FLESH_CORE}
            localSec={actionSec - 6.2}
            count={12}
          />
        )}

        {/* Drop 2 核爆对撞：20 格活体血肉墙 + 山崖骨刺巨舌 vs 26 格覆世雪崩巨浪 */}
        {actionSec > 9.5 && (
          <LivingFleshWall startX={838} endX={816} centerY={-572} progress={wallProgress} sec={actionSec} width={54} height={22} />
        )}
        {actionSec > 9.65 && actionSec < 14.2 && (
          <MountainTongueAndSpikes
            origin={[840, -568, 94]}
            target={[804, -574, groundSceneZ(804, -574) + 10]}
            progress={tongueProgress}
            sec={actionSec}
          />
        )}
        {actionSec > 10.2 && (
          <AvalancheTide startX={800} endX={818} centerY={-572} progress={avalancheProgress} sec={actionSec} width={56} height={26} />
        )}

        {/* 古城重做同款战斗特效层：HitBursts + 气爆推冲环 + 破风气罩（按故事秒 sec 照走，停顿中爆裂扩散！） */}
        <HitBursts plans={ACT3_HIT_BURSTS} sec={sec} cam={cam} bloom={false} smoke={false} />
        <BoostShockRingFx specs={ACT3_BOOST_RINGS} sec={sec} />
        <WindConeFx specs={ACT3_WIND_CONES} sec={sec} />
      </ToonHandDrawnCanvas>

      {/* 精简界面：严禁字幕与 Boss 血条！仅开头 0–1.8s 淡出残余满屏红黄心 */}
      <HudOverlay
        sec={sec}
        malgrumHearts={
          sec < 1.8
            ? { redCount: 72, goldCount: 64, opacity: 1 - smoothstep(1.15, 1.8, sec) }
            : null
        }
      />
    </AbsoluteFill>
  );
});
