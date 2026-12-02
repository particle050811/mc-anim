// 命中火花 `HitSparks`：一串火花（命中火花状态.ts 的 HitSpark）这一秒的亮核、光晕、亮线，用 光片.tsx 一次画完。放在场景那层（场景坐标）。
import React from 'react';
import { GlowQuads } from './光片.tsx';
import { hitSparksGlows, type HitSpark } from './命中火花状态.ts';

export const HitSparks: React.FC<{ sparks: readonly HitSpark[]; sec: number }> = ({ sparks, sec }) => <GlowQuads items={hitSparksGlows(sparks, sec)} />;
