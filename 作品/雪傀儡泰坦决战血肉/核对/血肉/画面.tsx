// 核对-血肉：每个视图摆一镜里的反派，看它和技能在成片光线里的样子。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { clamp01, linearstep, smoothstep } from '@engine/core/数学.ts';
import { battleMountain } from '../../地点/舞台表.ts';
import { beatAt } from '../../手书/节拍.ts';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import type { ShotClock } from '../../手书/镜头.ts';
import { closeEye, eyeCut } from '../../镜头/S11-一颗雪球/镜头.ts';
import { surge } from '../../镜头/S22a-过载/镜头.ts';
import { crownEye, FangCrown } from '../../血肉/獠牙冠.tsx';
import { AcidPool } from '../../血肉/酸液.tsx';
import { aimPath, coilPath, reachPath, Tentacle, whipPath } from '../../血肉/触手.tsx';
import { Beam } from '../../血肉/光束.tsx';
import { BoneSpikes } from '../../血肉/骨刺.tsx';
import { FleshWall } from '../../血肉/肉墙.tsx';
import { FleshWave } from '../../血肉/血浪.tsx';
import { beatSquash, sway } from '../../手书/摆动.ts';
import { eyeOpen } from '../../镜头/S08-睁眼/镜头.ts';
import { waveHit } from '../../镜头/S12-血浪/镜头.ts';
import { clashX } from '../../镜头/S20a-对撞/镜头.ts';
import { pressAt } from '../../镜头/S20b-光束/镜头.ts';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { Ink } from '../../手书/画布.tsx';
import { checkShots, realClock } from './镜头表.ts';
import { StandInMountain } from './替身山.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

/** 画面函数拿到的是那一镜在全片里的时钟 */
const view = (key: string, draw: (clock: ShotClock) => React.ReactNode): Record<string, ShotPicture> => ({ [key]: { content: ({ clock }) => draw(realClock(key, clock)) } });
const foot: [number, number, number] = [battleMountain.base[0], 0, battleMountain.base[2]];
/** 泰坦的替身：看缠住的是什么、谁大谁小 */
const Titan: React.FC<{ at?: [number, number, number]; yaw?: number; raise?: number }> = ({ at = [0, 0, 0], yaw = 60, raise = 20 }) => (
  <Ink id={5} weight={1} reach={8} unit={16}>
    <SnowGolem at={at} yaw={yaw} scale={25.6} pose={{ left: { raise, swing: 30 }, right: { raise: -20, swing: 10 } }} />
  </Ink>
);
/** 小主角的背影 */
const Hero: React.FC<{ film: number; arms?: number }> = ({ film, arms = -32 }) => (
  <Ink id={5} weight={1} reach={2}>
    <SnowGolem at={[0, 0, 0]} yaw={180} pose={{ roll: [sway(film) * 4, sway(film) * 3, sway(film, { delay: 0.05 }) * 2], squash: beatSquash(film), left: { raise: arms, swing: 0 }, right: { raise: arms, swing: 0 } }} />
  </Ink>
);
/** 山顶的獠牙冠：底面在山顶下 15 米，脸朝画面左前方（泰坦那边） */
const crownAt: [number, number, number] = [battleMountain.crown[0], 0, battleMountain.crown[2] - 15];

const pictures: Record<string, ShotPicture> = {
  ...view('转台', ({ film }) => <FangCrown film={film} />),
  ...view('技能台', ({ film }) => (
    <>
      <mesh position={[0, 20, -0.05]} receiveShadow>
        <planeGeometry args={[140, 90]} />
        <meshStandardMaterial color="#3a0f22" roughness={1} />
      </mesh>
      <AcidPool film={film} at={[-9, 0, 0]} radius={6.5} seed={2} />
      <AcidPool film={film} at={[3, -7, 0]} radius={2.6} seed={5} />
      {([[12, 14, 34, 0], [22, 24, 46, 0.5], [2, 30, 40, 0.25]] as const).map(([x, y, height, phase], i) => (
        <Tentacle key={i} film={film} ink={20 + i} seed={i + 5} radius={[2.4, 0.6]} cell={0.9} path={reachPath(film, [x, y, -2], { height, out: [-9, -3, 0], cell: 0.9, phase })} belly={[-1, -0.3, 0]} />
      ))}
    </>
  )),
  ...view('S08-睁眼', ({ film }) => (
    <>
      <Hero film={film} />
      <FleshWall film={film} at={[0, 30, 5]} eye={0.92} open={eyeOpen(film)} glow={2.4 - 1.4 * eyeOpen(film)} gaze={[0, -6]} pupil={1.5 - 0.8 * smoothstep(beatAt(8, 3), beatAt(8, 3) + 0.3, film)} />
    </>
  )),
  ...view('S09-血肉巨山', ({ film }) => (
    <>
      <StandInMountain at={[0, 200, 0]} />
      <FangCrown film={film} at={[0, 200, 145]} bow={6} gaze={[0, -14]} glow={1.3} />
      {([[-58, 176, 16, 62, 0], [64, 186, 12, 54, 1], [-30, 160, 40, 40, 1], [34, 164, 44, 44, 0]] as const).map(([x, y, z, high, flip], i) => (
        <Tentacle key={i} film={film} ink={20 + i} seed={i} radius={[4.6, 1]} cell={1.6} path={whipPath(film, [x, y, z], { length: high, cell: 1.6, lean: [Math.sign(x) * 0.3, -0.1, 0], swing: [0.34, 0, 0], phase: flip * 0.5 + i * 0.1 })} belly={[-Math.sign(x), 0, 0]} />
      ))}
    </>
  )),
  ...view('S11-一颗雪球', ({ film }) => {
    if (film < eyeCut) return null;
    const turn = smoothstep(beatAt(11, 3) - 0.09, beatAt(11, 3) + 0.03, film);
    return <FangCrown film={film} at={[closeEye[0], closeEye[1] - crownEye[1] - 4, closeEye[2] - crownEye[2]]} gaze={[-36 + 32 * turn, -14 + 4 * turn]} pupil={1.35 - 0.8 * turn} open={0.96 + 0.16 * turn} flare={8 * turn} />;
  }),
  ...view('S12-血浪', ({ film, sec }) => (
    <>
      <Hero film={film} arms={34} />
      <FleshWave film={film} at={[0, 58, -2]} width={150} height={44} progress={0.5 + 0.4 * linearstep(0, waveHit - (film - sec), sec) + 0.1 * smoothstep(waveHit - 0.12, waveHit, film)} />
    </>
  )),
  ...view('S18b-环冰', ({ film, sec }) => (
    <>
      <StandInMountain at={foot} />
      <Titan />
      {([[72, 2, -8, 58, 0], [100, -18, -8, 70, 0.6], [92, 50, -4, 62, 0.3], [128, 24, 0, 84, 0.8]] as const).map(([x, y, z, high, phase], i) => (
        <Tentacle key={i} film={film} ink={20 + i} seed={i + 3} radius={[6.4, 2]} cell={1.6} tip="acid" acid={10} path={aimPath(film, [x, y, z], [4, 0, 34], { height: high, cell: 1.6, phase, strike: 0.25 * linearstep(0.6, 1.2, sec) })} belly={[-1, 0, 0]} />
      ))}
    </>
  )),
  ...view('S19a-扎满', ({ film, sec }) => (
    <>
      <StandInMountain at={foot} />
      <FangCrown film={film} at={crownAt} yaw={-52} gaze={[-10, -12]} flare={8} />
      <BoneSpikes from={[battleMountain.crown[0] - 16, -38, 70]} to={[battleMountain.crown[0] - 50, -14, 76]} progress={clamp01(sec / 0.5)} size={54} lean={50} count={5} spread={12} />
    </>
  )),
  ...view('S19b-缠臂', ({ film, sec }) => {
    const ice = linearstep(0.05, 0.7, sec), crack = linearstep(0.66, 1.5, sec);
    return (
      <>
        <Titan yaw={20} raise={6} />
        <Tentacle film={film} ink={20} seed={11} radius={[3.6, 1.1]} cell={1.2} freeze={ice * 0.75} path={coilPath(film, [58, 6, 2], { from: [0, 0, 10], to: [0, 0, 24], radius: 9.4 }, { thick: 2.6, turns: 2.1, start: 20, cell: 1.2 })} belly={[-1, 0, 0]} />
        <Tentacle film={film} ink={21} seed={12} radius={[3, 0.9]} cell={1.1} freeze={ice} path={coilPath(film, [54, 24, 20], { from: [0, 0, 22], to: [0, 0, 33], radius: 8.2 }, { thick: 2.1, turns: 1.8, start: 60, cell: 1.1 })} belly={[-1, 0, 0]} />
        <Tentacle film={film} ink={22} seed={13} radius={[2.7, 0.8]} cell={1} freeze={ice * 1.1} shatter={crack} path={coilPath(film, [52, -14, 4], { from: [7, -2, 29], to: [21, -7, 30.5], radius: 1.4 }, { thick: 1.6, turns: 2.6, start: 250, cell: 1 })} belly={[-1, 0, 0]} />
      </>
    );
  }),
  ...view('S20a-对撞', ({ film, sec }) => <FleshWave film={film} at={[clashX + 40 - 3 * smoothstep(0, 0.1, sec) + 6 * smoothstep(beatAt(20, 2) - 0.05, beatAt(20, 2) + 0.08, film), 10, -4]} yaw={-90} width={120} height={62} progress={0.74} seed={3} />),
  ...view('S20b-光束', ({ film, sec }) => <><StandInMountain at={foot} /><FangCrown film={film} at={crownAt} yaw={-52} gaze={[-10, -8]} open={1.1} flare={10} /><Titan at={pressAt} yaw={70} raise={34} /><Beam film={film} from={[crownAt[0] - 11, -9, crownAt[2] + 15]} to={[pressAt[0] + 8, pressAt[1], pressAt[2] + 26]} width={6} power={clamp01(0.3 + sec / 0.3)} /></>),
  ...view('S22a-过载', ({ film, sec }) => <><StandInMountain at={foot} /><FangCrown film={film} at={crownAt} yaw={-34} split={0.35 + 0.4 * surge(film)} surge={surge(film)} open={1.12} pupil={0.5} fangsLost={linearstep(0.1, 1.3, sec) * 12} flare={6 + 14 * surge(film)} gaze={[-12, -4]} /></>),
  ...view('S22b-炸断', ({ film }) => <><StandInMountain at={foot} /><FangCrown film={film} at={crownAt} yaw={-52} split={0.6} ruin={1} ruinSide={1} open={0.85} fangsLost={14} gaze={[-8, -10]} glow={0.55} /></>),
  ...view('S23b-抱住', ({ film, sec }) => <><StandInMountain at={foot} /><FangCrown film={film} at={crownAt} yaw={-34} split={0.45} ruin={1} ruinSide={1} open={0.8} fangsLost={14} frost={linearstep(0.1, 1.2, sec)} frostFrom={[-0.8, -0.5, 0.3]} gaze={[-14, 0]} glow={0.45} /></>),
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
