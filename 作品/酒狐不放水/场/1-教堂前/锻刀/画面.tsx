// 5 锻刀（第 26～31 小节）：匠魂的工具台上把无尽拔刀剑一件件摆进格子、聚成一把，刀落进酒狐手里。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { ChurchFight } from '../场景.tsx';
import { backAt } from './时刻.ts';

export const BladeForge: React.FC<{ t: number }> = ({ t }) => (t < backAt ? <AbsoluteFill style={{ background: '#03010a' }} /> : <ChurchFight t={t} />);
