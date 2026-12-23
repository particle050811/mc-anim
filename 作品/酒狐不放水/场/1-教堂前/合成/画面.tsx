// 4 合成（第 20～26 小节）：酒狐掏出终端下单，按下「开始」以后一镜到底变成 2D 的合成流程，最后 44 颗无尽催化剂并成 4 个无尽锭。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { handoverColor } from '../交料.ts';
import { ChurchFight, page } from '../场景.tsx';
import { paintJourney } from './一镜.ts';
import { flatBeat, slowed } from './时刻.ts';
import { flowAtlas } from './贴图.ts';
import { FlowCanvas } from './画布.tsx';
import { CraftingTerminal } from './终端.tsx';
import { pressed } from './种田.ts';

/** 按下「开始」以后，三维的画面被上下两块板夹住，压到只剩一条线 */
const World: React.FC<{ t: number; u: number }> = ({ t, u }) => {
  const { top, bottom } = u > -1 ? pressed(u) : { top: 0, bottom: page.height };
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translateY(${top}px) scaleY(${(bottom - top) / page.height})` }}>
      <ChurchFight t={slowed(t)} />
      <CraftingTerminal t={t} width={page.width} height={page.height} />
    </AbsoluteFill>
  );
};

export const Synthesis: React.FC<{ t: number }> = ({ t }) => {
  const u = flatBeat(t);
  return (
    <AbsoluteFill style={{ background: handoverColor }}>
      {u < 0 && <World t={t} u={u} />}
      {u > -1 && <FlowCanvas atlas={flowAtlas()} paint={(g) => paintJourney(g, u)} />}
    </AbsoluteFill>
  );
};
