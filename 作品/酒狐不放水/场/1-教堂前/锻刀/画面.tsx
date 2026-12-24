// 5 锻刀（第 26～31 小节）：四个无尽锭落进神匠锻铸之砧，二十二件部件排成一把插在鞘里的刀，飞进星河扣成无尽拔刀剑，连着鞘落进酒狐手里。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { smoothstep } from '@engine/core/数学.ts';
import { handoverColor } from '../交料.ts';
import { ChurchFight } from '../场景.tsx';
import { ForgeTable } from './工具台.tsx';
import { Gathering } from './聚合.tsx';
import { spectrum } from './彩虹.ts';
import { Panels } from './面板.tsx';
import { backAt, detachAt, handoverAt, openAt, resultAt, wipeSec } from './时刻.ts';
import { Smithy } from './锻冶场.tsx';

const Forge: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: handoverColor }}>
    {/* 头一帧只有四个锭和约好的底色，锻冶场随后亮起来；界面一开压暗、虚掉 */}
    <AbsoluteFill style={{ opacity: smoothstep(handoverAt + 0.01, handoverAt + 0.2, t) * (1 - smoothstep(resultAt, detachAt - 0.02, t)), filter: `blur(${1.6 * smoothstep(openAt - 0.05, openAt + 0.2, t)}px) brightness(${1 - 0.5 * smoothstep(openAt - 0.05, openAt + 0.15, t)})` }}>
      <Smithy t={t} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 78% 78% at 50% 54%, transparent 52%, rgba(4,2,10,0.86) 100%)' }} />
    </AbsoluteFill>
    <ForgeTable t={t} />
  </AbsoluteFill>
);

/** 从刀心荡开的一圈彩虹：圈外还是星空，圈里已经是教堂前 */
const Wipe: React.FC<{ t: number }> = ({ t }) => {
  const k = (t - backAt) / wipeSec, r = 40 + 760 * k ** 1.25, hole = `radial-gradient(circle at 50% 50%, transparent ${r - 6}px, #000 ${r + 10}px)`;
  const band = [0.02, 0.18, 0.36, 0.54, 0.72, 0.9].map((x, i) => `rgba(${spectrum(x, 235).map((c) => Math.round(Math.min(255, c))).join(',')},${0.85 - 0.1 * i}) ${r + 14 + i * 15}px`).join(', ');
  return (
    <>
      <AbsoluteFill style={{ maskImage: hole, WebkitMaskImage: hole }}><Gathering t={t} /></AbsoluteFill>
      <AbsoluteFill style={{ mixBlendMode: 'screen', background: `radial-gradient(circle at 50% 50%, transparent ${r - 26}px, rgba(150,215,255,0.35) ${r - 6}px, #fff ${r + 2}px, ${band}, transparent ${r + 112}px)` }} />
    </>
  );
};

export const BladeForge: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill>
    {t < detachAt ? <Forge t={t} /> : t < backAt ? <Gathering t={t} /> : <ChurchFight t={t} />}
    {t >= backAt && t < backAt + wipeSec && <Wipe t={t} />}
    <Panels t={t} />
  </AbsoluteFill>
);
