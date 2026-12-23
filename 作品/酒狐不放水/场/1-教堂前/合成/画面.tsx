// 4 合成（第 20～26 小节）：酒狐掏出终端下单，按下「开始」以后一镜到底变成 2D 的合成流程，最后 44 颗无尽催化剂并成 4 个无尽锭。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { handoverColor } from '../交料.ts';
import { ChurchFight, page } from '../场景.tsx';
import { paintJourney } from './一镜.ts';
import { flatBeat, slowed, terminal } from './时刻.ts';
import { flowAtlas } from './贴图.ts';
import { FlowCanvas } from './画布.tsx';
import { CraftingTerminal, heroSpot } from './终端.tsx';
import { pressed } from './种田.ts';

/** 按下「开始」以后，画面一格一格变粗：几拍起、一颗粒几个页面像素 */
const grains = [[-0.86, 3], [-0.7, 5], [-0.54, 7], [-0.38, 10], [-0.2, 14]] as const;
/** 按下「开始」以后，三维的画面先变成一颗颗大像素，再被上下两块板夹住，压到只剩一条线 */
const World: React.FC<{ t: number; u: number }> = ({ t, u }) => {
  const { top, bottom } = u > -1 ? pressed(u) : { top: 0, bottom: page.height }, grain = grains.filter(([from]) => u >= from).at(-1)?.[1];
  return (
    <AbsoluteFill className={grain ? 'grainy' : undefined} style={{ transformOrigin: '0 0', transform: `translateY(${top}px) scaleY(${(bottom - top) / page.height})` }}>
      <style>{'.grainy canvas { image-rendering: pixelated; }'}</style>
      <ChurchFight t={slowed(t)} dpr={grain ? 1 / grain : undefined} />
      <CraftingTerminal t={t} />
    </AbsoluteFill>
  );
};

export const Synthesis: React.FC<{ t: number }> = ({ t }) => {
  const u = flatBeat(t);
  return (
    <AbsoluteFill style={{ background: handoverColor }}>
      {u < 0 && <World t={t} u={u} />}
      {u > -1 && <FlowCanvas atlas={flowAtlas()} paint={(g) => paintJourney(g, u, heroSpot(terminal.start))} />}
    </AbsoluteFill>
  );
};
