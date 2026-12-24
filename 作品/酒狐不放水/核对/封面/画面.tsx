// 封面候选的画面：就是正片那一场，只把那一刻的机位换掉。场景.tsx 没有换机位的口子，加了口子前七段都要重渲，所以在这里包一层镜头表：
// 只有秒数正好等于某个视图的（正片的帧撞不上，见 视图.ts）才换，别的照旧。
import React from 'react';
import { useCheckView } from '@engine/段/核对画面.tsx';
import type { Cam } from '@engine/core/机位.ts';
import { shotAt } from '../../场/1-教堂前/全场.ts';
import { OpenGround, petals, rubbleCarry, SplitWorld } from '../../场/1-教堂前/劈开/裂开的世界.tsx';
import { ChurchFight, type TornWorld } from '../../场/1-教堂前/场景.tsx';
import { slashAt } from '../../场/1-教堂前/戏/世界斩.ts';
import { Extra, Overlay } from '../../场/1-教堂前/戏/世界斩-画面.tsx';
import { views } from './视图.ts';

const world: TornWorld = { SplitWorld, OpenGround, rubbleCarry, petals, Extra, Overlay };
for (const v of views) {
  const shot = shotAt(v.t) as { cam: (t: number) => Cam }, film = shot.cam;
  shot.cam = (t) => (Math.abs(t - v.t) < 1e-6 ? v.cam : film(t));
}

export default () => {
  const { t } = useCheckView(views);
  return <ChurchFight t={t} world={t >= slashAt ? world : undefined} />;
};
