// 第四幕：永冬封山（全局 48.00 – 65.40s，段内 0.00 – 17.40s）
// 0.0–4.4s：Boss 强酸胃液洪流 vs 雪傀儡泰坦【百格体素雪龙卷】冻碎酸柱、剥离肉壁；
// 4.4–8.6s：Boss【吞星超载·紫光吐息】vs 雪傀儡强闯射线蓄起十余格粗【凝雪巨拳·霜脊钉岳】凌空砸碎 8 根护胸肋骨笼；
// 8.6–11.9s（悲壮逆转）：紫核无限再生过载反扑，【血肉过载吞噬】轰碎雪傀儡泰坦半边身躯，满屏红心碎裂退回最初残血半颗心！
// 11.9–12.3s：濒死抱核，全屏暴风雪骤停 0.4 秒死寂蓄力；
// 12.3–14.4s：3 帧黑白剪影 RGB 撕裂 Impact Frame +【永冬埋葬】，暴雪云穹坍塌将血肉巨山彻底活埋盖成巨型雪堆；
// 14.4–17.4s（尾声）：暴风雪化作温柔鹅毛大雪，巍峨雪山静立天地，山顶新雪中独留半埋裂纹南瓜头、冰蓝余光轻闪熄灭。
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
import { PrimordialFleshTitan } from '../../实体/原始血肉泰坦.tsx';
import { BattleArenaTerrain } from '../../场景/渐进血肉雪原.tsx';
import { BlizzardDomain, BlizzardVortex, PermafrostSlamSpikes } from '../../特效/永冬暴风雪与雪魔法.tsx';
import { GastricAcidDeluge, MalignantCounterExplosion, NetherStarBeam } from '../../特效/血肉技能特效.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const act4Impacts: readonly Impact[] = [
  { sec: 4.5, ...shakePresets.heavy, dir: [0, -1, 0] },
  { sec: 6.4, strength: 0.042, durationSec: 0.65, freq: 18, dir: [0, 1, -0.3] },
  { sec: 9.0, strength: 0.048, durationSec: 0.85, freq: 16, dir: [0, -1, 0.2] },
  { sec: 12.32, strength: 0.055, durationSec: 1.0, freq: 14, dir: [0, 0, -1] },
];

const lerpHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHexString()}`;

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);

  // 关键阶段判定
  const isVortex = sec < 4.4;
  const isFistSlam = sec >= 4.4 && sec < 8.6;
  const isCounter = sec >= 8.6 && sec < 11.9;
  const isFreeze = sec >= 11.9 && sec < 12.3;
  const isBurial = sec >= 12.3 && sec < 14.4;
  const isPeace = sec >= 14.4;

  // 11.9–12.3s 暴雪骤停 0.4 秒：锁定暴风雪时钟，万千白雪定格悬停半空！
  const blizzardSimSec = isFreeze ? 11.9 : sec >= 12.3 ? sec - 0.4 : sec;
  const blizzardIntensity = isPeace ? lerp(1.0, 0.24, smoothstep(14.4, 16.4, sec)) : isBurial ? 1.25 : 1.08;
  const skyCollapse = smoothstep(12.3, 14.1, sec);

  // 终战活埋成雪山进度（12.35 → 14.8s 巨型雪堆疯狂倾泻盖满血肉巨山！）
  const burialProgress = smoothstep(12.35, 14.7, sec);
  const snowFrontRadius = lerp(66, 195, smoothstep(12.3, 14.5, sec));

  // 雪傀儡泰坦状态与动作
  let titanPos: [number, number, number] = [0, -10, 0.1];
  let titanPitch = 0;
  let laPitch = 40;
  let raPitch = 40;
  let frostFist = 0;
  let damage = 0;
  let eyeFlame = 1.45;
  let hurt = 0;

  if (isVortex) {
    // 张臂暴旋扯落百格体素雪龙卷！
    laPitch = 95;
    raPitch = 95;
  } else if (isFistSlam) {
    // 4.4–6.4s 顶射线疾冲蓄起凝雪巨拳高跃 → 6.4s 凌空重拳砸碎护胸肋骨笼！
    const chargeU = smoothstep(4.4, 6.4, sec);
    frostFist = smoothstep(4.6, 5.7, sec) * (1 - smoothstep(8.2, 8.6, sec));
    titanPos = [0, lerp(-10, 26, chargeU), 0.1 + Math.sin(chargeU * Math.PI) * 14];
    laPitch = sec < 6.1 ? lerp(40, 148, smoothstep(4.6, 6.0, sec)) : lerp(148, 52, smoothstep(6.1, 6.48, sec));
    raPitch = laPitch;
    titanPitch = sec < 6.2 ? -8 : 22;
  } else if (isCounter) {
    // 8.6–11.9s 遭紫核过载反扑轰碎半边雪身、单膝跪地 → 10.6s 起拖着残躯迎着狂暴紫核冲前死死抱住！
    damage = smoothstep(8.95, 9.6, sec) * 0.85;
    hurt = sec > 8.95 && sec < 9.75 ? 1 - (sec - 8.95) / 0.8 : 0;
    const embraceU = smoothstep(10.5, 11.8, sec);
    titanPos = [0, lerp(26, 33, embraceU), lerp(0.1, -3.5, smoothstep(9.0, 9.8, sec)) + embraceU * 4.5];
    titanPitch = lerp(28, 12, embraceU);
    laPitch = lerp(25, 105, embraceU);
    raPitch = lerp(10, 95, embraceU);
    eyeFlame = lerp(1.2, 0.45, smoothstep(9.0, 10.5, sec)) + embraceU * 1.4;
  } else if (isFreeze) {
    // 0.4s 暴雪骤停：残躯紧抱紫核，眼眶冰蓝霜焰回光返照燃至最亮！
    damage = 0.88;
    titanPos = [0, 33, 1.2];
    titanPitch = 14;
    laPitch = 112;
    raPitch = 102;
    eyeFlame = 2.2;
  } else if (isBurial) {
    damage = 0.92;
    titanPos = [0, 33, 1.2 - burialProgress * 12];
    eyeFlame = (1 - burialProgress) * 2.0;
  }

  // Boss 状态：肋骨 6.4s 被砸碎 → 8.6s 紫核疯狂过载再生反扑 → 12.35s 起被雪堆永久活埋！
  const ribShatter = smoothstep(6.38, 7.2, sec);
  const coreOverload = isCounter || isFreeze ? 2.8 : isFistSlam ? 2.0 : 1.2;
  const regenPulse = smoothstep(8.5, 9.4, sec) * (1 - burialProgress);

  // 3 帧极高对比黑白剪影 + RGB 蓝红撕裂 Impact Frame（12.30s – 12.40s，精准 6 帧内最巅峰的 4 帧！）
  const impactFrame = sec >= 12.3 && sec <= 12.42 ? 1.0 : 0;
  const whiteoutFlash = sec > 12.42 && sec < 13.05 ? (1 - (sec - 12.42) / 0.63) * 0.88 : 0;
  const endFadeBlack = -smoothstep(16.5, 17.35, sec);

  // 电影级分镜机位（全部开阔侧拍/高位广角，彻底避开巨兽后脑勺贴脸遮挡！）
  let baseCam: Cam;
  if (isVortex) {
    // 镜 11：大广角高位斜侧绕拍，同框看清雪傀儡泰坦挥臂卷起 86 格通天雪龙卷罩住 52 格血肉泰坦、冻碎荧光绿酸液！
    const ang = lerp(-0.62, -0.25, sec / 4.4);
    baseCam = {
      pos: [Math.sin(ang) * 92 - 22, 16 - Math.cos(ang) * 58, 34],
      tgt: [0, 34, 24],
      lens: 21,
      roll: Math.sin(sec * 1.4) * 1.8,
    };
  } else if (isFistSlam) {
    // 镜 12：先侧跟拍雪傀儡强闯紫光射线，6.25s 切至右侧开阔位捕捉凝雪巨拳砸碎 8 根护胸肋骨笼 + 360° 放射雪山冰脊！
    if (sec < 6.25) {
      const u = (sec - 4.4) / 1.85;
      baseCam = {
        pos: [lerp(-54, -42, u), lerp(2, 22, u), lerp(18, 22, u)],
        tgt: [0, lerp(18, 42, u), lerp(18, 24, u)],
        lens: 21,
        roll: -2.5,
      };
    } else {
      const u = (sec - 6.25) / 2.35;
      baseCam = {
        pos: [lerp(56, 66, u), lerp(14, 4, u), lerp(24, 28, u)],
        tgt: [0, 38, 24],
        lens: lerp(22, 20, u),
        roll: 1.8,
      };
    }
  } else if (isCounter) {
    // 镜 13a：左侧开阔位清晰见证血肉过载反扑 18 条暴走触手轰碎雪傀儡半身、它仍拖着残躯反扑抱核！
    const u = (sec - 8.6) / 3.3;
    baseCam = {
      pos: [lerp(-58, -48, u), lerp(-6, 12, u), lerp(22, 18, u)],
      tgt: [0, lerp(30, 38, u), lerp(20, 22, u)],
      lens: 21,
      roll: lerp(-3, 1.5, u),
    };
  } else if (isFreeze) {
    // 镜 13b（0.4s 死寂骤停）：推向雪傀儡残破南瓜头燃至最亮的冰蓝眼焰（保持 24 格清晰距离不穿模）！
    const u = (sec - 11.9) / 0.4;
    baseCam = {
      pos: [lerp(28, 22, u), lerp(14, 20, u), lerp(26, 27, u)],
      tgt: [0, 34, 25],
      lens: lerp(30, 38, u),
      roll: 0,
    };
  } else if (isBurial) {
    // 镜 13c：黑白冲击帧后大远景震撼见证整片暴雪云穹坍塌、巨型雪堆活埋 72 格血肉巨山！
    const u = (sec - 12.3) / 2.1;
    baseCam = {
      pos: [lerp(64, 84, u), lerp(-34, -52, u), lerp(28, 42, u)],
      tgt: [0, 46, lerp(28, 40, u)],
      lens: 20,
      roll: 0,
    };
  } else {
    // 镜 14（尾声：雪山长眠）：先全景凝望皑皑新雪山，最后优雅推进至山顶清晰可见的半埋裂纹南瓜头！
    const u = smoothstep(14.4, 16.9, sec);
    baseCam = {
      pos: [lerp(78, 16, u), lerp(-46, 28, u), lerp(44, 82.5, u)],
      tgt: [0, 48, lerp(40, 77.6, u)],
      lens: lerp(22, 34, u),
      roll: 0,
    };
  }

  const sh = cameraShake(baseCam, sec, act4Impacts);
  const cam: Cam = {
    pos: [baseCam.pos[0] + sh.pos[0], baseCam.pos[1] + sh.pos[1], baseCam.pos[2] + sh.pos[2]],
    tgt: [baseCam.tgt[0] + sh.tgt[0], baseCam.tgt[1] + sh.tgt[1], baseCam.tgt[2] + sh.tgt[2]],
    lens: baseCam.lens,
    roll: (baseCam.roll ?? 0) + sh.roll,
  };

  // 天空色彩随剧情演进：暴风雪暗青 → 过载紫红绝境 → 暴雪白光 → 清澈湛蓝冬日晴空（与第 1 镜首尾呼应！）
  const skyColor = isPeace
    ? lerpHex('#4f7fa8', '#9ecbf2', smoothstep(14.4, 16.0, sec))
    : isCounter
      ? lerpHex('#1b2e48', '#2a0924', smoothstep(8.6, 9.5, sec))
      : '#162b42';
  const fogColor = isPeace
    ? lerpHex('#7baad1', '#cfe8ff', smoothstep(14.4, 16.0, sec))
    : isCounter
      ? '#471535'
      : '#4d7ca8';

  const post: ToonPostConfig = {
    focusDist: isPeace ? lerp(95, 16, smoothstep(14.4, 16.9, sec)) : isFreeze ? 16 : 52,
    focusRange: isPeace ? 24 : 55,
    dofBlur: isPeace ? 3.2 : 1.5,
    outlinePx: isPeace ? 2.2 : 1.9,
    outlineMaxDist: 190,
    outlineColor: '#0e111a',
    bloomThreshold: 0.68,
    bloomIntensity: isPeace ? 0.48 : 0.85,
    vignette: isPeace ? 0.34 : 0.5,
    frostVignette: isPeace ? lerp(0.55, 0.12, smoothstep(14.4, 16.2, sec)) : 0.78,
    impactFrame,
    colorGrade: isPeace ? [0.97, 1.01, 1.06] : isCounter ? [1.1, 0.86, 1.06] : [0.94, 1.02, 1.12],
    exposure: 1.04,
    flash: whiteoutFlash > 0.01 ? whiteoutFlash : endFadeBlack,
  };

  // Boss 血条：6.4s 暴跌至 38% → 8.8s 再生暴涨回 78% → 12.4s 封山渐隐
  const bossHp =
    sec < 6.4
      ? lerp(0.68, 0.58, sec / 6.4)
      : sec < 8.6
        ? lerp(0.58, 0.36, smoothstep(6.4, 7.2, sec))
        : lerp(0.36, 0.78, smoothstep(8.6, 9.6, sec));

  // 雪傀儡血条与红心碎裂退回残血半颗心！
  const snowHp = sec < 8.95 ? 0.92 : lerp(0.92, 0.02, smoothstep(8.95, 9.85, sec));
  const shatterHeartsCount = isCounter ? Math.max(1, Math.floor(lerp(56, 1, smoothstep(9.0, 10.6, sec)))) : 0;
  const endCaptionAlpha = smoothstep(15.2, 15.9, sec) * (1 - smoothstep(16.8, 17.3, sec));

  return (
    <AbsoluteFill>
      <ToonHandDrawnCanvas
        width={seg.width}
        height={seg.height}
        cam={cam}
        sec={sec}
        skyColor={skyColor}
        fogColor={fogColor}
        fogNear={32}
        fogFar={215}
        post={post}
      >
        <ambientLight intensity={isPeace ? 0.82 : 0.58} color={isPeace ? '#d8eeff' : isCounter ? '#8c3366' : '#8ec4f5'} />
        <directionalLight position={[-42, -55, 85]} intensity={isPeace ? 1.65 : 1.45} color={isPeace ? '#fff8f0' : '#d6efff'} castShadow />
        {!isPeace && <pointLight position={[0, titanPos[1], 24]} color="#66ddff" intensity={60 * (1 - damage * 0.5)} distance={110} />}
        {!isPeace && <pointLight position={[0, 48, 28]} color="#e040ff" intensity={80 * coreOverload * (1 - burialProgress)} distance={130} />}

        {/* 决战大平原（终战白雪全面收复至 195 格重归洁白！） */}
        <BattleArenaTerrain snowFrontRadius={snowFrontRadius} sec={sec} />

        {/* 永冬暴风雪领域（11.9–12.3s 死寂骤停定格 0.4 秒 → 12.3s 云穹坍塌 → 14.4s 化作温柔鹅毛大雪！） */}
        <BlizzardDomain
          simSec={blizzardSimSec}
          intensity={blizzardIntensity}
          center={[0, 26, 0]}
          stormSky={!isPeace}
          skyCollapse={skyCollapse}
          avoidCam={cam.pos}
        />

        {/* 雪傀儡泰坦本体（12.8s 起已被漫天雪堆一同活埋封入山体！） */}
        {burialProgress < 0.78 && (
          <SnowGolem
            pose={{
              loc: titanPos,
              yaw: 0,
              pitch: titanPitch,
              waddleRoll: isCounter ? Math.sin(sec * 14) * 3.5 : 0,
              headRot: [isCounter || isFreeze ? 16 : -6, 0, isCounter ? -10 : 0],
              leftArm: [laPitch, 18],
              rightArm: [raPitch, -18],
              scale: 15.5,
            }}
            titan
            frostFist={frostFist}
            damage={damage}
            holyGlow={isFreeze ? 1.0 : 0.45}
            eyeFlame={eyeFlame}
            hurt={hurt}
          />
        )}

        {/* 原始血肉泰坦（最终被厚重雪堆彻底活埋盖成 75 格高皑皑雪山！） */}
        <PrimordialFleshTitan
          loc={[0, 48, 0]}
          yaw={180}
          sec={isFreeze ? 11.9 : sec}
          standUp={1}
          ribShatter={ribShatter}
          coreOverload={coreOverload}
          leftArmPitch={isCounter ? 75 : Math.sin(sec * 3) * 20}
          rightArmPitch={isCounter ? 70 : -Math.sin(sec * 3) * 20}
          torsoPitch={isFistSlam && sec > 6.4 ? -18 : isCounter ? 16 : 4}
          regenPulse={regenPulse}
          burialProgress={burialProgress}
        />

        {/* 镜 11：荧光绿强酸胃液洪流 vs 百格体素雪龙卷冻碎甩飞！ */}
        {sec < 4.8 && (
          <GastricAcidDeluge
            from={[0, 38, 36]}
            to={[0, -6, 12]}
            sec={sec}
            strength={1 - smoothstep(3.8, 4.7, sec)}
            frozenRatio={smoothstep(1.0, 2.8, sec) * 0.85}
          />
        )}
        {sec > 0.6 && sec < 5.0 && (
          <BlizzardVortex center={[0, 44, 0]} sec={sec} strength={smoothstep(0.6, 1.5, sec) * (1 - smoothstep(4.2, 5.0, sec))} />
        )}

        {/* 镜 12：吞星紫光射线 + 凝雪巨拳·霜脊钉岳 360° 放射冰脊！ */}
        {sec > 4.4 && sec < 6.45 && (
          <NetherStarBeam from={[0, 42, 28]} to={[0, titanPos[1] + 2, 16]} sec={sec} intensity={smoothstep(4.4, 4.8, sec)} />
        )}
        {sec > 6.38 && sec < 9.8 && <PermafrostSlamSpikes center={[0, 42, 0]} progress={clamp((sec - 6.38) / 2.2, 0, 1)} />}

        {/* 镜 13a：Boss 紫核过载反扑 · 血肉过载吞噬轰碎雪傀儡半身！ */}
        {sec > 8.85 && sec < 11.4 && (
          <MalignantCounterExplosion
            center={[0, 42, 28]}
            target={[0, titanPos[1] + 2, 18]}
            progress={clamp((sec - 8.85) / 1.9, 0, 1)}
            sec={sec}
          />
        )}

        {/* 镜 14（封神尾声）：巍峨新雪山之巅，稳稳半埋在最高雪丘顶端的裂纹南瓜头，最后一缕冰蓝微光缓缓熄灭！ */}
        {burialProgress > 0.72 && (
          <group position={[0, 48, 76.4]}>
            <mesh position={[0, 0, -2.1]} receiveShadow>
              <boxGeometry args={[18, 16, 4.4]} />
              <meshStandardMaterial color="#f5fbff" emissive="#bce4ff" emissiveIntensity={0.2} roughness={0.85} />
            </mesh>
            <SnowGolem
              pose={{
                loc: [0, 0, -0.35],
                yaw: -148,
                pitch: 14,
                waddleRoll: -12,
                scale: 6.2,
              }}
              titan
              headOnly
              damage={0.9}
              eyeFlame={Math.max(0, 1.15 * (1 - smoothstep(14.9, 16.6, sec)))}
            />
          </group>
        )}
      </ToonHandDrawnCanvas>

      <HudOverlay
        sec={sec}
        fleshBossBar={{ ratio: bossHp, opacity: 1 - smoothstep(12.4, 13.4, sec) }}
        snowTitanBar={{ ratio: snowHp, opacity: 1 - smoothstep(10.5, 11.4, sec) }}
        malgrumHearts={
          isCounter && sec > 9.0 && sec < 10.8
            ? {
                redCount: shatterHeartsCount,
                goldCount: Math.max(0, Math.floor(lerp(42, 0, smoothstep(9.0, 9.9, sec)))),
                opacity: 1,
                shattering: true,
              }
            : null
        }
        floatingHearts={
          (isCounter && sec >= 10.8) || isFreeze ? { xPct: 0.5, yPct: 0.24, mode: 'halfCritical' } : null
        }
        caption={
          endCaptionAlpha > 0.02
            ? { text: '永冬封岳', sub: '雪山长眠', opacity: endCaptionAlpha, tone: 'white' }
            : null
        }
      />
    </AbsoluteFill>
  );
});
