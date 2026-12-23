// 战场核对的画面：黄昏的天，教堂门外的基岩、樱花林和空腔。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCamera, CheckCanvas, useCheckView, ZUp } from '@engine/段/核对画面.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { groundY, pillar } from '../../地点/教堂外/战场.ts';
import { InfinityBlade } from '../../物品/无尽拔刀剑.tsx';
import { Monolith, MonolithLink } from '../../物品/黑曜石柱.tsx';
import { foxBladeScale } from '../../物品/双刀/握刀.tsx';
import { cutAtSec, WorldSlash } from '../../特效/世界斩.tsx';
import { JIUHU } from '@库/角色/九胡.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { views } from './视图.ts';

const Exposure: React.FC = () => {
  useThree().gl.toneMappingExposure = fieldExposure;
  return null;
};

const picture: React.FC = () => {
  const v = useCheckView(views), sec = useCurrentSec();
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <FieldSky dim={v.dim} />
        <CheckCamera eye={v.eye} target={v.target} fov={v.fov} near={0.1} far={4000} />
        <Exposure />
        <ScreenAo />
        <ZUp>
          <ChurchField cut={(v.slash ?? -1) >= cutAtSec} />
          {v.slash !== undefined && <WorldSlash sec={v.slash} cover={v.cover} />}
          <group position={[pillar.x, -pillar.z, pillar.y]}>
            <Monolith sec={sec} split={v.split} />
            <pointLight position={[-1.4, -1.2, 2.2]} color="#a45cff" intensity={40} distance={16} decay={1.6} />
          </group>
          <MonolithLink from={[pillar.x, -pillar.z, pillar.y + pillar.height]} to={[pillar.x, -pillar.z, groundY + 1.4]} sec={sec} strength={v.split ? 0 : 1} />
          <group position={[30.2, -118, 9]} rotation={[0, 0, Math.PI / 2]}>
            <group rotation={[Math.PI / 2, 0, 0]} scale={JIUHU.scale * foxBladeScale}>
              <InfinityBlade />
              <group position={[14, 0, 0]}><InfinityBlade blade={false} sheath runes={0} /></group>
            </group>
          </group>
        </ZUp>
      </CheckCanvas>
    </AbsoluteFill>
  );
};

export default picture;
