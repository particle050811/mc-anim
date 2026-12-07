// 第二幕：绝境吞果（全局 16.00 – 31.50s，段内 0.00 – 15.50s）
// 0.0–3.2s：血肉巨山 / 活体血肉墙遮天蔽日现世；
// 3.2–6.0s：致敬 BV1rZgw6qEBn 2 颗红心小雪傀儡仰视百格巨山，倔强掷出一颗小雪球砸在肉墙上毫无波澜；
// 6.0–9.0s：血肉巨浪冲击震飞小雪傀儡，坠入山脚断崖血肉裂缝；
// 9.0–15.5s：残血半颗红心闪烁，在血肉环抱的最后一块纯白雪地上发现并吃下怡人花与阴郁果，红心黄心开始疯狂暴涨！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { Cam } from '@engine/core/机位.ts';
import { cameraShake, shakePresets, type Impact } from '@库/特效/震屏.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { getBlockMaterial } from '../../画面/贴图集.ts';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, TitanMiraclePlant } from '../../实体/血肉生物.tsx';
import { PrimordialFleshTitan } from '../../实体/原始血肉泰坦.tsx';
import { BattleArenaTerrain } from '../../场景/渐进血肉雪原.tsx';
import { LivingFleshWall } from '../../特效/血肉技能特效.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const act2Impacts: readonly Impact[] = [
  { sec: 0.1, strength: 0.012, durationSec: 0.6, dir: [0, 0, -1] },
  { sec: 6.0, ...shakePresets.explosion, dir: [0.3, -1, 0.2] },
  { sec: 6.5, ...shakePresets.heavy, dir: [0, 0, -1] },
  { sec: 12.7, strength: 0.014, durationSec: 0.8, dir: [0, 0, 1] },
];

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const stepSec = Math.floor(sec * 15) / 15;

  const isReveal = sec < 3.2;
  const isStare = sec >= 3.2 && sec < 6.0;
  const isKnock = sec >= 6.0 && sec < 9.0;
  const isPit = sec >= 9.0;

  // 小雪傀儡位置与动作
  let golemPos: [number, number, number] = [0, -14, 0.05];
  let golemPitch = 0;
  let golemRoll = Math.sin(stepSec * 4) * 2.5;
  let rightArm: [number, number] = [10, -25];
  let leftArm: [number, number] = [10, 25];
  let hurt = 0;

  if (isStare) {
    // 4.8s 奋力扬臂掷出小雪球！
    const throwU = clamp((sec - 4.45) / 0.55, 0, 1);
    rightArm = [lerp(12, 138, Math.sin(throwU * Math.PI)), -22];
  } else if (isKnock) {
    const flyU = clamp((sec - 6.0) / 1.4, 0, 1);
    golemPos = [lerp(0, -1.6, flyU), lerp(-14, -22, flyU), 0.05 + Math.sin(flyU * Math.PI) * 7.5];
    golemPitch = flyU * 62;
    golemRoll = flyU * 48;
    hurt = sec < 6.8 ? 1 - (sec - 6.0) / 0.8 : 0;
  } else if (isPit) {
    // 9.0–15.5s 在血肉裂缝净土深坑里爬向怡人花（y=-17.3）与阴郁果（y=-16.8）
    const crawlU = smoothstep(9.3, 12.2, sec);
    golemPos = [lerp(-1.4, -0.35, crawlU), lerp(-19.5, -17.6, crawlU), 0.15];
    golemPitch = lerp(38, 6, smoothstep(10.5, 13.4, sec));
    golemRoll = lerp(18, Math.sin(sec * 8) * 3, smoothstep(10.8, 13.0, sec));
    rightArm = [lerp(40, 88, smoothstep(10.2, 12.5, sec)), -15];
    leftArm = [lerp(30, 82, smoothstep(10.6, 12.8, sec)), 15];
  }

  // 4.8–5.6s 小雪球飞向百格肉山并碎成微尘
  const ballT = sec - 4.8;
  const showBall = ballT >= 0 && ballT < 0.75;
  const ballU = clamp(ballT / 0.5, 0, 1);
  const snowMat = getBlockMaterial('snow', { emissive: '#e8f8ff', emissiveIntensity: 0.45 });

  // 吃下怡人花（10.8s）与阴郁果（12.6s）进度
  const eatPleasantU = smoothstep(10.7, 11.4, sec);
  const eatMalgrumU = smoothstep(12.5, 13.2, sec);
  const auraGlow = smoothstep(12.6, 14.8, sec);
  const endBlack = -smoothstep(15.05, 15.48, sec);

  // 分镜机位设计
  let baseCam: Cam;
  if (isReveal) {
    const u = smoothstep(0, 3.2, sec);
    baseCam = {
      pos: [lerp(2, 12, u), lerp(-22, -34, u), lerp(2.2, 10.5, u)],
      tgt: [0, 34, lerp(14, 29, u)],
      lens: lerp(26, 20, u),
      roll: 0,
    };
  } else if (isStare) {
    // 复刻 BV1rZgw6qEBn 经典以小博大构图：右下角小雪傀儡（头顶 2 颗红心），左上至天穹是百格暗红血肉巨山！
    baseCam = {
      pos: [-1.85, -17.8, 1.35],
      tgt: [-2.8, 28, 16.5],
      lens: 21,
      roll: -1.5,
    };
  } else if (isKnock) {
    const u = clamp((sec - 6.0) / 3.0, 0, 1);
    baseCam = {
      pos: [lerp(6.5, 9.5, u), lerp(-18, -26, u), lerp(4.2, 6.2, u)],
      tgt: [golemPos[0], lerp(4, golemPos[1], u), lerp(6, golemPos[2] + 1, u)],
      lens: 24,
      roll: lerp(4, -3, u),
    };
  } else {
    // 肉缝净土：南面敞开无遮挡！先中景斜俯看小雪傀儡在血肉深坑白雪上爬向怡人花与阴郁果，13.2s 后从右侧平顺弧线绕正面略仰拍，让上方满屏红黄心完整悬浮于发光冰蓝南瓜眼之上不遮挡眼睛！
    const pushU = smoothstep(13.0, 14.9, sec);
    baseCam = {
      pos: [
        lerp(2.4, 0.25, pushU) + Math.sin(pushU * Math.PI) * 2.2,
        lerp(-22.2, -14.2, pushU),
        lerp(2.8, 1.55, pushU),
      ],
      tgt: [lerp(-0.2, -0.35, pushU), lerp(-17.4, -17.6, pushU), lerp(1.0, 1.92, pushU)],
      lens: lerp(32, 30, pushU),
      roll: 0,
    };
  }

  const sh = cameraShake(baseCam, sec, act2Impacts);
  const cam: Cam = {
    pos: [baseCam.pos[0] + sh.pos[0], baseCam.pos[1] + sh.pos[1], baseCam.pos[2] + sh.pos[2]],
    tgt: [baseCam.tgt[0] + sh.tgt[0], baseCam.tgt[1] + sh.tgt[1], baseCam.tgt[2] + sh.tgt[2]],
    lens: baseCam.lens,
    roll: (baseCam.roll ?? 0) + sh.roll,
  };

  const post: ToonPostConfig = {
    focusDist: isPit ? 4.2 : isStare ? 5.2 : 34,
    focusRange: isPit ? 3.5 : isStare ? 9.0 : 48,
    dofBlur: isPit ? 4.5 : isStare ? 3.0 : 2.2,
    outlinePx: isPit ? 2.4 : 2.1,
    outlineMaxDist: 115,
    outlineColor: '#10040a',
    bloomThreshold: 0.65,
    bloomIntensity: 0.72 + auraGlow * 0.55,
    vignette: 0.58,
    colorGrade: [lerp(1.08, 0.92, auraGlow), lerp(0.88, 1.04, auraGlow), lerp(0.95, 1.18, auraGlow)],
    exposure: 1.02 + auraGlow * 0.16,
    flash: endBlack,
  };

  // 吃下阴郁果后 13.0–15.1s 红心与金黄吸收心疯狂暴涨！
  const heartSurge = smoothstep(13.0, 15.0, sec);
  const plantCaption = smoothstep(9.6, 10.2, sec) * (1 - smoothstep(13.2, 13.8, sec));

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor="#12040d"
        fogColor="#210613"
        fogNear={20}
        fogFar={150}
        post={post}
      >
        <ambientLight intensity={0.42} color="#5e1f3a" />
        <directionalLight position={[-25, -30, 50]} intensity={1.15} color="#ff7399" castShadow />
        <pointLight position={[0, 32, 34]} color="#cc33ff" intensity={110} distance={140} />
        {/* 吃怡人花翠绿光 + 吃阴郁果暗紫/冰蓝觉醒爆光 */}
        {isPit && (
          <pointLight
            position={[-0.2, -17.5, 2.2]}
            color={sec > 13.2 ? '#66e0ff' : sec > 12.5 ? '#d066ff' : '#66ffaa'}
            intensity={7 + eatPleasantU * 9 + auraGlow * 16}
            distance={22}
          />
        )}

        {/* 决战血肉平原 + 山脚断崖血肉净土深坑 */}
        <BattleArenaTerrain snowFrontRadius={0} sec={sec} showSanctuaryPit={isPit} pitCenter={[0, -18, 0]} />

        {/* 百格暗红血肉巨山 / 活体血肉墙（形态一压顶！） */}
        <PrimordialFleshTitan loc={[0, 48, 0]} yaw={180} sec={sec} standUp={0} coreOverload={1.25 + Math.sin(sec * 4) * 0.2} />

        {/* 6.0–9.0s 血肉巨浪冲击把小雪傀儡震飞 */}
        {isKnock && <LivingFleshWall startY={26} endY={-16} progress={clamp((sec - 5.6) / 1.2, 0, 1.3)} sec={sec} />}

        {/* 主角：小雪傀儡（13.6s 后眼窝燃起冰蓝霜焰准备觉醒，显式锁定 scale: 1 避免坑内提前变大 15.5 倍遮挡镜头！） */}
        <SnowGolem
          pose={{
            loc: golemPos,
            yaw: isPit ? -10 : 0,
            pitch: golemPitch,
            waddleRoll: golemRoll,
            headRot: [isStare ? 28 : 0, 0, 0],
            leftArm,
            rightArm,
            scale: 1,
          }}
          titan={sec > 13.6}
          eyeFlame={sec > 13.6 ? smoothstep(13.6, 14.9, sec) * 1.65 : 0}
          holyGlow={0.38 + auraGlow * 0.35}
          hurt={hurt}
        />

        {/* 4.8s 奋力掷出的小小雪球 */}
        {showBall && (
          <mesh
            position={[0, lerp(-13.2, 24, ballU), 1.6 + Math.sin(ballU * Math.PI) * 5.2]}
            scale={ballT > 0.5 ? [0.15, 0.15, 0.15] : [0.38, 0.38, 0.38]}
            material={snowMat}
          >
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
        )}

        {/* 肉缝净土最后一块纯白雪地上的泰坦双神物：怡人花 & 阴郁果！ */}
        {isPit && (
          <>
            <TitanMiraclePlant kind="pleasant" loc={[-0.85, -16.8, 0.18]} sec={sec} eatenProgress={eatPleasantU} scale={1.1} />
            <TitanMiraclePlant kind="malgrum" loc={[0.55, -16.6, 0.18]} sec={sec} eatenProgress={eatMalgrumU} scale={1.15} />
          </>
        )}

        {/* 远景爬动的原生肉块衬托压迫感 */}
        <FleshBlob pose={{ loc: [-12, 6, 0.2], yaw: 165 }} variant={{ skin: 'primordial' }} sec={sec} />
        <FleshBlob pose={{ loc: [14, 10, 0.2], yaw: -160 }} variant={{ skin: 'hostile' }} sec={sec + 0.5} />
      </ToonHandDrawnCanvas>

      <HudOverlay
        sec={sec}
        fleshBossBar={{
          ratio: 1,
          opacity: isPit ? 0.35 : smoothstep(0.6, 1.5, sec),
        }}
        floatingHearts={
          isStare
            ? { xPct: 0.72, yPct: 0.56, mode: 'twoFull' }
            : isPit && sec < 11.1
              ? { xPct: 0.42, yPct: 0.46, mode: 'halfCritical' }
              : isPit && sec >= 11.1 && sec < 13.0
                ? { xPct: 0.48, yPct: 0.44, mode: 'twoFull' }
                : null
        }
        malgrumHearts={
          heartSurge > 0.02
            ? {
                redCount: 2 + Math.floor(heartSurge * 68),
                goldCount: Math.floor(Math.max(0, heartSurge - 0.22) * 76),
                opacity: smoothstep(13.0, 13.4, sec),
              }
            : null
        }
        caption={
          plantCaption > 0.02
            ? { text: '怡人花 · 阴郁果', sub: '泰坦生机觉醒', opacity: plantCaption, tone: 'gold' }
            : null
        }
      />
    </AbsoluteFill>
  );
});
