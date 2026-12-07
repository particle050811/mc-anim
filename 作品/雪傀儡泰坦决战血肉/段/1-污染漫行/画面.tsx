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
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, FleshChicken, FleshCow, FleshParasiteZombie, FleshPig, FleshSheep } from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
import { bv1DropGait, bv1IntroGait, live2dFreezeSec, MUSIC } from '../../画面/手书节奏.ts';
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
          focusDist: 2.95,
          focusRange: 1.05,
          dofBlur: 6.8,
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
          focusDist: 2.95,
          focusRange: 1.15,
          dofBlur: 5.8,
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
          focusDist: 2.98,
          focusRange: 1.25,
          dofBlur: 4.8,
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
          focusDist: 2.98,
          focusRange: 1.5,
          dofBlur: 3.0,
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
        holyGlow: 0.44,
        post: {
          focusDist: 3.1,
          focusRange: 3.6,
          dofBlur: 2.4,
          outlinePx: 2.8,
          outlineMaxDist: 44,
          outlineColor: '#0a0308',
          bloomThreshold: 0.82,
          bloomIntensity: 0.54,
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
        holyGlow: 0.48,
        post: {
          focusDist: 2.95,
          focusRange: 3.8,
          dofBlur: 2.4,
          outlinePx: 2.8,
          outlineMaxDist: 46,
          outlineColor: '#0a0308',
          bloomThreshold: 0.82,
          bloomIntensity: 0.58,
          vignette: 0.58,
          colorGrade: [1.1, 0.89, 0.96],
          exposure: 1.04,
        },
      };
  }
};

/**
 * SnowGolem 根节点用 Three 默认 XYZ 欧拉（Rx(pitch)*Ry(waddleRoll)*Rz(yaw)），
 * 旋转到任意 yaw 后再施加世界 X/Y 倾角；按当前 yaw 精确拆出「前进前倾」与「左右摇摆」分量，
 * 避免前奏误向后仰倒，同时让 Drop 1 居中背影真正实现 BV1TkhX6VEvz ±8.8° 左右踏步摆动！
 */
const leanForYaw = (yawDeg: number, fwdDeg: number, sideDeg: number): { pitch: number; waddleRoll: number } => {
  const r = (yawDeg * Math.PI) / 180;
  const fx = -Math.sin(r);
  const fy = Math.cos(r);
  const rx = Math.cos(r);
  const ry = Math.sin(r);
  const dx = fwdDeg * fx + sideDeg * rx;
  const dy = fwdDeg * fy + sideDeg * ry;
  return { pitch: -dy, waddleRoll: dx };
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
    // 柔润纯白圣光紧贴主角胸腹（z+0.58），南瓜头顶与颈缝绝不过曝，脚下血肉地面泛出青白圣辉
    fxLights.push(
      { at: [golemPos[0] - 0.62, golemPos[1], golemPos[2] + 0.58], color: '#edf9ff', intensity: 3.1, distance: 5.8 },
      { at: [golemPos[0] + 0.15, golemPos[1], golemPos[2] + 0.22], color: '#d8ffea', intensity: 3.4, distance: 4.8 },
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

  // Drop 1 背景怪物：极低幅度单向威压推移（随子镜硬切同步重置，绝不乱演走位打斗！）
  const subU = clamp((sec - shot.subStart) / Math.max(0.1, shot.subDur), 0, 1);
  const dropPush = subU * 0.42;
  const monsterSec = live2dFreezeSec(sec, shot.subStart, shot.subStart + 1.2, 0.14);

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

        {/* Cut 2（2.875–5.470s）：雪草交界开阔满脉台地背景血肉鸡与血肉猪（居主角右侧无遮挡贴地脉络坡面） */}
        {shot.id === 'cut2Vein' && (
          <group>
            <FleshChicken pose={{ loc: onGround(794.1, -539.2, 0.08), yaw: -125 }} sec={monsterSec} />
            <FleshChicken pose={{ loc: onGround(792.9, -536.8, 0.08), yaw: -95 }} sec={monsterSec + 0.6} />
            <FleshPig pose={{ loc: onGround(792.3, -539.7, 0.08), yaw: -110 }} sec={monsterSec + 0.2} />
            <FleshPig pose={{ loc: onGround(791.2, -537.2, 0.08), yaw: -140 }} sec={monsterSec + 0.9} />
            <FleshPig pose={{ loc: onGround(790.8, -542.8, 0.08), yaw: -85 }} sec={monsterSec + 0.5} />
          </group>
        )}

        {/* Cut 3（5.470–8.070s）：连片猩红血肉山坡背景血肉牛与血肉羊（四只清晰错开，贴地稳站猩红脊线） */}
        {shot.id === 'cut3Heavy' && (
          <group>
            <FleshCow pose={{ loc: onGround(826.4, -571.6, 0.88), yaw: 42 }} sec={monsterSec} />
            <FleshSheep pose={{ loc: onGround(823.0, -568.8, 0.88), yaw: 28 }} sec={monsterSec + 0.35} />
            <FleshSheep pose={{ loc: onGround(817.8, -568.8, 0.88), yaw: -35 }} sec={monsterSec + 1.0} />
            <FleshCow pose={{ loc: onGround(815.2, -572.4, 0.88), yaw: -52 }} sec={monsterSec + 0.7} />
          </group>
        )}

        {/* Cut 4（8.070–10.010s）：实心血肉荒原中景红眼僵尸与敌对肉块 + 远方完整三峰血肉巨山现形 */}
        {shot.id === 'cut4Wasteland' && (
          <group>
            <FleshBlob pose={{ loc: onGround(816.4, -572.9, 1.0), yaw: 105 }} variant={{ skin: 'hostile' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(818.1, -570.3, 1.0), yaw: 122 }} variant={{ skin: 'watcher' }} sec={monsterSec + 0.45} />
            <FleshParasiteZombie loc={onGround(817.9, -572.0, 1.0)} yaw={102} sec={monsterSec} phase={0.4} scale={1.18} />
            <FleshParasiteZombie loc={onGround(819.2, -574.7, 1.0)} yaw={96} sec={monsterSec} phase={1.7} scale={1.2} />
            <FleshParasiteZombie loc={onGround(819.3, -569.6, 1.0)} yaw={116} sec={monsterSec} phase={2.5} scale={1.18} />
            <FleshParasiteZombie loc={onGround(818.6, -566.8, 1.0)} yaw={124} sec={monsterSec} phase={1.1} scale={1.16} />
            <LivingFleshMountainBoss sec={monsterSec} awakeProgress={0.14} coreOverload={1.32} tentacleSweep={0.05} />
          </group>
        )}

        {/* Drop 1 Bar 1（10.010–12.600s，奇数段 60:40 回跳硬切）：五排对称红眼血肉寄生僵尸墙单向慢逼近 */}
        {shot.id === 'drop1Zombies' && (
          <group>
            {(
              [
                [815.6 - dropPush, -570.9, 74, 0.2, 1.12],
                [815.6 - dropPush, -575.5, 106, 1.1, 1.12],
                [817.2 - dropPush, -568.9, 68, 2.0, 1.15],
                [817.2 - dropPush, -577.5, 112, 0.8, 1.15],
                [818.6 - dropPush, -571.5, 80, 1.6, 1.18],
                [818.6 - dropPush, -574.9, 100, 2.7, 1.18],
                [820.0 - dropPush, -569.8, 72, 0.5, 1.2],
                [820.0 - dropPush, -576.6, 108, 3.1, 1.2],
                [821.0 - dropPush, -572.3, 86, 1.3, 1.2],
                [821.0 - dropPush, -574.1, 94, 2.4, 1.2],
              ] as const
            ).map(([zx, zy, zyaw, ph, sc], idx) => (
              <FleshParasiteZombie
                key={`d1z-${idx}`}
                loc={onGround(zx, zy, 1.0)}
                yaw={zyaw}
                sec={monsterSec}
                phase={ph}
                scale={sc}
              />
            ))}
            {/* 外翼贴地低伏血肉肉块衬边，绝不浮空、绝不遮挡正面红眼僵尸墙 */}
            <FleshBlob pose={{ loc: onGround(816.4 - dropPush * 0.5, -567.6, 0.85), yaw: 64 }} variant={{ skin: 'watcher' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(816.4 - dropPush * 0.5, -578.8, 0.85), yaw: 116 }} variant={{ skin: 'hostile' }} sec={monsterSec + 0.35} />
          </group>
        )}

        {/* Drop 1 Bar 2（12.600–15.195s，偶数段 40:60 突进 1.30× 近景硬切）：对称血肉牛羊 + 原生肉块 + 红眼僵尸大军 */}
        {shot.id === 'drop1Horde' && (
          <group>
            <FleshSheep pose={{ loc: onGround(815.5 - dropPush * 0.4, -570.8, 1.0), yaw: 72 }} sec={monsterSec + 0.2} />
            <FleshSheep pose={{ loc: onGround(815.5 - dropPush * 0.4, -575.6, 1.0), yaw: 108 }} sec={monsterSec + 0.8} />
            <FleshBlob pose={{ loc: onGround(815.9 - dropPush * 0.4, -569.1, 0.9), yaw: 68 }} variant={{ skin: 'hostile' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(815.9 - dropPush * 0.4, -577.3, 0.9), yaw: 112 }} variant={{ skin: 'primordial' }} sec={monsterSec + 0.35} />
            <FleshCow pose={{ loc: onGround(817.3 - dropPush * 0.5, -569.8, 1.0), yaw: 74 }} sec={monsterSec} />
            <FleshCow pose={{ loc: onGround(817.3 - dropPush * 0.5, -576.6, 1.0), yaw: 106 }} sec={monsterSec + 0.5} />
            <FleshPig pose={{ loc: onGround(818.4 - dropPush * 0.5, -571.5, 1.0), yaw: 80 }} sec={monsterSec + 0.4} />
            <FleshPig pose={{ loc: onGround(818.4 - dropPush * 0.5, -574.9, 1.0), yaw: 100 }} sec={monsterSec + 1.1} />
            <FleshBlob pose={{ loc: onGround(818.6 - dropPush * 0.5, -573.2, 1.0), yaw: 90 }} variant={{ skin: 'watcher' }} sec={monsterSec + 0.6} />
            <FleshCow pose={{ loc: onGround(820.2 - dropPush * 0.6, -573.2, 1.0), yaw: 90 }} sec={monsterSec + 0.9} />
            <FleshParasiteZombie loc={onGround(818.8 - dropPush * 0.5, -568.8, 1.0)} yaw={68} sec={monsterSec} phase={0.6} scale={1.16} />
            <FleshParasiteZombie loc={onGround(818.8 - dropPush * 0.5, -577.6, 1.0)} yaw={112} sec={monsterSec} phase={2.1} scale={1.16} />
            <FleshParasiteZombie loc={onGround(819.8 - dropPush * 0.6, -570.9, 1.0)} yaw={78} sec={monsterSec} phase={1.3} scale={1.18} />
            <FleshParasiteZombie loc={onGround(819.8 - dropPush * 0.6, -575.5, 1.0)} yaw={102} sec={monsterSec} phase={2.8} scale={1.18} />
            <FleshParasiteZombie loc={onGround(820.4 - dropPush * 0.6, -572.3, 1.0)} yaw={86} sec={monsterSec} phase={0.9} scale={1.18} />
            <FleshParasiteZombie loc={onGround(820.4 - dropPush * 0.6, -574.1, 1.0)} yaw={94} sec={monsterSec} phase={1.9} scale={1.18} />
          </group>
        )}
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
