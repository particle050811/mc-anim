// 核对-血肉：每个视图摆一格分镜，看反派和技能在成片光线里的样子。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { linearstep, smoothstep } from '@engine/core/数学.ts';
import { FangCrown } from '../../血肉/獠牙冠.tsx';
import { checkShots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const pictures: Record<string, ShotPicture> = {
  '转台': { content: ({ clock }) => <FangCrown film={clock.film} /> },
  S11: {
    content: ({ clock }) => {
      const turn = smoothstep(1.2, 1.36, clock.sec);
      return <FangCrown film={clock.film} cords={false} gaze={[-34 + 44 * turn, -16 + 6 * turn]} pupil={1.3 - 0.75 * turn} />;
    },
  },
  S22a: {
    content: ({ clock }) => <FangCrown film={clock.film} split={0.75} surge={linearstep(0, 1.3, clock.sec)} open={1.12} glow={1.4} pupil={0.5} fangsLost={clock.sec * 9} flare={16} gaze={[-14, -8]} />,
  },
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
