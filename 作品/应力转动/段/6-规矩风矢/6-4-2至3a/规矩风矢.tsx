// 6-4-2至3a 规矩风矢：6-4-2 规矩接 6-4-3a 风矢，一个不切的镜头合成一段，两截怎么拼见 时间线.ts。
// 声音照本段 段.ts 的 cue 放（definePicture 自动挂；6-4-2 的声音不在接缝上截断，响到放完），不再挂 6-4-2/声音.tsx、6-4-3/声音.tsx。
// 拾取的箱子界面（6-4-2/编排.ts 的「拾取」）跨过接缝，叠在两截上面，切黄叛（6-4-3a 的 A2）起不画。
import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { useCurrentSec } from '@engine/段/时间.tsx';
import * as K642 from '../6-4-2/编排.ts';
import { RulesView } from '../6-4-2/规矩.tsx';
import { DeflectView } from '../../../场/6-古城/6-4-3/画面.tsx';
import { camera as camera643 } from '../../../场/6-古城/6-4-3/编排.ts';
import { segTable, secFractional, cuts } from '../../../场/6-古城/6-4-3/时间线.ts';
import { ChestScreen, chestWindowOverLid } from '@库/界面/箱子界面.tsx';
import { G4 } from '../../../地点/古城4x/古城4x.tsx';
import { CHEST } from '@库/物品/箱子.tsx';
import { chestArchery } from '../../../地点/古城4x/布局.ts';
import { partStartSec } from './时间线.ts';

// 箱盖开满竖起来的上沿，窗口下沿贴在这（同 7-2-2至3/画面.tsx）
const lidTop = G4(chestArchery.block[0] + 0.5, chestArchery.block[1] + CHEST.lidOpenRimHeight, chestArchery.block[2] + 0.5);
// 箱盖中点落在窗口宽度的这个比例处：机位在箱子南边，他站在画面正中、翻开的箱盖在他右下，窗口整个放到箱盖右上让开他（出了画面往里收，贴着右边）
const WIN_ANCHOR_X = -0.25;

// sec 是段内秒
const LootUiLayer: React.FC<{ sec: number }> = ({ sec }) => {
  const { width, height } = useVideoConfig();
  const windStart = partStartSec['6-4-3a'];
  if (sec >= windStart + secFractional(cuts.A2)) return null;
  const storySec = sec < windStart ? K642.toStorySec(sec) : K642.STORY_END + sec - windStart;
  const ui = K642.lootUi(storySec);
  if (ui.visibility <= 0) return null;
  const cam = sec < windStart ? K642.camera(storySec) : camera643(segTable['6-4-3a'].start + sec - windStart);
  const win = chestWindowOverLid(lidTop, cam, WIN_ANCHOR_X, width, height);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <ChestScreen s={win.s} x={win.x} y={win.y} title="箱子" visibility={ui.visibility} chest={ui.chest} hovered={ui.hovered} t={sec} />
    </AbsoluteFill>
  );
};

export const RulesWindArrow: React.FC = () => {
  const sec = useCurrentSec();
  const windStart = partStartSec['6-4-3a'];
  return (
    <>
      {sec < windStart ? <RulesView t={K642.toStorySec(sec)} /> : <DeflectView g={segTable['6-4-3a'].start + sec - windStart} />}
      <LootUiLayer sec={sec} />
    </>
  );
};
