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
  bv1RadialWhiteFlash,
  live2dFreezeSec,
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

  const isFreeze = panel === 'p4eVacuumFreeze';
  const isBurial1 = panel === 'p4fBurialWave1';
  const isBurial2 = panel === 'p4fBurialWave2';
  const isBurial = isBurial1 || isBurial2;
  const isOutro = panel === 'p4gSunnyOutro';

  // ====== WinterElegy 终结三段二值反相冲击帧（59.34s：+1 白空黑体 → -1 黑空白体 → +1 碎裂！） ======
  const impactPolarity = winterImpactPolarity(sec, [A4.finalBar]);

  // ====== 转场闪光与结尾柔和淡黑 ======
  const radWhite = bv1RadialWhiteFlash(sec, [A4.p4bEnd, A4.burial2, A4.outro]); // 4C / 4F2 / 4G 5f 径向白闪
  const entryPop = accentFlash(sec, 0, 0.04, 0.16);
  const cyanPop = accentFlash(sec, A4.p4cEnd, 0.034, 0.14); // 4D 天穹合围 1f 冰青闪
  const endFadeBlack = sec >= A4.end - 0.65 ? -smoothstep(A4.end - 0.65, A4.end, sec) : 0;

  let flash = 0;
  let flashColor = '#ffffff';
  if (endFadeBlack < -0.001) {
    flash = endFadeBlack;
  } else if (cyanPop > Math.max(radWhite, entryPop)) {
    flash = cyanPop;
    flashColor = '#d8fbff';
  } else {
    flash = Math.max(radWhite, entryPop);
  }

  // 4D 天穹合围蓄力微鱼眼
  const fisheye =
    panel === 'p4dSkyConverge'
      ? clamp01((sec - A4.p4cEnd) / (A4.vacuumStart - A4.p4cEnd)) * 0.45
      : impactPolarity !== 0
        ? 0.38
        : 0;

  // ====== 4E 真空死寂定格：锁死暴风雪时钟，8000 雪粒完全静止悬空！ ======
  const blizzardSimSec = isFreeze ? A4.vacuumStart : sec >= A4.finalBar ? sec - 0.65 : sec;
  const blizzardIntensity = isOutro ? 0.18 : isBurial ? 1.28 : 1.16;

  // 雕塑定格时钟（仅 5% Live2D 极微呼吸；真空段完全 0% 静止！）
  const freezeSec = isFreeze ? 8.2 : live2dFreezeSec(sec, Math.floor(sec / 2.6) * 2.6, 8.2, 0.05);

  // 真实雪山活埋进度（两波定格大跨跃 + 尾声彻底合拢为巍峨洁白三峰雪山！）
  const burialProgress = isOutro
    ? 1.0
    : isBurial2
      ? lerp(0.84, 1.0, clamp01((sec - A4.burial2) / (A4.outro - A4.burial2)))
      : isBurial1
        ? lerp(0.36, 0.62, clamp01((sec - A4.finalBar) / (A4.burial2 - A4.finalBar)))
        : 0;
  const snowPurifyRadius = isOutro || isBurial2 ? 160 : isBurial1 ? 115 : 64;

  // ====== 按画格定格泰坦雕塑姿态（纯白本体，零蓝冰甲、零血条！） ======
  let titanLoc: V3 = [824, -572, groundSceneZ(824, -572) + 2];
  let titanYaw = -90;
  let titanPitch = -16;
  let torsoYaw = 14;
  let headRot: [number, number, number] = [-10, -8, 12];
  let laPitch = 56;
  let raPitch = 108;
  let laRoll = 32;
  let raRoll = -42;
  let damage = 0.72;
  let eyeFlame = 1.35;
  let hurt = 0;

  if (panel === 'p4aCounterClash') {
    // 4A：零距紫核星爆震碎右臂定格！
    titanLoc = [824, -572, groundSceneZ(824, -572) + 3.2];
    titanPitch = -22;
    torsoYaw = 18;
    damage = 0.74;
    hurt = 0.65;
    eyeFlame = 1.4;
  } else if (panel === 'p4bBrokenWide' || panel === 'p4bBrokenClose') {
    // 4B：独臂战损纯白泰坦撑立白毛风，残缺南瓜抬头直视巨山！
    titanLoc = [805, -574, groundSceneZ(805, -574)];
    titanPitch = 10;
    torsoYaw = -8;
    headRot = [12, 6, 8];
    laPitch = 78;
    raPitch = 18;
    laRoll = 26;
    raRoll = -16;
    damage = 0.84;
    eyeFlame = panel === 'p4bBrokenClose' ? 1.85 : 1.25;
  } else if (panel === 'p4cEmbrace' || panel === 'p4dSkyConverge' || isFreeze) {
    // 4C / 4D / 4E：残存左臂死死怀抱山腹暴走紫核！
    titanLoc = [835, -568, 76.5];
    titanYaw = isFreeze ? -128 : -96;
    titanPitch = 14;
    torsoYaw = 0;
    headRot = isFreeze ? [4, 8, 14] : [18, 0, 10];
    laPitch = 128;
    raPitch = 28;
    laRoll = -16;
    raRoll = -24;
    damage = 0.92;
    eyeFlame = isFreeze ? 2.1 : 1.55;
  }

  // 动态光池（定形数组构造，无条件对象展开避免 V8 CreateObjectLiteral 退化）
  const fxLights: FxLight[] = [...ACT4_BURSTS.flatMap((b) => hitBurstLights(b, sec))];
  if (!isOutro) {
    fxLights.push({
      at: FLESH_CORE,
      color: isBurial ? '#b8f2ff' : '#d846ff',
      intensity: isBurial2 ? 60 : isBurial1 ? 180 : 240,
      distance: 195,
    });
    if (!isBurial) {
      fxLights.push({
        at: [titanLoc[0] - 4, titanLoc[1] - 6, titanLoc[2] + 22],
        color: '#9ceeff',
        intensity: isFreeze ? 130 : 92,
        distance: 95,
      });
    }
  } else {
    // 晴日清雾雪山尾声：山顶裂纹南瓜最后一丝极微弱的温柔冰蓝余光
    const emberFade = 1 - smoothstep(A4.outro + 0.6, A4.outro + 2.4, sec);
    fxLights.push({
      at: [BURIED_HEAD_LOC[0], BURIED_HEAD_LOC[1] - 2.5, BURIED_HEAD_LOC[2] + 2.2],
      color: '#9ee8ff',
      intensity: emberFade * 14,
      distance: 22,
    });
  }

  const skyColor = isOutro ? '#9fd0f5' : isBurial ? '#b4d2e8' : '#7ea6cc';
  const fogColor = isOutro ? '#d2e9fa' : isBurial ? '#d2e6f5' : '#b2cee4';
  const fogNear = isOutro ? 42 : 16;
  const fogFar = isOutro ? 340 : 170;

  const post: ToonPostConfig = {
    focusDist: isFreeze ? 20 : isOutro ? 82 : 52,
    focusRange: isFreeze ? 16 : 145,
    dofBlur: isFreeze ? 2.8 : isOutro ? 0.45 : 0.45,
    outlinePx: isOutro ? 1.85 : 2.0,
    outlineMaxDist: 250,
    outlineColor: isOutro ? '#1c2c42' : '#0b1222',
    bloomThreshold: isOutro ? 0.84 : 0.72,
    bloomIntensity: isOutro ? 0.34 : isFreeze ? 0.92 : 0.78,
    vignette: isOutro ? 0.24 : 0.44,
    frostVignette: isOutro ? 0 : isBurial ? 0.52 : 0.44,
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
          intensity={isOutro ? 1.88 : 1.56}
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

        {/* 8000 粒子白毛风暴雪（4E 真空定格完全静止，4G 晴日雪山化为稀疏柔雪） */}
        <BlizzardDomain
          simSec={blizzardSimSec}
          intensity={blizzardIntensity}
          center={[830, -570, 96]}
          avoidCam={cam.pos}
        />

        {/* 活体血肉巨山 Boss（4A–4F1 在雪层下挣扎咆哮，4F2 起彻底被万丈白雪封死！） */}
        {showMountainBoss && (
          <LivingFleshMountainBoss
            sec={freezeSec}
            awakeProgress={1.0}
            coreOverload={panel === 'p4aCounterClash' ? 3.0 : isBurial1 ? 1.2 : 2.3}
            tentacleSweep={panel === 'p4aCounterClash' ? 1.15 : 0.72}
            mawDamage={0.95}
            regenPulse={panel === 'p4aCounterClash' ? 1.0 : 0.55}
            hurt={panel === 'p4cEmbrace' || isBurial1 ? 0.6 : 0}
          />
        )}

        {/* 4A 零距反噬神图：18 条紫红巨触手 + 紫核星爆（纯 3D 爆发，零 2D 裂屏！） */}
        {panel === 'p4aCounterClash' && (
          <group>
            <MalignantCounterExplosion
              center={FLESH_CORE}
              target={titanLoc}
              progress={0.78}
              sec={freezeSec}
            />
            <PermafrostSlamSpikes
              center={[838, -568, groundSceneZ(838, -568)]}
              progress={0.85}
              sec={freezeSec}
            />
          </group>
        )}

        {/* 4D 天穹合围 & 4F1 永冬封山第一波：覆世雪崩巨浪从四面八方席卷活埋血肉巨山！ */}
        {(panel === 'p4dSkyConverge' || isBurial1) && (
          <AvalancheTide
            startX={786}
            endX={846}
            centerY={-569}
            progress={isBurial1 ? 0.86 : 0.48}
            sec={freezeSec}
            width={62}
            height={36}
          />
        )}

        {/* 战损独臂纯白雪傀儡泰坦（零蓝冰甲、零血条！） */}
        {showTitanFull && (
          <SnowGolem
            pose={{
              loc: titanLoc,
              yaw: titanYaw,
              pitch: titanPitch,
              torsoYaw,
              headRot,
              leftArm: [laPitch, laRoll],
              rightArm: [raPitch, raRoll],
              scale: 15.5,
            }}
            titan
            damage={damage}
            eyeFlame={eyeFlame}
            holyGlow={isFreeze ? 0.52 : 0.34}
            hurt={hurt}
            sec={isFreeze ? A4.vacuumStart : sec}
          />
        )}

        {/* 4G 晴日雪山尾声：巍峨三峰白雪山巅孤零半埋的歪斜裂纹南瓜头！ */}
        {isOutro && (
          <SnowGolem
            pose={{
              loc: BURIED_HEAD_LOC,
              yaw: -145,
              pitch: 14,
              waddleRoll: 16,
              scale: 4.8,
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
