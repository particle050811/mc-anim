// 贴地扩散环：Goety 的 CircleExplodeParticle（GroundCircleParticle 的子类，粒子定义 circle_explode.json 用 circle_explode1～8）。乙组砸地、爆炸的法术用。
// 平躺的方片，半边长 = 选项里的 size（格），满亮度，带颜色；寿命 30，每刻 age += speed + 1，贴图按 age 走；不动。
import React from 'react';
import type { Vec3 } from '../接口.ts';
import { GroundDecal } from './地面贴花.tsx';
import type { RgbColor } from './材质.ts';
import animFrames from '../../../粒子帧/goety/circle_explode.ts';

/** 出生刻 和 秒 × 20 同一个钟；加速 = 选项里的 speed（0 时 30 刻放完，1 时 15 刻） */
export const RingBurst: React.FC<{ 位: Vec3; spawnTick: number; sec: number; size: number; 颜色: RgbColor; accel?: number }> = ({ 位: pos, spawnTick, sec: sec, size: size, 颜色: ringColor, accel = 0 }) => {
  const ageTick = Math.floor(sec * 20 - spawnTick);
  if (ageTick < 0) return null;
  const age = ageTick * (accel + 1);
  if (age >= 30) return null;
  return <GroundDecal 位={pos} image={animFrames[Math.min(7, Math.floor((age * 8) / 30))]!} radius={size} 色={ringColor} lift={0.05} />;
};
