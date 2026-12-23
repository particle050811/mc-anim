// 战场核对的画面：教堂门外的基岩、樱花林、天和光、空腔，要看人物的光就把两个人摆上。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { fovToLens } from '@engine/core/机位.ts';
import type { V3 } from '@engine/core/坐标.ts';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { GirlYaBoLun } from '@库/角色/亚波伦/娘化亚波伦.tsx';
import { JIUHU } from '@库/角色/九胡.tsx';
import { PinkChurch } from '@库/地点/粉色教堂.tsx';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { ChurchLamps } from '../../地点/教堂外/教堂灯.tsx';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { moodAt } from '../../场/1-教堂前/光色.ts';
import { FightingFox } from '../../角色/酒狐.tsx';
import { foxPoses } from '../../角色/酒狐姿势.ts';
import { InfinityBlade } from '../../物品/无尽拔刀剑.tsx';
import { Monolith, MonolithLink } from '../../物品/黑曜石柱.tsx';
import { foxBladeScale } from '../../物品/双刀/握刀.tsx';
import { GroundMarks } from '../../特效/地痕.tsx';
import { PetalField } from '../../特效/花瓣.tsx';
import { cutAtSec, WorldSlash } from '../../特效/世界斩.tsx';
import { petalSec, views } from './视图.ts';

const Exposure: React.FC = () => {
  useThree().gl.toneMappingExposure = fieldExposure;
  return null;
};

/** 正门的门扇收起来，跟片子里一样 */
const doorHide = [[41.9, -75.1, 9.05, 45.1, -73.9, 12.2]];
/** 每个视图各有一阵固定的风；函数要稳定，花瓣按它累加漂了多远 */
const winds = views.map((v) => (v.wind ? () => [...v.wind!] as V3 : undefined));
const picture: React.FC = () => {
  const v = useCheckView(views), sec = useCurrentSec(), mood = moodAt((v.when ?? 3) + (sec % 1)), petal = petalSec + (sec % 1), cut = (v.slash ?? -1) >= cutAtSec;
  const actors = [...(v.fox ? [{ at: [...v.fox.at] as V3 }] : []), ...(v.her ? [{ at: [...v.her.at] as V3, black: true }] : [])];
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <FieldSky {...mood} sec={v.clock ?? sec} />
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} near={0.1} far={4000} />
        <Exposure />
        <ScreenAo />
        <ZUp>
          <ChurchField cut={cut} />
          <PinkChurch hide={doorHide} />
          <ChurchLamps />
          <PetalField sec={petal} gusts={v.gusts ?? []} marks={v.marks} wind={winds[views.indexOf(v)]} pile={v.pile} cut={cut} />
          <GroundMarks items={v.marks ?? []} sec={petal} />
          {v.fox && <FightingFox loc={[...v.fox.at] as V3} yaw={v.fox.yaw} pose={foxPoses.guard} />}
          {v.her && <GirlYaBoLun pose={{ loc: [...v.her.at], yaw: v.her.yaw }} sec={sec} holdWand />}
          {actors.length > 0 && <ActorLights {...mood} rig={{ pos: [...v.eye] as V3, tgt: [...v.target] as V3, lens: fovToLens(v.fov, 16 / 9) }} actors={actors} />}
          {v.slash !== undefined && <WorldSlash sec={v.slash} cover={v.cover} />}
          <group position={[pillar.x, -pillar.z, pillar.y]}>
            <Monolith sec={sec} split={v.split} />
            <pointLight position={[-1.4, -1.2, 2.2]} color="#a45cff" intensity={40} distance={16} decay={1.6} />
          </group>
          {!v.fox && !v.her && !v.split && <MonolithLink from={[pillar.x, -pillar.z, pillar.y + pillar.height]} to={[pillar.x, -pillar.z, groundY + 1.4]} sec={sec} strength={1} />}
          {v.blade && (
            <group position={[30.2, -118, 9]} rotation={[0, 0, Math.PI / 2]}>
              <group rotation={[Math.PI / 2, 0, 0]} scale={JIUHU.scale * foxBladeScale}>
                <InfinityBlade />
                <group position={[14, 0, 0]}><InfinityBlade blade={false} sheath runes={0} /></group>
              </group>
            </group>
          )}
        </ZUp>
      </CheckCanvas>
    </AbsoluteFill>
  );
};

export default picture;
