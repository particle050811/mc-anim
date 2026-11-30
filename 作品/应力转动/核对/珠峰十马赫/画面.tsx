// 核对-珠峰十马赫 的画面：照 6-2-5 飞越主世界的搭法（场/6-基地谋划/6-2-5/飞越主世界.tsx）——飞行镜头登记航线、主世界那套天和雾、日光投影、屏幕 AO，
// 只把地形换成 珠峰-真实地球-DH。挑区段的参数和加载计划读同一份（地形视图.ts）。最远画到 80 公里（用户 11-17 定，按 Agent 的建议：40 公里时珠峰后面直接是雾，80 公里出真山脊线、面数只多 30～70 万；包铺到峰顶四周 70～86 公里），
// 试看 {"雾曲线": {"远": 米}} 能换。
// 天空、空气雾没为这个高度调过，这一段就是拿来看它们在 5000～10000 米对不对的；云按 cloudLiftM 抬高。
import { ThreeCanvas } from '@remotion/three';
import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { LevelParams, canvasDpr } from '@engine/core/渲染级别.ts';
import { trialParams } from '@engine/core/试看.ts';
import { trialFarM } from '@engine/light/高度雾.ts';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { coarseHeightAt } from '@engine/voxel/区段包.ts';
import { useImportedTerrain, type LandmarkCutout } from '@engine/voxel/导入地形.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { VoxelWorld } from '@engine/voxel/世界.tsx';
import { FlightFog, FlightRig, FlightSky, overworldShadowFar } from '../../地点/主世界/飞行镜头.tsx';
import { SUN_OW_DIR } from '../../地点/主世界/主世界光照.tsx';
import { cameraAt, flightSpan, packName, packOrigin, terrainFarM } from './航线.ts';
import { everestNear } from './地形视图.ts';

const noCutouts: LandmarkCutout[] = [];
// 云整体抬高（米）：主世界那套云底在海拔 300～1100、云顶 1500、高积云 1070～1230、卷云 2000，这里地面在 4000 米以上，不抬就全在地面以下（用户 11-17：
//「这个山这么高 你云居然不调高度？」）。只给这一段抬，主世界各段不变。试看 {"云高": {"抬高": 米}} 能换。
// 抬 7400：积云云底 7700～8500、云顶到 8900，高积云 8470～8630，卷云 9400，峰顶 8749 和过顶的航线（8910）擦着云顶；另两档 5900（云底在半山腰）、9200（云在峰顶以上）
// 出过对比（预览 1118-0222-珠峰云和视角）；用户 11-23 定久未定的按默认，取 7400
const cloudLiftM = 7400;

const picture: React.FC = () => {
  const { width, height } = useVideoConfig();
  const sec = useCurrentSec();
  const terrain = useImportedTerrain(packName, noCutouts);
  if (!terrain) return null;
  if (terrain.origin.some((v, i) => v !== packOrigin[i])) throw new Error(`${packName} 的原点是 ${terrain.origin}，航线按 ${packOrigin} 算的`);
  const cam = cameraAt(sec);
  const far = trialFarM(terrainFarM);
  const cloudLift = trialParams<Partial<Record<string, number>>>('云高')?.['抬高'] ?? cloudLiftM;
  const ground = coarseHeightAt(terrain.coarse, cam.pos[0]!, cam.pos[1]!);
  return (
    <AbsoluteFill>
      <ThreeCanvas width={width} height={height} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(LevelParams.视频.dpr)}>
        <FlightFog visibility={far} far={far} />
        <FlightRig c={cam} near={everestNear} ahead={{ sec, at: cameraAt, range: flightSpan }} />
        <ScreenAo />
        <group rotation={[-Math.PI / 2, 0, 0]}>
          <FlightSky camPos={cam.pos} cloudLift={cloudLift} shadow={{ shadowFar: overworldShadowFar(far), aboveGround: cam.pos[2]! - (ground === -Infinity ? 0 : ground) }} />
          <VoxelWorld worldKey={terrain.key} source={terrain.source} center={cam.pos} pixel={LevelParams.视频.pixel} far={far} heightRange={terrain.heightRange} shadowLightDir={SUN_OW_DIR} />
        </group>
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export default picture;
