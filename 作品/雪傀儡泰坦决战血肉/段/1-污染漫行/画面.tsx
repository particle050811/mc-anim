// 第一幕：污染漫行（0.000 – 15.195s），100% 复刻 30fps 逐帧实测的 BV1TkhX6VEvz 手书步态与卡点硬切！
// - 前奏 4 小节（0.275 / 2.875 / 5.470 / 8.070s）：
//   大振幅顿挫起伏（占头高 ~25%）+ 单向前倾点头（滞后 0.10s）+ 48° 树枝臂大幅甩动（滞后 0.13s）+ ±16° 扭肩，相位跨白闪切景严格连续！
// - Drop 1 前 2 小节（10.010 / 12.600s）：
//   居中背影发圣白强光、双臂定住八字备战，镜像 ±8.8° 踏步配合 60:40 / 40:60 零帧硬切；背景强敌严禁“演回合制走位”，只做单向低幅度威压推进！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { ANCHORS } from '../../场景/雪原血肉坐标.ts';
import { exactGroundPos } from '../../场景/血肉上山体素.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import {
  BeatGrooveCreature,
  FleshBlob,
  FleshChicken,
  FleshCow,
  FleshParasiteZombie,
  FleshPig,
  FleshSheep,
} from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
import { bv1DropGait, bv1IntroGait, leanForYaw, MUSIC } from '../../画面/手书节奏.ts';
import { act1ShotAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

type ShotVisualTheme = {
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  ambientColor: string;
  sunIntensity: number;
  sunColor: string;
  terrainGain: number;
  snowIntensity: number;
  holyGlow: number;
  post: Omit<ToonPostConfig, 'flash' | 'whipBlur'>;
};

const themeForShot = (id: ReturnType<typeof act1ShotAt>['id'], sec: number): ShotVisualTheme => {
  switch (id) {
    case 'cut1Pure': {
      // 1.573s（第 3 拍）复刻 BV1TkhX6VEvz f048 日出暖光突亮瞬间
      const sunrise = sec >= 1.573 ? clamp((sec - 1.573) / 0.85, 0, 1) : 0;
      return {
        skyColor: '#92ccf8',
        fogColor: '#cde7fd',
        fogNear: 28,
        fogFar: 250,
        ambientIntensity: lerp(0.84, 1.0, sunrise),
        ambientColor: '#e2f2ff',
        sunIntensity: lerp(1.52, 2.02, sunrise),
        sunColor: sunrise > 0 ? '#ffe5b0' : '#fff7e4',
        terrainGain: 1.06,
        snowIntensity: 0.22,
        holyGlow: lerp(0.02, 0.1, sunrise),
        post: {
          focusDist: 3.2,
          focusRange: 4.5,
          dofBlur: 1.3,
          outlinePx: 3.1,
          outlineMaxDist: 38,
          outlineColor: '#120e18',
          bloomThreshold: 0.88,
          bloomIntensity: lerp(0.18, 0.36, sunrise),
          vignette: 0.28,
          colorGrade: [lerp(0.99, 1.05, sunrise), 1.01, lerp(1.04, 0.96, sunrise)],
          exposure: lerp(1.03, 1.08, sunrise),
        },
      };
    }
    case 'cut2Vein':
      return {
        skyColor: '#667b9e',
        fogColor: '#7f8fab',
        fogNear: 20,
        fogFar: 155,
        ambientIntensity: 0.72,
        ambientColor: '#b8c4dc',
        sunIntensity: 1.42,
        sunColor: '#ffdfd0',
        terrainGain: 1.0,
        snowIntensity: 0.1,
        holyGlow: 0.04,
        post: {
          focusDist: 3.2,
          focusRange: 5.0,
          dofBlur: 1.1,
          outlinePx: 3.0,
          outlineMaxDist: 36,
          outlineColor: '#140c16',
          bloomThreshold: 0.86,
          bloomIntensity: 0.24,
          vignette: 0.36,
          colorGrade: [1.04, 0.96, 0.99],
          exposure: 1.02,
        },
      };
    case 'cut3Heavy':
      return {
        skyColor: '#3c1536',
        fogColor: '#5c1a42',
        fogNear: 10,
        fogFar: 54,
        ambientIntensity: 0.54,
        ambientColor: '#984e78',
        sunIntensity: 1.16,
        sunColor: '#ff8da8',
        terrainGain: 0.98,
        snowIntensity: 0.06,
        holyGlow: 0.1,
        post: {
          focusDist: 3.5,
          focusRange: 6.0,
          dofBlur: 0.9,
          outlinePx: 3.0,
          outlineMaxDist: 38,
          outlineColor: '#120812',
          bloomThreshold: 0.84,
          bloomIntensity: 0.34,
          vignette: 0.46,
          colorGrade: [1.08, 0.88, 0.98],
          exposure: 1.02,
        },
      };
    case 'cut4Wasteland':
      return {
        skyColor: '#240819',
        fogColor: '#3e0e28',
        fogNear: 30,
        fogFar: 225,
        ambientIntensity: 0.5,
        ambientColor: '#882e58',
        sunIntensity: 1.12,
        sunColor: '#ff6488',
        terrainGain: 1.02,
        snowIntensity: 0.04,
        holyGlow: 0.16,
        post: {
          focusDist: 4.0,
          focusRange: 16.0,
          dofBlur: 0.4,
          outlinePx: 2.9,
          outlineMaxDist: 98,
          outlineColor: '#0e040a',
          bloomThreshold: 0.8,
          bloomIntensity: 0.5,
          vignette: 0.5,
          colorGrade: [1.11, 0.87, 0.96],
          exposure: 1.05,
        },
      };
    case 'drop1Zombies':
      return {
        skyColor: '#17040a',
        fogColor: '#2e0b11',
        fogNear: 14,
        fogFar: 74,
        ambientIntensity: 0.42,
        ambientColor: '#722638',
        sunIntensity: 0.92,
        sunColor: '#ff5d64',
        terrainGain: 0.94,
        snowIntensity: 0.04,
        // Drop 1 保持纯白雪躯与锐利像素描边，杜绝强自发光与 Bloom 外溢发糊！
        holyGlow: 0.15,
        post: {
          focusDist: 3.5,
          focusRange: 12.0,
          dofBlur: 0.0,
          outlinePx: 2.8,
          outlineMaxDist: 44,
          outlineColor: '#0a0308',
          bloomThreshold: 0.92,
          bloomIntensity: 0.22,
          vignette: 0.56,
          colorGrade: [1.1, 0.92, 0.93],
          exposure: 1.04,
        },
      };
    case 'drop1Horde':
      return {
        skyColor: '#14030b',
        fogColor: '#2a0818',
        fogNear: 13,
        fogFar: 72,
        ambientIntensity: 0.4,
        ambientColor: '#6d2046',
        sunIntensity: 0.9,
        sunColor: '#ff4e74',
        terrainGain: 0.92,
        snowIntensity: 0.04,
        holyGlow: 0.16,
        post: {
          focusDist: 3.5,
          focusRange: 12.0,
          dofBlur: 0.0,
          outlinePx: 2.8,
          outlineMaxDist: 46,
          outlineColor: '#0a0308',
          bloomThreshold: 0.92,
          bloomIntensity: 0.24,
          vignette: 0.58,
          colorGrade: [1.1, 0.89, 0.96],
          exposure: 1.04,
        },
      };
  }
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const shot = act1ShotAt(sec);
  const theme = themeForShot(shot.id, sec);
  const { golemPos, golemYaw, walkDir, cam, isStandOff } = shot;

  // ====== 30fps 逐帧实测步态（全 60fps 丝滑输出 + 大振幅顿挫滞留，绝非绵软小晃！） ======
  const introGait = bv1IntroGait(sec, MUSIC.intro0);
  const dropGait = bv1DropGait(Math.max(0, sec - shot.subStart), shot.dropPhase0);

  const locWithBob: [number, number, number] = isStandOff
    ? [golemPos[0], golemPos[1], golemPos[2] + dropGait.dz]
    : [
        golemPos[0] + walkDir[0] * introGait.dxLunge,
        golemPos[1] + walkDir[1] * introGait.dxLunge,
        golemPos[2] + introGait.dz,
      ];

  const bodyLean = isStandOff
    ? leanForYaw(golemYaw, 0, dropGait.rollDeg)
    : leanForYaw(golemYaw, introGait.headPitchDeg * 0.42, introGait.waddleRollDeg * 0.4);

  // Drop 1 入场前 0.55s 暗夜沉降：环境与主光同步压暗，唯独主角 9.59s 单帧点亮暖红圣辉
  const ambMul = 1 - shot.darken * 0.82;
  const holyGlowNow = shot.warmIgnite ? 0.64 : theme.holyGlow;

  // 动态光池
  const fxLights: FxLight[] = [];
  if (isStandOff) {
    // 克制塑形圣光照亮主角背影与脚下血肉地，既纯净发亮又保持雪块棱角与树枝臂 100% 锐利不糊！
    fxLights.push(
      { at: [golemPos[0] - 0.7, golemPos[1], golemPos[2] + 0.65], color: '#edf9ff', intensity: 1.0, distance: 5.0 },
      { at: [golemPos[0] + 0.15, golemPos[1], golemPos[2] + 0.22], color: '#d8ffea', intensity: 1.1, distance: 4.5 },
    );
    if (shot.id === 'drop1Zombies') {
      // 暗红暖橙强逆光打在尸墙后方偏高处，勾出红眼尸墙刀刻轮廓且不在侧面方块打出粉白光斑
      fxLights.push(
        { at: [golemPos[0] + 13.5, golemPos[1], golemPos[2] + 6.4], color: '#ff561e', intensity: 52, distance: 40 },
        { at: [golemPos[0] + 10.5, golemPos[1] + 5.8, golemPos[2] + 5.2], color: '#ff1a3a', intensity: 28, distance: 26 },
        { at: [golemPos[0] + 10.5, golemPos[1] - 5.8, golemPos[2] + 5.2], color: '#ff1a3a', intensity: 28, distance: 26 },
      );
    } else {
      fxLights.push(
        { at: [golemPos[0] + 13.0, golemPos[1], golemPos[2] + 6.2], color: '#ff224e', intensity: 52, distance: 40 },
        { at: [golemPos[0] + 10.5, golemPos[1] + 5.4, golemPos[2] + 5.0], color: '#c426ff', intensity: 32, distance: 28 },
        { at: [golemPos[0] + 10.5, golemPos[1] - 5.4, golemPos[2] + 5.0], color: '#ff1e44', intensity: 32, distance: 28 },
      );
    }
  } else if (shot.id === 'cut4Wasteland') {
    fxLights.push(
      // 主角身侧克制补光保树枝臂与轮廓锐利 + 中景红眼僵尸背光 + 照亮三峰血肉巨山轮廓的暗红/紫核巨光！
      {
        at: [cam.pos[0] + (golemPos[0] - cam.pos[0]) * 0.65, cam.pos[1] + (golemPos[1] - cam.pos[1]) * 0.65, golemPos[2] + 0.95],
        color: shot.warmIgnite ? '#ff9d6e' : '#e8f5ff',
        intensity: shot.warmIgnite ? 5.8 : 1.35,
        distance: 6.0,
      },
      { at: [826, -574, golemPos[2] + 8.5], color: '#ff1e46', intensity: 42 * ambMul, distance: 36 },
      { at: [848, -567, 122], color: '#ff1e4c', intensity: 260 * ambMul, distance: 150 },
      { at: [846, -540, 120], color: '#eb184a', intensity: 210 * ambMul, distance: 130 },
      { at: [846, -594, 116], color: '#eb184a', intensity: 195 * ambMul, distance: 130 },
      { at: [...ANCHORS.fleshCore], color: '#d040ff', intensity: 165 * ambMul, distance: 135 },
    );
  } else if (shot.id === 'cut3Heavy') {
    fxLights.push(
      {
        at: [cam.pos[0] + (golemPos[0] - cam.pos[0]) * 0.6, cam.pos[1] + (golemPos[1] - cam.pos[1]) * 0.6, golemPos[2] + 1.05],
        color: '#f2f6ff',
        intensity: 1.4,
        distance: 6.5,
      },
      // 血肉山脊妖异紫红背光，拉开连片猩红肉坡与游荡牛羊剪影层次
      { at: [821, -576, golemPos[2] + 9.5], color: '#ff2258', intensity: 52, distance: 40 },
      { at: [816, -572, golemPos[2] + 6.5], color: '#c028ff', intensity: 30, distance: 28 },
    );
  } else if (shot.id === 'cut2Vein') {
    fxLights.push(
      {
        at: [cam.pos[0] + (golemPos[0] - cam.pos[0]) * 0.6, cam.pos[1] + (golemPos[1] - cam.pos[1]) * 0.6, golemPos[2] + 1.1],
        color: '#fff4ea',
        intensity: 1.3,
        distance: 6.5,
      },
      // 柔和暗红暖补光照亮雪草缓坡上蔓延的 Biomancy 恶脉与血肉动物，冷暖光影自然高级
      { at: [797, -538, golemPos[2] + 5.0], color: '#ff4862', intensity: 28, distance: 26 },
    );
  } else {
    fxLights.push({
      at: [cam.pos[0] + (golemPos[0] - cam.pos[0]) * 0.65, cam.pos[1] + (golemPos[1] - cam.pos[1]) * 0.65, golemPos[2] + 1.15],
      color: '#fff6dc',
      intensity: 1.2,
      distance: 6.5,
    });
  }

  // Drop 1 背景怪物：极低幅度单向威压推移 + 全程实时跟随 BAIXO XEQUE 鼓点摆动！
  const subU = clamp((sec - shot.subStart) / Math.max(0.1, shot.subDur), 0, 1);
  const dropPush = subU * 0.42;

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={theme.skyColor}
        fogColor={theme.fogColor}
        fogNear={theme.fogNear}
        fogFar={theme.fogFar}
        post={{
          ...theme.post,
          exposure: (theme.post.exposure ?? 1) * lerp(1, 0.32, shot.darken),
          whipBlur: shot.whipBlur,
          flash: shot.flash,
        }}
        fxLights={fxLights}
      >
        <ambientLight intensity={theme.ambientIntensity * ambMul} color={theme.ambientColor} />
        <directionalLight
          position={[-120, -95, 155]}
          intensity={theme.sunIntensity * ambMul}
          color={theme.sunColor}
          castShadow
        />

        {/* 真实 Minecraft 雪山与 Biomancy 血肉上山地形 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={shot.corruptionStage}
          terrainGain={theme.terrainGain * ambMul}
        />

        {/* 前奏雪原飘雪 */}
        <BlizzardDomain
          simSec={sec}
          intensity={theme.snowIntensity}
          center={[golemPos[0] + 4, golemPos[1], golemPos[2]]}
          avoidCam={cam.pos}
        />

        {/* 主角：小雪傀儡（前奏纯侧脸大振幅顿挫前倾点头 + Drop 1 居中镜像 ±8.8° 左右踏步八字备战！） */}
        <SnowGolem
          pose={{
            loc: locWithBob,
            yaw: golemYaw,
            pitch: bodyLean.pitch,
            torsoYaw: isStandOff ? 0 : introGait.torsoYawDeg * 0.62,
            waddleRoll: bodyLean.waddleRoll,
            headRot: isStandOff
              ? [-2, 0, dropGait.headExtraRoll]
              : [-introGait.headPitchDeg * 0.82, 5 + introGait.torsoYawDeg * 0.22, introGait.waddleRollDeg * 0.3],
            leftArm: isStandOff ? [6, 28] : [introGait.armSwingDeg, 20],
            rightArm: isStandOff ? [6, -28] : [-introGait.armSwingDeg, -20],
            scale: 1,
          }}
          holyGlow={holyGlowNow}
        />

        {/* Cut 2（2.875–5.470s）：雪草交界开阔满脉台地背景血肉鸡与血肉猪（5 只按透视水平车道严格错开零叠压、exactGroundPos 严丝合缝踩地、全程随拍摆动！） */}
        {shot.id === 'cut2Vein' && (
          <group>
            <BeatGrooveCreature loc={exactGroundPos(793.5, -539.6, 1)} yaw={-110} globalSec={sec} phaseBeats={0} hopAmp={0.12} rockDeg={10}>
              <FleshPig pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(794.8, -539.0, 1)} yaw={-125} globalSec={sec} phaseBeats={0.5} hopAmp={0.16} rockDeg={12}>
              <FleshChicken pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.55 + 0.2} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(793.5, -536.8, 1)} yaw={-140} globalSec={sec} phaseBeats={0.25} hopAmp={0.12} rockDeg={10}>
              <FleshPig pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.6} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(795.2, -536.9, 1)} yaw={-95} globalSec={sec} phaseBeats={0.75} hopAmp={0.16} rockDeg={12}>
              <FleshChicken pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.55 + 0.9} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(791.4, -543.6, 1)} yaw={-85} globalSec={sec} phaseBeats={0.5} hopAmp={0.12} rockDeg={10}>
              <FleshPig pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.4} />
            </BeatGrooveCreature>
          </group>
        )}

        {/* Cut 3（5.470–8.070s）：连片猩红血肉山坡背景血肉牛与血肉羊（四只清晰错开、exactGroundPos 贴地、踩拍左右摇摆） */}
        {shot.id === 'cut3Heavy' && (
          <group>
            <BeatGrooveCreature loc={exactGroundPos(826.4, -571.6, 2)} yaw={42} globalSec={sec} phaseBeats={0} hopAmp={0.12} rockDeg={9}>
              <FleshCow pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.35} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(823.0, -568.8, 2)} yaw={28} globalSec={sec} phaseBeats={0.5} hopAmp={0.14} rockDeg={11}>
              <FleshSheep pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.35} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(817.8, -568.8, 2)} yaw={-35} globalSec={sec} phaseBeats={0.25} hopAmp={0.14} rockDeg={11}>
              <FleshSheep pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 1.0} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(815.2, -572.4, 2)} yaw={-52} globalSec={sec} phaseBeats={0.75} hopAmp={0.12} rockDeg={9}>
              <FleshCow pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.35 + 0.7} />
            </BeatGrooveCreature>
          </group>
        )}

        {/* Cut 4（8.070–10.010s）：实心血肉荒原中景红眼僵尸与敌对肉块 + 远方完整三峰血肉巨山现形（全员踩拍摆动！） */}
        {shot.id === 'cut4Wasteland' && (
          <group>
            <BeatGrooveCreature loc={exactGroundPos(816.4, -572.9, 3)} yaw={105} globalSec={sec} phaseBeats={0} hopAmp={0.18} rockDeg={12}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'hostile' }} sec={sec * 1.45} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(818.1, -570.3, 3)} yaw={122} globalSec={sec} phaseBeats={0.5} hopAmp={0.18} rockDeg={12}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'watcher' }} sec={sec * 1.45 + 0.45} />
            </BeatGrooveCreature>
            <FleshParasiteZombie loc={exactGroundPos(817.9, -572.0, 3)} yaw={102} sec={sec} phase={0.4} scale={1.18} />
            <FleshParasiteZombie loc={exactGroundPos(819.2, -574.7, 3)} yaw={96} sec={sec} phase={1.7} scale={1.2} />
            <FleshParasiteZombie loc={exactGroundPos(819.3, -569.6, 3)} yaw={116} sec={sec} phase={2.5} scale={1.18} />
            <FleshParasiteZombie loc={exactGroundPos(818.6, -566.8, 3)} yaw={124} sec={sec} phase={1.1} scale={1.16} />
            <LivingFleshMountainBoss sec={sec} awakeProgress={0.18} coreOverload={1.32} tentacleSweep={0.12} />
          </group>
        )}

        {/* Drop 1 Bar 1（10.010–12.600s）：三层宽阔实心血肉看台（gx 816..817 / 818..819 / 820..822），全员立于台心零悬脚 + 整齐踩拍狂摆！ */}
        {shot.id === 'drop1Zombies' && (
          <group>
            {(
              [
                // 第 1 阶实心宽台（gx 816..817，台心 x≈816.85）
                [816.9 - dropPush * 0.45, -571.0, 74, 0.2, 1.14],
                [816.9 - dropPush * 0.45, -575.4, 106, 1.1, 1.14],
                // 第 2 阶实心宽台（gx 818..819，台心 x≈818.95）
                [819.0 - dropPush * 0.45, -569.1, 68, 2.0, 1.16],
                [819.0 - dropPush * 0.45, -571.6, 80, 1.6, 1.18],
                [819.0 - dropPush * 0.45, -574.8, 100, 2.7, 1.18],
                [819.0 - dropPush * 0.45, -577.3, 112, 0.8, 1.16],
                // 第 3 阶实心宽台（gx 820..822，台心 x≈821.1）
                [821.2 - dropPush * 0.45, -569.9, 72, 0.5, 1.2],
                [821.2 - dropPush * 0.45, -572.3, 86, 1.3, 1.2],
                [821.2 - dropPush * 0.45, -574.1, 94, 2.4, 1.2],
                [821.2 - dropPush * 0.45, -576.5, 108, 3.1, 1.2],
              ] as const
            ).map(([zx, zy, zyaw, ph, sc], idx) => (
              <FleshParasiteZombie
                key={`d1z-${idx}`}
                loc={exactGroundPos(zx, zy, 3, -0.02)}
                yaw={zyaw}
                sec={sec}
                phase={ph}
                scale={sc}
              />
            ))}
            {/* 外翼实心台心低伏血肉肉块衬边，零浮空且随鼓点弹跳！ */}
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.3, -567.8, 3, -0.02)} yaw={64} globalSec={sec} phaseBeats={0.5} hopAmp={0.12} rockDeg={11}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'watcher' }} sec={sec * 1.45} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.3, -578.6, 3, -0.02)} yaw={116} globalSec={sec} phaseBeats={0} hopAmp={0.12} rockDeg={11}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'hostile' }} sec={sec * 1.45 + 0.35} />
            </BeatGrooveCreature>
          </group>
        )}

        {/* Drop 1 Bar 2（12.600–15.195s）：对称血肉牛羊 + 原生肉块 + 红眼僵尸大军全员立于三层实心宽台心，零浮空悬蹄、随拍狂摆！ */}
        {shot.id === 'drop1Horde' && (
          <group>
            {/* 第 1 阶实心宽台（gx 816..817，台心 x≈816.9）：血肉羊 + 肉块 */}
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.35, -571.0, 3, -0.02)} yaw={72} globalSec={sec} phaseBeats={0} hopAmp={0.07} rockDeg={10}>
              <FleshSheep pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.2} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.35, -575.4, 3, -0.02)} yaw={108} globalSec={sec} phaseBeats={0.5} hopAmp={0.07} rockDeg={10}>
              <FleshSheep pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.8} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.35, -568.7, 3, -0.02)} yaw={68} globalSec={sec} phaseBeats={0.25} hopAmp={0.12} rockDeg={11}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'hostile' }} sec={sec * 1.45} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(816.9 - dropPush * 0.35, -577.7, 3, -0.02)} yaw={112} globalSec={sec} phaseBeats={0.75} hopAmp={0.12} rockDeg={11}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'primordial' }} sec={sec * 1.45 + 0.35} />
            </BeatGrooveCreature>
            {/* 第 2 阶实心宽台（gx 818..819，台心 x≈819.0）：血肉牛 + 血肉猪 + 中央监视肉块 */}
            <BeatGrooveCreature loc={exactGroundPos(819.0 - dropPush * 0.35, -569.5, 3, -0.02)} yaw={74} globalSec={sec} phaseBeats={0.5} hopAmp={0.06} rockDeg={9}>
              <FleshCow pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.35} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(819.0 - dropPush * 0.35, -576.9, 3, -0.02)} yaw={106} globalSec={sec} phaseBeats={0} hopAmp={0.06} rockDeg={9}>
              <FleshCow pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.35 + 0.5} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(819.0 - dropPush * 0.35, -571.6, 3, -0.02)} yaw={80} globalSec={sec} phaseBeats={0.25} hopAmp={0.07} rockDeg={10}>
              <FleshPig pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 0.4} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(819.0 - dropPush * 0.35, -574.8, 3, -0.02)} yaw={100} globalSec={sec} phaseBeats={0.75} hopAmp={0.07} rockDeg={10}>
              <FleshPig pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.45 + 1.1} />
            </BeatGrooveCreature>
            <BeatGrooveCreature loc={exactGroundPos(819.1 - dropPush * 0.35, -573.2, 3, -0.02)} yaw={90} globalSec={sec} phaseBeats={0.5} hopAmp={0.12} rockDeg={11}>
              <FleshBlob pose={{ loc: [0, 0, 0], yaw: 0 }} variant={{ skin: 'watcher' }} sec={sec * 1.45 + 0.6} />
            </BeatGrooveCreature>
            {/* 第 3 阶实心宽台（gx 820..822，台心 x≈821.2）：中央巨牛 + 6 只红眼寄生僵尸护卫 */}
            <BeatGrooveCreature loc={exactGroundPos(821.3 - dropPush * 0.35, -573.2, 3, -0.02)} yaw={90} globalSec={sec} phaseBeats={0} hopAmp={0.06} rockDeg={9}>
              <FleshCow pose={{ loc: [0, 0, 0], yaw: 0 }} sec={sec * 1.35 + 0.9} />
            </BeatGrooveCreature>
            <FleshParasiteZombie loc={exactGroundPos(821.2 - dropPush * 0.35, -568.9, 3, -0.02)} yaw={68} sec={sec} phase={0.6} scale={1.16} />
            <FleshParasiteZombie loc={exactGroundPos(821.2 - dropPush * 0.35, -577.5, 3, -0.02)} yaw={112} sec={sec} phase={2.1} scale={1.16} />
            <FleshParasiteZombie loc={exactGroundPos(821.2 - dropPush * 0.35, -570.8, 3, -0.02)} yaw={78} sec={sec} phase={1.3} scale={1.18} />
            <FleshParasiteZombie loc={exactGroundPos(821.2 - dropPush * 0.35, -575.6, 3, -0.02)} yaw={102} sec={sec} phase={2.8} scale={1.18} />
            <FleshParasiteZombie loc={exactGroundPos(821.5 - dropPush * 0.35, -572.2, 3, -0.02)} yaw={86} sec={sec} phase={0.9} scale={1.18} />
            <FleshParasiteZombie loc={exactGroundPos(821.5 - dropPush * 0.35, -574.2, 3, -0.02)} yaw={94} sec={sec} phase={1.9} scale={1.18} />
          </group>
        )}
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
