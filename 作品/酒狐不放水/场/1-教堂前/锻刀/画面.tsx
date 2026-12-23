// 5 锻刀（第 26～31 小节）：四个无尽锭落进拔刀剑锻造台，十八件部件拼成刀和鞘的样子，飞进星河一件件扣成无尽拔刀剑，落进酒狐手里。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { smoothstep } from '@engine/core/数学.ts';
import { handoverColor } from '../交料.ts';
import { ChurchFight } from '../场景.tsx';
import { ForgeTable } from './工具台.tsx';
import { Gathering } from './聚合.tsx';
import { Panels } from './面板.tsx';
import { backAt, detachAt, openAt, resultAt } from './时刻.ts';
import { Smithy } from './锻冶场.tsx';

const Forge: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: handoverColor }}>
    {/* 头一帧只有四个锭和约好的底色，锻冶场随后亮起来；界面一开压暗、虚掉 */}
    <AbsoluteFill style={{ opacity: smoothstep(openAt - 0.4, openAt - 0.05, t) * (1 - smoothstep(resultAt, detachAt - 0.02, t)), filter: `blur(${1.6 * smoothstep(openAt - 0.05, openAt + 0.2, t)}px) brightness(${1 - 0.5 * smoothstep(openAt - 0.05, openAt + 0.15, t)})` }}>
      <Smithy t={t} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 78% 78% at 50% 54%, transparent 52%, rgba(4,2,10,0.86) 100%)' }} />
    </AbsoluteFill>
    <ForgeTable t={t} />
  </AbsoluteFill>
);

export const BladeForge: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill>
    {t < detachAt ? <Forge t={t} /> : t < backAt ? <Gathering t={t} /> : <ChurchFight t={t} />}
    <Panels t={t} />
  </AbsoluteFill>
);
