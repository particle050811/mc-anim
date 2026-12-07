// 第三幕：暴雪破墙（全局 31.420 – 48.955s，段内 0.000 – 17.535s）
// 100% 纯正「少量关键帧 Live2D 燃剪 + 同框对轰神图 + 9f A/B 碎切 + WinterElegy 三段二值反相冲击帧」：
// - 彻底消灭回合制：角色与巨型体素魔法全部锁在雕塑级定格峰值（仅 5% Live2D 呼吸），8000 粒子低能见度白毛风全速狂啸；
// - 蓄力 4 小节（0.00–9.75s）：3A 泰坦孤立白毛风 → 3B 血肉山咆哮 → 3C 16根巨型冰锥环绕 → 3C-Eye 燃瞳 + 1-3-3-2-1 黑闪断奏；
// - Drop 2 前 3 小节（9.75–17.535s）：
//   3D【二值反相冲击帧 → 血肉山扎满 24 根巨型冰锥稳扛 2.06s】
//   → 9f A/B 碎切 → 3E【同框对轰①：胃酸+血肉墙 vs 雪龙卷+雪崩巨浪+小雪傀儡军团稳扛 2.14s】
//   → 9f A/B 碎切 → 3F【二值反相冲击帧 → 纯白凝雪巨拳砸穿紫光与骨齿笼+12道360°霜脊钉岳稳扛 2.07s】
//   → 9f A/B 碎切 + 3f 血红警告闪撞入第四幕！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstLights, hitBurstShocks, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { ANCHORS, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import {
  AvalancheTide,
  BlizzardDomain,
  BlizzardGolemLegion,
  BlizzardVortex,
  GlacialIceSpearHalo,
  ImpaledBossIceSpears,
  PermafrostSlamSpikes,
} from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  GastricAcidDeluge,
  LivingFleshWall,
  NetherStarBeam,
} from '../../特效/血肉技能特效.tsx';
import {
  accentFlash,
  beatGroove,
  bv1RadialWhiteFlash,
  bv4BlackoutStrobe,
  leanForYaw,
  live2dFreezeSec,
  MUSIC,
  winterImpactPolarity,
} from '../../画面/手书节奏.ts';
import { A3, act3CamAt, act3VisualAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const FLESH_CORE: V3 = [...ANCHORS.fleshCore];
const TITAN_BASE: V3 = onGround(ANCHORS.titanBase[0], ANCHORS.titanBase[1], 0);
// 3E 中央雪龙卷居中于血肉墙与雪崩巨浪的对撞轴心（X=823），挺拔冲天又不遮右侧三峰血肉巨山
const VORTEX_CENTER: V3 = [823, -572, groundSceneZ(823, -572)];
const WALL_CLASH_AT: V3 = [819, -572, groundSceneZ(819, -572) + 12];
const FIST_SLAM_AT: V3 = [837, -569, 99];

// 三大 Drop 2 神图首帧 3D 爆闪与空间折射（与二值冲击帧完美衔接）
const ACT3_BURSTS: readonly HitBurstPlan[] = [
  planHitBurst({
    kind: 'shield',
    at: [842, -568, 102],
    sec: A3.drop2 + 0.23,
    strength: 2.6,
    dir: [1, 0, -0.1],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(842, -568),
    seed: 3301,
    invert: false,
    cracks: false,
    flash: 5.5,
    sparkScale: 1.35,
    light: { scale: 8.5, distance: 110, decaySec: 0.28 },
  }),
  planHitBurst({
    kind: 'clash',
    at: WALL_CLASH_AT,
    sec: A3.splash2,
    strength: 2.8,
    dir: [1, 0, 0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(819, -572),
    seed: 3302,
    invert: false,
    cracks: false,
    flash: 6.5,
    sparkScale: 1.4,
    light: { scale: 9.0, distance: 115, decaySec: 0.3 },
  }),
  planHitBurst({
    kind: 'shield',
    at: FIST_SLAM_AT,
    sec: A3.splash3 + 0.23,
    strength: 3.0,
    dir: [1, 0, -0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(838, -568),
    seed: 3303,
    invert: false,
    cracks: false,
    flash: 7.5,
    sparkScale: 1.5,
    light: { scale: 10.0, distance: 120, decaySec: 0.32 },
  }),
];

const ACT3_SHOCKS = hitBurstShocks(ACT3_BURSTS);

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const vis = act3VisualAt(sec);
  const { panel } = vis;
  const cam = act3CamAt(sec);

  // ====== WinterElegy 三段二值反相冲击帧（3D 冰锥贯岳 + 3F 凝雪巨拳砸核！） ======
  const impactPolarity = winterImpactPolarity(sec, [A3.drop2, A3.splash3]);

  // ====== 转场闪光 / 每个高潮重音 1f 切镜闪光 / 黑闪断奏 / 3f 血红警告闪 ======
  const strobeBlack = bv4BlackoutStrobe(sec, A3.drop2); // Drop 2 前 1-3-3-2-1 断奏黑闪！
  const radWhite = bv1RadialWhiteFlash(sec, [A3.p3aEnd]); // 3B 5f 径向白闪
  const cyanFlash = Math.max(
    accentFlash(sec, A3.p3aMid, 0.034, 0.12), // 3A-2 32.72s 高潮切镜 1f 冰青闪
    accentFlash(sec, A3.p3bEnd, 0.034, 0.14), // 3C-1 36.62s 冰锥环绕 1f 冰青闪
    accentFlash(sec, A3.p3cMid, 0.034, 0.12), // 3C-2 37.92s 万锥齐指 1f 冰青闪
    accentFlash(sec, A3.drop2Mid, 0.034, 0.14), // 3D-2 42.47s 压阵重击 1f 冰青闪
    accentFlash(sec, A3.splash2, 0.04, 0.16), // 3E-1 43.76s 同框对轰 1f 冰青爆闪
    accentFlash(sec, A3.splash2Mid, 0.034, 0.14), // 3E-2 45.06s 震碎血肉墙 1f 冰青闪
    accentFlash(sec, A3.splash3Mid, 0.034, 0.14), // 3F-2 47.66s 巨拳破笼 1f 冰青白闪
  );
  const violetFlash = Math.max(
    accentFlash(sec, A3.p3bMid, 0.034, 0.12), // 3B-2 35.32s 骨齿巨口突进 1f 紫红闪
    accentFlash(sec, A3.splash3Peak, 0.034, 0.12), // 3F-3 48.31s 紫核反扑双击 1f 紫白闪
  );
  const endRedWarn = accentFlash(sec, A3.end - 0.1, 0.1, 0.02); // 撞进幕 4 紫核反噬前 3f 血红预警！

  let flash = 0;
  let flashColor = '#ffffff';
  if (strobeBlack < 0) {
    flash = strobeBlack;
  } else if (endRedWarn > 0.01) {
    flash = endRedWarn;
    flashColor = '#e00000';
  } else if (violetFlash > Math.max(cyanFlash, radWhite)) {
    flash = violetFlash;
    flashColor = '#f0a8ff';
  } else if (cyanFlash > radWhite) {
    flash = cyanFlash;
    flashColor = '#d8fbff';
  } else {
    flash = radWhite;
  }

  // Drop 2 前蓄力微鱼眼加速拉满压迫（近景上限 0.34，避免焦橙南瓜脸畸变）
  const fisheye =
    panel === 'p3cEyeStrobe'
      ? clamp01((sec - A3.p3cEnd) / (A3.drop2 - A3.p3cEnd)) * 0.34
      : impactPolarity !== 0
        ? 0.32
        : 0;

  // 全局节拍时钟：让纯白雪傀儡泰坦与活体血肉巨山 Boss 全程跟随 BAIXO XEQUE 音乐摆动！
  // 静态爆炸/冰脊体素则用稳滑时钟防尖刺闪烁
  const globalSec = sec + MUSIC.breakdownStart;
  const g = beatGroove(globalSec);
  const fxSlowSec = live2dFreezeSec(sec, Math.floor(sec / 1.3) * 1.3, 5.2, 0.25);

  // ====== 按每个高潮切镜切换鲜明动作姿态 + 全程叠加踩拍摇摆律动！ ======
  const isTitanStill = panel === 'p3aTitanStill';
  const isTitanReady = panel === 'p3aTitanReady';
  const isBossRoar = panel === 'p3bBossRoar' || panel === 'p3bBossMaw';
  const isBossMaw = panel === 'p3bBossMaw';
  const isSpearOnly = panel === 'p3cSpearHalo' || panel === 'p3cSpearAim';
  const isSpearAim = panel === 'p3cSpearAim';
  const isEyeStrobe = panel === 'p3cEyeStrobe';
  const isSpearHalo = isSpearOnly || isEyeStrobe;
  const isImpaledSolo = panel === 'p3dImpaledBoss';
  const isImpaledSlam = panel === 'p3dFollowSlam';
  const isImpaled = isImpaledSolo || isImpaledSlam;
  const isTornadoWall = panel === 'p3eClashTornadoWall' || panel === 'p3eClashShatter';
  const isTornadoShatter = panel === 'p3eClashShatter';
  const isFistClash = panel === 'p3fClashFistCore' || panel === 'p3fFistBreak' || panel === 'p3fCoreOverload';
  const isFistBreak = panel === 'p3fFistBreak';
  const isCoreOverload = panel === 'p3fCoreOverload';

  let titanLoc: V3 = TITAN_BASE;
  const titanYaw = -90;
  let fwdLean = 4;
  let torsoYaw = 0;
  let headRot: [number, number, number] = [-4, 0, 0];
  let laPitch = 36;
  let raPitch = 36;
  let laRoll = 26;
  let raRoll = -26;
  let frostFist = 0;

  if (isTitanStill) {
    // 3A-1：三分法宿命对峙，双臂微展蓄势并随鼓点沉稳摇摆
    laPitch = 44;
    raPitch = 30;
    laRoll = 38;
    raRoll = -38;
    torsoYaw = -38;
    headRot = [-2, 30, 0];
    fwdLean = 5;
  } else if (isTitanReady) {
    // 3A-2（32.72s 高潮切镜）：双臂高举迎战起势，俯冲凝视前方！
    laPitch = 94;
    raPitch = 88;
    laRoll = 48;
    raRoll = -48;
    torsoYaw = -22;
    headRot = [6, 12, 0];
    fwdLean = 8;
  } else if (isSpearOnly && !isSpearAim) {
    // 3C-1 万锥环绕：右臂直指东方、左臂高举控阵，露出雕刻南瓜与 3 颗纽扣
    laPitch = 82;
    raPitch = 104;
    laRoll = 36;
    raRoll = -18;
    torsoYaw = -18;
    headRot = [0, 4, 0];
    fwdLean = 4;
  } else if (isSpearAim) {
    // 3C-2（37.92s 高潮切镜）：前倾双臂齐指东方，催动 16 根冰锥锁定血肉巨山！
    laPitch = 118;
    raPitch = 124;
    laRoll = 22;
    raRoll = -22;
    torsoYaw = -12;
    headRot = [-4, 8, 0];
    fwdLean = 12;
  } else if (isEyeStrobe) {
    // 3C-Eye 燃瞳蓄力：微抬头直锁对手与镜头
    laPitch = 76;
    raPitch = 102;
    laRoll = 34;
    raRoll = -18;
    torsoYaw = -10;
    headRot = [2, 0, 0];
    fwdLean = 2;
  } else if (isImpaledSlam) {
    // 3D-2（42.47s 高潮切镜）：双臂猛力下砸压阵，把 24 根冰锥轰得更深！
    titanLoc = onGround(798, -574, 0);
    laPitch = 56;
    raPitch = 58;
    laRoll = 38;
    raRoll = -38;
    torsoYaw = -26;
    headRot = [6, 14, 0];
    fwdLean = 14;
  } else if (isTornadoWall && !isTornadoShatter) {
    // 3E-1 同框对轰①：高举双臂催动雪龙卷与雪崩巨浪
    titanLoc = onGround(799, -574, 0);
    laPitch = 128;
    raPitch = 124;
    laRoll = 52;
    raRoll = -52;
    torsoYaw = -36;
    headRot = [4, 6, 0];
    fwdLean = 5;
  } else if (isTornadoShatter) {
    // 3E-2（45.06s 高潮切镜）：大步前扑双臂怒张震碎血肉巨墙、瞬间冻裂胃酸！
    titanLoc = [803, -574, groundSceneZ(803, -574) + 3.5];
    laPitch = 140;
    raPitch = 136;
    laRoll = 62;
    raRoll = -62;
    torsoYaw = -24;
    headRot = [8, 12, 0];
    fwdLean = 14;
  } else if (isFistClash) {
    // 3F-1/2/3 同框对轰②：3F-1 凌空出拳 → 3F-2 凝雪巨拳贯破骨齿笼 → 3F-3 震击蓄顶直迎紫核反扑！
    titanLoc = isFistBreak
      ? [814, -570, groundSceneZ(814, -570) + 16]
      : isCoreOverload
        ? [811, -571, groundSceneZ(811, -571) + 14]
        : [810, -571, groundSceneZ(810, -571) + 15];
    frostFist = 1.0;
    laPitch = isFistBreak ? 18 : isCoreOverload ? 56 : 28;
    raPitch = isFistBreak ? 128 : isCoreOverload ? 116 : 110;
    laRoll = isFistBreak ? 52 : 44;
    raRoll = isFistBreak ? -6 : -12;
    fwdLean = isFistBreak ? 26 : isCoreOverload ? 16 : 22;
    torsoYaw = isFistBreak ? -18 : -26;
    headRot = [12, 14, 0];
  }

  // 全程叠加 BAIXO XEQUE 音乐摆动（通过 leanForYaw 精确映射到任意朝向的左右肩摇摆 + 踩拍弹性起伏！）
  const grooveAmp = isEyeStrobe ? 0.45 : 1.0;
  const titanGrooveLoc: V3 = [titanLoc[0], titanLoc[1], titanLoc[2] + g.hop * 0.9 * grooveAmp];
  const titanLean = leanForYaw(titanYaw, fwdLean + g.pulse * 4.2 * grooveAmp, g.sway * 7.8 * grooveAmp);
  const titanTorsoYaw = torsoYaw + g.sway * 7.5 * grooveAmp;
  const titanHeadRot: [number, number, number] = [
    headRot[0] + g.pulse * 5.0 * grooveAmp,
    headRot[1] + g.sway * 5.0 * grooveAmp,
    headRot[2] + g.sway * 6.5 * grooveAmp,
  ];
  const titanLeftArm: [number, number] = [
    laPitch + (g.pulse * 12 + g.sway * 8) * grooveAmp,
    laRoll + g.sway * 6 * grooveAmp,
  ];
  const titanRightArm: [number, number] = [
    raPitch + (g.pulse * 12 - g.sway * 8) * grooveAmp,
    raRoll + g.sway * 6 * grooveAmp,
  ];

  const showImpaledSpears = isImpaled || isTornadoWall;

  // 动态光池（按画格精细区分冷暖层次，让暗红血肉巨山、幽紫核光与纯白/冰蓝魔法在暴雪中对比锐利）
  const fxLights: FxLight[] = [
    ...ACT3_BURSTS.flatMap((b) => hitBurstLights(b, sec)),
    {
      at: [titanLoc[0] + 10, titanLoc[1] - 18, titanLoc[2] + 24],
      color: isSpearHalo ? '#d8f4ff' : '#a8ecff',
      intensity: isEyeStrobe ? 95 : isSpearOnly ? 92 : 76,
      distance: 105,
    },
    {
      at: FLESH_CORE,
      color: isFistClash ? '#e46eff' : '#d644ff',
      intensity: isFistClash ? 290 : isBossRoar ? 240 : isImpaled ? 225 : 190,
      distance: 190,
    },
  ];
  if (isTitanStill) {
    // 3A 远山暗红背轮廓补光：让白毛风深处的血肉巨山轮廓与紫核形成宿命压迫
    fxLights.push({ at: [834, -576, 114], color: '#d82246', intensity: 120, distance: 145 });
  }
  if (isBossRoar) {
    // 3B 三峰血肉巨山猩红/幽紫戏剧补光：拉出主峰与南北双峰暗红肉壁、惨白骨齿、狂舞触臂的明暗反差
    fxLights.push(
      { at: [826, -580, 114], color: '#ff2648', intensity: 185, distance: 155 },
      { at: [848, -592, 128], color: '#ff2c4e', intensity: 180, distance: 150 },
      { at: [838, -546, 118], color: '#e61e44', intensity: 150, distance: 145 },
      { at: [858, -567, 138], color: '#a82eff', intensity: 195, distance: 170 },
    );
  }
  if (isSpearHalo) {
    // 3C / 3C-Eye 给焦橙雕刻南瓜脸补一丝克制暖白正面塑形光，防止冰青光把南瓜脸洗白发灰
    fxLights.push({ at: [titanLoc[0] + 12, titanLoc[1] - 8, titanLoc[2] + 25], color: '#fff0dc', intensity: 58, distance: 52 });
  }
  if (isImpaled) {
    // 3D 名场面 B 冷暖对撞布光：三峰暗红雕塑补光 + 冰蓝侧光打亮 24 根贯岳冰锥棱面
    fxLights.push(
      { at: [830, -578, 118], color: '#e82046', intensity: 165, distance: 155 },
      { at: [848, -590, 126], color: '#f02448', intensity: 150, distance: 145 },
      { at: [840, -545, 118], color: '#e62044', intensity: 145, distance: 145 },
      { at: [814, -586, 108], color: '#6ee6ff', intensity: 135, distance: 115 },
      { at: [858, -567, 136], color: '#a82eff', intensity: 165, distance: 160 },
    );
  }
  if (isTornadoWall) {
    fxLights.push(
      { at: [826, -570, 90], color: '#5eff6e', intensity: 140, distance: 92 },
      { at: WALL_CLASH_AT, color: '#9cf0ff', intensity: 105, distance: 85 },
      { at: [832, -576, 86], color: '#ff284c', intensity: 160, distance: 110 },
      { at: [848, -578, 122], color: '#e82248', intensity: 175, distance: 155 },
    );
  }
  if (isFistClash) {
    // 3F 砸核爆点：强冰白拳锋光 + 巨山暗红轮廓光，让纯白凝雪巨拳与紫核/骨齿笼瞬间抓眼
    fxLights.push(
      { at: [824, -584, 103], color: '#eafaff', intensity: 145, distance: 92 },
      { at: [838, -578, 116], color: '#ec2448', intensity: 165, distance: 150 },
    );
  }

  // 分画格微调雾距：保留 8000 粒子白毛风低能见度氛围，同时避免远景血肉三峰被线性雾过度洗灰
  const fogNear = isBossRoar || isImpaled ? 24 : isFistClash ? 24 : isTornadoWall ? 22 : 18;
  const fogFar = isBossRoar ? 215 : isImpaled ? 220 : isTornadoWall ? 210 : isFistClash ? 205 : 175;

  const post: ToonPostConfig = {
    focusDist: isEyeStrobe ? 21.5 : 54,
    focusRange: isEyeStrobe ? 16 : 135,
    dofBlur: isEyeStrobe ? 0.8 : 0.0,
    outlinePx: 1.95,
    outlineMaxDist: 235,
    outlineColor: '#0c1526',
    bloomThreshold: isSpearOnly || isTornadoWall || isImpaled ? 0.78 : 0.72,
    bloomIntensity: isFistClash ? 0.76 : isImpaled ? 0.64 : isSpearOnly || isTornadoWall ? 0.56 : 0.72,
    vignette: 0.42,
    frostVignette: 0.42,
    impactPolarity,
    impactFrame: impactPolarity !== 0 ? 0.8 : 0,
    radialBlur: vis.radialBlur,
    fisheye,
    colorGrade: isBossRoar || isImpaled ? [0.98, 0.99, 1.07] : [0.93, 1.01, 1.11],
    exposure: isTornadoWall ? 0.97 : 1.02,
    flash,
    flashColor,
  };

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor="#90b6d6"
        fogColor="#bdd8ec"
        fogNear={fogNear}
        fogFar={fogFar}
        post={post}
        shocks={ACT3_SHOCKS}
        fxLights={fxLights}
      >
        <ambientLight intensity={0.9} color="#c0ddf4" />
        <directionalLight position={[-120, -95, 155]} intensity={1.6} color="#edf8ff" castShadow />

        {/* 真实 MC 雪原与 Biomancy 血肉上山巨岳 + 踏雪净土 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={isTornadoWall || isFistClash ? 64 : 46}
          terrainGain={1.04}
        />

        {/* 8000 粒子低能见度白毛风暴雪：全速狂啸（与锁姿雕塑主体形成极致 Live2D 反差！） */}
        <BlizzardDomain
          simSec={sec}
          intensity={1.18}
          center={[822, -572, 80]}
          avoidCam={cam.pos}
        />

        {/* 三峰活体 Biomancy 血肉巨山 Boss（全程跟全局拍点 globalSec 摆动：巨口咬合、8 条触臂狂摆、紫核脉动！） */}
        <LivingFleshMountainBoss
          sec={globalSec}
          awakeProgress={
            isTitanStill || isTitanReady
              ? 0.45
              : isSpearHalo
                ? 0.52
                : isImpaled
                  ? 0.52
                  : isFistClash
                    ? 0.46
                    : isTornadoWall
                      ? 0.6
                      : 1.0
          }
          coreOverload={
            isCoreOverload
              ? 3.15
              : isFistClash
                ? 2.75
                : isBossMaw
                  ? 2.65
                  : isImpaled
                    ? 2.15
                    : isBossRoar
                      ? 2.2
                      : isTornadoWall
                        ? 2.15
                        : 1.75
          }
          tentacleSweep={
            isFistBreak
              ? 0.02
              : isCoreOverload
                ? 0.04
                : isImpaled
                  ? 0.1
                  : isFistClash
                    ? 0.04
                    : isSpearHalo
                      ? 0.2
                      : isTornadoWall
                        ? 0.24
                        : isBossMaw
                          ? 0.42
                          : isBossRoar
                            ? 0.78
                            : 0.72
          }
          mawDamage={isCoreOverload ? 0.92 : isFistBreak ? 0.68 : isFistClash ? 0.32 : 0}
          hurt={
            isFistBreak
              ? 0.8
              : isImpaledSlam
                ? 0.72
                : isFistClash
                  ? 0.5
                  : isImpaled
                    ? 0.36
                    : isBossRoar
                      ? 0.24
                      : isTornadoShatter
                        ? 0.48
                        : isTornadoWall
                          ? 0.22
                          : 0
          }
        />

        {/* 纯白雪傀儡泰坦本体（全程跟 BAIXO XEQUE 摆动、零蓝冰甲、零血条、仅 3F 显露纯白压实雪拳！） */}
        {!isBossRoar && !isImpaledSolo && (
          <SnowGolem
            pose={{
              loc: titanGrooveLoc,
              yaw: titanYaw,
              pitch: titanLean.pitch,
              torsoYaw: titanTorsoYaw,
              waddleRoll: titanLean.waddleRoll,
              headRot: titanHeadRot,
              leftArm: titanLeftArm,
              rightArm: titanRightArm,
              scale: 15.5,
            }}
            titan
            frostFist={frostFist}
            eyeFlame={(isEyeStrobe ? 2.1 : 1.7) + g.pulse * 0.22}
            holyGlow={0.32}
            sec={sec}
          />
        )}

        {/* 面板 3C & 3C-Eye：16 根悬浮冰锥随音乐实时旋转脉动 */}
        {isSpearHalo && (
          <GlacialIceSpearHalo
            center={[titanLoc[0] - (isSpearOnly ? 11 : 9), titanLoc[1], titanLoc[2] + (isSpearOnly ? 16 : 15)]}
            aimAt={FLESH_CORE}
            sec={globalSec}
            strength={1.0}
          />
        )}

        {/* 面板 3D & 3E：24 根巨型冰锥深扎血肉三峰 */}
        {showImpaledSpears && (
          <ImpaledBossIceSpears
            sec={fxSlowSec}
            impactAgeSec={isImpaledSlam ? 0.62 : isImpaled ? 0.34 + Math.max(0, sec - A3.drop2) * 0.1 : 0.75}
            strength={1.0}
          />
        )}

        {/* 面板 3E-1/2 同框对轰①：3E-1 势均力敌对撞 → 3E-2 血肉墙震碎飞散、胃酸瞬间冰封！ */}
        {isTornadoWall && (
          <group>
            <GastricAcidDeluge
              from={[840, -568, 105]}
              to={[808, -576, 72]}
              strength={1.12}
              frozenRatio={isTornadoShatter ? 0.78 : 0.32}
              sec={fxSlowSec}
            />
            <BlizzardVortex
              center={VORTEX_CENTER}
              strength={isTornadoShatter ? 0.96 : 0.8}
              sec={globalSec}
              height={78}
              radius={11.5}
              avoidCam={cam.pos}
            />
            <LivingFleshWall
              startX={838}
              endX={821}
              centerY={-572}
              progress={isTornadoShatter ? 1.03 : 0.96}
              sec={fxSlowSec}
              width={42}
              height={24}
            />
            <AvalancheTide
              startX={798}
              endX={820}
              centerY={-572}
              progress={isTornadoShatter ? 1.0 : 0.9}
              sec={fxSlowSec}
              width={38}
              height={24}
            />
            <BlizzardGolemLegion originX={801} centerY={-574} localSec={2.4 + (sec - A3.splash2) * 0.4} />
          </group>
        )}

        {/* 面板 3F-1/2/3 同框对轰②：3F-1 砸偏紫光 → 3F-2 凝雪巨拳轰穿骨齿笼 + 霜脊怒爆 → 3F-3 紫核暴走反扑！ */}
        {isFistClash && (
          <group>
            <NetherStarBeam
              from={[841, -568, 102]}
              to={isCoreOverload ? [752, -555, 134] : [730, -525, 148]}
              intensity={isCoreOverload ? 1.2 : 0.9}
              sec={globalSec}
            />
            <PermafrostSlamSpikes
              center={[842, -568, groundSceneZ(842, -568)]}
              progress={isFistBreak || isCoreOverload ? 0.96 : 0.82}
              sec={fxSlowSec}
              scale={isFistBreak ? 0.84 : 0.76}
            />
          </group>
        )}

        {/* 古城级 3D 命中爆闪与碎屑 */}
        <HitBursts plans={ACT3_BURSTS} sec={sec} />
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
