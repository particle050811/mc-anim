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
const VORTEX_CENTER: V3 = [830, -570, groundSceneZ(830, -570)];
const WALL_CLASH_AT: V3 = [819, -572, groundSceneZ(819, -572) + 12];
const FIST_SLAM_AT: V3 = [838, -568, 98];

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

  // Drop 2 前蓄力微鱼眼加速拉满压迫
  const fisheye =
    panel === 'p3cEyeStrobe'
      ? clamp01((sec - A3.p3cEnd) / (A3.drop2 - A3.p3cEnd)) * 0.48
      : impactPolarity !== 0
        ? 0.35
        : 0;

  // Live2D 雕塑定格时钟：巨山、技能全锁在最具冲击力峰值形态（只给 5% 极微呼吸，暴雪仍走全速 sec！）
  const freezeSec = live2dFreezeSec(sec, Math.floor(sec / 2.6) * 2.6, 5.2, 0.05);

  // ====== 按画格切换雕塑级关键姿态（零中间拖沓走位！） ======
  const isFistClash = panel === 'p3fClashFistCore';
  const isSpearHalo = panel === 'p3cSpearHalo' || panel === 'p3cEyeStrobe';
  const isImpaled = panel === 'p3dImpaledBoss';
  const isTornadoWall = panel === 'p3eClashTornadoWall';

  let titanLoc: V3 = TITAN_BASE;
  let titanPitch = 4;
  let torsoYaw = 0;
  let laPitch = 36;
  let raPitch = 36;
  let laRoll = 26;
  let raRoll = -26;
  let frostFist = 0;

  if (panel === 'p3aTitanStill') {
    laPitch = 58;
    raPitch = 58;
    laRoll = 38;
    raRoll = -38;
    titanPitch = -5;
  } else if (isSpearHalo) {
    // 面板 3C：右臂前指东方、左臂高举掌控 16 根悬浮巨型冰锥阵列！
    laPitch = 74;
    raPitch = 108;
    laRoll = 36;
    raRoll = -16;
    torsoYaw = -12;
    titanPitch = -4;
  } else if (isTornadoWall) {
    // 面板 3E 同框对轰①：双臂高举掀翻百格雪龙卷与雪崩巨浪！
    titanLoc = onGround(794, -574, 0);
    laPitch = 132;
    raPitch = 132;
    laRoll = 34;
    raRoll = -34;
    titanPitch = -10;
  } else if (isFistClash) {
    // 面板 3F 同框对轰②：纯白凝雪巨拳已深深砸穿护核骨齿笼，凌空定格！
    titanLoc = [828, -568, groundSceneZ(828, -568) + 2.6];
    frostFist = 1.0;
    laPitch = 88;
    raPitch = 88;
    laRoll = 12;
    raRoll = -12;
    titanPitch = 26;
    torsoYaw = 8;
  }

  const showImpaledSpears = isImpaled || isTornadoWall;

  // 动态光池
  const fxLights: FxLight[] = [
    ...ACT3_BURSTS.flatMap((b) => hitBurstLights(b, sec)),
    {
      at: [titanLoc[0] + 2, titanLoc[1] - 4, titanLoc[2] + 22],
      color: '#a8ecff',
      intensity: isSpearHalo ? 130 : 88,
      distance: 105,
    },
    {
      at: FLESH_CORE,
      color: isFistClash ? '#e066ff' : '#d23eff',
      intensity: isFistClash ? 260 : 160,
      distance: 180,
    },
  ];
  if (isTornadoWall) {
    fxLights.push(
      { at: [828, -570, 88], color: '#58ff66', intensity: 110, distance: 80 },
      { at: WALL_CLASH_AT, color: '#9cf0ff', intensity: 135, distance: 95 },
    );
  }

  const post: ToonPostConfig = {
    focusDist: panel === 'p3cEyeStrobe' ? 18 : 54,
    focusRange: 135,
    dofBlur: panel === 'p3cEyeStrobe' ? 2.4 : 0.45,
    outlinePx: 1.95,
    outlineMaxDist: 235,
    outlineColor: '#0c1526',
    bloomThreshold: 0.72,
    bloomIntensity: isFistClash || isImpaled ? 0.85 : 0.72,
    vignette: 0.42,
    frostVignette: 0.44,
    impactPolarity,
    impactFrame: impactPolarity !== 0 ? 0.8 : 0,
    radialBlur: vis.radialBlur,
    fisheye,
    colorGrade: [0.92, 1.02, 1.12],
    exposure: 1.03,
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
        fogNear={16}
        fogFar={168}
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

        {/* 三峰活体 Biomancy 血肉巨山 Boss（锁住雕塑微呼吸，绝不变形机器人！） */}
        <LivingFleshMountainBoss
          sec={freezeSec}
          awakeProgress={panel === 'p3aTitanStill' ? 0.35 : isSpearHalo ? 0.48 : 1.0}
          coreOverload={isFistClash ? 2.6 : isImpaled ? 2.1 : 1.65}
          tentacleSweep={isSpearHalo || isImpaled ? 0.16 : 0.82}
          mawDamage={isFistClash ? 0.92 : 0}
          hurt={isImpaled ? 0.75 : isFistClash ? 0.9 : 0}
        />

        {/* 纯白雪傀儡泰坦本体（零蓝冰甲、零血条、仅 3F 砸核显露纯白压实雪拳！） */}
        {panel !== 'p3bBossRoar' && panel !== 'p3dImpaledBoss' && (
          <SnowGolem
            pose={{
              loc: titanLoc,
              yaw: -90,
              pitch: titanPitch,
              torsoYaw,
              headRot: [-5, 0, 0],
              leftArm: [laPitch, laRoll],
              rightArm: [raPitch, raRoll],
              scale: 15.5,
            }}
            titan
            frostFist={frostFist}
            eyeFlame={1.65}
            holyGlow={0.34}
            sec={sec}
          />
        )}

        {/* 面板 3C：泰坦周身悬浮 16 根巨型多段晶格冰锥阵列 + 六芒冰环 */}
        {isSpearHalo && (
          <GlacialIceSpearHalo center={[titanLoc[0], titanLoc[1], titanLoc[2] + 15]} aimAt={FLESH_CORE} sec={sec} strength={1.0} />
        )}

        {/* 面板 3D & 3E：24 根巨型冰锥密密麻麻深扎血肉三峰，冰霜血花定格暴散！ */}
        {showImpaledSpears && (
          <ImpaledBossIceSpears sec={freezeSec} impactAgeSec={Math.max(0, sec - A3.drop2)} strength={1.0} />
        )}

        {/* 面板 3E 同框对轰①：胃酸洪流 + 20 格活体血肉墙 vs 82 格体素雪龙卷 + 26 格覆世雪崩巨浪 + 原版小雪傀儡军团！ */}
        {isTornadoWall && (
          <group>
            <GastricAcidDeluge
              from={[840, -568, 105]}
              to={[806, -574, 62]}
              strength={1.0}
              frozenRatio={0.62}
              sec={freezeSec}
            />
            <BlizzardVortex
              center={VORTEX_CENTER}
              strength={1.05}
              sec={freezeSec}
              height={84}
              radius={23}
              avoidCam={cam.pos}
            />
            <LivingFleshWall
              startX={838}
              endX={819}
              centerY={-572}
              progress={0.94}
              sec={freezeSec}
              width={46}
              height={22}
            />
            <AvalancheTide
              startX={794}
              endX={822}
              centerY={-572}
              progress={0.92}
              sec={freezeSec}
              width={48}
              height={26}
            />
            <BlizzardGolemLegion originX={800} centerY={-574} localSec={2.4} />
          </group>
        )}

        {/* 面板 3F 同框对轰②：吞星紫光撕裂 + 纯白雪拳砸穿护核骨齿笼 + 12 道 360° 霜脊钉岳爆发！ */}
        {isFistClash && (
          <group>
            <NetherStarBeam
              from={[841, -568, 102]}
              to={[796, -574, groundSceneZ(796, -574) + 18]}
              intensity={0.75}
              sec={freezeSec}
            />
            <PermafrostSlamSpikes
              center={[838, -568, groundSceneZ(838, -568)]}
              progress={0.88}
              sec={freezeSec}
            />
          </group>
        )}

        {/* 古城级 3D 命中爆闪与碎屑 */}
        <HitBursts plans={ACT3_BURSTS} sec={sec} />
      </ToonHandDrawnCanvas>
    </AbsoluteFill>
  );
});
