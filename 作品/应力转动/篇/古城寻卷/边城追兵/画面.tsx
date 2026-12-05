// 6-3-8、6-3-10 的画面：按编排秒 `t` 画出这一帧（编排.ts 的人、卫兵、机位）。各段 Composition（二人登场.tsx、6-3-10/追进竖井.tsx）只给段名，段内秒换 t 用编排.ts 的 `toSec`。
// 场景和 6-3-4～6-3-6 同一套：主世界-116 真实地形、机械动力边城（B1 城墙 + B2 钟楼/大水车/高空滑索/龙门 + B3 街区）、B4 粗糙塌陷竖井、碎块、Photon 云、太阳天光。
// 第五轮 B5：方案 A 已撤除旧墙脚跳水池，同步移除落水溅水粒子；新增刘心忠踏 5m 大水车轮缘短促蓝金借力环与黄叛高速滑索抓链金属火星。
import { ThreeCanvas } from '@remotion/three';
import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { LevelParams, canvasDpr } from '@engine/core/渲染级别.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { FlightFog, FlightRig, FlightSky } from '../../../地点/主世界/飞行镜头.tsx';
import { Guard } from '../../../角色/卫兵.tsx';
import { HuangPan, LiuXinzhong } from '../../../角色/追兵.tsx';
import { BorderTown } from '../../../地点/边城/边城轮廓.tsx';
import { borderTownPos } from '../../../地点/主世界/主世界116.ts';
import * as fallChoreo from '../边城下坠/编排.ts';
import * as fallTimeline from '../边城下坠/时间线.ts';
import { AncientCity, SlabFloor, ShaftWalls, UnderFog, UNDER_BACKGROUND } from '../边城下坠/竖井.tsx';
import { ShaftFill } from '../边城下坠/填块.tsx';
import { useFallTerrain } from '../边城下坠/地形.ts';
import { BlockDebris, type FxParams } from '../边城下坠/碎块.tsx';
import * as choreo from './编排.ts';
import { pursuerFar, pursuerNear, pursuerTerrainView } from './地形视图.ts';
import { withTalkNod } from '../../../配音/口型.ts';
import { clamp01, lerp, rad } from '@engine/core/数学.ts';

// 特效参数：和 6-3-下坠/画面.tsx 的 `fx()` 同一份数（碎块按它生成）
let FX: FxParams | null = null;
const fx = (): FxParams => {
  if (FX) return FX;
  const shaft = fallChoreo.liYingShaft();
  const imp = fallTimeline.impactTime();
  FX = {
    impact: imp,
    center: fallChoreo.shaftCellCenter(),
    groundZ: fallChoreo.groundZ,
    caveCeilingZ: fallChoreo.caveCeilingZ,
    ancientCityFloorZ: fallChoreo.ancientCityFloorZ,
    breachSec: imp + shaft.breachDelay,
    landSec: shaft.landSec,
  };
  return FX;
};

/** 刘心忠踏上 5m 旋转大水车顶缘借力弹射时的短促蓝金法力气环（放大外径与亮度，大景下清晰醒目，单次 0.36s 扩散消散） */
const WheelBoostRings: React.FC<{ t: number }> = ({ t }) => {
  const active = choreo.LIU_WHEEL_BOOSTS.map((ev, idx) => {
    const dt = t - ev.sec;
    if (dt < 0 || dt > 0.36) return null;
    const k = clamp01(dt / 0.36);
    const easeOut = 1 - (1 - k) * (1 - k);
    const outer = lerp(0.48, 2.35, easeOut);
    const inner = Math.max(0.12, outer - lerp(0.32, 0.12, k));
    const opacity = Math.pow(1 - k, 1.35) * 0.96;
    return { key: idx, pos: ev.pos, inner, outer, opacity, liftZ: 0.1 + 0.18 * easeOut };
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  if (active.length === 0) return null;
  return (
    <group>
      {active.map((ring) => (
        <group key={ring.key} position={[ring.pos[0], ring.pos[1], ring.pos[2] + ring.liftZ]}>
          <mesh>
            <ringGeometry args={[ring.inner, ring.outer, 28]} />
            <meshBasicMaterial color="#7cf0ff" transparent opacity={ring.opacity} depthWrite={false} side={2} />
          </mesh>
          <mesh position={[0, 0, 0.04]}>
            <ringGeometry args={[ring.inner * 0.64, ring.outer * 0.78, 28]} />
            <meshBasicMaterial color="#ffe078" transparent opacity={ring.opacity * 0.92} depthWrite={false} side={2} />
          </mesh>
          <mesh position={[0, 0, 0.07]}>
            <ringGeometry args={[ring.inner * 0.28, ring.outer * 0.44, 24]} />
            <meshBasicMaterial color="#e8fcff" transparent opacity={ring.opacity * 0.85} depthWrite={false} side={2} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** 黄叛高速扣住 Create 6.0 铁链滑索时右手摩擦迸出的克制细密暖金火星（纯确定性按秒驱动） */
const ZipChainSparks: React.FC<{ t: number }> = ({ t }) => {
  const hand = choreo.huangZipHandWorldAt(t);
  if (!hand) return null;
  const sparks = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const cycle = (((t * 10 + i * 0.137) % 1) + 1) % 1;
    // 向滑行反方向（+Y 偏上后方）与略偏西飞散的短流线火花
    const angle = (i - 3.5) * 0.3;
    const dx = Math.sin(angle) * 0.34 * cycle - 0.08 * cycle;
    const dy = 0.08 + 1.15 * cycle;
    const dz = 0.05 + 0.28 * cycle - 0.52 * cycle * cycle;
    const size = lerp(0.06, 0.024, cycle);
    const opacity = (1 - cycle) * 0.95;
    return { key: i, x: hand[0] + dx, y: hand[1] + dy, z: hand[2] + dz, size, opacity, hot: i % 2 === 0 };
  });
  return (
    <group>
      {sparks.map((sp) => (
        <mesh key={sp.key} position={[sp.x, sp.y, sp.z]}>
          <boxGeometry args={[sp.size, sp.size * 3.2, sp.size]} />
          <meshBasicMaterial color={sp.hot ? '#fff0a8' : '#ff9838'} transparent opacity={sp.opacity} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};

// actors：给了就换掉这里的卫兵和两人（7-4-3 两人从竖井跳回坑口，场景照这一套）
export const PursuerScene: React.FC<{ t: number; cam?: choreo.Cam; actors?: React.ReactNode }> = ({ t, cam: camOverride, actors }) => {
  const { width, height } = useVideoConfig();
  const terrain = useFallTerrain();
  const cam = camOverride ?? choreo.camPose(t);
  const fxParams = fx();
  const physSec = choreo.fallTime(t);
  const pit = fallChoreo.crater();
  // 挂不挂地形、近裁面、视距、门槛都照地形视图（加载计划在 Node 里读同一份）
  const [view] = pursuerTerrainView(t, cam);
  const under = !view;
  const huang = choreo.huangPanState(t);
  const liu = choreo.liuXinzhongState(t);
  // 城墙前半段站立对白保持原样整根方盒，起跃冲刺及跑酷段开启弯膝弯肘与单手拎杖
  const huangJointed = t >= choreo.PARKOUR_BEATS.huangWallRunStart;
  const liuJointed = t >= choreo.PARKOUR_BEATS.liuWallRunStart;
  const liuTrailStaff = t >= choreo.cues.liuTakeoff - 0.06;
  if (!terrain) return null;
  return (
    <AbsoluteFill style={{ backgroundColor: UNDER_BACKGROUND }}>
      <ThreeCanvas width={width} height={height} gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(LevelParams.视频.dpr)}>
        {under ? <UnderFog /> : <FlightFog visibility={fallTimeline.start.visibility} />}
        <FlightRig c={cam} near={pursuerNear} far={pursuerFar} />
        <ScreenAo />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          {/* 灯：同 6-3-下坠/画面.tsx 地面上那一套（天空穹顶跟着镜头） */}
          <FlightSky camPos={cam.pos} photon={!under} />
          {view && <VoxelWorld worldKey={terrain.key} source={terrain.source} center={cam.pos} pixel={view.pixel} far={view.farM} heightRange={terrain.heightRange} />}
          <group position={borderTownPos}>
            <BorderTown holeRect={pit.holeRect} />
          </group>
          <SlabFloor holeRect={pit.holeRect} />
          <group position={[fxParams.center[0], fxParams.center[1], 0]}>
            <ShaftWalls />
            <ShaftFill w={physSec} />
          </group>
          {cam.pos[2] < fallChoreo.groundZ + 30 && <AncientCity center={fxParams.center} />}
          {actors ?? (
            <>
              {/* 卫兵（每人一张脸，同 6-3-4） */}
              {choreo.guardPositions.map((_, i) => {
                const guard = choreo.guardPoseAt(t, i);
                if (!guard.present) return null;
                const pos = guard.pos;
                return (
                  <group key={i} position={[borderTownPos[0] + pos[0], borderTownPos[1] + pos[1], borderTownPos[2] + pos[2]]} rotation={[0, 0, rad(180 + guard.bodyYaw)]}>
                    <Guard
                      sec={physSec + i * 0.7}
                      glintSec={physSec}
                      headPitch={guard.headPitch}
                      headYaw={guard.headYaw}
                      raiseSpyglass={guard.raiseSpyglass}
                      skinIndex={i}
                      crouch={guard.crouch}
                      limbSwing={guard.limbSwing}
                      stride={guard.stride}
                      capeLift={guard.capeLift}
                      lean={guard.lean}
                    />
                  </group>
                );
              })}
              {huang.present && <HuangPan pose={withTalkNod(huang.pose, choreo.lineCuesBySegment['6-3-8'], '黄叛', t, 1)} jointed={huangJointed} />}
              {liu.present && <LiuXinzhong pose={liu.pose} jointed={liuJointed} {...(liuTrailStaff ? { staffCarry: 'trail' as const } : {})} />}
              {t >= choreo.cues.cutToPit && (
                <>
                  <WheelBoostRings t={t} />
                  <ZipChainSparks t={t} />
                </>
              )}
            </>
          )}
          <BlockDebris P={fxParams} w={Math.min(physSec, fxParams.impact + 29)} />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

// 段内秒走 toSec 换成编排秒
export const PursuerSegment: React.FC<{ segment: choreo.SegmentName }> = ({ segment }) => {
  const sec = useCurrentSec();
  return <PursuerScene t={choreo.toSec(segment, sec)} />;
};
