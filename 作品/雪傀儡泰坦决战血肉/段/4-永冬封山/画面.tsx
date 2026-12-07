// 第四幕：永冬封山（全局 48.955 – 65.400s，段内 0.000 – 16.445s）
// 100% 纯正「少量关键帧 Live2D 燃剪 + 9f A/B 碎切 + 真空死寂定格 + WinterElegy 三段二值反相冲击帧 + 晴日雪山孤南瓜尾声」：
// - 全程零字幕、零泰坦/Boss 血条、零 2D 画面中心黑裂纹（ScreenCracks 已彻底移除）！
// - 4A 零距紫核反噬同框神图（18 条巨触须绞缠+紫核星爆震碎泰坦右臂）→ 9f A/B 碎切
// - 4B 独臂泰坦残立白毛风 + 零帧 1.35× 突进裂纹南瓜特写
// - 4C 5f 径向白闪 → 残存左臂死抱暴走紫核、寒霜蔓延
// - 4D 永冬天穹合围鱼眼蓄力 → 4E 精确 1 拍 0.65s 真空死寂（8000 雪粒完全静止！）
// - 4F 三段二值反相冲击帧 (+1→-1→+1) + RGB 撕裂 → 两波万丈雪山活埋血肉巨山
// - 4G 低音骤断·晴空清雾三峰雪山（fogFar=340）+ 山顶半埋歪斜裂纹南瓜头静默淡黑收尾！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01, lerp, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstLights, hitBurstShocks, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { ANCHORS, groundSceneZ } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { AvalancheTide, BlizzardDomain, PermafrostSlamSpikes } from '../../特效/永冬暴风雪与雪魔法.tsx';
import { MalignantCounterExplosion } from '../../特效/血肉技能特效.tsx';
import {
  accentFlash,
  beatGroove,
  bv1RadialWhiteFlash,
  leanForYaw,
  live2dFreezeSec,
  MUSIC,
  winterImpactPolarity,
} from '../../画面/手书节奏.ts';
import { A4, act4CamAt, act4VisualAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const FLESH_CORE: V3 = [...ANCHORS.fleshCore];
const COUNTER_HIT_AT: V3 = [826, -572, 88];
const BURIED_HEAD_LOC: V3 = [ANCHORS.buriedSummit[0], ANCHORS.buriedSummit[1], ANCHORS.buriedSummit[2] + 1.4];

// 纯 3D 爆闪与空间折射（绝不加 2D 画面中心黑裂纹！）
const ACT4_BURSTS: readonly HitBurstPlan[] = [
  planHitBurst({
    kind: 'strike',
    at: COUNTER_HIT_AT,
    sec: 0.02,
    strength: 3.0,
    dir: [-1, -0.15, 0.15],
    normal: [1, 0.1, 0.25],
    ground: groundSceneZ(826, -572),
    seed: 4401,
    invert: false,
    cracks: false,
    debris: true,
    flash: 7.0,
    sparkScale: 1.4,
    light: { scale: 9.5, distance: 115, decaySec: 0.32 },
  }),
  planHitBurst({
    kind: 'warden',
    at: FLESH_CORE,
    sec: A4.finalBar + 0.23,
    strength: 3.0,
    dir: [0, 0, -1],
    normal: [-0.4, 0, 0.9],
    ground: groundSceneZ(842, -568),
    seed: 4402,
    invert: false,
    cracks: false,
    flash: 8.5,
    sparkScale: 1.6,
    light: { scale: 11.0, distance: 140, decaySec: 0.42 },
  }),
];

const ACT4_SHOCKS = hitBurstShocks(ACT4_BURSTS);

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const vis = act4VisualAt(sec);
  const { panel } = vis;
  const cam = act4CamAt(sec);

  const isCounter = panel === 'p4aCounterClash' || panel === 'p4aRecoilClose';
  const isRecoil = panel === 'p4aRecoilClose';
  const isEmbrace = panel === 'p4cEmbrace' || panel === 'p4cFrostSurge';
  const isFrostSurge = panel === 'p4cFrostSurge';
  const isSkyConverge = panel === 'p4dSkyConverge' || panel === 'p4dAvalancheDrop';
  const isAvalancheDrop = panel === 'p4dAvalancheDrop';
  const isFreeze = panel === 'p4eVacuumFreeze';
  const isBurial1 = panel === 'p4fBurialWave1';
  const isBurial2 = panel === 'p4fBurialWave2';
  const isBurial = isBurial1 || isBurial2;
  const isOutro = panel === 'p4gSunnyOutro';

  // ====== WinterElegy 终结三段二值反相冲击帧（59.34s：+1 白空黑体 → -1 黑空白体 → +1 碎裂！） ======
  const impactPolarity = winterImpactPolarity(sec, [A4.finalBar]);

  // ====== 转场闪光 / 每个高潮重音 1f 切镜闪光 / 结尾柔和淡黑 ======
  const radWhite = bv1RadialWhiteFlash(sec, [A4.p4bEnd, A4.burial2, A4.outro]); // 4C / 4F2 / 4G 5f 径向白闪
  const entryPop = accentFlash(sec, 0, 0.04, 0.16);
  const violetPop = accentFlash(sec, A4.p4aMid, 0.034, 0.14); // 4A-2 50.25s 触须震退 1f 紫白闪
  const cyanPop = Math.max(
    accentFlash(sec, A4.p4bMid, 0.034, 0.12), // 4B-2 52.85s 裂纹南瓜突进 1f 冰青闪
    accentFlash(sec, A4.p4cMid, 0.034, 0.14), // 4C-2 55.44s 极寒霜涌反切 1f 冰青闪
    accentFlash(sec, A4.p4cEnd, 0.034, 0.14), // 4D-1 56.75s 天穹合围 1f 冰青闪
    accentFlash(sec, A4.p4dMid, 0.034, 0.12), // 4D-2 58.04s 雪崩压顶 1f 冰青白闪
  );
  const endFadeBlack = sec >= A4.end - 0.65 ? -smoothstep(A4.end - 0.65, A4.end, sec) : 0;

  let flash = 0;
  let flashColor = '#ffffff';
  if (endFadeBlack < -0.001) {
    flash = endFadeBlack;
  } else if (violetPop > Math.max(cyanPop, radWhite, entryPop)) {
    flash = violetPop;
    flashColor = '#f0a8ff';
  } else if (cyanPop > Math.max(radWhite, entryPop)) {
    flash = cyanPop;
    flashColor = '#d8fbff';
  } else {
    flash = Math.max(radWhite, entryPop);
  }

  // 4D 天穹合围蓄力微鱼眼
  const fisheye = isSkyConverge
    ? clamp01((sec - A4.p4cEnd) / (A4.vacuumStart - A4.p4cEnd)) * 0.45
    : impactPolarity !== 0
      ? 0.38
      : 0;

  // ====== 4E 真空死寂定格：锁死暴风雪时钟，8000 雪粒完全静止悬空！ ======
  const blizzardSimSec = isFreeze ? A4.vacuumStart : sec >= A4.finalBar ? sec - 0.65 : sec;
  const blizzardIntensity = isOutro ? 0.18 : isSkyConverge ? 1.32 : isBurial1 ? 1.24 : isBurial2 ? 1.06 : 1.16;
  const u4d = clamp01((sec - A4.p4cEnd) / (A4.vacuumStart - A4.p4cEnd));
  const u4f1 = clamp01((sec - A4.finalBar) / (A4.burial2 - A4.finalBar));
  const u4f2 = clamp01((sec - A4.burial2) / (A4.outro - A4.burial2));
  const inImpactBurst = impactPolarity !== 0;
  const stormSky = isSkyConverge || inImpactBurst;
  const skyCollapse = isSkyConverge ? lerp(0.12, 0.34, u4d) : inImpactBurst ? 0.22 : 0;

  // 全局节拍时钟：战损纯白泰坦与血肉巨山 Boss 全程跟随音乐摆动，唯独 4E 真空定格（0.65s）与 4G 晴日尾声完全静止！
  const globalSec = isFreeze ? A4.vacuumStart + MUSIC.act4Start : sec + MUSIC.act4Start;
  const g = beatGroove(globalSec);
  const fxSlowSec = isFreeze ? 8.2 : live2dFreezeSec(sec, Math.floor(sec / 1.3) * 1.3, 8.2, 0.22);

  // 真实雪山活埋进度（两波定格大跨跃：4F1 封埋山腰 38%→58% 露出半截血肉峰脊与万丈雪浪对撞，4F2 合拢封顶 88%→100%，4G 晴日巍峨洁白三峰雪山！）
  const burialProgress = isOutro
    ? 1.0
    : isBurial2
      ? lerp(0.88, 1.0, u4f2)
      : isBurial1
        ? lerp(0.38, 0.58, u4f1)
        : 0;
  const snowPurifyRadius = isOutro || isBurial2 ? 160 : isBurial1 ? 120 : 64;

  // ====== 按画格定格泰坦雕塑姿态（纯白本体，零蓝冰甲、零粉染、零血条！） ======
  // 注意 Three.js 默认 Euler XYZ 旋转顺序：当 yaw≈-90°（面朝 +X）时，waddleRoll 负值=向西后仰、正值=向东前倾。
  let titanLoc: V3 = [813, -576, groundSceneZ(813, -576) + 2.5];
  let titanYaw = -126;
  let titanPitch = -3;
  let titanRoll = -15;
  let torsoYaw = 10;
  let headRot: [number, number, number] = [-6, -12, 5];
  let laPitch = 72;
  let raPitch = 114;
  let laRoll = 32;
  let raRoll = -44;
  let damage = 0.78;
  let eyeFlame = 1.45;
  let hurt = 0;

  if (isCounter && !isRecoil) {
    // 4A-1：零距紫核星爆震碎右臂定格！保持纯白雪体（hurt=0 杜绝粉染），右肩崩裂雪块飞散、向西后仰与右侧暴走紫核正面对峙！
    titanLoc = [813, -576, groundSceneZ(813, -576) + 2.5];
    titanYaw = -126;
    titanPitch = -3;
    titanRoll = -15;
    torsoYaw = 10;
    headRot = [-6, -12, 5];
    laPitch = 72;
    raPitch = 114;
    laRoll = 32;
    raRoll = -44;
    damage = 0.8;
    hurt = 0;
    eyeFlame = 1.55;
  } else if (isRecoil) {
    // 4A-2（50.25s 高潮切镜）：被紫红巨触须震退半步，左树枝臂横格护颜、怒目稳住身形！
    titanLoc = [809, -576, groundSceneZ(809, -576) + 3.4];
    titanYaw = -118;
    titanPitch = -5;
    titanRoll = -20;
    torsoYaw = 16;
    headRot = [4, -18, 6];
    laPitch = 96;
    raPitch = 82;
    laRoll = 14;
    raRoll = -38;
    damage = 0.84;
    hurt = 0;
    eyeFlame = 1.78;
  } else if (panel === 'p4bBrokenWide' || panel === 'p4bBrokenClose') {
    // 4B：独臂战损纯白泰坦稳立开阔雪坡（抬脚避开净土厚雪不陷地），微仰头直视远方再生咆哮的百格血肉巨山！
    titanLoc = [801, -575, groundSceneZ(801, -575) + 1.8];
    titanYaw = panel === 'p4bBrokenWide' ? -104 : -96;
    titanPitch = 2;
    titanRoll = 6;
    torsoYaw = -6;
    headRot = panel === 'p4bBrokenWide' ? [12, -16, 4] : [8, -8, 4];
    laPitch = 62;
    raPitch = 18;
    laRoll = 26;
    raRoll = -14;
    damage = 0.86;
    eyeFlame = panel === 'p4bBrokenClose' ? 1.92 : 1.35;
  } else if (isEmbrace) {
    // 4C-1（西北视角）→ 4C-2（55.44s 西南反切）：左臂越抱越紧、冰蓝独眼燃到极致、寒霜蔓延紫核！
    titanLoc = [828.8, -575.0, 79.5];
    titanYaw = isFrostSurge ? -62 : -54;
    titanPitch = 0;
    titanRoll = isFrostSurge ? 12 : 8;
    torsoYaw = isFrostSurge ? 14 : 8;
    headRot = isFrostSurge ? [10, 14, 6] : [8, 22, 4];
    laPitch = isFrostSurge ? 116 : 104;
    raPitch = 22;
    laRoll = isFrostSurge ? 4 : 12;
    raRoll = -22;
    damage = 0.92;
    eyeFlame = isFrostSurge ? 2.25 : 1.9;
  } else if (isSkyConverge) {
    // 4D-1 / 4D-2：天穹合围与雪崩压顶中的抱核泰坦剪影
    titanLoc = [831, -568, 77.5];
    titanYaw = -90;
    titanPitch = 0;
    titanRoll = isAvalancheDrop ? 16 : 12;
    torsoYaw = 0;
    headRot = [12, 0, 8];
    laPitch = isAvalancheDrop ? 126 : 118;
    raPitch = 24;
    laRoll = -26;
    raRoll = -24;
    damage = 0.92;
    eyeFlame = isAvalancheDrop ? 2.1 : 1.65;
  } else if (isFreeze) {
    // 4E（0.65s 真空死寂定格！）：正脸朝西南 (+152°) 面对相机，完整呈现焦橙裂纹正面雕刻人脸与清澈冰蓝回光！
    titanLoc = [835, -568, 76.5];
    titanYaw = 152;
    titanPitch = 0;
    titanRoll = 0;
    torsoYaw = 0;
    headRot = [8, 4, -4];
    laPitch = 84;
    raPitch = 26;
    laRoll = 18;
    raRoll = -22;
    damage = 0.92;
    eyeFlame = 2.05;
  }

  // 非真空、非尾声段：给战损纯白泰坦叠加与音乐严密咬合的左右摆动 + 呼吸起伏！
  const grooveAmp = isFreeze || isOutro ? 0 : panel === 'p4bBrokenClose' ? 0.55 : isEmbrace ? 0.72 : 0.95;
  const grooveDelta = leanForYaw(titanYaw, g.pulse * 3.8 * grooveAmp, g.sway * 7.2 * grooveAmp);
  const finalTitanLoc: V3 = [titanLoc[0], titanLoc[1], titanLoc[2] + g.hop * 0.72 * grooveAmp];
  const finalTitanPitch = titanPitch + grooveDelta.pitch;
  const finalTitanRoll = titanRoll + grooveDelta.waddleRoll;
  const finalTorsoYaw = torsoYaw + g.sway * 6.5 * grooveAmp;
  const finalHeadRot: [number, number, number] = [
    headRot[0] + g.pulse * 4.5 * grooveAmp,
    headRot[1] + g.sway * 4.5 * grooveAmp,
    headRot[2] + g.sway * 5.5 * grooveAmp,
  ];
  const finalLeftArm: [number, number] = [
    laPitch + (g.pulse * 10 + g.sway * 7) * grooveAmp,
    laRoll + g.sway * 5 * grooveAmp,
  ];
  const finalRightArm: [number, number] = [
    raPitch + g.pulse * 8 * grooveAmp,
    raRoll - g.sway * 4 * grooveAmp,
  ];
  const finalEyeFlame = eyeFlame + g.pulse * 0.22 * grooveAmp;

  // 动态光池（定形数组构造，无条件对象展开避免 V8 CreateObjectLiteral 退化）
  const fxLights: FxLight[] = [...ACT4_BURSTS.flatMap((b) => hitBurstLights(b, sec))];
  if (!isOutro) {
    fxLights.push({
      at: FLESH_CORE,
      color: isBurial ? '#b8f2ff' : '#d846ff',
      intensity: isBurial2 ? 60 : isBurial1 ? 175 : isEmbrace ? 265 : 240,
      distance: 195,
    });
    if (!isBurial) {
      fxLights.push({
        at: isEmbrace
          ? isFrostSurge
            ? [818, -550, 96]
            : [821, -552, 99]
          : isFreeze
            ? [828, -580, 106]
            : [titanLoc[0] - 6, titanLoc[1] - 8, titanLoc[2] + 22],
        color: '#8eeeff',
        intensity: isFreeze ? 48 : isEmbrace ? 64 : 76,
        distance: 110,
      });
    }
  } else {
    // 晴日清雾雪山尾声：山顶裂纹南瓜最后一丝极微弱的温柔冰蓝余光
    const emberFade = 1 - smoothstep(A4.outro + 0.6, A4.outro + 2.4, sec);
    fxLights.push({
      at: [BURIED_HEAD_LOC[0] - 1.5, BURIED_HEAD_LOC[1] - 2.5, BURIED_HEAD_LOC[2] + 2.2],
      color: '#9ee8ff',
      intensity: emberFade * 16,
      distance: 24,
    });
  }

  const skyColor = isOutro ? '#9fd0f5' : isBurial ? '#b4d2e8' : '#7ea6cc';
  const fogColor = isOutro ? '#d2e9fa' : isBurial ? '#d2e6f5' : '#b2cee4';
  const fogNear = isOutro ? 42 : isBurial2 ? 26 : 16;
  const fogFar = isOutro ? 340 : isBurial2 ? 232 : 175;

  const post: ToonPostConfig = {
    focusDist: isFreeze ? 25.0 : isOutro ? 82 : 52,
    focusRange: isFreeze ? 12 : 145,
    dofBlur: isFreeze ? 1.0 : 0.0,
    outlinePx: isOutro ? 1.85 : 2.0,
    outlineMaxDist: 250,
    outlineColor: isOutro ? '#1c2c42' : '#0b1222',
    bloomThreshold: isOutro ? 0.84 : 0.72,
    bloomIntensity: isOutro ? 0.34 : isFreeze ? 0.88 : isEmbrace ? 0.76 : 0.78,
    vignette: isOutro ? 0.24 : 0.44,
    frostVignette: isOutro ? 0 : isBurial ? 0.52 : isFrostSurge ? 0.52 : 0.44,
    impactPolarity,
    impactFrame: impactPolarity !== 0 ? 1.0 : 0,
    radialBlur: vis.radialBlur,
    fisheye,
    colorGrade: isOutro ? [1.01, 1.02, 1.05] : [0.94, 1.01, 1.12],
    exposure: isOutro ? 1.08 : 1.02,
    flash,
    flashColor,
  };

  const showTitanFull = !isBurial && !isOutro;
  const showMountainBoss = !isOutro && !isBurial2;
  const outroEmber = isOutro ? (1 - smoothstep(A4.outro + 0.8, A4.outro + 2.5, sec)) * 0.9 : 0;

  // 按画格精细控制活体血肉巨山的触须张开与雪埋冻结度，避免近中景无关红触须横挡视线
  const bossAwake = isCounter
    ? 1.0
    : panel === 'p4bBrokenWide'
      ? 0.74
      : panel === 'p4bBrokenClose'
        ? 0.45
        : isEmbrace
          ? 0.46
          : isFreeze
            ? 0.36
            : isBurial1
              ? 0.34
              : 0.84;
  const bossSweep = isCounter
    ? 1.05
    : panel === 'p4bBrokenWide'
      ? 0.24
      : panel === 'p4bBrokenClose'
        ? 0.06
        : isEmbrace
          ? 0.08
          : isFreeze
            ? 0.03
            : isBurial1
              ? 0.04
              : 0.34;
  const bossBurial = isBurial1 ? burialProgress : isFrostSurge ? 0.42 : isEmbrace ? 0.25 : 0;

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={fogNear}
        fogFar={fogFar}
        post={post}
        shocks={ACT4_SHOCKS}
        fxLights={fxLights}
      >
        <ambientLight intensity={isOutro ? 1.06 : 0.86} color={isOutro ? '#e6f4ff' : '#b8d4ec'} />
        <directionalLight
          position={[-120, -95, 155]}
          intensity={isOutro ? 1.88 : isBurial2 ? 1.76 : 1.56}
          color={isOutro ? '#fff8ea' : '#e6f5ff'}
          castShadow
        />

        {/* 真实 MC 雪原 + Biomancy 血肉巨山 + 第四幕厚雪活埋雪山壳 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={snowPurifyRadius}
          burialProgress={burialProgress}
          terrainGain={isOutro ? 1.08 : 1.02}
        />

        {/* 8000 粒子白毛风暴雪（4D/4F1 叠加苍穹风暴云涡与克制雪块洪流，4E 真空定格完全静止，4G 晴日雪山化为稀疏柔雪零光柱） */}
        <BlizzardDomain
          simSec={blizzardSimSec}
          intensity={blizzardIntensity}
          center={isFreeze ? [830, -578, 99] : [834, -568, 96]}
          stormSky={stormSky}
          skyCollapse={skyCollapse}
          avoidCam={cam.pos}
        />

        {/* 活体血肉巨山 Boss（全程跟全局拍点 globalSec 摆动；4E 真空定格自动锁死静止！） */}
        {showMountainBoss && (
          <LivingFleshMountainBoss
            sec={globalSec}
            awakeProgress={bossAwake}
            coreOverload={isCounter ? 3.0 : isBurial1 ? 1.15 : isEmbrace ? 2.65 : 2.3}
            tentacleSweep={bossSweep}
            mawDamage={1.0}
            regenPulse={isCounter ? 1.0 : panel === 'p4bBrokenWide' ? 0.85 : 0.52}
            burialProgress={bossBurial}
            hurt={isEmbrace ? 0.78 : isBurial1 ? 0.68 : 0}
          />
        )}

        {/* 4A-1 / 4A-2 零距反噬神图：18 条骨刃巨触须狂抽泰坦崩碎右肩 */}
        {isCounter && (
          <group>
            <MalignantCounterExplosion
              center={FLESH_CORE}
              target={[titanLoc[0] + 6, titanLoc[1] - 2, titanLoc[2] + 18]}
              progress={isRecoil ? 0.83 : 0.79}
              sec={fxSlowSec}
            />
            <PermafrostSlamSpikes
              center={[841, -563, groundSceneZ(841, -563)]}
              progress={0.62}
              sec={fxSlowSec}
              scale={0.36}
            />
          </group>
        )}

        {/* 4C-2 极寒霜涌反切：泰坦抱核冻裂山基 */}
        {isFrostSurge && (
          <PermafrostSlamSpikes
            center={[840, -568, groundSceneZ(840, -568)]}
            progress={0.74}
            sec={fxSlowSec}
            scale={0.58}
          />
        )}

        {/* 4D-1/2 天穹合围 & 4F-1 永冬封山第一波：万丈体素白雪巨浪排山倒海吞没血肉巨山！ */}
        {(isSkyConverge || isBurial1) && (
          <AvalancheTide
            startX={isBurial1 ? 768 : 778}
            endX={isBurial1 ? 842 : 856}
            centerY={-568}
            progress={isBurial1 ? lerp(0.58, 0.9, u4f1) : isAvalancheDrop ? lerp(0.68, 0.84, (sec - A4.p4dMid) / (A4.vacuumStart - A4.p4dMid)) : lerp(0.52, 0.68, u4d)}
            sec={fxSlowSec}
            width={isBurial1 ? 104 : 94}
            height={isBurial1 ? 64 : 54}
          />
        )}

        {/* 战损独臂纯白雪傀儡泰坦（全程跟音乐摆动、4E 真空完全静止、零蓝冰甲、零血条！） */}
        {showTitanFull && (
          <SnowGolem
            pose={{
              loc: finalTitanLoc,
              yaw: titanYaw,
              pitch: finalTitanPitch,
              waddleRoll: finalTitanRoll,
              torsoYaw: finalTorsoYaw,
              headRot: finalHeadRot,
              leftArm: finalLeftArm,
              rightArm: finalRightArm,
              scale: 15.5,
            }}
            titan
            damage={damage}
            eyeFlame={finalEyeFlame}
            holyGlow={isEmbrace ? 0.32 : isFreeze ? 0.36 : 0.34}
            hurt={hurt}
            sec={isFreeze ? A4.vacuumStart : sec}
          />
        )}

        {/* 4G 晴日雪山尾声：巍峨三峰白雪山巅孤零半埋的歪斜裂纹南瓜头（正面微朝西南柔推镜头，余韵悠长）！ */}
        {isOutro && (
          <SnowGolem
            pose={{
              loc: BURIED_HEAD_LOC,
              yaw: 158,
              pitch: 10,
              waddleRoll: 16,
              scale: 5.2,
            }}
            titan
            headOnly
            damage={0.95}
            eyeFlame={outroEmber}
            sec={sec}
          />
        )}

        <HitBursts plans={ACT4_BURSTS} sec={sec} />
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
