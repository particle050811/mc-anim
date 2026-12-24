// 裂缝核对的画面：正片的天和灯、一块基岩色的地、酒狐。视图表在 视图.ts。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type { V3 } from '@engine/core/坐标.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, CheckGround, CheckLabel, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { cam } from '../../场/1-教堂前/戏/小工具.ts';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxPose, foxPoses } from '../../角色/酒狐姿势.ts';
import { Rifts } from '../../特效/裂缝.tsx';
import { riftLights } from '../../特效/裂缝项.ts';
import { sequence } from './视图.ts';

const Exposure: React.FC = () => {
  const { gl } = useThree();
  gl.toneMappingExposure = fieldExposure;
  gl.localClippingEnabled = true;
  return null;
};
/** 左手伸进洞里，脸朝着镜头 */
const reach = foxPose({ twist: 22, bend: 4, head: [2, -22, 0], armL: [5, 26, -57, 65], armR: [30, 0, 58, 14], aimR: [0.72, -0.5, -0.48, 0, 0.5, -0.8] });
const mood = { ember: 1, dim: 0.2 } as const;

const picture: React.FC = () => {
  const sec = useCurrentSec(), { v, τ: t } = sequence.at(sec), loc: V3 | undefined = v.fox && (v.fox.through?.(t) ?? [v.fox.at[0], v.fox.at[1], 0]);
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <FieldSky {...mood} sec={sec} />
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} far={4000} />
        <Exposure />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ZUp>
          <CheckGround size={400} color="#3b3a3e" />
          {loc && <FightingFox loc={loc} yaw={180} pose={v.fox!.reach ? reach : foxPoses[v.fox!.pose ?? 'guard']} hold="R" cut={v.fox!.through && v.rift} />}
          {loc && <ActorLights {...mood} rig={cam([...v.eye], [...v.target], v.fov)} actors={[{ at: loc }]} />}
          <Rifts items={[v.rift]} sec={t} />
          <FxLightPool lights={riftLights(v.rift, t, v.fox?.reach ? { toward: [...v.eye] } : {})} />
        </ZUp>
      </CheckCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
