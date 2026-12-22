// 核对-冰雪 的画面：每个视图摆好替身，再挂 冰雪/ 的组件。
import React from 'react';
import { clamp01, easeOutCubic } from '@engine/core/数学.ts';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { beatSec } from '../../手书/节拍.ts';
import { IceRing } from '../../冰雪/冰锥.tsx';
import { checkShots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { Ground, Mountain, Spruces, Titan } from './替身.tsx';

const grove: [number, number][] = [[-52, 6], [-58, -14], [-44, 22], [22, -22], [30, 4], [48, 30], [14, 46], [62, -6], [-70, 40], [70, 62], [36, 74], [-20, 70]];

const pictures: Record<string, ShotPicture> = {
  S18a: {
    content: ({ clock }) => (
      <>
        <Ground flesh={0.55} />
        <Spruces places={grove} />
        <Titan at={[-30, -4, 0]} yaw={152} film={clock.film} />
        <Mountain at={[75, 195, 0]} film={clock.film} />
      </>
    ),
  },
  S18b: {
    content: ({ clock }) => (
      <>
        <Ground flesh={0.55} />
        <Spruces places={grove} />
        <Titan yaw={100} film={clock.film} />
        <IceRing center={[-4, 0, 30]} aim={[230, 40, 70]} film={clock.film} radius={33} count={15} pull={easeOutCubic(clamp01((clock.sec - beatSec) / 0.16))} />
        <Mountain at={[230, 60, 0]} film={clock.film} />
      </>
    ),
  },
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
