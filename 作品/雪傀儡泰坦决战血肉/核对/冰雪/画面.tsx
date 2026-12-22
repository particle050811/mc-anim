// 核对-冰雪 的画面：每个视图摆好替身，再挂 冰雪/ 的组件。组件都用舞台坐标（决战：泰坦在原点，巨山在 +x），时钟换成成片的。
import React from 'react';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { battleMountain } from '../../地点/舞台表.ts';
import { ShotReel, type SceneProps, type ShotPicture } from '../../手书/放映.tsx';
import { beatSec } from '../../手书/节拍.ts';
import { IceRing } from '../../冰雪/冰锥.tsx';
import { checkShots, filmClock } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Ground, Mountain, Spruces, Titan } from './替身.tsx';

const grove: [number, number][] = [[-52, 6], [-58, -14], [-44, 22], [22, -22], [30, 4], [48, 30], [14, 46], [62, -6], [-70, 40], [70, 62], [36, 74], [-20, 70]];
const [mx, my] = battleMountain.base;

/** 战场：地面、云杉、右边的巨山 */
const Field: React.FC<{ film: number; mountain?: boolean }> = ({ film, mountain = true }) => (
  <>
    <Ground flesh={0.55} />
    <Spruces places={grove} />
    {mountain && <Mountain at={[mx, my, -8]} film={film} />}
  </>
);

const views: Record<string, React.FC<SceneProps>> = {
  'S18a-对峙': ({ clock }) => (
    <>
      <Field film={clock.film} />
      <Titan yaw={90} film={clock.film} />
    </>
  ),
  'S18b-环冰': ({ clock }) => (
    <>
      <Field film={clock.film} />
      <Titan yaw={70} film={clock.film} />
      <IceRing center={[-4, 0, 30]} aim={[mx, 0, 96]} film={clock.film} radius={33} pull={easeOutCubic(clamp01((clock.sec - beatSec) / 0.16))} />
    </>
  ),
};
const waiting: React.FC<SceneProps> = ({ clock }) => <Field film={clock.film} />;
const pictures: Record<string, ShotPicture> = Object.fromEntries(
  checkShots.map(({ key }) => {
    const View = views[key] ?? waiting;
    return [key, { content: ({ clock, frame }: SceneProps) => <View clock={filmClock(key, clock)} frame={frame} /> }];
  }),
);

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
