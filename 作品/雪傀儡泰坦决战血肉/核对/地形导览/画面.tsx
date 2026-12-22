// 核对-地形导览：每个舞台站一只雪傀儡比大小（决战放大到泰坦），左上角写舞台名。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { CheckLabel, useCheckView } from '@engine/段/核对画面.tsx';
import { useCurrentSec } from '@engine/段/时间.tsx';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { Ink } from '../../手书/画布.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { shots, spots } from './镜头表.ts';
import seg from './段.ts';

const pictures = Object.fromEntries(
  spots.map(({ golem }, i): [string, ShotPicture] => [
    shots[i]!.key,
    golem ? { content: () => <Ink id={5} weight={1} reach={golem.scale > 1 ? 8 : 2}><SnowGolem {...golem} /></Ink> } : {},
  ]),
);

const picture: React.FC = () => {
  const spot = useCheckView(spots);
  return (
    <AbsoluteFill>
      <ShotReel width={seg.width} height={seg.height} film={useCurrentSec()} shots={shots} pictures={pictures} />
      <CheckLabel title={spot.stage} note={spot.note} />
    </AbsoluteFill>
  );
};
export default picture;
