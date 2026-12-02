// 古城借刀踩点的画面：古城4x 画布（夜视光、满视距），视图给的点上站一个李樱当比例尺，左上角写视图名。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { checkAspect } from '@engine/段/核对段.ts';
import { CheckLabel, useCheckView } from '@engine/段/核对画面.tsx';
import { AncientCity4xCanvas, LiYingWithBlade } from '../../篇/古城寻卷/古城戏台/古城画面.tsx';
import { standAt } from '../../篇/古城寻卷/古城戏台/古城戏.ts';
import { views } from './视图.ts';

const picture: React.FC = () => {
  const v = useCheckView(views);
  return (
    <AbsoluteFill>
      <AncientCity4xCanvas cam={v.cam} width={checkAspect.width} height={checkAspect.height} segment="6-4-1">
        {v.figure && <LiYingWithBlade pose={standAt(v.figure, 0)} />}
      </AncientCity4xCanvas>
      <CheckLabel title={v.name} note={v.note} />
    </AbsoluteFill>
  );
};

export default picture;
