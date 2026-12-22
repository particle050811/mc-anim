// 核对-画风：三个视图里都是同一只雪傀儡，看着色在白天、红光、暴雪里各成什么样。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { Ink } from '../../手书/画布.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { beatSquash, sway } from '../../手书/摆动.ts';
import { checkShots, spot, titanAt } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  '漫行': {
    content: ({ clock }) => {
      const a = sway(clock.film), h = sway(clock.film, { delay: 0.05 });
      return (
        <Ink id={5} weight={1} reach={2}>
          <SnowGolem at={[spot[0] + clock.k * 2, spot[1], spot[2]]} yaw={90} pose={{ pitch: [3 + a * 3, a * 2, h * 2], squash: beatSquash(clock.film), left: { raise: -38, swing: 24 * a }, right: { raise: -38, swing: -24 * a } }} />
        </Ink>
      );
    },
  },
  '对峙': {
    content: ({ clock }) => {
      const a = sway(clock.film), h = sway(clock.film, { delay: 0.05 });
      return (
        <Ink id={5} weight={1} reach={2}>
          <SnowGolem at={spot} yaw={180} pose={{ roll: [a * 4, a * 3, h * 2], squash: beatSquash(clock.film) }} />
        </Ink>
      );
    },
  },
  '暴雪': {
    content: ({ clock }) => {
      const a = sway(clock.film);
      return (
        <Ink id={5} weight={1} reach={8} unit={16}>
          <SnowGolem at={titanAt} yaw={-14} scale={25.6} pose={{ roll: [a * 3, a * 2, a * 2], pitch: [-3, -2, 6], left: { raise: 30, swing: 10 }, right: { raise: -20, swing: 10 } }} />
        </Ink>
      );
    },
  },
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
