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
        skyColor: '#98cef8',
        fogColor: '#cce6fc',
        fogNear: 24,
        fogFar: 240,
        ambientIntensity: lerp(0.84, 1.02, sunrise),
        ambientColor: '#dff0ff',
        sunIntensity: lerp(1.5, 2.05, sunrise),
        sunColor: sunrise > 0 ? '#ffe8b8' : '#fff9eb',
        terrainGain: 1.05,
        snowIntensity: 0.24,
        holyGlow: lerp(0.04, 0.14, sunrise),
        post: {
          focusDist: 2.38,
          focusRange: 1.15,
          dofBlur: 8.8,
          outlinePx: 2.8,
          outlineMaxDist: 34,
          outlineColor: '#120e18',
          bloomThreshold: 0.82,
          bloomIntensity: lerp(0.36, 0.56, sunrise),
          vignette: 0.34,
          colorGrade: [lerp(0.98, 1.05, sunrise), 1.01, lerp(1.04, 0.96, sunrise)],
          exposure: lerp(1.04, 1.1, sunrise),
        },
      };
    }
    case 'cut2Vein':
      return {
        skyColor: '#697a99',
        fogColor: '#7d8ba6',
        fogNear: 20,
        fogFar: 175,
        ambientIntensity: 0.72,
        ambientColor: '#b4c0d8',
        sunIntensity: 1.38,
        sunColor: '#ffe0d4',
        terrainGain: 0.96,
        snowIntensity: 0.12,
        holyGlow: 0.08,
        post: {
          focusDist: 2.35,
          focusRange: 1.15,
          dofBlur: 8.5,
          outlinePx: 2.8,
          outlineMaxDist: 34,
          outlineColor: '#140c16',
          bloomThreshold: 0.78,
          bloomIntensity: 0.48,
          vignette: 0.4,
          colorGrade: [1.02, 0.96, 1.0],
          exposure: 1.02,
        },
      };
    case 'cut3Heavy':
      return {
        skyColor: '#371e36',
        fogColor: '#482038',
        fogNear: 15,
        fogFar: 138,
        ambientIntensity: 0.54,
        ambientColor: '#8c5070',
        sunIntensity: 1.08,
        sunColor: '#ff96ae',
        terrainGain: 0.92,
        snowIntensity: 0.06,
        holyGlow: 0.16,
        post: {
          focusDist: 2.32,
          focusRange: 1.15,
          dofBlur: 8.2,
          outlinePx: 2.8,
          outlineMaxDist: 36,
          outlineColor: '#120812',
          bloomThreshold: 0.74,
          bloomIntensity: 0.58,
          vignette: 0.48,
          colorGrade: [1.06, 0.9, 0.96],
          exposure: 0.98,
        },
      };
    case 'cut4Wasteland':
      return {
        skyColor: '#190610',
        fogColor: '#260916',
        fogNear: 16,
        fogFar: 185,
        ambientIntensity: 0.42,
        ambientColor: '#6e2a48',
        sunIntensity: 0.92,
        sunColor: '#ff6e92',
        terrainGain: 0.92,
        snowIntensity: 0.04,
        holyGlow: 0.34,
        post: {
          focusDist: 2.15,
          focusRange: 1.3,
          dofBlur: 7.2,
          outlinePx: 2.8,
          outlineMaxDist: 52,
          outlineColor: '#0e040a',
          bloomThreshold: 0.72,
          bloomIntensity: 0.68,
          vignette: 0.56,
          colorGrade: [1.08, 0.87, 0.94],
          exposure: 0.96,
        },
      };
    case 'drop1Zombies':
      return {
        skyColor: '#14040a',
        fogColor: '#240812',
        fogNear: 12,
        fogFar: 90,
        ambientIntensity: 0.4,
        ambientColor: '#66243a',
        sunIntensity: 0.88,
        sunColor: '#ff6276',
        terrainGain: 0.92,
        snowIntensity: 0.04,
        holyGlow: 0.72,
        post: {
          focusDist: 2.15,
          focusRange: 1.65,
          dofBlur: 5.5,
          outlinePx: 2.6,
          outlineMaxDist: 44,
          outlineColor: '#0a0308',
          bloomThreshold: 0.7,
          bloomIntensity: 0.86,
          vignette: 0.6,
          colorGrade: [1.08, 0.92, 0.94],
          exposure: 1.04,
        },
      };
    case 'drop1Horde':
      return {
        skyColor: '#110309',
        fogColor: '#220614',
        fogNear: 11,
        fogFar: 86,
        ambientIntensity: 0.38,
        ambientColor: '#632040',
        sunIntensity: 0.86,
        sunColor: '#ff5076',
        terrainGain: 0.9,
        snowIntensity: 0.04,
        holyGlow: 0.78,
        post: {
          focusDist: 2.08,
          focusRange: 1.7,
          dofBlur: 5.2,
          outlinePx: 2.6,
          outlineMaxDist: 46,
          outlineColor: '#0a0308',
          bloomThreshold: 0.68,
          bloomIntensity: 0.92,
          vignette: 0.62,
          colorGrade: [1.1, 0.88, 0.95],
          exposure: 1.04,
        },
      };
  }
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const shot = act1ShotAt(sec);
  const theme = themeForShot(shot.id, sec);
  const { golemPos, cam, isStandOff } = shot;

  // ====== 30fps 逐帧实测步态（全 60fps 丝滑输出 + 大振幅顿挫滞留，绝非绵软小晃！） ======
  const introGait = bv1IntroGait(sec, MUSIC.intro0);
  const dropGait = bv1DropGait(Math.max(0, sec - shot.subStart), shot.dropPhase0);

  const locWithBob: [number, number, number] = isStandOff
    ? [golemPos[0], golemPos[1], golemPos[2] + dropGait.dz]
    : [golemPos[0] + introGait.dxLunge, golemPos[1], golemPos[2] + introGait.dz];

  // Drop 1 入场前 0.55s 暗夜沉降：环境与主光同步压暗，唯独主角 9.59s 单帧点亮暖红圣辉
  const ambMul = 1 - shot.darken * 0.82;
  const holyGlowNow = shot.warmIgnite ? 0.68 : theme.holyGlow;

  // 动态光池
  const fxLights: FxLight[] = [];
  if (isStandOff) {
    // 居中背影刺眼纯白圣光灯塔 + 脚下血红地面泛出青白圣辉（还原 BV1TkhX6VEvz Drop 1）
    fxLights.push(
      { at: [golemPos[0] - 0.52, golemPos[1], golemPos[2] + 0.92], color: '#f2faff', intensity: 6.8, distance: 9 },
      { at: [golemPos[0] + 0.1, golemPos[1], golemPos[2] + 0.25], color: '#d8ffea', intensity: 3.4, distance: 4.5 },
    );
    if (shot.id === 'drop1Zombies') {
      fxLights.push(
        { at: [golemPos[0] + 10, golemPos[1], golemPos[2] + 6.5], color: '#ff4e2a', intensity: 38, distance: 34 },
        { at: [golemPos[0] + 6, golemPos[1] + 5.5, golemPos[2] + 3.8], color: '#ff1a46', intensity: 24, distance: 22 },
        { at: [golemPos[0] + 6, golemPos[1] - 5.5, golemPos[2] + 3.8], color: '#ff1a46', intensity: 24, distance: 22 },
      );
    } else {
      fxLights.push(
        { at: [golemPos[0] + 9, golemPos[1], golemPos[2] + 6.0], color: '#ff2254', intensity: 42, distance: 36 },
        { at: [golemPos[0] + 7, golemPos[1] + 5.0, golemPos[2] + 3.5], color: '#bf26ff', intensity: 28, distance: 26 },
        { at: [golemPos[0] + 7, golemPos[1] - 5.0, golemPos[2] + 3.5], color: '#ff2048', intensity: 28, distance: 26 },
      );
    }
  } else if (shot.id === 'cut4Wasteland') {
    fxLights.push(
      {
        at: [golemPos[0] - 0.25, golemPos[1] - 0.9, golemPos[2] + 1.15],
        color: shot.warmIgnite ? '#ff9d6e' : '#eef8ff',
        intensity: shot.warmIgnite ? 7.2 : 3.2,
        distance: 7.5,
      },
      { at: [golemPos[0] + 8, golemPos[1] + 3, golemPos[2] + 4.5], color: '#ff2250', intensity: 26 * ambMul, distance: 28 },
      { at: [...ANCHORS.fleshCore], color: '#cc3aff', intensity: 80 * ambMul, distance: 110 },
    );
  } else {
    fxLights.push({
      at: [golemPos[0] + 0.6, golemPos[1] - 1.2, golemPos[2] + 1.3],
      color: shot.id === 'cut1Pure' ? '#fff6dc' : '#eef7ff',
      intensity: shot.id === 'cut1Pure' ? 2.6 : 3.2,
      distance: 7,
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

        {/* 主角：小雪傀儡（前奏大振幅顿挫点头大步 + Drop 1 居中镜像 ±8.8° 踏步八字备战！） */}
        <SnowGolem
          pose={{
            loc: locWithBob,
            yaw: -90,
            pitch: isStandOff ? 0 : introGait.headPitchDeg * 0.45,
            torsoYaw: isStandOff ? 0 : introGait.torsoYawDeg,
            waddleRoll: isStandOff ? dropGait.rollDeg : introGait.waddleRollDeg,
            headRot: isStandOff
              ? [3, 0, dropGait.headExtraRoll]
              : [introGait.headPitchDeg, -8 + introGait.torsoYawDeg * 0.35, introGait.waddleRollDeg * 0.35],
            leftArm: isStandOff ? [6, 26] : [introGait.armSwingDeg, 22],
            rightArm: isStandOff ? [6, -26] : [-introGait.armSwingDeg, -22],
            scale: 1,
          }}
          holyGlow={holyGlowNow}
        />

        {/* Cut 2（2.875–5.470s）：草雪恶脉虚化背景血肉鸡与血肉猪（微呼吸活海报） */}
        {shot.id === 'cut2Vein' && (
          <group>
            <FleshChicken pose={{ loc: onGround(787.2, -557.5, 0), yaw: -115 }} sec={monsterSec} />
            <FleshChicken pose={{ loc: onGround(785.6, -556.0, 0), yaw: 145 }} sec={monsterSec + 0.6} />
            <FleshPig pose={{ loc: onGround(789.4, -555.0, 0), yaw: 120 }} sec={monsterSec + 0.2} />
            <FleshPig pose={{ loc: onGround(784.0, -554.2, 0), yaw: -155 }} sec={monsterSec + 0.9} />
          </group>
        )}

        {/* Cut 3（5.470–8.070s）：重度血肉侵蚀山坡背景血肉牛与血肉羊 */}
        {shot.id === 'cut3Heavy' && (
          <group>
            <FleshCow pose={{ loc: onGround(801.4, -566.2, 0), yaw: 155 }} sec={monsterSec} />
            <FleshCow pose={{ loc: onGround(804.6, -564.0, 1.0), yaw: 135 }} sec={monsterSec + 0.7} />
            <FleshSheep pose={{ loc: onGround(800.6, -565.0, 0), yaw: -145 }} sec={monsterSec + 0.35} />
            <FleshSheep pose={{ loc: onGround(802.8, -567.8, 0), yaw: 168 }} sec={monsterSec + 1.0} />
          </group>
        )}

        {/* Cut 4（8.070–10.010s）：血肉荒原敌对肉块 + 红眼僵尸 + 远方血肉巨山现形 */}
        {shot.id === 'cut4Wasteland' && (
          <group>
            <FleshBlob pose={{ loc: onGround(818.6, -570.6, 1.0), yaw: 112 }} variant={{ skin: 'hostile' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(820.2, -567.2, 1.0), yaw: 128 }} variant={{ skin: 'watcher' }} sec={monsterSec + 0.45} />
            <FleshParasiteZombie loc={onGround(820.6, -568.4, 1.0)} yaw={118} sec={monsterSec} phase={0.4} scale={1.08} />
            <FleshParasiteZombie loc={onGround(822.4, -570.8, 1.0)} yaw={102} sec={monsterSec} phase={1.7} scale={1.12} />
            <LivingFleshMountainBoss sec={monsterSec} awakeProgress={0.08} coreOverload={0.85} tentacleSweep={0.04} />
          </group>
        )}

        {/* Drop 1 Bar 1（10.010–12.600s，奇数段 60:40 回跳硬切）：红眼血肉寄生僵尸墙单向慢逼近 */}
        {shot.id === 'drop1Zombies' && (
          <group>
            {(
              [
                [810.4 - dropPush, -571.0, 74, 0.2, 1.12],
                [810.4 - dropPush, -577.0, 106, 1.1, 1.12],
                [812.6 - dropPush, -569.6, 68, 2.0, 1.14],
                [812.6 - dropPush, -578.4, 112, 0.8, 1.14],
                [814.8 - dropPush, -570.5, 76, 1.6, 1.16],
                [814.8 - dropPush, -577.5, 104, 2.7, 1.16],
                [816.8 - dropPush, -572.2, 84, 0.5, 1.15],
                [816.8 - dropPush, -575.8, 96, 3.1, 1.15],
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
            <FleshBlob pose={{ loc: onGround(809.4 - dropPush * 0.5, -572.2, 1.0), yaw: 70 }} variant={{ skin: 'watcher' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(809.6 - dropPush * 0.5, -575.8, 1.0), yaw: 112 }} variant={{ skin: 'hostile' }} sec={monsterSec + 0.35} />
            <FleshBlob pose={{ loc: onGround(813.4 - dropPush * 0.7, -573.9, 1.0), yaw: 90 }} variant={{ skin: 'primordial' }} sec={monsterSec + 0.7} />
          </group>
        )}

        {/* Drop 1 Bar 2（12.600–15.195s，偶数段 40:60 突进 1.30× 近景硬切）：血肉牛羊 + 原生肉块大军 */}
        {shot.id === 'drop1Horde' && (
          <group>
            <FleshCow pose={{ loc: onGround(811.2 - dropPush * 0.5, -570.8, 1.0), yaw: 72 }} sec={monsterSec} />
            <FleshCow pose={{ loc: onGround(811.4 - dropPush * 0.5, -577.2, 1.0), yaw: 108 }} sec={monsterSec + 0.5} />
            <FleshCow pose={{ loc: onGround(815.2 - dropPush * 0.6, -573.8, 1.0), yaw: 90 }} sec={monsterSec + 0.9} />
            <FleshSheep pose={{ loc: onGround(810.0 - dropPush * 0.4, -572.3, 1.0), yaw: 68 }} sec={monsterSec + 0.2} />
            <FleshSheep pose={{ loc: onGround(810.2 - dropPush * 0.4, -575.7, 1.0), yaw: 114 }} sec={monsterSec + 0.8} />
            <FleshPig pose={{ loc: onGround(813.2 - dropPush * 0.5, -571.6, 1.0), yaw: 80 }} sec={monsterSec + 0.4} />
            <FleshPig pose={{ loc: onGround(813.2 - dropPush * 0.5, -576.4, 1.0), yaw: 100 }} sec={monsterSec + 1.1} />
            <FleshBlob pose={{ loc: onGround(809.2, -572.6, 1.0), yaw: 76 }} variant={{ skin: 'primordial' }} sec={monsterSec} />
            <FleshBlob pose={{ loc: onGround(809.4, -575.4, 1.0), yaw: 104 }} variant={{ skin: 'hostile' }} sec={monsterSec + 0.3} />
            <FleshBlob pose={{ loc: onGround(812.0, -573.9, 1.0), yaw: 90 }} variant={{ skin: 'watcher' }} sec={monsterSec + 0.6} />
            <FleshBlob pose={{ loc: onGround(814.5, -569.8, 1.0), yaw: 66 }} variant={{ skin: 'hostile' }} sec={monsterSec + 0.85} />
            <FleshBlob pose={{ loc: onGround(814.5, -578.2, 1.0), yaw: 116 }} variant={{ skin: 'primordial' }} sec={monsterSec + 1.1} />
            <FleshParasiteZombie loc={onGround(813.8, -569.2, 1.0)} yaw={65} sec={monsterSec} phase={0.6} scale={1.14} />
            <FleshParasiteZombie loc={onGround(813.8, -578.8, 1.0)} yaw={115} sec={monsterSec} phase={2.1} scale={1.14} />
          </group>
        )}
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
