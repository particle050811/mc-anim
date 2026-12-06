// 7-4-3 报告的画面：镜 1–2（炸出竖井 + 惊魂定调，室外坑口）与镜 3–5（11×8×6 机械城防指挥室 + 书页特写 + 合书急递）。
// - 室外坑口：使用边城 + 竖井 + 碎块 + 主世界天空与云（城内低机位朝东偏北，城外地形全被 28m 城墙遮挡，不挂 VoxelWorld），
//   接入句口型 sentenceNod（刘心忠/黄叛无嘴，说话时头随字轻点）与原版安山岩石屑粒子 BlockCrumbs；
// - 室内指挥室：挂载 B6 重建的 11×8×6 GuardRoomMesh（MechTownLayer 齿轮/飞轮/翻牌屏/工厂仪表实时按秒运转 + 东侧 5×4 无缝装饰铁窗 + 可推开东门），
//   并补上黄叛靠柱喘息同框与暖光灯笼氛围；保留 RoomLights 导出供 7-起疑 零改动复用。
import { ThreeCanvas } from '@remotion/three';
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { LevelParams, canvasDpr } from '@engine/core/渲染级别.ts';
import { FlightFog, FlightRig, FlightSky } from '../../../地点/主世界/飞行镜头.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { Guard } from '../../../角色/卫兵.tsx';
import { HuangPan, LiuXinzhong } from '../../../角色/追兵.tsx';
import { sentenceNod } from '@库/角色/句口型.ts';
import { ArtificerCane } from '@库/物品/匠师之杖.tsx';
import { OpenBook, ClosedBook, HeldItemSprite, featherTex } from '@库/物品/书.tsx';
import { BlockCrumbs } from '@库/特效/方块碎屑.tsx';
import { png } from '@engine/model/贴图.ts';
import andesiteTexPng from 'asset:贴图/镜头/6-3-下坠/方块/安山岩';
import { BorderTown } from '../../../地点/边城/边城轮廓.tsx';
import { guardRoom, GuardRoomMesh } from '../../../地点/边城/边城室内.tsx';
import { MechBuilder } from '../../../地点/边城/机械动力/体素.ts';
import { MechTownLayer } from '../../../地点/边城/机械动力/渲染器.tsx';
import type { MechScenePart } from '../../../地点/边城/机械动力/类型.ts';
import { USE_MECH_DISTRICTS } from '../../../地点/边城/布局/街区.ts';
import { borderTownPos } from '../../../地点/主世界/主世界116.ts';
import { SkyDome, SunLight, SKY } from '@engine/light/天空.tsx';
import { OverworldSky, SUN_OW } from '../../../地点/主世界/主世界光照.tsx';
import * as fallChoreo from '../../../篇/古城寻卷/边城下坠/编排.ts';
import * as fallTimeline from '../../../篇/古城寻卷/边城下坠/时间线.ts';
import { AncientCity, SlabFloor, ShaftWalls, blockMaterial, blockPngs } from '../../../篇/古城寻卷/边城下坠/竖井.tsx';
import { ShaftFill } from '../../../篇/古城寻卷/边城下坠/填块.tsx';
import { BlockDebris, type FxParams } from '../../../篇/古城寻卷/边城下坠/碎块.tsx';
import { fallTime } from '../../../篇/古城寻卷/边城追兵/编排.ts';
import { pursuerFar, pursuerNear } from '../../../篇/古城寻卷/边城追兵/地形视图.ts';
import * as choreo from './编排.ts';
import * as pit from './坑口.ts';
import { inPitShot, pitSceneT } from './地形视图.ts';
import { rad } from '@engine/core/数学.ts';

const PIT_CRUMB_TEX = png(andesiteTexPng);

let pitFxCache: FxParams | null = null;
const getPitFxParams = (): FxParams => {
  if (pitFxCache) return pitFxCache;
  const shaft = fallChoreo.liYingShaft();
  const imp = fallTimeline.impactTime();
  pitFxCache = {
    impact: imp,
    center: fallChoreo.shaftCellCenter(),
    groundZ: fallChoreo.groundZ,
    caveCeilingZ: fallChoreo.caveCeilingZ,
    ancientCityFloorZ: fallChoreo.ancientCityFloorZ,
    breachSec: imp + shaft.breachDelay,
    landSec: shaft.landSec,
  };
  return pitFxCache;
};

// 7-4 室内暖光点光源（7-起疑 直接 import 本组件，保持签名与默认衰减不变）
export const RoomLights: React.FC<{ lights: { p: number[]; strength: number }[] }> = ({
  lights,
}) => (
  <>
    {lights.map((l, i) => (
      <pointLight
        key={i}
        position={l.p as [number, number, number]}
        color="#ffb565"
        intensity={l.strength}
        distance={11}
        decay={1.5}
      />
    ))}
  </>
);

// 镜 1（炸出竖井）+ 镜 2（惊魂定调）：室外坑口场景 + 两人弯肢动态 + 随字点头 + 原版石屑粒子
const PitPicture: React.FC<{ sec: number }> = ({ sec }) => {
  const { width, height } = useVideoConfig();
  const cam = pit.pitCam(sec);
  const fxParams = getPitFxParams();
  const physSec = fallTime(pitSceneT);
  const crater = fallChoreo.crater();
  const rawLiu = pit.leaperPose('刘', sec);
  const rawHuang = pit.leaperPose('黄', sec);
  const liu = rawLiu ? sentenceNod(rawLiu, pit.pitLineCues, '刘心忠', sec, 1) : null;
  const huang = rawHuang ? sentenceNod(rawHuang, pit.pitLineCues, '黄叛', sec, 1) : null;
  const fx = pit.pitFxEvents();

  return (
    <AbsoluteFill style={{ backgroundColor: SKY.horizon }}>
      <ThreeCanvas width={width} height={height} gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(LevelParams.视频.dpr)}>
        <FlightFog visibility={fallTimeline.start.visibility} />
        <FlightRig c={cam} near={pursuerNear} far={pursuerFar} />
        <ScreenAo />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <FlightSky camPos={cam.pos} photon />
          <group position={borderTownPos}>
            <BorderTown holeRect={crater.holeRect} />
          </group>
          <SlabFloor holeRect={crater.holeRect} />
          <group position={[fxParams.center[0], fxParams.center[1], 0]}>
            <ShaftWalls />
            <ShaftFill w={physSec} />
          </group>
          <AncientCity center={fxParams.center} />
          {Array.from({ length: pit.guardCount }, (_, i) => {
            const g = pit.guardPose(sec, i);
            return (
              <group
                key={i}
                position={[borderTownPos[0] + g.pos[0], borderTownPos[1] + g.pos[1], borderTownPos[2] + g.pos[2]]}
                rotation={[0, 0, rad(180 + g.bodyYaw)]}
              >
                <Guard
                  sec={sec + i * 0.7}
                  glintSec={sec}
                  headPitch={g.headPitch}
                  headYaw={g.headYaw}
                  raiseSpyglass={0}
                  skinIndex={i}
                  crouch={g.crouch}
                  limbSwing={g.limbSwing}
                  stride={g.stride}
                  capeLift={g.capeLift}
                />
              </group>
            );
          })}
          {huang && <HuangPan pose={huang} jointed />}
          {liu && <LiuXinzhong pose={liu} jointed staffSide={sec >= pit.pitShot1End ? 22 : 0} />}
          {/* 炸出竖井与滑刹落地扬起的原版安山岩石屑（不加自制五毛烟雾特效） */}
          <BlockCrumbs center={fx.blastAt} sec={sec - fx.blastSec} tex={PIT_CRUMB_TEX} seed={7431} perTick={14} durationSec={0.45} shade={0.78} />
          <BlockCrumbs center={fx.liuLandAt} sec={sec - fx.liuLandSec} tex={PIT_CRUMB_TEX} seed={7432} perTick={10} durationSec={0.28} shade={0.75} />
          <BlockCrumbs center={fx.huangLandAt} sec={sec - fx.huangLandSec} tex={PIT_CRUMB_TEX} seed={7433} perTick={10} durationSec={0.28} shade={0.75} />
          {/* 砸穿十几秒后的碎块早该躺平：落地的摆正（碎块.tsx 的 rest） */}
          <BlockDebris P={fxParams} w={Math.min(physSec, fxParams.impact + 29)} rest />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export const ReportPicture: React.FC<{ sec: number }> = ({ sec }) => (inPitShot(sec) ? <PitPicture sec={sec} /> : <RoomPicture sec={sec} />);

// B3 合入前（USE_MECH_DISTRICTS === false），旧版殖民地街区最高砌到 y = 189，会侵入 B0 预留指挥室地块 commandRoomPlot（y∈[185, 195)）。
// 仅在室内画面克隆实例矩阵并屏蔽落入指挥室体积内的旧建筑块（不动共享缓存、不改布局文件；B3 合入开启 USE_MECH_DISTRICTS 后自动空操作）。
const RoomOutsideTown: React.FC<{ holeRect?: number[] }> = ({ holeRect }) => {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    if (USE_MECH_DISTRICTS || !ref.current) return;
    const rx0 = guardRoom.origin[0] - 0.1;
    const rx1 = guardRoom.origin[0] + 13.1;
    const ry0 = guardRoom.origin[1] - 10.1;
    const ry1 = guardRoom.origin[1] - 0.05; // 避开 y ≥ 195 的西门楼
    ref.current.traverse((obj) => {
      if (!(obj instanceof THREE.InstancedMesh)) return;
      const src = obj.instanceMatrix.array as Float32Array;
      let hit = false;
      for (let i = 0; i < obj.count; i++) {
        const o = i * 16;
        const sx = src[o]!;
        const sy = src[o + 5]!;
        const sz = src[o + 10]!;
        const x = src[o + 12]!;
        const y = src[o + 13]!;
        const z = src[o + 14]!;
        if (z + sz > 0.55 && x + sx > rx0 && x < rx1 && y + sy > ry0 && y < ry1) {
          hit = true;
          break;
        }
      }
      if (!hit) return;
      const cloned = new Float32Array(src);
      for (let i = 0; i < obj.count; i++) {
        const o = i * 16;
        const sx = cloned[o]!;
        const sy = cloned[o + 5]!;
        const sz = cloned[o + 10]!;
        const x = cloned[o + 12]!;
        const y = cloned[o + 13]!;
        const z = cloned[o + 14]!;
        if (z + sz > 0.55 && x + sx > rx0 && x < rx1 && y + sy > ry0 && y < ry1) {
          cloned[o] = 0;
          cloned[o + 5] = 0;
          cloned[o + 10] = 0;
        }
      }
      obj.instanceMatrix = new THREE.InstancedBufferAttribute(cloned, 16);
      obj.instanceMatrix.needsUpdate = true;
    });
  }, [holeRect]);
  return (
    <group ref={ref} position={borderTownPos}>
      <BorderTown holeRect={holeRect} />
    </group>
  );
};

let northOutsidePartCache: MechScenePart | null = null;
/**
 * 指挥室东窗左侧透过北城门洞直望城北外侧（y ≥ 205）的轻量城外远景延伸：
 * 衔接城门洞石砖官道、主世界平原草地基座、低缓草丘台地与林木剪影，彻底消除不挂体素世界时东窗左侧露出的白色天空盒虚空与地板断崖。
 * 严格限定于 y ≥ 205（北城墙外侧），仅用于 7-回城报告 室内镜头，零侵城内、零影响 7-起疑 与地形裁包。
 */
const getNorthOutsidePart = (): MechScenePart => {
  if (northOutsidePartCache) return northOutsidePartCache;
  const b = new MechBuilder([-50, 160, 204, 340, 0, 18]);

  // 1. 北城门外石道两侧安山岩路缘石（y ∈ [205, 336]，顺接城门洞 x ∈ [-12, 12]）
  b.fill(-13, 205, 0, -11, 336, 1, '切制安山岩砖', 'slabBottom');
  b.fill(11, 205, 0, 13, 336, 1, '切制安山岩砖', 'slabBottom');

  // 2. 城北外侧连绵低缓草丘坡台（覆盖镜 3/5 透过东窗左侧穿过北城门洞的东北象限视线 x ∈ [-40, 155], y ∈ [206, 335]）
  const hills: readonly [number, number, number, number, number][] = [
    // [x0, y0, x1, y1, height]
    [16, 212, 48, 250, 2],
    [22, 220, 44, 244, 3],
    [36, 232, 92, 290, 3],
    [46, 242, 84, 280, 5],
    [54, 252, 76, 272, 6],
    [76, 258, 146, 330, 4],
    [90, 272, 138, 322, 6],
    [102, 286, 128, 312, 8],
    [-38, 218, -14, 268, 2],
    [-32, 228, -18, 258, 4],
    [-20, 266, 36, 328, 3],
    [-8, 282, 26, 318, 5],
  ];
  for (const [x0, y0, x1, y1, h] of hills) {
    if (h > 1) b.fill(x0, y0, 0, x1, y1, h - 1, '泥土');
    b.fill(x0, y0, h - 1, x1, y1, h, '草方块');
  }

  // 3. 官道外侧与远景草丘上的原生像素体素橡树林（树干 + 两层错落叶冠）
  const trees: readonly [number, number, number, number][] = [
    // [tx, ty, baseZ, trunkH]
    [19, 219, 2, 5],
    [27, 228, 3, 6],
    [35, 222, 2, 5],
    [43, 239, 3, 6],
    [52, 248, 5, 6],
    [61, 259, 6, 7],
    [72, 246, 3, 5],
    [82, 268, 4, 6],
    [96, 280, 6, 7],
    [112, 294, 8, 7],
    [125, 284, 6, 6],
    [29, 258, 0, 6],
    [16, 276, 3, 6],
    [4, 292, 5, 7],
    [-19, 226, 2, 5],
    [-25, 242, 4, 6],
    [-16, 256, 2, 5],
    [49, 275, 5, 6],
    [68, 288, 3, 6],
  ];
  for (const [tx, ty, bz, th] of trees) {
    b.fill(tx, ty, bz, tx + 1, ty + 1, bz + th, '橡木原木');
    const cz = bz + th - 1;
    b.fill(tx - 2, ty - 2, cz, tx + 3, ty + 3, cz + 2, '橡树叶');
    b.fill(tx - 1, ty - 1, cz + 2, tx + 2, ty + 2, cz + 4, '橡树叶');
  }

  northOutsidePartCache = b.finish(true);
  return northOutsidePartCache;
};

const NorthGateOutsideGround: React.FC = () => {
  const part = useMemo(() => getNorthOutsidePart(), []);
  const roadGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(24, 340);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 24, uv.getY(i) * 340);
    geo.translate(0, 205 + 170, 0.505);
    return geo;
  }, []);
  const roadMat = useMemo(() => blockMaterial(blockPngs.平滑石头), []);
  return (
    <group position={borderTownPos}>
      {/* 广袤平原草野基底（一直延伸至远景薄雾天际线，彻底消灭白色虚空底色） */}
      <mesh position={[120, 903, 0.42]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color="#6e9647" roughness={0.96} emissive="#4d6d31" emissiveIntensity={0.34} />
      </mesh>
      {/* 远景柔和浅绿远坡带（衔接雾效天际线过渡更自然） */}
      <mesh position={[120, 760, 4.5]} rotation={[-0.012, 0, 0]}>
        <planeGeometry args={[1400, 520]} />
        <meshStandardMaterial color="#648c44" roughness={0.96} emissive="#47662f" emissiveIntensity={0.3} />
      </mesh>
      {/* 城北门洞出口无缝石砖官道 */}
      <mesh geometry={roadGeo} material={roadMat} receiveShadow />
      {/* 真实像素草丘与体素林木剪影 */}
      <MechTownLayer part={part} />
    </group>
  );
};

const RoomPicture: React.FC<{ sec: number }> = ({ sec }) => {
  const { width, height } = useVideoConfig();
  const cam = choreo.camAt(sec);
  const crater = fallChoreo.crater();
  const liu = choreo.liuXinzhongState(sec);
  const huangPose = choreo.huangPanIndoorPose(sec);
  const guard = choreo.guardState(sec);
  const roomCenter = choreo.roomToWorld([6.5, -5.0, 2.5]);
  const liuWorldPose = { ...liu.pose, loc: choreo.roomToWorld(liu.pose.loc) };
  const huangWorldPose = { ...huangPose, loc: choreo.roomToWorld(huangPose.loc) };
  const bookMat = choreo.bookMatrix(sec);
  const openAmt = choreo.doorOpen(sec);

  return (
    <AbsoluteFill style={{ backgroundColor: SKY.horizon }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        gl={{ antialias: true, logarithmicDepthBuffer: true }}
        dpr={canvasDpr(LevelParams.视频.dpr)}
      >
        <FlightFog visibility={2500} />
        <FlightRig c={cam} near={0.02} />
        <ScreenAo />
        <OverworldSky />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <group position={cam.pos as [number, number, number]}>
            <SkyDome sun={SUN_OW} />
          </group>
          <SunLight sun={SUN_OW} center={roomCenter} extent={22} />
          <ambientLight intensity={0.18} />
          <hemisphereLight args={['#d8e6f8', '#6a523c', 0.32]} position={[0, 0, 1]} />
          <RoomLights
            lights={[
              { p: choreo.roomToWorld(guardRoom.lanterns[0]!), strength: 2.3 },
              { p: choreo.roomToWorld(guardRoom.lanterns[1]!), strength: 2.5 },
              { p: choreo.roomToWorld(guardRoom.candle), strength: 1.35 },
            ]}
          />
          {/* 窗外日光机械边城（东侧 5×4 无缝大窗直望北门机械门楼、东运河 5m 大水车、风车与北城门外远野官道） */}
          <RoomOutsideTown holeRect={crater.holeRect} />
          <NorthGateOutsideGround />
          <SlabFloor holeRect={crater.holeRect} />
          {/* 11×8×6 机械城防指挥室（齿轮、飞轮、翻牌屏、工厂仪表与可推开东门） */}
          <group position={choreo.roomToWorld([0, 0, 0])}>
            <GuardRoomMesh doorOpen={openAmt} />
          </group>
          {/* 黄叛：靠北墙中柱喘息同框，不再离奇消失 */}
          <HuangPan pose={huangWorldPose} jointed />
          {/* 刘心忠：镜 3/4 执羽毛笔疾书；镜 5 署名成书后右手合书急递 */}
          <LiuXinzhong
            pose={liuWorldPose}
            rightHand={liu.holdingQuill ? <HeldItemSprite tex={featherTex} /> : <group />}
          />
          {/* 匠师之杖斜靠在椅子北侧空位 */}
          <group
            position={choreo.roomToWorld(choreo.staffPos)}
            rotation={[rad(-6), rad(6), 0]}
            scale={1.95 / 32}
          >
            <group position={[0, 0, 13]}>
              <ArtificerCane />
            </group>
          </group>
          {/* 摊开/合上的急报成书 */}
          <group position={choreo.roomToWorld([0, 0, 0])}>
            <group matrix={bookMat} matrixAutoUpdate={false}>
              {choreo.bookOnHand(sec) ? (
                <ClosedBook />
              ) : (
                <OpenBook pages={choreo.bookPages} charCounts={choreo.charCounts(sec)} closed={choreo.closeBook(sec)} />
              )}
            </group>
          </group>
          {/* 附魔钻石甲快使卫兵：镜 5 跨步接书、收胸转身推门疾出 */}
          {sec >= choreo.shot4End && (
            <group position={choreo.roomToWorld(guard.pos)} rotation={[0, 0, rad(guard.yaw)]}>
              <Guard
                sec={sec}
                glintSec={sec}
                raiseSpyglass={0}
                rightArm={guard.rightArm}
                headPitch={guard.headPitch}
                headYaw={guard.headYaw}
                limbSwing={guard.limbSwing}
                stride={guard.stride}
                capeLift={guard.capeLift}
                lean={guard.lean}
                skinIndex={3}
              />
            </group>
          )}
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
