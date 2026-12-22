// 核对-角色：每个视图的摆放。
import React from 'react';
import { definePicture, useSeg } from '@engine/段/段画面.tsx';
import { ShotReel, type ShotPicture } from '../../手书/放映.tsx';
import { SnowTitan } from '../../角色/雪傀儡泰坦.tsx';
import { titanIdle, titanRaise } from '../../角色/姿势.ts';
import { checkShots } from './镜头表.ts';
import seg from './段.ts';
import soundUrl from './声音地址.生成.ts';

const ice = '#7fe6ff';
const Floor: React.FC = () => (
  <mesh position={[0, 0, -0.5]} receiveShadow>
    <boxGeometry args={[400, 400, 1]} />
    <meshStandardMaterial color="#ffffff" />
  </mesh>
);
const lit = { left: { k: 1, color: ice }, right: { k: 1, color: ice }, mouth: { k: 0.7, color: ice } };
const stand = { at: [0, 0, 0] as [number, number, number], yaw: 0 };
const pictures: Record<string, ShotPicture> = {
  '试-正面': { content: ({ clock }) => (<><Floor /><SnowTitan at={stand.at} pose={titanIdle(clock.film, stand)} glow={lit} crumbs={{ film: clock.film }} /></>) },
  '试-夜': { content: ({ clock }) => (<><Floor /><SnowTitan at={stand.at} pose={titanRaise(clock.film, stand, 'left', 1)} glow={lit} crumbs={{ film: clock.film }} /></>) },
  '试-背': { content: ({ clock }) => (<><Floor /><SnowTitan at={stand.at} pose={titanRaise(clock.film, stand, 'left', 1)} glow={lit} /></>) },
  '试-头': { content: ({ clock }) => (<><Floor /><SnowTitan at={stand.at} pose={titanIdle(clock.film, stand)} glow={lit} /></>) },
};

export default definePicture(seg, soundUrl, () => {
  const { sec } = useSeg(seg);
  return <ShotReel width={seg.width} height={seg.height} film={sec} shots={checkShots} pictures={pictures} />;
});
