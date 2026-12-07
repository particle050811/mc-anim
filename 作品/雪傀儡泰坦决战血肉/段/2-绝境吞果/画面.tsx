// 第二幕：绝境吞果（全局 15.195 – 31.420s，段内 0.000 – 16.225s）
// 彻底贯彻「少量关键帧 Live2D 燃剪」（复刻 BV1TkhX6VEvz + BV1rZgw6qEBn + BV1Yxbf6hEca）：
// - Bar 3（0.00–2.60s）：5f 径向白闪切入居中背影仰视三峰血肉巨山，60:40 零帧硬切回跳；
// - Bar 4（2.60–5.20s）：3f 血红警告闪 → 100% 锁死构图 2 心小雪傀儡 Live2D 踩拍挤压回弹 + Boss 单层幽灵闪光 + 中段 2D 疾推甩镜；
// - Bar 5（5.20–7.79s）：5f 白闪 → 血肉巨浪压顶单帧定格（零笨重击飞动画）；
// - Bar 6（7.79–10.39s）：1f 白闪 → 净土残雪半心发现双神物静帧（零走位）；
// - Bar 7（10.39–12.99s）：2 拍吞果光爆特写 → 2 拍纯黑屏真空 + 冰晶八芒星急缩憋气炸开；
// - Bar 8（12.99–16.23s）：白爆满彩霜焰燃瞳特写 → bv2 鱼眼吸镜弹回 → 30 格纯白雪傀儡泰坦满身英雄定格（零血条、零蓝冰甲）！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, clamp01, lerp } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, FleshParasiteZombie, TitanMiraclePlant } from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { LivingFleshWall } from '../../特效/血肉技能特效.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  accentFlash,
  bv1DropGait,
  bv1RadialWhiteFlash,
  bv3Live2dSquash,
  live2dFreezeSec,
} from '../../画面/手书节奏.ts';
import {
  A2,
  ACT2_MALGRUM_POS,
  ACT2_PIT_GOLEM,
  ACT2_PIT_SNOW_Z,
  ACT2_PLEASANT_POS,
  ACT2_STANDOFF_POS,
  ACT2_STARE_POS,
  ACT2_TITAN_POS,
  act2CamAt,
  act2PanelAt,
} from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

/** bv2 同款黑屏真空蓄力冰晶八芒星（急缩至针尖 → 停滞 0.22s 憋气 → 极速炸裂撑满全屏！） */
const FrostStarOverlay: React.FC<{ sec: number }> = ({ sec }) => {
  const dt = sec - (A2.blackStart + 0.65); // 12.335s 起，共 0.65s
  if (dt < 0 || sec >= A2.bar7End) return null;
  let scale = 1;
  let rot = 0;
  let opacity = 1;
  if (dt < 0.3) {
    // 急缩至针尖
    const k = dt / 0.3;
    scale = lerp(2.2, 0.14, 1 - Math.pow(1 - k, 3));
    rot = lerp(-24, 0, k);
  } else if (dt < 0.52) {
    // 停滞憋气 7f@30fps（0.22s）纹丝不动
    scale = 0.14;
    rot = 0;
  } else {
    // 最后 4f@30fps（0.13s）极速撑爆全屏！
    const k = clamp01((dt - 0.52) / 0.13);
    scale = lerp(0.14, 8.5, k * k * k);
    rot = k * 35;
    opacity = 1;
  }
  return (
    <AbsoluteFill
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <svg
        width="420"
        height="420"
        viewBox="-100 -100 200 200"
        style={{
          transform: `scale(${scale.toFixed(4)}) rotate(${rot.toFixed(1)}deg)`,
          opacity,
          filter: 'drop-shadow(0 0 28px #a8f4ff)',
        }}
      >
        <polygon
          points="0,-95 14,-20 88,-24 22,6 68,78 0,24 -68,78 -22,6 -88,-24 -14,-20"
          fill="#f2fdff"
        />
        <polygon
          points="0,-64 10,-12 64,0 10,12 0,64 -10,12 -64,0 -10,-12"
          fill="#ffffff"
        />
      </svg>
    </AbsoluteFill>
  );
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const panel = act2PanelAt(sec);
  const cam = act2CamAt(sec);

  // ====== 转场闪光、血红警告闪、黑屏真空、鱼眼砸镜 ======
  const radWhite = bv1RadialWhiteFlash(sec, [0, A2.bar4End]); // Bar 3、Bar 5 5f 径向白闪
  const redWarn = accentFlash(sec, A2.bar3End, 0.1, 0.04); // 精确 3f@30fps 纯血红警告闪（bv3 f033–035）
  const quickWhite = Math.max(
    accentFlash(sec, A2.bar5End, 0.034, 0.14), // Bar 6 1f 白闪
    accentFlash(sec, A2.bar6End, 0.034, 0.14), // Bar 7A 1f 白闪
    accentFlash(sec, A2.bar7End, 0.04, 0.22), // Bar 8A 满彩爆发白闪
    accentFlash(sec, A2.titanFull, 0.05, 0.18), // Bar 8B 泰坦全景砸入白闪
  );

  const isBlackStar = panel === 'bar7BlackStar';
  let flash = 0;
  let flashColor = '#ffffff';
  if (isBlackStar) {
    flash = -1;
  } else if (redWarn > 0.01) {
    flash = redWarn;
    flashColor = '#e00000';
  } else {
    flash = Math.max(radWhite, quickWhite);
  }

  // bv2 鱼眼鼓包吸镜（Bar 8A 末 6f 吸镜 → Bar 8B 首 8f 径向模糊弹回！）
  const fisheyePre = panel === 'bar8EyesIgnite' ? clamp01((sec - (A2.titanFull - 0.18)) / 0.18) * 0.92 : 0;
  const fisheyePost = panel === 'bar8TitanFull' ? Math.exp(-(sec - A2.titanFull) / 0.11) * 0.85 : 0;
  const fisheye = Math.max(fisheyePre, fisheyePost);
  const radialBlur = panel === 'bar8TitanFull' ? Math.exp(-(sec - A2.titanFull) / 0.09) * 0.65 : fisheyePre * 0.45;

  // ====== Bar 4 Live2D 踩拍挤压回弹（精准对齐 808 鼓点，100% 复刻 bv3！） ======
  const squash = panel === 'bar4TwoHearts' || panel === 'bar6PitPlants' ? bv3Live2dSquash(sec, 0) : 0;
  // Bar 4 Boss 单层幽灵闪亮（复刻 bv3 f052–f093 压迫感）
  const bossGhostPulse =
    panel === 'bar4TwoHearts' &&
    ((sec >= 3.1 && sec < 3.2) || (sec >= 3.55 && sec < 3.67) || (sec >= 4.65 && sec < 4.78))
      ? 1.0
      : 0;

  // Bar 3 居中背影步态（60:40 零帧硬切时瞬跳右倾极值）
  const bar3Mid = A2.bar3End * 0.6;
  const bar3SubStart = sec >= bar3Mid ? bar3Mid : 0;
  const bar3Gait = bv1DropGait(Math.max(0, sec - bar3SubStart), sec >= bar3Mid ? Math.PI * 0.5 : 0);

  // ====== 角色姿势（100% 雕塑定格 / Live2D 分层挤压，零 3D 笨重走位！） ======
  const isTitanFull = panel === 'bar8TitanFull';
  const isEyesClose = panel === 'bar8EyesIgnite';
  const isPitPanel = panel === 'bar6PitPlants' || panel === 'bar7EatClose' || isEyesClose || isBlackStar;
  const isWavePanel = panel === 'bar5FleshWave';

  let golemLoc: [number, number, number] = ACT2_STARE_POS;
  let golemYaw = -78;
  let golemPitch = 0;
  let golemRoll = 0;
  let headRot: [number, number, number] = [26, 8, -3];
  let leftArm: [number, number] = [12, 26];
  let rightArm: [number, number] = [12, -26];
  let golemScale = 1;
  let holyGlow = 0.24;
  let eyeFlame = 0;

  if (panel === 'bar3Mountain') {
    golemLoc = [ACT2_STANDOFF_POS[0], ACT2_STANDOFF_POS[1], ACT2_STANDOFF_POS[2] + bar3Gait.dz];
    golemYaw = -90;
    golemRoll = bar3Gait.rollDeg;
    headRot = [12, 0, bar3Gait.headExtraRoll];
    leftArm = [8, 28];
    rightArm = [8, -28];
    holyGlow = 0.78;
  } else if (panel === 'bar4TwoHearts') {
    // bv3 Live2D 踩拍压扁回弹：原地不动，每记鼓点微微下沉点头、树枝臂外弹！
    golemLoc = [ACT2_STARE_POS[0], ACT2_STARE_POS[1], ACT2_STARE_POS[2] - squash * 0.08];
    golemYaw = -76;
    golemPitch = squash * 6.5;
    golemRoll = -squash * 5.0;
    headRot = [30 - squash * 8, 8, -4 - squash * 6];
    leftArm = [12 + squash * 16, 26 + squash * 14];
    rightArm = [12 + squash * 16, -26 - squash * 14];
    holyGlow = 0.28;
  } else if (isWavePanel) {
    // 血肉巨浪压顶定格：小雪傀儡举臂抵挡雕塑姿态，100% 锁死不乱飘
    golemLoc = [ACT2_STARE_POS[0] - 0.6, ACT2_STARE_POS[1], ACT2_STARE_POS[2]];
    golemYaw = -86;
    golemPitch = 16;
    headRot = [18, 0, 0];
    leftArm = [118, 16];
    rightArm = [118, -16];
    holyGlow = 0.3;
  } else if (panel === 'bar6PitPlants') {
    // 残血半心静帧：跌坐雪面微倾望向发光花果（零走位！）
    golemLoc = [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_GOLEM[2] - squash * 0.04];
    golemYaw = -54;
    golemPitch = -16 + squash * 3;
    golemRoll = -6;
    headRot = [-8, 10, 0];
    leftArm = [52, 22];
    rightArm = [68, -20];
    holyGlow = 0.2;
  } else if (panel === 'bar7EatClose') {
    // 吞果爆发 2 拍定格：双手捧果光芒四射
    golemLoc = [ACT2_PIT_GOLEM[0] + 0.35, ACT2_PIT_GOLEM[1] + 0.15, ACT2_PIT_SNOW_Z];
    golemYaw = -125;
    golemPitch = -8;
    headRot = [-14, 0, 0];
    leftArm = [92, 10];
    rightArm = [92, -10];
    holyGlow = 0.55;
  } else if (isEyesClose) {
    // 满彩霜焰燃瞳正面特写定格
    golemLoc = ACT2_PIT_GOLEM;
    golemYaw = -180;
    headRot = [8, 0, 0];
    leftArm = [28, 30];
    rightArm = [28, -30];
    holyGlow = 0.45;
    eyeFlame = 1.5;
  } else if (isTitanFull) {
    // 30 格纯白雪傀儡泰坦低仰英雄满身定格（零蓝冰甲、零血条！）
    golemLoc = ACT2_TITAN_POS;
    golemYaw = -90;
    golemPitch = -5;
    headRot = [6, 0, 0];
    leftArm = [62, 38];
    rightArm = [62, -38];
    golemScale = 15.5;
    holyGlow = 0.32;
    eyeFlame = 1.65;
  }

  // 3D 巨山与血肉浪锁死 Live2D 微呼吸时钟（仅 5% 极慢呼吸，绝不 60fps 木讷乱扭！）
  const bossFreezeSec = live2dFreezeSec(sec, Math.floor(sec / 2.6) * 2.6, 2.4, 0.06);

  // 悬浮红心（严格遵循用户铁律：仅 Bar 4 2 颗红心 + Bar 6 残血半颗红心，变身泰坦后 0 血条 0 红心！）
  let floatingHearts: { xPct: number; yPct: number; mode: 'twoFull' | 'halfCritical' } | null = null;
  if (panel === 'bar4TwoHearts' || panel === 'bar6PitPlants') {
    const persp = makeCamera(cam, seg.width, seg.height, { near: 0.25, far: 680 });
    const headAnchorZ = golemLoc[2] + (panel === 'bar4TwoHearts' ? 2.12 - squash * 0.16 : 2.0);
    const proj = projectToPicture(persp, [golemLoc[0], golemLoc[1], headAnchorZ], seg.width, seg.height);
    if (proj.depth > 0.3) {
      floatingHearts = {
        xPct: clamp(proj.x / seg.width, 0.08, 0.92),
        yPct: clamp(proj.y / seg.height, 0.12, 0.85),
        mode: panel === 'bar6PitPlants' ? 'halfCritical' : 'twoFull',
      };
    }
  }

  // 动态光池
  const isBlueAwaken = isEyesClose || isTitanFull;
  const fxLights: FxLight[] = [
    {
      at: [...ANCHORS.fleshCore],
      color: bossGhostPulse > 0 ? '#ffffff' : '#d442ff',
      intensity: bossGhostPulse > 0 ? 280 : 120,
      distance: 160,
    },
  ];
  if (panel === 'bar3Mountain') {
    fxLights.push(
      { at: [ACT2_STANDOFF_POS[0] - 0.5, ACT2_STANDOFF_POS[1], ACT2_STANDOFF_POS[2] + 0.95], color: '#f2faff', intensity: 6.8, distance: 9 },
      { at: [ACT2_STANDOFF_POS[0] + 18, ACT2_STANDOFF_POS[1], ACT2_STANDOFF_POS[2] + 18], color: '#ff2454', intensity: 52, distance: 68 },
    );
  } else if (panel === 'bar4TwoHearts') {
    fxLights.push({
      at: [ACT2_STARE_POS[0] - 0.8, ACT2_STARE_POS[1] + 0.6, ACT2_STARE_POS[2] + 1.5],
      color: '#eef8ff',
      intensity: 1.8,
      distance: 8,
    });
  } else if (isWavePanel) {
    fxLights.push({
      at: [797, -576, ACT2_STARE_POS[2] + 13],
      color: '#ff1f4c',
      intensity: 95,
      distance: 70,
    });
  } else if (isPitPanel && !isBlackStar) {
    fxLights.push({
      at: [golemLoc[0], golemLoc[1] - 1.5, ACT2_PIT_SNOW_Z + 2.1],
      color: isEyesClose ? '#64e6ff' : panel === 'bar7EatClose' ? '#d474ff' : '#68ffaa',
      intensity: isEyesClose ? 11 : panel === 'bar7EatClose' ? 12 : 5.5,
      distance: 22,
    });
  } else if (isTitanFull) {
    fxLights.push({
      at: [ACT2_TITAN_POS[0] - 8, ACT2_TITAN_POS[1] - 10, ACT2_TITAN_POS[2] + 22],
      color: '#9ee8ff',
      intensity: 95,
      distance: 95,
    });
  }

  const post: ToonPostConfig = {
    focusDist: panel === 'bar3Mountain' ? 2.1 : isPitPanel ? 3.5 : isTitanFull ? 44 : 2.1,
    focusRange: panel === 'bar3Mountain' ? 2.8 : isPitPanel ? 3.2 : 110,
    dofBlur: panel === 'bar3Mountain' ? 3.6 : isPitPanel ? 4.4 : 1.0,
    outlinePx: isTitanFull ? 2.2 : 2.5,
    outlineMaxDist: 195,
    outlineColor: isBlueAwaken ? '#0a1020' : '#10040a',
    bloomThreshold: 0.72,
    bloomIntensity: isBlueAwaken ? 0.82 : 0.62,
    vignette: 0.54,
    frostVignette: isTitanFull ? 0.42 : isEyesClose ? 0.25 : 0,
    fisheye,
    radialBlur,
    colorGrade: isBlueAwaken ? [0.92, 1.04, 1.15] : [1.08, 0.89, 0.95],
    exposure: isBlueAwaken ? 1.06 : 1.02,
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
        skyColor={isTitanFull ? '#8ab4d8' : isEyesClose ? '#0d182b' : '#14050e'}
        fogColor={isTitanFull ? '#a6c6df' : isEyesClose ? '#14243e' : '#240816'}
        fogNear={isTitanFull ? 22 : isPitPanel ? 16 : 34}
        fogFar={isTitanFull ? 195 : isPitPanel ? 135 : 320}
        post={post}
        fxLights={fxLights}
      >
        <ambientLight intensity={isTitanFull ? 0.88 : 0.46} color={isBlueAwaken ? '#8ac0e8' : '#6e2846'} />
        <directionalLight
          position={[-120, -95, 155]}
          intensity={isTitanFull ? 1.55 : 1.25}
          color={isBlueAwaken ? '#d8f2ff' : '#ff86a8'}
          castShadow
        />

        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={isTitanFull ? 44 : 0}
          terrainGain={isTitanFull ? 1.05 : 0.96}
          showPitRim={isPitPanel}
        />

        {/* 活体三峰 Biomancy 血肉巨山（锁住雕塑微呼吸，绝不变形机器人） */}
        <LivingFleshMountainBoss
          sec={bossFreezeSec}
          awakeProgress={isWavePanel ? 0.55 : panel === 'bar4TwoHearts' ? 0.35 : 0.22}
          coreOverload={bossGhostPulse > 0 ? 2.8 : isWavePanel ? 1.7 : 1.25}
          tentacleSweep={isWavePanel ? 0.65 : 0.16}
        />

        {/* Bar 3 两侧暗影血肉卫队（与第一幕无缝衔接） */}
        {panel === 'bar3Mountain' && (
          <group>
            <FleshParasiteZombie loc={onGround(811.8, -569.4, 1.0)} yaw={68} sec={bossFreezeSec} phase={0.3} scale={1.1} />
            <FleshParasiteZombie loc={onGround(811.8, -578.6, 1.0)} yaw={112} sec={bossFreezeSec} phase={1.9} scale={1.1} />
            <FleshBlob pose={{ loc: onGround(810.5, -570.8, 1.0), yaw: 72 }} variant={{ skin: 'watcher' }} sec={bossFreezeSec} />
            <FleshBlob pose={{ loc: onGround(810.5, -577.2, 1.0), yaw: 108 }} variant={{ skin: 'hostile' }} sec={bossFreezeSec + 0.5} />
          </group>
        )}

        {/* Bar 5 血肉巨浪压顶单帧定格（progress 锁在最震撼压顶瞬间 0.86！） */}
        {isWavePanel && (
          <LivingFleshWall
            startX={836}
            endX={794}
            centerY={-576}
            progress={0.86}
            sec={bossFreezeSec}
            width={46}
            height={28}
          />
        )}

        {/* Bar 8 满彩泰坦觉醒：8000 粒子白毛风初起，画面立刻鲜活！ */}
        {isBlueAwaken && (
          <BlizzardDomain
            simSec={sec}
            intensity={isTitanFull ? 0.88 : 0.38}
            center={isTitanFull ? [ACT2_TITAN_POS[0] + 10, ACT2_TITAN_POS[1], ACT2_TITAN_POS[2] + 16] : [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_SNOW_Z + 1.5]}
            avoidCam={cam.pos}
          />
        )}

        {/* 主角：小雪傀儡（Bar 3–8A）与 30 格纯白雪傀儡泰坦（Bar 8B） */}
        {!isBlackStar && (
          <SnowGolem
            pose={{
              loc: golemLoc,
              yaw: golemYaw,
              pitch: golemPitch,
              waddleRoll: golemRoll,
              headRot,
              leftArm,
              rightArm,
              scale: golemScale,
            }}
            titan={isEyesClose || isTitanFull}
            eyeFlame={eyeFlame}
            holyGlow={holyGlow}
            sec={sec}
          />
        )}

        {/* Bar 6–7A 净土残雪双神物：怡人花 & 阴郁果 */}
        {(panel === 'bar6PitPlants' || panel === 'bar7EatClose') && (
          <group>
            <TitanMiraclePlant kind="pleasant" loc={ACT2_PLEASANT_POS} sec={sec} eatenProgress={panel === 'bar7EatClose' ? 0.55 : 0} scale={1.12} />
            <TitanMiraclePlant kind="malgrum" loc={ACT2_MALGRUM_POS} sec={sec} eatenProgress={panel === 'bar7EatClose' ? 0.45 : 0} scale={1.18} />
          </group>
        )}
      </ToonHandDrawnCanvas>

      {/* bv2 同款黑屏真空蓄力冰晶八芒星 */}
      <FrostStarOverlay sec={sec} />

      {/* 仅 Bar 4 (2心) 与 Bar 6 (半心) 显示未变身小雪傀儡心形；变身泰坦后 0 血条 0 心！ */}
      <HudOverlay sec={sec} floatingHearts={floatingHearts} />
    </AbsoluteFill>
  );
});
