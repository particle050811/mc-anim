// 开头第一镜酒狐几版的核对画面。第一镜照 场/1-教堂前/场景.tsx 的天、场地、教堂、花瓣和灯画，只是酒狐、机位、灯换成那一版的；切进教堂以后就是正片那一场。
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { canvasDpr } from '@engine/core/渲染级别.ts';
import type { Cam } from '@engine/core/机位.ts';
import { placeCamera } from '@engine/core/three换算.ts';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { PinkChurch } from '@库/地点/粉色教堂.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { ChurchLamps } from '../../地点/教堂外/教堂灯.tsx';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { GateTrees } from '../../地点/教堂外/院口樱花.tsx';
import { FightingFox } from '../../角色/酒狐.tsx';
import { withInertia } from '../../角色/酒狐惯性.ts';
import { flickEars } from '../../角色/酒狐耳朵.ts';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import { faceTrack } from '../../角色/酒狐表情.ts';
import { foxTrack } from '../../角色/酒狐姿势.ts';
import { moodAt } from '../../场/1-教堂前/光色.ts';
import { apollyonAt, hairWindAt, windAt } from '../../场/1-教堂前/全场.ts';
import { ChurchFight, page } from '../../场/1-教堂前/场景.tsx';
import { opening } from '../../场/1-教堂前/戏/开头.ts';
import { rainFor } from '../../场/1-教堂前/戏/开头-画面.tsx';
import { laneOf } from '../../场/1-教堂前/戏/开头-酒狐-共用.ts';
import { withTake } from '../../场/1-教堂前/戏/开头-酒狐.ts';
import { cue } from '../../场/1-教堂前/戏/开头-走位.ts';
import { aspect, chest } from '../../场/1-教堂前/戏/小工具.ts';
import { PetalField } from '../../特效/花瓣.tsx';
import { DoorLane } from '../../特效/门光.tsx';
import { PetalRain } from '../../特效/花瓣雨.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { placed, takes } from './视图.ts';

/** 各版的人：同 全场.ts 的 foxStateAt。每版只造一次，foxFlow 认得出是同一个她 */
const stages = takes.map((take) => {
  const fox = withTake(take, opening.fox);
  return { take, stateAt: withInertia(fox.at, fox.yaw!, foxTrack(fox.poses), { cuts: fox.cuts }), faceAt: faceTrack(fox.faces!), rain: rainFor(take) };
});

const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  const { camera, gl } = useThree();
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = fieldExposure;
  gl.localClippingEnabled = true;
  placeCamera(camera as THREE.PerspectiveCamera, rig, aspect, { near: 0.05, far: 4000 });
  return null;
};

const FirstShot: React.FC<{ t: number; stage: (typeof stages)[number] }> = ({ t, stage: { take, stateAt, faceAt, rain } }) => {
  const rig = take.cam(t), mood = moodAt(t), s = stateAt(t), her = apollyonAt(t), lane = laneOf(take, t);
  return (
    <ThreeCanvas width={page.width} height={page.height} shadows="percentage" gl={{ antialias: true, logarithmicDepthBuffer: true }} dpr={canvasDpr(1)}>
      <FieldSky {...mood} sec={t} />
      <Rig rig={rig} />
      <ScreenAo />
      <NightfallBloom drawsScene={false} />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <ChurchField /><PinkChurch hide={doorHide} /><ChurchLamps /><GateTrees />
        {lane && <DoorLane light={lane} />}
        <PetalField sec={t} gusts={[]} wind={windAt} runs={(ago) => [take.at(t - ago), apollyonAt(t - ago)]} marks={[]} adrift={0.12} keepClear={[{ at: chest(s.loc, 1.55), radius: 0.36 }, { at: chest(s.loc, 1.1), radius: 0.34 }]} />
        <PetalRain plan={rain} sec={t} near={[0.8, 1.7]} />
        <FightingFox loc={s.loc} yaw={s.yaw} pose={s.pose} {...take.gear(t)} face={faceAt(t)} flow={flickEars(foxFlow(stateAt, t, take.wind ?? hairWindAt), take.earFlicks ?? [], t)} tail={t * 1.4} />
        <ActorLights {...mood} rig={rig} actors={[{ at: s.loc, front: take.front(t) }, { at: her, black: true }]} />
        <FxLightPool lights={take.lights(t)} />
      </group>
    </ThreeCanvas>
  );
};
/** 同 场景.tsx：正门的门扇收起来 */
const doorHide = [[41.9, -75.1, 9.05, 45.1, -73.9, 12.2]];

const Picture: React.FC = () => {
  const { i, t } = placed(useSeg(seg).sceneSec);
  return <AbsoluteFill>{t < cue.hall - 1e-6 ? <FirstShot key={i} t={t} stage={stages[i]!} /> : <ChurchFight t={t} />}</AbsoluteFill>;
};
export default definePicture(seg, soundUrl, Picture);
