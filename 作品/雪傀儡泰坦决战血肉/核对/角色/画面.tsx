// 核对-角色：演员（演员.tsx，能原样搬进成片）加替身布景（布景.tsx）。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { Hearts, heartSpot } from '../../角色/红心.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { actors } from './演员.tsx';
import { sets } from './布景.tsx';
import { checkShots, filmAt } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = Object.fromEntries(
  Object.entries(actors).map(([key, Actor]) => {
    const Stage = sets[key]!;
    return [key, { content: (props) => <><Stage {...props} /><Actor {...props} /></> } satisfies ShotPicture];
  }),
);
// S13 旁边那半颗心
pictures['S13-裂缝']!.overlay = ({ clock, frame }) => {
  const spot = heartSpot(frame.cam, [-0.75, -0.1, 1.72], seg);
  return <Hearts film={clock.film} hearts={[{ fill: 'half' }]} at={spot.at} pixel={(spot.scale * 0.42) / 9} blink={0.8} tilt={-8} />;
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={filmAt(sec)} shots={checkShots} pictures={pictures} />;
});
