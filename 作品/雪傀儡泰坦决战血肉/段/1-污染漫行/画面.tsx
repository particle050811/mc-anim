// 第一幕：污染漫行（0.00 – 16.00s），严格复刻 BV1TkhX6VEvz 原片站位与卡点切景，全面落地真实 雪原血肉-1207 地形！
// - 0.00–9.72s（前奏 1，4 拍污染递增近中景肖像跟拍，复刻 f_01/f_03/f_05）：
//   Cut 1 纯净积雪高山斜坡 → Cut 2 草雪恶脉+血肉鸡猪 → Cut 3 重度血肉谷+血肉牛羊 → Cut 4 血肉荒原+敌对肉块/红眼僵尸+远景血肉巨山；
// - 9.72–10.00s：黑屏重音顿挫；
// - 10.00–16.00s（Drop 1，复刻 f_11/f_14 居中近中景背影）：
//   红眼血肉寄生僵尸与肉块潮围堵 → 畸变血肉牛羊与原生肉块大军蜂拥 → 略压低仰拍居中孤勇背影直面拔地而起的 1×1×1 三峰血肉巨山！
// - 零字幕、零 Boss 血条！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, FleshChicken, FleshCow, FleshParasiteZombie, FleshPig, FleshSheep } from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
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
  post: Omit<ToonPostConfig, 'flash'>;
};

const themeForShot = (id: ReturnType<typeof act1ShotAt>['id']): ShotVisualTheme => {
  switch (id) {
    case 'cut1Pure':
      return {
        skyColor: '#98cef8',
        fogColor: '#cce6fc',
        fogNear: 28,
        fogFar: 260,
        ambientIntensity: 0.92,
        ambientColor: '#dff0ff',
        sunIntensity: 1.72,
        sunColor: '#fff9eb',
        terrainGain: 1.05,
        snowIntensity: 0.22,
        holyGlow: 0.04,
        post: {
          focusDist: 2.3,
          focusRange: 1.35,
          dofBlur: 7.5,
          outlinePx: 2.4,
          outlineMaxDist: 36,
          outlineColor: '#15121c',
          bloomThreshold: 0.84,
          bloomIntensity: 0.36,
          vignette: 0.26,
          colorGrade: [0.98, 1.01, 1.04],
          exposure: 1.06,
        },
      };
    case 'cut2Vein':
      return {
        skyColor: '#697a99',
        fogColor: '#7d8ba6',
        fogNear: 22,
        fogFar: 185,
        ambientIntensity: 0.72,
        ambientColor: '#b4c0d8',
        sunIntensity: 1.35,
        sunColor: '#ffe0d4',
        terrainGain: 0.96,
        snowIntensity: 0.12,
        holyGlow: 0.06,
        post: {
          focusDist: 2.3,
          focusRange: 1.35,
          dofBlur: 7.5,
          outlinePx: 2.4,
          outlineMaxDist: 36,
          outlineColor: '#150d16',
          bloomThreshold: 0.8,
          bloomIntensity: 0.44,
          vignette: 0.36,
          colorGrade: [1.02, 0.96, 1.0],
          exposure: 1.02,
        },
      };
    case 'cut3Heavy':
      return {
        skyColor: '#371e36',
        fogColor: '#482038',
        fogNear: 16,
        fogFar: 145,
        ambientIntensity: 0.54,
        ambientColor: '#8c5070',
        sunIntensity: 1.08,
        sunColor: '#ff96ae',
        terrainGain: 0.92,
        snowIntensity: 0.06,
        holyGlow: 0.14,
        post: {
          focusDist: 2.3,
          focusRange: 1.35,
          dofBlur: 7.5,
          outlinePx: 2.4,
          outlineMaxDist: 38,
          outlineColor: '#120812',
          bloomThreshold: 0.76,
          bloomIntensity: 0.54,
          vignette: 0.46,
          colorGrade: [1.06, 0.9, 0.96],
          exposure: 0.98,
        },
      };
    case 'cut4Wasteland':
      return {
        skyColor: '#1d0713',
        fogColor: '#2c0a19',
        fogNear: 18,
        fogFar: 195,
        ambientIntensity: 0.44,
        ambientColor: '#6e2a48',
        sunIntensity: 0.95,
        sunColor: '#ff6e92',
        terrainGain: 0.92,
        snowIntensity: 0.04,
        holyGlow: 0.36,
        post: {
          focusDist: 2.25,
          focusRange: 1.45,
          dofBlur: 6.8,
          outlinePx: 2.4,
          outlineMaxDist: 56,
          outlineColor: '#10050c',
          bloomThreshold: 0.74,
          bloomIntensity: 0.64,
          vignette: 0.54,
          colorGrade: [1.08, 0.87, 0.94],
          exposure: 0.98,
        },
      };
    case 'drop1Zombies':
      return {
        skyColor: '#16050c',
        fogColor: '#280914',
        fogNear: 12,
        fogFar: 92,
        ambientIntensity: 0.42,
        ambientColor: '#66263c',
        sunIntensity: 0.92,
        sunColor: '#ff667a',
        terrainGain: 0.94,
        snowIntensity: 0.04,
        holyGlow: 0.44,
        post: {
          focusDist: 2.2,
          focusRange: 1.8,
          dofBlur: 5.2,
          outlinePx: 2.3,
          outlineMaxDist: 44,
          outlineColor: '#0c0409',
          bloomThreshold: 0.76,
          bloomIntensity: 0.66,
          vignette: 0.6,
          colorGrade: [1.08, 0.92, 0.94],
          exposure: 1.03,
        },
      };
    case 'drop1Horde':
      return {
        skyColor: '#13040b',
        fogColor: '#260716',
        fogNear: 11,
        fogFar: 86,
        ambientIntensity: 0.4,
        ambientColor: '#632242',
        sunIntensity: 0.88,
        sunColor: '#ff5278',
        terrainGain: 0.92,
        snowIntensity: 0.04,
        holyGlow: 0.46,
        post: {
          focusDist: 2.1,
          focusRange: 1.85,
          dofBlur: 5.0,
          outlinePx: 2.3,
          outlineMaxDist: 46,
          outlineColor: '#0b0408',
          bloomThreshold: 0.75,
          bloomIntensity: 0.7,
          vignette: 0.62,
          colorGrade: [1.1, 0.88, 0.95],
          exposure: 1.02,
        },
      };
    case 'drop1Mountain':
      return {
        skyColor: '#14050d',
        fogColor: '#240816',
        fogNear: 26,
        fogFar: 260,
        ambientIntensity: 0.46,
        ambientColor: '#6d2a48',
        sunIntensity: 1.02,
        sunColor: '#ff6b8f',
        terrainGain: 0.98,
        snowIntensity: 0.05,
        holyGlow: 0.48,
        post: {
          focusDist: 2.1,
          focusRange: 2.8,
          dofBlur: 3.4,
          outlinePx: 2.1,
          outlineMaxDist: 140,
          outlineColor: '#0b0409',
          bloomThreshold: 0.74,
          bloomIntensity: 0.7,
          vignette: 0.58,
          colorGrade: [1.08, 0.89, 0.96],
          exposure: 1.03,
        },
      };
  }
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const shot = act1ShotAt(sec);
  const theme = themeForShot(shot.id);
  const { golemPos, cam, isStandOff } = shot;

  // 15fps 手书抽帧时钟，复刻 BV1TkhX6VEvz 摇摆蹒跚的手书动画质感
  const stepSec = Math.floor(sec * 15) / 15;
  const waddle = isStandOff ? Math.sin(stepSec * 4.4) * 3.0 : Math.sin(stepSec * 7.6) * 7.8;
  const armSwing = Math.sin(stepSec * 7.6) * 16;
  const headSway = Math.sin(stepSec * 3.8) * 4.5;

  // 9.72–10.00s 黑屏重音顿挫（精准复刻 BV1TkhX6VEvz 黑切转 Drop 1）
  const blackCut =
    sec >= 9.72 && sec < 10.0 ? -1 : sec >= 9.66 && sec < 9.72 ? -smoothstep(9.66, 9.72, sec) : 0;

  // 动态光池：为主角胸腹柔白圣光 + 暗红/紫红围堵逆光与血肉山腹紫核提供层次光照
  const fxLights: FxLight[] = [];
  if (isStandOff) {
    // 居中背影胸腹柔和圣白光（不过曝橘纹南瓜头）
    fxLights.push({
      at: [golemPos[0] - 0.55, golemPos[1], golemPos[2] + 0.95],
      color: '#e8f6ff',
      intensity: 4.8,
      distance: 8,
    });
    if (shot.id === 'drop1Zombies') {
      // 呼应 f_11：正前方暖金暗红逆光衬出红眼僵尸左右围堵剪影
      fxLights.push(
        { at: [golemPos[0] + 10, golemPos[1], golemPos[2] + 6.5], color: '#ff5c38', intensity: 36, distance: 32 },
        { at: [golemPos[0] + 6, golemPos[1] + 5.5, golemPos[2] + 3.8], color: '#ff1e4a', intensity: 22, distance: 22 },
        { at: [golemPos[0] + 6, golemPos[1] - 5.5, golemPos[2] + 3.8], color: '#ff1e4a', intensity: 22, distance: 22 },
      );
    } else if (shot.id === 'drop1Horde') {
      fxLights.push(
        { at: [golemPos[0] + 9, golemPos[1], golemPos[2] + 6.0], color: '#ff285a', intensity: 40, distance: 34 },
        { at: [golemPos[0] + 7, golemPos[1] + 5.0, golemPos[2] + 3.5], color: '#bf26ff', intensity: 26, distance: 24 },
        { at: [golemPos[0] + 7, golemPos[1] - 5.0, golemPos[2] + 3.5], color: '#ff244e', intensity: 26, distance: 24 },
      );
    } else {
      // 呼应 f_14：血肉巨山山腹深紫微光 + 前崖暗红背光
      fxLights.push(
        { at: [...ANCHORS.fleshCore], color: '#d442ff', intensity: 95, distance: 120 },
        { at: [golemPos[0] + 18, golemPos[1], golemPos[2] + 18], color: '#ff2454', intensity: 48, distance: 65 },
      );
    }
  } else if (shot.id === 'cut4Wasteland') {
    fxLights.push(
      { at: [golemPos[0] - 0.3, golemPos[1] - 0.9, golemPos[2] + 1.15], color: '#eef8ff', intensity: 3.4, distance: 7 },
      { at: [golemPos[0] + 8, golemPos[1] + 3, golemPos[2] + 4.5], color: '#ff2250', intensity: 26, distance: 28 },
      { at: [...ANCHORS.fleshCore], color: '#cc3aff', intensity: 80, distance: 110 },
    );
  } else {
    // 前 3 拍轻微主角塑形补光，让雪球与南瓜头在景深背景前更立体清晰
    fxLights.push({
      at: [golemPos[0] + 0.6, golemPos[1] - 1.2, golemPos[2] + 1.3],
      color: shot.id === 'cut1Pure' ? '#fffaf0' : '#eef7ff',
      intensity: shot.id === 'cut1Pure' ? 2.2 : 3.2,
      distance: 7,
    });
  }

  // Drop 1 怪物随时间微微逼近（0.7 格缓慢压迫）
  const dropPush = clamp((sec - 10.0) / 4.0, 0, 1) * 0.7;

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
        post={{ ...theme.post, flash: blackCut }}
        fxLights={fxLights}
      >
        <ambientLight intensity={theme.ambientIntensity} color={theme.ambientColor} />
        {/* 方向光位置为相对原点方向向量：[-120, -95, 155] 自西南上方斜照雪山与主角正面，避免用世界坐标造成全山逆光！ */}
        <directionalLight
          position={[-120, -95, 155]}
          intensity={theme.sunIntensity}
          color={theme.sunColor}
          castShadow
        />

        {/* 真实 Minecraft 雪山与 Biomancy 血肉上山地形 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={shot.corruptionStage}
          terrainGain={theme.terrainGain}
        />

        {/* 开头雪原温柔飘雪，越深入污染区雪花越稀疏 */}
        <BlizzardDomain
          simSec={sec}
          intensity={theme.snowIntensity}
          center={[golemPos[0] + 4, golemPos[1], golemPos[2]]}
          avoidCam={cam.pos}
        />

        {/* 主角：小雪傀儡（前奏 4 拍 15fps 摇摆朝 +X 行进，Drop 1 居中背影迎战） */}
        <SnowGolem
          pose={{
            loc: golemPos,
            yaw: -90,
            waddleRoll: waddle,
            headRot: isStandOff
              ? [shot.id === 'drop1Mountain' ? 10 : 2, Math.sin(stepSec * 2.2) * 3.5, 0]
              : [shot.id === 'cut4Wasteland' ? 5 : 2, -10 + headSway, headSway * 0.5],
            leftArm: isStandOff ? [10, 34] : [armSwing, 26],
            rightArm: isStandOff ? [10, -34] : [-armSwing, -26],
            scale: 1,
          }}
          holyGlow={theme.holyGlow}
        />

        {/* Cut 2（2.5–5.0s）：草雪恶脉虚化背景中游荡真实 Biomancy 血肉鸡与血肉猪 */}
        {shot.id === 'cut2Vein' && (
          <group>
            <FleshChicken pose={{ loc: onGround(787.2 + (sec - 2.5) * 0.25, -557.5, 0), yaw: -115 }} sec={sec} />
            <FleshChicken pose={{ loc: onGround(785.6, -556.0, 0), yaw: 145 }} sec={sec + 0.6} />
            <FleshPig pose={{ loc: onGround(789.4 - (sec - 2.5) * 0.2, -555.0, 0), yaw: 120 }} sec={sec + 0.2} />
            <FleshPig pose={{ loc: onGround(784.0, -554.2, 0), yaw: -155 }} sec={sec + 0.9} />
          </group>
        )}

        {/* Cut 3（5.0–7.5s）：重度血肉侵蚀山坡背景浮现血肉牛与血肉羊 */}
        {shot.id === 'cut3Heavy' && (
          <group>
            <FleshCow pose={{ loc: onGround(801.4, -566.2, 0), yaw: 155 }} sec={sec} />
            <FleshCow pose={{ loc: onGround(804.6, -564.0, 1.0), yaw: 135 }} sec={sec + 0.7} />
            <FleshSheep pose={{ loc: onGround(800.6, -565.0, 0), yaw: -145 }} sec={sec + 0.35} />
            <FleshSheep pose={{ loc: onGround(802.8, -567.8, 0), yaw: 168 }} sec={sec + 1.0} />
          </group>
        )}

        {/* Cut 4（7.5–10.0s）：血肉荒原中景敌对肉块 + 红眼寄生僵尸，远处血肉巨山压迫现形 */}
        {shot.id === 'cut4Wasteland' && (
          <group>
            <FleshBlob pose={{ loc: onGround(818.6, -570.6, 1.0), yaw: 112 }} variant={{ skin: 'hostile' }} sec={sec} />
            <FleshBlob pose={{ loc: onGround(820.2, -567.2, 1.0), yaw: 128 }} variant={{ skin: 'watcher' }} sec={sec + 0.45} />
            <FleshParasiteZombie loc={onGround(820.6, -568.4, 1.0)} yaw={118} sec={sec} phase={0.4} scale={1.08} />
            <FleshParasiteZombie loc={onGround(822.4, -570.8, 1.0)} yaw={102} sec={sec} phase={1.7} scale={1.12} />
            <LivingFleshMountainBoss sec={sec} awakeProgress={0.05} coreOverload={0.75} tentacleSweep={0.05} />
          </group>
        )}

        {/* Drop 1A（10.0–12.0s，呼应 f_11）：红眼血肉寄生僵尸群 + 监视者/敌对 FleshBlob 潮左右对称夹击逼近！ */}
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
                sec={sec}
                phase={ph}
                scale={sc}
              />
            ))}
            <FleshBlob
              pose={{ loc: onGround(809.4 - dropPush * 0.6, -572.2, 1.0), yaw: 70 }}
              variant={{ skin: 'watcher' }}
              sec={sec}
            />
            <FleshBlob
              pose={{ loc: onGround(809.6 - dropPush * 0.6, -575.8, 1.0), yaw: 112 }}
              variant={{ skin: 'hostile' }}
              sec={sec + 0.35}
            />
            <FleshBlob
              pose={{ loc: onGround(813.4 - dropPush * 0.8, -573.9, 1.0), yaw: 90 }}
              variant={{ skin: 'primordial' }}
              sec={sec + 0.7}
            />
          </group>
        )}

        {/* Drop 1B（12.0–14.0s）：畸变血肉牛羊 + 原生肉块大军蜂拥围堵，暗红逆光拉满剪影张力！ */}
        {shot.id === 'drop1Horde' && (
          <group>
            <FleshCow pose={{ loc: onGround(811.2 - dropPush * 0.5, -570.8, 1.0), yaw: 72 }} sec={sec} />
            <FleshCow pose={{ loc: onGround(811.4 - dropPush * 0.5, -577.2, 1.0), yaw: 108 }} sec={sec + 0.5} />
            <FleshCow pose={{ loc: onGround(815.2 - dropPush * 0.6, -573.8, 1.0), yaw: 90 }} sec={sec + 0.9} />
            <FleshSheep pose={{ loc: onGround(810.0 - dropPush * 0.4, -572.3, 1.0), yaw: 68 }} sec={sec + 0.2} />
            <FleshSheep pose={{ loc: onGround(810.2 - dropPush * 0.4, -575.7, 1.0), yaw: 114 }} sec={sec + 0.8} />
            <FleshPig pose={{ loc: onGround(813.2 - dropPush * 0.5, -571.6, 1.0), yaw: 80 }} sec={sec + 0.4} />
            <FleshPig pose={{ loc: onGround(813.2 - dropPush * 0.5, -576.4, 1.0), yaw: 100 }} sec={sec + 1.1} />
            <FleshBlob pose={{ loc: onGround(809.2, -572.6, 1.0), yaw: 76 }} variant={{ skin: 'primordial' }} sec={sec} />
            <FleshBlob pose={{ loc: onGround(809.4, -575.4, 1.0), yaw: 104 }} variant={{ skin: 'hostile' }} sec={sec + 0.3} />
            <FleshBlob pose={{ loc: onGround(812.0, -573.9, 1.0), yaw: 90 }} variant={{ skin: 'watcher' }} sec={sec + 0.6} />
            <FleshBlob pose={{ loc: onGround(814.5, -569.8, 1.0), yaw: 66 }} variant={{ skin: 'hostile' }} sec={sec + 0.85} />
            <FleshBlob pose={{ loc: onGround(814.5, -578.2, 1.0), yaw: 116 }} variant={{ skin: 'primordial' }} sec={sec + 1.1} />
            <FleshParasiteZombie loc={onGround(813.8, -569.2, 1.0)} yaw={65} sec={sec} phase={0.6} scale={1.14} />
            <FleshParasiteZombie loc={onGround(813.8, -578.8, 1.0)} yaw={115} sec={sec} phase={2.1} scale={1.14} />
          </group>
        )}

        {/* Drop 1C（14.0–16.0s，呼应 f_14）：居中背影正前方拔地而起整座 1×1×1 Biomancy 三峰血肉巨山 + 蛰伏山腹动态器官层！ */}
        {shot.id === 'drop1Mountain' && (
          <group>
            <LivingFleshMountainBoss
              sec={sec}
              awakeProgress={lerp(0.08, 0.2, clamp((sec - 14.0) / 2.0, 0, 1))}
              coreOverload={lerp(0.85, 1.15, clamp((sec - 14.0) / 2.0, 0, 1))}
              tentacleSweep={0.12}
            />
            {/* 近中景两翼少量暗影生物勾勒空间纵深，中心视野彻底让位给遮天血肉巨山 */}
            <FleshParasiteZombie loc={onGround(811.8, -569.4, 1.0)} yaw={68} sec={sec} phase={0.3} scale={1.1} />
            <FleshParasiteZombie loc={onGround(811.8, -578.6, 1.0)} yaw={112} sec={sec} phase={1.9} scale={1.1} />
            <FleshBlob pose={{ loc: onGround(810.5, -570.8, 1.0), yaw: 72 }} variant={{ skin: 'watcher' }} sec={sec} />
            <FleshBlob pose={{ loc: onGround(810.5, -577.2, 1.0), yaw: 108 }} variant={{ skin: 'hostile' }} sec={sec + 0.5} />
          </group>
        )}
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
