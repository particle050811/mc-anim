// 4 合成（第 20～26 小节）：酒狐掏出终端下单，按下「开始」以后一镜到底变成 2D 的合成流程，最后 44 颗无尽催化剂并成 4 个无尽锭。给歌里的秒，画这一刻。
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { ChurchFight, page } from '../场景.tsx';
import { flattenAt } from './时刻.ts';
import { CraftingTerminal } from './终端.tsx';

export const Synthesis: React.FC<{ t: number }> = ({ t }) =>
  t < flattenAt ? (
    <AbsoluteFill><ChurchFight t={t} /><CraftingTerminal t={t} width={page.width} height={page.height} /></AbsoluteFill>
  ) : (
    <AbsoluteFill style={{ background: '#120a24' }} />
  );
