// 第四幕：永冬封山（全局 48.00 – 65.40s，段内 0.00 – 17.40s，原生 60fps 古城重做级终战收官！）
// - 0.0–4.4s：暗绿强酸胃液洪流 vs WinterElegy 级百格体素雪龙卷，实时冻碎酸柱卷飞；
// - 4.4–8.6s：吞星紫光射线 vs 雪傀儡泰坦开启 WindConeFx 破风锥硬冲，6.4s 凝雪巨拳砸穿护核骨齿笼（10 帧打击停顿 + 终结 HitBursts + ScreenCracks 放射裂屏 + ShockDistortion + 12 道 360° 霜脊钉岳！）；
// - 8.6–11.9s（悲壮逆转）：紫核无限再生反扑，9.0s 18 条巨触手 + 紫核星爆轰碎泰坦半身（8 帧打击停顿 + ScreenCracks + 红黄心碎裂跌回残血半颗心），10.5s 拖残躯硬冲死死抱核；
// - 11.9–12.3s：0.4 秒暴雪骤停真空定格，正面斜侧近中景凝视半碎南瓜头冰蓝眼焰回光返照 + 头顶半颗红心剧烈颤抖；
// - 12.3–14.4s：3 帧黑白剪影 RGB 撕裂 Impact Frame + 整片暴雪云穹坍塌 + 4 波 1×1×1 厚雪山壳活埋血肉巨山；
// - 14.4–17.4s（尾声）：晴空雪山长眠，零字幕纯画面推进至山巅半埋裂纹南瓜头，最后一缕冰蓝余光轻闪熄灭，静默淡黑收尾。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp, clamp01, easeInOutQuad, easeOutCubic, lerp, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import type { Shock, ShockTube } from '@库/特效/冲击扭曲状态.ts';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstLights, hitBurstShocks, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { ScreenCracks } from '@库/特效/屏幕裂纹叠层.tsx';
import { BoostShockRingFx, WindConeFx, boostRingLights, boostRingShocks, type BoostShockRingSpec, type SpeedDashSpec } from '@库/特效/高速观感.tsx';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { ANCHORS, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import {
  BlizzardDomain,
  BlizzardVortex,
  PermafrostSlamSpikes,
  snowFxLights,
  snowFxShocks,
} from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  GastricAcidDeluge,
  MalignantCounterExplosion,
  NetherStarBeam,
  fleshFxLights,
  fleshFxShocks,
} from '../../特效/血肉技能特效.tsx';
import { act4ActionTime, act4CamAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const FLESH_CORE: V3 = [...ANCHORS.fleshCore];
const ACID_FROM: V3 = [840, -568, 105];
const ACID_TO: V3 = [802, -574, 58];
const ACID_FREEZE_AT: V3 = [822, -571, 82];
const BEAM_FROM: V3 = [841, -568, 102];
const VORTEX_CENTER: V3 = [838, -568, groundSceneZ(838, -568)];
const FIST_SLAM_AT: V3 = [838, -568, 98];
const COUNTER_HIT_AT: V3 = [826, -572, 88];
const BURIED_HEAD_LOC: V3 = [ANCHORS.buriedSummit[0], ANCHORS.buriedSummit[1], ANCHORS.buriedSummit[2] + 1.4];
const ACT4_LIGHTNING_TIMES: readonly number[] = [0.6, 2.8, 5.2, 6.42, 8.95, 12.32, 13.1];

// 墙上时刻 → 对应动作秒（确保两处打击停顿后 8.6s / 9.0s / 10.5s / 11.9s / 12.3s 依然严丝合缝卡准时间线音效！）
const aAt = (wallSec: number): number => act4ActionTime(wallSec);

// 第四幕古城级 HitBurstPlan（6.40s 砸核 & 9.00s 紫核反扑均开启 ScreenCracks 放射裂屏！）
const ACT4_PRIMARY_BURSTS: readonly HitBurstPlan[] = [
  // 1.40s 强酸柱撞入百格雪龙卷冻碎爆晶
  planHitBurst({
    kind: 'shield',
    at: ACID_FREEZE_AT,
    sec: 1.4,
    strength: 1.65,
    dir: [-0.8, 0.2, 0.55],
    normal: [-0.7, 0.3, 0.65],
    ground: groundSceneZ(822, -571),
    seed: 401,
    invert: false,
    cracks: false,
    flash: 4.5,
    sparkScale: 1.0,
    light: { scale: 5.0, distance: 68, decaySec: 0.2 },
  }),
  // 6.40s 凝雪巨拳凌空砸穿护核骨齿笼（终结档 + ScreenCracks 放射裂纹！）
  planHitBurst({
    kind: 'shield',
    at: FIST_SLAM_AT,
    sec: 6.4,
    strength: 3.0,
    dir: [1, 0, -0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(838, -568),
    seed: 410,
    invert: false,
    cracks: true,
    cracksSec: 0.72,
    cracksWidth: 1.35,
    flash: 7.5,
    sparkScale: 1.5,
    light: { scale: 10.0, distance: 120, decaySec: 0.32 },
  }),
  // 9.00s 紫核无限再生反扑轰碎泰坦半身（终结档 + ScreenCracks 裂屏重创！）
  planHitBurst({
    kind: 'strike',
    at: COUNTER_HIT_AT,
    sec: 9.0,
    strength: 3.0,
    dir: [-1, -0.15, 0.15],
    normal: [1, 0.1, 0.25],
    ground: groundSceneZ(826, -572),
    seed: 420,
    invert: false,
    cracks: true,
    cracksSec: 0.85,
    cracksWidth: 1.5,
    debris: true,
    flash: 7.2,
    sparkScale: 1.4,
    light: { scale: 9.5, distance: 115, decaySec: 0.34 },
  }),
  // 12.30s 永冬云穹坍塌封山瞬间极寒核爆
  planHitBurst({
    kind: 'warden',
    at: FLESH_CORE,
    sec: 12.3,
    strength: 3.0,
    dir: [0, 0, -1],
    normal: [-0.4, 0, 0.9],
    ground: groundSceneZ(842, -568),
    seed: 430,
    invert: false,
    cracks: false,
    flash: 8.5,
    sparkScale: 1.6,
    light: { scale: 11.0, distance: 140, decaySec: 0.42 },
  }),
];

// 次级伴随碎屑/火花爆发（不额外占用 ShockDistortion 8 槽预算，确保所有主冲击环清晰折射）
const ACT4_EXTRA_BURSTS: readonly HitBurstPlan[] = [
  // 6.41s 骨齿与暗红肉屑从山腹巨腔喷溅而出
  planHitBurst({
    kind: 'strike',
    at: [840, -568, 100],
    sec: 6.41,
    strength: 2.5,
    dir: [-0.85, 0.1, 0.45],
    normal: [-1, 0, 0.2],
    ground: groundSceneZ(840, -568),
    seed: 411,
    invert: false,
    cracks: false,
    debris: true,
    flash: 2.2,
    sparkScale: 0.45,
    light: { scale: 0, distance: 1, decaySec: 0.05 },
  }),
  // 9.01s 泰坦雪躯崩碎金白电弧火花
  planHitBurst({
    kind: 'clash',
    at: [827, -572, 91],
    sec: 9.01,
    strength: 2.3,
    dir: [-1, 0, 0.3],
    normal: [-1, 0, 0.3],
    ground: groundSceneZ(827, -572),
    seed: 421,
    invert: false,
    cracks: false,
    flash: 4.0,
    sparkScale: 0.85,
    light: { scale: 4.5, distance: 72, decaySec: 0.22 },
  }),
];

const ACT4_HIT_BURSTS: readonly HitBurstPlan[] = [...ACT4_PRIMARY_BURSTS, ...ACT4_EXTRA_BURSTS];

// 古城重做同款定向气爆推冲环：6.4s 砸穿巨腔 + 9.0s 紫核反扑 + 12.3s 暴雪天穹坍塌
const ACT4_BOOST_RINGS: readonly BoostShockRingSpec[] = [
  {
    sec: 6.4,
    at: FIST_SLAM_AT,
    dir: [1, 0, 0.18],
    radius: 26,
    durationSec: 0.68,
    rings: 4,
    style: 'wind',
    intensity: 1.25,
    seed: 441,
  },
  {
    sec: 9.0,
    at: [834, -570, 95],
    dir: [-1, -0.15, 0.12],
    radius: 28,
    durationSec: 0.72,
    rings: 4,
    style: 'knockback',
    intensity: 1.25,
    seed: 442,
  },
  {
    sec: 12.3,
    at: [842, -568, 118],
    dir: [0, 0, -1],
    radius: 42,
    durationSec: 0.9,
    rings: 4,
    style: 'wind',
    intensity: 1.3,
    seed: 443,
  },
];

// 4.4–6.4s 雪傀儡泰坦硬顶吞星紫光射线的高速破风锥轨（按 30 格泰坦体型定制半径与速度流线！）
const titanChargeTorsoAt = (t: number): V3 => {
  const u = easeInOutQuad(clamp01((t - 4.4) / 2.0));
  const x = lerp(798, 828, u);
  const y = lerp(-574, -568, u);
  const jumpArc = Math.sin(clamp01((t - 4.9) / 1.8) * Math.PI) * 10;
  return [x, y, groundSceneZ(x, y) + jumpArc + 16];
};

const ACT4_WIND_CONES: readonly SpeedDashSpec[] = [
  {
    t0: 4.45,
    t1: 6.42,
    posAt: titanChargeTorsoAt,
    minSpeed: 10,
    fullSpeed: 24,
    style: 'wind',
    cone: { radius: 13.5, length: 34, lead: 10, rings: 3, opacity: 1.05 },
    streaks: { count: 48, radiusRange: [8, 22], length: 2.2, width: 0.16, alpha: 1.1 },
    ribbon: { lengthSec: 0.22, width: 4.5, opacity: 0.9 },
    intensity: 1.1,
    seed: 450,
  },
];

// 吞星射线空间扭曲管波 + 凝雪巨拳砸穿空气折射管波
const ACT4_SHOCK_TUBES: readonly ShockTube[] = [
  {
    from: BEAM_FROM,
    to: [796, -574, groundSceneZ(796, -574) + 18],
    startSec: 4.42,
    speed: 140,
    halfWidth: 3.6,
    strength: 1.15,
    chroma: 0.16,
    decaySec: 1.85,
  },
  {
    from: [828, -568, 92],
    to: [865, -567, 114],
    startSec: 6.4,
    speed: 110,
    halfWidth: 5.0,
    strength: 1.35,
    chroma: 0.18,
    decaySec: 0.45,
  },
];

const ACT4_BASE_SHOCKS: readonly Shock[] = [
  ...snowFxShocks({ slamSec: 6.4, slamAt: FIST_SLAM_AT, burialSec: 12.3, burialAt: FLESH_CORE }),
  ...fleshFxShocks({ counterSec: 9.0, counterAt: COUNTER_HIT_AT }),
  ...hitBurstShocks(ACT4_PRIMARY_BURSTS),
  ...boostRingShocks(ACT4_BOOST_RINGS),
];

const blendHex = (a: string, b: string, t: number): string =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp01(t)).getHexString()}`;

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const actionSec = act4ActionTime(sec);
  const cam = act4CamAt(sec);

  // 剧情六阶段界定（按故事秒严格对齐时间线配乐与音效）
  const isVortex = sec < 4.4;
  const isFistSlam = sec >= 4.4 && sec < 8.6;
  const isCounter = sec >= 8.6 && sec < 11.9;
  const isFreeze = sec >= 11.9 && sec < 12.3;
  const isBurial = sec >= 12.3 && sec < 14.4;
  const isPeace = sec >= 14.4;

  // 11.9–12.3s 暴雪骤停真空定格：锁死暴风雪模拟时钟为 11.9，万千雪粒悬停半空！
  const blizzardSimSec = isFreeze ? 11.9 : sec >= 12.3 ? sec - 0.4 : sec;
  const blizzardIntensity = isPeace
    ? lerp(1.0, 0.22, smoothstep(14.4, 16.5, sec))
    : isBurial
      ? 1.28
      : 1.1;
  const skyCollapse = smoothstep(12.3, 14.2, sec);

  // 12.35–14.7s 真实雪山 4 波厚雪壳活埋进度 + 全谷踏雪净土彻底复白
  const burialProgress = smoothstep(12.35, 14.7, sec);
  const snowPurifyRadius = lerp(64, 160, smoothstep(12.3, 14.4, sec));

  // 雪傀儡泰坦动作与姿态（落脚真实斜坡，yaw = -90 正东直面山腹温床核，11.2–11.9s 抱核回眸正对近中景镜头！）
  let titanX = 804;
  let titanY = -574;
  let titanZ = groundSceneZ(804, -574);
  let titanYaw = -90;
  let torsoYaw = 0;
  let titanPitch = 0;
  let waddleRoll = 0;
  let headRot: [number, number, number] = [-6, 0, 0];
  let laPitch = 40;
  let raPitch = 40;
  let laRoll = 22;
  let raRoll = -22;
  let frostFist = 0;
  let damage = 0;
  let eyeFlame = 1.55;
  let hurt = 0;

  if (isVortex) {
    // 0.0–4.4s 稳扎雪坡展开双臂扯起 WinterElegy 级百格体素雪龙卷！
    const braceU = smoothstep(0, 3.8, actionSec);
    titanX = lerp(804, 798, braceU);
    titanY = -574;
    titanZ = groundSceneZ(titanX, titanY);
    laPitch = 96 + Math.sin(actionSec * 5.2) * 8;
    raPitch = 96 - Math.sin(actionSec * 5.2) * 8;
    laRoll = 38;
    raRoll = -38;
    titanPitch = -6;
    torsoYaw = Math.sin(actionSec * 3.8) * 10;
  } else if (isFistSlam) {
    // 4.4–6.4s 硬顶紫光破风突进（x: 798 → 828）腾空蓄拳 → 6.4s 凝雪巨拳砸穿护核骨齿笼（10 帧打击停顿）→ 6.57–8.6s 落坡蓄势
    const a44 = aAt(4.4);
    const a64 = aAt(6.4);
    const a86 = aAt(8.6);
    if (actionSec <= a64) {
      const chargeU = easeInOutQuad(clamp01((actionSec - a44) / Math.max(0.01, a64 - a44)));
      titanX = lerp(798, 828, chargeU);
      titanY = lerp(-574, -568, chargeU);
      const jumpArc = Math.sin(clamp01((actionSec - (a44 + 0.5)) / 1.8) * Math.PI) * 10;
      titanZ = groundSceneZ(titanX, titanY) + jumpArc;
      frostFist = smoothstep(a44 + 0.15, a44 + 1.15, actionSec);
      const windUp = smoothstep(a44 + 0.2, a64 - 0.35, actionSec);
      const slamWhip = easeOutCubic(clamp01((actionSec - (a64 - 0.32)) / 0.32));
      laPitch = lerp(52, 156, windUp) - lerp(0, 114, slamWhip);
      raPitch = laPitch;
      laRoll = lerp(24, 10, slamWhip);
      raRoll = lerp(-24, -10, slamWhip);
      titanPitch = lerp(14, -12, windUp) + lerp(0, 36, slamWhip);
      torsoYaw = lerp(-10, 8, slamWhip);
    } else {
      const landU = smoothstep(a64, a64 + 0.52, actionSec);
      const recoilU = smoothstep(a64 + 0.4, a86, actionSec);
      titanX = lerp(828, 826, recoilU);
      titanY = -568;
      titanZ = groundSceneZ(titanX, titanY) + lerp(5.0, 0, landU);
      frostFist = lerp(1.0, 0.38, smoothstep(a64 + 1.1, a86, actionSec));
      laPitch = lerp(42, 68, landU);
      raPitch = lerp(42, 62, landU);
      titanPitch = lerp(24, 8, landU);
    }
  } else if (isCounter) {
    // 8.6–10.5s 紫核反扑轰碎半身、被震退跪地 → 10.5–11.9s 拖残躯硬冲至 [835, -568] 贴近巨腔口死死抱住温床核！
    const a895 = aAt(8.95);
    const a96 = aAt(9.6);
    const a105 = aAt(10.5);
    const a119 = aAt(11.9);
    const knockU = easeOutCubic(clamp01((actionSec - a895) / Math.max(0.01, a96 - a895)));
    const embraceU = clamp01((actionSec - a105) / Math.max(0.01, a119 - a105));
    const embraceEase = easeInOutQuad(embraceU);
    const turnU = smoothstep(aAt(11.15), a119, actionSec);

    damage = smoothstep(a895, a96, actionSec) * 0.88;
    hurt = sec > 8.95 && sec < 9.8 ? 1 - (sec - 8.95) / 0.85 : 0;

    if (actionSec < a105) {
      titanX = lerp(826, 820, knockU);
      titanY = lerp(-568, -572, knockU);
      titanZ = groundSceneZ(titanX, titanY) - lerp(0, 2.5, knockU);
      titanPitch = lerp(8, 30, knockU);
      waddleRoll = Math.sin(sec * 14) * 3.8 * knockU;
      laPitch = lerp(62, 24, knockU);
      raPitch = lerp(58, 12, knockU);
      headRot = [lerp(-6, 20, knockU), 0, lerp(0, -14, knockU)];
    } else {
      titanX = lerp(820, 835, embraceEase);
      titanY = lerp(-572, -568, embraceEase);
      const startZ = groundSceneZ(820, -572) - 2.5;
      // 11.9s 脚底攀抵 z=79.3：胸口贴紧巨腔口 [835, -568, 92]，南瓜头精准落在 [835, -568, 104]！
      titanZ = lerp(startZ, 79.3, embraceEase);
      titanYaw = lerp(-90, -118, turnU);
      torsoYaw = lerp(0, -22, turnU);
      titanPitch = lerp(30, 10, embraceEase);
      waddleRoll = Math.sin(sec * 12) * 3.0 * (1 - turnU * 0.7);
      laPitch = lerp(24, 114, embraceEase);
      raPitch = lerp(12, 102, embraceEase);
      laRoll = lerp(22, 34, embraceEase);
      raRoll = lerp(-22, -30, embraceEase);
      headRot = [lerp(20, -6, embraceEase), lerp(0, -62, turnU), lerp(-14, -8, embraceEase)];
    }
    eyeFlame = lerp(1.4, 0.45, smoothstep(a895, a105, actionSec)) + embraceEase * 1.9;
  } else if (isFreeze) {
    // 11.9–12.3s 真空定格：残破身躯死死抱核，半碎南瓜头正脸面向 [822, -584, 104]，冰蓝眼焰回光返照燃至最亮！
    damage = 0.88;
    titanX = 835;
    titanY = -568;
    titanZ = 79.3;
    titanYaw = -118;
    torsoYaw = -22;
    titanPitch = 10;
    laPitch = 114;
    raPitch = 102;
    laRoll = 34;
    raRoll = -30;
    headRot = [-6, -62, -8];
    eyeFlame = 2.35;
  } else if (isBurial) {
    damage = 0.92;
    titanX = 835;
    titanY = -568;
    titanZ = 79.3 - burialProgress * 12;
    titanYaw = -118;
    torsoYaw = -22;
    titanPitch = 12;
    laPitch = 114;
    raPitch = 102;
    headRot = [-6, -62, -8];
    eyeFlame = (1 - burialProgress) * 2.1;
  }

  const titanPos: V3 = [titanX, titanY, titanZ];

  // Boss 状态（LivingFleshMountainBoss 严密嵌合在真实 Biomancy 血肉巨山上，绝不变形！）
  const mawDamage = smoothstep(6.38, 6.98, sec);
  const coreOverload = isCounter || isFreeze ? 2.8 : isFistSlam ? 2.1 : 1.35;
  const regenPulse = smoothstep(8.55, 9.25, sec) * (1 - burialProgress);
  const tentacleSweep = (isCounter || isFreeze ? 1.0 : isFistSlam ? 0.72 : 0.65) * (1 - burialProgress);
  const bossHurt =
    (sec > 6.38 && sec < 7.25 ? 1 - (sec - 6.38) / 0.87 : 0) +
    (sec > 1.38 && sec < 1.8 ? (1 - (sec - 1.38) / 0.42) * 0.45 : 0);

  // 技能活跃强度与精确坐标
  const acidStrength = sec < 4.6 ? 1 - smoothstep(3.8, 4.5, actionSec) : 0;
  const acidFrozenRatio = smoothstep(0.85, 2.6, actionSec) * 0.92;
  const vortexStrength =
    sec > 0.35 && sec < 4.7
      ? smoothstep(0.35, 1.3, actionSec) * (1 - smoothstep(4.0, 4.6, actionSec))
      : 0;
  const beamIntensity =
    sec >= 4.4 && sec < 6.45
      ? smoothstep(4.4, 4.72, actionSec) * (1 - smoothstep(6.36, 6.44, sec))
      : 0;
  const beamTo: V3 = [titanX + 4, titanY, titanZ + 18];
  const counterProgress = sec > 8.9 && sec < 11.4 ? clamp01((sec - 8.9) / 1.9) : 0;
  const counterTarget: V3 = [titanX, titanY, titanZ + 18];

  // 合并古城重做全链路动态点光池（停顿中依旧照亮整片真实雪山与血肉峭壁！）
  const fxLights: FxLight[] = isPeace
    ? []
    : [
        ...snowFxLights({
          sec,
          titanPos: [titanX, titanY, titanZ + 18],
          blizzardIntensity,
          lightningTimes: ACT4_LIGHTNING_TIMES,
          ...(vortexStrength > 0.02 ? { vortexCenter: VORTEX_CENTER, vortexStrength } : {}),
          slamSec: 6.4,
          slamAt: FIST_SLAM_AT,
        }),
        ...fleshFxLights({
          sec,
          corePos: FLESH_CORE,
          coreIntensity: coreOverload * (1 - burialProgress),
          ...(beamIntensity > 0.02 ? { beam: { from: BEAM_FROM, to: beamTo, intensity: beamIntensity } } : {}),
          ...(counterProgress > 0.01 && counterProgress < 1
            ? { counter: { center: FLESH_CORE, target: counterTarget, progress: counterProgress } }
            : {}),
        }),
        ...ACT4_HIT_BURSTS.flatMap((p) => hitBurstLights(p, sec)),
        ...boostRingLights(ACT4_BOOST_RINGS, sec),
      ];

  // 3 帧极高对比黑白剪影 RGB 撕裂 Impact Frame（12.30–12.385s）+ 砸核瞬闪 + 暴雪白屏 + 静默淡黑尾声
  const impactFrame = sec >= 12.3 && sec <= 12.385 ? 1.0 : 0;
  const fistFlash = sec >= 6.4 && sec < 6.52 ? (1 - (sec - 6.4) / 0.12) * 0.38 : 0;
  const whiteoutFlash = sec > 12.385 && sec < 12.98 ? (1 - (sec - 12.385) / 0.595) * 0.85 : 0;
  const endFadeBlack = -smoothstep(16.65, 17.38, sec);
  const flashVal = whiteoutFlash > 0.01 ? whiteoutFlash : fistFlash > 0.01 ? fistFlash : endFadeBlack;

  // 天空色彩：永冬暗青 → 过载紫红绝境 → 暴雪封山 → 晴空冬日湛蓝（与第一幕首尾呼应！）
  const skyColor = isPeace
    ? blendHex('#4f7fa8', '#98c9f5', smoothstep(14.4, 16.0, sec))
    : isCounter || isFreeze
      ? blendHex('#192d46', '#2b0b25', smoothstep(8.6, 9.5, sec))
      : '#162b42';
  const fogColor = isPeace
    ? blendHex('#7baad1', '#d2ebff', smoothstep(14.4, 16.0, sec))
    : isCounter || isFreeze
      ? '#481637'
      : '#4d7ca8';

  const post: ToonPostConfig = {
    focusDist: isPeace ? lerp(115, 19, smoothstep(14.4, 17.1, sec)) : isFreeze ? 20.5 : 58,
    focusRange: isPeace ? 28 : isFreeze ? 16 : 62,
    dofBlur: isPeace ? 2.4 : isFreeze ? 1.8 : 1.2,
    outlinePx: isPeace ? 2.1 : 1.9,
    outlineMaxDist: 230,
    outlineColor: '#0e111a',
    bloomThreshold: 0.68,
    bloomIntensity: isPeace ? 0.46 : isFreeze ? 0.95 : 0.86,
    vignette: isPeace ? 0.3 : isFreeze ? 0.54 : 0.46,
    frostVignette: isPeace ? lerp(0.5, 0.08, smoothstep(14.4, 16.2, sec)) : 0.76,
    impactFrame,
    colorGrade: isPeace ? [0.97, 1.01, 1.06] : isCounter || isFreeze ? [1.1, 0.86, 1.08] : [0.94, 1.02, 1.13],
    exposure: 1.04,
    flash: flashVal,
  };

  // 精简心形状态：仅 9.0–10.8s 红黄心剧烈碎裂、10.8–12.3s 残血抖动半颗心，其余全屏纯净零 UI！
  const shatterRedCount = Math.max(1, Math.floor(lerp(68, 1, smoothstep(9.0, 10.65, sec))));
  const shatterGoldCount = Math.max(0, Math.floor(lerp(54, 0, smoothstep(9.0, 9.95, sec))));

  // 尾声山巅半埋裂纹南瓜头的最后一缕冰蓝眼焰余光（15.78s 轻微回闪一次后彻底熄灭）
  const epilogueBaseFlame = lerp(1.15, 0, smoothstep(14.55, 16.35, sec));
  const lastSpark = Math.exp(-(((sec - 15.78) / 0.16) ** 2)) * 0.42;
  const summitEyeFlame = sec < 16.5 ? clamp(epilogueBaseFlame + lastSpark, 0, 1.4) : 0;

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
        fogFar={340}
        post={post}
        shocks={isPeace ? [] : ACT4_BASE_SHOCKS}
        shockTubes={isPeace ? [] : ACT4_SHOCK_TUBES}
        fxLights={fxLights}
      >
        <ambientLight intensity={isPeace ? 0.84 : 0.58} color={isPeace ? '#dcefff' : isCounter || isFreeze ? '#8e3568' : '#8ec4f5'} />
        <directionalLight
          position={[730, -640, 220]}
          intensity={isPeace ? 1.7 : 1.48}
          color={isPeace ? '#fff7eb' : '#d6efff'}
          castShadow
        />

        {/* 真实 Minecraft 1.20.1 雪山地形 + Biomancy 2 血肉上山 + 12.35–14.7s 4 波厚雪活埋封山！ */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={snowPurifyRadius}
          burialProgress={burialProgress}
          terrainGain={isPeace ? 1.08 : 0.98}
        />

        {/* 永冬暴风雪领域（11.9–12.3s 锁时钟骤停定格 0.4s → 12.3s 云穹坍塌 → 14.4s 温柔飘雪） */}
        <BlizzardDomain
          simSec={blizzardSimSec}
          intensity={blizzardIntensity}
          center={[834, -570, groundSceneZ(834, -570)]}
          stormSky={!isPeace}
          skyCollapse={skyCollapse}
          avoidCam={cam.pos}
          lightningTimes={isPeace || isFreeze ? [] : ACT4_LIGHTNING_TIMES}
        />

        {/* 雪傀儡泰坦本体（12.35s 后随漫天厚雪一同封埋山体） */}
        {burialProgress < 0.72 && (
          <SnowGolem
            pose={{
              loc: titanPos,
              yaw: titanYaw,
              pitch: titanPitch,
              waddleRoll,
              torsoYaw,
              headRot,
              leftArm: [laPitch, laRoll],
              rightArm: [raPitch, raRoll],
              scale: 15.5,
            }}
            titan
            frostFist={frostFist}
            damage={damage}
            holyGlow={isFreeze ? 1.0 : 0.46}
            eyeFlame={eyeFlame}
            hurt={hurt}
          />
        )}

        {/* 统一 Boss 形象：真实 Biomancy 血肉巨山动态器官层（随雪埋收束冻结，绝不变形机器人！） */}
        <LivingFleshMountainBoss
          sec={isFreeze ? 11.9 : actionSec}
          awakeProgress={1.0}
          coreOverload={coreOverload}
          mawDamage={mawDamage}
          tentacleSweep={tentacleSweep}
          regenPulse={regenPulse}
          burialProgress={burialProgress}
          hurt={clamp01(bossHurt)}
        />

        {/* 0.0–4.4s：强酸胃液洪流 vs WinterElegy 级百格体素雪龙卷实时冻碎甩飞！ */}
        {acidStrength > 0.02 && (
          <GastricAcidDeluge
            from={ACID_FROM}
            to={ACID_TO}
            sec={actionSec}
            strength={acidStrength}
            frozenRatio={acidFrozenRatio}
          />
        )}
        {vortexStrength > 0.02 && (
          <BlizzardVortex center={VORTEX_CENTER} sec={actionSec} strength={vortexStrength} radius={26} height={82} />
        )}

        {/* 4.4–8.6s：吞星紫光射线 + 凝雪巨拳·霜脊钉岳 12 道 360° 放射锯齿冰脊 */}
        {beamIntensity > 0.02 && (
          <NetherStarBeam
            from={BEAM_FROM}
            to={beamTo}
            sec={actionSec}
            intensity={beamIntensity}
            chargeU={smoothstep(3.95, 4.42, actionSec)}
          />
        )}
        {sec > 6.38 && sec < 9.8 && (
          <PermafrostSlamSpikes
            center={VORTEX_CENTER}
            progress={clamp01((sec - 6.38) / 2.2)}
            sec={sec}
            scale={1.35}
          />
        )}

        {/* 8.9–11.4s：紫核无限再生反扑（18 条巨触手 + 紫核星爆冲击波） */}
        {counterProgress > 0.01 && counterProgress < 1 && (
          <MalignantCounterExplosion center={FLESH_CORE} target={counterTarget} progress={counterProgress} sec={sec} />
        )}

        {/* 古城重做同款战斗特效层：HitBursts + 破风锥 + 气爆推冲环（按故事秒持续爆裂扩散！） */}
        {!isPeace && (
          <>
            <HitBursts plans={ACT4_HIT_BURSTS} sec={sec} cam={cam} bloom={false} smoke={false} />
            <BoostShockRingFx specs={ACT4_BOOST_RINGS} sec={sec} />
            <WindConeFx specs={ACT4_WIND_CONES} sec={sec} />
          </>
        )}

        {/* 14.4–17.4s 尾声：真实新雪山之巅 ANCHORS.buriedSummit 半埋在厚雪中的孤零零裂纹南瓜头，正对镜头微微歪斜！ */}
        {burialProgress > 0.72 && (
          <SnowGolem
            pose={{
              loc: BURIED_HEAD_LOC,
              yaw: 128,
              pitch: 10,
              waddleRoll: -14,
              scale: 6.4,
            }}
            titan
            headOnly
            damage={0.92}
            eyeFlame={summitEyeFlame}
          />
        )}
      </ToonHandDrawnCanvas>

      {/* 古城重做同款屏幕放射裂纹叠层：6.4s 凝雪巨拳砸穿护核骨齿笼 + 9.0s 紫核反扑轰碎半身！ */}
      <ScreenCracks plans={ACT4_HIT_BURSTS} sec={sec} cam={cam} width={seg.width} height={seg.height} />

      {/* 精简界面：零字幕、零 Boss 血条！仅保留 9.0–10.8s 红黄心碎裂与 10.8–12.3s 残血抖动半颗心 */}
      <HudOverlay
        sec={sec}
        malgrumHearts={
          sec >= 9.0 && sec < 10.8
            ? {
                redCount: shatterRedCount,
                goldCount: shatterGoldCount,
                opacity: 1 - smoothstep(10.55, 10.8, sec),
                shattering: true,
              }
            : null
        }
        floatingHearts={
          sec >= 10.8 && sec < 12.3
            ? { xPct: 0.5, yPct: isFreeze ? 0.16 : 0.24, mode: 'halfCritical' }
            : null
        }
      />
    </AbsoluteFill>
  );
});
