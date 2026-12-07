// 第二幕：绝境吞果（全局 16.00 – 31.50s，段内 0.00 – 15.50s），全面落地真实 雪原血肉-1207 地形！
// - 0.0–3.2s：宏伟广角自真实雪谷仰扫整座三峰 1×1×1 Biomancy 血肉巨山与山腹脉动紫核；
// - 3.2–6.0s：100% 复刻 BV1rZgw6qEBn_1fps.jpg 站位（右下角小雪傀儡 + 头顶 2 颗像素红心 + 整个画左至顶部被百格三峰血肉巨山填满），4.75s 倔强掷出小小雪球砸在肉壁微弱碎开；
// - 6.0–9.0s：LivingFleshWall 血肉巨浪推进 + ShockDistortion 空间扭曲与震屏，南侧开阔高机位拍小雪傀儡抛物线轰飞砸进山脚净土 (784, -594)；
// - 9.0–15.5s：山脚残雪净土（showPitRim）残血抖动半颗红心 → 依次吞下怡人花与阴郁果 → 右前方弧线绕正面微仰特写（锁 scale: 1），冰蓝霜焰点燃，顶部满屏 154 颗红黄心疯狂暴涨！
// - 零字幕、零 Boss 血条！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { makeCamera, projectToPicture } from '@engine/core/three换算.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { shockPresets, type Shock } from '@库/特效/冲击扭曲状态.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { getBlockMaterial } from '../../画面/贴图集.ts';
import { ANCHORS, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob, TitanMiraclePlant } from '../../实体/血肉生物.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { LivingFleshWall } from '../../特效/血肉技能特效.tsx';
import { BlizzardDomain } from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  ACT2_MALGRUM_POS,
  ACT2_PIT_AWAKEN,
  ACT2_PIT_SNOW_Z,
  ACT2_PLEASANT_POS,
  ACT2_STARE_POS,
  act2CamAt,
  act2GolemPosAt,
} from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

// 确定性雪球微碎残渣方向与落地雪尘粒子（基于 mulberry32）
const snowballShards = (() => {
  const rng = mulberry32(20260475);
  return Array.from({ length: 10 }, () => ({
    vx: -2.2 - rng() * 2.5,
    vy: (rng() - 0.5) * 4.2,
    vz: (rng() - 0.25) * 4.5,
    size: 0.14 + rng() * 0.16,
  }));
})();

const landingSnowDust = (() => {
  const rng = mulberry32(20260785);
  return Array.from({ length: 12 }, (_, i) => {
    const ang = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const spd = 2.4 + rng() * 2.8;
    return {
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 2.2 + rng() * 2.6,
      size: 0.2 + rng() * 0.22,
    };
  });
})();

// 第二幕空间扭曲事件清单（与震屏和动作节拍精准同步）
const act2Shocks: readonly Shock[] = [
  {
    at: [...ANCHORS.fleshCore],
    sec: 0.1,
    radius: 18,
    strength: 0.72,
    ringSec: 0.55,
    rim: 0.35,
    rimColor: [0.85, 0.35, 1.0],
  },
  {
    ...shockPresets.explosion,
    at: [ACT2_STARE_POS[0] - 0.6, ACT2_STARE_POS[1], ACT2_STARE_POS[2] + 1.4],
    sec: 6.38,
    radius: 12,
    strength: 1.15,
    rim: 0.55,
    rimColor: [1.0, 0.22, 0.42],
  },
  {
    ...shockPresets.heavy,
    at: [ANCHORS.act2Pit[0] - 0.7, ANCHORS.act2Pit[1] - 0.8, ACT2_PIT_SNOW_Z + 0.6],
    sec: 7.85,
    radius: 4.8,
    strength: 0.85,
    rim: 0.35,
    rimColor: [0.85, 0.96, 1.0],
  },
  {
    at: [ACT2_PLEASANT_POS[0], ACT2_PLEASANT_POS[1], ACT2_PLEASANT_POS[2] + 0.9],
    sec: 10.85,
    radius: 3.4,
    strength: 0.68,
    ringSec: 0.38,
    rim: 0.48,
    rimColor: [0.35, 1.0, 0.68],
  },
  {
    at: [ACT2_MALGRUM_POS[0], ACT2_MALGRUM_POS[1], ACT2_MALGRUM_POS[2] + 0.9],
    sec: 12.55,
    radius: 5.5,
    strength: 0.92,
    ringSec: 0.46,
    implode: true,
    rim: 0.62,
    rimColor: [0.84, 0.38, 1.0],
  },
  {
    at: [ACT2_PIT_AWAKEN[0], ACT2_PIT_AWAKEN[1], ACT2_PIT_AWAKEN[2] + 1.5],
    sec: 13.25,
    radius: 7.5,
    strength: 1.0,
    ringSec: 0.52,
    rim: 0.72,
    rimColor: [0.42, 0.92, 1.0],
    maxScreen: 0.85,
  },
];

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const stepSec = Math.floor(sec * 15) / 15;

  const isReveal = sec < 3.2;
  const isStare = sec >= 3.2 && sec < 5.9;
  const isKnock = sec >= 5.9 && sec < 7.85;
  const isPit = sec >= 7.85;
  const isAwakenPanel = sec >= 12.5;

  const golemPos = act2GolemPosAt(sec);
  const cam = act2CamAt(sec);

  // 小雪傀儡姿态（朝向、前倾、摇摆、双臂与受击红闪）
  let golemYaw = -82;
  let golemPitch = 0;
  let golemRoll = Math.sin(stepSec * 4.0) * 2.2;
  let headRot: [number, number, number] = [14, 0, 0];
  let leftArm: [number, number] = [10, 26];
  let rightArm: [number, number] = [10, -26];
  let hurt = 0;

  if (isStare) {
    // 复刻 BV1rZgw6qEBn：微微侧身仰头看左上方百格血肉巨山，4.75s 倔强挥出右臂掷小雪球！
    golemYaw = -76;
    headRot = [30, 8, -4];
    const throwWindup = smoothstep(4.38, 4.72, sec);
    const throwRelease = smoothstep(4.72, 5.1, sec);
    const armPitch = lerp(12, 146, throwWindup) - lerp(0, 128, throwRelease);
    rightArm = [armPitch, -22];
    leftArm = [14, 28];
  } else if (isKnock) {
    golemYaw = -86;
    const brace = smoothstep(5.9, 6.4, sec);
    leftArm = [lerp(12, 112, brace), 18];
    rightArm = [lerp(12, 112, brace), -18];
    golemPitch = lerp(0, 18, brace);
    hurt = sec > 6.38 ? clamp(1 - (sec - 6.38) / 0.55, 0, 1) : 0;
  } else if (isAwakenPanel) {
    // 12.5–15.5s 漫画硬切正面觉醒特写：已正面朝镜头站定，冰蓝霜焰双眸骤燃（省略变大过程，下一幕直接满身 30 格泰坦！）
    golemYaw = -180;
    golemPitch = 0;
    golemRoll = Math.sin(sec * 2.4) * 1.1;
    headRot = [8, 0, 0];
    leftArm = [28, 30];
    rightArm = [28, -30];
  } else if (isPit) {
    const turnToMalgrum = smoothstep(10.8, 11.7, sec);
    golemYaw = lerp(-32, -74, turnToMalgrum);
    golemPitch = lerp(-26, -12, smoothstep(8.2, 11.8, sec));
    golemRoll = Math.sin(sec * 7.2) * 4.0;
    headRot = [-6, 0, 0];
    const reach = smoothstep(8.5, 10.6, sec);
    leftArm = [lerp(14, 78, reach), 22];
    rightArm = [lerp(14, 86, reach), -22];
  }

  // 4.75–5.75s 小雪球从主角右臂飞向百格暗红血肉巨山西崖壁并微弱碎开
  const ballT = sec - 4.75;
  const ballFlightDur = 0.56;
  const showBall = ballT >= 0 && ballT < ballFlightDur;
  const ballU = clamp(ballT / ballFlightDur, 0, 1);
  const ballImpactPos: [number, number, number] = [830, -571, 84];
  const ballPos: [number, number, number] = [
    lerp(ACT2_STARE_POS[0] + 0.35, ballImpactPos[0], ballU),
    lerp(ACT2_STARE_POS[1] - 0.35, ballImpactPos[1], ballU),
    lerp(ACT2_STARE_POS[2] + 1.38, ballImpactPos[2], ballU) + Math.sin(ballU * Math.PI) * 5.2,
  ];
  const shardT = ballT - ballFlightDur;
  const showBallShards = shardT >= 0 && shardT < 0.45;
  const snowMat = getBlockMaterial('snow', { emissive: '#e8f8ff', emissiveIntensity: 0.48 });

  // 7.85–8.55s 砸入净土白雪激起的雪尘碎块
  const landDustT = sec - 7.85;
  const showLandDust = landDustT >= 0 && landDustT < 0.7;

  // 吞服怡人花（10.8s）与阴郁果（12.4s）进度 + 12.5s 硬切霜焰觉醒氛围 + 7.65–7.85s 漫画黑切留白
  const eatPleasantU = smoothstep(10.65, 11.2, sec);
  const eatMalgrumU = smoothstep(12.05, 12.48, sec);
  const auraGlow = isAwakenPanel ? smoothstep(12.5, 13.8, sec) : 0;
  const eyeFlame = isAwakenPanel ? smoothstep(12.55, 13.4, sec) * 1.35 : 0;
  const midBlackCut = sec >= 7.65 && sec < 7.85 ? -1 : 0;
  const endTransition = midBlackCut < 0 ? midBlackCut : -smoothstep(15.24, 15.48, sec) * 0.92;

  // 5.9–7.85s 血肉巨浪推进进度（startX=836 → endX=792）
  const wallProgress = sec < 5.85 || sec >= 7.85 ? 0 : clamp((sec - 5.85) / 1.45, 0, 1.15);
  const wallFrontX = lerp(836, 792, clamp(wallProgress, 0, 1));

  // 动态光池：山腹紫核脉动光 + 血肉巨浪前锋暗红光 + 净土吞果翠绿/暗紫/冰蓝觉醒光
  const fxLights: FxLight[] = [
    {
      at: [...ANCHORS.fleshCore],
      color: '#d442ff',
      intensity: 115 + Math.sin(sec * 4.2) * 18,
      distance: 150,
    },
  ];
  if (isStare) {
    // 轻度补光勾出右下角小雪傀儡与树枝手臂立体感，不过曝纯白雪身
    fxLights.push({
      at: [ACT2_STARE_POS[0] - 0.8, ACT2_STARE_POS[1] + 0.6, ACT2_STARE_POS[2] + 1.5],
      color: '#eef8ff',
      intensity: 1.6,
      distance: 8,
    });
  }
  if (wallProgress > 0.02 && wallProgress < 1.12) {
    fxLights.push({
      at: [wallFrontX - 4, -576, ACT2_STARE_POS[2] + 12],
      color: '#ff1f4c',
      intensity: 85 * (1 - Math.max(0, wallProgress - 0.95) * 4),
      distance: 65,
    });
  }
  if (isPit) {
    fxLights.push({
      at: [golemPos[0], golemPos[1] - 1.4, ACT2_PIT_SNOW_Z + 2.0],
      color: sec > 13.2 ? '#60e2ff' : sec > 12.45 ? '#d062ff' : '#66ffaa',
      intensity: 4.2 + eatPleasantU * 4.5 + auraGlow * 6.5,
      distance: 20,
    });
  }

  // 精算悬浮红心屏幕坐标（仅原版 4 血小雪傀儡：3.2–5.9s 2 颗满红心，7.85–11.0s 残血抖动半颗心，11.0–12.5s 恢复 2 颗红心；12.5s 觉醒后零红心！）
  let floatingHearts: { xPct: number; yPct: number; mode: 'twoFull' | 'halfCritical' } | null = null;
  if (isStare || (isPit && !isAwakenPanel)) {
    const persp = makeCamera(cam, seg.width, seg.height, { near: 0.25, far: 680 });
    const headAnchorZ = golemPos[2] + (isStare ? 2.08 : 1.98);
    const proj = projectToPicture(persp, [golemPos[0], golemPos[1], headAnchorZ], seg.width, seg.height);
    if (proj.depth > 0.3) {
      floatingHearts = {
        xPct: clamp(proj.x / seg.width, 0.08, 0.92),
        yPct: clamp(proj.y / seg.height, 0.12, 0.85),
        mode: isPit && sec < 11.05 ? 'halfCritical' : 'twoFull',
      };
    }
  }

  const post: ToonPostConfig = {
    focusDist: isPit ? 3.8 : isStare ? 2.1 : isReveal ? 78 : 38,
    focusRange: isPit ? 3.4 : isStare ? 90 : isReveal ? 120 : 48,
    dofBlur: isPit ? 4.2 : isStare ? 1.4 : isReveal ? 1.0 : 1.8,
    outlinePx: isPit ? 2.4 : isStare ? 2.2 : 1.9,
    outlineMaxDist: 185,
    outlineColor: '#10040a',
    bloomThreshold: 0.74,
    bloomIntensity: 0.56 + auraGlow * 0.24,
    vignette: 0.52,
    frostVignette: smoothstep(13.3, 15.3, sec) * 0.36,
    colorGrade: [
      lerp(1.07, 0.93, auraGlow),
      lerp(0.89, 1.03, auraGlow),
      lerp(0.95, 1.14, auraGlow),
    ],
    exposure: 1.0 + auraGlow * 0.04,
    flash: endTransition,
  };

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={auraGlow > 0.4 ? '#0d1424' : '#14050e'}
        fogColor={auraGlow > 0.4 ? '#142038' : '#240816'}
        fogNear={isPit ? 18 : 38}
        fogFar={isPit ? 140 : 320}
        post={post}
        shocks={act2Shocks}
        fxLights={fxLights}
      >
        <ambientLight intensity={0.46} color={auraGlow > 0.4 ? '#4d6f96' : '#6e2846'} />
        {/* 西南斜照主光向量：照亮血肉巨山西侧崖壁与小雪傀儡正面方块棱角 */}
        <directionalLight position={[-120, -95, 155]} intensity={1.25} color={auraGlow > 0.4 ? '#a6e4ff' : '#ff86a8'} castShadow />

        {/* 真实雪原与完整 1×1×1 Biomancy 血肉上山巨岳（6.5s 起在山脚 784,-594 亮出净土白雪与三面血肉唇壁） */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          terrainGain={0.96}
          showPitRim={sec >= 6.5}
        />

        {/* 嵌合在真实血肉山体上的活体巨山 Boss 动态器官层（绝不变形为低质方块人形） */}
        <LivingFleshMountainBoss
          sec={sec}
          awakeProgress={isReveal ? 0.25 : isStare ? 0.32 : 0.42}
          coreOverload={1.2 + Math.sin(sec * 3.5) * 0.18 + (isKnock ? 0.35 : 0)}
          tentacleSweep={isKnock ? 0.55 : 0.2}
        />

        {/* 6.0–9.0s 沿真实山谷向西席卷推进的活体血肉巨浪（将小雪傀儡轰飞砸进山脚净土！） */}
        {wallProgress > 0.01 && (
          <LivingFleshWall
            startX={836}
            endX={792}
            centerY={-576}
            progress={wallProgress}
            sec={sec}
            width={46}
            height={26}
          />
        )}

        {/* 13.2s 后吞服阴郁果触发初雪寒风旋起，预告第三幕永冬暴风雪降世！ */}
        {sec > 13.1 && (
          <BlizzardDomain
            simSec={sec}
            intensity={smoothstep(13.1, 15.4, sec) * 0.45}
            center={[ACT2_PIT_AWAKEN[0], ACT2_PIT_AWAKEN[1], ACT2_PIT_SNOW_Z + 1]}
            avoidCam={cam.pos}
          />
        )}

        {/* 主角：小雪傀儡（13.25s 后燃起冰蓝霜焰，显式锁 scale: 1 避免坑内提前变大遮挡镜头！） */}
        <SnowGolem
          pose={{
            loc: golemPos,
            yaw: golemYaw,
            pitch: golemPitch,
            waddleRoll: golemRoll,
            headRot,
            leftArm,
            rightArm,
            scale: 1,
          }}
          titan={isAwakenPanel}
          eyeFlame={eyeFlame}
          holyGlow={0.22 + auraGlow * 0.2}
          hurt={hurt}
        />

        {/* 4.75s 倔强掷出的小小雪球与砸中百格肉壁后的微弱雪碎 */}
        {showBall && (
          <mesh position={ballPos} rotation={[ballT * 10, ballT * 7, 0]} scale={[0.36, 0.36, 0.36]} material={snowMat}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
        )}
        {showBallShards && (
          <group position={ballImpactPos}>
            {snowballShards.map((s, idx) => {
              const fade = clamp(1 - shardT / 0.45, 0, 1);
              return (
                <mesh
                  key={`sb-sh-${idx}`}
                  position={[s.vx * shardT, s.vy * shardT, s.vz * shardT - 4.8 * shardT * shardT]}
                  rotation={[shardT * 9 + idx, shardT * 6, idx]}
                  scale={[s.size * fade, s.size * fade, s.size * fade]}
                  material={snowMat}
                >
                  <boxGeometry args={[1, 1, 1]} />
                </mesh>
              );
            })}
          </group>
        )}

        {/* 7.85s 砸进净土白雪激起的雪尘 */}
        {showLandDust && (
          <group position={[ANCHORS.act2Pit[0] - 0.7, ANCHORS.act2Pit[1] - 0.8, ACT2_PIT_SNOW_Z + 0.25]}>
            {landingSnowDust.map((d, idx) => {
              const fade = clamp(1 - landDustT / 0.7, 0, 1);
              return (
                <mesh
                  key={`ld-${idx}`}
                  position={[d.vx * landDustT, d.vy * landDustT, Math.max(0, d.vz * landDustT - 6.5 * landDustT * landDustT)]}
                  rotation={[landDustT * 7 + idx, landDustT * 5, idx]}
                  scale={[d.size * fade, d.size * fade, d.size * fade]}
                  material={snowMat}
                >
                  <boxGeometry args={[1, 1, 1]} />
                </mesh>
              );
            })}
          </group>
        )}

        {/* 山脚残雪净土上的泰坦双神物：怡人花 & 阴郁果（精准踩在净土纯白雪面！） */}
        {sec >= 6.8 && (
          <group>
            <TitanMiraclePlant kind="pleasant" loc={ACT2_PLEASANT_POS} sec={sec} eatenProgress={eatPleasantU} scale={1.08} />
            <TitanMiraclePlant kind="malgrum" loc={ACT2_MALGRUM_POS} sec={sec} eatenProgress={eatMalgrumU} scale={1.14} />
          </group>
        )}

        {/* 山谷前坡零星爬动的原生肉块，衬托血肉巨山压迫感 */}
        {!isPit && (
          <group>
            <FleshBlob pose={{ loc: onGround(810, -566, 1.0), yaw: 118 }} variant={{ skin: 'primordial' }} sec={sec} />
            <FleshBlob pose={{ loc: onGround(814, -584, 1.0), yaw: 72 }} variant={{ skin: 'hostile' }} sec={sec + 0.5} />
            <FleshBlob pose={{ loc: onGround(804, -562, 0), yaw: 132 }} variant={{ skin: 'watcher' }} sec={sec + 0.9} />
          </group>
        )}
      </ToonHandDrawnCanvas>

      {/* 极简像素心形：仅保留未变身原版 4 血小雪傀儡头顶 2 颗红心 / 残血半颗心（还原 BV1rZgw6qEBn），变身泰坦后绝不显示任何血条/满屏心！ */}
      <HudOverlay sec={sec} floatingHearts={floatingHearts} />
    </AbsoluteFill>
  );
});
