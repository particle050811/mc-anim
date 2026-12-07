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
  ACT2_EAT_GOLEM_POS,
  ACT2_EAT_MALGRUM_POS,
  ACT2_EAT_PLEASANT_POS,
  ACT2_MALGRUM_POS,
  ACT2_PIT_GOLEM,
  ACT2_PIT_SNOW_Z,
  ACT2_PLEASANT_POS,
  ACT2_STANDOFF_POS,
  ACT2_STARE_POS,
  ACT2_TITAN_POS,
  ACT2_WAVE_GOLEM_POS,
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
    leftArm = [10, 30];
    rightArm = [10, -30];
    holyGlow = 0.26;
  } else if (panel === 'bar4TwoHearts') {
    // bv3 Live2D 踩拍压扁回弹：原地不动，每记鼓点微微下沉点头、树枝臂外弹！
    golemLoc = [ACT2_STARE_POS[0], ACT2_STARE_POS[1], ACT2_STARE_POS[2] - squash * 0.08];
    golemYaw = -72;
    golemPitch = squash * 6.5;
    golemRoll = -squash * 5.0;
    headRot = [30 - squash * 8, 6, -4 - squash * 6];
    leftArm = [24 + squash * 16, 38 + squash * 14];
    rightArm = [12 + squash * 16, -26 - squash * 14];
    holyGlow = 0.24;
  } else if (isWavePanel) {
    // 血肉巨浪压顶定格：纯白小雪傀儡立于左下前景，3/4 转向巨浪、双木臂呈 V 形高举抵抗（不遮南瓜头）！
    golemLoc = ACT2_WAVE_GOLEM_POS;
    golemYaw = -138;
    golemPitch = 10;
    headRot = [26, -8, 0];
    leftArm = [132, 32];
    rightArm = [132, -32];
    holyGlow = 0.24;
  } else if (panel === 'bar6PitPlants') {
    // 残血半心静帧：跌坐雪面微倾探臂望向发光双神物（微转出雕刻南瓜侧颜，更显楚楚动人）
    golemLoc = [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_GOLEM[2] - squash * 0.04];
    golemYaw = -96;
    golemPitch = -11 + squash * 3;
    golemRoll = -4;
    headRot = [-8, 10, 0];
    leftArm = [54, 18];
    rightArm = [72, -16];
    holyGlow = 0.14;
  } else if (panel === 'bar7EatClose') {
    // 吞果爆发 2 拍定格：正面微倾面向双神物，双木臂清晰外展伸向两侧翡翠怡人花与深紫阴郁果，胸口 3 颗炭黑纽扣锐利不过曝
    golemLoc = ACT2_EAT_GOLEM_POS;
    golemYaw = -172;
    golemPitch = -4;
    headRot = [-10, 0, 0];
    leftArm = [62, 36];
    rightArm = [62, -36];
    holyGlow = 0.1;
  } else if (isEyesClose) {
    // 满彩霜焰燃瞳正面特写定格（压低躯干泛蓝自发光，保留焦橙木纹南瓜与极亮冰蓝眼焰反差）
    golemLoc = ACT2_PIT_GOLEM;
    golemYaw = -176;
    headRot = [6, 0, 0];
    leftArm = [28, 30];
    rightArm = [28, -30];
    holyGlow = 0.16;
    eyeFlame = 1.92;
  } else if (isTitanFull) {
    // 30 格纯白雪傀儡泰坦低仰 3/4 正面英雄满身定格（西北平雪原零遮挡：全身纯白雪躯 + 3 颗炭黑纽扣 + 焦橙冰蓝南瓜头 + 对称高举双木棍臂！）
    golemLoc = ACT2_TITAN_POS;
    golemYaw = 22;
    golemPitch = -3;
    headRot = [5, 14, 0];
    leftArm = [48, 48];
    rightArm = [48, -48];
    golemScale = 15.5;
    holyGlow = 0.22;
    eyeFlame = 1.8;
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

  // 动态光池（分镜专属塑形光：消除洗白/发青，拉开主体与暗红血肉背景层次）
  const isBlueAwaken = isEyesClose || isTitanFull;
  const fxLights: FxLight[] = [
    {
      at: [...ANCHORS.fleshCore],
      color: bossGhostPulse > 0 ? '#ffffff' : '#d84aff',
      intensity: bossGhostPulse > 0 ? 310 : 155,
      distance: 175,
    },
  ];
  if (panel === 'bar3Mountain') {
    fxLights.push(
      { at: [ACT2_STANDOFF_POS[0] - 1.5, ACT2_STANDOFF_POS[1], ACT2_STANDOFF_POS[2] + 1.4], color: '#fff8f0', intensity: 1.4, distance: 7.5 },
      { at: [ACT2_STANDOFF_POS[0] + 22, ACT2_STANDOFF_POS[1], ACT2_STANDOFF_POS[2] + 26], color: '#ff285c', intensity: 76, distance: 86 },
      { at: [ANCHORS.fleshSummit[0] - 8, ANCHORS.fleshSummit[1], ANCHORS.fleshSummit[2] + 10], color: '#c446ff', intensity: 145, distance: 135 },
    );
  } else if (panel === 'bar4TwoHearts') {
    fxLights.push(
      { at: [ACT2_STARE_POS[0] - 1.1, ACT2_STARE_POS[1] + 0.8, ACT2_STARE_POS[2] + 1.6], color: '#fff6ee', intensity: 2.2, distance: 8 },
      { at: [ANCHORS.fleshSummit[0] - 12, ANCHORS.fleshSummit[1], ANCHORS.fleshSummit[2] + 6], color: '#ff2c62', intensity: 115, distance: 130 },
    );
  } else if (isWavePanel) {
    fxLights.push(
      // 小雪傀儡冷白轮廓主光，让纯白躯干与举起的木棍双臂从暗红海啸前锐利跳出
      { at: [ACT2_WAVE_GOLEM_POS[0] - 1.4, ACT2_WAVE_GOLEM_POS[1] - 1.5, ACT2_WAVE_GOLEM_POS[2] + 1.8], color: '#f5fbff', intensity: 4.8, distance: 10 },
      // 翻卷浪头暗红塑形光，照亮血肉体素阶梯与惨白獠牙骨刺
      { at: [798, -576, ACT2_WAVE_GOLEM_POS[2] + 15], color: '#ff244e', intensity: 160, distance: 68 },
      { at: [806, -568, ACT2_WAVE_GOLEM_POS[2] + 24], color: '#d43eff', intensity: 85, distance: 62 },
    );
  } else if (panel === 'bar6PitPlants') {
    // 配合 TitanMiraclePlant 自带点光，叠加克制翡翠/深紫/暗红崖光，杜绝雪地过曝，保留梦幻像素通透感
    fxLights.push(
      { at: [ACT2_PLEASANT_POS[0] - 0.1, ACT2_PLEASANT_POS[1] - 0.3, ACT2_PIT_SNOW_Z + 1.4], color: '#38ff90', intensity: 1.9, distance: 7.5 },
      { at: [ACT2_MALGRUM_POS[0] + 0.1, ACT2_MALGRUM_POS[1] - 0.3, ACT2_PIT_SNOW_Z + 1.45], color: '#c44aff', intensity: 2.4, distance: 8.5 },
      { at: [784, -589, ACT2_PIT_SNOW_Z + 4.4], color: '#c81c48', intensity: 9.0, distance: 15 },
    );
  } else if (panel === 'bar7EatClose') {
    // 翠绿 + 紫金圣光在暗红肉崖间爆发交织（偏后补亮崖壁，前面轻补不冲白雪球躯干，3 颗纽扣清晰锐利！）
    fxLights.push(
      { at: [ACT2_EAT_PLEASANT_POS[0] - 0.9, ACT2_EAT_PLEASANT_POS[1] + 0.9, ACT2_PIT_SNOW_Z + 1.45], color: '#38ff90', intensity: 3.4, distance: 9 },
      { at: [ACT2_EAT_MALGRUM_POS[0] + 0.9, ACT2_EAT_MALGRUM_POS[1] + 0.9, ACT2_PIT_SNOW_Z + 1.45], color: '#d452ff', intensity: 4.0, distance: 9.5 },
      { at: [ACT2_EAT_GOLEM_POS[0], ACT2_EAT_GOLEM_POS[1] - 1.85, ACT2_PIT_SNOW_Z + 2.05], color: '#ffca52', intensity: 1.25, distance: 7.5 },
      { at: [784, -589, ACT2_PIT_SNOW_Z + 4.2], color: '#c81844', intensity: 9.5, distance: 15 },
    );
  } else if (isEyesClose) {
    // 零正面冰蓝洗白光！暖橙侧光塑出浓郁焦橙木纹南瓜皮，冰蓝背光只勾暗崖与外轮廓，让自发光冰蓝眼焰极度刺目！
    fxLights.push(
      { at: [ACT2_PIT_GOLEM[0] - 1.5, ACT2_PIT_GOLEM[1] - 1.6, ACT2_PIT_SNOW_Z + 2.15], color: '#ff8a28', intensity: 6.4, distance: 9.5 },
      { at: [ACT2_PIT_GOLEM[0] + 1.1, ACT2_PIT_GOLEM[1] + 1.3, ACT2_PIT_SNOW_Z + 2.35], color: '#46d4ff', intensity: 7.5, distance: 11 },
    );
  } else if (isTitanFull) {
    // 西北正面圣光侧主光 + 冰蓝与暖金圣辉背侧轮廓，让纯白 30 格泰坦、3 颗炭黑纽扣与焦橙南瓜在呼啸暮雪中霸气降临！
    fxLights.push(
      { at: [ACT2_TITAN_POS[0] - 18, ACT2_TITAN_POS[1] + 18, ACT2_TITAN_POS[2] + 30], color: '#fff3de', intensity: 92, distance: 108 },
      { at: [ACT2_TITAN_POS[0] + 12, ACT2_TITAN_POS[1] - 12, ACT2_TITAN_POS[2] + 34], color: '#9ee8ff', intensity: 95, distance: 110 },
      { at: [ACT2_TITAN_POS[0] + 4, ACT2_TITAN_POS[1] + 14, ACT2_TITAN_POS[2] + 36], color: '#fff0c8', intensity: 65, distance: 95 },
    );
  }

  const skyColor = isTitanFull
    ? '#34557a'
    : isEyesClose
      ? '#0a1426'
      : panel === 'bar3Mountain' || panel === 'bar4TwoHearts'
        ? '#2c0b1f'
        : '#16050f';
  const fogColor = isTitanFull
    ? '#4a6c92'
    : isEyesClose
      ? '#101f38'
      : panel === 'bar3Mountain' || panel === 'bar4TwoHearts'
        ? '#3b1028'
        : '#240816';
  const colorGrade: [number, number, number] = isTitanFull
    ? [1.02, 1.02, 1.06]
    : isEyesClose
      ? [1.06, 0.96, 1.04]
      : panel === 'bar6PitPlants' || panel === 'bar7EatClose'
        ? [1.02, 0.99, 1.04]
        : [1.08, 0.9, 0.96];

  const post: ToonPostConfig = {
    focusDist: panel === 'bar3Mountain' ? 2.8 : isPitPanel ? 3.5 : isTitanFull ? 44 : 4.5,
    focusRange: panel === 'bar3Mountain' ? 8.0 : isPitPanel ? 3.6 : 110,
    dofBlur: panel === 'bar3Mountain' ? 1.1 : isEyesClose ? 2.6 : isPitPanel ? 2.6 : 0.7,
    outlinePx: isEyesClose ? 2.8 : isTitanFull ? 2.3 : 2.5,
    outlineMaxDist: 195,
    outlineColor: isBlueAwaken ? '#080e1c' : '#10040a',
    bloomThreshold: panel === 'bar7EatClose' ? 0.85 : panel === 'bar6PitPlants' ? 0.8 : isEyesClose ? 0.68 : 0.74,
    bloomIntensity:
      isEyesClose ? 0.9 : isTitanFull ? 0.64 : panel === 'bar6PitPlants' ? 0.42 : panel === 'bar7EatClose' ? 0.34 : 0.56,
    vignette: isTitanFull ? 0.42 : 0.52,
    frostVignette: isTitanFull ? 0.3 : isEyesClose ? 0.12 : 0,
    fisheye,
    radialBlur,
    colorGrade,
    exposure: isTitanFull ? 1.03 : isEyesClose ? 1.04 : panel === 'bar6PitPlants' || panel === 'bar7EatClose' ? 0.98 : 1.02,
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
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={isTitanFull ? 46 : isPitPanel ? 16 : 36}
        fogFar={isTitanFull ? 245 : isPitPanel ? 135 : 320}
        post={post}
        fxLights={fxLights}
      >
        <ambientLight
          intensity={isTitanFull ? 0.6 : isEyesClose ? 0.22 : panel === 'bar6PitPlants' || panel === 'bar7EatClose' ? 0.24 : 0.44}
          color={isTitanFull ? '#9ec0e0' : isEyesClose ? '#6e5c6e' : '#6e2846'}
        />
        <directionalLight
          position={isTitanFull ? [-115, 115, 165] : [-120, -95, 155]}
          intensity={isTitanFull ? 1.42 : isEyesClose ? 0.72 : panel === 'bar6PitPlants' || panel === 'bar7EatClose' ? 0.68 : 1.25}
          color={isTitanFull ? '#fff3e2' : isEyesClose ? '#ffd8b0' : '#ff8ca8'}
          castShadow
        />

        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={isTitanFull ? 44 : 0}
          terrainGain={isTitanFull ? 1.0 : panel === 'bar6PitPlants' || panel === 'bar7EatClose' ? 0.8 : 0.96}
          showPitRim={isPitPanel}
        />

        {/* 活体三峰 Biomancy 血肉巨山（锁住雕塑微呼吸，绝不变形机器人） */}
        <LivingFleshMountainBoss
          sec={bossFreezeSec}
          awakeProgress={isWavePanel ? 0.68 : panel === 'bar4TwoHearts' ? 0.38 : 0.25}
          coreOverload={bossGhostPulse > 0 ? 2.8 : isWavePanel ? 1.85 : 1.35}
          tentacleSweep={isWavePanel ? 0.82 : 0.2}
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

        {/* Bar 5 血肉巨浪压顶单帧定格（浪头前倾翻卷悬在左下前景小雪傀儡头顶数格处！） */}
        {isWavePanel && (
          <LivingFleshWall
            startX={836}
            endX={805}
            centerY={-576}
            progress={0.85}
            sec={bossFreezeSec}
            width={48}
            height={24}
          />
        )}

        {/* Bar 8 满彩泰坦觉醒：呼啸初雪鲜活飘卷，克制密度不糊泰坦面容与纽扣 */}
        {isBlueAwaken && (
          <BlizzardDomain
            simSec={sec}
            intensity={isTitanFull ? 0.45 : 0.32}
            center={isTitanFull ? [ACT2_TITAN_POS[0] + 6, ACT2_TITAN_POS[1] + 4, ACT2_TITAN_POS[2] + 16] : [ACT2_PIT_GOLEM[0], ACT2_PIT_GOLEM[1], ACT2_PIT_SNOW_Z + 1.5]}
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

        {/* Bar 6–7A 净土残雪双神物：Bar 6 独立绽放于残雪，Bar 7A 置于双臂两侧被温柔捧近完整同框 */}
        {panel === 'bar6PitPlants' && (
          <group>
            <TitanMiraclePlant kind="pleasant" loc={ACT2_PLEASANT_POS} sec={sec} eatenProgress={0} scale={1.12} />
            <TitanMiraclePlant kind="malgrum" loc={ACT2_MALGRUM_POS} sec={sec} eatenProgress={0} scale={1.16} />
          </group>
        )}
        {panel === 'bar7EatClose' && (
          <group>
            <TitanMiraclePlant kind="pleasant" loc={ACT2_EAT_PLEASANT_POS} sec={sec} eatenProgress={0.04} scale={0.82} />
            <TitanMiraclePlant kind="malgrum" loc={ACT2_EAT_MALGRUM_POS} sec={sec} eatenProgress={0.04} scale={0.85} />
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
