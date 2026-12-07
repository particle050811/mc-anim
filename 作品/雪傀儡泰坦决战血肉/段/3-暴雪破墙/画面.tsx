// 第三幕：暴雪破墙（全局 31.420 – 48.955s，段内 0.000 – 17.535s）
// 100% 纯正「少量关键帧 Live2D 燃剪 + 同框对轰神图 + 9f A/B 碎切 + WinterElegy 三段二值反相冲击帧」：
// - 彻底消灭回合制：角色与巨型体素魔法全部锁在雕塑级定格峰值（仅 5% Live2D 呼吸），8000 粒子低能见度白毛风全速狂啸；
// - 蓄力 4 小节（0.00–9.75s）：3A 泰坦孤立白毛风 → 3B 血肉山咆哮 → 3C 16根巨型冰锥环绕 → 3C-Eye 燃瞳 + 1-3-3-2-1 黑闪断奏；
// - Drop 2 前 3 小节（9.75–17.535s）：
//   3D【二值反相冲击帧 → 血肉山扎满 24 根巨型冰锥稳扛 2.06s】
//   → 9f A/B 碎切 → 3E【同框对轰①：胃酸+血肉墙 vs 雪龙卷+雪崩巨浪+小雪傀儡军团稳扛 2.14s】
//   → 9f A/B 碎切 → 3F【二值反相冲击帧 → 纯白凝雪巨拳砸穿紫光与骨齿笼+12道360°霜脊钉岳稳扛 2.07s】
//   → 9f A/B 碎切 + 3f 血红警告闪撞入第四幕！
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { clamp01 } from '@engine/core/数学.ts';
import type { FxLight } from '@库/特效/动态光.tsx';
import { HitBursts } from '@库/特效/打中.tsx';
import { hitBurstLights, hitBurstShocks, planHitBurst, type HitBurstPlan } from '@库/特效/打中计划.ts';
import { ToonHandDrawnCanvas, type ToonPostConfig } from '../../画面/三渲二手书画布.tsx';
import { SnowGolem } from '../../实体/雪傀儡.tsx';
import { LivingFleshMountainBoss } from '../../实体/原始血肉泰坦.tsx';
import { ANCHORS, groundSceneZ, onGround } from '../../场景/雪原血肉坐标.ts';
import { RealSnowFleshWorld } from '../../场景/真实雪原血肉世界.tsx';
import {
  AvalancheTide,
  BlizzardDomain,
  BlizzardGolemLegion,
  BlizzardVortex,
  GlacialIceSpearHalo,
  ImpaledBossIceSpears,
  PermafrostSlamSpikes,
} from '../../特效/永冬暴风雪与雪魔法.tsx';
import {
  GastricAcidDeluge,
  LivingFleshWall,
  NetherStarBeam,
} from '../../特效/血肉技能特效.tsx';
import {
  accentFlash,
  bv1RadialWhiteFlash,
  bv4BlackoutStrobe,
  live2dFreezeSec,
  winterImpactPolarity,
} from '../../画面/手书节奏.ts';
import { A3, act3CamAt, act3VisualAt } from './地形视图.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const FLESH_CORE: V3 = [...ANCHORS.fleshCore];
const TITAN_BASE: V3 = onGround(ANCHORS.titanBase[0], ANCHORS.titanBase[1], 0);
// 3E 中央雪龙卷居中于血肉墙与雪崩巨浪的对撞轴心（X=823），挺拔冲天又不遮右侧三峰血肉巨山
const VORTEX_CENTER: V3 = [823, -572, groundSceneZ(823, -572)];
const WALL_CLASH_AT: V3 = [819, -572, groundSceneZ(819, -572) + 12];
const FIST_SLAM_AT: V3 = [837, -569, 99];

// 三大 Drop 2 神图首帧 3D 爆闪与空间折射（与二值冲击帧完美衔接）
const ACT3_BURSTS: readonly HitBurstPlan[] = [
  planHitBurst({
    kind: 'shield',
    at: [842, -568, 102],
    sec: A3.drop2 + 0.23,
    strength: 2.6,
    dir: [1, 0, -0.1],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(842, -568),
    seed: 3301,
    invert: false,
    cracks: false,
    flash: 5.5,
    sparkScale: 1.35,
    light: { scale: 8.5, distance: 110, decaySec: 0.28 },
  }),
  planHitBurst({
    kind: 'clash',
    at: WALL_CLASH_AT,
    sec: A3.splash2,
    strength: 2.8,
    dir: [1, 0, 0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(819, -572),
    seed: 3302,
    invert: false,
    cracks: false,
    flash: 6.5,
    sparkScale: 1.4,
    light: { scale: 9.0, distance: 115, decaySec: 0.3 },
  }),
  planHitBurst({
    kind: 'shield',
    at: FIST_SLAM_AT,
    sec: A3.splash3 + 0.23,
    strength: 3.0,
    dir: [1, 0, -0.15],
    normal: [-1, 0, 0.25],
    ground: groundSceneZ(838, -568),
    seed: 3303,
    invert: false,
    cracks: false,
    flash: 7.5,
    sparkScale: 1.5,
    light: { scale: 10.0, distance: 120, decaySec: 0.32 },
  }),
];

const ACT3_SHOCKS = hitBurstShocks(ACT3_BURSTS);

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const vis = act3VisualAt(sec);
  const { panel } = vis;
  const cam = act3CamAt(sec);

  // ====== WinterElegy 三段二值反相冲击帧（3D 冰锥贯岳 + 3F 凝雪巨拳砸核！） ======
  const impactPolarity = winterImpactPolarity(sec, [A3.drop2, A3.splash3]);

  // ====== 转场闪光 / 黑闪断奏 / 3f 血红警告闪 ======
  const strobeBlack = bv4BlackoutStrobe(sec, A3.drop2); // Drop 2 前 1-3-3-2-1 断奏黑闪！
  const radWhite = bv1RadialWhiteFlash(sec, [A3.p3aEnd]); // 3B 5f 径向白闪
  const cyanFlash = Math.max(
    accentFlash(sec, A3.p3bEnd, 0.034, 0.14), // 3C 冰锥环绕 1f 冰青闪
    accentFlash(sec, A3.splash2, 0.04, 0.16), // 3E 同框对轰 1f 冰青爆闪
  );
  const endRedWarn = accentFlash(sec, A3.end - 0.1, 0.1, 0.02); // 撞进幕 4 紫核反噬前 3f 血红预警！

  let flash = 0;
  let flashColor = '#ffffff';
  if (strobeBlack < 0) {
    flash = strobeBlack;
  } else if (endRedWarn > 0.01) {
    flash = endRedWarn;
    flashColor = '#e00000';
  } else if (cyanFlash > radWhite) {
    flash = cyanFlash;
    flashColor = '#d8fbff';
  } else {
    flash = radWhite;
  }

  // Drop 2 前蓄力微鱼眼加速拉满压迫（近景上限 0.34，避免焦橙南瓜脸畸变）
  const fisheye =
    panel === 'p3cEyeStrobe'
      ? clamp01((sec - A3.p3cEnd) / (A3.drop2 - A3.p3cEnd)) * 0.34
      : impactPolarity !== 0
        ? 0.32
        : 0;

  // Live2D 雕塑定格时钟：巨山、技能全锁在最具冲击力峰值形态（只给 5% 极微呼吸，暴雪仍走全速 sec！）
  const freezeSec = live2dFreezeSec(sec, Math.floor(sec / 2.6) * 2.6, 5.2, 0.05);

  // ====== 按画格切换雕塑级关键姿态（零中间拖沓走位！） ======
  const isTitanStill = panel === 'p3aTitanStill';
  const isBossRoar = panel === 'p3bBossRoar';
  const isSpearOnly = panel === 'p3cSpearHalo';
  const isEyeStrobe = panel === 'p3cEyeStrobe';
  const isSpearHalo = isSpearOnly || isEyeStrobe;
  const isImpaled = panel === 'p3dImpaledBoss';
  const isTornadoWall = panel === 'p3eClashTornadoWall';
  const isFistClash = panel === 'p3fClashFistCore';

  let titanLoc: V3 = TITAN_BASE;
  // SnowGolem 本地 +Z 朝上、正面朝 +Y：绕 X 轴负 pitch = 向前倾，正 pitch = 后仰
  let titanPitch = -4;
  let torsoYaw = 0;
  let headRot: [number, number, number] = [-4, 0, 0];
  let laPitch = 36;
  let raPitch = 36;
  let laRoll = 26;
  let raRoll = -26;
  let frostFist = 0;

  if (isTitanStill) {
    // 3A：上身朝南东侧开 38° 且木棍双臂自然微外展（不挡胸口），完整呈现 3 颗炭黑纽扣与纯白身躯，头部凝视东方巨山
    laPitch = 44;
    raPitch = 30;
    laRoll = 38;
    raRoll = -38;
    torsoYaw = -38;
    headRot = [-2, 30, 0];
    titanPitch = -5;
  } else if (isSpearOnly) {
    // 3C 万锥环绕：上身侧开 18° 让正面雕刻南瓜与三颗炭黑纽扣完全清晰，右臂直指东方、左臂高举控阵
    laPitch = 82;
    raPitch = 104;
    laRoll = 36;
    raRoll = -18;
    torsoYaw = -18;
    headRot = [0, 4, 0];
    titanPitch = -4;
  } else if (isEyeStrobe) {
    // 3C-Eye 燃瞳蓄力：微抬头直锁对手与镜头，形成极强正面压迫
    laPitch = 76;
    raPitch = 102;
    laRoll = 34;
    raRoll = -18;
    torsoYaw = -10;
    headRot = [2, 0, 0];
    titanPitch = -2;
  } else if (isTornadoWall) {
    // 3E 同框对轰①：踏上雪谷前沿大张双臂高举催动暴雪（外展 roll=±52° 不遮南瓜），微侧脸露冰蓝眸光与炭黑纽扣
    titanLoc = onGround(799, -574, 0);
    laPitch = 128;
    raPitch = 124;
    laRoll = 52;
    raRoll = -52;
    torsoYaw = -36;
    headRot = [4, 6, 0];
    titanPitch = -5;
  } else if (isFistClash) {
    // 3F 同框对轰②：凌空前冲俯身（titanPitch = -22° 为前倾），侧开 26° 露出雕刻南瓜燃眸与纽扣，右凝雪巨拳直贯紫核、左拳后拉蓄力
    titanLoc = [810, -571, groundSceneZ(810, -571) + 15];
    frostFist = 1.0;
    laPitch = 28;
    raPitch = 110;
    laRoll = 44;
    raRoll = -12;
    titanPitch = -22;
    torsoYaw = -26;
    headRot = [12, 14, 0];
  }

  const showImpaledSpears = isImpaled || isTornadoWall;

  // 动态光池（按画格精细区分冷暖层次，让暗红血肉巨山、幽紫核光与纯白/冰蓝魔法在暴雪中对比锐利）
  const fxLights: FxLight[] = [
    ...ACT3_BURSTS.flatMap((b) => hitBurstLights(b, sec)),
    {
      at: [titanLoc[0] + 6, titanLoc[1] - 10, titanLoc[2] + 22],
      color: isSpearHalo ? '#d8f4ff' : '#a8ecff',
      intensity: isEyeStrobe ? 95 : isSpearOnly ? 105 : 88,
      distance: 105,
    },
    {
      at: FLESH_CORE,
      color: isFistClash ? '#e46eff' : '#d644ff',
      intensity: isFistClash ? 290 : isBossRoar ? 240 : isImpaled ? 225 : 190,
      distance: 190,
    },
  ];
  if (isTitanStill) {
    // 3A 远山暗红背轮廓补光：让白毛风深处的血肉巨山轮廓与紫核形成宿命压迫
    fxLights.push({ at: [834, -576, 114], color: '#d82246', intensity: 120, distance: 145 });
  }
  if (isBossRoar) {
    // 3B 三峰血肉巨山猩红/幽紫戏剧补光：拉出主峰与南北双峰暗红肉壁、惨白骨齿、狂舞触臂的明暗反差
    fxLights.push(
      { at: [826, -580, 114], color: '#ff2648', intensity: 185, distance: 155 },
      { at: [848, -592, 128], color: '#ff2c4e', intensity: 180, distance: 150 },
      { at: [838, -546, 118], color: '#e61e44', intensity: 150, distance: 145 },
      { at: [858, -567, 138], color: '#a82eff', intensity: 195, distance: 170 },
    );
  }
  if (isSpearHalo) {
    // 3C / 3C-Eye 给焦橙雕刻南瓜脸补一丝克制暖白正面塑形光，防止冰青光把南瓜脸洗白发灰
    fxLights.push({ at: [titanLoc[0] + 12, titanLoc[1] - 8, titanLoc[2] + 25], color: '#fff0dc', intensity: 58, distance: 52 });
  }
  if (isImpaled) {
    // 3D 名场面 B 冷暖对撞布光：三峰暗红雕塑补光 + 冰蓝侧光打亮 24 根贯岳冰锥棱面
    fxLights.push(
      { at: [830, -578, 118], color: '#e82046', intensity: 165, distance: 155 },
      { at: [848, -590, 126], color: '#f02448', intensity: 150, distance: 145 },
      { at: [840, -545, 118], color: '#e62044', intensity: 145, distance: 145 },
      { at: [814, -586, 108], color: '#6ee6ff', intensity: 135, distance: 115 },
      { at: [858, -567, 136], color: '#a82eff', intensity: 165, distance: 160 },
    );
  }
  if (isTornadoWall) {
    fxLights.push(
      { at: [826, -570, 90], color: '#5eff6e', intensity: 140, distance: 92 },
      { at: WALL_CLASH_AT, color: '#9cf0ff', intensity: 105, distance: 85 },
      { at: [832, -576, 86], color: '#ff284c', intensity: 160, distance: 110 },
      { at: [848, -578, 122], color: '#e82248', intensity: 175, distance: 155 },
    );
  }
  if (isFistClash) {
    // 3F 砸核爆点：强冰白拳锋光 + 巨山暗红轮廓光，让纯白凝雪巨拳与紫核/骨齿笼瞬间抓眼
    fxLights.push(
      { at: [824, -584, 103], color: '#eafaff', intensity: 145, distance: 92 },
      { at: [838, -578, 116], color: '#ec2448', intensity: 165, distance: 150 },
    );
  }

  // 分画格微调雾距：保留 8000 粒子白毛风低能见度氛围，同时避免远景血肉三峰被线性雾过度洗灰
  const fogNear = isBossRoar || isImpaled ? 24 : isFistClash ? 24 : isTornadoWall ? 22 : 18;
  const fogFar = isBossRoar ? 215 : isImpaled ? 220 : isTornadoWall ? 210 : isFistClash ? 205 : 175;

  const post: ToonPostConfig = {
    focusDist: isEyeStrobe ? 21.5 : 54,
    focusRange: isEyeStrobe ? 16 : 135,
    dofBlur: isEyeStrobe ? 1.4 : 0.4,
    outlinePx: 1.95,
    outlineMaxDist: 235,
    outlineColor: '#0c1526',
    bloomThreshold: isSpearOnly || isTornadoWall || isImpaled ? 0.78 : 0.72,
    bloomIntensity: isFistClash ? 0.76 : isImpaled ? 0.64 : isSpearOnly || isTornadoWall ? 0.56 : 0.72,
    vignette: 0.42,
    frostVignette: 0.42,
    impactPolarity,
    impactFrame: impactPolarity !== 0 ? 0.8 : 0,
    radialBlur: vis.radialBlur,
    fisheye,
    colorGrade: isBossRoar || isImpaled ? [0.98, 0.99, 1.07] : [0.93, 1.01, 1.11],
    exposure: isTornadoWall ? 0.97 : 1.02,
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
        skyColor="#90b6d6"
        fogColor="#bdd8ec"
        fogNear={fogNear}
        fogFar={fogFar}
        post={post}
        shocks={ACT3_SHOCKS}
        fxLights={fxLights}
      >
        <ambientLight intensity={0.9} color="#c0ddf4" />
        <directionalLight position={[-120, -95, 155]} intensity={1.6} color="#edf8ff" castShadow />

        {/* 真实 MC 雪原与 Biomancy 血肉上山巨岳 + 踏雪净土 */}
        <RealSnowFleshWorld
          cam={cam}
          corruptionStage={3}
          snowPurifyRadius={isTornadoWall || isFistClash ? 64 : 46}
          terrainGain={1.04}
        />

        {/* 8000 粒子低能见度白毛风暴雪：全速狂啸（与锁姿雕塑主体形成极致 Live2D 反差！） */}
        <BlizzardDomain
          simSec={sec}
          intensity={1.18}
          center={[822, -572, 80]}
          avoidCam={cam.pos}
        />

        {/* 三峰活体 Biomancy 血肉巨山 Boss（3D/3E/3F 适度收束触臂与崩瓣距，绝不前景挡镜、绝不变形机器人！） */}
        <LivingFleshMountainBoss
          sec={freezeSec}
          awakeProgress={isTitanStill ? 0.4 : isSpearHalo ? 0.48 : isImpaled ? 0.46 : isFistClash ? 0.4 : isTornadoWall ? 0.56 : 1.0}
          coreOverload={isFistClash ? 2.75 : isImpaled ? 2.1 : isBossRoar ? 2.15 : isTornadoWall ? 2.1 : 1.75}
          tentacleSweep={isImpaled ? 0.04 : isFistClash ? 0.04 : isSpearHalo ? 0.16 : isTornadoWall ? 0.2 : isBossRoar ? 0.78 : 0.72}
          mawDamage={isFistClash ? 0.32 : 0}
          hurt={isFistClash ? 0.5 : isImpaled ? 0.36 : isBossRoar ? 0.24 : isTornadoWall ? 0.22 : 0}
        />

        {/* 纯白雪傀儡泰坦本体（零蓝冰甲、零血条、仅 3F 砸核显露纯白压实雪拳！） */}
        {!isBossRoar && !isImpaled && (
          <SnowGolem
            pose={{
              loc: titanLoc,
              yaw: -90,
              pitch: titanPitch,
              torsoYaw,
              headRot,
              leftArm: [laPitch, laRoll],
              rightArm: [raPitch, raRoll],
              scale: 15.5,
            }}
            titan
            frostFist={frostFist}
            eyeFlame={isEyeStrobe ? 2.1 : 1.7}
            holyGlow={0.34}
            sec={sec}
          />
        )}

        {/* 面板 3C & 3C-Eye：3C 中景微移至 X-11/Z+16 让左颊轮廓完全脱离光球，3C-Eye 保持 X-9/Z+15 锁定燃瞳大特写 */}
        {isSpearHalo && (
          <GlacialIceSpearHalo
            center={[titanLoc[0] - (isSpearOnly ? 11 : 9), titanLoc[1], titanLoc[2] + (isSpearOnly ? 16 : 15)]}
            aimAt={FLESH_CORE}
            sec={sec}
            strength={1.0}
          />
        )}

        {/* 面板 3D & 3E：24 根巨型冰锥密密麻麻深扎血肉三峰，用 Live2D 慢冻年龄平衡爆裂霜冠、红血花与蓝冰锥锐度 */}
        {showImpaledSpears && (
          <ImpaledBossIceSpears
            sec={freezeSec}
            impactAgeSec={isImpaled ? 0.34 + Math.max(0, sec - A3.drop2) * 0.1 : 0.75}
            strength={1.0}
          />
        )}

        {/* 面板 3E 同框对轰①：胃酸洪流 + 活体血肉墙 vs 挺拔体素雪龙卷 + 覆世雪崩巨浪 + 原版小雪傀儡军团，四股力量层次分明 */}
        {isTornadoWall && (
          <group>
            <GastricAcidDeluge
              from={[840, -568, 105]}
              to={[808, -576, 72]}
              strength={1.12}
              frozenRatio={0.36}
              sec={freezeSec}
            />
            <BlizzardVortex
              center={VORTEX_CENTER}
              strength={0.8}
              sec={freezeSec}
              height={78}
              radius={11.5}
              avoidCam={cam.pos}
            />
            <LivingFleshWall
              startX={838}
              endX={821}
              centerY={-572}
              progress={0.96}
              sec={freezeSec}
              width={42}
              height={24}
            />
            <AvalancheTide
              startX={798}
              endX={820}
              centerY={-572}
              progress={0.92}
              sec={freezeSec}
              width={38}
              height={24}
            />
            <BlizzardGolemLegion originX={801} centerY={-574} localSec={2.4} />
          </group>
        )}

        {/* 面板 3F 同框对轰②：被巨拳砸偏直穿左上天际出画的吞星紫光 + 凝雪巨拳砸穿骨齿笼 + 12 道 360° 霜脊爆发 */}
        {isFistClash && (
          <group>
            <NetherStarBeam
              from={[841, -568, 102]}
              to={[730, -525, 148]}
              intensity={0.9}
              sec={freezeSec}
            />
            <PermafrostSlamSpikes
              center={[842, -568, groundSceneZ(842, -568)]}
              progress={0.84}
              sec={freezeSec}
              scale={0.76}
            />
          </group>
        )}

        {/* 古城级 3D 命中爆闪与碎屑 */}
        <HitBursts plans={ACT3_BURSTS} sec={sec} />
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
