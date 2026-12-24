// 抽刀核对的画面：正片的天、场地、教堂、花瓣和灯，画法照 场/1-教堂前/场景.tsx，只是全场换成抽刀这一段。
import { useThree } from '@react-three/fiber';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckCanvas, ZUp } from '@engine/段/核对画面.tsx';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { placeCamera } from '@engine/core/three换算.ts';
import type { Cam } from '@engine/core/机位.ts';
import { ScreenAo } from '@engine/voxel/屏幕AO.tsx';
import { PinkChurch } from '@库/地点/粉色教堂.tsx';
import { FxLightPool } from '@库/特效/动态光.tsx';
import { GlowQuads } from '@库/特效/光片.tsx';
import { NightfallBloom } from '@库/特效/夜幕刀光/泛光.tsx';
import { ShockDistortion } from '@库/特效/冲击扭曲.tsx';
import { shakeCam } from '@库/特效/震屏.ts';
import { ChurchLamps } from '../../地点/教堂外/教堂灯.tsx';
import { ActorLights, FieldSky, fieldExposure } from '../../地点/教堂外/天光.tsx';
import { ChurchField } from '../../地点/教堂外/战场景.tsx';
import { bladeSpark, sparkLights } from '../../场/1-教堂前/刀上电.ts';
import { moodAt } from '../../场/1-教堂前/光色.ts';
import { dualPoses } from '../../场/1-教堂前/戏/双刀-招式.ts';
import { DrawExtra } from '../../场/1-教堂前/戏/双刀-抽刀-画面.tsx';
import { aspect, blue, cam, purple } from '../../场/1-教堂前/戏/小工具.ts';
import { FightingFox, foxBladeAt } from '../../角色/酒狐.tsx';
import { withInertia } from '../../角色/酒狐惯性.ts';
import { foxFlow } from '../../角色/酒狐飘动.ts';
import { faceTrack } from '../../角色/酒狐表情.ts';
import { foxTrack } from '../../角色/酒狐姿势.ts';
import { StreamRibbons } from '../../特效/流光.tsx';
import { PetalField } from '../../特效/花瓣.tsx';
import { dashStrands } from '../../特效/斩光.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { scene } from './视图.ts';

const { act, when } = scene, { fox } = act;
/** 这一段到起冲为止，后面接双刀那边的平飞 */
const poses = foxTrack([...fox.poses, { t: when.dash + 0.08, pose: dualPoses.glide, ease: 'out' }]);
const stateAt = withInertia(fox.at, fox.yaw!, poses, { amount: fox.inertia, leftArm: (a) => (fox.gear(a).hold === 'R' ? 1 : 0) });
const faceAt = faceTrack(fox.faces!), windAt = act.wind!;

const Rig: React.FC<{ rig: Cam }> = ({ rig }) => {
  const { camera, gl } = useThree();
  gl.toneMappingExposure = fieldExposure;
  gl.localClippingEnabled = true;
  placeCamera(camera as Parameters<typeof placeCamera>[0], rig, aspect, { near: 0.05, far: 4000 });
  return null;
};

/** 冲出去以后归下一段的镜头管，这里从侧面跟着看那两缕光 */
const beside = (t: number): Cam => { const p = fox.at(t), [side, back] = [scene.way([-3.4, 0, 1.3]), scene.way([0, -1.6, 0.9])]; return cam([p[0] + side[0], p[1] + side[1], p[2] + side[2]], [p[0] + back[0], p[1] + back[1], p[2] + back[2]], 50); };
const Picture: React.FC = () => {
  const t = useSeg(seg).sceneSec, rig = t < when.dash ? shakeCam(act.shots.at(-1)!.cam(t), t, act.impacts ?? []) : beside(t);
  const base = moodAt(t), mood = { ...base, dim: base.dim + scene.hush(t) }, s = stateAt(t), gear = fox.gear(t), electric = scene.spark(t);
  const blades = electric > 0 ? (['R', 'L'] as const).map((h) => ({ ...foxBladeAt(s.loc, s.yaw, s.pose, h), color: h === 'R' ? purple : blue })) : [];
  const ribbons = [...act.ribbons!(t), ...blades.flatMap((e) => bladeSpark(e.root, e.tip, t, e.color, electric)), ...(t > when.dash ? dashStrands({ at: fox.at, cuts: [when.dash] }, t) : [])];
  return (
    <AbsoluteFill>
      <CheckCanvas width={checkAspect.width} height={checkAspect.height} shadows="percentage" gl={{ logarithmicDepthBuffer: true }}>
        <FieldSky {...mood} sec={t} />
        <Rig rig={rig} />
        <ScreenAo />
        <NightfallBloom drawsScene={false} />
        <ShockDistortion sec={t} shocks={act.shocks ?? []} drawsScene={false} />
        <ZUp>
          <ChurchField /><PinkChurch /><ChurchLamps />
          <PetalField sec={t} gusts={act.gusts ?? []} wind={windAt} runs={(ago) => [fox.at(t - ago)]} marks={act.marks} />
          <FightingFox loc={s.loc} yaw={s.yaw} pose={s.pose} {...gear} face={faceAt(t)} flow={foxFlow(stateAt, t, windAt)} tail={t * 1.4} />
          <ActorLights {...mood} rig={rig} actors={[{ at: s.loc }]} />
          <DrawExtra t={t} scene={scene} stateAt={stateAt} />
          <StreamRibbons items={ribbons} sec={t} />
          <GlowQuads items={act.glows!(t)} />
          <FxLightPool lights={[...act.lights!(t), ...blades.flatMap((e) => sparkLights(e.root, e.tip, t, e.color, electric))]} />
        </ZUp>
      </CheckCanvas>
    </AbsoluteFill>
  );
};

export default definePicture(seg, soundUrl, Picture);
