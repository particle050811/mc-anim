// 核对-生物：每个视图是一镜的敌人或小景，主角用现成的雪傀儡站位。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import type { V3 } from '@engine/core/坐标.ts';
import { SnowGolem } from '../../角色/雪傀儡.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { beatAt } from '../../手书/节拍.ts';
import { beatSquash, sway } from '../../手书/摆动.ts';
import { Ink } from '../../手书/画布.tsx';
import { BlobLine, HerdLine, VictimLine } from '../../生物/布景/敌阵.tsx';
import { DeepScene, RotScene, StainScene } from '../../生物/布景/漫行.tsx';
import { crevicePose, CreviceSet } from '../../生物/布景/地缝.tsx';
import { EatingSet } from '../../生物/布景/南瓜嘴边.tsx';
import { FruitPatch } from '../../生物/布景/残雪.tsx';
import type { Footprint } from '../../生物/血肉植被.tsx';
import { innerGlow } from '../../镜头/S15-吃下/镜头.ts';
import { walkX } from '../../镜头/漫行机位.ts';
import { StandoffGround, standoffGround, WalkGround, walkGround } from './小景.tsx';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';
import { viewAt } from './镜头表.ts';

const HeroBack: React.FC<{ film: number; at?: V3 }> = ({ film, at = [0, 0, 0] }) => {
  const a = sway(film), h = sway(film, { delay: 0.06 });
  return (
    <Ink id={5} weight={1} reach={2}>
      <SnowGolem at={at} yaw={180} pose={{ roll: [a * 4, a * 3, h * 2], squash: beatSquash(film), left: { raise: -38 + a * 8, swing: 0 }, right: { raise: -38 - a * 8, swing: 0 } }} />
    </Ink>
  );
};

const HeroSide: React.FC<{ film: number; x: number }> = ({ film, x }) => {
  const a = sway(film), h = sway(film, { delay: 0.05 });
  return (
    <Ink id={5} weight={1} reach={2}>
      <SnowGolem at={[x, 0, 0]} yaw={90} pose={{ pitch: [3 + a * 3, a * 2, h * 2], squash: beatSquash(film), left: { raise: -38, swing: 24 * a }, right: { raise: -38, swing: -24 * a } }} />
    </Ink>
  );
};
/** 走过的脚印：一拍一个，从镜头开始前 7 步就有 */
const printsOf = (bar: number): Footprint[] => Array.from({ length: 12 }, (_, i) => ({ x: (i - 7) * 0.42 - 0.05, y: i % 2 ? 0.1 : -0.1, at: beatAt(bar, i - 6) }));
const rotPrints = printsOf(3);

const pictures: Record<string, ShotPicture> = {
  '随拍-肉畜': { content: ({ clock }) => <><StandoffGround /><HerdLine film={clock.film} ground={standoffGround} /></> },
  'S02-初染': {
    content: ({ clock, frame }) => {
      const x = walkX(clock, beatAt(2));
      return <><WalkGround kind="snow" /><HeroSide film={clock.film} x={x} /><StainScene film={clock.film} frame={frame} heroX={x} ground={walkGround} /></>;
    },
  },
  'S03-侵蚀': {
    content: ({ clock, frame }) => {
      const x = walkX(clock, beatAt(3));
      return <><WalkGround kind="rot" /><HeroSide film={clock.film} x={x} /><RotScene film={clock.film} frame={frame} heroX={x} ground={walkGround} prints={rotPrints} /></>;
    },
  },
  'S04-深处': {
    content: ({ clock, frame }) => {
      const x = walkX(clock, beatAt(4));
      return <><WalkGround kind="flesh" /><HeroSide film={clock.film} x={x} /><DeepScene film={clock.film} frame={frame} heroX={x} ground={walkGround} /></>;
    },
  },
  'S05-肉畜': { content: ({ clock }) => <><StandoffGround /><HeroBack film={clock.film} /><HerdLine film={clock.film} ground={standoffGround} /></> },
  'S06-肉块': { content: ({ clock }) => <><StandoffGround /><HeroBack film={clock.film} /><BlobLine film={clock.film} ground={standoffGround} openAt={beatAt(6, 3)} /></> },
  'S07-同类': { content: ({ clock }) => <><StandoffGround /><HeroBack film={clock.film} /><VictimLine film={clock.film} ground={standoffGround} /></> },
  'S13-裂缝': {
    content: ({ clock, frame }) => {
      const fallen = crevicePose(clock.film, beatAt(13, 3));
      return <><CreviceSet film={clock.film} frame={frame} /><Ink id={5} weight={1} reach={2}><SnowGolem {...fallen} /></Ink></>;
    },
  },
  'S14-双果': { content: ({ clock }) => <FruitPatch film={clock.film} start={beatAt(14)} /> },
  'S15-吃下': { content: ({ clock }) => <EatingSet film={clock.film} first={beatAt(15, 1)} second={beatAt(15, 3)} glow={innerGlow(clock.film)} /> },
  '亮相-肉块': { content: ({ clock }) => <><StandoffGround /><BlobLine film={clock.film} ground={standoffGround} openAt={beatAt(6, 3)} /></> },
  '亮相-同类': { content: ({ clock }) => <><StandoffGround /><VictimLine film={clock.film} ground={standoffGround} /></> },
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  const { shot, film } = viewAt(sec);
  return <ShotReel width={seg.width} height={seg.height} film={film} shots={[shot]} pictures={pictures} />;
});
