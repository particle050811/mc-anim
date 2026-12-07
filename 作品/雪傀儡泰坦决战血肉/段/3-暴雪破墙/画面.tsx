// 第三幕：暴雪破墙（全局 31.50 – 48.00s，段内 0.00 – 16.50s，原生 60fps 强打击打戏！）
// 0.0–4.1s：红心满屏暴涨定格 → 30 格雪傀儡泰坦破雪降世，强制锁定【永冬暴风雪】天气 + 踏雪净土；
// 4.1–9.5s：72 格血肉巨山撕裂拔起化作 52 格【原始血肉泰坦真身】+ 喷吐肉块潮 → 雪傀儡泰坦【暴雪塑军强化雪傀儡团】+【巨型雪球连珠炮】轰炸肉山；
// 9.5–16.5s（最强 Drop 2 核爆点）：20 格垂直【血肉墙倾轧】+【骨刺巨舌】 vs 26 格【覆世雪崩巨浪】正面撞碎！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp, lerp, smoothstep } from '@engine/core/数学.ts';
import type { Cam } from '@engine/core/机位.ts';
import { cameraShake, shakePresets, type Impact } from '@库/特效/震屏.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { HudOverlay } from '../../画面/界面演出.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { FleshBlob } from '../../实体/血肉生物.tsx';
import { PrimordialFleshTitan } from '../../实体/原始血肉泰坦.tsx';
import { BattleArenaTerrain } from '../../场景/渐进血肉雪原.tsx';
import { AvalancheTide, BlizzardDomain, BlizzardGolemLegion, TitanSnowballBarrage } from '../../特效/永冬暴风雪与雪魔法.tsx';
import { BoneSpikesAndTendrils, LivingFleshWall } from '../../特效/血肉技能特效.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const act3Impacts: readonly Impact[] = [
  { sec: 1.7, ...shakePresets.explosion, dir: [0, 0, 1] },
  { sec: 4.15, ...shakePresets.explosion, dir: [0, 1, 0.4] },
  { sec: 7.0, ...shakePresets.heavy, dir: [0.4, 1, 0] },
  { sec: 7.6, ...shakePresets.heavy, dir: [-0.4, 1, 0] },
  { sec: 8.2, ...shakePresets.heavy, dir: [0.2, 1, -0.2] },
  { sec: 11.7, strength: 0.04, durationSec: 0.72, freq: 18, dir: [0, 1, 0.25] },
];

const lerpHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHexString()}`;

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);

  // 1.7s（全局 33.2s）泰坦彻底降世，强行锁定【永冬暴风雪】！
  const awakenU = smoothstep(0.6, 2.0, sec);
  const blizzardPower = smoothstep(1.3, 2.4, sec);
  // 踏雪净土疆界推进：小雪坑 4 格 → 泰坦迈步 44 格 → 雪崩破墙 68 格！
  const snowFrontRadius = lerp(4, 44, smoothstep(1.6, 3.6, sec)) + lerp(0, 24, smoothstep(11.6, 14.5, sec));

  // 4.1–6.2s 血肉巨山连根拔起化作 52 格真身！
  const standUp = smoothstep(4.1, 6.2, sec);
  const bossArmSlam = sec > 9.3 && sec < 12.2 ? lerp(-35, 78, smoothstep(9.3, 10.6, sec)) : Math.sin(sec * 2.5) * 14;

  // 雪傀儡泰坦姿势编排（降世矗立 → 重踏塑军轰炮 → 深蹲掀翻雪崩巨浪！）
  const titanScale = lerp(1.6, 15.5, awakenU);
  let titanY = lerp(-24, -18, smoothstep(1.8, 4.0, sec));
  let titanPitch = 0;
  let laPitch = 15;
  let raPitch = 15;

  if (sec >= 6.1 && sec < 9.5) {
    // 轰出巨型雪球连珠炮：双臂高速轮番前推！
    const rapid = sec - 6.1;
    laPitch = 78 + Math.sin(rapid * 14) * 38;
    raPitch = 78 - Math.sin(rapid * 14) * 38;
    titanPitch = 8;
  } else if (sec >= 9.5) {
    // Drop 2 发动【雪崩巨浪 · 覆世白潮】：先深蹲插手雪地，再双臂狂猛上掀！
    const liftU = smoothstep(10.0, 11.4, sec);
    laPitch = lerp(-25, 138, liftU);
    raPitch = lerp(-25, 138, liftU);
    titanPitch = lerp(18, -10, liftU);
    titanY = lerp(-18, -12, smoothstep(12.2, 15.5, sec));
  }

  // 20 格血肉墙 vs 26 格覆世雪崩巨浪（11.7s 轰然正面撞碎！）
  const wallProgress = sec < 9.5 ? 0 : (sec - 9.5) / 2.2;
  const avalancheProgress = sec < 10.2 ? 0 : (sec - 10.2) / 1.5;

  // 电影级多机位动态调度
  let baseCam: Cam;
  if (sec < 4.1) {
    // 镜 8：贴地超广角仰拍 30 格雪傀儡泰坦破雪降世、漫天暴风雪劈裂血云！
    const u = smoothstep(0, 4.1, sec);
    baseCam = {
      pos: [lerp(10, 32, u), lerp(-34, -56, u), lerp(3.5, 11, u)],
      tgt: [0, -18, lerp(3, 18, awakenU)],
      lens: lerp(28, 20, u),
      roll: lerp(2, -1.5, u),
    };
  } else if (sec < 6.5) {
    // 镜 9a：反打大远景仰拍 72 格血肉巨山撕裂拔起化作 52 格原始血肉泰坦真身！
    const u = smoothstep(4.1, 6.5, sec);
    baseCam = {
      pos: [lerp(-30, -44, u), lerp(-28, -12, u), lerp(10, 18, u)],
      tgt: [0, 44, lerp(20, 32, u)],
      lens: 21,
      roll: 1.2,
    };
  } else if (sec < 9.5) {
    // 镜 9b：斜侧史诗全景，同框展现强化雪傀儡军团冲锋 + 巨型雪球连珠炮轰爆肉山！
    const u = smoothstep(6.5, 9.5, sec);
    baseCam = {
      pos: [lerp(42, 54, u), lerp(-18, 12, u), lerp(14, 22, u)],
      tgt: [0, lerp(10, 26, u), 14],
      lens: 22,
      roll: -1.5,
    };
  } else if (sec < 12.2) {
    // 镜 10a：Drop 2 高侧史诗广角，同框捕捉左方雪傀儡泰坦 26 格覆世雪崩巨浪正面轰碎右方 20 格猩红血肉墙！
    const u = smoothstep(9.5, 12.2, sec);
    baseCam = {
      pos: [lerp(-66, -58, u), lerp(-12, 4, u), lerp(24, 22, u)],
      tgt: [0, 14, 12],
      lens: lerp(22, 20, u),
      roll: lerp(-1.5, 2.2, u),
    };
  } else {
    // 镜 10b：雪浪冲垮血肉墙后的拉远霸气对峙，漫天白雪与碎肉飞溅
    const u = smoothstep(12.2, 16.5, sec);
    baseCam = {
      pos: [lerp(36, 48, u), lerp(-32, -46, u), lerp(16, 24, u)],
      tgt: [0, 18, 22],
      lens: 20,
      roll: 0,
    };
  }

  const sh = cameraShake(baseCam, sec, act3Impacts);
  const cam: Cam = {
    pos: [baseCam.pos[0] + sh.pos[0], baseCam.pos[1] + sh.pos[1], baseCam.pos[2] + sh.pos[2]],
    tgt: [baseCam.tgt[0] + sh.tgt[0], baseCam.tgt[1] + sh.tgt[1], baseCam.tgt[2] + sh.tgt[2]],
    lens: baseCam.lens,
    roll: (baseCam.roll ?? 0) + sh.roll,
  };

  // 天空由暗紫血肉骤转为狂啸永冬暴风雪冰青暗天！
  const skyColor = lerpHex('#180510', '#18304a', blizzardPower);
  const fogColor = lerpHex('#2b0816', '#5685b0', blizzardPower);
  const clashFlash =
    (sec > 1.65 && sec < 2.0 ? (1 - Math.abs(sec - 1.78) / 0.22) * 0.45 : 0) +
    (sec > 11.65 && sec < 12.0 ? (1 - Math.abs(sec - 11.75) / 0.25) * 0.22 : 0);

  const post: ToonPostConfig = {
    focusDist: 46,
    focusRange: 48,
    dofBlur: 1.6,
    outlinePx: 2.0,
    outlineMaxDist: 165,
    outlineColor: '#0c101c',
    bloomThreshold: 0.72,
    bloomIntensity: 0.78,
    vignette: 0.44,
    frostVignette: blizzardPower * 0.68,
    colorGrade: [lerp(1.06, 0.94, blizzardPower), lerp(0.92, 1.03, blizzardPower), lerp(0.96, 1.14, blizzardPower)],
    exposure: 1.06,
    flash: clamp(clashFlash, 0, 0.85),
  };

  const bossHp = 1 - smoothstep(7.0, 9.2, sec) * 0.14 - smoothstep(11.7, 13.5, sec) * 0.18;

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={30}
        fogFar={195}
        post={post}
      >
        <ambientLight intensity={0.62} color={blizzardPower > 0.5 ? '#94c9f5' : '#6e2a45'} />
        <directionalLight position={[-40, -50, 75]} intensity={1.55} color="#d8f0ff" castShadow />
        {/* 泰坦冰蓝主光 & 血肉 Boss 暗紫红对比光 */}
        <pointLight position={[0, titanY, 24]} color="#6ee0ff" intensity={65 * awakenU} distance={110} />
        <pointLight position={[0, 46, 30]} color="#df38ff" intensity={85} distance={120} />

        {/* 决战大平原（白雪踏雪净土实时推进！） */}
        <BattleArenaTerrain snowFrontRadius={snowFrontRadius} sec={sec} />

        {/* 领域被动：永冬暴风雪锁定（1250 颗高速像素斜雪 + 贴地白毛风雪雾 + 雷雪云涡 + 干雷！） */}
        <BlizzardDomain simSec={sec} intensity={blizzardPower * 1.05} center={[0, 12, 0]} stormSky={blizzardPower > 0.3} avoidCam={cam.pos} />

        {/* 主角：30 格高雪傀儡泰坦！ */}
        <SnowGolem
          pose={{
            loc: [0, titanY, 0.1],
            yaw: 0,
            pitch: titanPitch,
            waddleRoll: Math.sin(sec * 3.8) * 2.2,
            headRot: [-6, 0, 0],
            leftArm: [laPitch, 20],
            rightArm: [raPitch, -20],
            scale: titanScale,
          }}
          titan
          holyGlow={0.42}
          eyeFlame={1.45}
        />

        {/* 原创 Boss：原始血肉泰坦（4.1s 从 72 格血肉巨山撕裂拔起为 52 格真身！） */}
        <PrimordialFleshTitan
          loc={[0, 48, 0]}
          yaw={180}
          sec={sec}
          standUp={standUp}
          coreOverload={1.3 + smoothstep(9.3, 11.7, sec) * 0.5}
          leftArmPitch={bossArmSlam}
          rightArmPitch={bossArmSlam * 0.9}
          torsoPitch={sec > 9.3 && sec < 12.2 ? 12 : Math.sin(sec * 2) * 3}
          regenPulse={sec > 12.2 ? Math.sin((sec - 12.2) * 6) * 0.5 + 0.5 : 0}
        />

        {/* Boss 技能：活巢肉块潮（6–10s 从山体扑向雪傀儡） */}
        {sec > 5.5 && sec < 10.6 && (
          <group>
            {[-18, -11, -5, 3, 9, 16, -14, 12].map((bx, i) => {
              const u = clamp((sec - 5.5 - i * 0.15) / 3.8, 0, 1);
              return (
                <group key={`swm-${i}`} scale={[2.4, 2.4, 2.4]}>
                  <FleshBlob
                    pose={{ loc: [bx / 2.4, lerp(34, -4, u) / 2.4, 0.1], yaw: 180 }}
                    variant={{ skin: i % 2 === 0 ? 'primordial' : 'hostile' }}
                    sec={sec + i * 0.25}
                  />
                </group>
              );
            })}
          </group>
        )}

        {/* 雪傀儡泰坦技能：暴雪塑军强化雪傀儡团 + 巨型雪球连珠炮！ */}
        {sec > 6.0 && <BlizzardGolemLegion center={[0, -6, 0.1]} localSec={sec - 6.0} />}
        {sec > 6.3 && <TitanSnowballBarrage from={[0, titanY + 6, 18]} to={[0, 42, 26]} localSec={sec - 6.3} count={10} />}

        {/* Drop 2 核爆对撞：20 格垂直活体血肉墙 + 惨白骨刺巨舌 vs 26 格覆世雪崩巨浪！ */}
        {sec > 9.5 && <LivingFleshWall startY={38} endY={14} progress={wallProgress} sec={sec} />}
        {sec > 9.8 && sec < 14.5 && <BoneSpikesAndTendrils center={[0, 6, 0]} sec={sec} progress={clamp((sec - 9.8) / 2.4, 0, 1)} />}
        {sec > 10.2 && <AvalancheTide startY={-10} endY={14} progress={avalancheProgress} sec={sec} />}
      </ToonHandDrawnCanvas>

      <HudOverlay
        sec={sec}
        fleshBossBar={{ ratio: bossHp, opacity: 1 }}
        snowTitanBar={{ ratio: 1, opacity: smoothstep(1.8, 2.5, sec) }}
        malgrumHearts={
          sec < 2.2
            ? { redCount: 70, goldCount: 60, opacity: 1 - smoothstep(1.6, 2.2, sec) }
            : null
        }
      />
    </AbsoluteFill>
  );
});
